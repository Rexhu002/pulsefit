(() => {
  "use strict";

  const storageKey = "pulsefit-daily-v1";
  const metricInfo = {
    weight: { name: "体重", unit: "kg", icon: "weight", observation: true, decimal: true, max: 1000 },
    caffeine: { name: "咖啡因摄入", unit: "mg", icon: "caffeine", max: 10000, quick: [30, 80, 150] },
    mindful: { name: "正念时长", unit: "分钟", icon: "leaf", max: 1440, quick: [5, 10, 20] },
    distance: { name: "步行距离", unit: "km", icon: "distance", decimal: true, max: 1000, quick: [0.5, 1, 3] },
    restingHeartRate: { name: "静息心率", unit: "次/分钟", icon: "heart", watchOnly: true },
    hrv: { name: "心率变异性", unit: "ms", icon: "activity", watchOnly: true },
    sleep: { name: "睡眠时长", unit: "分钟", icon: "moon", max: 1440 },
    feeling: { name: "身心感受", unit: "", icon: "heart" },
    steps: { name: "步数", unit: "步", icon: "steps", max: 100000, quick: [500, 1000, 2000] },
    calories: { name: "活动消耗", unit: "千卡", icon: "flame", max: 10000, quick: [50, 100, 200] },
    minutes: { name: "运动时长", unit: "分钟", icon: "clock", max: 1440, quick: [15, 30, 45] },
    water: { name: "饮水量", unit: "毫升", icon: "droplet", max: 10000, quick: [150, 250, 500] }
  };
  const workoutInfo = {
    run: { name: "有氧运动", icon: "run" },
    strength: { name: "力量训练", icon: "dumbbell" },
    stretch: { name: "伸展放松", icon: "stretch" }
  };
  const dateKey = date => {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  };
  const today = () => dateKey(new Date());
  const uid = () => globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random().toString(36).slice(2);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const icon = (name, size = 20) => window.icon?.(name, size) || "";
  const format = value => Number(value).toLocaleString("zh-CN");
  const timeNow = () => new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
  const emptyDay = date => ({ date, metrics: { steps: 0, calories: 0, minutes: 0, water: 0 }, schedule: [], logs: [] });
  const moods = ["低落", "紧张", "平静", "愉快", "很棒"];
  const bodyStates = ["疲惫", "酸痛", "普通", "轻松", "精力充沛"];
  const sourceNames = { manual: "手动记录", demo: "示例数据", watch: "手表记录" };
  const seedEntries = [
    ["water", 500, "07:00"], ["minutes", 30, "08:00", "晨间有氧跑", "morning-run"],
    ["steps", 5200, "08:10"], ["calories", 315, "08:10"], ["water", 500, "10:00"],
    ["steps", 3232, "12:45"], ["minutes", 22, "12:45"], ["calories", 171, "12:45"], ["water", 500, "13:00"]
  ];
  const timestampAt = (day, time) => new Date(day + "T" + time + ":00").toISOString();
  function demoLog(day, type, amount, time, extras = {}) {
    day.logs.push({ id: uid(), type, amount, time, timestamp: timestampAt(day.date, time), source: "demo", mode: "increment", ...extras });
  }
  function demoDay() {
    const day = emptyDay(today());
    day.schedule = [
      { id: "morning-run", title: "晨间有氧跑", time: "07:30", duration: 30, type: "run", done: true },
      { id: "strength", title: "全身力量训练", time: "18:00", duration: 40, type: "strength", done: false },
      { id: "stretch", title: "睡前拉伸", time: "21:00", duration: 15, type: "stretch", done: false }
    ];
    for (const [type, amount, time, note = "", workoutId = null] of seedEntries) {
      demoLog(day, type, amount, time, { note, workoutId });
    }
    demoLog(day, "sleep", 452, "06:50", { mode: "total" });
    demoLog(day, "feeling", null, "08:15", { mood: "平静", body: "轻松" });
    return day;
  }
  function readDays() {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {}
    return null;
  }
  function demoHistory() {
    const current = demoDay();
    const history = { [current.date]: current };
    const recentCalories = [312, 564, 398, 672, 453, 286, 520, 341, 478, 605, 385, 498, 264];
    recentCalories.forEach((amount, offset) => {
      const date = new Date();
      date.setDate(date.getDate() - offset - 1);
      const day = emptyDay(dateKey(date));
      demoLog(day, "calories", amount, "19:00", { note: "每日活动消耗" });
      if (offset < 7) {
        demoLog(day, "sleep", [430, 462, 396, 448, 409, 480, 435][offset], "07:00", { mode: "total" });
        demoLog(day, "steps", [7120, 10560, 6800, 9320, 7450, 5940, 8200][offset], "20:00", { mode: "total" });
        demoLog(day, "water", [1750, 2000, 1500, 2250, 1250, 1500, 1800][offset], "20:05", { mode: "total" });
        demoLog(day, "minutes", [35, 60, 25, 50, 30, 20, 45][offset], "20:10", { mode: "total" });
      }
      history[day.date] = day;
    });
    return history;
  }
  function migrateLegacy(day) {
    if (!day.logs.some(log => !log.source)) return;
    const legacyMetrics = { ...day.metrics };
    const originalDay = day.schedule.some(workout => workout.id === "morning-run");
    const matched = new Set();
    for (const log of day.logs) {
      if (log.source) continue;
      const match = originalDay ? seedEntries.findIndex(([type, amount, time, note = "", workoutId = null], i) =>
        !matched.has(i) && log.type === type && log.amount === amount && log.time === time && (log.note || "") === note && (log.workoutId || null) === workoutId) : -1;
      const seededHistory = !originalDay && log.type === "calories" && log.time === "19:00" && log.note === "每日活动消耗";
      if (match !== -1) matched.add(match);
      log.source = match !== -1 || seededHistory ? "demo" : "manual";
      log.timestamp = timestampAt(day.date, log.time);
      log.mode = "increment";
    }
    // A previous mixed sample/manual total remains reproducible after the upgrade.
    for (const [type, amount] of Object.entries(legacyMetrics)) {
      const rows = day.logs.filter(row => row.type === type);
      if (rows.some(row => row.source === "demo") && rows.some(row => row.source === "manual")) {
        for (const row of rows) row.legacyCombined = true;
      }
    }
  }
  function newest(rows) {
    return rows.reduce((current, row) => !current || row.timestamp >= current.timestamp ? row : current, null);
  }
  function sourcesOf(rows) {
    const sources = new Set(rows.map(row => row.source));
    return sources.size === 0 ? null : sources.size > 1 ? "mixed" : sources.values().next().value;
  }
  function metricValue(day, type) {
    const rows = day?.logs.filter(row => row.type === type) || [];
    if (!rows.length) return { value: null, source: null };
    const real = rows.filter(row => row.source !== "demo");
    let active = real.length ? real : rows;
    if (metricInfo[type].watchOnly) {
      const last = newest(active.filter(row => row.source === "watch"));
      return { value: last?.amount ?? null, source: last ? "watch" : null };
    }
    if (metricInfo[type].observation) {
      const latest = newest(active);
      return { value: latest.amount, source: latest.source };
    }
    if (type === "feeling") {
      const last = newest(active);
      return { value: { mood: last.mood || "", body: last.body || "", time: last.time }, source: last.source };
    }
    const manualTotal = newest(active.filter(row => row.source === "manual" && row.mode === "total"));
    const watch = newest(active.filter(row => row.source === "watch"));
    if (watch && !manualTotal) return { value: watch.amount, source: "watch" };
    if (!manualTotal && real.length && active.every(row => row.source === "manual") && rows.some(row => row.legacyCombined)) {
      active = rows.filter(row => row.source === "manual" || row.legacyCombined);
    }
    const baseline = manualTotal || newest(active.filter(row => row.mode === "total"));
    const baselineIndex = baseline ? active.indexOf(baseline) : -1;
    const deltas = active.filter((row, index) => row.mode === "increment" &&
      (!baseline || row.timestamp > baseline.timestamp || (row.timestamp === baseline.timestamp && index > baselineIndex)));
    const total = (baseline?.amount ?? 0) + deltas.reduce((sum, row) => sum + row.amount, 0);
    return { value: metricInfo[type].decimal ? Number(total.toPrecision(14)) : total, source: sourcesOf(baseline ? [baseline, ...deltas] : deltas) };
  }
  function recalc(day) {
    for (const type of Object.keys(metricInfo)) {
      if (type !== "feeling") day.metrics[type] = metricValue(day, type).value ?? 0;
    }
    return day;
  }
  function hydrate(saved) {
    for (const day of Object.values(saved)) {
      migrateLegacy(day);
      recalc(day);
    }
    return saved;
  }
  let days = hydrate(readDays() || demoHistory());
  let persistent = true;
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(days)); }
    catch { persistent = false; }
  }
  function dayData(key = today()) { return days[key] ||= emptyDay(key); }
  save();
  Object.defineProperty(window, "appData", { configurable: true, get: dayData });
  window.getDailyCalories = key => days[key]?.metrics?.calories ?? 0;
  window.healthDay = (key = today()) => {
    const result = { metricSources: {} };
    for (const type of Object.keys(metricInfo)) {
      const record = metricValue(days[key], type);
      result[type] = record.value;
      result.metricSources[type] = record.source;
    }
    const active = new Set(Object.values(result.metricSources).filter(Boolean));
    result.source = active.size > 1 ? "mixed" : active.values().next().value || "manual";
    return result;
  };
  function displayValue(log) {
    if (log.type === "feeling") return [log.mood, log.body].filter(Boolean).join(" · ");
    if (log.type === "sleep") return Math.floor(log.amount / 60) + " 小时 " + log.amount % 60 + " 分钟";
    return format(log.amount) + " " + metricInfo[log.type].unit;
  }
  function logView(log, date) {
    return {
      id: log.id, date, type: log.type, label: metricInfo[log.type].name, amount: log.amount ?? null,
      value: displayValue(log), time: log.time, timestamp: log.timestamp, source: log.source,
      note: log.note || "", mode: log.mode, deviceId: log.deviceId, sourceId: log.sourceId, externalId: log.externalId
    };
  }
  const newestFirst = (a, b) => b.timestamp.localeCompare(a.timestamp);
  window.healthDayLogs = (key = today()) => (days[key]?.logs || [])
    .filter(log => Object.hasOwn(metricInfo, log.type)).reverse().sort(newestFirst).map(log => logView(log, key));
  window.healthCatalogLogs = type => {
    if (!Object.hasOwn(metricInfo, type)) return [];
    const logs = [];
    for (const day of Object.values(days)) {
      for (const log of day.logs) {
        if (log.type === type) logs.push(logView(log, day.date));
      }
    }
    return logs.reverse().sort(newestFirst);
  };
  function redraw() {
    window.renderAll?.();
    const section = document.querySelector("#secondary [data-secondary-view]");
    if (section) renderSecondary(section.dataset.secondaryView);
  }
  function mutate(fn, key = today()) {
    if (persistent) days = readDays() || days;
    const day = dayData(key);
    fn(day);
    recalc(day);
    save();
    redraw();
  }
  window.addEventListener("storage", event => {
    if (event.key !== storageKey) return;
    days = hydrate(readDays() || {});
    redraw();
  });
  function addRecord(day, type, amount, note = "", workoutId = null, stamp = new Date()) {
    day.logs.push({ id: uid(), type, amount, note, workoutId, source: "manual", mode: "increment",
      timestamp: stamp.toISOString(), time: stamp.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }) });
  }
  function watchId(...fields) { return JSON.stringify(fields); }
  const validId = value => typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= 128;
  function validAmount(info, amount, mode) {
    if (!Number.isFinite(amount) || amount < 0 || amount > (info.max ?? Infinity)) return false;
    if (info.watchOnly) return amount > 0;
    if (!info.decimal && !Number.isInteger(amount)) return false;
    return mode === "total" || amount > 0;
  }
  function prepareBatch(batch) {
    if (!batch || !validId(batch.deviceId) || !validId(batch.sourceId)) throw new TypeError("需要有效的设备和来源标识");
    if (!Array.isArray(batch.records) || batch.records.length > 1000 || !batch.records.length) throw new RangeError("每批应包含 1 至 1000 条记录");
    return batch.records.map(row => {
      if (!row || !validId(row.externalId) || !Object.hasOwn(metricInfo, row.type) || row.type === "feeling") throw new TypeError("记录标识或类型无效");
      const info = metricInfo[row.type];
      const mode = info.watchOnly || info.observation ? "observation" : "total";
      if (!validAmount(info, row.amount, mode)) throw new RangeError("记录数值超出范围");
      if (typeof row.timestamp !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(row.timestamp)) throw new TypeError("时间戳需为带时区的 ISO 日期时间");
      const observed = new Date(row.timestamp);
      const [year, month, day] = row.timestamp.slice(0, 10).split("-").map(Number);
      if (!Number.isFinite(observed.getTime()) || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() || observed.getTime() > Date.now() + 300000) throw new RangeError("记录日期无效或晚于当前时间");
      return {
        externalId: row.externalId, sourceId: batch.sourceId, deviceId: batch.deviceId,
        type: row.type, amount: row.amount, source: "watch", mode,
        timestamp: observed.toISOString(), time: observed.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }),
        date: dateKey(observed)
      };
    });
  }
  window.ingestWatchBatch = async batch => {
    const records = prepareBatch(batch);
    const commit = () => {
      const draft = readDays() || JSON.parse(JSON.stringify(days));
      const lookup = new Map();
      for (const day of Object.values(draft)) {
        for (const row of day.logs) {
          if (row.source === "watch") lookup.set(watchId(row.sourceId, row.deviceId, row.externalId), { day, row });
        }
      }
      const counts = { inserted: 0, updated: 0, skipped: 0 };
      const affected = new Set();
      const importedAt = new Date().toISOString();
      for (const record of records) {
        const fingerprint = watchId(record.sourceId, record.deviceId, record.externalId);
        const existing = lookup.get(fingerprint);
        if (existing && existing.row.type !== record.type) throw new TypeError("同一记录标识不能对应不同指标");
        if (existing && existing.row.timestamp > record.timestamp) { counts.skipped++; continue; }
        if (existing && existing.row.timestamp === record.timestamp) {
          if (existing.row.amount !== record.amount) throw new RangeError("同一时间戳的重复记录数值冲突");
          counts.skipped++;
          continue;
        }
        if (existing) {
          existing.day.logs = existing.day.logs.filter(row => row.id !== existing.row.id);
          affected.add(existing.day);
          counts.updated++;
        } else counts.inserted++;
        const day = draft[record.date] ||= emptyDay(record.date);
        const row = { ...record, id: existing?.row.id || uid(), importedAt, note: "" };
        day.logs.push(row);
        affected.add(day);
        lookup.set(fingerprint, { day, row });
      }
      if (affected.size) {
        for (const day of affected) recalc(day);
        localStorage.setItem(storageKey, JSON.stringify(draft));
        days = draft;
        persistent = true;
        redraw();
      }
      return counts;
    };
    return globalThis.navigator?.locks ? navigator.locks.request(storageKey, commit) : commit();
  };
  window.getImportedSources = () => {
    const sources = new Map();
    for (const day of Object.values(days)) {
      for (const row of day.logs) {
        if (row.source !== "watch") continue;
        const key = watchId(row.sourceId, row.deviceId);
        const device = sources.get(key) || { name: row.deviceId, deviceId: row.deviceId, sourceId: row.sourceId, count: 0, importedAt: "" };
        device.count++;
        if (row.importedAt > device.importedAt) device.importedAt = row.importedAt;
        sources.set(key, device);
      }
    }
    return Array.from(sources.values()).sort((a,b) => b.importedAt.localeCompare(a.importedAt));
  };
  window.getLatestWatchMeasurements = () => {
    const result = { restingHeartRate: null, hrv: null };
    for (const day of Object.values(days)) {
      for (const row of day.logs) {
        if (row.source !== "watch" || !Object.hasOwn(result, row.type)) continue;
        const last = result[row.type];
        if (!last || row.timestamp >= last.timestamp) {
          result[row.type] = { amount: row.amount, timestamp: row.timestamp, deviceId: row.deviceId, sourceId: row.sourceId };
        }
      }
    }
    return result;
  };
  let dialog;
  let toastTimeout;
  function toast(message) {
    let item = document.querySelector(".pf-toast");
    if (!item) {
      item = document.createElement("div");
      item.className = "pf-toast";
      item.setAttribute("role", "status");
      document.body.append(item);
    }
    item.textContent = persistent ? message : message + "（仅本次会话）";
    item.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => item.hidden = true, 2600);
  }
  function openDialog(title, body, onSubmit) {
    if (dialog) dialog.close();
    const el = document.createElement("dialog");
    el.className = "pf-dialog";
    el.setAttribute("aria-labelledby", "pf-dialog-title");
    el.innerHTML = '<div class="pf-dialog-head"><h2 id="pf-dialog-title">' + escapeHtml(title) + '</h2><button type="button" class="pf-close" aria-label="关闭">×</button></div><form class="pf-form">' + body + '</form>';
    document.body.append(el);
    dialog = el;
    el.querySelector(".pf-close").onclick = () => el.close();
    el.addEventListener("click", event => {
      const rect = el.getBoundingClientRect();
      if (event.target === el && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) el.close();
    });
    el.addEventListener("close", () => {
      el.remove();
      if (dialog === el) dialog = null;
    }, { once: true });
    el.querySelector("form").addEventListener("submit", event => {
      event.preventDefault();
      const result = onSubmit(new FormData(event.currentTarget), event.currentTarget);
      if (result !== false) el.close();
    });
    el.showModal();
    return el;
  }
  window.startBreathing = () => {
    const duration = 60000;
    const started = performance.now();
    const completedAt = new Date(Date.now() + duration);
    let completed = false;
    let saved = false;
    const el = openDialog("一分钟呼吸练习",
      '<div class="pf-breathe"><p class="pf-breathe-guide">吸气 4 秒，呼气 6 秒，重复 6 轮。</p>' +
      '<div class="pf-breathe-orbit"><span class="pf-breathe-orb" aria-hidden="true"></span>' +
      '<strong class="pf-breathe-phase" role="status" aria-live="polite" aria-atomic="true">吸气</strong></div>' +
      '<div class="pf-breathe-time" role="timer" aria-live="off">剩余 <b>1:00</b></div></div>' +
      '<div class="pf-breathe-actions"><button type="button" data-stop>结束练习</button>' +
      '<button type="submit" class="pf-primary" data-save hidden disabled>保存 1 分钟正念</button></div>',
      () => {
        if (!completed || saved || !el.open) return false;
        saved = true;
        mutate(day => addRecord(day, "mindful", 1, "一分钟呼吸练习", null, completedAt), dateKey(completedAt));
        toast("已保存 1 分钟正念");
      });
    const phase = el.querySelector(".pf-breathe-phase");
    const timer = el.querySelector(".pf-breathe-time b");
    const stop = el.querySelector("[data-stop]");
    const saveBtn = el.querySelector("[data-save]");
    const update = () => {
      if (!el.open || completed) return;
      const elapsed = Math.max(0, performance.now() - started);
      const remaining = Math.max(0, Math.ceil((duration - elapsed) / 1000));
      const label = remaining === 60 ? "1:00" : "0:" + String(remaining).padStart(2, "0");
      if (label !== timer.textContent) timer.textContent = label;
      if (elapsed >= duration) {
        completed = true;
        clearInterval(tick);
        el.querySelector(".pf-breathe").classList.add("is-complete");
        phase.textContent = "练习完成";
        stop.textContent = "关闭";
        saveBtn.hidden = false;
        saveBtn.disabled = false;
        return;
      }
      const nextPhase = elapsed % 10000 < 4000 ? "吸气" : "呼气";
      if (nextPhase !== phase.textContent) phase.textContent = nextPhase;
    };
    stop.onclick = () => el.close();
    const tick = setInterval(update, 150);
    document.addEventListener("visibilitychange", update);
    el.addEventListener("close", () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", update);
    }, { once: true });
    return el;
  };
  const optionList = (collection, selected) => Object.entries(collection).map(([key, item]) =>
    '<option value="' + key + '"' + (key === selected ? " selected" : "") + '>' + item.name + '</option>').join("");
  function options(values, selected) {
    return '<option value="">未选择</option>' + values.map(value => '<option' + (value === selected ? " selected" : "") + '>' + value + '</option>').join("");
  }
  function openLog(type, preset) {
    if (metricInfo[type]?.watchOnly) return viewObservation(type, newest(dayData().logs.filter(row => row.type === type)));
    if (Object.hasOwn(metricInfo, type)) return entryForm(type, today(), null, preset);
    const el = openDialog("添加健康记录", '<div class="pf-type-grid">' + ["sleep", "steps", "feeling", "water", "minutes", "calories", "weight", "caffeine", "mindful", "distance"].map(key =>
      '<button type="button" data-type="' + key + '"><span class="pf-glyph pf-' + key + '">' + icon(metricInfo[key].icon) + '</span>' + metricInfo[key].name + '</button>').join("") + '</div>', () => false);
    el.querySelectorAll("[data-type]").forEach(button => button.onclick = () => entryForm(button.dataset.type, today()));
  }
  function editHealthLog(key, id) {
    const log = days[key]?.logs.find(row => row.id === id);
    if (!log || !Object.hasOwn(metricInfo, log.type)) return;
    if (metricInfo[log.type].watchOnly) return viewObservation(log.type, log);
    entryForm(log.type, key, log);
  }
  function viewObservation(type, log) {
    const details = log ? '<dl class="pf-details"><div><dt>测量值</dt><dd>' + escapeHtml(displayValue(log)) +
      '</dd></div><div><dt>测量时间</dt><dd>' + escapeHtml(new Date(log.timestamp).toLocaleString("zh-CN", { hour12: false })) +
      '</dd></div><div><dt>设备</dt><dd>' + escapeHtml(log.deviceId) + '</dd></div><div><dt>来源</dt><dd>' +
      escapeHtml(log.sourceId) + '</dd></div></dl>' : '<p class="pf-empty">暂无设备测量记录。</p>';
    return openDialog(metricInfo[type].name, details + '<button class="pf-primary" type="submit">关闭</button>', () => true);
  }
  function entryForm(type, key, original = null, preset = null) {
    const info = metricInfo[type];
    const prior = window.healthDay(key);
    const hasWatch = days[key]?.logs.some(log => log.type === type && log.source === "watch");
    const editingWatch = original?.source === "watch";
    // Watch snapshots retain their identity for re-import. Corrections are manual overrides.
    const stamp = original?.time || timeNow();
    const sourceNote = editingWatch ? '<p class="pf-form-hint">' + (info.observation ? '将保留原始测量，并保存手动修正值。' : '将保存一条手动修正，作为本日总量。') + '</p>' : '';
    let controls = "";
    if (type === "feeling") {
      const current = original || (typeof preset === "string" ? { mood: preset } : preset) || {};
      controls = '<label>心情<select name="mood">' + options(moods, current.mood) + '</select></label><label>身体状态<select name="body">' +
        options(bodyStates, current.body) + '</select></label><span class="pf-form-hint">心情和身体状态至少选择一项。</span>';
    } else if (type === "sleep") {
      const minutes = original?.amount ?? prior.sleep ?? 450;
      controls = '<div class="pf-form-pair"><label>睡眠小时<input type="number" name="hours" min="0" max="24" step="1" required value="' + Math.floor(minutes / 60) + '"></label>' +
        '<label>分钟<input name="minutePart" type="number" min="0" max="59" step="1" required value="' + minutes % 60 + '"></label></div>' +
        '<p class="pf-form-hint">按醒来日期记录。保存后将更新这一晚的总时长。</p>';
    } else if (info.observation) {
      controls = '<label>' + info.name + '<div class="pf-input-unit"><input type="number" inputmode="decimal" required name="amount" min="0" max="' + info.max +
        '" step="any" value="' + (original?.amount ?? "") + '"><span>' + info.unit + '</span></div></label>';
    } else {
      const total = editingWatch || hasWatch || original?.mode === "total" || (!original && type === "steps");
      const amount = original?.amount ?? (total ? (prior[type] ?? info.quick[1]) : info.quick[1]);
      const allowIncrement = !editingWatch && !hasWatch;
      controls = '<label>记录方式<select name="mode"><option value="total"' + (total ? ' selected' : '') + '>当日总量</option>' +
        (allowIncrement ? '<option value="increment"' + (total ? '' : ' selected') + '>新增数量</option>' : '') + '</select></label>' +
        '<label>' + info.name + '<div class="pf-input-unit"><input type="number" inputmode="' + (info.decimal ? 'decimal' : 'numeric') + '" required name="amount" min="0" max="' + info.max + '" step="' + (info.decimal ? 'any' : '1') + '" value="' + amount +
        '"><span>' + info.unit + '</span></div></label>' +
        (hasWatch && !editingWatch ? '<span class="pf-form-hint">已有手表记录，保存的当日总量将优先显示。</span>' : '');
    }
    const title = (original ? "编辑" : "记录") + info.name;
    const el = openDialog(title, sourceNote + controls + '<div class="pf-form-pair"><label>日期<input type="date" name="day" max="' + today() + '" value="' + key +
      '" required' + (original ? ' readonly' : '') + '></label><label>时间<input type="time" required name="time" value="' + stamp + '"></label></div>' +
      '<label>备注 <span class="pf-optional">（选填）</span><input name="note" maxlength="80" value="' + escapeHtml(original?.note || "") + '"></label>' +
      '<button class="pf-primary" type="submit">保存记录</button>', (form, formEl) => {
      const chosenDay = form.get("day");
      const chosenTime = form.get("time");
      let amount = null;
      const mode = info.observation ? "observation" : type === "sleep" || editingWatch ? "total" : form.get("mode") || "increment";
      const mood = form.get("mood") || "", body = form.get("body") || "";
      if (type === "feeling" && !mood && !body) {
        const field = formEl.elements.mood;
        field.setCustomValidity("请选择心情或身体状态");
        field.reportValidity();
        formEl.onchange = () => field.setCustomValidity("");
        return false;
      }
      if (type !== "feeling") {
        amount = type === "sleep" ? Number(form.get("hours")) * 60 + Number(form.get("minutePart")) : Number(form.get("amount"));
        if (!validAmount(info, amount, mode)) {
          const field = formEl.elements.amount || formEl.elements.hours;
          field.setCustomValidity("请填写有效数值，最大为 " + info.max + " " + info.unit);
          field.reportValidity();
          formEl.oninput = () => field.setCustomValidity("");
          return false;
        }
      }
      const observed = original && chosenDay === key && chosenTime === original.time
        ? new Date(original.timestamp) : new Date(chosenDay + "T" + chosenTime + ":00");
      if (!original && dateKey(observed) === today() && chosenTime === timeNow()) observed.setSeconds(new Date().getSeconds(), new Date().getMilliseconds());
      mutate(day => {
        const existing = original && !editingWatch ? day.logs.find(row => row.id === original.id) : null;
        const entry = { id: existing?.id || uid(), type, source: "manual", mode, amount, mood, body,
          timestamp: observed.toISOString(), time: chosenTime, note: String(form.get("note")).trim(), workoutId: existing?.workoutId || null };
        if (type === "sleep") {
          day.logs = day.logs.filter(row => row.type !== "sleep" || row.source === "watch");
          day.logs.push(entry);
        } else if (existing) {
          Object.assign(existing, entry);
          if (existing.workoutId) {
            const workout = day.schedule.find(item => item.id === existing.workoutId);
            if (workout) workout.duration = amount;
          }
        } else day.logs.push(entry);
      }, chosenDay);
      toast("健康记录已保存");
    });
    return el;
  }
  window.editHealthLog = editHealthLog;
  function addWorkout() {
    openDialog("添加训练",
      '<label>训练名称<input name="title" maxlength="36" required placeholder="例如，傍晚慢跑"></label>' +
      '<label>训练类型<select name="type">' + optionList(workoutInfo, "run") + '</select></label>' +
      '<div class="pf-form-pair"><label>开始时间<input type="time" required name="time" value="18:30"></label>' +
      '<label>预计时长<div class="pf-input-unit"><input name="duration" type="number" min="1" max="1440" step="1" required value="30"><span>分钟</span></div></label></div>' +
      '<button class="pf-primary" type="submit">加入今日计划</button>',
      (form, formEl) => {
        const title = String(form.get("title")).trim();
        if (!title) {
          const field = formEl.elements.title;
          field.setCustomValidity("请输入训练名称");
          field.reportValidity();
          field.oninput = () => field.setCustomValidity("");
          return false;
        }
        mutate(day => {
          day.schedule.push({ id: uid(), title, type: form.get("type"), time: form.get("time"), duration: Number(form.get("duration")), done: false });
          day.schedule.sort((a, b) => a.time.localeCompare(b.time));
        });
        toast("训练已加入今日计划");
      });
  }
  const workoutGlyph = workout => {
    const info = workoutInfo[workout.type] || workoutInfo.run;
    return '<span class="pf-glyph pf-' + (workoutInfo[workout.type] ? workout.type : "run") + '">' + icon(info.icon, 24) + '</span>';
  };
  function showWorkout(index) {
    const workout = dayData().schedule[index];
    if (!workout) return;
    const done = workout.done;
    openDialog(workout.title,
      '<div class="pf-detail-type">' + workoutGlyph(workout) + '<strong>' + (workoutInfo[workout.type]?.name || "训练") + '</strong>' +
      '<span class="pf-status ' + (done ? "complete" : "") + '">' + (done ? "已完成" : "待完成") + '</span></div>' +
      '<dl class="pf-details"><div><dt>计划时间</dt><dd>今天 ' + escapeHtml(workout.time) + '</dd></div><div><dt>训练时长</dt><dd>' + format(workout.duration) + ' 分钟</dd></div></dl>' +
      '<button class="pf-primary ' + (done ? "pf-subtle" : "") + '" type="submit">' + (done ? "撤销完成" : "完成训练并记录时长") + '</button>',
      () => {
        mutate(day => {
          const current = day.schedule.find(row => row.id === workout.id);
          if (!current || current.done !== done) return;
          if (!done) addRecord(day, "minutes", current.duration, current.title, current.id);
          else {
            day.logs = day.logs.filter(item => item.workoutId !== current.id);
          }
          current.done = !done;
        });
        toast(done ? "已撤销训练完成记录" : "训练完成，运动时长已更新");
      });
  }
  let filter = "all";
  function renderSecondary(view) {
    const host = document.getElementById("secondary");
    if (!host || (view !== "plan" && view !== "records")) return;
    const plan = view === "plan";
    const data = dayData();
    const heading = plan ? "训练计划" : "健康记录";
    const done = data.schedule.filter(workout => workout.done).length;
    const shell = document.createElement("section");
    shell.className = "pf-secondary";
    shell.dataset.secondaryView = view;
    shell.innerHTML = '<header class="pf-view-header"><div><div class="pf-eyebrow">' + (plan ? "TRAINING PLAN" : "HEALTH RECORDS") + '</div><h1>' + heading + '</h1></div>' +
      '<button type="button" class="pf-primary pf-create"><span aria-hidden="true">＋</span>' + (plan ? "添加训练" : "添加记录") + '</button></header>';
    const card = document.createElement("div");
    card.className = "pf-list-card";
    if (plan) {
      card.innerHTML = '<div class="pf-card-head"><h2>今日训练</h2><span class="pf-progress-label">已完成 ' + done + ' / ' + data.schedule.length + '</span></div>' +
        '<div class="pf-progress"><i style="width:' + (data.schedule.length ? done / data.schedule.length * 100 : 0) + '%"></i></div>' +
        (data.schedule.length ? data.schedule.map((row, i) => '<button class="pf-workout-row" data-workout="' + i + '">' + workoutGlyph(row) +
        '<span class="pf-row-title"><strong>' + escapeHtml(row.title) + '</strong><small>' + escapeHtml(row.time) + ' · ' + format(row.duration) + ' 分钟</small></span>' +
        '<span class="pf-status ' + (row.done ? "complete" : "") + '">' + (row.done ? "已完成" : "待完成") + '</span>' +
        '<span class="pf-chevron" aria-hidden="true">›</span></button>').join("") : '<p class="pf-empty">今天还没有训练计划。</p>');
      card.querySelectorAll("[data-workout]").forEach(button => button.onclick = () => showWorkout(Number(button.dataset.workout)));
    } else {
      const groups = Object.values(days).filter(day => day?.logs?.length).sort((a, b) => String(b.date).localeCompare(a.date));
      const logList = groups.map(day => {
        const logs = day.logs.filter(log => metricInfo[log.type] && (filter === "all" || log.type === filter)).reverse().sort((a, b) => b.time.localeCompare(a.time));
        if (!logs.length) return "";
        return '<h3 class="pf-log-day">' + (day.date === today() ? "今天 · " : "") + escapeHtml(day.date) + '</h3>' +
          logs.map(log => {
            const info = metricInfo[log.type];
            return '<button type="button" class="pf-record-row" data-date="' + escapeHtml(day.date) + '" data-entry="' + escapeHtml(log.id) + '"><span class="pf-glyph pf-' + log.type + '">' + icon(info.icon, 21) + '</span><span class="pf-row-title"><strong>' + escapeHtml(log.note || info.name) + '</strong>' +
              '<small>' + escapeHtml(log.time) + ' · ' + sourceNames[log.source] + (log.note ? ' · ' + info.name : '') + '</small></span><b>' + escapeHtml(displayValue(log)) + '</b><span class="pf-chevron" aria-label="查看记录">›</span></button>';
          }).join("");
      }).join("");
      card.innerHTML = '<div class="pf-card-head"><h2>记录明细</h2><select aria-label="筛选记录类型" class="pf-filter"><option value="all">全部类型</option>' +
        optionList(metricInfo, filter) + '</select></div>' + (logList || '<p class="pf-empty">暂无此类记录。</p>');
      card.querySelectorAll("[data-entry]").forEach(button => button.onclick = () => editHealthLog(button.dataset.date, button.dataset.entry));
      card.querySelector("select").onchange = event => { filter = event.target.value; renderSecondary("records"); };
    }
    shell.append(card);
    host.replaceChildren(shell);
    shell.querySelector(".pf-create").onclick = () => plan ? addWorkout() : openLog();
  }
  window.openLog = openLog;
  window.showWorkout = showWorkout;
  window.openPlan = () => window.navigateTo?.("plan");
  window.renderSecondary = renderSecondary;
})();
