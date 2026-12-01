(() => {
  const metrics = {
    sleep: { label: '睡眠', unit: '小时', divisor: 60, step: 1 },
    steps: { label: '步数', unit: '步', divisor: 1, step: 1000 },
    water: { label: '饮水', unit: '毫升', divisor: 1, step: 250 },
    minutes: { label: '活动', unit: '分钟', divisor: 1, step: 10 }
  };
  const moods = ['低落', '紧张', '平静', '愉快', '很棒'];
  const faceColors = ['#c9d0d4', '#d6cde9', '#f7df92', '#c5dba7', '#8fc9aa'];
  const faces = [
    '<path d="m12 16 4 1m9 0 4-1m-12 11q4-5 8-1"/>',
    '<path d="m13 16 3 2-3 2m15-4-3 2 3 2m-12 7 3-1 3 1 3-1"/>',
    '<path d="M13 17v2m13-2v2m-9 7h7"/>',
    '<path d="M13 17v2m13-2v2m-10 5q5 7 11-1"/>',
    '<path d="M10.8 18q2.5-5.5 5.7-1m8.2.1q2.4-4.7 5.3.1m-15 6.2q5 13 12-1.1z"/>'
  ];
  const svgNS = 'http://www.w3.org/2000/svg';
  let active;
  let range = 7;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function dayAt(offset) {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const key = [date.getFullYear(), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
    return { key, short: month + '/' + day, label: month + '月' + day + '日', stats: window.healthDay(key) };
  }

  function sourceLabel(source) {
    if (!source) return '';
    if (source === 'demo' || source === '示例' || source === 'sample') return '示例记录';
    if (source === 'mixed') return '混合来源';
    if (source === 'watch') return '穿戴设备';
    return source === 'manual' || source === 'user' ? '手动记录' : String(source);
  }

  function dayDialog(day) {
    const dialog = el('dialog', 'hp-dialog');
    dialog.setAttribute('aria-labelledby', 'hp-dialog-title');
    const head = el('div', 'hp-head');
    const title = el('h2', '', day.label + '的健康记录');
    title.id = 'hp-dialog-title';
    const close = el('button', 'hp-dialog-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭');
    close.onclick = () => dialog.close();
    head.append(title, close);
    dialog.append(head);
    const logs = window.healthDayLogs(day.key);
    if (!logs.length) dialog.append(el('p', 'hp-log-empty', '这一天还没有健康记录。'));
    for (const log of logs) {
      const row = el('div', 'hp-log-row');
      const text = el('div', 'hp-log-copy');
      text.append(el('strong', '', log.label), el('small', '', [log.time, sourceLabel(log.source)].filter(Boolean).join(' · ')));
      row.append(text, el('span', 'hp-log-value', log.value));
      dialog.append(row);
    }
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  function header(iconName, title) {
    const head = el('header', 'hp-head');
    const h2 = el('h2', 'hp-title');
    const symbol = el('span', 'hp-heading-icon');
    symbol.innerHTML = window.icon(iconName, 19);
    h2.append(symbol, el('span', '', title));
    head.append(h2);
    return head;
  }

  function formatValue(raw) {
    if (raw === null) return '未记录';
    if (active === 'sleep') {
      const h = Math.floor(raw / 60);
      const m = raw % 60;
      return (h ? h + '小时' : '') + (!h || m ? m + '分' : '');
    }
    return Math.round(raw).toLocaleString('zh-CN') + ' ' + metrics[active].unit;
  }

  function segmentPath(points) {
    let path = 'M' + points[0].x + ' ' + points[0].y;
    for (let i = 1; i < points.length; i++) {
      const previous = points[i - 1], point = points[i];
      const mid = (previous.x + point.x) / 2;
      path += ' C' + mid + ' ' + previous.y + ' ' + mid + ' ' + point.y + ' ' + point.x + ' ' + point.y;
    }
    return path;
  }

  function metricChart(days) {
    const config = metrics[active];
    const rawValues = days.map(day => day.stats?.[active] ?? null);
    const values = rawValues.filter(Number.isFinite).map(value => value / config.divisor);
    const min = values.length ? Math.min(...values) : 0;
    const max = values.length ? Math.max(...values) : 0;
    const step = Math.max(config.step, Math.ceil((max - min) / 3 / config.step) * config.step);
    const bottom = Math.max(0, Math.floor(min / step) * step - (active === 'sleep' ? step : 0));
    const top = bottom + Math.max(3, Math.ceil((max - bottom) / step)) * step;
    const chart = el('div', 'hp-chart');
    const axis = el('div', 'hp-y-axis');
    for (let tick = 0; tick <= 3; tick++) {
      const n = Math.round(top - (top - bottom) * tick / 3);
      axis.append(el('span', '', n >= 1000 ? (n / 1000).toLocaleString('en-US', {maximumFractionDigits:1}) + 'k' : String(n)));
    }
    const plot = el('div', 'hp-plot');
    const grid = el('div', 'hp-gridlines');
    for (let i = 0; i <= 3; i++) grid.append(el('i'));
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 1000 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    let paths = '<defs><linearGradient id="hp-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#79bca4" stop-opacity=".32"/><stop offset="1" stop-color="#b2d4ba" stop-opacity=".035"/></linearGradient></defs>';
    let segment = [];
    const plotSegment = () => {
      if (segment.length > 1) {
        const curve = segmentPath(segment);
        paths += '<path d="' + curve + ' L' + segment.at(-1).x + ' 100 L' + segment[0].x + ' 100 Z" fill="url(#hp-fill)"/><path d="' + curve + '" fill="none" stroke="#4d997c" stroke-width="2.5" vector-effect="non-scaling-stroke"/>';
      }
      segment = [];
    };
    const xLabels = el('div', 'hp-x-labels');
    const markers = el('div', 'hp-markers');
    days.forEach((day, index) => {
      const raw = rawValues[index];
      const x = 1000 * index / (days.length - 1);
      const missing = !Number.isFinite(raw);
      const y = missing ? 100 : 100 - 100 * (raw / config.divisor - bottom) / (top - bottom);
      if (missing) plotSegment();
      else segment.push({ x, y });
      const point = el('button', 'hp-point' + (missing ? ' hp-missing' : ''));
      point.type = 'button';
      point.style.left = (x / 10) + '%';
      point.style.top = y + '%';
      const label = formatValue(missing ? null : raw);
      point.setAttribute('aria-label', day.label + '，' + config.label + label + '，查看当日记录');
      const tooltip = el('span', 'hp-tooltip', day.short + ' · ' + label);
      tooltip.setAttribute('aria-hidden', 'true');
      point.append(tooltip);
      point.onclick = () => dayDialog(day);
      markers.append(point);
      if (days.length === 7 || index === 0 || index % 2 === 1) {
        const xText = el('span', '', index === days.length - 1 ? '今天' : day.short);
        xText.style.left = (x / 10) + '%';
        xLabels.append(xText);
      }
    });
    plotSegment();
    svg.innerHTML = paths;
    plot.append(grid, svg, markers);
    chart.append(axis, plot, xLabels);
    if (!values.length) plot.append(el('span', 'hp-no-data', '这段时间还没有' + config.label + '记录'));
    return chart;
  }

  function trendPanel() {
    const days = Array.from({length:range}, (_,i) => dayAt(range - 1 - i));
    if (!active) active = Object.keys(metrics).find(key => days.some(day => Number.isFinite(day.stats?.[key]))) || 'sleep';
    const panel = el('section', 'hp-card hp-trend');
    const head = header('chart', '健康趋势');
    const box = el('label', 'hp-select-box');
    const select = el('select', 'hp-select');
    select.setAttribute('aria-label', '趋势时间范围');
    [7,14].forEach(count => {
      const option = el('option', '', '近 ' + count + ' 天');
      option.value = count;
      option.selected = range === count;
      select.append(option);
    });
    select.onchange = () => { range = Number(select.value); panel.replaceWith(trendPanel()); document.querySelector('.hp-select').focus(); };
    box.append(select);
    head.append(box);
    const controls = el('div', 'hp-controls');
    const chips = el('div', 'hp-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', '趋势指标');
    for (const [key, config] of Object.entries(metrics)) {
      const chip = el('button', 'hp-chip', config.label);
      chip.type = 'button';
      chip.dataset.metric = key;
      chip.setAttribute('aria-pressed', String(active === key));
      chip.onclick = () => { active = key; panel.replaceWith(trendPanel()); document.querySelector('.hp-chip[data-metric="' + key + '"]').focus(); };
      chips.append(chip);
    }
    const valid = days.map(day => day.stats?.[active]).filter(Number.isFinite);
    const avg = valid.length ? Math.round(valid.reduce((sum,v) => sum+v,0) / valid.length) : null;
    const legend = el('div', 'hp-average');
    legend.append(el('span', '', '日均'), el('b', '', formatValue(avg)));
    controls.append(chips,legend);
    const unit = el('div', 'hp-axis-unit');
    unit.append(el('span','',metrics[active].label + '（' + metrics[active].unit + '）'));
    const sources = days.filter(day => Number.isFinite(day.stats?.[active])).map(day => day.stats.metricSources?.[active] ?? day.stats.source);
    if (sources.includes('demo')) unit.append(el('span','hp-source',sources.every(source => source === 'demo') ? '示例记录' : '含示例记录'));
    panel.append(head, controls, unit, metricChart(days));
    return panel;
  }

  function face(index) {
    const smile = el('span', 'hp-face');
    smile.setAttribute('aria-hidden', 'true');
    smile.innerHTML = '<svg viewBox="0 0 40 40"><path d="M20 1.5C31 .6 39 10 38.5 21c-.4 10.7-7.8 17.9-19.1 17.5C8.5 38.2 1 31 1.5 19.5 1.9 9 8.6 2.5 20 1.5Z" fill="' + faceColors[index] + '"/><g fill="none" stroke="#384b40" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + faces[index] + '</g></svg>';
    return smile;
  }

  function feelingPanel() {
    const panel = el('section', 'hp-card hp-feeling');
    const head = header('heart', '此刻感受');
    head.append(el('span', 'hp-secondary-label', '身心记录'));
    const prompt = el('p', 'hp-mood-prompt', '你现在感觉怎么样？');
    const choices = el('div', 'hp-moods');
    moods.forEach((mood,i) => {
      const button = el('button', 'hp-mood');
      button.type = 'button';
      button.append(face(i), el('span', '', mood));
      button.setAttribute('aria-label', '记录心情：' + mood);
      button.onclick = () => window.openLog('feeling',mood);
      choices.append(button);
    });
    const recent = el('div','hp-recent');
    let lastDay;
    for (let offset=0; offset<14; offset++) {
      const day=dayAt(offset);
      if (day.stats?.feeling) { lastDay=day; break; }
    }
    const title = el('div', 'hp-recent-head');
    title.append(el('strong', '', '上一次记录'));
    if (lastDay) {
      const last = lastDay.stats.feeling;
      title.append(el('time','', (lastDay.key === dayAt(0).key ? '今天 ' : lastDay.short + ' ') + (last.time || '') + (lastDay.stats.metricSources?.feeling === 'demo' ? ' · 示例' : '')));
      const value = el('div','hp-feeling-value');
      value.append(el('i'),el('span','',[last.mood, last.body].filter(Boolean).join(' · ')));
      recent.append(title,value);
    } else recent.append(title,el('p','hp-no-feeling','近 14 天还没有感受记录'));
    panel.append(head,prompt,choices,recent);
    return panel;
  }
  window.renderPanels = () => document.getElementById('panels')?.replaceChildren(trendPanel(),feelingPanel());
})();
