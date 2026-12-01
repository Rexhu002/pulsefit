const views=['home','records','plan','devices'];
let currentView='home';
function localKey(offset=0){
 const d=new Date();d.setDate(d.getDate()+offset);
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
const metrics=[
 {key:'sleep',title:'昨夜睡眠',icon:'sleep',unit:'分钟',color:'#8278aa',bg:'#f1edf7',chart:'bars'},
 {key:'steps',title:'今日步数',icon:'steps',unit:'步',color:'#59836a',bg:'#eaf2e8',chart:'line'},
 {key:'water',title:'饮水量',icon:'water',unit:'ml',color:'#6495a7',bg:'#e8f2f4',chart:'bars'},
 {key:'minutes',title:'活动时长',icon:'clock',unit:'分钟',color:'#c18451',bg:'#fbefe2',chart:'line'},
 {key:'calories',title:'活动消耗',icon:'flame',unit:'kcal',color:'#b77958',bg:'#f9eaaa',chart:'bars'},
 {key:'feeling',title:'此刻感受',icon:'smile',color:'#8c835d',bg:'#f4efde'}
];
const settingsKey='pulsefit-home-metrics-v1';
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
   const btn=document.createElement('button'),values=days.map(day=>day[metric.key]);
   btn.className='metric';btn.type='button';btn.setAttribute('aria-label','记录'+metric.title);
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
   btn.onclick=()=>openLog(metric.key);box.append(btn);
 }
 const parts=[];if(Number.isFinite(today.sleep))parts.push('昨夜睡眠 '+Math.floor(today.sleep/60)+' 小时 '+today.sleep%60+' 分');if(Number.isFinite(today.steps))parts.push('今日已走 '+today.steps.toLocaleString('zh-CN')+' 步');
 document.getElementById('herotext').textContent=parts.length?parts.join('，')+'。':'从一条睡眠、活动或感受记录开始。';
 const label={demo:'示例数据',manual:'手动记录',watch:'手表数据',mixed:'多来源记录'};
 document.getElementById('sourcestatus').textContent=label[today.source]||'今日记录';
}
window.navigateTo=view=>{
 if(!views.includes(view))view='home';
 if(location.hash!=='#'+view)location.hash=view;
 currentView=view;renderAll();window.scrollTo(0,0);
};
window.renderAll=()=>{
 document.querySelectorAll('[data-view]').forEach(el=>{el.classList.toggle('active',el.dataset.view===currentView);el.setAttribute('aria-current',el.dataset.view===currentView?'page':'false')});
 document.getElementById('overview').hidden=currentView!=='home';
 document.getElementById('secondary').hidden=currentView==='home';
 if(currentView==='home'){renderMetrics(healthDay(localKey()));renderPanels()}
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
