// Run with node /workspace/pulsefit-user-tests/entries.cjs. The checkout must be
// served on localhost. Override PULSEFIT_TEST_URL or PULSEFIT_CHECKOUT if needed.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { chromium } = require("/opt/codex/cua_node/lib/node_modules/playwright-core");

const base = new URL(process.env.PULSEFIT_TEST_URL || "http://127.0.0.1:3039/");
const checkout = process.env.PULSEFIT_CHECKOUT || "/workspace/sites/pulsefit";
const personalKey = "pulsefit-personal-v2";
const dateA = "2026-11-22";
const dateB = "2026-11-23";
const appURL = new URL("index.html", base);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "Use a localhost test server.");

async function verifySource() {
  const git = args => execFileSync("git", ["-C", checkout, ...args]);
  const commit = git(["rev-parse", "HEAD"]).toString().trim();
  const files = git(["ls-tree", "-r", "--name-only", commit, "dist"]).toString().trim().split("\n");
  for (const file of files) {
    const r = await fetch(new URL(file.slice(5), base), { redirect: "error" });
    assert.equal(r.status, 200, file);
    assert.ok(git(["show", commit + ":" + file]).equals(Buffer.from(await r.arrayBuffer())), "Source mismatch in " + file);
  }
  console.log(JSON.stringify({ type: "source", commit, verifiedFiles: files.length, origin: base.origin }));
}

function entry(id, type, amount, date, time, extras = {}) {
  return { id, type, amount, time, timestamp: new Date(date + "T" + time + ":00+08:00").toISOString(),
    source: "manual", mode: "increment", note: "合成测试记录", ...extras };
}

function seed() {
  const day = (date, logs, schedule = []) => ({ date, logs, metrics: {}, schedule });
  return {
    [dateA]: day(dateA, [
      entry("qa-water-a", "water", 250, dateA, "23:55"),
      entry("qa-water-b", "water", 400, dateA, "09:01"),
      entry("qa-sleep-a", "sleep", 420, dateA, "07:35", { mode: "total" }),
      entry("qa-walk", "minutes", 30, dateA, "08:00", { workoutId: "qa-plan" })
    ], [{ id: "qa-plan", source: "manual", type: "run", duration: 30, title: "合成测试快走", time: "07:30", done: true }]),
    [dateB]: day(dateB, [
      entry("qa-water-c", "water", 150, dateB, "10:00"),
      entry("qa-sleep-b", "sleep", 480, dateB, "07:00", { mode: "total" })
    ])
  };
}

const dialog = page => page.locator("dialog.pf-dialog[open]");
const save = page => dialog(page).getByRole("button", { name: "保存记录", exact: true }).click();
const closeWait = page => dialog(page).waitFor({ state: "detached" });

async function openRecord(page, id) {
  await page.goto(appURL.href + "#records");
  await page.getByLabel("筛选日期范围").selectOption("all");
  await page.locator('[data-entry="' + id + '"]').click();
}

async function newEntry(page, label) {
  await page.goto(appURL.href + "#home");
  await page.getByRole("button", { name: "记录健康数据", exact: true }).click();
  await dialog(page).getByRole("button", { name: label, exact: true }).click();
}

const cases = [
  {
    name: "E01 首次使用",
    expected: { personal: true, logs: 0, plans: 0, sleep: null, healthStorageKeys: [], heading: "健康总览" },
    async exercise(page) {
      const state = await page.evaluate(() => ({
        personal: !window.isMockWorkspace, logs: healthDayLogs().length, plans: appData.schedule.length,
        sleep: healthDay().sleep,
        healthStorageKeys: ["pulsefit-personal-v2", "pulsefit-daily-v1", "pulsefit-sandbox-v1"].filter(key => localStorage.getItem(key) !== null)
      }));
      return { ...state, heading: await page.locator("h1:visible").innerText() };
    }
  },
  {
    name: "E02 睡眠输入边界",
    expected: { initial: ["", ""], emptyRejected: true, emptyCount: 0, overflowRejected: true, overflowCount: 0, minuteOnly: 22, explicitZero: 0 },
    async exercise(page) {
      await newEntry(page, "睡眠时长");
      const hours = dialog(page).locator('[name="hours"]');
      const minutePart = dialog(page).locator('[name="minutePart"]');
      const initial = [await hours.inputValue(), await minutePart.inputValue()];
      await save(page);
      const emptyRejected = await hours.evaluate(n => !n.validity.valid && n.validationMessage.includes("小时或分钟"));
      const emptyCount = await page.evaluate(() => healthCatalogLogs("sleep").length);
      await hours.fill("24");
      await minutePart.fill("1");
      await save(page);
      const overflowRejected = await hours.evaluate(n => !n.validity.valid && n.validationMessage.includes("1440"));
      const overflowCount = await page.evaluate(() => healthCatalogLogs("sleep").length);
      await hours.fill("");
      await minutePart.fill("22");
      await save(page);
      await closeWait(page);
      const minuteOnly = await page.evaluate(() => healthDay().sleep);
      await newEntry(page, "睡眠时长");
      await dialog(page).locator('[name="hours"]').fill("0");
      await save(page);
      await closeWait(page);
      return { initial, emptyRejected, emptyCount, overflowRejected, overflowCount, minuteOnly, explicitZero: await page.evaluate(() => healthDay().sleep) };
    }
  },
  {
    name: "E03 饮水跨午夜更正",
    seeded: true,
    expected: { before: [650, 150], after: [400, 400], instances: 1, date: dateB, time: "00:05", timestamp: "2026-11-22T16:05:00.000Z", source: "manual" },
    async exercise(page) {
      const totals = () => page.evaluate(([a,b]) => [healthDay(a).water, healthDay(b).water], [dateA,dateB]);
      const before = await totals();
      await openRecord(page, "qa-water-a");
      await dialog(page).locator('[name="day"]').fill(dateB);
      await dialog(page).locator('[name="time"]').fill("00:05");
      await save(page);
      await closeWait(page);
      await page.reload();
      const records = await page.evaluate(() => healthCatalogLogs("water").filter(r => r.id === "qa-water-a"));
      const {date,time,timestamp,source} = records[0];
      return {before, after: await totals(), instances: records.length, date, time, timestamp, source};
    }
  },
  {
    name: "E04 睡眠日期冲突",
    seeded: true,
    expected: { conflict: true, values: [420,480], sourceId: "qa-sleep-a", destId: "qa-sleep-b", storeUnchanged: true },
    async exercise(page) {
      const before = await page.evaluate(key => localStorage.getItem(key), personalKey);
      await openRecord(page,"qa-sleep-a");
      await dialog(page).locator('[name="day"]').fill(dateB);
      await save(page);
      const conflict = (await dialog(page).getByRole("alert").innerText()).includes("目标日期已有睡眠记录");
      const [source, dest] = await page.evaluate(([a,b]) => [a,b].map(date => healthDayLogs(date).find(row => row.type === "sleep")), [dateA,dateB]);
      return {conflict, values:[source.amount,dest.amount], sourceId:source.id, destId:dest.id, storeUnchanged:before === await page.evaluate(key => localStorage.getItem(key), personalKey)};
    }
  },
  {
    name: "E05 删除与撤销",
    seeded: true,
    expected: { afterDelete: [null,false], afterUndo: [30,true], waterAfterUndo: 830, restoredId: "qa-walk", restoredCount: 1, undoVisible: false },
    async exercise(page) {
      const completion = () => page.evaluate(([date,key]) => [healthDay(date).minutes,JSON.parse(localStorage.getItem(key))[date].schedule[0].done], [dateA,personalKey]);
      await openRecord(page,"qa-walk");
      await dialog(page).getByRole("button",{name:"删除记录"}).click();
      await closeWait(page);
      const afterDelete=await completion();
      await newEntry(page,"饮水量");
      await dialog(page).locator('[name="day"]').fill(dateA);
      await dialog(page).locator('[name="time"]').fill("19:30");
      await dialog(page).locator('[name="amount"]').fill("180");
      await save(page);await closeWait(page);
      await page.reload();
      const undo=page.getByRole("button",{name:"撤销删除",exact:true});
      await undo.click();
      const restored = await page.evaluate(date => healthDayLogs(date).filter(row => row.id === "qa-walk"), dateA);
      return {afterDelete,afterUndo:await completion(),waterAfterUndo:await page.evaluate(date => healthDay(date).water,dateA),restoredId:restored[0].id,restoredCount:restored.length,undoVisible:await undo.isVisible()};
    }
  },
  {
    name: "E06 双标签页过期编辑",
    seeded:true,
    expected:{staleRejected:true,amount:300,dayTotal:700,matchingIds:1},
    async exercise(page,ctx) {
      await openRecord(page,"qa-water-a");
      const other = await ctx.newPage();
      await openRecord(other,"qa-water-a");
      await dialog(other).locator('[name="amount"]').fill("300");
      await save(other);await closeWait(other);
      await dialog(page).locator('[name="amount"]').fill("55");
      await save(page);
      const staleRejected = (await dialog(page).getByRole("alert").innerText()).includes("其他位置更改");
      const matches = await page.evaluate(() => healthCatalogLogs("water").filter(row => row.id === "qa-water-a"));
      return {staleRejected,amount:matches[0].amount,dayTotal:await page.evaluate(date => healthDay(date).water,dateA),matchingIds:matches.length};
    }
  }
];

(async () => {
  await verifySource();
  const browser = await chromium.launch({executablePath:"/usr/bin/chromium",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  let fails=0;
  try{
    console.log(JSON.stringify({browser:browser.version(),viewport:"390x844",timezone:"Asia/Shanghai",isolation:"fresh anonymous context per case, localhost requests only, no persistent profile"}));
    for (const test of cases) {
      const ctx = await browser.newContext({locale:"zh-CN",timezoneId:"Asia/Shanghai",viewport:{width:390,height:844},serviceWorkers:"block"});
      const outside=[], errors=[];
      await ctx.route("**/*", async route => {
        if (new URL(route.request().url()).origin === base.origin) return route.continue();
        outside.push(route.request().url());return route.abort();
      });
      ctx.on("page", page => page.on("pageerror", error => errors.push(error.message)));
      ctx.setDefaultTimeout(5000);
      let actual, error;
      try{
        const page=await ctx.newPage();
        await page.goto(appURL.href);
        assert.ok(await page.evaluate(() => localStorage.getItem("pulsefit-personal-v2") === null && localStorage.getItem("pulsefit-daily-v1") === null && !window.isMockWorkspace));
        if(test.seeded){
          await page.evaluate(([key,fixture])=>localStorage.setItem(key,JSON.stringify(fixture)),[personalKey,seed()]);
          await page.reload();
          assert.deepEqual(await page.evaluate(()=>healthCatalogLogs("water").map(r=>r.id).sort()),["qa-water-a","qa-water-b","qa-water-c"]);
        }
        actual=await test.exercise(page,ctx);
        assert.deepEqual(actual,test.expected);
        assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
      } catch(e) { error=e.message;fails++; }
      console.log(JSON.stringify({case:test.name,status:error?"FAIL":"PASS",expected:test.expected,actual,error,outsideRequests:outside.length,pageErrors:errors}));
      await ctx.close();
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify({passed:cases.length-fails,failed:fails}));
  if(fails)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
