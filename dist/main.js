const views=['home','records','plan','devices','library','body','review'];
let currentView='home';
function localKey(offset=0){
 const d=new Date();d.setDate(d.getDate()+offset);
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
const metrics=[
 {key:'sleep',title:'昨夜睡眠',icon:'sleep',unit:'分钟',color:'#8872c7',bg:'#f1edf7',chart:'bars'},
 {key:'steps',title:'今日步数',icon:'steps',unit:'步',color:'#67a46c',bg:'#eaf2e8',chart:'line'},
 {key:'water',title:'饮水量',icon:'water',unit:'ml',color:'#5699c9',bg:'#e8f2f4',chart:'bars'},
 {key:'minutes',title:'活动时长',icon:'clock',unit:'分钟',color:'#d98a57',bg:'#fbefe2',chart:'line'},
 {key:'calories',title:'活动消耗',icon:'flame',unit:'kcal',color:'#b77958',bg:'#f9eaaa',chart:'bars'},
 {key:'weight',title:'体重',icon:'weight',unit:'kg',color:'#849bbb',bg:'#eaf0f7',chart:'line'},
 {key:'distance',title:'步行距离',icon:'distance',unit:'km',color:'#819d6b',bg:'#eff4e8',chart:'bars'},
 {key:'caffeine',title:'咖啡因摄入',icon:'caffeine',unit:'mg',color:'#ba8f6f',bg:'#f5ede6',chart:'bars'},
 {key:'mindful',title:'正念时长',icon:'leaf',unit:'分钟',color:'#9c83bb',bg:'#f0eaf7',chart:'bars'},
 {key:'feeling',title:'此刻感受',icon:'smile',color:'#8c835d',bg:'#f4efde'}
];
const settingsKey=window.isMockWorkspace?'pulsefit-sandbox-metrics-v1':'pulsefit-home-metrics-v1';
const defaults=['sleep','steps','water','minutes'];
let selectedMetrics=defaults;
try{
 const saved=JSON.parse(localStorage.getItem(settingsKey));
 if(Array.isArray(saved)&&saved.length&&saved.length<=4&&saved.every(key=>metrics.some(m=>m.key===key)))selectedMetrics=saved;
}catch{}
window.chooseMetrics=()=>{
 const dialog=document.createElement('dialog');dialog.className='pf-dialog';dialog.setAttribute('aria-label','自定义今日指标');
 dialog.innerHTML='<div class="pf-dialog-head"><h2>自定义今日指标</h2><button type="button" class="pf-close" aria-label="关闭">×</button></div><form class="choose-form"><p>选择 1 至 4 项在首页展示。</p><div class="metric-options"></div><button class="primary" type="submit">保存</button></form>';
 const choices=dialog.querySelector('.metric-options'),save=dialog.querySelector('[type=submit]');
 for(const m of metrics){
   const option=document.createElement('label');option.innerHTML='<input type="checkbox" value="'+m.key+'">'+icon(m.icon,17)+m.title;
   option.querySelector('input').checked=selectedMetrics.includes(m.key);choices.append(option);
 }
 function update(){const checked=choices.querySelectorAll(':checked').length;save.disabled=checked<1||checked>4;choices.querySelectorAll('input').forEach(el=>el.disabled=checked>=4&&!el.checked)}
 update();choices.onchange=update;
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();selectedMetrics=[...choices.querySelectorAll(':checked')].map(el=>el.value);try{localStorage.setItem(settingsKey,JSON.stringify(selectedMetrics))}catch{}renderAll();dialog.close()};
 dialog.querySelector('.pf-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
};
function metricValue(metric,value){
 if(!Number.isFinite(value))return '<strong>—</strong><small>待记录</small>';
 if(metric.key==='sleep')return '<strong>'+Math.floor(value/60)+'</strong><small>小时</small><strong>'+Math.round(value%60)+'</strong><small>分</small>';
 return '<strong>'+value.toLocaleString('zh-CN')+'</strong><small>'+metric.unit+'</small>';
}
function spark(metric,values){
 const valid=values.filter(Number.isFinite);
 if(valid.length===0)return '<div class="nohistory"><span>尚无记录</span></div>';
 const max=Math.max(...valid,1),min=Math.min(...valid);
 const y=v=>24-(v-(min*.68))/(max-min*.68)*20;
 let plot='';
 if(metric.chart==='bars'){
   values.forEach((v,i)=>{if(Number.isFinite(v)){let top=y(v);plot+='<rect x="'+(i*30+5)+'" y="'+top+'" width="19" height="'+(27-top)+'" rx="2.4" fill="'+metric.color+'" opacity="'+(i===6?1:0.55+i*.055)+'"/>'}});
 }else{
   let segment=[];
   function finish(){if(!segment.length)return;const points=segment.map(([x,y])=>x+' '+y).join(' L');plot+='<path d="M'+points+' L'+segment.at(-1)[0]+' 28 L'+segment[0][0]+' 28 Z" fill="url(#fade-'+metric.key+')"/><path d="M'+points+'" fill="none" stroke="'+metric.color+'" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';segment=[];}
   values.forEach((v,i)=>{if(Number.isFinite(v)){segment.push([i*33+3,y(v)]);plot+='<circle cx="'+(i*33+3)+'" cy="'+y(v)+'" r="1.8" fill="'+metric.color+'"/>';}else finish()});finish();
 }
 return '<svg class="metricspark" viewBox="0 0 208 29" preserveAspectRatio="none" aria-label="最近七天的'+metric.title+'" role="img"><defs><linearGradient id="fade-'+metric.key+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+metric.color+'" stop-opacity=".18"/><stop offset="1" stop-color="'+metric.color+'" stop-opacity=".015"/></linearGradient></defs>'+plot+'</svg>';
}
function renderMetrics(today){
 const box=document.getElementById('metrics');box.replaceChildren();
 const days=Array.from({length:7},(_,i)=>healthDay(localKey(i-6)));
 for(const metric of metrics.filter(item=>selectedMetrics.includes(item.key))){
   const btn=document.createElement('button'),values=days.map(day=>day.metricSources?.[metric.key]==='demo'?null:day[metric.key]);
   btn.className='metric';btn.type='button';btn.setAttribute('aria-label','查看'+metric.title+'详情');
   btn.innerHTML='<div class="metric-top"><span class="metric-icon" style="background:'+metric.bg+';color:'+metric.color+'">'+icon(metric.icon,18)+'</span>'+metric.title+'</div><div class="metric-value">'+metricValue(metric,today[metric.key])+'</div>'+spark(metric,values)+'<div class="metric-meta">近 7 天 · 已记录 '+values.filter(Number.isFinite).length+' 天</div>';
   if(today.source==='mixed' && today.metricSources?.[metric.key]==='demo'){
     const source=document.createElement('span');source.className='demo-tag';source.textContent='示例';btn.querySelector('.metric-top').append(source);
   }
   if(metric.key==='feeling'){
     const recent=today.feeling;
     btn.querySelector('.metric-value').textContent=recent ? [recent.mood,recent.body].filter(Boolean).join(' · ') : '待记录';
     btn.querySelector('.metric-value').classList.add('feeling-text');
     const graph=btn.querySelector('.nohistory');if(graph)graph.textContent=recent?'最近记录 '+recent.time:'记录当下的心情或身体感受';
     btn.querySelector('.metric-meta').textContent='近 7 天 · 已记录 '+values.filter(Boolean).length+' 天';
   }
   const hasHistory=values.some(v=>v!==null&&v!==undefined);
   if(!hasHistory){
     btn.classList.add('unmeasured');btn.setAttribute('aria-label','添加'+metric.title+'记录');
     btn.querySelector('.metric-value').textContent='尚未记录';
     btn.querySelector('.nohistory')?.remove();
     btn.querySelector('.metric-meta').textContent='＋ 添加记录';
   }
   btn.onclick=()=>hasHistory?showMetricDetail(metric.key):openLog(metric.key);box.append(btn);
 }
 const feeling=today.feeling;
 document.getElementById('herotitle').textContent=feeling?.mood?'心情'+feeling.mood:feeling?.body?'身体感觉'+feeling.body:'今天感觉如何？';
 document.getElementById('herotext').textContent=feeling?([feeling.mood&&feeling.body?'身体感觉'+feeling.body:'','今天 '+feeling.time+' 记录'].filter(Boolean).join(' · ')):'记下心情，也留意身体的感受。';
}
const sources={manual:'手动记录',watch:'手表记录',legacy:'历史记录',mixed:'多来源记录'};
const healthCategories=[
 ['心脏','静息心率、HRV','heart','#f9e8ec','#ba5d76'],
 ['睡眠','睡眠时长','sleep','#f0eaf8','#8c70b2'],
 ['活动','步数、距离与运动','steps','#f9ede1','#af7846'],
 ['营养','饮水与咖啡因','water','#e4f2ee','#57917c'],
 ['身体测量','体重','weight','#e9eff7','#6c88a7'],
 ['心理健康','感受与正念','smile','#f6f1d9','#998747']
];
function renderCategories(){
 const host=document.getElementById('categories');
 for(const [name,description,glyph,bg,color] of healthCategories){
   const b=document.createElement('button');b.className='category';
   b.innerHTML='<span class="categoryicon" style="background:'+bg+';color:'+color+'">'+icon(glyph,19)+'</span><span><strong>'+name+'</strong><small>'+description+'</small></span>'+icon('chevron',14);
   b.onclick=()=>openHealthCategory(name);host.append(b);
 }
}
function renderJournal(){
 const history=[...metrics.map(m=>m.key),'hrv','restingHeartRate'].flatMap(type=>healthCatalogLogs(type)).filter(row=>row.source!=='demo').sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
 const recent=history.slice(0,1),hasRecords=recent.length>0;
 document.getElementById('overview').classList.toggle('has-history',hasRecords);
 const recentBox=document.getElementById('recentlist'),quickBox=document.getElementById('quicklist');
 document.getElementById('tracked').hidden=!hasRecords;
 document.getElementById('explore').hidden=hasRecords;
 recentBox.hidden=!hasRecords;quickBox.hidden=hasRecords;
 document.getElementById('allrecords').hidden=!hasRecords;
 document.getElementById('journaltitle').textContent=hasRecords?'最近记录':'快速记录';
 document.getElementById('introtext').textContent=hasRecords?'查看最近记录与一周变化。':'从一条日常记录开始。';
 const todayCount=history.filter(row=>row.date===localKey()).length;
 document.getElementById('sourcestatus').textContent='今天已记录 '+todayCount+' 条';
 quickBox.replaceChildren();recentBox.replaceChildren();
 if(!hasRecords){
   for(const [type,label] of [['sleep','昨夜睡眠'],['water','喝水'],['steps','步数'],['weight','体重']]){
     const m=metrics.find(item=>item.key===type),b=document.createElement('button');b.className='quickentry';
     b.innerHTML='<span class="entryicon" style="background:'+m.bg+';color:'+m.color+'">'+icon(m.icon,16)+'</span>'+label+'<span class="tinyadd" aria-hidden="true">+</span>';
     b.onclick=()=>openLog(type);quickBox.append(b);
   }
   return;
 }
 for(const row of recent){
   const m=metrics.find(item=>item.key===row.type),b=document.createElement('button');b.className='journalrow';
   b.innerHTML='<span class="entryicon" style="background:'+(m?.bg||'#f7ebf0')+';color:'+(m?.color||'#a95b78')+'">'+icon(m?.icon||'heart',16)+'</span><span class="jrlabel"><strong></strong><small></small></span><span class="jrvalue"></span>';
   b.querySelector('strong').textContent=row.label;
   b.querySelector('small').textContent=(row.date===localKey()?'今天':row.date.slice(5))+' '+row.time+' · '+(sources[row.source]||'历史记录');
   b.querySelector('.jrvalue').textContent=row.value;
   b.onclick=()=>editHealthLog(row.date,row.id);recentBox.append(b);
 }
}
function arrangeHome(){
 const lead=document.querySelector('.leadgrid'),hero=document.querySelector('.hero');
 const insights=document.getElementById('insights'),signals=document.getElementById('signals');
 const journal=document.getElementById('journal'),strip=document.getElementById('latest-strip');
 const details=document.getElementById('daily-detail'),trend=document.getElementById('panels');
 const hasInsight=!insights.hidden && insights.childElementCount>0;
 const hasWatch=Boolean(signals.querySelector('.bs-card'));
 const hasHistory=document.getElementById('overview').classList.contains('has-history');
 lead.append(hasInsight?insights:hero);
 if(hasWatch)lead.append(signals);
 else lead.append(hasInsight?hero:journal);
 if(hasWatch&&hasInsight)details.append(hero);
 details.prepend(trend);
 if(!hasInsight)details.append(insights);
 if(!hasWatch)document.getElementById('signal-slot').append(signals);
 if(hasHistory&&(hasWatch||hasInsight))strip.append(journal);
 document.getElementById('overview').classList.toggle('has-highlight',hasInsight);
}
const navToggle=document.getElementById('navtoggle'),sidebar=document.querySelector('.sidebar');
function setNavigation(open){sidebar.classList.toggle('menu-open',open);navToggle.setAttribute('aria-expanded',String(open))}
navToggle.onclick=()=>setNavigation(navToggle.getAttribute('aria-expanded')!=='true');
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&navToggle.getAttribute('aria-expanded')==='true'){setNavigation(false);navToggle.focus()}});
document.addEventListener('click',event=>{if(!sidebar.contains(event.target))setNavigation(false)});
if(window.isMockWorkspace){
 document.body.classList.add('mockspace');
 document.querySelector('.sidebottom strong').textContent='模拟空间';
 document.querySelector('.sidebottom small').textContent='独立保存模拟记录';
 document.querySelector('.crumb').firstChild.textContent='模拟工作台 ';
 const swap=document.getElementById('workspace-switch');
 const personalUrl=new URL(location.href);personalUrl.searchParams.delete('demo');personalUrl.hash='home';swap.href=personalUrl.href;
 swap.querySelector('span').textContent='返回个人空间';
 const label=document.createElement('strong');label.className='mocklabel';label.textContent='模拟数据';swap.before(label);
}
renderCategories();
window.navigateTo=view=>{
 setNavigation(false);
 if(!views.includes(view))view='home';
 if(location.hash!=='#'+view)location.hash=view;
 currentView=view;renderAll();window.scrollTo(0,0);
};
window.renderAll=()=>{
 document.querySelectorAll('[data-view]').forEach(el=>{el.classList.toggle('active',el.dataset.view===currentView);el.setAttribute('aria-current',el.dataset.view===currentView?'page':'false')});
 document.getElementById('overview').hidden=currentView!=='home';
 document.getElementById('secondary').hidden=currentView==='home';
 const selected=document.querySelector('[data-view="'+currentView+'"]');
 const title=selected?.textContent?.trim()||'健康总览';document.getElementById('crumbname').textContent=title;document.title=(window.isMockWorkspace?'PulseFit 模拟空间 · ':'PulseFit · ')+title;
 if(currentView==='home'){renderMetrics(healthDay(localKey()));renderJournal();renderBodyCard();renderPanels();renderReviewCards();arrangeHome()}
 else if(currentView==='body')renderBodyView();
 else if(currentView==='library')renderLibrary();
 else if(currentView==='review')renderReview();
 else if(currentView==='devices')renderDevices();
 else renderSecondary(currentView);
};
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i,el.closest('nav')?18:16));
document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>navigateTo(el.dataset.view));
function refreshDate(){
 document.getElementById('todaydate').textContent=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(new Date());
}
refreshDate();
let displayedDay=localKey();
function refreshOnNewDay(){
 if(displayedDay===localKey())return;
 displayedDay=localKey();refreshDate();renderAll();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshOnNewDay()});
window.addEventListener('focus',refreshOnNewDay);
function route(){const hash=location.hash.slice(1);currentView=views.includes(hash)?hash:'home';renderAll()}
window.addEventListener('hashchange',route);route();
