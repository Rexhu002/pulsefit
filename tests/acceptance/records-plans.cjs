/*
 * PulseFit records, plans and mobile navigation UAT.
 * Run: node records-plans.cjs
 * Set PULSEFIT_TEST_URL to a reachable build. Each run uses temporary browser
 * contexts with generated fixtures; it does not reuse personal browser profiles.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");

function loadPlaywright() {
  for (const name of [
    process.env.PULSEFIT_PLAYWRIGHT_MODULE,
    "playwright",
    "playwright-core",
    "/opt/codex/cua_node/lib/node_modules/playwright-core"
  ].filter(Boolean)) {
    try { return require(name); }
    catch (error) { if (error.code !== "MODULE_NOT_FOUND") throw error; }
  }
  throw new Error("Install Playwright or set PULSEFIT_PLAYWRIGHT_MODULE to its module path.");
}

const {chromium} = loadPlaywright();
const baseUrl = new URL(process.env.PULSEFIT_TEST_URL || "http://127.0.0.1:3039/");
baseUrl.searchParams.delete("demo");
const executable = process.env.PULSEFIT_CHROMIUM ||
  (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const outcomes = [];

function verify(name, expected, actual) {
  try {
    assert.deepEqual(actual, expected);
    outcomes.push({name, status:"PASS", expected, actual});
  } catch (error) {
    outcomes.push({name, status:"FAIL", expected, actual});
    throw error;
  }
}
function utcDate(offset) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0,10);
}
function address(hash) {
  const url = new URL(baseUrl);
  url.hash = hash;
  return url.href;
}
function control(page, name) {
  return page.locator('dialog[open] [name="' + name + '"]');
}
async function accept(page) {
  await page.locator("dialog[open] button[type=submit]").click();
  await page.locator("dialog[open]").waitFor({state:"hidden"});
}
async function recordCount(page) {
  const label = await page.locator(".pf-records-count").innerText();
  return Number(label.replace(/[^0-9]/g, ""));
}
async function idsOnPage(page) {
  return page.locator("[data-entry]").evaluateAll(nodes => nodes.map(row => row.dataset.entry));
}
async function recordedMinutes(page) {
  return page.evaluate(() => ({
    total: window.healthDay().minutes, logs: window.healthCatalogLogs("minutes").length
  }));
}

async function records(page) {
  await page.goto(address("records"));
  const source = Array.from({length:31}, (_,i) => utcDate(-i)).flatMap((day,i) => [
    {externalId:"steps-" + day, type:"steps", amount:1000+i, timestamp:day+"T00:00:00Z"},
    {externalId:"water-" + day, type:"water", amount:250+i, timestamp:day+"T00:01:00Z"}
  ]);
  await page.evaluate(records => window.ingestWatchBatch({
    sourceId:"Testing",deviceId:"Fixture watch",records
  }), source);
  const range=page.locator("[data-range]");
  const type=page.getByRole("combobox",{name:"筛选记录类型"});
  verify("R1 默认近7天含边界日", {window:"7",count:14,visible:14}, {
    window:await range.inputValue(),count:await recordCount(page),visible:(await idsOnPage(page)).length
  });
  await range.selectOption("30");
  const first = await idsOnPage(page);
  verify("R2 近30天及分页总数", {count:60,rows:20,page:"1 / 3 页"}, {
    count:await recordCount(page),rows:first.length,page:await page.locator(".pf-records-pages span").innerText()
  });
  await page.locator("[data-next]").click();
  const second = await idsOnPage(page);
  verify("R3 翻页不重不漏且焦点到首行", {page:"2 / 3 页",rows:20,overlap:0,focusOnFirst:true}, {
    page:await page.locator(".pf-records-pages span").innerText(),rows:second.length,
    overlap:second.filter(id=>first.includes(id)).length,
    focusOnFirst:await page.locator("[data-entry]").first().evaluate(row=>row===document.activeElement)
  });
  await page.locator("[data-prev]").click();
  verify("R4 返回上一页顺序一致",true,JSON.stringify(first)===JSON.stringify(await idsOnPage(page)));
  await range.selectOption("all");
  verify("R5 全部日期包含第31天",62,await recordCount(page));
  await range.selectOption("custom");
  await page.locator("[data-from]").fill(utcDate(-4));
  await page.locator("[data-to]").fill(utcDate(-2));
  verify("R6 自定义日期含首尾",6,await recordCount(page));
  await type.selectOption("steps");
  verify("R7 日期与类型筛选组合", {count:3,first:utcDate(-2),last:utcDate(-4)}, {
    count:await recordCount(page),first:await page.locator("[data-entry]").first().getAttribute("data-date"),
    last:await page.locator("[data-entry]").last().getAttribute("data-date")
  });
  await type.focus();
  const current=await type.inputValue();
  await page.keyboard.press("ArrowDown");
  const after1=await type.inputValue();
  const focus1=await type.evaluate(node=>node===document.activeElement);
  await page.keyboard.press("ArrowDown");
  verify("R8 连续键盘筛选保留焦点", {twoChanges:true,focusAfterFirst:true,focusAfterSecond:true}, {
    twoChanges:current!==after1 && after1!==await type.inputValue(),focusAfterFirst:focus1,
    focusAfterSecond:await type.evaluate(node=>node===document.activeElement)
  });
}

async function plans(page) {
  const now=utcDate(0),tomorrow=utcDate(1);
  await page.goto(address("plan"));
  await page.locator(".pf-create").click();
  await control(page,"title").fill("午间步行");
  await control(page,"type").selectOption("run");
  await control(page,"time").fill("12:00");
  await control(page,"duration").fill("20");
  await accept(page);
  const row=page.locator("[data-workout]");
  const date=page.locator("[data-plan-date]");
  verify("P1 新增待完成计划", {date:now,scheduled:1,total:null,logs:0}, {
    date:await date.inputValue(),scheduled:await row.count(),...await recordedMinutes(page)
  });
  await row.click();
  await page.locator("dialog[open] [data-adjust]").click();
  await control(page,"title").fill("傍晚慢跑");
  await control(page,"day").fill(tomorrow);
  await control(page,"time").fill("18:10");
  await control(page,"duration").fill("35");
  await accept(page);
  const inspected=await row.innerText();
  await row.click();
  verify("P2 跨日调整不增加时长", {date:tomorrow,updated:true,futureFinish:false,total:null,logs:0}, {
    date:await date.inputValue(),updated:["傍晚慢跑","18:10","35 分钟"].every(s=>inspected.includes(s)),
    futureFinish:await page.locator("dialog[open] button[type=submit]").count()>0,...await recordedMinutes(page)
  });
  await page.keyboard.press("Escape");
  await date.fill(now);
  verify("P3 原日期不再保留重复计划",0,await row.count());
  await date.fill(tomorrow);
  await row.click();await page.locator("dialog[open] [data-adjust]").click();
  await control(page,"day").fill(now);await accept(page);
  await row.click();await accept(page);
  verify("P4 完成计划只记一次35分钟", {total:35,logs:1,completed:true}, {
    ...await recordedMinutes(page),completed:(await row.innerText()).includes("已完成")
  });
  await row.click();await accept(page);
  verify("P5 撤销完成回到待完成", {total:null,logs:0,pending:true}, {
    ...await recordedMinutes(page),pending:(await row.innerText()).includes("待完成")
  });
  await row.click();await page.locator("dialog[open] [data-cancel]").click();
  await page.locator("dialog[open] [data-keep]").click();
  verify("P6 保留训练不移除计划",1,await row.count());
  await row.click();await page.locator("dialog[open] [data-cancel]").click();await accept(page);
  await page.reload();
  verify("P7 确认取消并刷新", {scheduled:0,total:null,logs:0}, {
    scheduled:await row.count(),...await recordedMinutes(page)
  });
}

async function mobile(page) {
  await page.goto(address("home"));
  const toggle=page.locator("#navtoggle");
  const library=page.locator("[data-view=library]");
  verify("M1 390像素导航默认收起", {toggle:true,expanded:"false",itemVisible:false}, {
    toggle:await toggle.isVisible(),expanded:await toggle.getAttribute("aria-expanded"),itemVisible:await library.isVisible()
  });
  await toggle.click();
  verify("M2 展开菜单可访问资料库", {expanded:"true",visible:true}, {
    expanded:await toggle.getAttribute("aria-expanded"),visible:await library.isVisible()
  });
  await library.click();
  verify("M3 选择目的地并自动收起", {route:"#library",heading:"健康资料库",expanded:"false"}, {
    route:new URL(page.url()).hash,heading:await page.locator("#secondary h1").innerText(),expanded:await toggle.getAttribute("aria-expanded")
  });
  await toggle.click();await page.keyboard.press("Escape");
  verify("M4 Esc关闭及焦点返回", {expanded:"false",focusOnToggle:true}, {
    expanded:await toggle.getAttribute("aria-expanded"),focusOnToggle:await toggle.evaluate(el=>el===document.activeElement)
  });
  for (const route of ["records","plan","devices","home"]) {
    await toggle.click();await page.locator('[data-view="'+route+'"]').click();
    verify("M5 小屏路由 "+route, {route:"#"+route,noOverflow:true}, {
      route:new URL(page.url()).hash,noOverflow:await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)
    });
  }
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:executable,args:["--no-sandbox","--disable-dev-shm-usage"]});
  let failures=0;
  try {
    for (const [name,run,width] of [["records",records,1440],["plans",plans,1440],["mobile",mobile,390]]) {
      const context=await browser.newContext({locale:"zh-CN",timezoneId:"UTC",viewport:{width,height:width===390?844:960}});
      const page=await context.newPage();page.setDefaultTimeout(5000);
      const errors=[];page.on("pageerror",error=>errors.push(error.message));
      try { await run(page);verify(name+" 浏览器运行错误",[],errors); }
      catch (error) { failures++;console.error(name+": "+error.message); }
      finally { await context.close(); }
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify(outcomes,null,2));
  if(failures)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
