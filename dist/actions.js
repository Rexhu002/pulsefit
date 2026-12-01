(() => {
  "use strict";

  const isMockWorkspace = Boolean(window.location?.search && new URLSearchParams(window.location.search).get("demo") === "1");
  window.isMockWorkspace = isMockWorkspace;
  const storageKey = isMockWorkspace ? "pulsefit-sandbox-v1" : "pulsefit-personal-v2";
  const legacyStorageKey = "pulsefit-daily-v1";
  const metricInfo = {
    weight: { name: "体重", unit: "kg", icon: "weight", observation: true, decimal: true, max: 1000 },
    caffeine: { name: "咖啡因摄入", unit: "mg", icon: "caffeine", max: 10000 },
    mindful: { name: "正念时长", unit: "分钟", icon: "leaf", max: 1440 },
    distance: { name: "步行距离", unit: "km", icon: "distance", decimal: true, max: 1000 },
    restingHeartRate: { name: "静息心率", unit: "次/分钟", icon: "heart", watchOnly: true },
    hrv: { name: "心率变异性", unit: "ms", icon: "activity", watchOnly: true },
    sleep: { name: "睡眠时长", unit: "分钟", icon: "moon", max: 1440 },
    feeling: { name: "身心感受", unit: "", icon: "heart" },
    steps: { name: "步数", unit: "步", icon: "steps", max: 100000 },
    calories: { name: "活动消耗", unit: "千卡", icon: "flame", max: 10000 },
    minutes: { name: "运动时长", unit: "分钟", icon: "clock", max: 1440 },
    water: { name: "饮水量", unit: "毫升", icon: "droplet", max: 10000 }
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
  const emptyDay = date => ({ date, metrics: {}, schedule: [], logs: [] });
  const moods = ["低落", "紧张", "平静", "愉快", "很棒"];
  const bodyStates = ["疲惫", "酸痛", "普通", "轻松", "精力充沛"];
  const sourceNames = { manual: "手动记录", watch: "手表记录", legacy: "历史记录" };
  const sampleSources = new Set(["demo", "sample", "example", "示例"]);
  // Only starter plans used fixed IDs. User-created plans have generated IDs.
  const starterWorkoutIds = new Set(["morning-run", "strength", "stretch"]);
  let persistent = true;
  let seededThrough = "";
  function serialize(data) {
    return JSON.stringify(isMockWorkspace ? { through: seededThrough, days: data } : data);
  }
  function readSandbox(raw) {
    const snapshot = raw ? JSON.parse(raw) : null;
    const saved = snapshot?.days ?? {};
    seededThrough = snapshot?.through || "";
    const changed = window.refreshMockHealthDays
      ? window.refreshMockHealthDays(saved, new Date(), seededThrough)
      : seededThrough < today();
    if (changed || seededThrough < today()) {
      if (!window.refreshMockHealthDays) {
        const fresh = window.createMockHealthDays(new Date(), seededThrough);
        for (const [date, day] of Object.entries(fresh)) saved[date] ??= day;
      }
      if (seededThrough < today()) seededThrough = today();
      try { localStorage.setItem(storageKey, serialize(saved)); }
      catch { persistent = false; }
    }
    return hydrate(saved);
  }
  function readDays() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (isMockWorkspace) return readSandbox(raw);
      const parsed = JSON.parse(raw ?? localStorage.getItem(legacyStorageKey));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return hydrate(parsed);
    } catch { }
    return null;
  }
  function preparePersonalDay(day) {
    day.logs = (day.logs || []).filter(row => !row.mock && !sampleSources.has(row.source));
    day.schedule = (day.schedule || []).filter(row => !row.mock && !sampleSources.has(row.source) && (row.source || !starterWorkoutIds.has(row.id)));
    for (const row of day.logs) {
      // Untagged old entries cannot be attributed from matching amounts or times.
      row.source ||= "legacy";
      if (!row.timestamp) {
        const observed = new Date(day.date + "T" + row.time + ":00");
        row.timestamp = Number.isFinite(observed.getTime()) ? observed.toISOString() : "";
      }
      row.mode ||= "increment";
    }
    day.metrics ||= {};
    return recalc(day);
  }
  function newest(rows) {
    return rows.reduce((current, row) => !current || row.timestamp >= current.timestamp ? row : current, null);
  }
  function sourcesOf(rows) {
    const sources = new Set(rows.map(row => row.source));
    return sources.size === 0 ? null : sources.size > 1 ? "mixed" : sources.values().next().value;
  }
  function metricValue(day, type) {
    const active = day?.logs.filter(row => row.type === type) || [];
    if (!active.length) return { value: null, source: null };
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
    const baseline = manualTotal || newest(active.filter(row => row.mode === "total"));
    const baselineIndex = baseline ? active.indexOf(baseline) : -1;
    const deltas = active.filter((row, index) => row.mode === "increment" &&
      (!baseline || row.timestamp > baseline.timestamp || (row.timestamp === baseline.timestamp && index > baselineIndex)));
    const total = (baseline?.amount ?? 0) + deltas.reduce((sum, row) => sum + row.amount, 0);
    return { value: metricInfo[type].decimal ? Number(total.toPrecision(14)) : total, source: sourcesOf(baseline ? [baseline, ...deltas] : deltas) };
  }
  function recalc(day) {
    for (const type of Object.keys(metricInfo)) {
      if (type !== "feeling") day.metrics[type] = metricValue(day, type).value;
    }
    return day;
  }
  function hydrate(saved) {
    for (const day of Object.values(saved)) {
      if (isMockWorkspace) recalc(day);
      else preparePersonalDay(day);
    }
    return saved;
  }
  let days = readDays() || (isMockWorkspace ? readSandbox(null) : {});
  function save() {
    try { localStorage.setItem(storageKey, serialize(days)); }
    catch { persistent = false; }
  }
  function dayData(key = today()) { return days[key] ||= recalc(emptyDay(key)); }
  Object.defineProperty(window, "appData", { configurable: true, get: dayData });
  window.getDailyCalories = key => days[key]?.metrics?.calories ?? null;
  window.healthDay = (key = today()) => {
    const result = { metricSources: {} };
    for (const type of Object.keys(metricInfo)) {
      const record = metricValue(days[key], type);
      result[type] = record.value;
      result.metricSources[type] = record.source;
    }
    const active = new Set(Object.values(result.metricSources).filter(Boolean));
    result.source = active.size > 1 ? "mixed" : active.values().next().value ?? null;
    return result;
  };
  function displayValue(log) {
    if (log.type === "feeling") return [log.mood, log.body].filter(Boolean).join(" · ");
    if (log.type === "sleep") return Math.floor(log.amount / 60) + " 小时 " + log.amount % 60 + " 分钟";
    return format(log.amount) + " " + metricInfo[log.type].unit;
  }
  function logView(log, date) {
    return {
      id: log.id, date, type: log.type, label: metricInfo[log.type].name, amount: log.amount ?? null, mock: Boolean(log.mock),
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
    renderUndo();
    window.renderAll?.();
    const section = document.querySelector("#secondary [data-secondary-view]");
    if (section) renderSecondary(section.dataset.secondaryView);
  }
  function mutate(fn, key = today()) {
    if (persistent) days = readDays() || days;
    const day = dayData(key);
    if (fn(day) === false) return false;
    recalc(day);
    save();
    redraw();
    return true;
  }
  window.addEventListener("storage", event => {
    if (event.key !== null && event.key !== storageKey && (isMockWorkspace || event.key !== legacyStorageKey)) return;
    days = readDays() || {};
    redraw();
  });
  if (isMockWorkspace) {
    const refreshSandbox = () => {
      if (!persistent || document.hidden) return;
      const fresh = readDays();
      if (fresh && JSON.stringify(fresh) !== JSON.stringify(days)) {
        days = fresh;
        redraw();
      }
    };
    document.addEventListener("visibilitychange", refreshSandbox);
    window.addEventListener("focus", refreshSandbox);
    setInterval(refreshSandbox, 60000);
  }
  function addRecord(day, type, amount, note = "", workoutId = null, stamp = new Date()) {
    if (dateKey(stamp) !== day.date) stamp = new Date(day.date + "T" + timeNow() + ":00");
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
  const workspaceName = isMockWorkspace ? "sandbox" : "personal";
  const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
  const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const isoPattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  const objectValue = value => value && typeof value === "object" && !Array.isArray(value);
  function requireImport(condition, message) {
    if (!condition) throw new TypeError(message);
  }
  function validDateKey(key) {
    if (typeof key !== "string" || !dayPattern.test(key)) return false;
    const stamp = new Date(key + "T00:00:00Z");
    return Number.isFinite(stamp.getTime()) && stamp.toISOString().slice(0, 10) === key;
  }
  function importStamp(value) {
    requireImport(typeof value === "string" && isoPattern.test(value) && validDateKey(value.slice(0, 10)), "记录时间戳无效");
    const stamp = new Date(value);
    requireImport(Number.isFinite(stamp.getTime()), "记录时间戳无效");
    return stamp.toISOString();
  }
  function importBase() {
    if (!persistent) return structuredClone(days);
    let raw;
    try { raw = localStorage.getItem(storageKey) ?? (isMockWorkspace ? null : localStorage.getItem(legacyStorageKey)); }
    catch { return structuredClone(days); }
    if (raw === null) return structuredClone(days);
    const saved = JSON.parse(raw);
    const storedDays = isMockWorkspace ? saved.days : saved;
    requireImport(objectValue(storedDays), "本机数据格式有误，无法合并");
    // Reading an import preview must not trigger simulated clock updates or a storage write.
    return hydrate(storedDays);
  }
  function takeLog(row, key, existing) {
    requireImport(typeof row.type === "string" && typeof row.source === "string", "指标和来源必须是文本");
    const info = metricInfo[row.type];
    requireImport(Object.hasOwn(metricInfo, row.type) && (row.date === undefined || row.date === key), "指标或记录日期无效");
    requireImport(Object.hasOwn(sourceNames, row.source), "记录来源无效");
    requireImport(typeof row.time === "string" && clockPattern.test(row.time), "记录的本地时间无效");
    const timestamp = importStamp(row.timestamp);
    const instant = Date.parse(timestamp);
    if (!existing) requireImport(Math.floor(instant / 60000) <= Math.floor(Date.now() / 60000) + (row.source === "watch" ? 5 : 0),
      "记录时间晚于当前时间，请在记录时间到达后重试");
    // Backups keep the original local date, including when restored in another timezone.
    const wallMinute = Date.parse(key + "T" + row.time + ":00Z") / 60000;
    requireImport(Math.abs(wallMinute - Math.floor(instant / 60000)) <= 14 * 60, "记录日期、时间与时间戳不一致");
    const note = row.note ?? "";
    requireImport(typeof note === "string" && note.length <= 80, "备注长度超过限制");
    const log = { id: row.id, type: row.type, source: row.source, mode: row.mode, amount: row.amount, time: row.time, timestamp, note };
    if (row.type === "feeling") {
      const mood = row.mood || "", body = row.body || "";
      requireImport(row.source !== "watch" && (!mood || moods.includes(mood)) && (!body || bodyStates.includes(body)) && (mood || body) &&
        (row.mode === "observation" || row.mode === "increment") && row.amount == null, "身心感受记录无效");
      Object.assign(log, { amount: null, mood, body });
    } else {
      const observation = info.observation || info.watchOnly;
      const validMode = observation ? row.mode === "observation" : row.mode === "total" ||
        (row.mode === "increment" && row.source !== "watch" && row.type !== "sleep");
      requireImport(validMode && (!info.watchOnly || row.source === "watch") && validAmount(info, row.amount, row.mode), "记录数值或统计方式无效");
    }
    if (row.source === "watch") {
      requireImport([row.sourceId, row.deviceId, row.externalId].every(validId), "设备记录缺少有效来源标识");
      Object.assign(log, { sourceId: row.sourceId, deviceId: row.deviceId, externalId: row.externalId, date: key });
      if (row.importedAt) log.importedAt = importStamp(row.importedAt);
    }
    if (row.workoutId != null) {
      requireImport(validId(row.workoutId) && row.type === "minutes" && row.mode === "increment", "关联训练标识无效");
      log.workoutId = row.workoutId;
    }
    return log;
  }
  function takeEntity(row, key, kind, existing = false) {
    requireImport(objectValue(row) && validId(row.id), "缺少有效记录标识");
    requireImport((row.mock == null || typeof row.mock === "boolean") && (!row.mock || isMockWorkspace), "模拟数据不能进入个人空间");
    let result;
    if (kind === "records") result = takeLog(row, key, existing);
    else {
      const source = row.source ?? "legacy";
      requireImport(["manual", "legacy"].includes(source) && typeof row.type === "string" && Object.hasOwn(workoutInfo, row.type) && typeof row.title === "string" &&
        row.title.trim() && row.title.length <= 36 && typeof row.time === "string" && clockPattern.test(row.time) &&
        Number.isInteger(row.duration) && row.duration >= 1 && row.duration <= 1440 && typeof row.done === "boolean", "训练计划格式无效");
      result = { id: row.id, title: row.title, type: row.type, source, time: row.time, duration: row.duration, done: row.done };
    }
    if (row.mock) result.mock = true;
    if (row.mock && row.mockEdited) result.mockEdited = true;
    return result;
  }
  window.readHealthSnapshot = () => {
    const snapshot = {version: 1, workspace: workspaceName, days: {}};
    for (const [key, day] of Object.entries(importBase())) {
      if (!day.logs.length && !day.schedule.length) continue;
      requireImport(validDateKey(key), "本机记录日期无效");
      snapshot.days[key] = {
        logs: day.logs.map(row => takeEntity(row, key, "records", true)),
        schedule: day.schedule.map(row => takeEntity(row, key, "plans"))
      };
    }
    return snapshot;
  };
  function snapshotEntities(snapshot) {
    requireImport(objectValue(snapshot) && snapshot.version === 1 && objectValue(snapshot.days), "不支持的备份文件格式");
    requireImport(snapshot.workspace === workspaceName, "备份所属空间与当前空间不一致");
    const entries = [];
    const keys = Object.keys(snapshot.days);
    requireImport(keys.length <= 36525, "备份日期数量超过限制");
    for (const key of keys) {
      const day = snapshot.days[key];
      requireImport(validDateKey(key) && objectValue(day) && (day.date === undefined || day.date === key) &&
        Array.isArray(day.logs) && Array.isArray(day.schedule), "备份日期或内容无效");
      requireImport(entries.length + day.logs.length + day.schedule.length <= 100000, "单次导入最多支持十万条记录与计划");
      for (const row of day.logs) entries.push({key, kind: "records", row: takeEntity(row, key, "records")});
      for (const row of day.schedule) entries.push({key, kind: "plans", row: takeEntity(row, key, "plans")});
    }
    return entries;
  }
  function entityContent(entity) {
    const {id, importedAt, ...data} = entity.row;
    return JSON.stringify([entity.key, entity.kind, data]);
  }
  function mergeEntities(entries, commit) {
    const draft = importBase();
    const ids = new Map(), deviceKeys = new Map(), completions = new Map(), removed = new Set();
    const deviceKey = row => watchId(row.sourceId, row.deviceId, row.externalId);
    const index = entity => {
      const row = entity.row;
      ids.set(row.id, entity);
      if (row.source === "watch") deviceKeys.set(deviceKey(row), entity);
      if (row.workoutId) completions.set(row.workoutId, entity);
    };
    for (const [key, day] of Object.entries(draft)) {
      for (const row of day.logs) index({ key, kind: "records", row });
      for (const row of day.schedule) index({ key, kind: "plans", row });
      for (const undo of day.removedLogs || []) if (Date.now() - undo.removedAt < undoLifetime) removed.add(undo.record.id);
    }
    const counters = () => ({ inserted: 0, skipped: 0, conflicts: 0 });
    const result = { ...counters(), committed: false, records: counters(), plans: counters() };
    const affected = new Set();
    function count(kind, decision) { result[kind][decision]++; result[decision]++; }
    for (const incoming of entries) {
      const { key, kind, row } = incoming;
      const byId = ids.get(row.id);
      const byDevice = row.source === "watch" && deviceKeys.get(deviceKey(row));
      const existing = byId || byDevice;
      if (removed.has(row.id) || (byId && byDevice && byId !== byDevice)) {
        count(kind, "conflicts");
      } else if (existing) {
        let matches = false;
        if (existing.key === key && existing.kind === kind) {
          const normalized = takeEntity(existing.row, key, kind, true);
          matches = entityContent({key, kind, row: normalized}) === entityContent(incoming);
        }
        count(kind, matches ? "skipped" : "conflicts");
        if (matches && !byId) ids.set(row.id, existing);
      } else if (row.workoutId && completions.has(row.workoutId)) {
        count(kind, "conflicts");
      } else {
        const day = draft[key] ||= emptyDay(key);
        day[kind === "records" ? "logs" : "schedule"].push(row);
        affected.add(day);
        index(incoming);
        count(kind, "inserted");
      }
    }
    if (commit && !result.conflicts) {
      if (affected.size) {
        for (const day of affected) { recalc(day); day.schedule.sort((a,b) => a.time.localeCompare(b.time)); }
        localStorage.setItem(storageKey, serialize(draft));
        days = draft;
        persistent = true;
        redraw();
      }
      result.committed = true;
    }
    return result;
  }
  window.mergeHealthSnapshot = async (snapshot, {commit = false} = {}) => {
    requireImport(typeof commit === "boolean", "无效的导入操作");
    const entries = snapshotEntities(snapshot);
    const merge = () => mergeEntities(entries, commit);
    return commit && globalThis.navigator?.locks ? navigator.locks.request(storageKey, merge) : merge();
  };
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
      const draft = (persistent && readDays()) || JSON.parse(JSON.stringify(days));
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
        localStorage.setItem(storageKey, serialize(draft));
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
          result[row.type] = { amount: row.amount, timestamp: row.timestamp, date: day.date, time: row.time, deviceId: row.deviceId, sourceId: row.sourceId, mock: Boolean(row.mock) };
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
  const undoLifetime = 10 * 60 * 1000;
  let expiryTimer;
  function discardExpired() {
    if (persistent) days = readDays() || days;
    let changed = false;
    for (const day of Object.values(days)) {
      if (!day.removedLogs?.length) continue;
      const fresh = day.removedLogs.filter(item => Date.now() - item.removedAt < undoLifetime);
      if (fresh.length !== day.removedLogs.length) { day.removedLogs = fresh; changed = true; }
    }
    if (changed) save();
    renderUndo();
  }
  function renderUndo() {
    clearTimeout(expiryTimer);
    const recent = Object.values(days).flatMap(day => (day.removedLogs || [])
      .filter(item => Date.now() - item.removedAt < undoLifetime)
      .map(item => ({ day: day.date, item }))).sort((a, b) => b.item.removedAt - a.item.removedAt);
    let bar = document.querySelector(".pf-entry-undo");
    if (!recent.length) { bar?.remove(); return; }
    if (!bar) {
      bar = document.createElement("aside");
      bar.className = "pf-entry-undo";
      bar.setAttribute("aria-label", "已删除的记录");
      bar.innerHTML = '<span role="status"></span><button type="button" data-undo>撤销删除</button><button type="button" data-dismiss aria-label="关闭撤销提示">×</button>';
      document.body.append(bar);
    }
    expiryTimer = setTimeout(discardExpired, Math.max(1, recent.at(-1).item.removedAt + undoLifetime - Date.now()));
    const { day: key, item } = recent[0];
    const label = metricInfo[item.record.type]?.name || "健康";
    bar.querySelector("span").textContent = "已删除" + label + "记录" + (recent.length > 1 ? "（" + recent.length + " 条可撤销）" : "");
    bar.querySelector("[data-undo]").onclick = () => {
      let issue = "";
      mutate(day => {
        const removed = day.removedLogs?.find(r => r.record.id === item.record.id && r.removedAt === item.removedAt);
        if (!removed || Date.now() - removed.removedAt >= undoLifetime) { issue = "撤销时间已结束"; return false; }
        const record = { ...removed.record };
        if (Object.values(days).some(d => d.logs.some(r => r.id === record.id))) { issue = "这条记录已经存在"; return false; }
        const linked = record.workoutId && day.schedule.find(w => w.id === record.workoutId);
        if (linked && day.logs.some(r => r.workoutId === linked.id)) { issue = "该训练已有新的完成记录，请先撤销新的完成记录"; return false; }
        if (!linked) record.workoutId = null;
        else { linked.done = true; if (linked.mock) linked.mockEdited = true; }
        day.logs.splice(Math.min(removed.index, day.logs.length), 0, record);
        day.removedLogs = day.removedLogs.filter(r => r !== removed);
      }, key);
      if (issue) renderUndo();
      toast(issue || "已恢复记录");
    };
    bar.querySelector("[data-dismiss]").onclick = () => mutate(day => {
      day.removedLogs = (day.removedLogs || []).filter(r => r.record.id !== item.record.id || r.removedAt !== item.removedAt);
    }, key);
  }
  function detachRecord(day, entry) {
    day.logs = day.logs.filter(row => row.id !== entry.id);
    const workout = entry.workoutId && day.schedule.find(item => item.id === entry.workoutId);
    if (workout) {
      workout.done = day.logs.some(row => row.workoutId === workout.id);
      if (workout.mock) workout.mockEdited = true;
    }
  }
  function localObservation(key, time) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key > today() || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
    const stamp = new Date(key + "T" + time + ":00");
    if (!Number.isFinite(stamp.getTime()) || dateKey(stamp) !== key || stamp.getHours() !== Number(time.slice(0, 2)) || stamp.getMinutes() !== Number(time.slice(3))) return null;
    return stamp;
  }
  function entryForm(type, key, original = null, preset = null) {
    const info = metricInfo[type];
    const fingerprint = original ? JSON.stringify(original) : null;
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
      const hours = original ? Math.floor(original.amount / 60) : "";
      const minutes = original ? original.amount % 60 : "";
      controls = '<div class="pf-form-pair"><label>睡眠小时<input type="number" name="hours" min="0" max="24" step="1" value="' + hours + '"></label>' +
        '<label>分钟<input name="minutePart" type="number" min="0" max="59" step="1" value="' + minutes + '"></label></div>' +
        '<p class="pf-form-hint">按醒来日期记录。保存后将更新这一晚的总时长。</p>';
    } else if (info.observation) {
      controls = '<label>' + info.name + '<div class="pf-input-unit"><input type="number" inputmode="decimal" required name="amount" min="0" max="' + info.max +
        '" step="any" value="' + (original?.amount ?? "") + '"><span>' + info.unit + '</span></div></label>';
    } else {
      const total = !original?.workoutId && (editingWatch || hasWatch || original?.mode === "total" || (!original && type === "steps"));
      const amount = original?.amount ?? "";
      const allowIncrement = Boolean(original?.workoutId) || (!editingWatch && !hasWatch);
      controls = '<label>记录方式<select name="mode">' + (original?.workoutId ? '' : '<option value="total"' + (total ? ' selected' : '') + '>当日总量</option>') +
        (allowIncrement ? '<option value="increment"' + (total ? '' : ' selected') + '>新增数量</option>' : '') + '</select></label>' +
        '<label>' + info.name + '<div class="pf-input-unit"><input type="number" inputmode="' + (info.decimal ? 'decimal' : 'numeric') + '" required name="amount" min="0" max="' + info.max + '" step="' + (info.decimal ? 'any' : '1') + '" value="' + amount +
        '"><span>' + info.unit + '</span></div></label>' +
        (hasWatch && !editingWatch ? '<span class="pf-form-hint">已有手表记录，保存的当日总量将优先显示。</span>' : '');
    }
    const title = (original ? "编辑" : "记录") + info.name;
    const el = openDialog(title, sourceNote + controls + '<div class="pf-form-pair"><label>日期<input type="date" name="day" max="' + today() + '" value="' + key +
      '" required' + (editingWatch ? ' readonly' : '') + '></label><label>时间<input type="time" required name="time" value="' + stamp + '"></label></div>' +
      '<label>备注 <span class="pf-optional">（选填）</span><input name="note" maxlength="80" value="' + escapeHtml(original?.note || "") + '"></label>' +
      '<p class="pf-entry-issue" role="alert" hidden></p><button class="pf-primary" type="submit">保存记录</button>' +
      (original?.source === "manual" ? '<button type="button" class="pf-entry-delete">删除记录</button>' : ''), (form, formEl) => {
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
        const hours = form.get("hours") || "";
        const minutes = form.get("minutePart") || "";
        const input = form.get("amount") || "";
        if (type === "sleep" && !hours && !minutes) {
          const field = formEl.elements.hours;
          field.setCustomValidity("请填写睡眠小时或分钟");
          field.reportValidity();
          formEl.oninput = () => field.setCustomValidity("");
          return false;
        }
        amount = type === "sleep" ? Number(hours) * 60 + Number(minutes) : input === "" ? NaN : Number(input);
        if (!validAmount(info, amount, mode)) {
          const field = formEl.elements.amount || formEl.elements.hours;
          field.setCustomValidity("请填写有效数值，最大为 " + info.max + " " + info.unit);
          field.reportValidity();
          formEl.oninput = () => field.setCustomValidity("");
          return false;
        }
      }
      const localStamp = localObservation(chosenDay, chosenTime);
      const issueEl = formEl.querySelector(".pf-entry-issue");
      const report = text => { issueEl.hidden = false; issueEl.textContent = text; return false; };
      if (!localStamp || (editingWatch && chosenDay !== key)) return report("请选择有效的记录日期和本地时间。");
      const previousStamp = original?.timestamp ? new Date(original.timestamp) : null;
      const sameTime = previousStamp && chosenDay === key && chosenTime === original.time &&
        dateKey(previousStamp) === chosenDay && previousStamp.getHours() === localStamp.getHours() && previousStamp.getMinutes() === localStamp.getMinutes();
      const observed = sameTime ? previousStamp : localStamp;
      const now = new Date();
      if (Math.floor(observed.getTime() / 60000) > Math.floor(now.getTime() / 60000))
        return report("记录时间不能晚于当前时间。");
      if (!original && Math.floor(observed.getTime() / 60000) === Math.floor(now.getTime() / 60000)) observed.setSeconds(now.getSeconds(), now.getMilliseconds());
      const moving = original && chosenDay !== key;
      const ok = mutate(from => {
        const live = original && from.logs.find(row => row.id === original.id);
        if (original && (!live || JSON.stringify(live) !== fingerprint)) return report("这条记录已在其他位置更改，请重新打开。");
        const dest = moving ? dayData(chosenDay) : from;
        if (moving && dest.logs.some(row => row.id === live.id)) return report("目标日期已有相同标识的记录。");
        if (moving && type === "sleep" && dest.logs.some(row => row.type === "sleep" && row.source !== "watch"))
          return report("目标日期已有睡眠记录。请先检查那一天的记录，再修改日期。");
        if (moving && mode === "increment" && dest.logs.some(row => row.type === type && row.source === "watch") && !original.workoutId)
          return report("该日已有手表累计值，请选择当日总量后保存。");
        const existing = live && !editingWatch ? live : null;
        const entry = { ...existing, id: existing?.id || uid(), type, source: "manual", mode, amount, mood, body,
          timestamp: observed.toISOString(), time: chosenTime, note: String(form.get("note") || "").trim(), workoutId: moving ? null : existing?.workoutId || null };
        if (existing?.mock) entry.mockEdited = true;
        if (moving) detachRecord(from, existing);
        if (existing && !moving) {
          dest.logs[dest.logs.indexOf(existing)] = entry;
          const plan = entry.workoutId && dest.schedule.find(row => row.id === entry.workoutId);
          if (plan) { plan.duration = amount; plan.done = true; if (plan.mock) plan.mockEdited = true; }
        } else {
          if (type === "sleep" && !moving) dest.logs = dest.logs.filter(row => row.type !== "sleep" || row.source === "watch");
          dest.logs.push(entry);
        }
        if (moving) recalc(dest);
      }, original ? key : chosenDay);
      if (!ok) return false;
      toast("健康记录已保存");
    });
    const del = el.querySelector(".pf-entry-delete");
    if (del) del.onclick = () => {
      const ok = mutate(day => {
        const index = day.logs.findIndex(row => row.id === original.id && row.source === "manual");
        const record = day.logs[index];
        if (!record || JSON.stringify(record) !== fingerprint) return false;
        day.removedLogs = (day.removedLogs || []).filter(item => Date.now() - item.removedAt < undoLifetime);
        day.removedLogs.push({ record: { ...record }, index, removedAt: Date.now() });
        detachRecord(day, record);
      }, key);
      if (ok) el.close();
      else { const issue = el.querySelector(".pf-entry-issue"); issue.hidden = false; issue.textContent = "记录已更改，请重新打开。"; }
    };
    return el;
  }
  if (Object.values(days).some(day => day.removedLogs?.length)) discardExpired();
  window.editHealthLog = editHealthLog;
  let planDate = "";
  function addWorkout(original = null, fromDate = planDate || today()) {
    const value = key => escapeHtml(original?.[key] ?? "");
    openDialog(original ? "调整训练" : "添加训练",
      '<label>训练名称<input name="title" maxlength="36" required placeholder="例如，傍晚慢跑" value="' + value("title") + '"></label>' +
      '<label>训练类型<select name="type" required><option value="">请选择</option>' + optionList(workoutInfo, original?.type) + '</select></label>' +
      '<div class="pf-form-pair"><label>计划日期<input type="date" required name="day" value="' + escapeHtml(fromDate) + '"></label>' +
      '<label>开始时间<input type="time" required name="time" value="' + value("time") + '"></label></div>' +
      '<label>预计时长<div class="pf-input-unit"><input name="duration" type="number" min="1" max="1440" step="1" required value="' + value("duration") + '"><span>分钟</span></div></label>' +
      '<button class="pf-primary" type="submit">' + (original ? "保存调整" : "加入训练计划") + '</button>',
      (form, formEl) => {
        const title = String(form.get("title")).trim();
        if (!title) {
          const input = formEl.elements.title;
          input.setCustomValidity("请输入训练名称");
          input.reportValidity();
          input.oninput = () => input.setCustomValidity("");
          return false;
        }
        const targetDate = form.get("day");
        let saved = false;
        mutate(day => {
          const current = original ? day.schedule.find(row => row.id === original.id) : { id: uid(), done: false, source: "manual" };
          if (!current || current.done) return;
          if (original && fromDate !== targetDate) day.schedule = day.schedule.filter(row => row.id !== original.id);
          if (current.mock) current.mockEdited = true;
          Object.assign(current, { title, type: form.get("type"), time: form.get("time"), duration: Number(form.get("duration")) });
          const target = dayData(targetDate);
          if (!original || fromDate !== targetDate) target.schedule.push(current);
          target.schedule.sort((a,b) => a.time.localeCompare(b.time));
          planDate = targetDate;
          saved = true;
        }, fromDate);
        toast(saved ? original ? "训练计划已更新" : "训练已加入计划" : "训练已变更，请重新打开");
      });
  }
  const workoutGlyph = workout => {
    const info = workoutInfo[workout.type] || workoutInfo.run;
    return '<span class="pf-glyph pf-' + (workoutInfo[workout.type] ? workout.type : "run") + '">' + icon(info.icon, 24) + '</span>';
  };
  function confirmCancelWorkout(workout,key) {
    const el = openDialog("取消训练",
      '<p class="pf-plan-question">从 ' + escapeHtml(key) + ' 的计划中移除「' + escapeHtml(workout.title) + '」？</p>' +
      '<div class="pf-plan-buttons"><button type="button" class="pf-plan-secondary" data-keep>保留训练</button><button class="pf-plan-cancel" type="submit">确认取消</button></div>',
      () => {
        let removed = false;
        mutate(day => {
          const index = day.schedule.findIndex(row => row.id === workout.id && !row.done);
          if (index < 0) return;
          day.schedule.splice(index,1);
          removed = true;
        },key);
        toast(removed ? "训练已取消" : "训练已变更，请重新打开");
      });
    el.querySelector("[data-keep]").onclick = () => el.close();
    el.querySelector("[data-keep]").focus();
  }
  function showWorkout(index, key = today()) {
    const workout = days[key]?.schedule[index];
    if (!workout) return;
    const done = workout.done;
    const canLog = key <= today();
    const el = openDialog(workout.title,
      '<div class="pf-detail-type">' + workoutGlyph(workout) + '<strong>' + (workoutInfo[workout.type]?.name || "训练") + '</strong>' +
      '<span class="pf-status ' + (done ? "complete" : "") + '">' + (done ? "已完成" : "待完成") + '</span></div>' +
      '<dl class="pf-details"><div><dt>计划时间</dt><dd>' + (key === today() ? "今天" : escapeHtml(key)) + ' ' + escapeHtml(workout.time) + '</dd></div><div><dt>训练时长</dt><dd>' + format(workout.duration) + ' 分钟</dd></div></dl>' +
      (done || canLog ? '<button class="pf-primary ' + (done ? "pf-subtle" : "") + '" type="submit">' + (done ? "撤销完成" : "完成训练并记录时长") + '</button>' : '') +
      (done ? '' : '<div class="pf-plan-buttons"><button type="button" class="pf-plan-secondary" data-adjust>调整训练</button><button type="button" class="pf-plan-secondary" data-cancel>取消训练</button></div>'),
      () => {
        if (!done && !canLog) return false;
        let changed = false;
        mutate(day => {
          const current = day.schedule.find(row => row.id === workout.id);
          if (!current || current.done !== done) return;
          if (!done) {
            const stamp = key === today() ? new Date() : new Date(key + "T" + current.time + ":00");
            addRecord(day,"minutes",current.duration,current.title,current.id,stamp);
          } else day.logs = day.logs.filter(item => item.workoutId !== current.id);
          if (current.mock) current.mockEdited = true;
          current.done = !done;
          changed = true;
        },key);
        toast(changed ? done ? "已撤销训练完成记录" : "训练完成，运动时长已更新" : "训练已变更，请重新打开");
      });
    if (!done) {
      el.querySelector("[data-adjust]").onclick = () => addWorkout(workout,key);
      el.querySelector("[data-cancel]").onclick = () => confirmCancelWorkout(workout,key);
    }
  }

  const recordFilters = { type:"all", range:"7", from:"", to:"", page:1 };
  const pageSize = 20;

  function recordsCard(card) {
    card.innerHTML = '<div class="pf-card-head"><h2>记录明细</h2><span class="pf-records-count" aria-live="polite"></span></div>' +
      '<div class="pf-records-filters"><label>记录类型<select class="pf-filter" aria-label="筛选记录类型"><option value="all">全部类型</option>' +
      optionList(metricInfo,recordFilters.type) + '</select></label><label>日期范围<select class="pf-filter" aria-label="筛选日期范围" data-range>' +
      '<option value="7">近 7 天</option><option value="30">近 30 天</option><option value="all">全部日期</option><option value="custom">自定义日期</option></select></label>' +
      '<div class="pf-records-custom" hidden><label>开始日期<input type="date" data-from></label><label>结束日期<input type="date" data-to></label></div></div>' +
      '<div class="pf-records-results"></div><div class="pf-records-pages"></div>';
    const type = card.querySelector('.pf-filter');
    const range = card.querySelector('[data-range]');
    const custom = card.querySelector('.pf-records-custom');
    const from = card.querySelector('[data-from]');
    const to = card.querySelector('[data-to]');
    const count = card.querySelector('.pf-records-count');
    const results = card.querySelector('.pf-records-results');
    const pages = card.querySelector('.pf-records-pages');
    range.value = recordFilters.range;
    from.value = recordFilters.from;
    to.value = recordFilters.to;
    function renderList() {
      custom.hidden = range.value !== "custom";
      const end = range.value === "custom" ? to.value : today();
      from.max = to.value || today();
      to.min = from.value;
      to.max = today();
      let start = "";
      if (range.value === "custom") start = from.value;
      else if (range.value !== "all") {
        const first = new Date();
        first.setDate(first.getDate() - Number(range.value) + 1);
        start = dateKey(first);
      }
      const entries = Object.keys(days).filter(key => (!start || key >= start) && (!end || key <= end)).sort().reverse()
        .flatMap(key => window.healthDayLogs(key).filter(log => type.value === "all" || log.type === type.value));
      const pageCount = Math.max(1,Math.ceil(entries.length/pageSize));
      recordFilters.page = Math.min(recordFilters.page,pageCount);
      const offset = (recordFilters.page - 1) * pageSize;
      count.textContent = "共 " + format(entries.length) + " 条记录";
      let groupDate = "";
      results.innerHTML = entries.slice(offset,offset+pageSize).map(log => {
        let heading = "";
        if (groupDate !== log.date) {
          groupDate = log.date;
          heading = '<h3 class="pf-log-day">' + (log.date === today() ? "今天 · " : "") + escapeHtml(log.date) + '</h3>';
        }
        const source = log.mock ? (log.source === "watch" ? "模拟手表" : "模拟记录") : sourceNames[log.source] || "历史记录";
        return heading + '<button type="button" class="pf-record-row" data-date="' + escapeHtml(log.date) + '" data-entry="' + escapeHtml(log.id) +
          '"><span class="pf-glyph pf-' + log.type + '">' + icon(metricInfo[log.type].icon,21) + '</span><span class="pf-row-title"><strong>' +
          escapeHtml(log.note || log.label) + '</strong><small>' + escapeHtml(log.time + ' · ' + source + (log.note ? ' · ' + log.label : '')) +
          '</small></span><b>' + escapeHtml(log.value) + '</b><span class="pf-chevron" aria-hidden="true">›</span></button>';
      }).join("") || '<p class="pf-empty">此范围内没有符合条件的记录。</p>';
      results.querySelectorAll('[data-entry]').forEach(button => button.onclick = () => editHealthLog(button.dataset.date,button.dataset.entry));
      pages.hidden = pageCount <= 1;
      pages.innerHTML = pageCount <= 1 ? "" : '<button type="button" data-prev ' + (recordFilters.page === 1 ? "disabled" : "") + '>上一页</button>' +
        '<span aria-live="polite">' + recordFilters.page + ' / ' + pageCount + ' 页</span><button type="button" data-next ' + (recordFilters.page === pageCount ? "disabled" : "") + '>下一页</button>';
      function turnPage(step) {
        recordFilters.page += step;
        renderList();
        const first = results.querySelector('[data-entry]');
        if (first) first.focus();
      }
      if (pageCount > 1) {
        pages.querySelector('[data-prev]').onclick = () => turnPage(-1);
        pages.querySelector('[data-next]').onclick = () => turnPage(1);
      }
    }
    function changeFilters() {
      Object.assign(recordFilters,{ type:type.value, range:range.value, from:from.value, to:to.value, page:1 });
      renderList();
    }
    for (const field of [type,range,from,to]) field.onchange = changeFilters;
    renderList();
  }

  function renderSecondary(view) {
    const host = document.getElementById("secondary");
    if (!host || (view !== "plan" && view !== "records")) return;
    const plan = view === "plan", key = planDate || today();
    const schedule = days[key]?.schedule || [];
    const shell = document.createElement("section");
    shell.className = "pf-secondary";
    shell.dataset.secondaryView = view;
    shell.innerHTML = '<header class="pf-view-header"><div><div class="pf-eyebrow">' + (plan ? "TRAINING PLAN" : "HEALTH RECORDS") + '</div><h1>' + (plan ? "训练计划" : "健康记录") + '</h1></div>' +
      '<button type="button" class="pf-primary pf-create"><span aria-hidden="true">＋</span>' + (plan ? "添加训练" : "添加记录") + '</button></header>';
    const card = document.createElement("div");
    card.className = "pf-list-card";
    if (plan) {
      const done = schedule.filter(workout => workout.done).length;
      card.innerHTML = '<div class="pf-card-head pf-plan-heading"><h2>' + (key === today() ? '今日训练' : '当日训练') + '</h2><label>计划日期 <input type="date" data-plan-date required value="' + escapeHtml(key) + '"></label></div>' +
        (schedule.length ? '<div class="pf-plan-summary"><span class="pf-progress-label">已完成 ' + done + ' / ' + schedule.length + '</span><div class="pf-progress"><i style="width:' + (done / schedule.length * 100) + '%"></i></div></div>' : '') +
        (schedule.length ? schedule.map((row,i) => '<button class="pf-workout-row" data-workout="' + i + '">' + workoutGlyph(row) +
        '<span class="pf-row-title"><strong>' + escapeHtml(row.title) + '</strong><small>' + escapeHtml(row.time) + ' · ' + format(row.duration) + ' 分钟</small></span>' +
        '<span class="pf-status ' + (row.done ? "complete" : "") + '">' + (row.done ? "已完成" : "待完成") + '</span>' +
        '<span class="pf-chevron" aria-hidden="true">›</span></button>').join("") : '<p class="pf-empty">这一天还没有训练计划。</p>');
      const dateInput = card.querySelector('[data-plan-date]');
      dateInput.onchange = () => {
        if (!dateInput.value) return;
        planDate = dateInput.value;
        renderSecondary("plan");
        host.querySelector('[data-plan-date]').focus();
      };
      card.querySelectorAll('[data-workout]').forEach(button => button.onclick = () => showWorkout(Number(button.dataset.workout),key));
    } else recordsCard(card);
    shell.append(card);
    host.replaceChildren(shell);
    shell.querySelector(".pf-create").onclick = () => plan ? addWorkout() : openLog();
  }
  window.openLog = openLog;
  window.showWorkout = showWorkout;
  window.openPlan = () => window.navigateTo?.("plan");
  window.renderSecondary = renderSecondary;
})();
