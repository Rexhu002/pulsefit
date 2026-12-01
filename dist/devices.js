(() => {
  const glyphs = {
    notebook: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18m3-12h5m-5 4h5M3 7h3m-3 5h3m-3 5h3"/>',
    watch: '<rect x="6" y="6" width="12" height="12" rx="4"/><path d="m8 6 1-4h6l1 4m-8 12 1 4h6l1-4m-4-10v4l3 1"/>',
    save: '<path d="M3 5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M7 3v6h9V3M7 21v-8h10v8"/>',
  };
  const glyph = name => '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + glyphs[name] + '</svg>';

  function addImportedRows(section, sources) {
    if (!sources.length) return;
    const list = document.createElement('div');
    list.className = 'device-imports';
    const heading = document.createElement('h3');
    heading.textContent = '已导入的数据源';
    list.append(heading);
    for (const source of sources) {
      const row = document.createElement('div');
      row.className = 'device-import';
      const name = document.createElement('strong');
      name.textContent = source.name || source.deviceId;
      const metadata = document.createElement('small');
      const when = new Date(source.importedAt);
      metadata.textContent = source.count + ' 条记录' + (Number.isNaN(when.getTime()) ? '' : ' · 最近导入 ' + when.toLocaleString('zh-CN', {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}));
      row.append(name, metadata);
      list.append(row);
    }
    section.querySelector('.device-watch').append(list);
  }

  function addLatestMeasurements(section) {
    const measurements = window.getLatestWatchMeasurements?.() || {};
    const list = document.createElement('section');
    list.className = 'device-readouts';
    const heading = document.createElement('h2');
    heading.textContent = '最近的设备测量';
    const cards = document.createElement('div');
    cards.className = 'device-readout-grid';
    for (const [key, title, unit] of [['restingHeartRate', '静息心率', '次/分'], ['hrv', '心率变异性（HRV）', 'ms']]) {
      const sample = measurements[key];
      if (!sample || !Number.isFinite(sample.amount)) continue;
      const card = document.createElement('article');
      card.className = 'device-readout';
      const label = document.createElement('h3');
      label.textContent = title;
      const value = document.createElement('strong');
      value.textContent = String(sample.amount);
      const unitText = document.createElement('span');
      unitText.textContent = unit;
      const date = document.createElement('time');
      date.dateTime = sample.timestamp;
      date.textContent = sample.date && sample.time ? sample.date + ' ' + sample.time : new Date(sample.timestamp).toLocaleString('zh-CN', {year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
      const source = document.createElement('small');
      source.textContent = '设备 ' + sample.deviceId + ' · 来源 ' + sample.sourceId;
      card.append(label, value, unitText, date, source);
      cards.append(card);
    }
    if (cards.children.length) {
      const head = document.createElement('div');
      head.className = 'device-readouts-head';
      const link = document.createElement('a');
      link.href = '#body';
      link.textContent = '查看心脏趋势';
      head.append(heading, link);
      list.append(head, cards);
      section.querySelector('.device-storage').before(list);
    }
  }

  window.renderDevices = () => {
    const host = document.getElementById('secondary');
    const sources = window.getImportedSources?.() ?? [];
    const watchDescription = sources.length
      ? '可按设备核对最近导入时间和已保存的记录数。'
      : '导入后，这里会显示测量设备、数据来源与记录数。';
    const section = document.createElement('section');
    section.className = 'device-page';
    section.innerHTML =
      '<header class="device-page-head"><h1>设备与来源</h1></header>' +
      '<section id="transfers" aria-label="导入与备份"></section><h2 class="device-sources-title">记录来源</h2><div class="device-grid"><article class="device-card"><div class="device-card-top"><span class="device-glyph">' + glyph('notebook') +
      '</span><span class="device-status active">已启用</span></div><h2>手动记录</h2><p>在工作台录入每日健康数据，保存后会更新概览和记录明细。</p>' +
      '<button type="button" class="device-record">记录数据</button></article>' +
      '<article class="device-card device-watch"><div class="device-card-top"><span class="device-glyph watch">' + glyph('watch') +
      '</span><span class="device-status">文件导入</span></div><h2>设备记录</h2><p>' + watchDescription + '</p>' +
      '</article></div>' +
      '<aside class="device-storage">' + glyph('save') + '<div><h2>本机存储</h2><p>记录保存在当前浏览器。换设备或清除浏览器数据前，可先导出备份。</p></div></aside>';
    addImportedRows(section, sources);
    addLatestMeasurements(section);
    host.replaceChildren(section);
    window.renderTransfers();
    section.querySelector('.device-record').onclick = () => window.openLog();
  };
})();
