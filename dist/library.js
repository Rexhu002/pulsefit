(() => {
  const categories = {
    '心脏': ['#c6486a','#fbeaf0'], '睡眠': ['#7960ba','#f0ebfa'],
    '活动': ['#c06d35','#fbefe4'], '营养': ['#418b77','#e7f3ed'],
    '身体测量': ['#4387b0','#e7f3fa'], '心理健康': ['#548897','#e6f2f3']
  };
  const catalog = [
    ['restingHeartRate','静息心率','心脏','次/分','heart','rhr heart rate'],
    ['hrv','心率变异性','心脏','ms','activity','HRV 心率变异度'],
    ['sleep','睡眠时长','睡眠','分钟','moon','sleep'],
    ['steps','步数','活动','步','steps','steps 步行'],
    ['minutes','运动时长','活动','分钟','clock','训练 活动时长'],
    ['calories','活动消耗','活动','千卡','flame','卡路里 能量 kcal'],
    ['distance','步行距离','活动','公里','run','里程 distance km'],
    ['water','饮水量','营养','毫升','water','water 水分'],
    ['caffeine','咖啡因摄入','营养','mg','coffee','coffee 咖啡'],
    ['weight','体重','身体测量','kg','weight','weight 体重 公斤'],
    ['feeling','身心感受','心理健康','','smile','情绪 心情 心境'],
    ['mindful','正念时长','心理健康','分钟','leaf','冥想 正念']
  ].map(([type,title,category,unit,icon,terms]) => ({type,title,category,unit,icon,terms}));
  const sourceName = {manual:'手动记录',watch:'设备导入',legacy:'历史记录',mixed:'多种来源'};
  function personalLogs(type) {
    return window.healthCatalogLogs(type).filter(log => Object.hasOwn(sourceName,log.source));
  }
  const observation = new Set(['restingHeartRate','hrv','weight']);
  const watchOnly = new Set(['restingHeartRate','hrv']);
  const localIcon = {
    search:'<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
    coffee:'<path d="M4 9h12v5a6 6 0 0 1-12 0V9Zm12 0h2a3 3 0 0 1 0 6h-2M3 21h17M7 3v3m4-3v3"/>',
    weight:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M6 9q6-6 12 0l-3 3H9Zm6 1 2-3"/>'
  };
  let category='全部', query='', activeDialog;
  function el(tag,cls,text) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function glyph(name,size=20) {
    if(!localIcon[name])return window.icon(name,size);
    return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+localIcon[name]+'</svg>';
  }
  function badge(item) {
    const node=el('span','library-glyph');
    node.style.color=categories[item.category][0];
    node.style.backgroundColor=categories[item.category][1];
    node.innerHTML=glyph(item.icon); return node;
  }
  function dayKey(offset) {
    const date=new Date(); date.setDate(date.getDate()+offset);
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  }
  function shortDate(key) {
    if(!key)return '';
    const date=new Date(key+'T12:00:00');
    return date.toLocaleDateString('zh-CN',{year:date.getFullYear()===new Date().getFullYear()?undefined:'numeric',month:'short',day:'numeric'});
  }
  function valueText(item,value) {
    if(value==null)return '尚无记录';
    if(item.type==='feeling')return [value.mood,value.body].filter(Boolean).join(' · ');
    if(item.type==='sleep')return Math.floor(value/60)+' 小时 '+value%60+' 分钟';
    return Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2})+' '+item.unit;
  }
  function latestOf(item,logs) {
    if(!logs.length)return null;
    const date=logs[0].date;
    const day=window.healthDay(date);
    const source=day.metricSources[item.type];
    return Object.hasOwn(sourceName,source) ? {date,value:day[item.type],source} : null;
  }
  function latestText(item,latest) {
    return latest ? shortDate(latest.date)+' · '+(sourceName[latest.source]||'健康记录') : watchOnly.has(item.type)?'等待设备数据':'可手动添加';
  }
  function historyDays(item,range) {
    return Array.from({length:range},(_,i)=>{
      const date=dayKey(i-range+1),day=window.healthDay(date);
      const source=day.metricSources[item.type];
      return {date,value:Object.hasOwn(sourceName,source)?day[item.type]:null,source};
    });
  }
  function bars(item,days,mini) {
    const box=el('div',mini?'library-mini':'library-chart');
    if(mini)box.setAttribute('aria-hidden','true');
    const valid=days.filter(d=>Number.isFinite(d.value));
    if(!valid.length)return box;
    const max=Math.max(1,...valid.map(d=>d.value));
    box.style.color=categories[item.category][0];
    for(const day of days){
      const col=el('span','library-column');
      if(Number.isFinite(day.value)){
        const b=el('i','library-bar'); b.style.height=Math.max(3,Math.round(day.value/max*100))+'%';
        const detail=shortDate(day.date)+' · '+valueText(item,day.value)+' · '+(sourceName[day.source]||'健康记录');
        col.title=detail;
        if(!mini){col.setAttribute('role','img');col.setAttribute('aria-label',detail);}
        col.append(b);
      }
      box.append(col);
    }
    return box;
  }

  function metricRow(item) {
    const logs=personalLogs(item.type);
    const latest=latestOf(item,logs);
    const row=el('button','library-row');row.type='button';row.dataset.libraryType=item.type;
    const text=el('span','library-row-copy');
    text.append(el('strong','',item.title),el('small','',latestText(item,latest)));
    const status=el('span','library-row-value'+(latest?'':' library-muted'),valueText(item,latest?.value));
    const arrow=el('span','library-chevron');arrow.innerHTML=glyph('chevron',15);
    row.append(badge(item),text);
    if(latest&&item.type!=='feeling')row.append(bars(item,historyDays(item,7),true));
    row.append(status,arrow);
    row.onclick=()=>window.showMetricDetail(item.type);
    return row;
  }
  function drawResults(host) {
    const term=query.trim().toLocaleLowerCase();
    const shown=catalog.filter(item=>(category==='全部'||item.category===category)&&
      [item.title,item.category,item.type,item.unit,item.terms].join(' ').toLocaleLowerCase().includes(term));
    host.replaceChildren();
    if(!shown.length){host.append(el('p','library-empty','没有找到匹配的指标，请更换关键词或类别。'));return;}
    for(const group of Object.keys(categories)){
      const members=shown.filter(item=>item.category===group);if(!members.length)continue;
      const card=el('section','library-group');
      card.append(el('h2','',group));
      for(const item of members)card.append(metricRow(item));
      host.append(card);
    }
  }

  window.openHealthCategory=label=>{
    category=Object.hasOwn(categories,label) ? label : '全部';
    query='';
    window.navigateTo('library');
  };

  window.renderLibrary=()=>{
    const host=document.getElementById('secondary');
    const page=el('section','library-page');
    const head=el('header','library-head');head.append(el('h1','','健康资料库'));
    const search=el('label','library-search');const symbol=el('span');symbol.innerHTML=glyph('search',19);
    const input=el('input');input.type='search';input.placeholder='搜索指标或类别';input.setAttribute('aria-label','搜索健康指标或类别');input.value=query;
    search.append(symbol,input);head.append(search);
    const chips=el('div','library-chips');chips.setAttribute('role','group');chips.setAttribute('aria-label','健康类别');
    const results=el('div','library-results');
    for(const label of ['全部',...Object.keys(categories)]){
      const btn=el('button','library-chip',label);btn.type='button';btn.setAttribute('aria-pressed',String(category===label));
      btn.onclick=()=>{category=label;for(const b of chips.children)b.setAttribute('aria-pressed',String(b===btn));drawResults(results)};
      chips.append(btn);
    }
    input.oninput=()=>{query=input.value;drawResults(results)};
    page.append(head,chips,results);host.replaceChildren(page);drawResults(results);
  };

  window.showMetricDetail=type=>{
    const item=catalog.find(m=>m.type===type);if(!item)return;
    if(activeDialog)activeDialog.close();
    const dialog=el('dialog','library-detail');activeDialog=dialog;
    const logs=personalLogs(type),latest=latestOf(item,logs);
    dialog.setAttribute('aria-labelledby','library-detail-title');
    const head=el('header','library-detail-head');const title=el('h2','',item.title);title.id='library-detail-title';
    const close=el('button','library-close');close.type='button';close.setAttribute('aria-label','关闭指标详情');close.innerHTML=glyph('x',18);close.onclick=()=>dialog.close();
    head.append(badge(item),title,close);
    const summary=el('div','library-summary');
    summary.append(el('span','library-subtitle',observation.has(type)||type==='feeling'?'最近记录':'最近日期汇总'),el('strong','',valueText(item,latest?.value)),el('small','',latestText(item,latest)));
    const tools=el('div','library-detail-tools');
    const sub=el('h3','',type==='feeling'?'感受记录':'每日趋势');
    const ranges=el('div','library-ranges');ranges.setAttribute('role','group');ranges.setAttribute('aria-label','查看时间范围');
    const area=el('div','library-detail-content');
    function showRange(range) {
      for(const btn of ranges.children)btn.setAttribute('aria-pressed',String(Number(btn.dataset.range)===range));
      const days=historyDays(item,range),within=logs.filter(log=>log.date>=days[0].date&&log.date<=days.at(-1).date);
      area.replaceChildren();
      if(type!=='feeling'&&within.length){
        area.append(bars(item,days,false));
        const axis=el('div','library-dates');axis.append(el('span','',shortDate(days[0].date)),el('span','',shortDate(days.at(-1).date)));area.append(axis);
      }
      if(!within.length){area.append(el('p','library-empty','近 '+range+' 天暂无'+item.title+'记录。'));return;}
      if(type!=='feeling')area.append(el('h3','library-history-heading','记录明细'));
      const list=el('div','library-history');
      for(const log of within){
        const row=el('button','library-log');row.type='button';
        const stamp=el('span','library-log-copy');stamp.append(el('strong','',shortDate(log.date)+' '+log.time),el('small','',[sourceName[log.source]||'健康记录',log.deviceId,log.note].filter(Boolean).join(' · ')));
        row.append(stamp,el('b','',log.value));
        row.onclick=()=>{dialog.close();window.editHealthLog(log.date,log.id)};
        list.append(row);
      }
      area.append(list);
    }
    for(const range of [7,30]){
      const btn=el('button','',range+' 天');btn.type='button';btn.dataset.range=range;btn.onclick=()=>showRange(range);ranges.append(btn);
    }
    tools.append(sub,ranges);
    const footer=el('div','library-detail-footer');
    const action=el('button','library-action',watchOnly.has(type)?'查看设备与来源':'添加记录');action.type='button';
    action.onclick=()=>{dialog.close();if(watchOnly.has(type))window.navigateTo('devices');else window.openLog(type)};
    footer.append(action);
    dialog.append(head,summary,tools,area,footer);
    showRange(7);
    dialog.addEventListener('close',()=>{dialog.remove();if(activeDialog===dialog)activeDialog=null},{once:true});
    dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close()});
    document.body.append(dialog);dialog.showModal();
  };
})();
