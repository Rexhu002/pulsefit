const metricConfig=[
  ['steps','今日步数','步',10000,'#2c64e7','#ebf1ff',[10,10,18,20,15,30,22,25,39,38,47,40,56,60]],
  ['calories','活动消耗','kcal',600,'#dca51b','#fff5d8',[8,10,7,20,15,31,24,28,20,33,29,46,39,52]],
  ['minutes','运动时长','分钟',60,'#66a348','#edf6e5',[8,12,11,22,19,25,15,32,28,42,40,56]],
  ['water','饮水量','ml',2000,'#2497cb','#e8f5fc',[6,6,20,20,14,24,24,36,36,30,49,49,57]]
];
function sparkline(color,values,key){
 const pts=values.map((v,i)=>[i/(values.length-1)*92,40-v*.55]);
 const path=pts.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ');
 return '<svg class="spark" viewBox="0 0 94 45" aria-hidden="true"><defs><linearGradient id="g'+key+'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".2"/><stop offset="1" stop-color="'+color+'" stop-opacity="0"/></linearGradient></defs><path d="'+path+' L92 44 L0 44 Z" fill="url(#g'+key+')"/><path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function renderMetrics(){
 const box=document.getElementById('metrics'); box.replaceChildren();
 metricConfig.forEach(([key,label,unit,goal,color,bg,values])=>{
 const metric=Number(window.appData.metrics[key]);const pct=Math.round(metric/goal*100);
 const btn=document.createElement('button');btn.className='metric';btn.setAttribute('aria-label',label+' '+metric+unit+'，添加记录');
 btn.innerHTML='<div class="metric-top"><span class="metric-icon" style="background:'+bg+';color:'+color+'">'+icon(key,20)+'</span>'+label+'</div><div class="metric-body"><div class="metric-number">'+metric.toLocaleString('en-US')+'<small>'+unit+'</small></div>'+sparkline(color,values,key)+'</div><div class="metric-track"><b style="width:'+Math.min(pct,100)+'%;background:'+color+'"></b></div><div class="metric-foot"><span>目标 '+goal.toLocaleString('en-US')+' '+unit+'</span><strong>'+pct+'%</strong></div>';
 btn.onclick=()=>openLog(key);box.append(btn);
 });
}
let currentView='home';
window.navigateTo=view=>{
 if(!['home','plan','records'].includes(view))view='home';
 if(location.hash!=='#'+view)location.hash=view;
 currentView=view;renderAll();window.scrollTo(0,0);
};
window.renderAll=()=>{
 document.querySelectorAll('nav button').forEach(btn=>{btn.classList.toggle('active',btn.dataset.view===currentView);btn.setAttribute('aria-current',btn.dataset.view===currentView?'page':'false')});
 document.getElementById('overview').hidden=currentView!=='home';document.getElementById('secondary').hidden=currentView==='home';
 if(currentView==='home'){renderMetrics();renderPanels()}else renderSecondary(currentView)
};
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i,17));
document.querySelectorAll('nav button').forEach(el=>el.onclick=()=>navigateTo(el.dataset.view));
const now=new Date();document.getElementById('topdate').innerHTML=icon('calendar',16)+'<span>'+new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(now)+'</span>';
function route(){const hash=location.hash.slice(1);currentView=['plan','records'].includes(hash)?hash:'home';renderAll()}
window.addEventListener('hashchange',route);route();
