// Run with Node and Playwright against a running PulseFit build.
// PULSEFIT_URL sets the origin. CHROMIUM_PATH sets the Chromium executable.
'use strict';
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || '/opt/codex/cua_node/lib/node_modules/playwright-core');

const origin = new URL(process.env.PULSEFIT_URL || process.argv[2] || 'http://127.0.0.1:3039/');
const reference = '2026-12-01T12:00:00Z';
const first = '2026-11-27';
const middle = '2026-11-29';
const last = '2026-12-01';
let count = 0;
function check(name, actual, expected) {
  assert.deepStrictEqual(actual, expected, name);
  console.log(JSON.stringify({ name, expected, actual }));
  count++;
}
const reading = (externalId, type, amount, date, time) => ({
  externalId, type, amount, timestamp: date + 'T' + time + ':00Z'
});
async function submitJournal(page, type, setup) {
  await page.locator('.pf-create').click();
  await page.locator('dialog[open] [data-type="' + type + '"]').click();
  const form = page.locator('dialog[open] form');
  await setup(form);
  await form.locator('[name=day]').fill(middle);
  await form.locator('[name=time]').fill(type === 'sleep' ? '08:11' : '18:35');
  await form.getByRole('button', { name:'保存记录' }).click();
  await form.waitFor({ state:'hidden' });
}

(async () => {
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({ executablePath, headless:true });
  try {
    console.log(JSON.stringify({ browser:browser.version(), origin:origin.origin, clock:reference, timezone:'UTC', viewport:'1440x900' }));
    const context = await browser.newContext({ locale:'zh-CN', timezoneId:'UTC', viewport:{ width:1440,height:900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));
    await page.clock.setFixedTime(new Date(reference));
    await page.goto(new URL('/#home', origin).href);
    check('Empty personal home has no fabricated heart readings', await page.locator('#signals .bs-readout').count(), 0);
    check('Empty state names device requirement', await page.locator('.bs-connection-copy h2').innerText(), '未接入手表');
    await page.getByRole('button', { name:'示例报告', exact:true }).click();
    const example = page.locator('.bs-example-dialog[open]');
    check('Explicit sample has seven measurements', await example.locator('.bs-dot').count(), 7);
    await example.getByRole('button',{ name:'关闭示例' }).click();
    check('Sample report writes no HRV records', await page.evaluate(()=>window.healthCatalogLogs('hrv').length), 0);

    // Ordinary watch ingestion is used for setup, including tied observation times.
    const batches = [
      { sourceId:'协议甲',deviceId:'手表甲',records:[
        reading('hrv-a1','hrv',51,first,'07:10'),
        reading('hrv-a2','hrv',41,middle,'07:30'),
        reading('hrv-a3','hrv',59,last,'06:48'),
        reading('sleep-a2','sleep',421,middle,'09:55')
      ] },
      { sourceId:'协议乙',deviceId:'手表乙',records:[
        reading('hrv-b2','hrv',67,middle,'07:30'),
        reading('hrv-b3','hrv',66,last,'06:48')
      ] }
    ];
    for(const batch of batches) {
      const result = await page.evaluate(input=>window.ingestWatchBatch(input),batch);
      check('Watch import '+batch.deviceId,result,{ inserted:batch.records.length,updated:0,skipped:0 });
    }
    await page.locator('[data-view=records]').click();
    await submitJournal(page,'sleep',async form=>{
      await form.locator('[name=hours]').fill('6');
      await form.locator('[name=minutePart]').fill('21');
    });
    await submitJournal(page,'feeling',async form=>{
      await form.locator('[name=mood]').selectOption('平静');
      await form.locator('[name=body]').selectOption('轻松');
    });

    const body = page.locator('#secondary .bs-page');
    const nav = async view => { await page.locator('[data-view='+view+']').click(); };
    const counts = async () => body.locator('.bs-metrics strong').allTextContents();
    const point = date => body.getByRole('button', {name:new RegExp('^'+date+'，')});
    await nav('home');
    const homeValue = await page.locator('.bs-readout b').first().innerText();
    await nav('library');
    const libraryValue = await page.locator('[data-library-type=hrv] .library-row-value').innerText();
    await nav('devices');
    const deviceCard = page.locator('.device-readout').filter({hasText:'HRV'});
    const deviceValue = await deviceCard.locator('strong').innerText();
    const canonical = await page.evaluate(()=>[window.healthDay('2026-12-01').hrv,window.getLatestWatchMeasurements().hrv.amount]);
    await nav('body');
    const bodyValue = await body.locator('.bs-detail-number b').first().innerText();
    check('Tied latest HRV agrees across home, library, device, heart and APIs',
      [homeValue,libraryValue,deviceValue,bodyValue,...canonical], ['66','66 ms','66','66',66,66]);
    check('Baseline excludes selected day and gaps; delta is 66 − median(51,67)',await counts(),['3 / 7 天','59 ms','+7 ms']);
    check('Seven-day range has three days of readings',await body.locator('.bs-dot').count(),3);
    check('Gaps are not bridged by measurement polylines',await body.locator('.bs-plot path[stroke]').count(),0);
    check('Missing sleep and feelings on latest day',await body.locator('.bs-context-missing').allTextContents(),['当日未记录','当日未记录']);

    await point(middle).click();
    const selection = body.locator('.bs-selection');
    check('Historical point time and tied HRV amount', await selection.locator('span,b').allTextContents(),['所选测量 '+middle+' 07:30','67 ms']);
    check('Historical measurement device and dataset', await body.locator('.bs-note-card').first().locator('p').innerText(), '手表乙 · 协议乙');
    const ctx = body.locator('.bs-note-card').nth(1);
    check('Context uses the historical measurement date',await ctx.locator('time').innerText(),middle);
    check('Same-day sleep uses manual override and matching timestamp, not later watch sleep',
      await ctx.locator('.bs-context-row').first().locator('span,small').allTextContents(), ['6小时21分','手动记录 · 记录时间 08:11']);
    check('Same-day mood and body carry their own timestamp',
      await ctx.locator('.bs-context-row').nth(1).locator('span,small').allTextContents(), ['平静 · 轻松','手动记录 · 18:35']);
    check('Middle-day comparison uses only preceding 51 ms', await counts(),['3 / 7 天','51 ms','+16 ms']);
    check('Mixed-device comparison labels provenance', (await body.locator('.bs-note').innerText()).includes('不同设备或数据源'),true);
    await point(first).click();
    check('First observed day has no fabricated reference or delta',await counts(),['3 / 7 天','暂无','—']);
    check('First-day chart omits baseline line',await body.locator('.bs-baseline').count(),0);
    check('Earlier date has its own missing context',await ctx.locator('.bs-context-missing').count(),2);
    await body.getByRole('button',{name:'30 天',exact:true}).click();
    check('Longer range preserves real counts, excludes missing dates',await counts(),['3 / 30 天','59 ms','+7 ms']);
    check('Browser runtime errors',pageErrors,[]);
    console.log(count+' checks passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error);process.exitCode=1; });
