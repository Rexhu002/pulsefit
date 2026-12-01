const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_CORE || '/opt/codex/cua_node/lib/node_modules/playwright-core');
const origin=new URL(process.env.PULSEFIT_TEST_URL || 'http://127.0.0.1:3039/');
if(!['localhost','127.0.0.1','[::1]'].includes(origin.hostname))throw Error('Use an isolated local test origin');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const c=await b.newContext({timezoneId:'Asia/Shanghai',locale:'zh-CN'});const p=await c.newPage();p.setDefaultTimeout(4000);
 await p.clock.setFixedTime(new Date('2026-12-02T12:00:30+08:00'));await p.goto(origin.href);
 const modal=p.locator('dialog[open]'),save=modal.getByRole('button',{name:'保存记录',exact:true});
 const health=()=>p.evaluate(()=>({water:healthDay().water,rows:healthCatalogLogs('water').length}));
 const check=(label,value,expected)=>{assert.deepEqual(value,expected,label);console.log(JSON.stringify({name:label,status:'PASS',expected,actual:value}))};
 const openWater=async()=>{await p.getByRole('button',{name:'记录健康数据',exact:true}).click();await modal.getByRole('button',{name:'饮水量',exact:true}).click()};
 await openWater();await modal.locator('[name=amount]').fill('250');await modal.locator('[name=time]').fill('22:00');await save.click();check('U07 at noon: future 22:00 drink rejected',await health(),{water:null,rows:0});assert(await modal.isVisible());
 await modal.locator('[name=time]').fill('12:00');await save.click();await modal.waitFor({state:'hidden'});check('Current minute at 12:00:30 accepted',await health(),{water:250,rows:1});
 await openWater();await modal.locator('[name=amount]').fill('15');await modal.locator('[name=time]').fill('11:59');await save.click();await modal.waitFor({state:'hidden'});check('Previous minute accepted',await health(),{water:265,rows:2});
 await openWater();await modal.locator('[name=amount]').fill('20');await modal.locator('[name=day]').fill('2026-12-01');await modal.locator('[name=time]').fill('22:00');await save.click();await modal.waitFor({state:'hidden'});check('Previous-day evening accepted with no effect on today',await p.evaluate(()=>({today:healthDay().water,yesterday:healthDay('2026-12-01').water})),{today:265,yesterday:20});
 await p.locator('[data-view=plan]').click();await p.locator('.pf-create').click();await modal.locator('[name=title]').fill('未来训练 UAT');await modal.locator('[name=type]').selectOption('run');await modal.locator('[name=day]').fill('2026-12-03');await modal.locator('[name=time]').fill('18:00');await modal.locator('[name=duration]').fill('25');await modal.locator('[type=submit]').click();await modal.waitFor({state:'hidden'});
 await p.locator('[data-workout]').click();check('Tomorrow workout creation does not log activity',await p.evaluate(()=>healthCatalogLogs('minutes').length),0);check('Tomorrow completion unavailable',await modal.getByRole('button',{name:'完成训练并记录时长'}).count(),0);
 await modal.locator('[data-adjust]').click();await modal.locator('[name=day]').fill('2026-12-02');await modal.locator('[type=submit]').click();await modal.waitFor({state:'hidden'});await p.locator('[data-workout]').click();
 const finish=modal.getByRole('button',{name:'完成训练并记录时长'});if(await finish.count())await finish.click();const entries=await p.evaluate(()=>healthCatalogLogs('minutes'));check('Later-today planned start never creates future observation',entries.every(e=>new Date(e.timestamp).valueOf()<=new Date('2026-12-02T12:00:30+08:00').valueOf()),true);console.log(JSON.stringify({sameDayCompletion:entries.map(e=>({time:e.time,amount:e.amount}))}));
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
