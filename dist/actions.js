(() => {
  "use strict";

  const storageKey = "pulsefit-daily-v1";
  const metricInfo = {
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
  function demoDay() {
    const day = emptyDay(today());
    day.schedule = [
      { id: "morning-run", title: "晨间有氧跑", time: "07:30", duration: 30, type: "run", done: true },
      { id: "strength", title: "全身力量训练", time: "18:00", duration: 40, type: "strength", done: false },
      { id: "stretch", title: "睡前拉伸", time: "21:00", duration: 15, type: "stretch", done: false }
    ];
    const entries = [
      ["water", 500, "07:00"], ["minutes", 30, "08:00", "晨间有氧跑", "morning-run"],
      ["steps", 5200, "08:10"], ["calories", 315, "08:10"], ["water", 500, "10:00"],
      ["steps", 3232, "12:45"], ["minutes", 22, "12:45"], ["calories", 171, "12:45"], ["water", 500, "13:00"]
    ];
    for (const [type, amount, time, note = "", workoutId = null] of entries) {
      day.metrics[type] += amount;
      day.logs.push({ id: uid(), type, amount, time, note, workoutId });
    }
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
      day.metrics.calories = amount;
      day.logs.push({ id: uid(), type: "calories", amount, time: "19:00", note: "每日活动消耗", workoutId: null });
      history[day.date] = day;
    });
    return history;
  }
  let days = readDays() || demoHistory();
  let persistent = true;
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(days)); }
    catch { persistent = false; }
  }
  function dayData() {
    const key = today();
    return days[key] ||= emptyDay(key);
  }
  save();
  Object.defineProperty(window, "appData", { configurable: true, get: dayData });
  window.getDailyCalories = key => days[key]?.metrics?.calories ?? 0;
  function mutate(fn) {
    if (persistent) days = readDays() || days;
    fn(dayData());
    save();
    window.renderAll?.();
    const section = document.querySelector("#secondary [data-secondary-view]");
    if (section) renderSecondary(section.dataset.secondaryView);
  }
  window.addEventListener("storage", event => {
    if (event.key !== storageKey) return;
    days = readDays() || { [today()]: emptyDay(today()) };
    window.renderAll?.();
  });
  function addRecord(day, type, amount, note = "", workoutId = null) {
    day.metrics[type] += amount;
    day.logs.push({ id: uid(), type, amount, note, workoutId, time: timeNow() });
  }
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
  const optionList = (collection, selected) => Object.entries(collection).map(([key, item]) =>
    '<option value="' + key + '"' + (key === selected ? " selected" : "") + '>' + item.name + '</option>').join("");
  function openLog(type = "steps") {
    if (!Object.hasOwn(metricInfo, type)) type = "steps";
    const dialog = openDialog("记录健康数据",
      '<label>记录项目<select name="type">' + optionList(metricInfo, type) + '</select></label>' +
      '<label><span data-amount-label>新增数量</span><div class="pf-input-unit"><input type="number" inputmode="numeric" required name="amount" min="1" step="1"><span data-unit></span></div></label>' +
      '<div class="pf-quick" role="group" aria-label="快速选择数量"></div>' +
      '<label>备注 <span class="pf-optional">（选填）</span><input name="note" maxlength="80" placeholder="例如，午间散步"></label>' +
      '<button class="pf-primary" type="submit">保存记录</button>',
      form => {
        const type = form.get("type");
        const amount = Number(form.get("amount"));
        if (!Object.hasOwn(metricInfo, type) || !Number.isInteger(amount) || amount < 1 || amount > metricInfo[type].max) return false;
        mutate(day => addRecord(day, type, amount, String(form.get("note")).trim()));
        toast("健康记录已保存");
      });
    const select = dialog.querySelector("select");
    const amount = dialog.querySelector("[name=amount]");
    const refresh = () => {
      const info = metricInfo[select.value];
      amount.max = info.max;
      amount.value = info.quick[1];
      dialog.querySelector("[data-unit]").textContent = info.unit;
      dialog.querySelector("[data-amount-label]").textContent = "新增" + info.name;
      const quick = dialog.querySelector(".pf-quick");
      quick.innerHTML = info.quick.map(n => '<button type="button" data-value="' + n + '">' + format(n) + ' ' + info.unit + '</button>').join("");
      quick.querySelectorAll("button").forEach(btn => btn.onclick = () => {
        amount.value = btn.dataset.value;
        amount.focus();
      });
    };
    select.onchange = refresh;
    refresh();
  }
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
            const logs = day.logs.filter(item => item.workoutId === current.id);
            for (const row of logs) day.metrics[row.type] = Math.max(0, day.metrics[row.type] - row.amount);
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
            return '<div class="pf-record-row"><span class="pf-glyph pf-' + log.type + '">' + icon(info.icon, 21) + '</span><span class="pf-row-title"><strong>' + escapeHtml(log.note || info.name) + '</strong>' +
              '<small>' + escapeHtml(log.time) + (log.note ? ' · ' + info.name : '') + '</small></span><b>+' + format(log.amount) + ' <small>' + info.unit + '</small></b></div>';
          }).join("");
      }).join("");
      card.innerHTML = '<div class="pf-card-head"><h2>记录明细</h2><select aria-label="筛选记录类型" class="pf-filter"><option value="all">全部类型</option>' +
        optionList(metricInfo, filter) + '</select></div>' + (logList || '<p class="pf-empty">暂无此类记录。</p>');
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
