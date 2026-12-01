const {chromium} = require("/opt/codex/cua_node/lib/node_modules/playwright-core");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({executablePath:"/usr/bin/chromium", headless:true, args:["--no-sandbox","--disable-dev-shm-usage"]});
  try {
    const ctx = await browser.newContext({timezoneId:"Asia/Shanghai",locale:"zh-CN"});
    const page = await ctx.newPage();
    const errors=[]; page.on("pageerror", e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date("2026-12-01T06:12:35Z"));
    await page.goto("http://127.0.0.1:3039/index.html");
    const run = async (name, fn) => { await fn(); console.log("PASS", name); };
    await run("U07 current minute allowed, future minute blocked, tomorrow still usable for planning", async () => {
      await page.evaluate(()=>openLog("steps"));
      const d=page.locator("dialog[open]");
      await d.locator("[name=amount]").fill("1200"); await d.locator("[name=time]").fill("14:13");
      await d.getByRole("button",{name:"保存记录"}).click();
      assert.match(await d.getByRole("alert").innerText(),/不能晚于当前时间/);
      assert.equal(await page.evaluate(()=>healthCatalogLogs("steps").length),0);
      await d.locator("[name=time]").fill("14:12");await d.getByRole("button",{name:"保存记录"}).click();
      assert.equal(await page.evaluate(()=>healthDay().steps),1200);
      await page.goto("http://127.0.0.1:3039/index.html#plan"); await page.getByRole("button",{name:"添加训练",exact:true}).click();
      await d.locator("[name=title]").fill("合成计划");await d.locator("[name=type]").selectOption("run");await d.locator("[name=day]").fill("2026-12-02");
      await d.locator("[name=time]").fill("10:00");await d.locator("[name=duration]").fill("10");await d.getByRole("button",{name:/加入训练计划/}).click();
      assert.equal(await page.evaluate(()=>readHealthSnapshot().days["2026-12-02"].schedule[0].title),"合成计划");
    });
    const snapshot = await page.evaluate(()=>readHealthSnapshot());
    const key="2026-11-30";
    const template = {version:1,workspace:"personal",days:{[key]:{logs:[],schedule:[]}}};
    const note="<em data-test-mark>合成备注</em>";
    const title="<b data-plan-test>训练</b>";
    const manual={id:'r" data-attr-test="x',source:"manual",type:"water",amount:230,mode:"increment",time:"12:00",timestamp:"2026-11-30T04:00:00.000Z",note};
    const watch={id:"watch1",externalId:"obs1",source:"watch",sourceId:"测试来源",deviceId:"测试设备",type:"hrv",mode:"observation",amount:45.2,time:"13:03",timestamp:"2026-11-30T11:03:00.000Z",importedAt:"2026-12-01T04:00:00.000Z",note:""};
    const plan={id:"plan1",source:"manual",type:"run",time:"12:00",duration:20,done:false,title};
    const batch=structuredClone(template);batch.days[key].logs.push(manual,watch);batch.days[key].schedule.push(plan);
    const state=()=>page.evaluate(()=>localStorage.getItem("pulsefit-personal-v2"));
    const merge=(data,commit)=>page.evaluate(([s,c])=>mergeHealthSnapshot(s,{commit:c}),[data,commit]);
    await run("preview is inert; commit adds two measurements and one plan; subsequent import skips all", async () => {
      const before=await state();
      assert.equal((await merge(batch,false)).inserted,3);assert.equal(await state(),before);
      const committed=await merge(batch,true);assert.equal(committed.committed,true);assert.equal(committed.records.inserted,2);assert.equal(committed.plans.inserted,1);
      const after=await state();const same=await merge(batch,true);assert.equal(same.skipped,3);assert.equal(same.inserted,0);assert.equal(await state(),after);
      const reading=await page.evaluate(()=>getLatestWatchMeasurements().hrv);assert.equal(reading.date,key);assert.equal(reading.time,"13:03");
    });
    await run("identity conflicts/cross-workspace import roll back entire batch; watched external IDs deduplicate independent of import time", async () => {
      const before=await state();
      const alias=structuredClone(template);alias.days[key].logs.push({...watch,id:"alternate",importedAt:"2026-12-01T05:05:00Z"});
      assert.equal((await merge(alias,true)).skipped,1);
      alias.days[key].logs[0].amount=55;
      alias.days[key].logs.push({...manual,id:"would-be-new"});
      const r=await merge(alias,true);assert.equal(r.conflicts,1);assert.equal(r.inserted,1);assert.equal(r.committed,false);
      assert.equal(await state(),before);
      await assert.rejects(merge({...batch,workspace:"sandbox"},true),/空间/);
      const cross=structuredClone(template);cross.days[key].schedule.push({...plan,id:manual.id});
      assert.equal((await merge(cross,true)).conflicts,1);assert.equal(await state(),before);
    });
    await run("type/value/clock/source validation, whitelist export, independent snapshot object, no overwrite on quota error", async () => {
      const before=await state();
      for(const change of [{amount:-1},{type:["water"]},{time:["12:00"]},{source:"not-known"},{source:"watch"},{timestamp:"2026-02-30T08:00:00Z"},{mode:"observation"}]){
        const invalid=structuredClone(template);invalid.days[key].logs.push({...manual,id:"bad",...change});
        await assert.rejects(merge(invalid,true));assert.equal(await state(),before);
      }
      const exported=await page.evaluate(()=>{const s=readHealthSnapshot();Object.values(s.days)[0].logs.length=0;return readHealthSnapshot()});
      assert.ok(exported.days[key].logs.some(r=>r.id===manual.id));
      assert.deepEqual(Object.keys(exported.days[key]).sort(),["logs","schedule"]);
      const valid=structuredClone(template);valid.days[key].logs.push({...manual,id:"quota-test"});
      await page.evaluate(()=>{window.savedSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException("Synthetic quota","QuotaExceededError")}});
      await assert.rejects(merge(valid,true),/quota/i);
      await page.evaluate(()=>{Storage.prototype.setItem=window.savedSet});
      assert.equal(await state(),before);assert.ok(!(await page.evaluate(()=>healthCatalogLogs("water"))).some(r=>r.id==="quota-test"));
    });
    await run("imported HTML-like note, title and ID stay literal in records, edit dialog and plan view",async()=>{
      await page.goto("http://127.0.0.1:3039/index.html#records");
      const button=page.locator(".pf-record-row").filter({hasText:note});assert.equal(await button.count(),1);
      assert.equal(await button.getAttribute("data-entry"),manual.id);await button.click();
      assert.equal(await page.locator("dialog[open] [name=note]").inputValue(),note);
      assert.equal(await page.locator("[data-test-mark],[data-attr-test]").count(),0);await page.keyboard.press("Escape");
      await page.goto("http://127.0.0.1:3039/index.html#plan");
      await page.locator('input[type="date"]:visible').first().fill(key);
      await page.locator("input[type=date]:visible").first().dispatchEvent("change");
      assert.equal(await page.getByText(title,{exact:true}).count(),1);
      assert.equal(await page.locator("[data-plan-test]").count(),0);
    });
    await run("export preserves old future entry; restore refuses until its minute arrives, then restores exactly",async()=>{
      const oldDay="2026-12-01";
      const future={...manual,id:"legacy-future",source:"manual",amount:450,time:"14:13",timestamp:"2026-12-01T06:13:00.000Z",note:"旧版合成记录"};
      await page.evaluate(([day,row])=>{const k="pulsefit-personal-v2",d=JSON.parse(localStorage.getItem(k));d[day].logs.push(row);localStorage.setItem(k,JSON.stringify(d))},[oldDay,future]);
      const full=await page.evaluate(()=>readHealthSnapshot());
      assert.ok(full.days[oldDay].logs.some(r=>r.timestamp===future.timestamp && r.id===future.id));
      const other=await browser.newContext({timezoneId:"Asia/Shanghai"});const second=await other.newPage();
      await second.clock.setFixedTime(new Date("2026-12-01T06:12:35Z"));await second.goto("http://127.0.0.1:3039/");
      await assert.rejects(second.evaluate(s=>mergeHealthSnapshot(s,{commit:true}),full),/请在记录时间到达后重试/);
      assert.equal(await second.evaluate(()=>localStorage.getItem("pulsefit-personal-v2")),null);
      await second.clock.setFixedTime(new Date("2026-12-01T06:13:00Z"));
      assert.equal((await second.evaluate(s=>mergeHealthSnapshot(s,{commit:true}),full)).committed,true);
      const restored=await second.evaluate(()=>readHealthSnapshot());assert.deepEqual(restored,full);
      await other.close();
    });
    await run("sandbox snapshot round-trip validates every seeded metric and plan; personal storage stays isolated",async()=>{
      const before=await state();await page.goto("http://127.0.0.1:3039/?demo=1");
      const r=await page.evaluate(async()=>{const s=readHealthSnapshot();return {count:Object.values(s.days).reduce((a,d)=>a+d.logs.length+d.schedule.length,0),result:await mergeHealthSnapshot(s,{commit:true})}});
      assert.ok(r.count>100);assert.equal(r.count,r.result.skipped);assert.equal(r.result.conflicts,0);assert.equal(await state(),before);
    });
    assert.deepEqual(errors,[]);console.log("PASS no uncaught browser errors");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
