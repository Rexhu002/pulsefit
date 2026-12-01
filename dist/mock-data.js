(() => {
  "use strict";

  const pad = n => String(n).padStart(2, "0");
  const localKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const sourceId = "PulseFit 模拟数据源";
  const deviceId = "模拟手表 · PF-01";

  function generateDay(date, now, daysAgo) {
    const dateString = localKey(date);
    const day = { date: dateString, logs: [], schedule: [], metrics: {} };
    const ordinal = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    const phase = ordinal * .83;
    const variation = Math.sin(phase) * .6 + Math.cos(phase * 2.4) * .4;
    const activeDay = date.getDay() === 2 || date.getDay() === 4 || date.getDay() === 6;
    const missingWatch = daysAgo > 0 && (ordinal % 13 === 0 || daysAgo === 18);
    const missingJournal = daysAgo > 0 && (ordinal % 11 === 0 || daysAgo === 18);
    const minutesNow = daysAgo === 0 ? now.getHours() * 60 + now.getMinutes() : 1439;
    const at = (hours, minutes) => Math.min(hours * 60 + minutes, minutesNow);
    const timeLabel = n => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
    const dayFraction = daysAgo === 0 ? Math.min(1, Math.max(.04, (minutesNow - 360) / 840)) : 1;
    function record(type, amount, minute, source, mode, fields = {}) {
      const time = timeLabel(minute);
      const timestamp = new Date(dateString + "T" + time + ":00").toISOString();
      const id = "sim/" + dateString + "/" + type + "/" + day.logs.length;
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

  // Add only previously unseen days, so reopening the sandbox preserves edits.
  window.createMockHealthDays = (now, through = "") => {
    const days = {};
    for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12);
      const key = localKey(date);
      if (key > through) days[key] = generateDay(date, now, daysAgo);
    }
    return days;
  };
})();
