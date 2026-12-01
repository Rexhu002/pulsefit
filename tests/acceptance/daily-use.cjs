const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_CORE || '/opt/codex/cua_node/lib/node_modules/playwright-core');
const base = process.env.SITE_URL || 'http://127.0.0.1:3039/';
(async () => {
 const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 try {
  const page=await browser.newPage({timezoneId:'Asia/Shanghai',locale:'zh-CN',reducedMotion:'reduce',viewport:{width:390,height:844}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-12-02T12:00:00+08:00')});
  await page.goto(base);
  const entries=()=>page.evaluate(()=>healthCatalogLogs('mindful').map(row=>row.amount));
  const start=()=>page.getByRole('button',{name:'呼吸 1 分钟',exact:true}).click();
  await start();await page.clock.fastForward(5000);assert.equal(await page.locator('.pf-breathe-phase').innerText(),'呼气');
  assert.equal(await page.locator('.pf-breathe-orb').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.getByRole('button',{name:'结束练习'}).click();assert.deepEqual(await entries(),[]);
  console.log('BREATH-1 PASS: after 5s phase=呼气; reduced motion=none; early exit=0 logs.');
  await start();await page.clock.fastForward(61000);await page.getByRole('button',{name:'关闭',exact:true}).last().click();
  assert.deepEqual(await entries(),[]);await start();await page.clock.fastForward(61000);
  await page.getByRole('button',{name:'保存 1 分钟正念'}).click();await page.reload();assert.deepEqual(await entries(),[1]);
  console.log('BREATH-2 PASS: completed and closed=0 logs; completed and saved=1 minute after reload.');
  await page.locator('#workspace-switch').click();await page.locator('#navtoggle').click();await page.locator('[data-view=library]').click();
  const search=page.getByRole('searchbox');await search.fill('HRV');assert.equal(await page.locator('.library-row').count(),1);
  await page.locator('[data-library-type=hrv]').click();const count7=await page.locator('.library-log').count();await page.locator('dialog [data-range="30"]').click();const count30=await page.locator('.library-log').count();assert(count30>count7&&count7>0);
  await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),0);
  await search.fill('不存在的指标');assert.equal(await page.locator('.library-row').count(),0);
  await search.fill('');assert.equal(await page.locator('.library-row').count(),12);
  console.log('LIBRARY PASS: HRV search=1 result, 7/30-day logs='+count7+'/'+count30+', Esc closed detail, unknown=0, clear=12.');
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:844});
    await page.goto(base+'?demo=1#home');
    const layout=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);assert.equal(layout[1],layout[0],JSON.stringify(layout));
  }
  assert.deepEqual(errors,[]);console.log('LAYOUT PASS: 320/390/768/1440 px home, no horizontal overflow; no uncaught page errors.');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
