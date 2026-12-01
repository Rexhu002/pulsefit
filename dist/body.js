(() => {
  const signals = {
    hrv: { title: '心率变异性', abbr: 'HRV', unit: 'ms', color: '#9274ba', wash: '#f1eafa', icon: 'activity' },
    restingHeartRate: { title: '静息心率', abbr: 'RHR', unit: '次/分', color: '#d9768c', wash: '#fcebf0', icon: 'heart' }
  };
  const examples = {
    hrv: [49, 46, 52, 54, 51, 47, 48, 56, 52, 53, 48, 47, 50, 55, 49, 52, 51, 46, 48, 55, 52, 50, 46, 42, 49, 48, 54, 46, 50, 52],
    restingHeartRate: [62, 64, 61, 60, 63, 64, 62, 61, 59, 63, 61, 60, 64, 62, 61, 63, 59, 60, 64, 66, 62, 63, 61, 60, 62, 59, 63, 65, 62, 60]
  };
  const personal = { example:false, signal:'hrv', range:7, date:null, refresh:() => window.renderBodyView() };
  let exampleDialog;
  const ns = 'http://www.w3.org/2000/svg';

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(cls, label, action) {
    const n = el('button', cls, label);
    n.type = 'button';
    n.onclick = action;
    return n;
  }
  function glyph(name, size) {
    const n = el('span', 'bs-icon');
    n.innerHTML = window.icon(name, size);
    n.setAttribute('aria-hidden', 'true');
    return n;
  }
  function dateKey(d) {
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  }
  function dateOffset(key, offset) {
    const [y,m,d] = key.split('-').map(Number);
    return dateKey(new Date(y,m-1,d + offset,12));
  }
  function latestTime(row, example = false) {
    if (!row?.timestamp) return '';
    const day = row.date || dateKey(new Date(row.timestamp));
    const [, month, date] = day.split('-').map(Number);
    const label = !example && day === dateKey(new Date()) ? '今天' : month + '/' + date;
    return (example ? '示例 ' : '') + label + ' ' + clock(row);
  }
  function actualReadings() {
    return window.getLatestWatchMeasurements?.() || {};
  }
  function realRows(key) {
    const rows = window.healthCatalogLogs?.(key)?.filter(row => row.source === 'watch' && Number.isFinite(row.amount)) || [];
    const latest = actualReadings()[key];
    if (latest && Number.isFinite(latest.amount) && !rows.some(row => row.timestamp === latest.timestamp)) rows.push(latest);
    return rows;
  }
  function observations(key, example) {
    let rows;
    if (example) {
      const sampleEnd = '2025-06-30';
      rows = examples[key].map((amount,index) => {
        const date = dateOffset(sampleEnd,index - 29);
        return { amount, date, timestamp: date + 'T' + (key === 'hrv' ? '07:12' : '07:16') + ':00', deviceId: '示例手表', source: 'demo' };
      });
    } else rows = realRows(key);
    const byDay = new Map();
    for (const row of rows) {
      const t = new Date(row.timestamp);
      if (!Number.isFinite(t.getTime())) continue;
      const day = row.date || dateKey(t);
      const previous = byDay.get(day);
      // The catalog returns newest records first, including the last saved record on timestamp ties.
      if (!previous || new Date(previous.timestamp) < t) byDay.set(day, row);
    }
    return byDay;
  }
  function series(key, numDays, example = false) {
    const byDay = observations(key, example);
    const end = [...byDay.keys()].sort().pop() || dateKey(new Date());
    return Array.from({length:numDays}, (_,i) => {
      const date = dateOffset(end, i - numDays + 1);
      return { date, row: byDay.get(date) || null };
    });
  }
  function selectedDay(days, view) {
    return days.find(day => day.date === view.date && day.row) || days.at(-1);
  }
  function baseline(priorDays) {
    const prior = priorDays.map(d=>d.row.amount).sort((a,b)=>a-b);
    if (!prior.length) return null;
    const half = Math.floor(prior.length / 2);
    return prior.length % 2 ? prior[half] : (prior[half - 1] + prior[half]) / 2;
  }
  const display = n => Number.isFinite(n) ? Number(n.toFixed(2)).toLocaleString('zh-CN') : '—';
  function delta(now, base) {
    if (!Number.isFinite(now) || !Number.isFinite(base)) return '—';
    const change = now - base;
    return (change > 0 ? '+' : '') + display(change);
  }
  function setTheme(node,key) {
    node.style.setProperty('--bs-color',signals[key].color);
    node.style.setProperty('--bs-wash',signals[key].wash);
  }
  function subsetPath(coords) {
    let p='M' + coords[0].x + ' ' + coords[0].y;
    for (let i=1;i<coords.length;i++) {
      const a=coords[i-1], b=coords[i], mid=(a.x+b.x)/2;
      p+=' C'+mid+' '+a.y+' '+mid+' '+b.y+' '+b.x+' '+b.y;
    }
    return p;
  }
  function chart(days,key,full,view = personal,reference = null) {
    const cfg=signals[key], wrap=el('div',full?'bs-plot':'bs-spark');
    setTheme(wrap,key);
    const recorded=days.filter(d=>d.row).map(d=>d.row.amount);
    if (!recorded.length) {
      if (full) wrap.append(el('p','bs-empty-chart','暂无设备测量'));
      return wrap;
    }
    const low=Math.min(...recorded), high=Math.max(...recorded), pad=Math.max(1,(high-low)*.16);
    const min=Math.max(0,Math.floor(low-pad)), max=Math.ceil(high+pad);
    const svg=document.createElementNS(ns,'svg');
    const height=full?160:40, width=full?900:120;
    svg.setAttribute('viewBox','0 0 '+width+' '+height);
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    const projection=v=>height-(v-min)/(max-min)*height;
    const gid='bs-fill-'+key+(full?'-detail':'-card')+(view.example?'-sample':'');
    let paths='<defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+cfg.color+'" stop-opacity=".22"/><stop offset="1" stop-color="'+cfg.color+'" stop-opacity=".015"/></linearGradient></defs>';
    const dots=[];
    let group=[];
    function closePath() {
      if (group.length>1) {
        const line=subsetPath(group);
        paths+='<path d="'+line+' L'+group.at(-1).x+' '+height+' L'+group[0].x+' '+height+'Z" fill="url(#'+gid+')"/><path d="'+line+'" fill="none" stroke="'+cfg.color+'" stroke-width="'+(full?2.6:2)+'" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
      }
      group=[];
    }
    for(const [index,day] of days.entries()) {
      if (!day.row) { closePath();continue; }
      const point={x:index/(days.length-1)*width,y:projection(day.row.amount)};
      group.push(point);
      dots.push({day,point});
    }
    closePath();
    svg.innerHTML=paths;
    if (full) {
      const axis=el('div','bs-y-labels');
      for(let i=0;i<=3;i++) axis.append(el('span','',display(Math.round((max-(max-min)*i/3)*10)/10)));
      wrap.append(axis);
    }
    const plot=el('div','bs-draw');
    plot.append(svg);
    if (full && Number.isFinite(reference)) {
      const line=el('div','bs-baseline');
      line.setAttribute('aria-hidden','true');
      line.style.top=projection(reference)/height*100+'%';
      plot.append(line);
    }
    for(const {day,point} of dots) {
      if (!full && dots.length>1 && day!==dots.at(-1).day) continue;
      const marker=full ? button('bs-dot','',()=>{ view.date=day.date;view.refresh();(view.example ? exampleDialog : document.querySelector('.bs-page'))?.querySelector('.bs-dot[aria-pressed="true"]')?.focus(); }) : el('span','bs-mini-dot');
      marker.style.left=point.x/width*100+'%';marker.style.top=point.y/height*100+'%';
      if(full) {
        marker.setAttribute('aria-label',(view.example ? '示例 ' : '')+day.date+'，'+display(day.row.amount)+' '+cfg.unit);
        marker.setAttribute('aria-pressed', String(day===selectedDay(days,view)));
        marker.title=(view.example ? '示例 ' : '')+day.date+' · '+display(day.row.amount)+' '+cfg.unit;
      }
      plot.append(marker);
    }
    wrap.append(plot);
    if(full) {
      const ticks=el('div','bs-x-labels');
      for (const i of [0,Math.round((days.length-1)/3),Math.round((days.length-1)*2/3),days.length-1]) {
        ticks.append(el('span','',days[i].date.slice(5).replace('-','/')));
      }
      wrap.append(ticks);
    }
    return wrap;
  }
  function rowCard(key) {
    const cfg=signals[key],days=series(key,7),last=days.at(-1).row;
    const row=button('bs-row','',()=>{ personal.signal=key;personal.date=null;window.navigateTo('body'); });
    setTheme(row,key);
    const title=el('span','bs-read-title');
    title.append(glyph(cfg.icon,17),el('strong','',cfg.title),el('small','',cfg.abbr));
    const readout=el('span','bs-readout');
    readout.append(el('b','',display(last?.amount)),el('small','',cfg.unit));
    const meta=el('span','bs-time',last ? latestTime(last) + (last.mock ? ' · 模拟' : '') : '暂无测量');
    const info=el('span','bs-row-data');info.append(title,readout,meta);
    row.append(info,chart(days,key,false));
    return row;
  }
  function watchSources() {
    const latest = Object.keys(signals).map(key => series(key,1).at(-1).row).filter(Boolean);
    const mock = latest.filter(row => row.mock).length;
    if (mock && mock === latest.length) return '测量来源：模拟手表';
    if (mock) return '测量来源：含模拟手表';
    return '测量来源：' + [...new Set(latest.map(sourceLabel))].join('、');
  }
  function sourceLabel(row) {
    if (!row) return '';
    if (row.sourceId?.startsWith('Apple 健康 · ')) return 'Apple 健康';
    if (row.mock) return row.source === 'watch' ? '模拟手表' : '模拟记录';
    return {watch:'手表导入',manual:'手动记录',legacy:'历史记录',mixed:'多种来源',demo:'示例手表'}[row.source] || '来源未注明';
  }
  function clock(row) {
    if (row?.time) return row.time;
    if (!row?.timestamp) return '';
    const d=new Date(row.timestamp);
    return Number.isFinite(d.getTime()) ? String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0') : row.time || '';
  }
  function hasReadings() {
    return Object.values(actualReadings()).some(row => Number.isFinite(row?.amount));
  }
  function emptyLabel() {
    return window.getImportedSources?.().length ? '暂无心脏测量' : '未接入手表';
  }
  const devices = () => window.navigateTo('devices');
  function emptyRow() {
    const row=el('section','bs-disconnected');
    const marker=el('span','bs-watch-icon');marker.append(glyph('watch',20));
    const copy=el('div','bs-connection-copy');
    copy.append(el('h2','',emptyLabel()),el('span','','手表身体信号'));
    const actions=el('div','bs-empty-actions');
    actions.append(button('bs-example-link','示例报告',openExample),button('bs-source-link','导入健康数据',devices));
    row.append(marker,copy,actions);
    return row;
  }
  window.renderBodyCard=() => {
    const host=document.getElementById('signals');
    if(!host) return;
    if(!hasReadings()) { host.replaceChildren(emptyRow()); return; }
    const card=el('section','bs-card');
    const head=el('div','bs-head');
    head.append(el('h2','','身体信号'),button('bs-detail-link','查看趋势',()=>window.navigateTo('body')));
    const list=el('div','bs-rows');list.append(rowCard('hrv'),rowCard('restingHeartRate'));
    const footer=el('div','bs-card-foot');
    footer.append(el('span','',watchSources()),button('bs-source-link','设备与来源',devices));
    card.append(head,list,footer);
    host.replaceChildren(card);
  };

  function detailCard(key,view) {
    const cfg=signals[key],days=series(key,view.range,view.example),last=days.at(-1).row;
    const card=button('bs-detail-stat','',()=>{view.signal=key;view.date=null;view.refresh();});
    card.setAttribute('aria-pressed',String(key===view.signal));
    setTheme(card,key);
    const top=el('span','bs-stat-head');top.append(glyph(cfg.icon,20),el('strong','',cfg.title),el('small','',cfg.abbr));
    const val=el('span','bs-detail-number');val.append(el('b','',display(last?.amount)),el('small','',cfg.unit));
    const left=el('span','bs-stat-data');left.append(val,el('span','bs-time', last ? '最近测量 · ' + latestTime(last, view.example) + (last.mock ? ' · 模拟' : '') : '暂无测量'));
    const content=el('span','bs-stat-content');content.append(left,chart(days,key,false,view));
    card.append(top,content);return card;
  }
  function chartDetail(view) {
    const key=view.signal,range=view.range,cfg=signals[key],days=series(key,range,view.example);
    const selected=selectedDay(days,view);
    const prior=days.filter(day => day.row && day.date < selected.date);
    const simulated = prior.filter(day => day.row.mock).length;
    const baselineName = view.example ? '示例基线' : simulated && simulated === prior.length ? '模拟基线' : simulated ? '含模拟值的基线' : '个人基线';
    const card=el('article','bs-detail-chart bs-box');setTheme(card,key);
    const h=el('div','bs-head');h.append(el('h2','',cfg.title+'趋势'));
    const buttons=el('div','bs-mode');buttons.setAttribute('role','group');buttons.setAttribute('aria-label','身体信号趋势范围');
    for(const n of [7,30]) {
      const b=button('',n+' 天',()=>{view.range=n;view.date=null;view.refresh();});
      b.setAttribute('aria-pressed',String(range===n));buttons.append(b);
    }
    h.append(buttons);
    const sub=el('div','bs-chart-legend');
    sub.append(el('span','',(view.example?'示例时段 · ':'')+days[0].date+' 至 '+days.at(-1).date));
    const base=baseline(prior);
    if (base!==null) sub.append(el('span','bs-base-legend',baselineName+' '+display(base)+' '+cfg.unit));
    const detail=el('div','bs-selection');
    detail.append(el('span','',(view.example?'示例测量 ':'所选测量 ')+selected.date+' '+clock(selected.row)),el('b','',selected.row?display(selected.row.amount)+' '+cfg.unit:'暂无测量'),
      el('small','',selected.row ? [sourceLabel(selected.row),selected.row.deviceId].filter((v,i,arr)=>v && arr.indexOf(v)===i).join(' · ') : ''));
    card.append(h,sub,chart(days,key,true,view,base),detail);
    const rollup=el('div','bs-metrics');
    const count=days.filter(day=>day.row).length;
    for(const [label,value] of [['有记录的天数',count+' / '+range+' 天'],[baselineName,base===null?'暂无':display(base)+' '+cfg.unit],['所选值与基线差',base===null?'—':delta(selected.row?.amount,base)+' '+cfg.unit]]) {
      const item=el('div','');item.append(el('span','',label),el('strong','',value));rollup.append(item);
    }
    const note = prior.length
      ? baselineName+'取本区间内早于 '+selected.date+' 的 '+prior.length+' 个记录日，各日末次测量的中位数。'
      : '区间内所选日期之前尚无测量，暂无参考基线。';
    const heterogeneous = new Set([...prior,selected].filter(day=>day.row).map(day=>JSON.stringify([day.row.sourceId,day.row.deviceId]))).size > 1;
    card.append(rollup,el('p','bs-note',note+(heterogeneous ? ' 对照涉及不同设备或数据源。' : '')));
    return card;
  }
  function contextNotes(selected) {
    const wrap=el('div','bs-notes');
    const device=el('article','bs-box bs-note-card');
    device.append(el('h2','','测量来源'));
    if (selected.row) {
      const row=selected.row;
      device.append(el('p','',[row.deviceId,row.sourceId].filter(Boolean).join(' · ') || sourceLabel(row)),
        el('small','bs-time',[selected.date,clock(row),sourceLabel(row)].filter(Boolean).join(' · ')));
    } else device.append(el('p','','所选日期暂无测量。'));
    device.append(button('bs-text-action','查看设备与来源',devices));

    const note=el('article','bs-box bs-note-card');
    const head=el('div','bs-context-head');
    head.append(el('h2','','同日对照'),el('time','bs-time',selected.date));
    note.append(head);
    const day=window.healthDay(selected.date),logs=window.healthDayLogs(selected.date);
    const sleep=el('div','bs-context-row');
    sleep.append(el('strong','','睡眠'));
    if (Number.isFinite(day.sleep)) {
      const source=day.metricSources.sleep;
      const matching=logs.filter(log=>log.type==='sleep' && (source==='mixed' || log.source===source));
      const manual=matching.find(row=>row.source==='manual' && row.mode==='total');
      const sample=source==='manual' && manual ? manual : matching[0];
      const amount=Math.round(day.sleep), hours=Math.floor(amount/60),minutes=amount%60;
      const label=source==='mixed'?'多种来源':sourceLabel(sample);
      const suffix=source==='mixed'?'最近记录':'记录时间';
      sleep.append(el('span','bs-context-value',hours+'小时'+minutes+'分'),
        el('small','bs-context-meta',[label,clock(sample)?suffix+' '+clock(sample):''].filter(Boolean).join(' · ')));
    } else sleep.append(el('span','bs-context-missing','当日未记录'));
    const feeling=el('div','bs-context-row');
    feeling.append(el('strong','','感受'));
    if (day.feeling) {
      const sample=logs.find(row=>row.type==='feeling' && row.source===day.metricSources.feeling);
      feeling.append(el('span','bs-context-value',[day.feeling.mood,day.feeling.body].filter(Boolean).join(' · ')),
        el('small','bs-context-meta',[sourceLabel(sample),day.feeling.time || clock(sample)].filter(Boolean).join(' · ')));
    } else feeling.append(el('span','bs-context-missing','当日未记录'));
    note.append(sleep,feeling);
    if (window.showDayRecords) note.append(button('bs-text-action','查看当日记录',()=>window.showDayRecords(selected.date)));
    wrap.append(device,note);
    return wrap;
  }
  function reportPanels(view) {
    const stats=el('div','bs-stat-grid');
    stats.append(detailCard('hrv',view),detailCard('restingHeartRate',view));
    const panels=[stats,chartDetail(view)];
    if (!view.example) panels.push(contextNotes(selectedDay(series(view.signal,view.range),view)));
    return panels;
  }
  function openExample() {
    if (exampleDialog?.open) return;
    const dialog=el('dialog','bs-example-dialog');
    exampleDialog=dialog;
    const head=el('header','bs-example-head');
    const title=el('h2','','心脏与压力 · 示例报告');
    title.id='bs-example-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const close=button('bs-close-example','关闭示例',()=>dialog.close());
    head.append(title,close);
    const intro=el('p','bs-example-intro','以下为虚构手表在 2025 年 6 月的示例测量。');
    const content=el('div','bs-example-body');
    const view={ example:true, signal:'hrv', range:7, date:null, refresh:()=>content.replaceChildren(...reportPanels(view)) };
    view.refresh();
    dialog.append(head,intro,content);
    dialog.addEventListener('close',()=>{ dialog.remove();if(exampleDialog===dialog) exampleDialog=null; },{once:true});
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog) return;
      const rect=dialog.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) dialog.close();
    });
    document.body.append(dialog);
    dialog.showModal();
  }
  window.addEventListener('hashchange',()=>{ if(exampleDialog?.open) exampleDialog.close(); });
  window.renderBodyView=() => {
    const host=document.getElementById('secondary');if(!host) return;
    const page=el('section','bs-page');
    const header=el('header','bs-page-header');
    const title=el('div','');title.append(el('h1','','心脏与压力'),el('p','','结合手表测量与身心感受，回顾你的日常变化。'));
    header.append(title);
    page.append(header);
    if (!hasReadings()) {
      const empty=el('article','bs-view-empty bs-box');
      const marker=el('span','bs-watch-icon');marker.append(glyph('watch',26));
      const copy=el('div','');
      copy.append(el('h2','',emptyLabel()),el('p','','导入手表测量后，可在这里查看静息心率、HRV 趋势与个人基线。'));
      const actions=el('div','bs-empty-actions');
      actions.append(button('bs-primary-action','导入健康数据',devices),button('bs-example-link','查看示例报告',openExample));
      empty.append(marker,copy,actions);
      page.append(empty);
    } else {
      header.append(button('bs-example-link','查看示例报告',openExample));
      const source=el('div','bs-view-source');
      source.append(glyph('watch',16),el('span','',watchSources()));
      page.append(source,...reportPanels(personal));
    }
    host.replaceChildren(page);
  };
})();
