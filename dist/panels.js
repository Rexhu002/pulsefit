(() => {
  const metrics = {
    sleep: { label: '睡眠', unit: '小时', divisor: 60, step: 1 },
    steps: { label: '步数', unit: '步', divisor: 1, step: 1000 },
    water: { label: '饮水', unit: '毫升', divisor: 1, step: 250 },
    minutes: { label: '活动', unit: '分钟', divisor: 1, step: 10 },
    mindful: { label: '正念', unit: '分钟', divisor: 1, step: 1 },
    weight: { label: '体重', unit: '公斤', divisor: 1, step: .1 },
    distance: { label: '步行距离', unit: '公里', divisor: 1, step: .1 },
    calories: { label: '活动消耗', unit: '千卡', divisor: 1, step: 50 },
    caffeine: { label: '咖啡因', unit: '毫克', divisor: 1, step: 10 },
    restingHeartRate: { label: '静息心率', unit: '次/分', divisor: 1, step: 5 },
    hrv: { label: '心率变异性', unit: '毫秒', divisor: 1, step: 5 }
  };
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

  function personalValue(day, type) {
    const source = day.stats.metricSources?.[type];
    if (['watch','manual','legacy'].includes(source)) return day.stats[type];
    if (source !== 'mixed') return null;
    const rows = window.healthDayLogs(day.key).filter(log => log.type === type);
    return rows.length && rows.every(row => ['manual','watch','legacy'].includes(row.source)) ? day.stats[type] : null;
  }
  function sourceLabel(source) {
    if (!source) return '';
    if (source === 'legacy') return '历史记录 · 来源未注明';
    if (source === 'mixed') return '混合来源';
    if (source === 'watch') return '穿戴设备';
    return source === 'manual' || source === 'user' ? '手动记录' : String(source);
  }

  function dayDialog(day, type) {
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
    const logs = window.healthDayLogs(day.key).filter(log => ['watch','manual','legacy'].includes(log.source) && (!type || log.type === type));
    if (!logs.length) dialog.append(el('p', 'hp-log-empty', '这一天还没有健康记录。'));
    for (const log of logs) {
      const row = el(log.source === 'legacy' ? 'div' : 'button', 'hp-log-row');
      if (log.source !== 'legacy') {
        row.type = 'button';
        row.onclick = () => {dialog.close(); window.editHealthLog(day.key, log.id);};
      }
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
      const h = Math.floor(Math.round(raw) / 60);
      const m = Math.round(raw) % 60;
      return (h ? h + '小时' : '') + (!h || m ? m + '分' : '');
    }
    return raw.toLocaleString('zh-CN', {maximumFractionDigits: metrics[active].step < 1 ? 2 : 0}) + ' ' + metrics[active].unit;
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
    const rawValues = days.map(day => personalValue(day, active));
    const values = rawValues.filter(Number.isFinite).map(value => value / config.divisor);
    const min = values.length ? Math.min(...values) : 0;
    const max = values.length ? Math.max(...values) : 0;
    const step = Math.max(config.step, Math.ceil((max - min) / 3 / config.step) * config.step);
    const bottom = Math.max(0, Math.floor(min / step) * step - (active === 'sleep' ? step : 0));
    const top = bottom + Math.max(3, Math.ceil((max - bottom) / step)) * step;
    const chart = el('div', 'hp-chart');
    const axis = el('div', 'hp-y-axis');
    for (let tick = 0; tick <= 3; tick++) {
      const n = Number((top - (top - bottom) * tick / 3).toFixed(config.step < 1 ? 2 : 0));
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
      if (!missing) {
        const point = el('button', 'hp-point');
        point.type = 'button';
        point.style.left = (x / 10) + '%';
        point.style.top = y + '%';
        const label = formatValue(raw);
        point.setAttribute('aria-label', day.label + '，' + config.label + label + '，查看当日记录');
        const tooltip = el('span', 'hp-tooltip', day.short + ' · ' + label);
        tooltip.setAttribute('aria-hidden', 'true');
        point.append(tooltip);
        point.onclick = () => dayDialog(day);
        markers.append(point);
      }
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
    const history = Array.from({length:14}, (_,i) => dayAt(13 - i));
    const viable = days => Object.keys(metrics).filter(key => days.filter(day => Number.isFinite(personalValue(day, key))).length >= 2);
    const recentKeys = viable(history.slice(-7));
    const selectedRange = recentKeys.length ? range : 14;
    const days = history.slice(-selectedRange);
    const keys = selectedRange === 7 ? recentKeys : viable(days);
    if (!keys.length) return null;
    if (!keys.includes(active)) active = keys[0];
    const panel = el('section', 'hp-card hp-trend');
    const head = header('chart', '健康趋势');
    const box = el('label', 'hp-select-box');
    const select = el('select', 'hp-select');
    select.setAttribute('aria-label', '趋势时间范围');
    (recentKeys.length ? [7,14] : [14]).forEach(count => {
      const option = el('option', '', '近 ' + count + ' 天');
      option.value = count;
      option.selected = selectedRange === count;
      select.append(option);
    });
    select.onchange = () => { range = Number(select.value); panel.replaceWith(trendPanel()); document.querySelector('.hp-select').focus(); };
    box.append(select);
    head.append(box);
    const controls = el('div', 'hp-controls');
    const chips = el('div', 'hp-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', '趋势指标');
    for (const key of keys.slice(0, 3)) {
      const config = metrics[key];
      const chip = el('button', 'hp-chip', config.label);
      chip.type = 'button';
      chip.dataset.metric = key;
      chip.setAttribute('aria-pressed', String(active === key));
      chip.onclick = () => { active = key; panel.replaceWith(trendPanel()); document.querySelector('.hp-chip[data-metric="' + key + '"]').focus(); };
      chips.append(chip);
    }
    if (keys.length > 3) {
      const more = el('select', 'hp-more');
      more.setAttribute('aria-label', '选择其他健康趋势指标');
      const prompt = el('option', '', '更多指标');
      prompt.value = ''; prompt.disabled = true; prompt.selected = keys.slice(0, 3).includes(active);
      more.append(prompt);
      for (const key of keys.slice(3)) {
        const option = el('option', '', metrics[key].label);
        option.value = key; option.selected = active === key;
        more.append(option);
      }
      more.onchange = () => {
        active = more.value; panel.replaceWith(trendPanel()); document.querySelector('.hp-more').focus();
      };
      chips.append(more);
    }
    const valid = days.map(day => personalValue(day, active)).filter(Number.isFinite);
    const avg = valid.length ? valid.reduce((sum,v) => sum+v,0) / valid.length : null;
    const legend = el('div', 'hp-average');
    legend.append(el('span', '', '有记录日均值'), el('b', '', formatValue(avg)));
    controls.append(chips,legend);
    const unit = el('div', 'hp-axis-unit');
    unit.append(el('span','',metrics[active].label + '（' + metrics[active].unit + '）'));
    const historical = days.some(day => day.stats.metricSources?.[active] === 'legacy' || (day.stats.metricSources?.[active] === 'mixed' && window.healthDayLogs(day.key).some(row => row.type === active && row.source === 'legacy')));
    unit.append(el('span','hp-source',days[0].short + ' – ' + days.at(-1).short + ' · 已记录 ' + valid.length + ' / ' + days.length + ' 天' + (historical ? ' · 含历史记录' : '')));
    panel.append(head, controls, unit, metricChart(days));
    return panel;
  }

  window.showDayRecords = (key, type) => {
    const date = new Date(key + 'T12:00:00');
    if (Number.isFinite(date.getTime())) dayDialog({key, label:(date.getMonth()+1)+'月'+date.getDate()+'日'}, type);
  };
  window.renderPanels = () => {
    const root = document.getElementById('panels');
    if (!root) return;
    const panel = trendPanel();
    root.hidden = !panel;
    root.replaceChildren(...(panel ? [panel] : []));
  };
})();
