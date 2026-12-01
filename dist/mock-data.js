(() => {
  "use strict";

  const pad = n => String(n).padStart(2, "0");
  const localKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const sourceId = "PulseFit 模拟数据源";
  const deviceId = "模拟手表 · PF-01";

  function generateDay(date, minuteOfDay, daysAgo, legacyIds = false) {
    const dateString = localKey(date);
    const day = { date: dateString, logs: [], schedule: [], metrics: {} };
    const ordinal = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    const phase = ordinal * .83;
    const variation = Math.sin(phase) * .6 + Math.cos(phase * 2.4) * .4;
    const activeDay = date.getDay() === 2 || date.getDay() === 4 || date.getDay() === 6;
    const missingWatch = daysAgo > 0 && (ordinal % 13 === 0 || daysAgo === 18);
    const missingJournal = daysAgo > 0 && (ordinal % 11 === 0 || daysAgo === 18);
    const minutesNow = daysAgo === 0 ? minuteOfDay : 1439;
    const typeCounts = {};
    const at = (hours, minutes) => Math.min(hours * 60 + minutes, minutesNow);
    const timeLabel = n => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
    const dayFraction = daysAgo === 0 ? Math.min(1, Math.max(.04, (minutesNow - 360) / 840)) : 1;
    function record(type, amount, minute, source, mode, fields = {}) {
      const time = timeLabel(minute);
      const timestamp = new Date(dateString + "T" + time + ":00").toISOString();
      const index = typeCounts[type] || 0;
      typeCounts[type] = index + 1;
      // Later drinks and workouts must never displace the identity of another record.
      const slot = fields.workoutId ? fields.workoutId.split("/").pop() : index;
      const id = "sim/" + dateString + "/" + type + "/" + (legacyIds ? day.logs.length : "s" + slot);
      const log = { id, type, amount, time, timestamp, mode, source, mock: true, note: "", ...fields };
      if (source === "watch") Object.assign(log, { deviceId, sourceId, externalId: id, importedAt: timestamp });
      day.logs.push(log);
    }

    const sleep = Math.round(432 + 40 * variation + 8 * Math.cos(phase / 2));
    const steps = Math.round((6900 + (activeDay ? 2400 : 0) + 2300 * variation) * dayFraction);
    if (!missingWatch) {
      record("sleep", sleep, at(7, 5), "watch", "total");
      record("hrv", Number((49 + (sleep - 432) * .13 + 3.7 * Math.sin(phase * 1.67)).toFixed(1)), at(7, 10), "watch", "observation");
      record("restingHeartRate", Math.round(62 - (sleep - 432) * .067 + 2.2 * Math.cos(phase)), at(7, 12), "watch", "observation");
      record("steps", steps, at(20, 15), "watch", "total");
      record("distance", Number((steps * (.00070 + Math.cos(phase) * .000023)).toFixed(2)), at(20, 15), "watch", "total");
      record("calories", Math.round(steps * .044 + (activeDay ? 66 : 26) * dayFraction), at(20, 15), "watch", "total");
    }
    if (missingJournal) return day;

    if (daysAgo === 0 || ordinal % 4 !== 0) {
      record("weight", Number((63.4 + .55 * Math.sin(phase * .47) + .22 * variation).toFixed(1)), at(7, 20), "manual", "observation");
    }
    const drinks = [[7, 35, 350], [10, 20, 300], [12, 30, 450], [15, 45, 350], [18, 30, 450], [20, 15, 250]];
    for (const [hour, minute, amount] of drinks) {
      if (hour * 60 + minute <= minutesNow) record("water", amount + (ordinal % 3 - 1) * 50, at(hour, minute), "manual", "increment");
    }
    if (minutesNow < 455) record("water", 150, at(6, 30), "manual", "increment");
    record("caffeine", ordinal % 5 === 1 ? 45 : ordinal % 3 === 0 ? 100 : 80, at(8, 30), "manual", "increment", { note: ordinal % 5 === 1 ? "早餐绿茶" : "早餐咖啡" });
    if (ordinal % 3 === 1 && minutesNow >= 795) record("caffeine", 50, at(13, 15), "manual", "increment", { note: "午后红茶" });
    const mood = variation < -.38 ? "紧张" : variation > .12 ? "愉快" : "平静";
    const body = sleep < 412 ? "疲惫" : variation > .3 ? "精力充沛" : "轻松";
    record("feeling", null, at(8, 45), "manual", "observation", { mood, body });
    if (daysAgo === 0 || ordinal % 4 !== 2) record("mindful", [5, 10, 8, 12, 15][ordinal % 5], at(8, 15), "manual", "increment", { note: "晨间正念" });

    const morning = activeDay ? { title: "晨间慢跑", duration: 28 + ordinal % 9, type: "run" }
      : { title: "晨间舒展", duration: 12 + ordinal % 6, type: "stretch" };
    const plans = [
      { ...morning, start: 420 },
      { title: "午间快走", duration: 12 + ordinal % 7, type: "run", start: 765 },
      { title: activeDay ? "核心力量训练" : "晚间拉伸", duration: activeDay ? 24 : 15, type: activeDay ? "strength" : "stretch", start: 1230 }
    ];
    plans.forEach((plan, index) => {
      const { start, ...workout } = plan;
      const id = "sim-plan/" + dateString + "/" + index;
      const end = start + plan.duration;
      const done = end <= minutesNow && (index !== 2 || ordinal % 6 !== 1);
      day.schedule.push({ ...workout, time: timeLabel(start), done, id, source: "manual", mock: true });
      if (done) record("minutes", plan.duration, end, "manual", "increment", { note: plan.title, workoutId: id });
    });
    return day;
  }

  const endOfDay = 1439;
  const minuteOf = now => now.getHours() * 60 + now.getMinutes();
  const dayDate = key => new Date(key + "T12:00:00");
  const unchanged = (row, expected) => !row.mockEdited && JSON.stringify(row) === JSON.stringify(expected);

  // Original snapshots used array positions for IDs and saved no generation time.
  // Cumulative watch entries carry the time at which the day stopped advancing.
  function migratePartialDay(day) {
    const readings = day.logs.filter(row => row.mock && row.source === "watch" &&
      ["steps", "distance", "calories"].includes(row.type) && row.id?.startsWith("sim/" + day.date + "/"));
    if (!readings.length) return;
    const [hour, minute] = readings[0].time.split(":").map(Number);
    const previousMinute = hour * 60 + minute;
    if (previousMinute >= 1215) {
      // After 20:15 all readings are already final. With no saved generation
      // time, a pending evening workout may also be a user's explicit undo.
      // Keep its state when the original baseline cannot be identified.
      return;
    }
    const date = dayDate(day.date);
    const old = generateDay(date, previousMinute, 0, true);
    const stable = generateDay(date, previousMinute, 0);
    const byId = new Map(day.logs.map(row => [row.id, row]));
    old.logs.forEach((original, index) => {
      const row = byId.get(original.id);
      if (!row) return;
      if (!unchanged(row, original)) row.mockEdited = true;
      row.id = stable.logs[index].id;
      if (row.externalId === original.externalId && row.source === "watch") row.externalId = row.id;
    });
    day.mockMinute = previousMinute;
  }

  function mergeRows(existing, before, after, eligible = () => true) {
    const previous = new Map(before.map(row => [row.id, row]));
    const saved = new Map(existing.map(row => [row.id, row]));
    for (const next of after) {
      const current = saved.get(next.id);
      const original = previous.get(next.id);
      if (original) {
        // An absent row that previously existed is a deletion or move.
        if (current && unchanged(current, original) && eligible(next)) Object.assign(current, next);
      } else if (!current && eligible(next)) {
        existing.push(next);
      }
    }
  }

  function advanceDay(day, previousMinute, nextMinute) {
    const date = dayDate(day.date);
    const previous = generateDay(date, previousMinute, 0);
    const next = generateDay(date, nextMinute, 0);
    const originalPlans = new Map(previous.schedule.map(plan => [plan.id, plan]));
    const editedPlans = new Set(day.schedule.filter(plan => {
      const original = originalPlans.get(plan.id);
      return original && !unchanged(plan, original);
    }).map(plan => plan.id));
    mergeRows(day.schedule, previous.schedule, next.schedule);
    const plans = new Map(day.schedule.map(plan => [plan.id, plan]));
    mergeRows(day.logs, previous.logs, next.logs, row => {
      if (!row.workoutId) return true;
      return plans.get(row.workoutId)?.done && !editedPlans.has(row.workoutId) &&
        !day.logs.some(other => other.id !== row.id && other.workoutId === row.workoutId);
    });
    day.mockMinute = nextMinute;
  }

  window.createMockHealthDays = (now, through = "") => {
    const days = {};
    for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12);
      const key = localKey(date);
      if (key <= through) continue;
      const minute = daysAgo ? endOfDay : minuteOf(now);
      const day = generateDay(date, minute, daysAgo);
      day.mockMinute = minute;
      days[key] = day;
    }
    return days;
  };

  window.refreshMockHealthDays = (days, now = new Date(), through = "") => {
    const today = localKey(now);
    let changed = false;
    for (const day of Object.values(days)) {
      if (day.date > today || day.mockMinute === endOfDay) continue;
      if (day.date > through && !Number.isInteger(day.mockMinute)) continue;
      if (!Number.isInteger(day.mockMinute)) {
        migratePartialDay(day);
        if (!Number.isInteger(day.mockMinute)) day.mockMinute = endOfDay;
        changed = true;
      }
      const minute = day.date === today ? minuteOf(now) : endOfDay;
      if (day.mockMinute < minute) {
        advanceDay(day, day.mockMinute, minute);
        changed = true;
      }
    }
    if (through < today) {
      for (const [key, seed] of Object.entries(window.createMockHealthDays(now, through))) {
        const existing = days[key];
        if (Number.isInteger(existing?.mockMinute)) continue;
        if (existing) {
          // A record can have been entered for this date before its first seed.
          mergeRows(existing.schedule, [], seed.schedule);
          mergeRows(existing.logs, [], seed.logs);
          existing.mockMinute = seed.mockMinute;
        } else {
          days[key] = seed;
        }
        changed = true;
      }
    }
    return changed;
  };
})();
