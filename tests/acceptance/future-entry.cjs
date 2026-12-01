const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_CORE || '/opt/codex/cua_node/lib/node_modules/playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 try {
  const p=await browser.newPage({timezoneId:'Asia/Shanghai'});await p.clock.install({time:new Date('2026-12-02T12:00:00+08:00')});await p.goto(process.env.SITE_URL||'http://127.0.0.1:3039/');
  await p.getByRole('button',{name:/喝水/}).click();await p.locator('[name=amount]').fill('250');await p.locator('[name=time]').fill('22:00');await p.getByRole('button',{name:'保存记录'}).click();
  const actual=await p.evaluate(()=>({time:healthDayLogs().find(r=>r.type==='water')?.time,water:healthDay().water}));console.log('At 12:00 after saving 22:00, actual:',actual);
  assert.equal(actual.water,null,'Future consumption should not yet contribute to observed intake');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
