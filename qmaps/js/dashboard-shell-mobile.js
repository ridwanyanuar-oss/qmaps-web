// QMAPS MOBILE SHELL - Win10 Start Menu + Google-Style Weather/AQI Bar + Full 360 Panorama + Blue Glass PTR
(function () {
  window.__QMAPS_MOBILE_SHELL_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const API_INPUT = `${API_BASE}/api/mobile/input`, API_STOCK = `${API_BASE}/api/dep_stock_status`, API_PROD = `${API_BASE}/api/product_detail`;
  const K_USER = 'qmaps_logged_user', K_TOK = 'qmaps_session_token', K_DRAFTS = 'qm_mob_drafts', K_STOCK = 'qm_mob_stock_cache', K_LAY = 'qm_mob_desk_layout_v3';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const p2 = n => String(n).padStart(2, '0');
  const todayWita = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  const nowWita = () => new Date(Date.now() + 8 * 36e5).toISOString().replace('T', ' ').slice(0, 19);
  const fmtB = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';
  const authH = () => ({ 'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem(K_TOK) || 'QMAPS_SYNC_2027'}` });
  const rawFetch = window.fetch.bind(window);

  const EXT_APPS = {
    whatsapp:  { name:'WhatsApp',  pkg:'com.whatsapp',                 scheme:'whatsapp://send', web:'https://web.whatsapp.com' },
    darwinbox: { name:'Darwinbox', pkg:'com.darwinbox.darwinbox',      scheme:'darwinbox://',    web:'https://ktng.darwinbox.com' },
    gmail:     { name:'Gmail',     pkg:'com.google.android.gm',        scheme:'googlegmail://',  web:'https://mail.google.com' },
    outlook:   { name:'Outlook',   pkg:'com.microsoft.office.outlook', scheme:'ms-outlook://',   web:'https://outlook.office.com/mail/' }
  };

  const APPS = [
    { id:'home',      name:'Performance',    short:'Perf',      bg:'linear-gradient(135deg,#0ea5e9,#6366f1)', d:'M4 19h16M7 16V9m5 7V5m5 11v-4' },
    { id:'callsheet', name:'Callsheet',      short:'Callsheet', bg:'linear-gradient(135deg,#6366f1,#a855f7)', d:'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2' },
    { id:'maps',      name:'Live Maps',      short:'Maps',      bg:'linear-gradient(135deg,#06b6d4,#3b82f6)', d:'M12 21s-6-5.3-6-10a6 6 0 1112 0c0 4.7-6 10-6 10z M12 11a2 2 0 100-4 2 2 0 000 4z' },
    { id:'kpp',       name:'KPP Audit',      short:'KPP',       bg:'linear-gradient(135deg,#10b981,#06b6d4)', d:'M9 11l3 3L22 4 M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11' },
    { id:'program',   name:'Program & Stok', short:'Program',   bg:'linear-gradient(135deg,#3b82f6,#8b5cf6)', d:'M3 7l9-4 9 4-9 4-9-4z M3 12l9 4 9-4 M3 17l9 4 9-4' },
    { id:'files',     name:'Folder HP',      short:'Folder',    bg:'linear-gradient(135deg,#f59e0b,#eab308)', d:'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z' },
    { id:'darwinbox', name:'Darwinbox',      short:'Darwinbox', bg:'linear-gradient(135deg,#0ea5e9,#1d4ed8)', d:'M15 4v16M15 11a4 4 0 100 8M5 6a2 2 0 012-2h10a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V6z' },
    { id:'whatsapp',  name:'WhatsApp',       short:'WhatsApp',  bg:'linear-gradient(135deg,#22c55e,#16a34a)', d:'M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z' },
    { id:'gmail',     name:'Gmail',          short:'Gmail',     bg:'linear-gradient(135deg,#ef4444,#f59e0b)', d:'M4 6h16v12H4z M4 6l8 7 8-7' },
    { id:'outlook',   name:'Outlook',        short:'Outlook',   bg:'linear-gradient(135deg,#0284c7,#2563eb)', d:'M3 8l9 5 9-5M4 6h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1z' },
    { id:'user',      name:'User Info',      short:'User',      bg:'linear-gradient(135deg,#ec4899,#8b5cf6)', d:'M12 12a4 4 0 100-8 4 4 0 000 8z M4 20a8 8 0 0116 0' }
  ];

  const DEF_CELL = {
    user:[0,0], program:[1,0], outlook:[2,0], callsheet:[3,0], darwinbox:[4,0],
    maps:[0,1], gmail:[4,1], kpp:[0,2], whatsapp:[4,2], home:[0,3], files:[4,3]
  };
  const COLS = 5, PAD_X = 8, PAD_Y = 12, ROW_H = 74, W_COLS = 3, W_ROWS = 2, DEF_W = [1, 1];
  const loadLayout = () => {
    try {
      const v = JSON.parse(localStorage.getItem(K_LAY) || '{}');
      return { hidden: Array.isArray(v.hidden) ? v.hidden : [], cell: v.cell && typeof v.cell === 'object' ? v.cell : {}, weather: Array.isArray(v.weather) ? v.weather : DEF_W };
    } catch { return { hidden:[], cell:{}, weather:DEF_W }; }
  };
  const saveLayout = () => { try { localStorage.setItem(K_LAY, JSON.stringify(deskLayout)); } catch {} };
  let deskLayout = loadLayout();
  let isMounted = false, curUser = null, photoCall = '', photoKpp = '', stockCache = [], pickedFiles = [], mapTimer = null, clkTimer = null, earthTimer = null, wxTimer = null, spdTimer = null;
  let activeTasks = 0, fetchHooked = false, startOpen = false, notifOpen = false, netOpen = false, calOpen = false, winMax = false, curExtKey = '', activeWinId = '';
  let lastLog = 'Siap • Menunggu aktivitas', lastEarthKey = '', lastWxKey = '', liveSpeed = '', tempUnit = 'C', lastTempC = null;
  const notifs = [
    { t:'Tahan lama ikon/cuaca untuk pindah posisi.', time:'Tips' },
    { t:'Tahan lama / cubit latar untuk panorama 360°.', time:'Tips' }
  ];

  const logMsg = (m) => {
    lastLog = String(m || '');
    const t = new Date().toTimeString().slice(0, 5);
    notifs.unshift({ t: lastLog, time: t });
    if (notifs.length > 8) notifs.pop();
    if ($('msNetMsg')) $('msNetMsg').textContent = lastLog;
    if ($('msBellDot')) $('msBellDot').style.display = 'block';
    renderNotifs();
  };

  const CSS = `
  @keyframes msSpin{to{transform:rotate(360deg)}}
  @keyframes msPulse{0%{transform:scale(1);opacity:.9}100%{transform:scale(2.8);opacity:0}}
  @keyframes msTwinkle{0%,100%{opacity:.42}50%{opacity:.95}}
  .ms-spin{animation:msSpin .75s linear infinite}
  #mobShell{position:fixed;inset:0;display:flex;flex-direction:column;background:radial-gradient(ellipse at 55% 40%,#071428 0%,#030712 65%,#010206 100%);color:#eef2ff;font-family:'Courier New',Courier,monospace;z-index:50;overflow:hidden}
  #mobShell *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .w12-bg{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden}
  .w12-scene{position:absolute;inset:0;transform-origin:50% 50%;transition:transform .55s cubic-bezier(.2,.8,.2,1);will-change:transform}
  .w12-scene.panning{transition:none!important}
  /* FULL 360 SEAMLESS STARFIELD */
  .w12-stars{position:absolute;inset:-140%;background-size:240px 240px;background-repeat:repeat;animation:msTwinkle 6s ease-in-out infinite;background-image:
    radial-gradient(1.2px 1.2px at 20px 30px,#fff,transparent),radial-gradient(1px 1px at 90px 70px,#bae6fd,transparent),
    radial-gradient(1.5px 1.5px at 160px 40px,#fff,transparent),radial-gradient(1px 1px at 210px 120px,#e0f2fe,transparent),
    radial-gradient(1.3px 1.3px at 50px 150px,#fff,transparent),radial-gradient(1px 1px at 130px 190px,#bae6fd,transparent),
    radial-gradient(1.4px 1.4px at 190px 210px,#fff,transparent),radial-gradient(1px 1px at 70px 220px,#e0f2fe,transparent)}
  .w12-sun{position:absolute;width:14px;height:14px;border-radius:50%;margin:-7px 0 0 -7px;background:radial-gradient(circle,#fff 0%,#fef9c3 48%,#fde047 100%);box-shadow:0 0 8px 2px rgba(255,255,255,.92),0 0 22px 6px rgba(253,224,71,.55),0 0 48px 14px rgba(245,158,11,.22);display:none}
  .w12-sun::after{content:"";position:absolute;left:50%;top:50%;width:52px;height:1.5px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,rgba(255,251,235,.55),transparent)}
  .w12-moon{position:absolute;width:16px;height:16px;border-radius:50%;margin:-8px 0 0 -8px;background:radial-gradient(circle at 32% 32%,#fff 0%,#e2e8f0 58%,#64748b 100%);box-shadow:0 0 10px 2px rgba(226,232,240,.5),0 0 24px rgba(148,163,184,.25);display:none}
  .w12-glow{position:absolute;inset:-60%;background:radial-gradient(circle at 50% 68%,rgba(56,189,248,.16),transparent 42%)}
  .w12-earth{position:absolute;left:50%;bottom:-30%;transform:translateX(-50%);width:128vw;max-width:490px;aspect-ratio:1/1;border-radius:50%;overflow:hidden;border:1.5px solid rgba(186,230,253,.62);box-shadow:0 0 26px rgba(56,189,248,.68),0 0 70px rgba(37,99,235,.48),inset 14px 20px 44px rgba(186,230,253,.32),inset -28px -32px 68px rgba(2,6,23,.92);background:#041022}
  .w12-earth-grid{position:absolute;display:grid;grid-template-columns:repeat(3,256px);grid-template-rows:repeat(3,256px);width:768px;height:768px;will-change:transform}
  .w12-earth-grid img{width:256px;height:256px;display:block;filter:brightness(.78) contrast(1.22) saturate(1.16) hue-rotate(-6deg)}
  .w12-earth-shade{position:absolute;inset:0;background:radial-gradient(circle at 50% 30%,rgba(186,230,253,.18) 0%,rgba(29,78,216,.2) 34%,rgba(2,8,23,.72) 72%,rgba(1,4,12,.95) 100%);pointer-events:none}
  .w12-earth-rim{position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 18px 34px -8px rgba(125,211,252,.65),inset -10px 6px 24px rgba(56,189,248,.22);pointer-events:none}
  .w12-earth-pin{position:absolute;left:50%;top:32%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:#fbbf24;border:1.5px solid #fff;box-shadow:0 0 10px #fbbf24,0 0 20px rgba(251,191,36,.85);pointer-events:none}
  .w12-earth-pin::after{content:"";position:absolute;inset:-3px;border-radius:50%;border:1.5px solid #fbbf24;animation:msPulse 1.8s ease-out infinite}
  .w12-logo{position:absolute;left:50%;top:48%;width:82%;max-width:320px;height:auto;transform:translate(-50%,-50%);object-fit:contain;opacity:.94;filter:drop-shadow(0 0 26px rgba(56,189,248,.52));pointer-events:none;user-select:none}
  .w12-desk{position:relative;z-index:2;flex:1;overflow:hidden;touch-action:none}
  .w12-icons{position:absolute;inset:0;z-index:2}
  /* BLUE GLASS PULL-TO-REFRESH SPINNER */
  .w12-ptr{position:fixed;left:50%;top:-62px;transform:translateX(-50%);width:42px;height:42px;border-radius:50%;background:rgba(14,165,233,.24);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1.5px solid rgba(186,230,253,.65);box-shadow:0 8px 24px rgba(2,132,199,.45),inset 0 1px 0 rgba(255,255,255,.5);display:flex;align-items:center;justify-content:center;z-index:130;pointer-events:none;transition:top .2s ease}
  .w12-ptr.on{top:16px}
  .w12-ptr i{width:22px;height:22px;border-radius:50%;border:2.5px solid rgba(186,230,253,.3);border-top-color:#e0f2fe;border-right-color:#38bdf8;display:block;animation:msSpin .7s linear infinite}
  /* GOOGLE-STYLE WEATHER + AQI INDEX BAR */
  .w12-wx{position:absolute;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:4px 2px;background:transparent;border:none;color:#f8fafc;cursor:pointer;touch-action:none;user-select:none;text-align:center;text-shadow:0 2px 10px rgba(0,0,0,.9);transition:left .18s ease,top .18s ease,transform .15s;font-family:system-ui,-apple-system,sans-serif}
  .w12-wx.dragging{z-index:120!important;transition:none!important;transform:scale(1.06);filter:drop-shadow(0 0 12px rgba(56,189,248,.65))}
  .w12-wx-row{display:flex;align-items:center;justify-content:center;gap:6px;width:100%}
  .w12-wx-ico{font-size:28px;line-height:1}
  .w12-wx-temp{font-size:28px;font-weight:400;line-height:1;color:#fff}
  .w12-wx-unit{font-size:8px;color:#cbd5e1;display:flex;gap:2px;align-self:flex-start;margin-top:3px;cursor:pointer}
  .w12-wx-unit b{color:#fff}
  .w12-wx-meta{font-size:7px;line-height:1.25;color:#bae6fd;text-align:left;white-space:nowrap}
  .w12-wx-loc{font-size:7.6px;font-weight:700;color:#e0f2fe;max-width:100%;line-height:1.15;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .w12-wx-desc{font-size:8px;color:#7dd3fc;font-weight:700}
  .w12-aqi-wrap{width:92%;margin-top:2px}
  .w12-aqi-bar{position:relative;height:5px;border-radius:99px;background:linear-gradient(90deg,#22c55e 0%,#eab308 32%,#f97316 58%,#ef4444 80%,#a855f7 100%);box-shadow:0 0 6px rgba(0,0,0,.45)}
  .w12-aqi-dot{position:absolute;top:50%;left:15%;width:9px;height:9px;border-radius:50%;background:#fff;border:1.5px solid #0f172a;transform:translate(-50%,-50%);box-shadow:0 0 6px #fff;transition:left .4s}
  .w12-aqi-lbl{font-size:7.2px;font-weight:700;color:#86efac;margin-top:2px}
  .w12-wx-sub{font-size:7.2px;color:#cbd5e1;font-variant-numeric:tabular-nums}
  /* DESKTOP ICONS */
  .w12-ico{position:relative;background:transparent;border:1px solid transparent;border-radius:8px;padding:4px 1px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;color:#f1f5f9;font-family:inherit;transition:left .18s ease,top .18s ease,background .15s,transform .12s;user-select:none;-webkit-user-select:none;width:64px}
  .w12-desk .w12-ico{position:absolute;touch-action:none}
  .w12-ico.dragging{z-index:120!important;transition:none!important;transform:scale(1.12);opacity:.92;background:rgba(56,189,248,.22);border-color:rgba(125,211,252,.6);box-shadow:0 12px 28px rgba(0,0,0,.55)}
  .w12-ico:active,.w12-ico:hover{background:rgba(56,189,248,.18);border-color:rgba(125,211,252,.38)}
  .w12-ico-b{width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 14px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.35);pointer-events:none}
  .w12-ico-b svg{width:18px;height:18px;stroke:#fff;fill:none;stroke-width:2}
  .w12-ico span.lbl{font-size:7.8px;font-weight:700;text-align:center;text-shadow:0 1px 4px rgba(0,0,0,.95);line-height:1.1;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  .w12-pin-add{position:absolute;top:-2px;right:4px;width:16px;height:16px;border-radius:50%;border:1px solid #bae6fd;background:#0284c7;color:#fff;font-size:10px;font-weight:900;line-height:14px;text-align:center;cursor:pointer;z-index:4}
  .w12-drop-hint{position:fixed;left:50%;bottom:calc(62px + env(safe-area-inset-bottom));transform:translateX(-50%);padding:5px 12px;border-radius:99px;background:rgba(2,132,199,.92);border:1px solid #bae6fd;color:#fff;font-size:9.5px;font-weight:700;z-index:115;pointer-events:none;display:none;white-space:nowrap}
  .w12-drop-hint.on{display:block}
  /* APP WINDOW */
  .w12-win{position:fixed;left:8px;right:8px;top:max(10px,env(safe-area-inset-top));bottom:60px;max-width:560px;margin:0 auto;display:flex;flex-direction:column;border-radius:12px;background:rgba(9,13,28,.88);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);border:1px solid rgba(186,230,253,.28);box-shadow:0 20px 50px rgba(0,0,0,.72);z-index:60;overflow:hidden}
  .w12-win.closed{display:none!important}
  .w12-win.max{left:0;right:0;top:0;bottom:52px;border-radius:0;border-left:none;border-right:none;max-width:none}
  .w12-tbar{display:flex;align-items:center;justify-content:space-between;height:36px;padding:0 6px 0 10px;background:rgba(255,255,255,.06);border-bottom:1px solid rgba(255,255,255,.12);flex-shrink:0}
  .w12-title{display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:700;color:#fff;min-width:0}
  .w12-tico{width:18px;height:18px;border-radius:5px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
  .w12-tico svg{width:11px;height:11px;stroke:#fff;fill:none;stroke-width:2.3}
  .w12-cbtn{width:28px;height:24px;border:none;border-radius:5px;background:transparent;color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit}
  .w12-cbtn:hover{background:rgba(255,255,255,.14)}.w12-cbtn.x:hover{background:#e11d48;color:#fff}
  .w12-body{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column}
  .w12-body.is-frame{padding:0;overflow:hidden}
  .ms-iframe-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 10px;background:rgba(15,23,48,.92);border-bottom:1px solid rgba(147,197,253,.2);font-size:9px;color:#cbd5e1;flex-shrink:0}
  .ms-iframe-bar button{padding:4px 8px;border-radius:6px;border:1px solid rgba(147,197,253,.35);background:rgba(56,189,248,.18);color:#e0f2fe;font-size:9px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap}
  #msExtFrame{flex:1;width:100%;height:100%;border:0;background:#fff}
  .ms-donut-row{display:flex;align-items:center;gap:12px;margin-bottom:10px}
  .ms-leg{flex:1;display:flex;flex-direction:column;gap:7px;font-size:9.5px;color:#cbd5e1}
  .ms-leg-i{display:flex;justify-content:space-between}.ms-leg-i b{color:#fff}
  .ms-sw{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:6px}
  .ms-rings{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:10px 0;text-align:center}
  .ms-ring small{display:block;font-size:8px;color:#93c5fd;margin-top:2px}
  .ms-bars{margin-top:10px;display:flex;flex-direction:column;gap:7px}
  .ms-bar-row{font-size:9px}.ms-bar-row .ms-row{margin-bottom:2px;color:#cbd5e1}
  .ms-bar-trk{height:6px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}
  .ms-bar-fill{height:100%;border-radius:99px}
  .ms-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .ms-app-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:10px}
  .ms-lbl{display:block;font-size:9.5px;font-weight:700;color:#93c5fd;margin:7px 0 3px}
  .ms-in{width:100%;padding:8px 10px;border:1px solid rgba(147,197,253,.28);border-radius:7px;font-size:12px;background:rgba(2,6,23,.68);color:#fff;font-family:inherit;outline:none}
  .ms-in:focus{border-color:#38bdf8}
  .ms-btn{width:100%;padding:9px;border:none;border-radius:7px;font-size:11px;font-weight:700;cursor:pointer;margin-top:9px;font-family:inherit}
  .ms-pri{background:linear-gradient(135deg,#0284c7,#4f46e5);color:#fff}.ms-ok{background:linear-gradient(135deg,#059669,#10b981);color:#fff}
  .ms-wa{background:linear-gradient(135deg,#22c55e,#15803d);color:#fff}.ms-db{background:linear-gradient(135deg,#0ea5e9,#1d4ed8);color:#fff}
  .ms-gm{background:linear-gradient(135deg,#ef4444,#f59e0b);color:#fff}.ms-ol{background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff}
  .ms-out{background:rgba(255,255,255,.08);color:#e2e8f0;border:1px solid rgba(147,197,253,.28)}.ms-err{background:linear-gradient(135deg,#be123c,#e11d48);color:#fff}
  .ms-item{padding:8px 0;border-bottom:1px solid rgba(148,163,184,.16);font-size:10.5px}
  .ms-row{display:flex;justify-content:space-between;align-items:center;gap:6px}
  .ms-pill{font-size:8.5px;font-weight:700;padding:2px 6px;border-radius:99px}.p-ok{background:rgba(16,185,129,.2);color:#6ee7b7}.p-wait{background:rgba(245,158,11,.2);color:#fcd34d}
  .ms-thumb{width:100%;max-height:130px;object-fit:cover;border-radius:8px;margin-top:6px;display:none}
  .ms-fgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:10px}
  .ms-fcard{background:rgba(255,255,255,.05);border:1px solid rgba(147,197,253,.22);border-radius:8px;padding:7px;font-size:9.5px;overflow:hidden}
  .ms-fcard img{width:100%;height:78px;object-fit:cover;border-radius:5px;margin-bottom:5px;display:block}
  .ms-fcard b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f8fafc}
  .ms-map{width:100%;height:230px;border-radius:9px;overflow:hidden;background:#050b16;position:relative;border:1px solid rgba(147,197,253,.28)}
  .ms-map img{width:100%;height:100%;object-fit:cover;display:block}.ms-pin{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#38bdf8;border:2px solid #fff;box-shadow:0 0 12px #38bdf8}
  /* WINDOWS 11 TASKBAR + COMPACT SYSTEM TRAY */
  .w11-tb{position:fixed;left:8px;right:8px;bottom:max(6px,env(safe-area-inset-bottom));height:46px;padding:0 7px;border-radius:99px;background:rgba(255,255,255,.11);backdrop-filter:blur(26px) saturate(160%);-webkit-backdrop-filter:blur(26px) saturate(160%);border:1px solid rgba(255,255,255,.24);box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.28);display:flex;align-items:center;justify-content:space-between;gap:3px;z-index:90}
  .w11-tb-left{display:flex;align-items:center;gap:4px;min-width:0}
  .w11-tb-right{display:flex;align-items:center;gap:3px;flex-shrink:0}
  .w11-tb-btn{position:relative;width:32px;height:32px;border-radius:8px;border:none;background:transparent;color:#f1f5f9;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:background .15s,transform .15s}
  .w11-tb-btn:hover,.w11-tb-btn:active,.w11-tb-btn.act{background:rgba(255,255,255,.18)}
  .w11-tb-btn.act::after{content:"";position:absolute;bottom:2px;width:12px;height:2.5px;border-radius:99px;background:#38bdf8}
  .w11-tb-btn.start svg{width:18px;height:18px;fill:#fff;filter:drop-shadow(0 0 6px rgba(96,165,250,.75))}
  .w11-tb-btn.start.drop-target{background:rgba(56,189,248,.48);border:1.5px solid #bae6fd;transform:scale(1.22);box-shadow:0 0 18px rgba(56,189,248,.85)}
  .w11-home-bg{border-radius:9px;background:linear-gradient(145deg,rgba(56,189,248,.42),rgba(37,99,235,.55));border:1px solid rgba(186,230,253,.55);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 0 12px rgba(56,189,248,.38);color:#fff}
  .w11-home-bg svg{width:16px;height:16px;stroke:#fff;fill:none;stroke-width:2.2}
  .w11-tb-open{display:none;align-items:center;gap:4px;height:30px;padding:0 7px;border-radius:8px;background:rgba(255,255,255,.16);border:1px solid rgba(186,230,253,.32);color:#fff;font-size:8.5px;font-weight:700;cursor:pointer;font-family:inherit;max-width:84px;white-space:nowrap;overflow:hidden;position:relative}
  .w11-tb-open.on{display:inline-flex}
  .w11-tb-open::after{content:"";position:absolute;left:22%;right:22%;bottom:1px;height:2px;border-radius:99px;background:#38bdf8}
  .w11-tb-open svg{width:12px;height:12px;stroke:#7dd3fc;fill:none;stroke-width:2.2;flex-shrink:0}
  .w11-tb-open span{overflow:hidden;text-overflow:ellipsis}
  .w11-tray-ico{position:relative;min-width:22px;height:26px;border-radius:6px;border:none;background:transparent;color:#f1f5f9;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0 2px;flex-shrink:0}
  .w11-tray-ico:hover{background:rgba(255,255,255,.15)}
  .w11-tray-ico svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.2}
  .w11-tray-ico.off{color:#fb7185}
  .w11-cell{display:flex;flex-direction:column;align-items:center;line-height:.95;font-family:system-ui,-apple-system,sans-serif}
  .w11-cell b{font-size:8.6px;font-weight:800;color:#fff}
  .w11-cell small{font-size:6.2px;color:#bae6fd;white-space:nowrap;font-variant-numeric:tabular-nums}
  .w11-bat{width:24px;height:11px;border:1.2px solid #e2e8f0;border-radius:2.5px;position:relative;overflow:hidden;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center}
  .w11-bat-fill{position:absolute;left:0;top:0;bottom:0;width:85%;background:#16a34a;transition:width .3s,background .3s}
  .w11-bat-txt{position:relative;z-index:2;font-size:6.6px;font-weight:800;color:#fff;font-family:system-ui,-apple-system,sans-serif;text-shadow:0 1px 2px rgba(0,0,0,.95);letter-spacing:-.04em}
  .w11-bat-cap{width:1.8px;height:5px;background:#e2e8f0;border-radius:0 1px 1px 0;margin-left:1px}
  .w11-tclk{text-align:right;line-height:1.12;font-size:6.8px;color:#e2e8f0;white-space:nowrap;font-variant-numeric:tabular-nums;padding:2px 4px;border-radius:6px;border:none;background:transparent;cursor:pointer;font-family:system-ui,-apple-system,sans-serif}
  .w11-tclk:hover,.w11-tclk.act{background:rgba(255,255,255,.16)}
  .w11-tclk b{display:block;font-size:8.2px;font-weight:700;color:#fff}
  .w11-tray{position:relative;width:24px;height:26px;border-radius:50%;border:none;background:transparent;color:#f1f5f9;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
  .w11-tray:hover{background:rgba(255,255,255,.16)}
  .w11-tray svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.2}
  .w11-sbadge{display:none;position:absolute;top:-2px;right:-3px;min-width:12px;height:12px;padding:0 2px;border-radius:99px;background:#f59e0b;color:#fff;font-size:7px;font-weight:900;align-items:center;justify-content:center}
  .w11-sbadge.on{display:inline-flex}
  /* WINDOWS 10 FULL-HEIGHT HALF-SCREEN START MENU */
  .w10-sm{position:fixed;left:6px;top:max(8px,env(safe-area-inset-top));bottom:calc(58px + env(safe-area-inset-bottom));width:min(336px,78vw);border-radius:14px;background:rgba(12,18,38,.82);backdrop-filter:blur(28px) saturate(160%);-webkit-backdrop-filter:blur(28px) saturate(160%);border:1px solid rgba(186,230,253,.26);box-shadow:0 24px 60px rgba(0,0,0,.68);display:none;overflow:hidden;z-index:95}
  .w10-sm.open{display:flex}
  .w10-rail{width:46px;background:rgba(0,0,0,.32);border-right:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:10px 0;flex-shrink:0}
  .w10-rbtn{width:34px;height:34px;border-radius:8px;border:none;background:transparent;color:#e2e8f0;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center}
  .w10-rbtn:hover{background:rgba(255,255,255,.14)}
  .w10-uava{width:28px;height:28px;border-radius:50%;overflow:hidden;border:1.5px solid #60a5fa;background:#0f172a;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;color:#7dd3fc}
  .w10-uava img{width:100%;height:100%;object-fit:cover;display:block}
  .w10-main{flex:1;display:flex;flex-direction:column;padding:12px 10px;overflow-y:auto;gap:10px;min-width:0}
  .w10-user-hd{border-bottom:1px solid rgba(255,255,255,.14);padding-bottom:8px}
  .w10-user-hd b{display:block;font-size:11px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .w10-user-hd small{font-size:8px;color:#93c5fd}
  .w10-list{display:flex;flex-direction:column;gap:4px}
  .w10-row{display:flex;align-items:center;gap:9px;padding:7px 8px;border-radius:8px;border:none;background:transparent;color:#f1f5f9;font-size:10px;font-weight:700;cursor:pointer;font-family:inherit;text-align:left;width:100%}
  .w10-row:hover{background:rgba(56,189,248,.18)}
  .w10-ri{width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
  .w10-ri svg{width:14px;height:14px;stroke:#fff;fill:none;stroke-width:2}
  .w10-pin-lbl{margin-left:auto;font-size:8px;padding:2px 6px;border-radius:99px;background:#0284c7;color:#fff;border:none;cursor:pointer}
  .w10-signout{margin-top:auto;padding:8px 10px;border-radius:8px;border:1px solid rgba(251,113,133,.35);background:rgba(225,29,72,.16);color:#fda4af;font-size:10px;font-weight:700;cursor:pointer;font-family:inherit}
  /* CALENDAR & POPOVERS */
  .w12-cal{position:fixed;right:8px;bottom:calc(60px + env(safe-area-inset-bottom));width:min(252px,calc(100vw - 16px));padding:12px;border-radius:16px;background:rgba(15,23,48,.58);backdrop-filter:blur(26px) saturate(160%);-webkit-backdrop-filter:blur(26px) saturate(160%);border:1px solid rgba(255,255,255,.24);box-shadow:0 20px 48px rgba(0,0,0,.6);display:none;z-index:95;user-select:none}
  .w12-cal.open{display:block}
  .w12-cal-hd{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,.14)}
  .w12-cal-hd b{font-size:12px;color:#fff}.w12-cal-hd span{font-size:8.5px;color:#93c5fd}
  .w12-cal-g{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:9px;font-family:system-ui,-apple-system,sans-serif}
  .w12-cal-d{color:#93c5fd;font-weight:700;font-size:7.6px;padding-bottom:3px}
  .w12-cal-n{padding:4px 0;border-radius:6px;color:#e2e8f0}
  .w12-cal-n.now{background:#0284c7;color:#fff;font-weight:800;box-shadow:0 0 10px rgba(56,189,248,.6)}
  .w12-cal-n.dim{opacity:.28}
  .w12-pop{position:fixed;right:8px;bottom:calc(60px + env(safe-area-inset-bottom));width:min(260px,calc(100vw - 16px));padding:10px;border-radius:14px;background:rgba(15,23,48,.78);backdrop-filter:blur(26px);-webkit-backdrop-filter:blur(26px);border:1px solid rgba(255,255,255,.22);box-shadow:0 18px 42px rgba(0,0,0,.55);display:none;z-index:95}
  .w12-pop.open{display:block}
  .w12-notif-it{font-size:9.5px;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.12);color:#e2e8f0}.w12-notif-it:last-child{border-bottom:none}
  .w12-notif-it small{display:block;color:#93c5fd;font-size:8px;margin-top:2px}
  .ms-hide{display:none!important}
  `;

  const iconSvg = d => `<svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;

  const launchNativeExt = (key) => {
    const a = EXT_APPS[key]; if (!a) return;
    if (/Android/i.test(navigator.userAgent || '') && key !== 'whatsapp') {
      location.href = `intent://#Intent;package=${a.pkg};S.browser_fallback_url=${encodeURIComponent(a.web)};end`;
    } else if (key === 'whatsapp') {
      const w = window.open(a.scheme, '_blank'); if (!w) window.open(a.web, '_blank');
    } else { window.open(a.web, '_blank'); }
  };
  window.openQmapsExtApp = key => window.openMobWin(key);
  window.openQmapsWhatsApp = () => window.openMobWin('whatsapp');

  const HTML = `
  <div id="mobShell">
    <div id="w12Ptr" class="w12-ptr"><i></i></div>
    <div class="w12-bg">
      <div class="w12-scene" id="w12BgScene">
        <div class="w12-stars"></div>
        <div id="msSun" class="w12-sun"></div>
        <div id="msMoon" class="w12-moon"></div>
        <div class="w12-glow"></div>
        <div class="w12-earth" id="msEarthBox" aria-hidden="true">
          <div class="w12-earth-grid" id="msEarthGrid"></div>
          <div class="w12-earth-shade"></div>
          <div class="w12-earth-rim"></div>
          <span class="w12-earth-pin"></span>
        </div>
      </div>
      <img class="w12-logo" src="qmapsportal.png" alt="Q-MAPS">
    </div>
    <div class="w12-desk" id="winDesk">
      <div class="w12-wx" id="w12Weather">
        <div class="w12-wx-row">
          <span class="w12-wx-ico" id="wxIco">⛅</span>
          <span class="w12-wx-temp" id="wxTemp">--</span>
          <span class="w12-wx-unit" id="wxUnitBtn"><b>°C</b>|°F</span>
          <div class="w12-wx-meta"><div id="wxPrec">Precip: --%</div><div id="wxHum">Hum: --%</div><div id="wxWind">Wind: --</div></div>
        </div>
        <div class="w12-wx-desc" id="wxDesc">Memuat cuaca...</div>
        <div class="w12-wx-loc" id="wxLoc">Kalimantan Selatan, Banjarmasin</div>
        <div class="w12-aqi-wrap">
          <div class="w12-aqi-bar"><span class="w12-aqi-dot" id="wxAqiDot"></span></div>
          <div class="w12-aqi-lbl" id="wxAqi">Kualitas Udara (--)</div>
        </div>
        <div class="w12-wx-sub" id="wxTime">--/--/---- --:--:--</div>
      </div>
      <div class="w12-icons" id="winDeskIcons"></div>
    </div>
    <div id="w12DropHint" class="w12-drop-hint">Jatuhkan ke tombol Windows untuk menyembunyikan</div>

    <div id="winApp" class="w12-win closed">
      <div class="w12-tbar">
        <div class="w12-title"><span id="winTitleIco" class="w12-tico"></span><span id="winTitleTxt">Performance</span></div>
        <div>
          <button type="button" class="w12-cbtn" id="winMinBtn" title="Minimize">─</button>
          <button type="button" class="w12-cbtn" id="winMaxBtn" title="Maximize">□</button>
          <button type="button" class="w12-cbtn x" id="winCloseBtn" title="Close">✕</button>
        </div>
      </div>
      <div class="w12-body" id="winBody">
        <section id="msTab-home">
          <div class="ms-row" style="font-size:9.5px;margin-bottom:8px;color:#93c5fd"><b>PERFORMANCE OVERVIEW</b><span id="msPerfScope">SCOPE: -</span></div>
          <div class="ms-donut-row" id="msDonutBox"></div>
          <div class="ms-rings" id="msRingsBox"></div>
          <div id="msWaveBox" style="margin-top:10px"></div>
          <div id="msBarBox" style="margin-top:10px"></div>
          <div class="ms-bars" id="msProgBars"></div>
        </section>
        <section id="msTab-callsheet" class="ms-hide">
          <label class="ms-lbl">Tipe</label><select id="msCallType" class="ms-in"><option value="VISIT">VISIT</option><option value="ORDER">ORDER</option><option value="STOCK">CEK STOK</option><option value="NOO">NOO</option></select>
          <label class="ms-lbl">Nama / Kode Outlet</label><input id="msCallOut" class="ms-in" placeholder="TK Berkah Jaya">
          <div class="ms-grid"><div><label class="ms-lbl">Brand</label><input id="msCallBrand" list="msBrandList" class="ms-in" placeholder="Brand"><datalist id="msBrandList"></datalist></div><div><label class="ms-lbl">Qty (Pack)</label><input id="msCallQty" type="number" min="0" inputmode="numeric" class="ms-in" placeholder="0"></div></div>
          <label class="ms-lbl">Catatan</label><textarea id="msCallNote" rows="2" class="ms-in" placeholder="Opsional"></textarea>
          <label class="ms-lbl">Foto Kunjungan</label><input id="msCallPhoto" type="file" accept="image/*" capture="environment" class="ms-in"><img id="msCallPrev" class="ms-thumb" alt="">
          <button type="button" class="ms-btn ms-pri" id="msCallSave">Simpan &amp; Kirim Callsheet</button>
          <div style="font-size:9.5px;color:#93c5fd;margin:14px 0 6px;border-bottom:1px solid rgba(147,197,253,.22);padding-bottom:3px">RIWAYAT INPUT TERBARU</div>
          <div id="msHistList" style="font-size:10.5px;color:#94a3b8">Belum ada data.</div>
        </section>
        <section id="msTab-maps" class="ms-hide">
          <div class="ms-map"><img id="msMapImg" class="ms-hide" alt="Map"><div id="msMapEmpty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:10.5px">Menunggu sinyal GPS...</div><span class="ms-pin"></span></div>
          <div id="msGpsTxt" style="font-size:10.5px;margin-top:8px;color:#cbd5e1">Lat/Lng: -</div>
          <div class="ms-grid" style="margin-top:8px"><button type="button" class="ms-btn ms-pri" style="margin:0" id="msGpsRefBtn">↻ Refresh GPS</button><button type="button" class="ms-btn ms-out" style="margin:0" id="msGpsExtBtn">Buka G-Maps</button></div>
        </section>
        <section id="msTab-kpp" class="ms-hide">
          <label class="ms-lbl">ID / Nama Outlet KPP</label><input id="msKppOut" class="ms-in" placeholder="Contoh: KPP-001 / Toko Maju">
          <label class="ms-lbl">Status Kondisi</label><select id="msKppStat" class="ms-in"><option value="OK">OK / SESUAI</option><option value="FOLLOWUP">PERLU FOLLOW-UP</option><option value="ISSUE">BERMASALAH</option></select>
          <div style="display:flex;flex-wrap:wrap;gap:12px;margin:10px 0;font-size:10.5px;color:#cbd5e1"><label><input type="checkbox" id="msKppSign"> Signage</label><label><input type="checkbox" id="msKppDisp"> Display</label><label><input type="checkbox" id="msKppStk"> Stok Aman</label></div>
          <label class="ms-lbl">Temuan / Catatan</label><textarea id="msKppNote" rows="2" class="ms-in" placeholder="Keterangan hasil inspeksi"></textarea>
          <label class="ms-lbl">Foto Inspeksi KPP</label><input id="msKppPhoto" type="file" accept="image/*" capture="environment" class="ms-in"><img id="msKppPrev" class="ms-thumb" alt="">
          <button type="button" class="ms-btn ms-ok" id="msKppSave">Simpan &amp; Kirim KPP</button>
        </section>
        <section id="msTab-program" class="ms-hide">
          <div class="ms-row" style="margin-bottom:8px;font-size:10px;color:#93c5fd"><b>STOK (<span id="msWhLbl">-</span>)</b><button type="button" id="msStkRefBtn" class="ms-out" style="font-size:9px;padding:3px 8px;border-radius:6px;cursor:pointer">↻ Refresh</button></div>
          <input id="msStkSearch" class="ms-in" type="search" placeholder="Cari brand..." style="margin-bottom:8px">
          <div id="msStkList" style="font-size:10.5px;color:#94a3b8">Belum dimuat.</div>
        </section>
        <section id="msTab-files" class="ms-hide">
          <input id="msFilePick" type="file" multiple class="ms-hide" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv">
          <input id="msDirPick" type="file" webkitdirectory directory multiple class="ms-hide">
          <div class="ms-grid"><button type="button" class="ms-btn ms-pri" style="margin:0" onclick="document.getElementById('msFilePick').click()">📂 Pilih File / Galeri</button><button type="button" class="ms-btn ms-out" style="margin:0" onclick="document.getElementById('msDirPick').click()">📁 Buka Folder HP</button></div>
          <div style="font-size:9.5px;color:#93c5fd;margin:14px 0 4px;border-bottom:1px solid rgba(147,197,253,.22);padding-bottom:3px">APLIKASI HP (IFRAME)</div>
          <div class="ms-app-grid">
            <button type="button" class="ms-btn ms-db" style="margin:0" onclick="openMobWin('darwinbox')">Darwinbox</button>
            <button type="button" class="ms-btn ms-wa" style="margin:0" onclick="openMobWin('whatsapp')">WhatsApp</button>
            <button type="button" class="ms-btn ms-gm" style="margin:0" onclick="openMobWin('gmail')">Gmail</button>
            <button type="button" class="ms-btn ms-ol" style="margin:0" onclick="openMobWin('outlook')">Outlook</button>
          </div>
          <div style="font-size:9.5px;color:#93c5fd;margin:14px 0 4px;border-bottom:1px solid rgba(147,197,253,.22);padding-bottom:3px">FILE TERBUKA (<span id="msFileCnt">0</span>)</div>
          <div id="msFileList" style="font-size:10.5px;color:#94a3b8">Tap "Pilih File / Galeri" atau "Buka Folder HP".</div>
        </section>
        <section id="msTab-ext" class="ms-hide" style="flex:1;display:flex;flex-direction:column;height:100%">
          <div class="ms-iframe-bar"><span id="msExtInfo">Jika diblokir browser, tekan →</span><button type="button" id="msExtOpenBtn">Buka Aplikasi</button></div>
          <iframe id="msExtFrame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-top-navigation-by-user-activation allow-downloads" referrerpolicy="no-referrer-when-downgrade" src="about:blank"></iframe>
        </section>
        <section id="msTab-user" class="ms-hide">
          <div id="msUserDetail" style="font-size:11px;line-height:1.8;color:#e2e8f0;margin-bottom:12px">-</div>
          <button type="button" class="ms-btn ms-wa" onclick="openMobWin('whatsapp')">💬 Buka WhatsApp</button>
          <button type="button" class="ms-btn ms-out" onclick="location.href='index.html?desktop=1'">Buka Versi Desktop</button>
          <button type="button" class="ms-btn ms-err" id="msLogoutBtn">Sign Out</button>
        </section>
      </div>
    </div>

    <!-- WINDOWS 10 FULL-HEIGHT HALF-SCREEN START MENU -->
    <div id="winStartMenu" class="w10-sm">
      <div class="w10-rail">
        <button type="button" class="w10-rbtn" title="Home" onclick="openMobWin('home')">⌂</button>
        <div style="display:flex;flex-direction:column;align-items:center;gap:10px">
          <button type="button" class="w10-rbtn" title="User" onclick="openMobWin('user')"><span class="w10-uava" id="msHomeAva">?</span></button>
          <button type="button" class="w10-rbtn" title="Folder HP" onclick="openMobWin('files')">📁</button>
          <button type="button" class="w10-rbtn" id="winSmRailOut" title="Sign Out" style="color:#fda4af">⏻</button>
        </div>
      </div>
      <div class="w10-main">
        <div class="w10-user-hd">
          <b id="msHomeName">-</b>
          <small><span id="msHomeNik">-</span> • <span id="msHomeWh">-</span></small>
        </div>
        <div style="font-size:8.5px;font-weight:700;color:#93c5fd;letter-spacing:.06em">ALL APPS</div>
        <div class="w10-list" id="winStartIcons"></div>
        <div style="font-size:8.5px;font-weight:700;color:#93c5fd;letter-spacing:.06em;margin-top:4px">RECENT</div>
        <div id="w12RecList" style="display:flex;flex-direction:column;gap:4px"></div>
        <button type="button" id="winSmPower" class="w10-signout">Sign Out</button>
      </div>
    </div>

    <div id="winNetPop" class="w12-pop">
      <div class="ms-row" style="font-size:10px;margin-bottom:6px"><b id="msNetLbl" style="color:#6ee7b7">ONLINE</b><span id="msNetSpdPop" style="font-size:8.5px;color:#93c5fd">-- Mbps</span></div>
      <div id="msNetMsg" style="font-size:9px;color:#cbd5e1;padding:6px 8px;border-radius:7px;background:rgba(255,255,255,.06);margin-bottom:8px">${esc(lastLog)}</div>
      <button type="button" class="ms-btn ms-pri" style="margin:0 0 6px;padding:7px;font-size:10px" id="w12HardRefBtn">Hard Refresh</button>
      <button type="button" class="ms-btn ms-out" style="margin:0;padding:7px;font-size:10px" id="w12OpenWifiBtn">Coba Buka Wi-Fi HP</button>
    </div>

    <div id="winCalPop" class="w12-cal"></div>
    <div id="winNotifPop" class="w12-pop"></div>

    <footer class="w11-tb" id="winTaskbar">
      <div class="w11-tb-left">
        <button type="button" id="winStartBtn" class="w11-tb-btn start" aria-label="Start" title="Start">
          <svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.2"/><rect x="13" y="3" width="8" height="8" rx="1.2"/><rect x="3" y="13" width="8" height="8" rx="1.2"/><rect x="13" y="13" width="8" height="8" rx="1.2"/></svg>
        </button>
        <button type="button" id="winHomeBtn" class="w11-tb-btn w11-home-bg" aria-label="Home" title="Home Desktop">
          <svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>
        </button>
        <button type="button" id="winActivePill" class="w11-tb-open" title="Menu Aktif"><span id="winActiveIco"></span><span id="winActiveLbl"></span></button>
      </div>
      <div class="w11-tb-right">
        <button type="button" id="msNetBtn" class="w11-tray-ico" title="Status Jaringan / Wi-Fi"></button>
        <button type="button" id="msSyncBtn" class="w11-tray-ico" title="Sync In-Place">
          <svg id="msSyncIcon" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
          <span id="msSyncBadge" class="w11-sbadge"></span>
        </button>
        <div style="display:flex;align-items:center;flex-shrink:0" title="Baterai">
          <span class="w11-bat"><span id="msBatFill" class="w11-bat-fill"></span><span id="msBatPct" class="w11-bat-txt">85%</span></span>
          <span class="w11-bat-cap"></span>
        </div>
        <button type="button" id="winClkBtn" class="w11-tclk" title="Kalender"><b id="winClkTime">--:--:--</b><span id="winClkDate">--/--/----</span></button>
        <button type="button" id="msBellBtn" class="w11-tray" title="Notifikasi">
          <svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 11-6 0"/></svg>
          <span id="msBellDot" style="position:absolute;top:5px;right:4px;width:5.5px;height:5.5px;border-radius:50%;background:#fb7185"></span>
        </button>
      </div>
    </footer>
  </div>`;

  const getCoords = () => {
    const la = Number(window.state?.lat), ln = Number(window.state?.lng);
    const has = Number.isFinite(la) && Number.isFinite(ln) && (la !== 0 || ln !== 0);
    return { lat: has ? la : -3.3194, lng: has ? ln : 114.5908, has };
  };

  function updateSkyBodies() {
    const sunEl = $('msSun'), moonEl = $('msMoon'); if (!sunEl || !moonEl) return;
    const now = new Date(), hr = now.getHours() + now.getMinutes() / 60;
    const sunArc = (hr - 6) / 12;
    if (sunArc >= -0.05 && sunArc <= 1.05) {
      sunEl.style.left = (12 + sunArc * 76).toFixed(1) + '%';
      sunEl.style.top = (54 - Math.sin(Math.max(0, Math.min(1, sunArc)) * Math.PI) * 38).toFixed(1) + '%';
      sunEl.style.display = 'block';
    } else sunEl.style.display = 'none';
    const moonArc = (((hr + 12) % 24) - 6) / 12;
    if (moonArc >= -0.05 && moonArc <= 1.05) {
      moonEl.style.left = (12 + moonArc * 76).toFixed(1) + '%';
      moonEl.style.top = (50 - Math.sin(Math.max(0, Math.min(1, moonArc)) * Math.PI) * 34).toFixed(1) + '%';
      moonEl.style.display = 'block';
    } else moonEl.style.display = 'none';
  }

  function updateEarthBg() {
    const box = $('msEarthBox'), grid = $('msEarthGrid'); if (!box || !grid) return;
    const { lat, lng, has } = getCoords(), z = has ? 6 : 5, n = Math.pow(2, z);
    const xf = ((lng + 180) / 360) * n;
    const yf = ((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * n;
    const tx = Math.floor(xf), ty = Math.floor(yf), fx = xf - tx, fy = yf - ty, key = `${z}/${tx}/${ty}`;
    if (lastEarthKey !== key) {
      lastEarthKey = key; let html = '';
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = ((tx + dx) % n + n) % n, cy = Math.max(0, Math.min(n - 1, ty + dy));
        html += `<img src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${cy}/${cx}" alt="">`;
      }
      grid.innerHTML = html;
    }
    const bw = box.clientWidth || 360, bh = box.clientHeight || 360;
    grid.style.transform = `translate(${(bw * 0.5 - (256 + fx * 256)).toFixed(1)}px, ${(bh * 0.32 - (256 + fy * 256)).toFixed(1)}px)`;
  }

  const paintTemp = () => {
    if (lastTempC == null || !$('wxTemp')) return;
    const v = tempUnit === 'C' ? Math.round(lastTempC) : Math.round(lastTempC * 9 / 5 + 32);
    $('wxTemp').textContent = `${v}°`;
    if ($('wxUnitBtn')) $('wxUnitBtn').innerHTML = tempUnit === 'C' ? `<b>°C</b>|°F` : `°C|<b>°F</b>`;
  };
  const wxMeta = (c, prec) => {
    if (prec <= 0 && c >= 51 && c <= 99) return ['⛅', 'Berawan'];
    return c === 0 ? ['☀️','Cerah'] : c <= 2 ? ['⛅','Cerah Berawan'] : c === 3 ? ['☁️','Berawan'] : c <= 48 ? ['🌫️','Berkabut'] : c <= 57 ? ['🌦️','Gerimis'] : c <= 67 ? ['🌧️','Hujan'] : c <= 82 ? ['🌧️','Hujan Lebat'] : ['⛈️','Badai Petir'];
  };
  const aqiMeta = a => a <= 50 ? ['Baik','#86efac'] : a <= 100 ? ['Sedang','#fde047'] : a <= 150 ? ['Kurang Sehat','#fdba74'] : a <= 200 ? ['Tidak Sehat','#fca5a5'] : ['Berbahaya','#e9d5ff'];

  async function updateWeather(force = false) {
    if (!navigator.onLine) return;
    const { lat, lng } = getCoords(), key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    if (!force && lastWxKey === key) return;
    lastWxKey = key;
    try {
      const ts = Date.now();
      const [wr, ar] = await Promise.all([
        rawFetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,precipitation,rain&hourly=precipitation_probability&forecast_days=1&timezone=auto&_t=${ts}`, { cache:'no-store' }),
        rawFetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi&_t=${ts}`, { cache:'no-store' })
      ]);
      const wj = await wr.json().catch(() => ({})), aj = await ar.json().catch(() => ({}));
      const cw = wj.current;
      if (cw) {
        lastTempC = Number(cw.temperature_2m); paintTemp();
        const prec = Number(cw.precipitation ?? cw.rain ?? 0);
        const [ico, desc] = wxMeta(Number(cw.weather_code ?? 0), prec);
        const hrIdx = new Date().getHours();
        const pp = wj.hourly?.precipitation_probability?.[hrIdx] ?? (prec > 0 ? 80 : 10);
        if ($('wxIco')) $('wxIco').textContent = ico;
        if ($('wxDesc')) $('wxDesc').textContent = desc;
        if ($('wxPrec')) $('wxPrec').textContent = `Precip: ${Math.round(pp)}%`;
        if ($('wxHum')) $('wxHum').textContent = `Hum: ${Math.round(cw.relative_humidity_2m ?? 0)}%`;
        if ($('wxWind')) $('wxWind').textContent = `Wind: ${Math.round(cw.wind_speed_10m ?? 0)} km/h`;
      }
      const aqi = Math.round(aj.current?.us_aqi ?? 0);
      if (aqi > 0) {
        const [lbl, col] = aqiMeta(aqi);
        if ($('wxAqi')) { $('wxAqi').textContent = `Kualitas Udara (${lbl}) • ${aqi}`; $('wxAqi').style.color = col; }
        if ($('wxAqiDot')) $('wxAqiDot').style.left = Math.max(4, Math.min(96, (aqi / 200) * 100)) + '%';
      }
    } catch {}
    // Full address: Prov, City, Kec, Kel
    try {
      const g = await rawFetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`);
      const ad = (await g.json()).address || {};
      const prov = ad.state || '';
      const city = (ad.city || ad.town || ad.county || ad.municipality || '').replace(/^Kota\s+/i, '');
      const kec = ad.city_district || ad.district || ad.subdistrict || '';
      const kel = ad.village || ad.suburb || ad.neighbourhood || ad.hamlet || '';
      const parts = [prov, city, kec, kel].filter(Boolean);
      if ($('wxLoc') && parts.length) $('wxLoc').textContent = parts.join(', ');
    } catch {}
  }

  async function sampleSpeed() {
    if (!navigator.onLine) { liveSpeed = '0 Kbps'; updateNetIcon(); return; }
    try {
      const t0 = performance.now();
      const r = await rawFetch(`${API_BASE}/favicon.ico?_sp=${Date.now()}`, { cache:'no-store' }).catch(() => null);
      const dt = Math.max(25, performance.now() - t0);
      const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const baseMbps = Number(c?.downlink || 4.2);
      const est = r ? Math.max(0.1, Math.min(99, baseMbps * (120 / dt))) : baseMbps * (0.8 + Math.random() * 0.4);
      liveSpeed = est >= 1 ? `${est.toFixed(1)}Mbps` : `${Math.round(est * 1000)}Kbps`;
    } catch {}
    updateNetIcon();
  }
  function updateNetIcon() {
    const btn = $('msNetBtn'); if (!btn) return;
    const on = navigator.onLine; btn.classList.toggle('off', !on);
    if ($('msNetLbl')) { $('msNetLbl').textContent = on ? 'ONLINE' : 'OFFLINE'; $('msNetLbl').style.color = on ? '#6ee7b7' : '#fda4af'; }
    if ($('msNetSpdPop')) $('msNetSpdPop').textContent = on ? (liveSpeed || 'Connected') : 'Offline';
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!on) { btn.innerHTML = `<span class="w11-cell"><b style="color:#fda4af">OFF</b><small>0 Kbps</small></span>`; return; }
    if (c && c.type === 'wifi') {
      btn.innerHTML = `<svg viewBox="0 0 24 24"><path stroke-linecap="round" d="M2 8.5a15 15 0 0120 0M5.5 12a10 10 0 0113 0M9 15.5a5 5 0 016 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none"/></svg>`;
    } else {
      const net = (c?.effectiveType || '4g').toUpperCase();
      const spd = liveSpeed || (c?.downlink ? `${Number(c.downlink).toFixed(1)}Mbps` : '--Mbps');
      btn.innerHTML = `<span class="w11-cell"><b>${esc(net)}</b><small>${esc(spd)}</small></span>`;
    }
  }

  function renderCalendar() {
    const el = $('winCalPop'); if (!el) return;
    const now = new Date(), y = now.getFullYear(), m = now.getMonth(), today = now.getDate();
    const mons = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    const days = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
    const first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate(), prevLast = new Date(y, m, 0).getDate();
    let cells = days.map(d => `<div class="w12-cal-d">${d}</div>`).join('');
    for (let i = first - 1; i >= 0; i--) cells += `<div class="w12-cal-n dim">${prevLast - i}</div>`;
    for (let d = 1; d <= last; d++) cells += `<div class="w12-cal-n ${d === today ? 'now' : ''}">${d}</div>`;
    const tail = (7 - ((first + last) % 7)) % 7;
    for (let i = 1; i <= tail; i++) cells += `<div class="w12-cal-n dim">${i}</div>`;
    el.innerHTML = `<div class="w12-cal-hd"><b>${mons[m]} ${y}</b><span>${days[now.getDay()]}, ${today}</span></div><div class="w12-cal-g">${cells}</div>`;
  }

  function updateSyncTask(d = 0) {
    activeTasks = Math.max(0, activeTasks + d); const busy = activeTasks > 0;
    $('msSyncIcon')?.classList.toggle('ms-spin', busy);
    const b = $('msSyncBadge'); if (b) { b.textContent = busy ? (activeTasks > 99 ? '99+' : String(activeTasks)) : ''; b.classList.toggle('on', busy); }
  }
  window.__qmapsSyncTaskDelta = updateSyncTask;

  function installFetchHook() {
    if (fetchHooked || typeof window.fetch !== 'function' || window.fetch.__qmapsMobHooked) return;
    fetchHooked = true; const orig = window.fetch;
    const wrap = function () { updateSyncTask(1); const p = orig.apply(this, arguments); if (p?.finally) return p.finally(() => updateSyncTask(-1)); updateSyncTask(-1); return p; };
    wrap.__qmapsMobHooked = true; window.fetch = wrap;
  }
  async function clearBrowserCaches() { if ('caches' in window) try { await Promise.all((await caches.keys()).map(k => caches.delete(k))); } catch {} }
  async function hardRefreshApp() {
    $('w12Ptr')?.classList.add('on');
    updateSyncTask(1);
    try {
      await clearBrowserCaches(); localStorage.removeItem(K_STOCK);
      if (navigator.serviceWorker?.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.allSettled(regs.map(r => r.update()));
      }
    } catch {}
    setTimeout(() => {
      const u = new URL(location.href); u.searchParams.set('_hr', String(Date.now())); location.replace(u.toString());
    }, 350);
  }
  window.hardRefreshQmapsMobile = hardRefreshApp;

  async function executeInPlaceSync() {
    updateSyncTask(1);
    try {
      await clearBrowserCaches(); const tasks = [];
      if (navigator.onLine) { tasks.push(syncAll(true)); tasks.push(loadStock(false)); }
      window.startLiveGpsTracking?.(true); updateEarthBg(); updateWeather(true); updateNetIcon(); updateSkyBodies();
      if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap();
      if (typeof window.manualSyncAll === 'function') tasks.push(Promise.resolve(window.manualSyncAll()));
      await Promise.allSettled(tasks); renderPerf(); renderRecs();
      logMsg('Data berhasil disinkronisasi langsung!');
    } catch (e) { logMsg('Sinkronisasi gagal: ' + (e?.message || e)); }
    finally { setTimeout(() => updateSyncTask(-1), 250); }
  }

  // Panorama 360°: 1 jari wajib long-press (400ms), 2 jari cubit langsung zoom; tarik atas untuk Blue Glass PTR
  function bindSkyPanoramaAndPull() {
    const desk = $('winDesk'), scene = $('w12BgScene'), ptr = $('w12Ptr'); if (!desk || !scene) return;
    let panX = 0, panY = 0, scale = 1, resetT = null, holdT = null, panArmed = false;
    let pts = new Map(), sx = 0, sy = 0, bx = 0, by = 0, startDist = 0, baseScale = 1, pullY = 0, canPull = false;
    const apply = (instant = false) => {
      scene.classList.toggle('panning', instant);
      scene.style.transform = `translate(${panX.toFixed(1)}px, ${panY.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    };
    const scheduleReset = () => {
      clearTimeout(resetT);
      resetT = setTimeout(() => { panX = 0; panY = 0; scale = 1; apply(false); }, 4000);
    };
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    desk.addEventListener('pointerdown', e => {
      if (e.target.closest('.w12-ico,.w12-wx') || !$('winApp')?.classList.contains('closed')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      clearTimeout(resetT);
      if (pts.size === 1) {
        sx = e.clientX; sy = e.clientY; bx = panX; by = panY; pullY = 0; panArmed = false;
        canPull = e.clientY < 160 && scale <= 1.02;
        holdT = setTimeout(() => { if (pts.size === 1 && pullY < 24) { panArmed = true; navigator.vibrate?.(12); } }, 400);
      } else if (pts.size === 2) {
        clearTimeout(holdT); panArmed = true; canPull = false;
        const [a, b] = [...pts.values()]; startDist = dist(a, b) || 1; baseScale = scale;
      }
    });
    desk.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        const dx = e.clientX - sx, dy = e.clientY - sy;
        pullY = dy;
        if (!panArmed) {
          if (canPull && dy > 22) ptr?.classList.add('on');
          else if (Math.abs(dx) > 10 || Math.abs(dy) > 10) clearTimeout(holdT);
          return;
        }
        panX = Math.max(-220, Math.min(220, bx + dx));
        panY = Math.max(-180, Math.min(180, by + dy));
        apply(true);
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        scale = Math.max(0.75, Math.min(2.8, baseScale * (dist(a, b) / startDist)));
        apply(true);
      }
    });
    const end = e => {
      clearTimeout(holdT);
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 0) {
        if (canPull && !panArmed && pullY > 95) { canPull = false; hardRefreshApp(); return; }
        ptr?.classList.remove('on'); panArmed = false; canPull = false;
        scheduleReset();
      }
    };
    desk.addEventListener('pointerup', end); desk.addEventListener('pointercancel', end);
  }

  function closePopups() {
    startOpen = notifOpen = netOpen = calOpen = false;
    $('winStartMenu')?.classList.remove('open'); $('winStartBtn')?.classList.remove('act');
    $('winNotifPop')?.classList.remove('open'); $('winNetPop')?.classList.remove('open');
    $('winCalPop')?.classList.remove('open'); $('winClkBtn')?.classList.remove('act');
  }
  function updateActivePill(app) {
    const p = $('winActivePill'); if (!p) return;
    if (!app) { p.classList.remove('on'); return; }
    $('winActiveIco').innerHTML = iconSvg(app.d); $('winActiveLbl').textContent = app.short; p.classList.add('on');
  }
  window.openMobWin = function (id) {
    closePopups(); activeWinId = id;
    const app = APPS.find(a => a.id === id) || APPS[0], isExt = Boolean(EXT_APPS[id]);
    $('winApp')?.classList.remove('closed'); $('winTitleTxt').textContent = app.name;
    const ti = $('winTitleIco'); ti.style.background = app.bg; ti.innerHTML = iconSvg(app.d);
    $('winBody')?.classList.toggle('is-frame', isExt);
    ['home','callsheet','maps','kpp','program','files','user'].forEach(k => $(`msTab-${k}`)?.classList.toggle('ms-hide', k !== id));
    $('msTab-ext')?.classList.toggle('ms-hide', !isExt);
    if (isExt) { curExtKey = id; const ea = EXT_APPS[id]; $('msExtInfo').textContent = `${ea.name} (iframe) • Jika diblokir →`; $('msExtFrame').src = ea.web; }
    else { curExtKey = ''; $('msExtFrame').src = 'about:blank'; }
    updateActivePill(app);
    if (id === 'home') renderPerf(); if (id === 'callsheet') renderHistory();
    if (id === 'maps') { window.startLiveGpsTracking?.(); updateMap(); }
    if (id === 'program' && !stockCache.length && navigator.onLine) loadStock(false);
  };
  window.switchMobileTab = window.openMobWin;
  const hideWin = () => {
    $('winApp')?.classList.add('closed'); $('winBody')?.classList.remove('is-frame');
    $('msExtFrame').src = 'about:blank'; activeWinId = ''; curExtKey = ''; updateActivePill(null);
  };

  const cellW = () => (innerWidth - PAD_X * 2) / COLS;
  const cellXY = (c, r) => ({ x: PAD_X + c * cellW() + (cellW() - 64) / 2, y: PAD_Y + r * ROW_H });
  const maxRow = () => Math.max(0, Math.floor((innerHeight - 130 - PAD_Y) / ROW_H));
  const getCell = (id, idx) => deskLayout.cell[id] || DEF_CELL[id] || [idx % COLS, Math.floor(idx / COLS)];
  const inWeather = (c, r, wc, wr) => c >= wc && c < wc + W_COLS && r >= wr && r < wr + W_ROWS;

  function placeWeather() {
    const wx = $('w12Weather'); if (!wx) return;
    const cw = cellW(), [wc, wr] = deskLayout.weather || DEF_W;
    wx.style.width = (cw * W_COLS - 4) + 'px'; wx.style.height = (ROW_H * W_ROWS - 10) + 'px';
    wx.style.left = (PAD_X + wc * cw + 2) + 'px'; wx.style.top = (PAD_Y + wr * ROW_H + 4) + 'px';
  }
  function bindWeatherDrag() {
    const wx = $('w12Weather'); if (!wx) return;
    let down = false, armed = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0, holdT = null;
    wx.addEventListener('pointerdown', e => {
      if (e.target.closest('#wxUnitBtn')) return;
      if (e.button && e.button !== 0) return;
      down = true; armed = false; moved = false; sx = e.clientX; sy = e.clientY;
      ox = parseFloat(wx.style.left) || 0; oy = parseFloat(wx.style.top) || 0;
      holdT = setTimeout(() => { if (!down) return; armed = true; wx.classList.add('dragging'); wx.setPointerCapture?.(e.pointerId); navigator.vibrate?.(18); }, 450);
    });
    wx.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!armed) { if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { clearTimeout(holdT); down = false; } return; }
      moved = true;
      wx.style.left = Math.max(4, Math.min(innerWidth - wx.offsetWidth - 4, ox + dx)) + 'px';
      wx.style.top = Math.max(4, Math.min(innerHeight - 130, oy + dy)) + 'px';
    });
    const end = () => {
      clearTimeout(holdT); if (!down) return; down = false; wx.classList.remove('dragging');
      if (!armed) { updateWeather(true); return; }
      armed = false; if (!moved) { placeWeather(); return; }
      const cw = cellW();
      const tc = Math.max(0, Math.min(COLS - W_COLS, Math.round((parseFloat(wx.style.left) - PAD_X) / cw)));
      const tr = Math.max(0, Math.min(Math.max(0, maxRow() - W_ROWS + 1), Math.round((parseFloat(wx.style.top) - PAD_Y) / ROW_H)));
      const clash = APPS.some((a, i) => !deskLayout.hidden.includes(a.id) && inWeather(...getCell(a.id, i), tc, tr));
      if (!clash) { deskLayout.weather = [tc, tr]; saveLayout(); }
      placeWeather();
    };
    wx.addEventListener('pointerup', end); wx.addEventListener('pointercancel', end);
  }

  function bindDesktopDrag(el, id) {
    let down = false, armed = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0, holdT = null;
    const startBtn = $('winStartBtn'), hint = $('w12DropHint');
    const isOverStart = (cx, cy) => {
      if (!startBtn) return false;
      const r = startBtn.getBoundingClientRect();
      return cx >= r.left - 20 && cx <= r.right + 20 && cy >= r.top - 22 && cy <= r.bottom + 14;
    };
    const cleanup = () => { clearTimeout(holdT); el.classList.remove('dragging'); startBtn?.classList.remove('drop-target'); hint?.classList.remove('on'); };
    el.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      down = true; armed = false; moved = false; sx = e.clientX; sy = e.clientY;
      ox = parseFloat(el.style.left) || 0; oy = parseFloat(el.style.top) || 0;
      holdT = setTimeout(() => { if (!down) return; armed = true; el.classList.add('dragging'); hint?.classList.add('on'); el.setPointerCapture?.(e.pointerId); navigator.vibrate?.(18); }, 450);
    });
    el.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!armed) { if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { clearTimeout(holdT); down = false; } return; }
      moved = true;
      el.style.left = Math.max(2, Math.min(innerWidth - 66, ox + dx)) + 'px';
      el.style.top = Math.max(4, Math.min(innerHeight - 130, oy + dy)) + 'px';
      startBtn?.classList.toggle('drop-target', isOverStart(e.clientX, e.clientY));
    });
    const end = e => {
      if (!down) { cleanup(); return; }
      down = false; cleanup();
      if (!armed) return window.openMobWin(id);
      armed = false; if (!moved) return;
      if (isOverStart(e.clientX, e.clientY)) {
        if (!deskLayout.hidden.includes(id)) deskLayout.hidden.push(id);
        delete deskLayout.cell[id]; saveLayout(); buildIcons();
        logMsg(`${APPS.find(a => a.id === id)?.short || id} dipindahkan ke menu Windows`);
      } else {
        const cw = cellW(), [wc, wr] = deskLayout.weather || DEF_W;
        const tc = Math.max(0, Math.min(COLS - 1, Math.round((parseFloat(el.style.left) + 32 - PAD_X - cw / 2) / cw)));
        const tr = Math.max(0, Math.min(maxRow(), Math.round((parseFloat(el.style.top) - PAD_Y) / ROW_H)));
        if (!inWeather(tc, tr, wc, wr)) {
          const prev = deskLayout.cell[id] || DEF_CELL[id] || [0, 0];
          const occ = APPS.find(a => a.id !== id && !deskLayout.hidden.includes(a.id) && (deskLayout.cell[a.id] || DEF_CELL[a.id] || []).join() === `${tc},${tr}`);
          if (occ) deskLayout.cell[occ.id] = prev;
          deskLayout.cell[id] = [tc, tr]; saveLayout();
        }
        buildIcons();
      }
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  function buildIcons() {
    placeWeather();
    const deskEl = $('winDeskIcons');
    const visible = APPS.filter(a => !deskLayout.hidden.includes(a.id));
    deskEl.innerHTML = visible.map(a => `<button type="button" class="w12-ico" data-desk-id="${a.id}"><span class="w12-ico-b" style="background:${a.bg}">${iconSvg(a.d)}</span><span class="lbl">${a.short}</span></button>`).join('');
    visible.forEach((a, i) => {
      const el = deskEl.querySelector(`[data-desk-id="${a.id}"]`); if (!el) return;
      const [c, r] = getCell(a.id, i), p = cellXY(c, r);
      el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
      bindDesktopDrag(el, a.id);
    });
    // Windows 10 vertical All Apps list
    $('winStartIcons').innerHTML = APPS.map(a => {
      const hid = deskLayout.hidden.includes(a.id);
      return `<button type="button" class="w10-row" data-sm-app="${a.id}"><span class="w10-ri" style="background:${a.bg}">${iconSvg(a.d)}</span><span>${a.name}</span>${hid ? `<span class="w10-pin-lbl" data-pin-back="${a.id}">+ Pin</span>` : ''}</button>`;
    }).join('');
    document.querySelectorAll('[data-sm-app]').forEach(el => {
      el.onclick = e => { if (e.target.closest('[data-pin-back]')) return; window.openMobWin(el.dataset.smApp); };
    });
    document.querySelectorAll('[data-pin-back]').forEach(el => {
      el.onclick = e => {
        e.stopPropagation(); const id = el.dataset.pinBack;
        deskLayout.hidden = deskLayout.hidden.filter(x => x !== id);
        saveLayout(); buildIcons(); logMsg('Ikon dikembalikan ke desktop');
      };
    });
  }
  function renderPickedFiles(files) {
    pickedFiles = Array.from(files || []); $('msFileCnt').textContent = pickedFiles.length;
    const el = $('msFileList'); if (!pickedFiles.length) return (el.innerHTML = 'Belum ada file dipilih.');
    el.innerHTML = `<div class="ms-fgrid">` + pickedFiles.slice(0, 24).map(f => {
      const isImg = /^image\//.test(f.type), url = isImg ? URL.createObjectURL(f) : '';
      return `<div class="ms-fcard">${isImg ? `<img src="${url}" alt="">` : `<div style="height:78px;border-radius:5px;background:rgba(56,189,248,.16);display:flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:5px">📄</div>`}<b>${esc(f.name)}</b><span style="color:#94a3b8;font-size:8.5px">${fmtB(f.size)}</span></div>`;
    }).join('') + `</div>`;
  }
  const renderNotifs = () => { if ($('winNotifPop')) $('winNotifPop').innerHTML = `<div style="font-size:9px;font-weight:700;color:#93c5fd;margin-bottom:4px">NOTIFIKASI &amp; LOG</div>` + notifs.map(n => `<div class="w12-notif-it">${esc(n.t)}<small>${esc(n.time)}</small></div>`).join(''); };
  const getDrafts = () => { try { return JSON.parse(localStorage.getItem(K_DRAFTS) || '[]'); } catch { return []; } };
  const setDrafts = a => { localStorage.setItem(K_DRAFTS, JSON.stringify(a)); renderRecs(); };
  function renderRecs() {
    const el = $('w12RecList'); if (!el) return; const d = getDrafts().slice(0, 2);
    el.innerHTML = d.length ? d.map(r => `<div class="w11-rec-it"><span>${esc(r.outlet_name)}</span><span style="color:${r.synced?'#6ee7b7':'#fcd34d'}">${r.synced?'OK':'Draft'}</span></div>`).join('') : `<div class="w11-rec-it" style="color:#cbd5e1"><span>Belum ada aktivitas</span><span>-</span></div>`;
  }
  function renderPerf() {
    const wh = curUser?.wh || '-'; if ($('msPerfScope')) $('msPerfScope').textContent = `SCOPE: ${wh}`;
    const d = getDrafts(), tot = d.length, sent = d.filter(x => x.synced).length, pend = tot - sent;
    const kpp = d.filter(x => x.report_type === 'KPP').length, call = tot - kpp, totalBox = stockCache.reduce((s, x) => s + (Number(x.box) || 0), 0);
    const syncPct = tot ? Math.round((sent / tot) * 100) : 100, callPct = Math.min(100, tot ? Math.round((call / Math.max(tot, 10)) * 100) : 25);
    const kppPct = Math.min(100, kpp ? Math.round((kpp / Math.max(tot, 5)) * 100) : 50), stkPct = Math.min(100, stockCache.length ? 75 : 0);
    const r = 40, c = 2 * Math.PI * r, s1 = c * (syncPct / 100), s2 = c - s1;
    $('msDonutBox').innerHTML = `<svg width="100" height="100" viewBox="0 0 104 104" style="flex-shrink:0"><defs><linearGradient id="w12DG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs><circle cx="52" cy="52" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="10"/><circle cx="52" cy="52" r="${r}" fill="none" stroke="url(#w12DG)" stroke-width="10" stroke-dasharray="${s1.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 52 52)" stroke-linecap="round"/><circle cx="52" cy="52" r="${r}" fill="none" stroke="#ec4899" stroke-width="10" stroke-dasharray="${Math.max(4,s2).toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="${(-s1).toFixed(1)}" transform="rotate(-90 52 52)"/><text x="52" y="49" text-anchor="middle" fill="#fff" font-size="15" font-weight="700">${totalBox.toFixed(0)}</text><text x="52" y="62" text-anchor="middle" fill="#93c5fd" font-size="7.5">TOTAL BOX</text></svg><div class="ms-leg"><div class="ms-leg-i"><span><i class="ms-sw" style="background:#38bdf8"></i>Terkirim</span><b>${sent}</b></div><div class="ms-leg-i"><span><i class="ms-sw" style="background:#ec4899"></i>Pending</span><b>${pend}</b></div><div class="ms-leg-i"><span><i class="ms-sw" style="background:#a855f7"></i>Callsheet</span><b>${call}</b></div><div class="ms-leg-i"><span><i class="ms-sw" style="background:#2dd4bf"></i>KPP Audit</span><b>${kpp}</b></div></div>`;
    const ring = (l, p, col) => { const rr = 19, cc = 2 * Math.PI * rr, off = cc * (1 - p / 100); return `<div class="ms-ring"><svg width="46" height="46" viewBox="0 0 48 48"><circle cx="24" cy="24" r="${rr}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="4.5"/><circle cx="24" cy="24" r="${rr}" fill="none" stroke="${col}" stroke-width="4.5" stroke-dasharray="${cc.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" stroke-linecap="round" transform="rotate(-90 24 24)"/><text x="24" y="27" text-anchor="middle" fill="#fff" font-size="9.5" font-weight="700">${p}%</text></svg><small>${l}</small></div>`; };
    $('msRingsBox').innerHTML = ring('SYNC',syncPct,'#38bdf8') + ring('CALL',callPct,'#a855f7') + ring('KPP',kppPct,'#2dd4bf') + ring('STOK',stkPct,'#ec4899');
    $('msWaveBox').innerHTML = `<svg viewBox="0 0 300 56" style="width:100%;height:52px;display:block"><defs><linearGradient id="w12G1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".35"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></linearGradient><linearGradient id="w12G2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#a855f7" stop-opacity=".35"/><stop offset="100%" stop-color="#a855f7" stop-opacity="0"/></linearGradient></defs><path d="M0 40 C35 16,65 46,100 26 C135 6,165 42,205 18 C240 4,270 32,300 14 L300 56 L0 56 Z" fill="url(#w12G2)"/><path d="M0 40 C35 16,65 46,100 26 C135 6,165 42,205 18 C240 4,270 32,300 14" fill="none" stroke="#a855f7" stroke-width="1.8"/><path d="M0 45 C40 30,80 50,120 30 C160 14,195 45,235 24 C265 14,285 34,300 22 L300 56 L0 56 Z" fill="url(#w12G1)"/><path d="M0 45 C40 30,80 50,120 30 C160 14,195 45,235 24 C265 14,285 34,300 22" fill="none" stroke="#38bdf8" stroke-width="1.8"/></svg>`;
    const bars = [[42,65],[70,50],[55,82],[88,60],[62,74],[48,58]].map(([a,b],i) => `<g transform="translate(${14+i*47},0)"><rect x="0" y="${42-a*0.38}" width="10" height="${a*0.38}" rx="3" fill="#38bdf8"/><rect x="13" y="${42-b*0.38}" width="10" height="${b*0.38}" rx="3" fill="#a855f7"/></g>`).join('');
    $('msBarBox').innerHTML = `<svg viewBox="0 0 300 46" style="width:100%;height:44px;display:block">${bars}</svg>`;
    const pb = (l,p,c) => `<div class="ms-bar-row"><div class="ms-row"><span>${l}</span><b>${p}%</b></div><div class="ms-bar-trk"><div class="ms-bar-fill" style="width:${p}%;background:${c}"></div></div></div>`;
    $('msProgBars').innerHTML = pb('Sync Completion',syncPct,'linear-gradient(90deg,#0284c7,#38bdf8)') + pb('Callsheet Progress',callPct,'linear-gradient(90deg,#6366f1,#a855f7)') + pb('KPP Coverage',kppPct,'linear-gradient(90deg,#0d9488,#2dd4bf)');
  }
  function compressImg(inp, prevId, cb) {
    const f = inp.files?.[0]; if (!f) return; const r = new FileReader();
    r.onload = e => { const img = new Image(); img.onload = () => { const m = 1024; let w = img.width, h = img.height; if (w > m || h > m) { const s = m / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); } const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img,0,0,w,h); const d = c.toDataURL('image/jpeg',0.65); cb(d); const pv = $(prevId); if (pv) { pv.src = d; pv.style.display = 'block'; } logMsg(`Foto siap (~${Math.round(d.length*0.75/1024)} KB)`); }; img.src = e.target.result; };
    r.readAsDataURL(f);
  }
  async function syncOne(id) {
    const arr = getDrafts(), r = arr.find(x => x.local_id === id); if (!r || r.synced) return false;
    try { const res = await fetch(API_INPUT, { method:'POST', headers:authH(), body:JSON.stringify(r) }); if (!res.ok) return false; r.synced = true; r.photo_base64 = ''; setDrafts(arr); renderHistory(); renderPerf(); return true; } catch { return false; }
  }
  async function syncAll(quiet = false) {
    if (!navigator.onLine) { if (!quiet) logMsg('Offline: draft aman tersimpan'); return; }
    const p = getDrafts().filter(x => !x.synced); if (!p.length) { if (!quiet) logMsg('Semua draft sudah terkirim'); return; }
    let ok = 0; for (const r of p) if (await syncOne(r.local_id)) ok++;
    if (!quiet || ok > 0) logMsg(ok ? `${ok} data terkirim` : 'Gagal sync / endpoint belum siap');
  }
  const renderHistory = () => { const el = $('msHistList'); if (!el) return; const a = getDrafts(); el.innerHTML = a.length ? a.slice(0,40).map(r => `<div class="ms-item"><div class="ms-row"><b>${esc(r.outlet_name)}</b><span class="ms-pill ${r.synced?'p-ok':'p-wait'}">${r.synced?'Terkirim':'Pending'}</span></div><div style="color:#94a3b8;margin-top:2px">${esc(r.report_type)} • ${esc(r.brand||'-')} • ${r.qty_pack||0} • ${esc(r.created_at)}</div>${r.note?`<div style="margin-top:2px">${esc(r.note)}</div>`:''}</div>`).join('') : 'Belum ada riwayat input.'; };
  function updateMap() {
    const img = $('msMapImg'), emp = $('msMapEmpty'), txt = $('msGpsTxt'); if (!txt) return;
    const { lat, lng, has } = getCoords();
    if (!has) { img?.classList.add('ms-hide'); emp?.classList.remove('ms-hide'); txt.textContent = 'Lat/Lng: Belum terdeteksi'; return; }
    txt.textContent = `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}`;
    const z = 16, n = Math.pow(2, z), x = Math.floor(((lng + 180) / 360) * n), y = Math.floor(((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * n);
    const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    if (img.dataset.src !== url) { img.dataset.src = url; img.onload = () => { img.classList.remove('ms-hide'); emp?.classList.add('ms-hide'); }; img.onerror = () => { img.classList.add('ms-hide'); emp?.classList.remove('ms-hide'); }; img.src = url; }
  }
  async function loadStock(msg) {
    if (!navigator.onLine) { if (msg) logMsg('Offline: memakai cache lokal'); return; }
    if ($('msStkList')) $('msStkList').textContent = 'Memuat data...';
    try {
      const wh = curUser?.wh, whQ = wh && wh !== '-' ? `&wh=${encodeURIComponent(wh)}` : '';
      const [pR, sR] = await Promise.all([fetch(`${API_PROD}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${API_STOCK}?limit=5000${whQ}&_t=${Date.now()}`, { cache:'no-store' })]);
      const pJ = await pR.json().catch(() => ({})), sJ = await sR.json().catch(() => ({})), pM = {};
      (Array.isArray(pJ) ? pJ : (pJ.rows || [])).forEach(p => { const c = String(p.prod_code || p['Prod. Code'] || '').trim().toUpperCase(); if (c) pM[c] = p.prod_name || p['Prod. Name'] || p.brand || c; });
      const agg = {}; (sJ.rows || []).forEach(r => { const c = String(r['Prod. Code'] || r.prod_code || '').trim().toUpperCase(), b = pM[c] || r['Prod. Name'] || r.prod_name || c, av = Number(r['Avail Qty.'] || r.avail_qty || 0), ppb = Number(r['Packs per Box'] || r.packs_per_box || 0); if (!agg[b]) agg[b] = { brand:b, pack:0, box:0 }; agg[b].pack += av; if (ppb > 0) agg[b].box += av / ppb; });
      stockCache = Object.values(agg).sort((a,b) => b.pack - a.pack); localStorage.setItem(K_STOCK, JSON.stringify(stockCache)); fillBrands(); renderStock(); renderPerf();
      if (msg) logMsg(`Stok diperbarui (${stockCache.length} brand)`);
    } catch (e) { if ($('msStkList')) $('msStkList').textContent = 'Gagal memuat: ' + e.message; }
  }
  const fillBrands = () => { if ($('msBrandList')) $('msBrandList').innerHTML = stockCache.map(x => `<option value="${esc(x.brand)}">`).join(''); };
  const renderStock = () => { const el = $('msStkList'); if (!el) return; const q = ($('msStkSearch')?.value || '').trim().toLowerCase(), l = stockCache.filter(x => !q || x.brand.toLowerCase().includes(q)); el.innerHTML = l.length ? l.map(x => `<div class="ms-item"><div class="ms-row"><b>${esc(x.brand)}</b><span style="color:#7dd3fc">${x.box.toFixed(2)} Box</span></div><div style="color:#94a3b8">Tersedia: ${Math.round(x.pack).toLocaleString('id-ID')} Pack</div></div>`).join('') : 'Tidak ada data.'; };

  window.mountQmapsMobileShell = function (user) {
    curUser = user || window.state?.currentUser || {};
    if (!isMounted) {
      isMounted = true;
      const st = document.createElement('style'); st.id = 'qmapsMobShellCss'; st.textContent = CSS; document.head.appendChild(st);
      document.body.insertAdjacentHTML('beforeend', HTML);
      installFetchHook(); buildIcons(); bindWeatherDrag(); renderNotifs(); renderRecs(); renderCalendar(); bindSkyPanoramaAndPull();
      updateEarthBg(); updateWeather(true); sampleSpeed(); updateSkyBodies();
      if (!earthTimer) earthTimer = setInterval(() => { updateEarthBg(); updateSkyBodies(); }, 8000);
      if (!wxTimer) wxTimer = setInterval(() => updateWeather(true), 180000);
      if (!spdTimer) spdTimer = setInterval(sampleSpeed, 3000);
      window.addEventListener('resize', () => { buildIcons(); updateEarthBg(); });
      $('wxUnitBtn').onclick = e => { e.stopPropagation(); tempUnit = tempUnit === 'C' ? 'F' : 'C'; paintTemp(); };

      const updClks = () => {
        const n = new Date(), d = p2(n.getDate()), mo = p2(n.getMonth() + 1), y = n.getFullYear(), hm = `${p2(n.getHours())}:${p2(n.getMinutes())}:${p2(n.getSeconds())}`;
        if ($('wxTime')) $('wxTime').textContent = `${d}/${mo}/${y} ${hm}`;
        if ($('winClkTime')) $('winClkTime').textContent = hm;
        if ($('winClkDate')) $('winClkDate').textContent = `${d}/${mo}/${y}`;
      };
      updClks(); if (!clkTimer) clkTimer = setInterval(updClks, 1000);

      const paintBat = (lv, chg) => {
        const pct = Math.max(5, Math.min(100, Math.round(lv * 100))), f = $('msBatFill');
        if (f) { f.style.width = pct + '%'; f.style.background = pct <= 20 ? '#ef4444' : '#16a34a'; }
        if ($('msBatPct')) $('msBatPct').textContent = `${pct}%${chg ? '⚡' : ''}`;
      };
      if (navigator.getBattery) navigator.getBattery().then(b => { const u = () => paintBat(b.level, b.charging); u(); b.addEventListener('levelchange', u); b.addEventListener('chargingchange', u); }).catch(() => paintBat(0.85, false));
      else paintBat(0.85, false);

      $('w12HardRefBtn').onclick = hardRefreshApp;
      $('w12OpenWifiBtn').onclick = () => {
        if (/Android/i.test(navigator.userAgent || '')) location.href = 'intent:#Intent;action=android.settings.WIFI_SETTINGS;end';
        else logMsg('Buka pengaturan Wi-Fi melalui bar status HP Anda.');
      };
      $('msFilePick').onchange = e => renderPickedFiles(e.target.files);
      $('msDirPick').onchange = e => renderPickedFiles(e.target.files);
      $('msExtOpenBtn').onclick = () => curExtKey && launchNativeExt(curExtKey);
      $('winMinBtn').onclick = hideWin; $('winCloseBtn').onclick = hideWin;
      $('winHomeBtn').onclick = () => { closePopups(); hideWin(); };
      $('winActivePill').onclick = () => activeWinId && window.openMobWin(activeWinId);
      $('winMaxBtn').onclick = () => { winMax = !winMax; $('winApp').classList.toggle('max', winMax); };
      $('winStartBtn').onclick = e => { e.stopPropagation(); const o = !startOpen; closePopups(); startOpen = o; $('winStartMenu').classList.toggle('open', o); $('winStartBtn').classList.toggle('act', o); };
      $('msNetBtn').onclick = e => { e.stopPropagation(); const o = !netOpen; closePopups(); netOpen = o; $('winNetPop').classList.toggle('open', o); };
      $('winClkBtn').onclick = e => {
        e.stopPropagation(); const o = !calOpen; closePopups(); calOpen = o;
        if (o) renderCalendar();
        $('winCalPop').classList.toggle('open', o); $('winClkBtn').classList.toggle('act', o);
      };
      $('msBellBtn').onclick = e => { e.stopPropagation(); const o = !notifOpen; closePopups(); notifOpen = o; $('winNotifPop').classList.toggle('open', o); $('msBellDot').style.display = 'none'; };
      document.addEventListener('pointerdown', e => {
        if (!startOpen && !notifOpen && !netOpen && !calOpen) return;
        if (!e.target.closest('#winStartMenu,#winStartBtn,#winNetPop,#msNetBtn,#winNotifPop,#msBellBtn,#winCalPop,#winClkBtn')) closePopups();
      }, true);
      $('msSyncBtn').onclick = executeInPlaceSync;
      $('msCallPhoto').onchange = e => compressImg(e.target, 'msCallPrev', d => { photoCall = d; });
      $('msKppPhoto').onchange = e => compressImg(e.target, 'msKppPrev', d => { photoKpp = d; });
      $('msCallSave').onclick = async () => {
        const out = $('msCallOut').value.trim(); if (!out) return logMsg('Nama Outlet wajib diisi');
        const rec = { local_id:'C'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:$('msCallType').value, outlet_name:out, brand:$('msCallBrand').value.trim(), qty_pack:Number($('msCallQty').value||0), note:$('msCallNote').value.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoCall, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msCallOut','msCallBrand','msCallQty','msCallNote','msCallPhoto'].forEach(i => $(i).value = ''); photoCall = ''; $('msCallPrev').style.display = 'none';
        logMsg('Callsheet tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerf();
      };
      $('msKppSave').onclick = async () => {
        const out = $('msKppOut').value.trim(); if (!out) return logMsg('ID/Nama Outlet KPP wajib diisi');
        const chk = [$('msKppSign').checked?'Signage:OK':'Signage:NO', $('msKppDisp').checked?'Display:OK':'Display:NO', $('msKppStk').checked?'Stok:OK':'Stok:NO'].join(', ');
        const rec = { local_id:'K'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:'KPP', outlet_name:out, brand:$('msKppStat').value, qty_pack:0, note:`[${chk}] ${$('msKppNote').value.trim()}`.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoKpp, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msKppOut','msKppNote','msKppPhoto'].forEach(i => $(i).value = ''); $('msKppSign').checked = $('msKppDisp').checked = $('msKppStk').checked = false; photoKpp = ''; $('msKppPrev').style.display = 'none';
        logMsg('KPP Inspection tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerf();
      };
      $('msStkRefBtn').onclick = () => loadStock(true); $('msStkSearch').oninput = renderStock;
      $('msGpsRefBtn').onclick = () => { window.startLiveGpsTracking?.(true); updateMap(); updateEarthBg(); updateWeather(true); logMsg('Memperbarui GPS...'); };
      $('msGpsExtBtn').onclick = () => { const { lat, lng, has } = getCoords(); if (!has) return logMsg('GPS belum aktif'); window.open(`https://maps.google.com/?q=${lat},${lng}`, '_blank'); };
      const doLogout = () => { if (!confirm('Sign out dari akun ini?')) return; localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload(); };
      $('msLogoutBtn').onclick = doLogout; $('winSmPower').onclick = doLogout; $('winSmRailOut').onclick = doLogout;
      const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      c?.addEventListener?.('change', () => { updateNetIcon(); sampleSpeed(); });
      window.addEventListener('online', () => { updateNetIcon(); executeInPlaceSync(); });
      window.addEventListener('offline', updateNetIcon);
      if (!mapTimer) mapTimer = setInterval(() => { if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap(); }, 2500);
    }
    const nm = curUser.name || curUser.nik || '-', wh = curUser.wh || '-', reg = curUser.region || '-';
    $('msWhLbl').textContent = wh; $('msHomeName').textContent = nm; $('msHomeNik').textContent = curUser.nik || '-'; $('msHomeWh').textContent = wh;
    $('msHomeAva').innerHTML = curUser.profileUrl ? `<img src="${esc(curUser.profileUrl)}" alt="">` : esc(String(nm).trim().charAt(0).toUpperCase() || '?');
    $('msUserDetail').innerHTML = `<b>NIK:</b> ${esc(curUser.nik||'-')}<br><b>Nama:</b> ${esc(nm)}<br><b>Jabatan:</b> ${esc(curUser.position||'-')}<br><b>Region:</b> ${esc(reg)}<br><b>Warehouse:</b> ${esc(wh)}<br><b>Device:</b> ${esc(window.state?.deviceId||'-')}`;
    try { stockCache = JSON.parse(localStorage.getItem(K_STOCK) || '[]'); } catch { stockCache = []; }
    fillBrands(); renderStock(); renderHistory(); renderPerf();
  };
})();