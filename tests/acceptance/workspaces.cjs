const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || '/opt/codex/cua_node/lib/node_modules/playwright-core');
const site = process.env.SITE_URL || 'http://127.0.0.1:3039/';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  try {
    const page = await browser.newPage({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai', viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(7000);
    const today = '2026-12-01', tomorrow = '2026-12-02';
    const personalNote = '个人空间饮水测试', demoNote = '模拟空间饮水修改测试';
    const dialog = page.locator('dialog[open]');
    const note = text => page.locator('.pf-record-row').filter({hasText: text});
    const tab = name => page.locator('[data-view="' + name + '"]').click();
    const sw = () => page.locator('#workspace-switch').click();
    const waterLogs = () => page.evaluate(() => window.healthCatalogLogs('water'));
    const report = message => console.log('PASS ' + message);

    await page.clock.setFixedTime(new Date(today + 'T09:10:00+08:00'));
    await page.goto(site);
    assert.equal(await page.locator('.mocklabel').count(), 0);
    await page.getByRole('button', {name:'喝水', exact:true}).click();
    await dialog.locator('[name=amount]').fill('331');
    await dialog.locator('[name=note]').fill(personalNote);
    await dialog.getByRole('button', {name:'保存记录', exact:true}).click();
    await tab('records');
    assert.match(await note(personalNote).innerText(), /331 毫升/);
    report('个人空间新建 331 毫升饮水记录，记录列表显示正确');

    await sw();
    await page.locator('.mocklabel').waitFor();
    assert.equal((await waterLogs()).some(row => row.note === personalNote), false);
    for (const view of ['home', 'body', 'review', 'library', 'records', 'plan', 'devices']) {
      await tab(view);
      const active = page.locator('[aria-current="page"]');
      assert.equal(await active.getAttribute('data-view'), view);
      assert.equal(await page.locator('.mocklabel').isVisible(), true);
      assert.equal(await page.locator('.mocklabel').innerText(), '模拟数据');
      assert.match(await page.title(), /模拟空间/);
      assert.ok((await page.locator(view === 'home' ? '#overview' : '#secondary').innerText()).length > 15);
    }
    report('模拟空间 7 个页面均能打开并持续标明模拟数据');

    await tab('records');
    await page.locator('.pf-record-row[data-date="' + today + '"]').filter({hasText:'饮水量'}).first().click();
    await dialog.locator('[name=amount]').fill('778');
    await dialog.locator('[name=note]').fill(demoNote);
    await dialog.getByRole('button', {name:'保存记录', exact:true}).click();
    assert.match(await note(demoNote).innerText(), /778 毫升/);
    await page.reload();
    assert.match(await note(demoNote).innerText(), /778 毫升/);
    await sw();
    await tab('records');
    assert.equal(await page.locator('.pf-record-row').count(),1);
    assert.match(await note(personalNote).innerText(), /331 毫升/);
    assert.equal(await note(demoNote).count(),0);
    await page.reload();
    assert.match(await note(personalNote).innerText(), /331 毫升/);
    await sw();
    await page.locator('.mocklabel').waitFor();
    assert.ok((await waterLogs()).some(row => row.note === demoNote && row.amount === 778));
    assert.equal((await waterLogs()).some(row => row.note === personalNote), false);
    report('个人与模拟记录双向隔离，切换与刷新后各自的新增和修改仍在');

    const day = date => page.evaluate(key => ({
      steps: window.healthDay(key).steps,
      waterCount: window.healthDayLogs(key).filter(row => row.type === 'water').length
    }), date);
    const morning = await day(today);
    await page.clock.setFixedTime(new Date(today + 'T15:00:00+08:00'));
    // The real page focus listener should advance the active fixture without a reload.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const afternoon = await day(today);
    assert.ok(afternoon.steps > morning.steps);
    assert.ok(afternoon.waterCount > morning.waterCount);
    assert.ok((await waterLogs()).some(row => row.note === demoNote && row.amount === 778));
    report('同日外出再返回后，步数与饮水条数增加，手动修改仍为 778 毫升');

    await page.clock.setFixedTime(new Date(tomorrow + 'T08:00:00+08:00'));
    await page.reload();
    assert.match(await page.locator('#todaydate').innerText(), /12月2日/);
    const final = await day(today), first = await day(tomorrow);
    assert.ok(final.steps > afternoon.steps && final.waterCount > afternoon.waterCount);
    assert.ok(first.steps > 0 && first.steps < final.steps);
    assert.equal(first.waterCount,1);
    assert.ok((await waterLogs()).some(row => row.note === demoNote && row.amount === 778 && row.date === today));
    await page.reload();
    assert.deepEqual(await day(today), final);
    assert.deepEqual(await day(tomorrow), first);
    await sw();
    await tab('records');
    assert.equal(await page.locator('.pf-record-row').count(),1);
    assert.match(await note(personalNote).innerText(), /331 毫升/);
    report('跨天补齐前一日、生成当天数据；重复刷新不会重复记账，个人数据维持 1 条');
    assert.deepEqual(errors, []);
    report('全过程未触发浏览器脚本异常');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1 });
