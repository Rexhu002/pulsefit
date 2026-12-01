'use strict';

const assert = require('node:assert/strict');
let chromium;
try {
  ({ chromium } = require('playwright-core'));
} catch {
  ({ chromium } = require('/opt/codex/cua_node/lib/node_modules/playwright-core'));
}

// Usage: node weekly.cjs [local preview URL]. A fresh context is used per scenario.
// The fixed UTC date crosses a month boundary and keeps all expected ranges reproducible.
const app = process.argv[2] || 'http://127.0.0.1:3039/index.html';
const instant = '2026-12-01T12:00:00Z';
const recentRange = '11/24 – 11/30';
const priorRange = '11/17 – 11/23';
const fixture = () => ({});
function add(days, offset, amount, type = 'steps', time = '09:00', source = 'manual') {
  const date = new Date(Date.parse(instant) - 86400000 * offset).toISOString().slice(0, 10);
  const day = days[date] ||= { date, metrics: {}, schedule: [], logs: [] };
  const id = date + '/' + type + '/' + time;
  day.logs.push({ id, type, amount, time, source, mode: 'increment', timestamp: date + 'T' + time + ':00.000Z' });
}

async function review(page) {
  await page.locator('button[data-view=review]').click();
  await page.getByRole('heading', { name: '健康周回顾' }).waitFor();
}

async function readLead(page) {
  const lead = page.locator('#insights .rv-lead');
  assert.equal(await lead.count(), 1);
  const headline = await lead.getByRole('heading').innerText();
  const averages = await lead.locator('.rv-reading strong').allTextContents();
  const coverage = await lead.locator('.rv-reading small').allTextContents();
  const dates = await lead.locator('.rv-reading > span').allTextContents();
  return { headline, averages, coverage, dates };
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  let failures = 0;
  async function scenario(name, expected, days, validate) {
    const context = await browser.newContext({ locale: 'zh-CN', timezoneId: 'UTC', viewport: { width: 1440, height: 900 } });
    try {
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date(instant));
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await context.addInitScript(data => localStorage.setItem('pulsefit-personal-v2', JSON.stringify(data)), days);
      await page.goto(app, { waitUntil: 'load' });
      await page.getByRole('heading', { name: '健康总览', exact: true }).waitFor();
      const actual = await validate(page);
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ name, expected, actual, status: 'PASS' }));
    } catch (error) {
      ++failures;
      console.error(JSON.stringify({ name, expected, actual: error.message, status: 'FAIL' }));
    } finally {
      await context.close();
    }
  }
  try {
    await scenario('空工作台', '首页无周提要，周回顾为空且可记一笔', fixture(), async page => {
      assert.equal(await page.locator('#insights .rv-lead').count(), 0);
      await review(page);
      const empty = page.locator('.rv-empty');
      assert.match(await empty.innerText(), /暂无健康记录/);
      await empty.getByRole('button', { name: '记一笔' }).click();
      assert.ok(await page.locator('dialog[open]').isVisible());
      return '首页 0 条提要，回顾显示暂无记录，记一笔打开录入窗口';
    });

    const single = fixture();
    add(single, 1, 4200);
    await scenario('只有一天记录', '周表显示 4,200 步和 1/7 天，首页不推断趋势', single, async page => {
      assert.equal(await page.locator('#insights .rv-lead').count(), 0);
      await review(page);
      const row = page.getByRole('row').filter({ hasText: '步数' });
      assert.match(await row.innerText(), /4,200 步/);
      assert.match(await row.innerText(), /1 \/ 7 天/);
      assert.equal(await page.locator('.rv-tile').count(), 0);
      return '首页 0 条提要，周表记录 4,200 步和 1/7 天';
    });

    const partial = fixture();
    for (let i = 1; i <= 13; i++) add(partial, i, 8000);
    add(partial, 0, 800);
    await scenario('未结束的今天', '两期均值 8,000，覆盖 7/7 和 6/7，不出现下降', partial, async page => {
      const observed = await readLead(page);
      assert.deepEqual(observed.averages, ['8,000 步', '8,000 步']);
      assert.deepEqual(observed.coverage, ['7/7 天有记录', '6/7 天有记录']);
      assert.deepEqual(observed.dates, [recentRange, priorRange]);
      assert.doesNotMatch(observed.headline, /减少|下降/);
      await page.locator('#insights').getByRole('button', { name: '周回顾' }).click();
      assert.match(await page.getByRole('row').filter({ hasText: '步数' }).innerText(), /两期日均值相同/);
      return observed;
    });

    const gaps = fixture();
    for (const offset of [1, 2, 4, 6]) add(gaps, offset, 6500);
    for (const offset of [8, 10, 11, 12, 14]) add(gaps, offset, 5000);
    await scenario('两期各缺若干天', '仅取有记录日，6,500 对 5,000，日均增加 1,500 步', gaps, async page => {
      const observed = await readLead(page);
      assert.deepEqual(observed.averages, ['6,500 步', '5,000 步']);
      assert.deepEqual(observed.coverage, ['4/7 天有记录', '5/7 天有记录']);
      assert.deepEqual(observed.dates, [recentRange, priorRange]);
      assert.match(observed.headline, /日均增加 1,500 步/);
      await review(page);
      const row = await page.getByRole('row').filter({ hasText:'步数' }).innerText();
      assert.match(row, /4 \/ 7 天/);
      assert.match(row, /5 \/ 7 天/);
      assert.match(row, /日均增加 1,500 步/);
      return observed;
    });

    const sources = fixture();
    for (let offset = 2; offset <= 14; ++offset) add(sources, offset, offset <= 7 ? 8000 : 6000);
    add(sources, 1, 3000, 'steps', '08:00', 'legacy');
    add(sources, 1, 5000, 'steps', '18:30');
    add(sources, 1, 250, 'water', '12:00');
    await scenario('提要追溯到日期与指标', '11月30日两条步数记录，区分历史和手动，排除同日饮水记录', sources, async page => {
      const button = page.locator('#insights .rv-lead-detail');
      assert.match(await button.innerText(), /11月30日/);
      await button.click();
      const dialog = page.locator('dialog.hp-dialog[open]');
      assert.equal(await dialog.getByRole('heading').innerText(), '11月30日的健康记录');
      const rowText = await dialog.locator('.hp-log-row').allInnerTexts();
      assert.equal(rowText.length, 2);
      assert.match(rowText[0], /18:30 · 手动记录/);
      assert.match(rowText[0], /5,000 步/);
      assert.match(rowText[1], /08:00 · 历史记录 · 来源未注明/);
      assert.match(rowText[1], /3,000 步/);
      assert.doesNotMatch(await dialog.innerText(), /饮水|250 毫升/);
      await dialog.getByRole('button', {name:'关闭'}).click();
      assert.equal(await page.locator('dialog[open]').count(), 0);
      return rowText.map(line => line.replace(/\s+/g, ' '));
    });
  } finally {
    await browser.close();
  }
  if (failures) process.exitCode = 1;
}

run().catch(error => { console.error(error); process.exitCode = 1; });
