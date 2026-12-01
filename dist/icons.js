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
