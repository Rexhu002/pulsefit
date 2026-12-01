(() => {
  "use strict";
  const sourceName = { personal: "个人空间", sandbox: "模拟空间" };
  let readToken = 0;
  let status = "";
  let severity = "";
  let pending = false;
  let modal = null;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(text, cls, action) {
    const node = el("button", cls, text);
    node.type = "button";
    node.onclick = action;
    return node;
  }
  function localDate(date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }
  const workspace = () => window.isMockWorkspace ? "sandbox" : "personal";
  function setStatus(message, tone = "") {
    status = message;
    severity = tone;
    const node = document.querySelector("#transfers .tx-status");
    if (node) {
      node.className = "tx-status " + severity;
      node.textContent = status;
      node.hidden = !status;
    }
  }
  function summary(days) {
    const devices = new Set();
    const sources = new Set();
    const dates = [];
    let records = 0;
    let plans = 0;
    for (const [date, day] of Object.entries(days)) {
      const logs = day.logs || [];
      const schedule = day.schedule || [];
      records += logs.length;
      plans += schedule.length;
      if (logs.length || schedule.length) dates.push(date);
      for (const log of logs) {
        if (log.source === "watch") {
          if (log.deviceId) devices.add(log.deviceId);
          sources.add(log.sourceId || "穿戴设备");
        } else sources.add(log.source === "manual" ? "手动记录" : "历史记录");
      }
    }
    dates.sort();
    const span = dates[0] === dates.at(-1) ? dates[0] : dates[0] + " 至 " + dates.at(-1);
    return { records, plans, span, devices: [...devices], sources: [...sources] };
  }
  function exportBackup() {
    try {
      const now = new Date();
      const snapshot = { ...window.readHealthSnapshot(), exportedAt: now.toISOString() };
      const totals = summary(snapshot.days);
      if (!totals.records && !totals.plans) {
        setStatus("当前空间暂无可备份的健康记录或训练计划。");
        return;
      }
      const blob = new Blob([JSON.stringify(snapshot)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = el("a");
      link.href = url;
      link.download = "PulseFit-" + snapshot.workspace + "-" + localDate(now) + ".json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("已生成" + sourceName[snapshot.workspace] + "备份，含 " + totals.records + " 条健康记录、" + totals.plans + " 项训练计划。");
    } catch (error) { setStatus(error.message || "无法生成备份。", "tx-error"); }
  }
  function preview(file, kind, snapshot, counts, parseInfo) {
    const apple = kind === "apple";
    const dialog = el("dialog", "tx-dialog");
    modal = dialog;
    dialog.setAttribute("aria-labelledby", "tx-modal-title");
    const header = el("div", "tx-dialog-head");
    const title = el("h2", "", apple ? "预览 Apple 健康导入" : "预览备份恢复");
    title.id = "tx-modal-title";
    const close = button("×", "tx-close", () => dialog.close());
    close.setAttribute("aria-label", "关闭预览");
    header.append(title, close);
    const meta = el("dl", "tx-meta");
    function field(term, description) {
      const row = el("div", "tx-meta-row");
      row.append(el("dt", "", term), el("dd", "", description));
      meta.append(row);
    }
    const totals = summary(snapshot.days);
    field("文件", file.name);
    field("目标空间", sourceName[snapshot.workspace]);
    field("日期范围", totals.span || "暂无记录");
    if (totals.sources.length) field("记录来源", totals.sources.join("、"));
    if (totals.devices.length) field("记录设备", totals.devices.join("、"));
    field("数据", totals.records + " 条健康记录" + (apple ? "" : "，" + totals.plans + " 项训练计划"));
    if (!apple && snapshot.exportedAt) {
      const date = new Date(snapshot.exportedAt);
      if (Number.isFinite(date.getTime())) field("备份时间", date.toLocaleString("zh-CN", {hour12:false}));
    }
    if (apple && parseInfo.ignored) field("已忽略的原始条目", String(parseInfo.ignored));
    const stats = el("div", "tx-stats");
    for (const [name, value] of [["新增", counts.inserted], ["已存在", counts.skipped], ["冲突", counts.conflicts]]) {
      const cell = el("div", "tx-stat");
      cell.append(el("span", "", name), el("strong", "", value.toLocaleString("zh-CN")));
      stats.append(cell);
    }
    const help = el("p", "tx-explanation");
    const actions = el("div", "tx-dialog-actions");
    const cancel = button("取消", "tx-btn", () => dialog.close());
    const submit = button(apple ? "确认导入" : "确认恢复", "tx-btn tx-primary", async () => {
      if (submit.disabled) return;
      submit.disabled = cancel.disabled = close.disabled = true;
      let finished = false;
      try {
        const result = await window.mergeHealthSnapshot(snapshot, {commit:true});
        if (result.conflicts) {
          help.textContent = "保存前发现 " + result.conflicts + " 项冲突。本次未写入，请重新选择文件并预览。";
          help.classList.add("tx-error");
        } else {
          finished = true;
          dialog.close();
          window.renderTransfers();
          setStatus((apple ? "导入完成" : "恢复完成") + "，新增 " + result.inserted + " 项，跳过 " + result.skipped + " 项已存在的数据。");
        }
      } catch (error) {
        help.textContent = error.name === "QuotaExceededError"
          ? "当前浏览器存储空间不足，本次未写入。已有记录仍可下载备份。"
          : error.message || "保存失败，请重新预览。";
        help.classList.add("tx-error");
      } finally {
        if (!finished) close.disabled = cancel.disabled = false;
      }
    });
    if (counts.conflicts) {
      help.textContent = counts.conflicts + " 项数据的标识相同、内容不同。为保留现有记录，本次无法写入。";
      help.classList.add("tx-error");
      submit.disabled = true;
    } else if (!counts.inserted) {
      help.textContent = "文件中的数据均已存在。";
      submit.disabled = true;
    } else {
      help.textContent = "确认后将合并新增数据，保留当前记录和计划。";
    }
    actions.append(cancel, submit);
    dialog.append(header, meta, stats, help, actions);
    dialog.addEventListener("cancel", event => { if (close.disabled) event.preventDefault(); });
    dialog.addEventListener("close", () => {
      if (modal === dialog) modal = null;
      dialog.remove();
    }, {once:true});
    document.body.append(dialog);
    dialog.showModal();
  }
  async function prepare(file, kind) {
    if (!file) return;
    const token = ++readToken;
    pending = true;
    setStatus("正在本机读取 " + file.name + "…");
    try {
      if (!file.size) throw new Error("文件为空，请选择包含健康记录的文件。");
      let snapshot, parsed;
      if (kind === "apple") {
        const xml = await window.appleExportXMLFile(file);
        parsed = await window.parseAppleHealth(xml);
        if (!parsed.accepted) throw new Error("文件中没有可导入的健康记录。");
        snapshot = { version: 1, workspace: workspace(), days: parsed.days };
      } else {
        if (file.size > 16 * 1024 * 1024) throw new Error("备份文件超过 16 MB，无法在本机恢复。");
        try { snapshot = JSON.parse((await file.text()).replace(/^\uFEFF/, "")); }
        catch { throw new Error("无法读取 JSON，请选择 PulseFit 导出的备份文件。"); }
        if (!snapshot || typeof snapshot !== "object" || snapshot.version !== 1 ||
            !Object.hasOwn(sourceName, snapshot.workspace) || !snapshot.days || typeof snapshot.days !== "object" || Array.isArray(snapshot.days)) {
          throw new Error("备份格式或版本不受支持，请选择 PulseFit JSON 备份。");
        }
        if (snapshot.workspace !== workspace()) throw new Error("此备份属于" + sourceName[snapshot.workspace] + "。请切换到对应空间后恢复。");
      }
      const counts = await window.mergeHealthSnapshot(snapshot, {commit:false});
      if (token !== readToken || !document.getElementById("transfers")) return;
      if (!counts.inserted && !counts.skipped && !counts.conflicts) throw new Error("备份中没有健康记录或训练计划。");
      setStatus("");
      preview(file, kind, snapshot, counts, parsed || {});
    } catch (error) {
      if (token === readToken) setStatus(error.message || "文件读取失败，请检查文件后重试。", "tx-error");
    } finally {
      if (token === readToken) pending = false;
    }
  }
  function choose(kind, accept, label, cls) {
    const wrap = el("span", "tx-picker");
    const file = el("input", "tx-input");
    file.type = "file";
    file.accept = accept;
    file.tabIndex = -1;
    file.setAttribute("aria-label", label);
    file.addEventListener("change", () => {
      const chosen = file.files[0];
      file.value = "";
      prepare(chosen, kind);
    });
    const trigger = button(label, cls, () => file.click());
    wrap.append(trigger, file);
    return wrap;
  }
  function card(title, description, actions) {
    const box = el("article", "tx-card");
    const row = el("div", "tx-actions");
    row.append(...actions);
    box.append(el("h3", "", title), el("p", "", description), row);
    return box;
  }
  window.renderTransfers = () => {
    let root = document.getElementById("transfers");
    if (!root) {
      const page = document.querySelector("#secondary .device-page");
      if (!page) return;
      root = el("section");
      root.id = "transfers";
      page.querySelector(".device-storage")?.before(root);
      if (!root.isConnected) page.append(root);
    }
    const header = el("div", "tx-head");
    header.append(el("h2", "", "导入与备份"), el("span", "", "仅在本机处理"));
    const cards = el("div", "tx-grid");
    cards.append(card("Apple 健康", "在 iPhone「健康」中轻点右上角头像，选择「导出所有健康数据」。选择 ZIP 压缩包或 export.xml，导入睡眠、静息心率和心率变异性（HRV）。", [
      choose("apple", ".xml,.zip", "选择健康文件", "tx-btn tx-primary")
    ]), card("工作台备份", "将当前空间的健康记录和训练计划保存为 JSON 文件，也可从备份恢复。", [
      button("下载备份", "tx-btn", exportBackup), choose("backup", ".json,application/json", "从备份恢复", "tx-btn")
    ]));
    const result = el("p", "tx-status " + severity, status);
    result.setAttribute("role", "status");
    result.hidden = !status;
    root.replaceChildren(header, cards, result);
  };
  window.addEventListener("hashchange", () => {
    if (window.location.hash === "#devices") return;
    ++readToken;
    if (pending) { pending = false; setStatus(""); }
    modal?.close();
  });
})();
