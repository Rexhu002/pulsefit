const iconPaths={
layout:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 4h3m3 0h3"/>',
history:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
steps:'<ellipse cx="8" cy="9" rx="3" ry="5" transform="rotate(-15 8 9)"/><path d="M7 16c1-1 3-1 4-1s1 4-1 4-3-2-3-3Z"/><ellipse cx="17" cy="13" rx="3" ry="5" transform="rotate(12 17 13)"/><path d="M14 20l4 1c-1 3-4 2-4-1Z"/>',
flame:'<path d="M13 2c1 6-5 7-2 11 2-1 3-3 3-5 4 3 6 6 5 10-2 6-14 5-15-2-1-4 2-6 4-9 0 3 1 4 2 4-1-4 3-5 3-9Z"/>',
clock:'<circle cx="12" cy="13" r="8.4"/><path d="M12 9v5l3 1m-6-13h6m-3 0v2m7 2 1.5-1.5"/>',
water:'<path d="M12 2c-1.7 4.6-7.5 8.6-7.5 13a7.5 7.5 0 0 0 15 0c0-4.4-5.8-8.4-7.5-13Z"/><path d="M8 15a4 4 0 0 0 3 4"/>',
run:'<circle cx="15" cy="4" r="2"/><path d="m5 11 4-4 5 1 3 5h4m-8-4-3 6 4 2-1 5M10 15l-3 4H3"/>',
dumbbell:'<g transform="rotate(-42 12 12)"><path d="M3 11v2m3-7v12m3-10v8m0-4h6m0-4v8m3-10v12m3-7v2"/></g>',
stretch:'<circle cx="13" cy="5" r="2"/><path d="m5 8 5 3 5-1 5-5m-8 6-2 5-6 2m6-2 6 3h5"/>',
chevron:'<path d="m9 6 6 6-6 6"/>',check:'<path d="m4 12 5 5L20 6"/>',x:'<path d="m5 5 14 14M19 5 5 19"/>',chart:'<path d="M4 4v16h17M7 15l4-6 4 3 5-7"/>',column:'<path d="M5 20v-8m7 8V4m7 16V9"/>',list:'<path d="M7 6h13M7 12h13M7 18h13M3 6h.1M3 12h.1M3 18h.1"/>'
};
Object.assign(iconPaths,{calories:iconPaths.flame,minutes:iconPaths.clock,drop:iconPaths.water,droplet:iconPaths.water,footprints:iconPaths.steps,timer:iconPaths.clock,close:iconPaths.x,activity:iconPaths.chart});
window.icon=(name,size=20)=>'<svg aria-hidden="true" width="'+Number(size)+'" height="'+Number(size)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(iconPaths[name]||iconPaths.chart)+'</svg>';
Object.assign(iconPaths,{
 leaf:'<path d="M19 4C10 3 4 7 5 14c.4 3 3 5 6 5 6 0 9-6 8-15ZM4 21l11-12"/>',
 book:'<path d="M5 4h13a1 1 0 0 1 1 1v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 1-2Zm0 13h14M8 8h7m-7 4h5"/>',
 watch:'<rect x="5" y="6" width="14" height="12" rx="4"/><path d="m8 6 1-4h6l1 4m-8 12 1 4h6l1-4m-4-9v3l2 1"/>',
 user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
 lock:'<rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2"/>',
 sleep:'<path d="M20 15a8.5 8.5 0 0 1-11-11A9 9 0 1 0 20 15Z"/><path d="M17 3v4m-2-2h4"/>',
 heart:'<path d="M20 5c-2-2-6-2-8 1-2-3-6-3-8-1-4 4 0 9 8 15 8-6 12-11 8-15Z"/>',
 smile:'<circle cx="12" cy="12" r="9"/><path d="M8 10h.1m8 0h.1m-7.5 4q3.5 4 7 0"/>'
});
Object.assign(iconPaths,{feeling:iconPaths.smile,moon:iconPaths.sleep,trend:iconPaths.chart});

iconPaths.tune='<path d="M3 7h6m5 0h7M3 17h10m5 0h3"/><circle cx="11" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>';
Object.assign(iconPaths,{
pulse:'<path d="M2 13h5l3-8 4 15 3-8h5"/>',
library:'<rect x="3" y="4" width="4" height="16" rx="1"/><path d="M10 4v16m3-15 4-1 4 15-4 1z"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
weight:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 8q5-5 10 0l-3 4h-4zm5 2 2-3"/>',
caffeine:'<path d="M3 8h13v6a6.5 6.5 0 0 1-13 0zm13 1h2a3 3 0 0 1 0 6h-2M3 22h15m-9-20v3m4-3v3"/>',
distance:'<path d="M3 18c3-7 7 4 11-6m4-10a4 4 0 0 0-4 4c0 3 4 6 4 6s4-3 4-6a4 4 0 0 0-4-4Z"/><circle cx="4" cy="19" r="2"/>'});

iconPaths.breath='<path d="M3 8h10a3 3 0 1 0-3-3M2 12h16a3 3 0 1 0-2-5M5 16h8a3 3 0 1 1-3 3"/>';
