(() => {
  "use strict";

  const maxXMLBytes = 256 * 1024 * 1024;
  const maxDirectoryBytes = 16 * 1024 * 1024;
  const extractedHint = "请先在本机解压，再选择其中的健康数据 XML 文件。";
  const invalid = () => new Error("ZIP 文件损坏或不完整。" + extractedHint);
  const unsupported = () => new Error("此 ZIP 使用了不支持的压缩、加密或分卷格式。" + extractedHint);
  const tooLarge = () => new Error("此导出包超过浏览器的安全解压范围。" + extractedHint);
  const decoder = new TextDecoder("utf-8");
  const crcTable = Uint32Array.from({length: 256}, (_, byte) => {
    let value = byte;
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    return value >>> 0;
  });

  async function view(file, start, length) {
    if (start < 0 || length < 0 || start + length > file.size) throw invalid();
    return new DataView(await file.slice(start, start + length).arrayBuffer());
  }

  function targetRank(path) {
    const parts = path.normalize("NFC").toLowerCase().split("/");
    const leaf = parts.pop();
    if (parts.some(p => !p || p === "." || p === ".." || p === "__macosx")) return 0;
    if (!leaf.endsWith(".xml") || leaf.startsWith(".") || leaf.includes("cda")) return 0;
    // Apple can localize the filename and the enclosing folder. Prefer known
    // export names. Accept one localized XML immediately under Apple's folder.
    const known = ["export.xml", "导出.xml", "導出.xml", "匯出.xml"].includes(leaf);
    const appleFolder = parts.at(-1) === "apple_health_export";
    if (known) return appleFolder ? 3 : 2;
    return appleFolder ? 1 : 0;
  }

  async function locateXML(file) {
    const tailLength = Math.min(file.size, 22 + 65535);
    const tailStart = file.size - tailLength;
    const tail = await view(file, tailStart, tailLength);
    let end = tail.byteLength - 22;
    for (; end >= 0; end--) {
      if (tail.getUint32(end, true) === 0x06054b50 &&
          end + 22 + tail.getUint16(end + 20, true) === tail.byteLength) break;
    }
    if (end < 0) throw invalid();
    const count = tail.getUint16(end + 10, true);
    const length = tail.getUint32(end + 12, true);
    const offset = tail.getUint32(end + 16, true);
    if (tail.getUint32(end + 4, true) !== 0 || tail.getUint16(end + 8, true) !== count ||
        count === 65535 || offset === 0xffffffff || length === 0xffffffff) throw unsupported();
    if (length > maxDirectoryBytes) throw tooLarge();
    if (offset + length > tailStart + end) throw invalid();
    const directory = await view(file, offset, length);
    let selection, rank = 0, tied = false, pos = 0;
    for (let index = 0; index < count; index++) {
      if (pos + 46 > length || directory.getUint32(pos, true) !== 0x02014b50) throw invalid();
      const nameLength = directory.getUint16(pos + 28, true);
      const next = pos + 46 + nameLength + directory.getUint16(pos + 30, true) + directory.getUint16(pos + 32, true);
      if (next > length) throw invalid();
      const path = decoder.decode(new Uint8Array(directory.buffer, pos + 46, nameLength));
      const score = targetRank(path);
      if (score > rank) {
        rank = score;
        tied = false;
        selection = {path, flags: directory.getUint16(pos + 8, true), method: directory.getUint16(pos + 10, true),
          crc: directory.getUint32(pos + 16, true), compressed: directory.getUint32(pos + 20, true),
          size: directory.getUint32(pos + 24, true), disk: directory.getUint16(pos + 34, true),
          local: directory.getUint32(pos + 42, true), directory: offset};
      } else if (score > 0 && score === rank) tied = true;
      pos = next;
    }
    if (!selection) throw new Error("ZIP 中没有找到 Apple 健康导出 XML。" + extractedHint);
    if (tied) throw new Error("ZIP 中有多个可能的健康数据 XML。" + extractedHint);
    return selection;
  }

  async function extract(file, entry) {
    if ((entry.flags & 0x2041) || entry.disk || ![0, 8].includes(entry.method) ||
        [entry.size, entry.compressed, entry.local].includes(0xffffffff)) throw unsupported();
    if (entry.size > maxXMLBytes || entry.compressed > maxXMLBytes + 1024 * 1024 ||
        entry.size > Math.max(1024 * 1024, entry.compressed * 768)) throw tooLarge();
    const header = await view(file, entry.local, 30);
    if (header.getUint32(0, true) !== 0x04034b50 || header.getUint16(6, true) !== entry.flags ||
        header.getUint16(8, true) !== entry.method) throw invalid();
    const nameLength = header.getUint16(26, true);
    const name = await view(file, entry.local + 30, nameLength);
    if (decoder.decode(name) !== entry.path) throw invalid();
    const start = entry.local + 30 + nameLength + header.getUint16(28, true);
    if (start + entry.compressed > entry.directory ||
        (entry.method === 0 && entry.compressed !== entry.size)) throw invalid();
    let stream = file.slice(start, start + entry.compressed).stream();
    if (entry.method === 8) {
      let decompressor;
      try { decompressor = new DecompressionStream("deflate-raw"); }
      catch { throw unsupported(); }
      stream = stream.pipeThrough(decompressor);
    }
    let size = 0, crc = 0xffffffff;
    const checked = stream.pipeThrough(new TransformStream({
      transform(bytes, controller) {
        size += bytes.length;
        if (size > entry.size || size > maxXMLBytes) throw invalid();
        for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
        controller.enqueue(bytes);
      },
      flush() {
        if (size !== entry.size || ((crc ^ 0xffffffff) >>> 0) !== entry.crc) throw invalid();
      }
    }));
    let xml;
    try { xml = await new Response(checked).blob(); }
    catch { throw invalid(); }
    return new File([xml], entry.path.split("/").pop(), {type:"application/xml", lastModified:file.lastModified});
  }

  window.appleExportXMLFile = async file => {
    if (!(file instanceof Blob)) throw new TypeError("请选择本机的 Apple 健康 XML 或 ZIP 文件。");
    const signature = file.size >= 4 ? (await view(file, 0, 4)).getUint32(0, true) : 0;
    const isZip = /\.zip$/i.test(file.name || "") || /\bzip\b/i.test(file.type) ||
      signature === 0x04034b50 || signature === 0x06054b50;
    if (!isZip) return file;
    return extract(file, await locateXML(file));
  };
})();
