/*
End-to-end acceptance tests through #devices local file uploads and a real download.
Run node transfer-flows.cjs with a localhost build, installed Chromium, Playwright,
and Python 3 (zipfile fixture generator). Each run uses fresh browser contexts.
*/
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'/opt/codex/cua_node/lib/node_modules/playwright-core');
const base=new URL(process.env.PULSEFIT_TEST_URL||'http://127.0.0.1:3039/');
if(!['localhost','127.0.0.1','[::1]'].includes(base.hostname))throw Error('Use an isolated localhost test build.');
const wakeDay='2026-11-24';
const rec=(type,value,start,end,unit='')=>'<Record type="'+type+'" sourceName="QA Wrist" sourceVersion="1.0" unit="'+unit+'" startDate="'+start+' +0800" endDate="'+end+' +0800" creationDate="'+end+' +0800" value="'+value+'"/>';
const sleep=(stage,start,end)=>rec('HKCategoryTypeIdentifierSleepAnalysis','HKCategoryValueSleepAnalysis'+stage,start,end);
const xml='<?xml version="1.0" encoding="UTF-8"?><HealthData locale="zh_CN">'+[
 sleep('AsleepCore','2026-11-23 23:00:00','2026-11-24 01:00:00'),
 sleep('AsleepDeep','2026-11-24 00:30:00','2026-11-24 01:30:00'),
 sleep('Awake','2026-11-24 01:20:00','2026-11-24 01:45:00'),
 sleep('AsleepREM','2026-11-24 01:45:00','2026-11-24 03:00:00'),
 sleep('InBed','2026-11-23 22:00:00','2026-11-24 05:15:00'),
 rec('HKQuantityTypeIdentifierHeartRateVariabilitySDNN','0.045','2026-11-24 00:10:03','2026-11-24 00:10:38','s'),
 rec('HKQuantityTypeIdentifierRestingHeartRate','61','2026-11-24 07:00:04','2026-11-24 07:00:14','count/min'),
 rec('HKQuantityTypeIdentifierHeartRateVariabilitySDNN','62.5','2026-11-25 06:20:01','2026-11-25 06:20:15','ms'),
 rec('HKQuantityTypeIdentifierStepCount','9999','2026-11-24 18:00:00','2026-11-24 18:15:00','count')
].join('')+'</HealthData>';
const zip=execFileSync('python3',['-c','import sys,zipfile,io; b=io.BytesIO(); z=zipfile.ZipFile(b,"w",zipfile.ZIP_DEFLATED); z.writestr("apple_health_export/export.xml",sys.stdin.buffer.read()); z.close(); sys.stdout.buffer.write(b.getvalue())'],{input:xml});
function file(name,mimeType,data){return {name,mimeType,buffer:Buffer.from(data)}}
const xmlFile=file('export.xml','application/xml',xml);
const zipFile=file('export.zip','application/zip',zip);
const jsonFile=data=>file('backup.json','application/json',JSON.stringify(data));
const modal=p=>p.locator('dialog.tx-dialog[open]');
const selector={apple:'#transfers input[accept=".xml,.zip"]',backup:'#transfers input[accept*=".json"]'};
async function upload(p,kind,data){await p.locator(selector[kind]).setInputFiles(data);}
async function preview(p,kind,data){
 await upload(p,kind,data);
 try{await modal(p).waitFor({timeout:5000});}
 catch(e){throw Error('Preview failed: '+(await p.locator('#transfers .tx-status').textContent())+'; '+e.message)}
 return modal(p).locator('.tx-stat strong').evaluateAll(items=>items.map(i=>Number(i.textContent.replaceAll(',',''))));
}
async function dismiss(p){await modal(p).getByRole('button',{name:'取消',exact:true}).click();await modal(p).waitFor({state:'hidden'})}
async function commit(p,label){await modal(p).getByRole('button',{name:label,exact:true}).click();await modal(p).waitFor({state:'hidden'})}
const saved=p=>p.evaluate(()=>localStorage.getItem('pulsefit-personal-v2'));
function check(name,actual,expected){assert.deepEqual(actual,expected,name);console.log(JSON.stringify({name,status:'PASS',expected,actual}))}
async function backup(p){
 const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'下载备份',exact:true}).click()]);
 const content=[];const stream=await dl.createReadStream();for await(const buf of stream)content.push(buf);
 return JSON.parse(Buffer.concat(content).toString('utf8'));
}
const summarized=p=>p.evaluate(()=>{const {days,workspace,version}=readHealthSnapshot();return {workspace,version,logs:Object.values(days).flatMap(d=>d.logs).map(l=>({id:l.id,type:l.type,amount:l.amount,timestamp:l.timestamp,source:l.source,note:l.note||'',deviceId:l.deviceId||null,sourceId:l.sourceId||null})).sort((a,b)=>a.id.localeCompare(b.id)),plans:Object.values(days).flatMap(d=>d.schedule).sort((a,b)=>a.id.localeCompare(b.id))}});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 const contexts=[];const errors=[];
 async function page(demo=false,zone='Asia/Shanghai'){
  const c=await b.newContext({locale:'zh-CN',timezoneId:zone,viewport:{width:1440,height:960},acceptDownloads:true});contexts.push(c);
  const p=await c.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-12-02T12:00:30+08:00'));
  await p.goto(base.href+(demo?'?demo=1':'')+'#devices');await p.locator(selector.apple).waitFor({state:'attached'});return p;
 }
 try{
 const p=await page();const clean=await saved(p);
 check('XML preview count [new, existing, conflicts]',await preview(p,'apple',xmlFile),[4,0,0]);
 check('Preview leaves personal storage intact',await saved(p),clean);
 await dismiss(p);check('Cancel leaves personal storage intact',await saved(p),clean);
 await preview(p,'apple',xmlFile);await commit(p,'确认导入');
 const health=await p.evaluate(day=>({
  sleep:healthDay(day).sleep,previousNight:healthDay('2026-11-23').sleep,restingHeartRate:healthDay(day).restingHeartRate,
  hrv:healthDay(day).hrv,steps:healthDay(day).steps,hrvStamps:healthCatalogLogs('hrv').map(r=>r.timestamp),
  restingStamp:healthCatalogLogs('restingHeartRate')[0].timestamp,restingSource:healthCatalogLogs('restingHeartRate')[0].source,
  devices:getImportedSources().length,deviceCount:getImportedSources()[0].count
 }),wakeDay);
 check('Sleep union, awake/in-bed exclusion, wake day, HRV conversion, local timestamps & source',health,{
  sleep:215,previousNight:null,restingHeartRate:61,hrv:45,steps:null,
  hrvStamps:['2026-11-24T22:20:15.000Z','2026-11-23T16:10:38.000Z'],restingStamp:'2026-11-23T23:00:14.000Z',restingSource:'watch',devices:1,deviceCount:4
 });
 const first=await summarized(p);check('Imported sourceName is preserved on all 4 rows',first.logs.every(l=>l.source==='watch' && Boolean(l.deviceId) && l.sourceId==='Apple 健康 · QA Wrist'),true);
 check('Device measurement readouts in DOM',await p.locator('.device-readout strong').allInnerTexts(),['61','62.5']);
 const appleSaved=await saved(p);
 check('Second identical XML',await preview(p,'apple',xmlFile),[0,4,0]);assert(await modal(p).getByRole('button',{name:'确认导入'}).isDisabled());await dismiss(p);
 check('Equivalent ZIP duplicate',await preview(p,'apple',zipFile),[0,4,0]);await dismiss(p);check('Duplicate files do not write',await saved(p)===appleSaved,true);
 const revisedXML=file('export.xml','application/xml',xml.replace('2026-11-23 23:00:00','2026-11-23 22:50:00'));
 check('Changed sleep total for the same wake day',await preview(p,'apple',revisedXML),[0,3,1]);
 assert(await modal(p).getByRole('button',{name:'确认导入'}).isDisabled());await dismiss(p);check('Conflicting Apple sleep does not replace the saved night',await saved(p)===appleSaved,true);
 const zipped=await page(false,'America/Los_Angeles');check('ZIP in independent blank session',await preview(zipped,'apple',zipFile),[4,0,0]);await commit(zipped,'确认导入');
 check('Browser timezone change retains wake date and local wall time',await zipped.evaluate(()=>healthCatalogLogs('hrv').map(r=>r.date+' '+r.time)),['2026-11-25 06:20','2026-11-24 00:10']);
 check('ZIP and XML produce identical record contents and IDs',JSON.stringify(await summarized(zipped))===JSON.stringify(first),true);
 await p.getByRole('button',{name:'记录数据',exact:true}).click();await p.locator('dialog[open] [data-type=water]').click();
 await p.locator('dialog[open] [name=amount]').fill('385');await p.getByRole('button',{name:'保存记录',exact:true}).click();await p.locator('dialog[open]').waitFor({state:'hidden'});
 await p.locator('[data-view=plan]').click();await p.locator('.pf-create').click();
 const f=p.locator('dialog[open]');await f.locator('[name=title]').fill('晚间训练备份');await f.locator('[name=type]').selectOption('run');await f.locator('[name=time]').fill('18:15');await f.locator('[name=duration]').fill('35');await f.locator('[type=submit]').click();await f.waitFor({state:'hidden'});
 await p.locator('[data-view=devices]').click();const original=await summarized(p);const data=await backup(p);
 check('Downloaded backup includes logs and plan',{workspace:data.workspace,version:data.version,records:Object.values(data.days).flatMap(d=>d.logs).length,plans:Object.values(data.days).flatMap(d=>d.schedule).length},{workspace:'personal',version:1,records:5,plans:1});
 const fresh=await page();const initial=await saved(fresh);check('Backup restore preview',await preview(fresh,'backup',jsonFile(data)),[6,0,0]);
 check('Restore preview dry run',await saved(fresh),initial);await dismiss(fresh);check('Restore cancel dry run',await saved(fresh),initial);
 await preview(fresh,'backup',jsonFile(data));await commit(fresh,'确认恢复');await fresh.reload();
 check('Fresh browser restores exact watch/manual records and plan IDs',JSON.stringify(await summarized(fresh))===JSON.stringify(original),true);
 check('Second restore is idempotent',await preview(fresh,'backup',jsonFile(data)),[0,6,0]);await dismiss(fresh);
 const stable=await saved(fresh);
 const conflicting=structuredClone(data);const dayWithWater=Object.values(conflicting.days).find(d=>d.logs.some(r=>r.type==='water'));
 const w=dayWithWater.logs.find(r=>r.type==='water');w.amount=300;
 dayWithWater.logs.push({...w,amount:70,id:'qa-unique-batch-row'});
 check('Mixed conflict batch [would insert, skipped, conflicts]',await preview(fresh,'backup',jsonFile(conflicting)),[1,5,1]);
 assert(await modal(fresh).getByRole('button',{name:'确认恢复'}).isDisabled());await dismiss(fresh);check('Conflicting batch atomic; no partial insert',await saved(fresh)===stable,true);
 const sandbox=await page(true);const sandboxBefore=await summarized(sandbox);
 await upload(sandbox,'backup',jsonFile(data));await sandbox.locator('#transfers .tx-status.tx-error').waitFor();check('Personal backup rejected in mock workspace',JSON.stringify(await summarized(sandbox))===JSON.stringify(sandboxBefore),true);
 const simulated=await backup(sandbox);await upload(fresh,'backup',jsonFile(simulated));await fresh.locator('#transfers .tx-status.tx-error').waitFor();check('Mock backup rejected in personal workspace',await saved(fresh)===stable,true);
 check('No fixture data in sandbox personal storage',await saved(sandbox),null);
 // A second tab writes one conflicting ID after tab A has previewed a new backup.
 const race=await page();check('Fresh race preview',await preview(race,'backup',jsonFile(data)),[6,0,0]);
 const peer=await race.context().newPage();await peer.goto(base.href+'#devices');const peerBackup=structuredClone(data);
 peerBackup.days={};for(const [date,day] of Object.entries(data.days)){
   const log=day.logs.find(r=>r.type==='water');if(log)peerBackup.days[date]={date,logs:[{...log,amount:777}],schedule:[]};
 }
 await preview(peer,'backup',jsonFile(peerBackup));await commit(peer,'确认恢复');
 await modal(race).getByRole('button',{name:'确认恢复'}).click();
 await modal(race).locator('.tx-explanation.tx-error').waitFor();const concurrent=await summarized(race);
 check('Commit rechecks against concurrent restore; no partial write',{records:concurrent.logs.length,amount:concurrent.logs[0].amount,plans:concurrent.plans.length},{records:1,amount:777,plans:0});
 check('Unhandled JS errors',errors,[]);
 }finally{for(const c of contexts)await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
