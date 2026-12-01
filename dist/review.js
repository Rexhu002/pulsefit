(() => {
  "use strict";
  const fields = [
    { key: "sleep", label: "睡眠", unit: "分钟", icon: "sleep", color: "violet" },
    { key: "steps", label: "步数", unit: "步", icon: "steps", color: "peach" },
    { key: "water", label: "饮水", unit: "毫升", icon: "water", color: "aqua" },
    { key: "minutes", label: "活动时长", unit: "分钟", icon: "clock", color: "peach" },
    { key: "mindful", label: "正念时长", unit: "分钟", icon: "leaf", color: "violet" },
    { key: "calories", label: "活动消耗", unit: "千卡", icon: "flame", color: "peach" },
    { key: "weight", label: "体重", unit: "公斤", icon: "weight", color: "aqua", decimals: 1 },
    { key: "distance", label: "步行距离", unit: "公里", icon: "steps", color: "peach", decimals: 2 },
    { key: "caffeine", label: "咖啡因摄入", unit: "毫克", icon: "coffee", color: "violet" },
    { key: "restingHeartRate", label: "静息心率", unit: "次/分", icon: "heart", color: "rose" },
    { key: "hrv", label: "心率变异性", unit: "毫秒", icon: "activity", color: "violet" }
  ];
  const feel = { key: "feeling", label: "身心感受", icon: "smile", color: "rose" };
  const allFields = [...fields, feel];
  const num = (value, decimals = 0) => value.toLocaleString("zh-CN", { maximumFractionDigits: decimals });
  function element(tag, cls, value) {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (value !== undefined) item.textContent = value;
    return item;
  }
  function glyph(name, size = 19) {
    const el = element("span", "rv-glyph");
    el.innerHTML = window.icon(name, size);
    return el;
  }
  function dateRow(offset, today) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12);
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
    return { key, label: (d.getMonth() + 1) + "月" + d.getDate() + "日", short: (d.getMonth() + 1) + "/" + d.getDate(), data: window.healthDay(key) };
  }
  function readPeriod() {
    const today = new Date();
    const days = Array.from({ length: 14 }, (_, i) => dateRow(i - 14, today));
    function observed(day, field) {
      const source = day.data.metricSources?.[field.key];
      if (source === "mixed") {
        const rows = window.healthDayLogs(day.key).filter(row => row.type === field.key);
        if (!rows.length || rows.some(row => !["manual", "watch", "legacy"].includes(row.source))) return null;
      } else if (!["manual", "watch", "legacy"].includes(source)) return null;
      const value = day.data[field.key];
      if (field.key === "feeling") return value?.mood || value?.body ? value : null;
      return Number.isFinite(value) ? value : null;
    }
    function historical(day, field) {
      const source = day.data.metricSources?.[field.key];
      return source === "legacy" || (source === "mixed" && window.healthDayLogs(day.key).some(log => log.type === field.key && log.source === "legacy"));
    }
    function entries(items, field) {
      return items.map(day => ({ ...day, value: observed(day, field), historical: historical(day, field) }));
    }
    const recent = days.slice(7);
    const previous = days.slice(0, 7);
    const metrics = fields.map(field => {
      const series = entries(recent, field);
      const active = series.filter(day => day.value !== null);
      const prior = entries(previous, field).filter(day => day.value !== null);
      const mean = group => group.length ? group.reduce((sum, day) => sum + day.value, 0) / group.length : null;
      return { ...field, series, active, prior, average: mean(active), baseline: mean(prior) };
    });
    return { recent, previous, metrics, feelings: entries(recent, feel).filter(day => day.value !== null), observed };
  }
  function rounded(metric, value) {
    const scale = 10 ** (metric.decimals || 0);
    return Math.round((value + Number.EPSILON) * scale) / scale;
  }
  function displayedChange(metric) {
    return rounded(metric, rounded(metric, metric.average) - rounded(metric, metric.baseline));
  }
  function valueText(metric, value) {
    if (value === null) return "尚无记录";
    if (metric.key === "sleep") {
      const minutes = Math.round(value);
      return Math.floor(minutes / 60) + "小时" + (minutes % 60 ? minutes % 60 + "分" : "");
    }
    return num(rounded(metric, value), metric.decimals) + " " + metric.unit;
  }
  function trendText(metric) {
    if (!metric.active.length) return "本期尚无记录";
    if (!metric.prior.length) return "上期尚无记录";
    if (metric.active.length < 3 || metric.prior.length < 3) return "可比较的记录天数较少";
    const change = displayedChange(metric);
    if (!change) return "两期日均值相同";
    return "日均" + (change > 0 ? "增加 " : "减少 ") + num(Math.abs(change), metric.decimals) + " " + metric.unit;
  }
  function insightTiles(period) {
    const grid = element("div", "rv-tiles");
    // Show two different metrics, favouring those with sufficient coverage to describe a pattern.
    const ranked = period.metrics.filter(metric => metric.active.length >= 2).sort((a, b) => b.active.length - a.active.length);
    ranked.slice(0, 2).forEach(metric => {
      const button = element("button", "rv-tile rv-" + metric.color);
      button.type = "button";
      button.onclick = () => window.showMetricDetail(metric.key);
      const heading = element("span", "rv-tile-head");
      const label = element("span", "rv-topic", metric.label);
      heading.append(glyph(metric.icon), label, element("span", "rv-source", dateRange(period.recent)));
      const title = element("strong", "rv-tile-title");
      const detail = element("span", "rv-tile-note");
      const peak = metric.active.reduce((best, row) => row.value > best.value ? row : best);
      const lowest = Math.min(...metric.active.map(row => row.value));
      const coverage = "已记录 " + metric.active.length + " / 7 天" + (metric.active.some(day => day.historical) ? " · 含历史记录" : "");
      if (metric.key === "steps" && peak.value !== lowest) {
        title.textContent = peak.label + "走了 " + valueText(metric, peak.value);
        detail.textContent =  "本期最高步数 · " + coverage;
        button.onclick = () => window.showDayRecords(peak.key);
      } else {
        title.textContent = (metric.key === "sleep" ? "平均睡眠 " : metric.label + "日均 ") + valueText(metric, metric.average);
        if (metric.active.length >= 3 && metric.prior.length >= 3) {
          detail.textContent = trendText(metric) + " · " + coverage;
        } else if (metric.key === "sleep" && peak.value !== lowest) {
          detail.textContent = "最长与最短一晚相差 " + num(peak.value-lowest) + " 分钟 · " + coverage;
        } else {
          detail.textContent = peak.value === lowest ? coverage + "，记录值相同" : "单日最高 " + valueText(metric, peak.value) + " · " + coverage;
        }
      }
      const bars = element("span", "rv-spark");
      bars.setAttribute("aria-hidden", "true");
      const max = Math.max(1, ...metric.active.map(row => row.value));
      for (const day of metric.series) {
        const bar = element("i", day.value === null ? "rv-missing" : "");
        bar.style.height = (day.value === null ? 5 : Math.max(6, 38 * day.value / max)) + "px";
        bars.append(bar);
      }
      button.append(heading, title, detail, bars);
      grid.append(button);
    });
    return grid;
  }
  function headlineFor(period) {
    const candidates = period.metrics.filter(metric => metric.active.length >= 2);
    if (!candidates.length) return null;

    // Prefer a change supported by both periods and their middle values.
    // A single unusual observation should not dominate the home page.
    function median(rows) {
      const sorted = rows.map(row => row.value).sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }
    function score(metric) {
      if (Math.min(metric.active.length, metric.prior.length) < 4) return 0;
      const difference = displayedChange(metric);
      const middleChange = median(metric.active) - median(metric.prior);
      if (difference * middleChange <= 0 || Math.abs(difference) < .5 * 10 ** -(metric.decimals || 0)) return 0;
      const scale = Math.max(metric.average, metric.baseline, 1);
      return Math.min(Math.abs(difference), Math.abs(middleChange)) / scale * Math.min(metric.active.length, metric.prior.length) / 7;
    }
    const ranked = candidates.map(metric => ({metric, score:score(metric)})).sort((a,b) =>
      b.score-a.score || b.metric.active.length-a.metric.active.length || b.metric.prior.length-a.metric.prior.length);
    const {metric,score:changeScore} = ranked[0];
    const day = metric.active.reduce((best,row) => Math.abs(row.value-metric.average) <= Math.abs(best.value-metric.average) ? row : best);
    const hasComparison = Math.min(metric.active.length, metric.prior.length) >= 4;
    const name = metric.key === "sleep" ? "睡眠时长" : metric.label;
    const change = displayedChange(metric);
    let headline;
    if (changeScore > 0) {
      headline = name + "日均" + (change > 0 ? "增加 " : "减少 ") + num(Math.abs(change),metric.decimals) + " " + metric.unit;
    } else if (hasComparison && valueText(metric,metric.average) === valueText(metric,metric.baseline)) {
      headline = "两期日均" + name + "均为 " + valueText(metric,metric.average);
    } else {
      headline = "有记录的日子里，" + name + "日均 " + valueText(metric,metric.average);
    }
    return {metric, day, headline, hasComparison};
  }
  function leadInsight(period) {
    const summary = headlineFor(period);
    if (!summary) return null;
    const {metric, day, headline, hasComparison} = summary;
    const box = element("article", "rv-lead rv-" + metric.color);
    const head = element("div", "rv-lead-head");
    head.append(glyph(metric.icon,19), element("span", "", "近一周健康提要"));
    const week = element("button","rv-lead-week","周回顾");
    week.type = "button";
    week.onclick = () => window.navigateTo("review");
    head.append(week);
    const title = element("h2", "", headline);
    const readings = element("div","rv-lead-readings");
    function addReading(range, count, average) {
      const line = element("div","rv-reading");
      line.append(element("span","",dateRange(range)), element("strong","",valueText(metric,average)), element("small","",count + "/7 天有记录"));
      readings.append(line);
    }
    addReading(period.recent, metric.active.length, metric.average);
    if (hasComparison) addReading(period.previous, metric.prior.length, metric.baseline);
    const open = element("button","rv-lead-detail","查看 " + day.label + "的原始记录");
    open.type = "button";
    open.onclick = () => window.showDayRecords(day.key, metric.key);
    box.append(head, title, readings, open);
    if ([...metric.active,...metric.prior].some(row => row.historical)) box.append(element("small","rv-legacy-note","含来源未注明的历史记录"));
    return box;
  }
  window.renderReviewCards = () => {
    const root = document.getElementById("insights");
    if (!root) return;
    const card = leadInsight(readPeriod());
    root.hidden = !card;
    root.replaceChildren(...(card ? [card] : []));
  };
  function cardHeading(title, meta) {
    const head = element("div", "rv-card-head");
    head.append(element("h2", "", title));
    if (meta) head.append(element("span", "rv-meta", meta));
    return head;
  }
  function dateRange(list) { return list[0].short + " – " + list.at(-1).short; }
  function comparisons(period) {
    const box = element("section", "rv-panel");
    const displayed = period.metrics.filter(metric => metric.active.length || metric.prior.length);
    const hasPrior = displayed.some(metric => metric.prior.length > 0);
    const hasLegacy = displayed.some(metric => [...metric.active,...metric.prior].some(day => day.historical));
    box.append(cardHeading(hasPrior ? "两周对照" : "本期指标", "日均仅计有记录的日期"));
    const scroll = element("div", "rv-table-scroll");
    const table = element("table", "rv-table");
    const thead = table.createTHead();
    const row = thead.insertRow();
    (hasPrior ? ["指标", dateRange(period.recent), dateRange(period.previous), "日均变化"] : ["指标", dateRange(period.recent) + " 日均", "记录范围"]).forEach(name => row.append(element("th", "", name)));
    const body = table.createTBody();
    if (!hasPrior) table.classList.add("rv-week-table");
    for (const metric of displayed) {
      const r = body.insertRow();
      const label = element("button", "rv-metric-link rv-" + metric.color);
      label.type = "button";
      label.onclick = () => window.showMetricDetail(metric.key);
      label.append(glyph(metric.icon, 15), element("span", "", metric.label));
      r.insertCell().append(label);
      const periods = [[metric.average, metric.active.length]];
      if (hasPrior) periods.push([metric.baseline, metric.prior.length]);
      for (const [value, count] of periods) {
        const cell = r.insertCell();
        cell.append(element("strong", "", value === null ? "—" : valueText(metric, value)), element("small", "", count + " / 7 天"));
      }
      const values = metric.active.map(day => day.value);
      const min = Math.min(...values), max = Math.max(...values);
      const detail = hasPrior ? trendText(metric) : min === max ? valueText(metric, max) : valueText(metric, min) + " 至 " + valueText(metric, max);
      r.insertCell().append(element("span", "rv-delta", detail));
    }
    scroll.append(table);
    box.append(scroll);
    if (hasLegacy) box.append(element("p", "rv-footnote", "包含来源未注明的历史记录。"));
    return box;
  }
  function coverage(period) {
    const box = element("section", "rv-panel");
    box.append(cardHeading("每日记录", dateRange(period.recent)));
    const grid = element("div", "rv-days");
    period.recent.forEach(day => {
      const types = allFields.filter(field => period.observed(day, field) !== null);
      const col = element(types.length ? "button" : "div", "rv-day");
      if (types.length) {
        col.type = "button";
        col.setAttribute("aria-label", day.label + "，已记录 " + types.map(type=>type.label).join("、") + "，查看当日记录");
        col.onclick = () => window.showDayRecords(day.key);
      }
      const bar = element("div", "rv-day-bar");
      bar.style.setProperty("--rv-load", (types.length / allFields.length * 100) + "%");
      col.append(element("strong", "", types.length + " 项"), bar, element("small", "", day.short));
      col.title = day.label + " · " + (types.map(type => type.label).join("、") || "尚无记录");
      grid.append(col);
    });
    const count = period.recent.filter(day => allFields.some(field => period.observed(day, field) !== null)).length;
    box.append(grid, element("p", "rv-footnote", "本期有 " + count + " 天留下了健康记录。"));
    return box;
  }
  function moods(period) {
    const box = element("section", "rv-panel rv-mood");
    box.append(cardHeading("身心感受", dateRange(period.recent) + " · " + period.feelings.length + " / 7 天"));
    const tags = element("div", "rv-feel-tags");
    for (const [key, label] of [["mood", "心情"], ["body", "身体"]]) {
      const counts = new Map();
      period.feelings.forEach(({ value }) => {
        if (value[key]) counts.set(value[key], (counts.get(value[key]) || 0) + 1);
      });
      const line = element("div", "rv-feel-line");
      line.append(element("strong", "", label));
      if (!counts.size) line.append(element("span", "rv-meta", "尚无记录"));
      [...counts].sort((a, b) => b[1] - a[1]).forEach(([name, n]) => line.append(element("span", "rv-feel-tag", name + " · " + n + " 天")));
      tags.append(line);
    }
    const link = element("button", "rv-text-button", "查看感受记录");
    link.type = "button";
    link.onclick = () => window.showMetricDetail("feeling");
    box.append(tags, element("p", "rv-footnote", "按每天最后一次记录的感受统计。"), link);
    return box;
  }
  window.renderReview = () => {
    const root = document.getElementById("secondary");
    const period = readPeriod();
    const view = element("div", "rv-page");
    const head = element("div", "rv-page-head");
    const title = element("div");
    title.append(element("h1", "", "健康周回顾"), element("p", "", "截至昨天的 7 天 " + dateRange(period.recent) + "　·　上期 " + dateRange(period.previous)));
    head.append(title);
    const hasRecent = period.recent.some(day => allFields.some(field => period.observed(day, field) !== null));
    const numeric = period.metrics.some(metric => metric.active.length || metric.prior.length);
    if (!hasRecent && !numeric) {
      const empty = element("section", "rv-panel rv-empty");
      const record = element("button", "primary", "记一笔");
      record.type = "button";
      record.onclick = () => window.openLog();
      empty.append(glyph("book",24), element("h2","","本期暂无健康记录"), element("p","", "每期统计到昨天。今天记下的睡眠、步数或感受，将在明天的回顾中出现。"), record);
      view.append(head, empty);
      root.replaceChildren(view);
      return;
    }
    const bottom = element("div", "rv-bottom");
    if (hasRecent) bottom.append(coverage(period));
    if (period.feelings.length) bottom.append(moods(period));
    view.append(head);
    const tiles = insightTiles(period);
    if (tiles.childElementCount) view.append(tiles);
    if (numeric) view.append(comparisons(period));
    if (bottom.childElementCount) view.append(bottom);
    root.replaceChildren(view);
  };
})();
