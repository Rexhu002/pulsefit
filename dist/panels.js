(() => {
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const fallbackSchedule = [
    { title: '晨间有氧跑', time: '07:30', duration: 30, done: true, type: 'run' },
    { title: '全身力量训练', time: '18:00', duration: 45, done: false, type: 'strength' },
    { title: '睡前拉伸', time: '21:00', duration: 15, done: false, type: 'stretch' }
  ];
  const typeDetails = {
    run: { icon: 'run', className: 'ap-run' },
    strength: { icon: 'dumbbell', className: 'ap-strength' },
    stretch: { icon: 'stretch', className: 'ap-stretch' }
  };
  let selectedWeek = 0;
  let selectedDay = null;

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function panelHeader(title, subtitle) {
    const header = node('header', 'ap-header');
    const titleBlock = node('div', 'ap-titles');
    titleBlock.append(node('h2', 'ap-title', title), node('p', 'ap-eyebrow', subtitle));
    header.append(titleBlock);
    return header;
  }

  function getChartDays() {
    const today = new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const offset = selectedWeek * 7 + 6 - index;
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const key = [date.getFullYear(), month, day].join('-');
      return {
        key,
        label: offset === 0 ? '今日' : weekdays[date.getDay()],
        value: window.getDailyCalories(key)
      };
    });
  }

  function activityChart() {
    const panel = node('section', 'ap-panel ap-activity');
    const header = panelHeader('活动趋势', 'ACTIVITY TRENDS');
    const selectBox = node('label', 'ap-select-box');
    const select = node('select', 'ap-select');
    select.setAttribute('aria-label', '活动趋势时间范围');
    ['近 7 天', '前 7 天'].forEach((text, index) => {
      const option = node('option', '', text);
      option.value = index;
      option.selected = selectedWeek === index;
      select.append(option);
    });
    select.addEventListener('change', () => {
      selectedWeek = Number(select.value);
      selectedDay = null;
      panel.replaceWith(activityChart());
      document.querySelector('.ap-select')?.focus();
    });
    selectBox.append(select);
    header.append(selectBox);
    panel.append(header);

    const chartDays = getChartDays();
    const values = chartDays.map(day => day.value);
    const max = Math.max(...values);
    const chartMax = Math.max(200, Math.ceil(max / 200) * 200);
    const sum = values.reduce((a, b) => a + b, 0);
    const average = Math.round(sum / values.length);
    const summary = node('div', 'ap-summary');
    const total = node('div', 'ap-total');
    total.append(node('span', 'ap-total-label', '活动消耗'), node('strong', '', sum.toLocaleString('en-US')), node('span', 'ap-unit', 'kcal'));
    const legend = node('span', 'ap-legend', '日均 ' + average.toLocaleString('en-US') + ' kcal');
    summary.append(total, legend);
    panel.append(summary);

    const chart = node('div', 'ap-chart');
    chart.setAttribute('aria-label', '一周活动消耗，单位千卡');
    const axis = node('div', 'ap-y-axis');
    for (let i = 4; i >= 0; i--) axis.append(node('span', '', String(Math.round(chartMax * i / 4))));
    const plot = node('div', 'ap-plot');
    const lines = node('div', 'ap-gridlines');
    for (let i = 0; i < 5; i++) lines.append(node('i'));
    const avgLine = node('div', 'ap-avg-line');
    avgLine.style.bottom = (average / chartMax * 100) + '%';
    const bars = node('div', 'ap-bars');
    const labels = node('div', 'ap-x-axis');

    values.forEach((value, i) => {
      const col = node('div', 'ap-column');
      const bar = node('button', 'ap-bar' + (value === max ? ' ap-peak' : ''));
      bar.type = 'button';
      bar.setAttribute('aria-label', chartDays[i].key + ' ' + chartDays[i].label + '，消耗 ' + value + ' 千卡');
      bar.setAttribute('aria-pressed', String(selectedDay === i));
      bar.style.height = Math.max(0, value / chartMax * 100) + '%';
      const tooltip = node('span', 'ap-tooltip', value + ' kcal');
      tooltip.setAttribute('aria-hidden', 'true');
      bar.append(tooltip);
      bar.addEventListener('click', () => {
        selectedDay = selectedDay === i ? null : i;
        Array.from(bars.querySelectorAll('button')).forEach((item, index) => item.setAttribute('aria-pressed', String(selectedDay === index)));
      });
      col.append(bar);
      bars.append(col);
      labels.append(node('span', '', chartDays[i].label));
    });
    plot.append(lines, avgLine, bars);
    chart.append(axis, plot, labels);
    panel.append(chart);
    return panel;
  }

  function trainingPanel() {
    const schedule = window.appData?.schedule || fallbackSchedule;
    const panel = node('section', 'ap-panel ap-training');
    const header = panelHeader('今日训练', 'TRAINING SCHEDULE');
    const openPlan = node('button', 'ap-plan-link', '查看计划');
    openPlan.type = 'button';
    openPlan.addEventListener('click', () => window.openPlan());
    header.append(openPlan);
    panel.append(header);
    const list = node('div', 'ap-workouts');
    schedule.forEach((item, index) => {
      const details = Object.hasOwn(typeDetails, item.type) ? typeDetails[item.type] : typeDetails.strength;
      const row = node('button', 'ap-workout');
      row.type = 'button';
      row.addEventListener('click', () => window.showWorkout(index));
      const iconBox = node('span', 'ap-icon-box ' + details.className);
      iconBox.setAttribute('aria-hidden', 'true');
      iconBox.innerHTML = window.icon(details.icon, 24);
      const text = node('span', 'ap-workout-text');
      const meta = node('span', 'ap-workout-meta');
      const duration = String(item.duration ?? '');
      meta.append(node('span', '', item.time), node('i'), node('span', '', /^\d+(\.\d+)?$/.test(duration) ? duration + ' 分钟' : duration));
      text.append(node('strong', '', item.title), meta);
      const state = node('span', 'ap-status' + (item.done ? ' ap-done' : ''), item.done ? '已完成' : '待训练');
      row.append(iconBox, text, state);
      list.append(row);
    });
    if (!schedule.length) list.append(node('p', 'ap-empty', '今天还没有安排训练。'));
    panel.append(list);
    return panel;
  }

  window.renderPanels = function renderPanels() {
    const root = document.getElementById('panels');
    if (root) root.replaceChildren(activityChart(), trainingPanel());
  };
})();
