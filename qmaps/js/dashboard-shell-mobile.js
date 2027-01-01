// QMAPS MOBILE SHELL - Consistent z=5 Globe + Ultra-Glass Calendar + Fixed Greeting Time
(function () {
  window.__QMAPS_MOBILE_SHELL_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const API_INPUT = `${API_BASE}/api/mobile/input`, API_STOCK = `${API_BASE}/api/dep_stock_status`, API_PROD = `${API_BASE}/api/product_detail`;
  const K_USER = 'qmaps_logged_user', K_TOK = 'qmaps_session_token', K_DRAFTS = 'qm_mob_drafts', K_STOCK = 'qm_mob_stock_cache', K_LAY = 'qm_mob_desk_layout_v5', K_UPD = 'qm_mob_last_check';
  const QMAPS_VER = '2027.01.01 (Build 0405)';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const p2 = n => String(n).padStart(2, '0');
  const todayWita = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  const nowWita = () => new Date(Date.now() + 8 * 36e5).toISOString().replace('T', ' ').slice(0, 19);
  const fmtB = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';
  const authH = () => ({ 'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem(K_TOK) || 'QMAPS_SYNC_2027'}` });
  const rawFetch = window.fetch.bind(window);
  const DAYS_EN = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MONS_EN = ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];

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
    { id:'user',      name:'User Info',      short:'User',      bg:'linear-gradient(135deg,#38bdf8,#2563eb)', d:'M12 12a4 4 0 100-8 4 4 0 000 8z M4 20a8 8 0 0116 0' }
  ];
  const UPD_APP = { id:'update', name:'Q-Maps Update', short:'Update', bg:'linear-gradient(135deg,#0ea5e9,#0284c7)', d:'M4 12a8 8 0 0113.66-5.66L20 8M20 4v4h-4M20 12a8 8 0 01-13.66 5.66L4 16M4 20v-4h4' };

  const DEF_CELL = { outlook:[0,0], program:[1,0], user:[2,0], callsheet:[3,0], darwinbox:[4,0], maps:[0,1], home:[4,1], kpp:[0,2], files:[4,2], gmail:[0,3], whatsapp:[4,3] };
  const COLS = 5, PAD_X = 8, PAD_Y = 12, ROW_H = 74, G_COLS = 3, G_ROWS = 2, DEF_G = [1, 1];
  const loadLayout = () => {
    try { const v = JSON.parse(localStorage.getItem(K_LAY) || '{}'); return { hidden: Array.isArray(v.hidden) ? v.hidden : ['gmail','whatsapp'], cell: v.cell && typeof v.cell === 'object' ? v.cell : {}, greet: Array.isArray(v.greet) ? v.greet : DEF_G, logoY: Number.isFinite(v.logoY) ? v.logoY : null }; }
    catch { return { hidden:['gmail','whatsapp'], cell:{}, greet:DEF_G, logoY:null }; }
  };
  const saveLayout = () => { try { localStorage.setItem(K_LAY, JSON.stringify(deskLayout)); } catch {} };
  let deskLayout = loadLayout();
  let isMounted = false, curUser = null, photoCall = '', photoKpp = '', stockCache = [], pickedFiles = [], mapTimer = null, clkTimer = null, earthTimer = null, spdTimer = null, cometTimer = null, auroraTimer = null;
  let activeTasks = 0, fetchHooked = false, startOpen = false, notifOpen = false, calOpen = false, winMax = false, curExtKey = '', activeWinId = '';
  let lastEarthKey = '', liveSpeed = '', earthEnd = { x:0, y:0 }, introPlayed = false, bootFxStarted = false;
  const notifs = [];
  const SAT_DELAY = -(Math.random() * 60).toFixed(2) + 's';

  if (typeof window.showToast === 'function' && !window.showToast.__qmNoWelcome) {
    const _origToast = window.showToast;
    const _wrapToast = (msg, type) => { if (/^\s*selamat\s+datang/i.test(String(msg || ''))) return; return _origToast(msg, type); };
    _wrapToast.__qmNoWelcome = true;
    window.showToast = _wrapToast;
  }

  const logMsg = m => {
    notifs.unshift({ t: String(m || ''), time: new Date().toTimeString().slice(0, 5) });
    if (notifs.length > 8) notifs.pop();
    if ($('msBellDot')) $('msBellDot').style.display = 'block';
    renderNotifs();
  };

  const SAT_SVG = `<svg viewBox="0 0 64 40" width="14" height="9" aria-hidden="true"><g stroke="#0f172a" stroke-width=".6"><polygon points="2,11 22,17 19,26 0,20" fill="#1e3a8a"/><line x1="6" y1="12.5" x2="4" y2="21" stroke="#60a5fa"/><line x1="12" y1="14.2" x2="10" y2="23" stroke="#60a5fa"/><line x1="17" y1="15.8" x2="15" y2="24.5" stroke="#60a5fa"/><polygon points="41,22 61,28 58,36 38,30" fill="#1e3a8a"/><line x1="46" y1="23.5" x2="44" y2="31.5" stroke="#60a5fa"/><line x1="51" y1="25" x2="49" y2="33" stroke="#60a5fa"/><line x1="56" y1="26.5" x2="54" y2="34.5" stroke="#60a5fa"/></g><g transform="rotate(-24 32 20)"><rect x="21" y="15" width="22" height="10" rx="2.5" fill="#e2e8f0" stroke="#475569" stroke-width=".7"/><rect x="21" y="15" width="8" height="10" rx="1.5" fill="#94a3b8"/><ellipse cx="43" cy="20" rx="2.2" ry="5" fill="#f8fafc" stroke="#475569" stroke-width=".6"/><line x1="33" y1="15" x2="33" y2="9" stroke="#e2e8f0" stroke-width=".9"/><circle cx="33" cy="8.5" r="1.4" fill="#f8fafc"/></g></svg>`;
  const UPD_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 0113.66-5.66L20 8M20 4v4h-4M20 12a8 8 0 01-13.66 5.66L4 16M4 20v-4h4"/></svg>`;
  const WIN_LOGO_SVG = `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.2"/><rect x="13" y="3" width="8" height="8" rx="1.2"/><rect x="3" y="13" width="8" height="8" rx="1.2"/><rect x="13" y="13" width="8" height="8" rx="1.2"/></svg>`;

  const glassCalSvg = (mon, day) => `<svg class="w12-cal-svg" viewBox="0 0 120 126" aria-hidden="true">
    <defs>
      <linearGradient id="gcHead" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f87171" stop-opacity=".44"/><stop offset="50%" stop-color="#b91c1c" stop-opacity=".36"/><stop offset="100%" stop-color="#7f1d1d" stop-opacity=".32"/></linearGradient>
      <linearGradient id="gcBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="rgba(56,189,248,.10)"/><stop offset="55%" stop-color="rgba(8,22,42,.18)"/><stop offset="100%" stop-color="rgba(37,99,235,.16)"/></linearGradient>
      <linearGradient id="gcRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff" stop-opacity=".75"/><stop offset="32%" stop-color="#38bdf8" stop-opacity=".62"/><stop offset="72%" stop-color="#60a5fa" stop-opacity=".36"/><stop offset="100%" stop-color="#3b82f6" stop-opacity=".82"/></linearGradient>
      <linearGradient id="gcRing" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f1f5f9" stop-opacity=".75"/><stop offset="50%" stop-color="#94a3b8" stop-opacity=".30"/><stop offset="100%" stop-color="#e2e8f0" stop-opacity=".65"/></linearGradient>
      <linearGradient id="gcGloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".28"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <clipPath id="gcClip"><rect x="10" y="16" width="100" height="98" rx="19"/></clipPath>
    </defs>
    <g clip-path="url(#gcClip)">
      <rect x="10" y="16" width="100" height="98" fill="url(#gcBody)"/>
      <rect x="10" y="16" width="100" height="32" fill="url(#gcHead)"/>
      <ellipse cx="32" cy="18" rx="44" ry="18" fill="url(#gcGloss)"/>
      <line x1="10" y1="48" x2="110" y2="48" stroke="rgba(255,255,255,.22)" stroke-width="1"/>
    </g>
    <rect x="10" y="16" width="100" height="98" rx="19" fill="none" stroke="url(#gcRim)" stroke-width="2"/>
    <circle cx="35" cy="24" r="4.6" fill="rgba(9,21,38,.45)" stroke="rgba(252,165,165,.55)" stroke-width="1"/>
    <circle cx="85" cy="24" r="4.6" fill="rgba(9,21,38,.45)" stroke="rgba(252,165,165,.55)" stroke-width="1"/>
    <rect x="31.5" y="4" width="7" height="22" rx="3.5" fill="url(#gcRing)" stroke="rgba(255,255,255,.55)" stroke-width=".8"/>
    <rect x="81.5" y="4" width="7" height="22" rx="3.5" fill="url(#gcRing)" stroke="rgba(255,255,255,.55)" stroke-width=".8"/>
    <text x="60" y="38.5" text-anchor="middle" fill="#fff" font-size="13.5" font-weight="800" letter-spacing="1.4" font-family="system-ui,-apple-system,sans-serif" style="filter:drop-shadow(0 1px 3px rgba(0,0,0,.85))">${esc(mon)}</text>
    <text x="60" y="96" text-anchor="middle" fill="#f0f9ff" font-size="50" font-weight="800" font-family="system-ui,-apple-system,sans-serif" style="filter:drop-shadow(0 2px 6px rgba(0,0,0,.85))">${esc(day)}</text>
  </svg>`;

  const CSS = `
  @keyframes msSpin{to{transform:rotate(360deg)}}
  @keyframes msPulse{0%{transform:scale(1);opacity:.78}100%{transform:scale(3.1);opacity:0}}
  @keyframes msPinFadeIn{0%{opacity:0;transform:scale(.45)}100%{opacity:1;transform:scale(1)}}
  @keyframes msTwinkle{0%,100%{opacity:.4}50%{opacity:.9}}
  @keyframes msEarthSoftZoom{0%{transform:scale(.9);opacity:0}22%{opacity:.65}62%{transform:scale(1.03);opacity:1}100%{transform:scale(1);opacity:1}}
  @keyframes msLogoReveal{0%{opacity:0;filter:blur(14px) drop-shadow(0 0 6px rgba(56,189,248,.18));transform:scale(.97)}45%{opacity:.68;filter:blur(3.5px) drop-shadow(0 0 22px rgba(56,189,248,.48));transform:scale(1.01)}100%{opacity:.95;filter:blur(0) drop-shadow(0 0 26px rgba(56,189,248,.52));transform:scale(1)}}
  @keyframes msStarGlint{0%{opacity:0;transform:translate(-50%,-50%) scale(0) rotate(0deg)}30%{opacity:1;transform:translate(-50%,-50%) scale(1.25) rotate(24deg)}60%{opacity:.88;transform:translate(-50%,-50%) scale(.9) rotate(46deg)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.7) rotate(70deg)}}
  @keyframes msIconInRL{0%{opacity:0;transform:translateX(14px);filter:brightness(.45)}100%{opacity:1;transform:translateX(0);filter:brightness(1)}}
  @keyframes msWinShock{0%{opacity:0;transform:scale(.45)}18%{opacity:.95;transform:scale(1.08)}58%{opacity:.5;transform:scale(1.68)}100%{opacity:0;transform:scale(2.15)}}
  @keyframes msWinComet{0%{opacity:0;transform:rotate(0deg)}10%{opacity:1}80%{opacity:.95}100%{opacity:0;transform:rotate(720deg)}}
  @keyframes msSatOrbit{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
  @keyframes msSatCounter{from{transform:translate(-50%,-50%) rotate(0deg)}to{transform:translate(-50%,-50%) rotate(-360deg)}}
  @keyframes msAuroraFlow{0%,100%{transform:translateX(-8%) skewX(-18deg) scaleY(.92);opacity:.38}50%{transform:translateX(8%) skewX(-12deg) scaleY(1.16);opacity:.68}}
  .ms-spin{animation:msSpin .75s linear infinite}
  #mobShell{position:fixed;inset:0;display:flex;flex-direction:column;background:radial-gradient(ellipse at 55% 40%,#071428 0%,#030712 65%,#010206 100%);color:#eef2ff;font-family:'Courier New',Courier,monospace;z-index:50;overflow:hidden}
  #mobShell *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .w12-bg{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden}
  .w12-stars{position:absolute;inset:0;animation:msTwinkle 6s ease-in-out infinite;background-image:radial-gradient(1.2px 1.2px at 12% 14%,#fff,transparent),radial-gradient(1px 1px at 26% 24%,#bae6fd,transparent),radial-gradient(1.5px 1.5px at 41% 10%,#fff,transparent),radial-gradient(1px 1px at 58% 22%,#e0f2fe,transparent),radial-gradient(1.3px 1.3px at 72% 14%,#fff,transparent),radial-gradient(1px 1px at 86% 28%,#bae6fd,transparent),radial-gradient(1.4px 1.4px at 18% 39%,#fff,transparent),radial-gradient(1px 1px at 82% 40%,#e0f2fe,transparent),radial-gradient(1.2px 1.2px at 48% 36%,#fff,transparent),radial-gradient(1px 1px at 92% 16%,#fff,transparent)}
  .w12-aurora{position:absolute;left:-18%;right:-18%;top:10%;height:125px;border-radius:50%;filter:blur(18px);background:radial-gradient(ellipse at 32% 55%,rgba(16,185,129,.52) 0%,rgba(56,189,248,.42) 38%,rgba(139,92,246,.32) 66%,transparent 100%);opacity:.48;animation:msAuroraFlow 14s ease-in-out infinite;pointer-events:none;z-index:1;transition:top 3s ease,background 2s ease}
  .w12-comet{position:absolute;width:44px;height:1.3px;border-radius:99px;background:linear-gradient(90deg,rgba(255,255,255,.95),rgba(186,230,253,.45),transparent);box-shadow:0 0 6px rgba(186,230,253,.75);opacity:0;z-index:1;pointer-events:none}
  .w12-sun{position:absolute;width:13px;height:13px;border-radius:50%;margin:-6.5px 0 0 -6.5px;background:radial-gradient(circle,rgba(255,253,242,.98) 0%,rgba(253,224,71,.82) 50%,rgba(245,158,11,0) 100%);box-shadow:0 0 14px 4px rgba(254,240,138,.48),0 0 34px 11px rgba(245,158,11,.22);opacity:.78;display:none;z-index:1}
  .w12-moon{position:absolute;width:14px;height:14px;border-radius:50%;margin:-7px 0 0 -7px;display:none;z-index:1;overflow:hidden;background:radial-gradient(circle at 28% 36%,rgba(255,255,255,.96) 0%,rgba(218,223,230,.9) 28%,rgba(130,138,148,.78) 54%,rgba(30,36,44,.92) 78%,rgba(9,12,17,.98) 100%);box-shadow:0 0 9px 1px rgba(226,232,240,.32),inset -3px -1px 4px rgba(2,6,23,.95),inset 1.5px 1px 2.5px rgba(255,255,255,.45)}
  .w12-moon::before{content:"";position:absolute;inset:0;border-radius:50%;opacity:.68;background-image:radial-gradient(circle at 38% 30%,rgba(71,85,105,.82) 0 16%,transparent 18%),radial-gradient(circle at 52% 58%,rgba(51,65,85,.78) 0 18%,transparent 21%),radial-gradient(circle at 24% 62%,rgba(100,116,139,.62) 0 11%,transparent 13%),radial-gradient(circle at 66% 32%,rgba(30,41,59,.88) 0 15%,transparent 18%),radial-gradient(circle at 42% 45%,rgba(241,245,249,.65) 0 4%,transparent 6%)}
  .w12-glow{position:absolute;inset:0;background:radial-gradient(circle at 22% 76%,rgba(56,189,248,.16),transparent 52%)}
  .w12-earth-wrap{position:absolute;left:-24%;bottom:-14%;width:118vw;max-width:450px;aspect-ratio:1/1;transform-origin:50% 50%;will-change:transform,opacity;z-index:1;opacity:0}
  #mobShell.boot-go .w12-earth-wrap{animation:msEarthSoftZoom 2.8s cubic-bezier(.16,.84,.24,1) 0s forwards}
  .w12-earth-atmo{position:absolute;inset:-18px;border-radius:50%;background:radial-gradient(circle,transparent 58%,rgba(56,189,248,.22) 67%,rgba(96,165,250,.36) 71%,rgba(29,78,216,.14) 78%,transparent 86%);filter:blur(12px);pointer-events:none}
  .w12-earth{position:absolute;inset:0;border-radius:50%;overflow:hidden;border:none;box-shadow:0 0 38px rgba(56,189,248,.42),0 0 92px rgba(37,99,235,.32),inset 0 22px 48px -6px rgba(186,230,253,.32),inset -28px -32px 68px rgba(2,6,23,.92);background:#041022}
  .w12-earth-grid{position:absolute;display:grid;grid-template-columns:repeat(3,256px);grid-template-rows:repeat(3,256px);width:768px;height:768px;will-change:transform}
  .w12-earth-grid img{width:256px;height:256px;display:block;filter:brightness(.8) contrast(1.22) saturate(1.16) hue-rotate(-6deg)}
  .w12-earth-shade{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 46% 36%,rgba(186,230,253,.14) 0%,rgba(29,78,216,.16) 36%,rgba(2,8,23,.62) 72%,rgba(1,4,12,.94) 98%);pointer-events:none}
  .w12-earth-rim{position:absolute;inset:-2px;border-radius:50%;background:radial-gradient(circle at 48% 36%,transparent 60%,rgba(125,211,252,.22) 70%,rgba(56,189,248,.38) 73%,rgba(15,23,42,.95) 77%);filter:blur(4px);pointer-events:none}
  .w12-earth-pin{position:absolute;left:48%;top:38%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:#1a73e8;border:2px solid #fff;box-shadow:0 0 10px rgba(66,133,244,.95),0 0 22px rgba(26,115,232,.75);opacity:0;pointer-events:none}
  #mobShell.boot-go .w12-earth-pin{animation:msPinFadeIn .9s ease 2.6s forwards}
  .w12-earth-pin::after{content:"";position:absolute;inset:-4px;border-radius:50%;background:rgba(66,133,244,.42);border:1px solid rgba(138,180,248,.85)}
  #mobShell.boot-go .w12-earth-pin::after{animation:msPulse 2.2s ease-out 3.1s infinite}
  .w12-sat-orbit{position:absolute;inset:-14px;border-radius:50%;animation:msSatOrbit 60s linear infinite;animation-delay:var(--sat-delay,0s);pointer-events:none}
  .w12-sat{position:absolute;top:0;left:50%;width:14px;height:9px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 0 3px rgba(186,230,253,.8));animation:msSatCounter 60s linear infinite;animation-delay:var(--sat-delay,0s)}
  .w12-logo-wrap{position:absolute;left:50%;top:41%;width:78%;max-width:300px;transform:translate(-50%,-50%);z-index:3;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;transition:top .18s ease,transform .15s}
  .w12-logo-wrap.dragging{z-index:120!important;transition:none!important;transform:translate(-50%,-50%) scale(1.04);filter:drop-shadow(0 0 14px rgba(56,189,248,.65))}
  .w12-logo{display:block;width:100%;height:auto;object-fit:contain;pointer-events:none;opacity:0}
  #mobShell.boot-go .w12-logo{animation:msLogoReveal 2.4s cubic-bezier(.16,.84,.24,1) 0s forwards}
  .w12-s-glint{position:absolute;left:91%;top:28%;width:28px;height:28px;pointer-events:none;opacity:0}
  #mobShell.boot-go .w12-s-glint{animation:msStarGlint 1.1s ease-out 2.15s 1 forwards}
  .w12-s-glint::before,.w12-s-glint::after{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:99px;background:linear-gradient(90deg,transparent,#fff,transparent);box-shadow:0 0 8px #fff,0 0 16px #7dd3fc}
  .w12-s-glint::before{width:28px;height:1.8px}.w12-s-glint::after{width:1.8px;height:28px;background:linear-gradient(180deg,transparent,#fff,transparent)}
  .w12-desk{position:relative;z-index:2;flex:1;overflow:hidden;touch-action:none}
  .w12-icons{position:absolute;inset:0;z-index:2}
  .w12-ptr{position:fixed;left:50%;top:-62px;transform:translateX(-50%);width:42px;height:42px;border-radius:50%;background:transparent;border:none;display:flex;align-items:center;justify-content:center;z-index:130;pointer-events:none;transition:top .18s ease}
  .w12-ptr.on{top:18px}
  .w12-ptr-comet{position:absolute;inset:-2px;border-radius:50%;padding:2px;background:conic-gradient(from 0deg,transparent 0deg,transparent 240deg,rgba(56,189,248,.3) 290deg,rgba(186,230,253,.92) 344deg,#fff 360deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;filter:drop-shadow(0 0 6px rgba(125,211,252,.9));animation:msSpin .85s linear infinite}
  .w12-ptr svg{position:relative;z-index:1;width:19px;height:19px;fill:#fff;filter:drop-shadow(0 0 8px rgba(56,189,248,.92))}
  .w12-greet{position:absolute;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;padding:2px 6px;background:transparent;border:none;color:#f8fafc;cursor:pointer;touch-action:none;user-select:none;text-align:center;transition:left .18s ease,top .18s ease,transform .15s;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
  .w12-greet.dragging{z-index:120!important;transition:none!important;transform:scale(1.05);filter:drop-shadow(0 0 10px rgba(56,189,248,.6))}
  .w12-greet-hi{font-size:9px;font-weight:700;color:#bae6fd;letter-spacing:.16em;text-transform:uppercase;text-shadow:0 1px 6px rgba(0,0,0,.95);line-height:1.1}
  .w12-greet-nm{font-size:12px;font-weight:800;color:#fff;letter-spacing:.05em;text-transform:uppercase;max-width:100%;line-height:1.15;text-shadow:0 2px 10px rgba(0,0,0,.95),0 0 12px rgba(56,189,248,.32);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}
  .w12-cal-svg{width:54px;height:56px;margin:5px 0 2px;display:block;filter:drop-shadow(0 4px 10px rgba(0,0,0,.38)) drop-shadow(0 0 8px rgba(56,189,248,.28))}
  .w12-greet-day{font-size:9.5px;font-weight:800;color:#7dd3fc;letter-spacing:.22em;text-transform:uppercase;text-shadow:0 0 8px rgba(56,189,248,.55),0 1px 4px rgba(0,0,0,.95);line-height:1.1}
  .w12-ico{position:relative;background:transparent;border:1px solid transparent;border-radius:8px;padding:4px 1px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;color:#f1f5f9;font-family:inherit;transition:left .18s ease,top .18s ease,background .15s,transform .12s;user-select:none;-webkit-user-select:none;width:64px}
  .w12-desk .w12-ico{position:absolute;touch-action:none}
  .w12-desk .w12-ico.intro-rl{opacity:0}
  #mobShell.boot-go .w12-desk .w12-ico.intro-rl{animation:msIconInRL .55s cubic-bezier(.16,.84,.24,1) forwards}
  .w12-ico.dragging{z-index:120!important;transition:none!important;transform:scale(1.12);opacity:.92;background:rgba(56,189,248,.22);border-color:rgba(125,211,252,.6);box-shadow:0 12px 28px rgba(0,0,0,.55)}
  .w12-ico:active,.w12-ico:hover{background:rgba(56,189,248,.18);border-color:rgba(125,211,252,.38)}
  .w12-ico-b{width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 14px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.35);pointer-events:none}
  .w12-ico-b.uava{border-radius:50%;padding:2px;background:linear-gradient(135deg,#38bdf8,#2563eb);box-shadow:0 0 12px rgba(56,189,248,.45)}
  .w12-ico-b.uava img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;border:1.5px solid #0b162c}
  .w12-ico-b.uava b{width:100%;height:100%;border-radius:50%;background:#0f172a;display:flex;align-items:center;justify-content:center;color:#7dd3fc;font-size:15px;border:1.5px solid #0b162c}
  .w12-ico-b svg{width:18px;height:18px;stroke:#fff;fill:none;stroke-width:2}
  .w12-ico span.lbl{font-size:7.8px;font-weight:700;text-align:center;text-shadow:0 1px 4px rgba(0,0,0,.95);line-height:1.1;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  .w12-drop-hint{position:fixed;left:50%;bottom:calc(64px + env(safe-area-inset-bottom));transform:translateX(-50%);padding:5px 12px;border-radius:99px;background:rgba(2,132,199,.92);border:1px solid #bae6fd;color:#fff;font-size:9.5px;font-weight:700;z-index:115;pointer-events:none;display:none;white-space:nowrap}
  .w12-drop-hint.on{display:block}
  .w12-win{position:fixed;left:8px;right:8px;top:max(10px,env(safe-area-inset-top));bottom:62px;max-width:560px;margin:0 auto;display:flex;flex-direction:column;border-radius:12px;background:rgba(9,13,28,.88);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);border:1px solid rgba(186,230,253,.28);box-shadow:0 20px 50px rgba(0,0,0,.72);z-index:60;overflow:hidden}
  .w12-win.closed{display:none!important}
  .w12-win.max{left:0;right:0;top:0;bottom:54px;border-radius:0;border-left:none;border-right:none;max-width:none}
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
  .ms-map img{width:100%;height:100%;object-fit:cover;display:block}
  .ms-pin{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#1a73e8;border:2px solid #fff;box-shadow:0 0 12px rgba(66,133,244,.95)}
  .ms-pin::after{content:"";position:absolute;inset:-6px;border-radius:50%;background:rgba(66,133,244,.38);animation:msPulse 2s ease-out infinite}
  .wu-hero{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 4px 16px;border-bottom:1px solid rgba(148,163,184,.18);margin-bottom:14px}
  .wu-hero-l{display:flex;align-items:center;gap:12px;min-width:0}
  .wu-ico-wrap{position:relative;width:44px;height:44px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:#38bdf8}
  .wu-ico-wrap svg{width:40px;height:40px}
  .wu-badge{position:absolute;right:0;bottom:0;width:18px;height:18px;border-radius:50%;background:#16a34a;border:2px solid #090d1c;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:900}
  .wu-badge.wait{background:#f59e0b}
  .wu-stat b{display:block;font-size:13.5px;color:#fff;font-family:system-ui,-apple-system,sans-serif;line-height:1.2}
  .wu-stat small{display:block;font-size:9.5px;color:#94a3b8;font-family:system-ui,-apple-system,sans-serif;margin-top:2px}
  .wu-btn{padding:8px 12px;border-radius:6px;border:none;background:#0284c7;color:#fff;font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap;font-family:system-ui,-apple-system,sans-serif;flex-shrink:0}
  .wu-btn:hover{background:#0369a1}.wu-btn:disabled{opacity:.65;cursor:wait}
  .wu-sec-t{font-size:10.5px;font-weight:700;color:#e2e8f0;margin:0 0 8px;font-family:system-ui,-apple-system,sans-serif}
  .wu-card{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid rgba(148,163,184,.18);margin-bottom:7px;font-family:system-ui,-apple-system,sans-serif;cursor:default}
  .wu-card.clk{cursor:pointer}.wu-card.clk:hover{background:rgba(56,189,248,.12);border-color:rgba(125,211,252,.35)}
  .wu-card-l{display:flex;align-items:center;gap:10px;min-width:0}
  .wu-card-ic{width:22px;height:22px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:#7dd3fc}
  .wu-card-ic svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.9}
  .wu-card-tx b{display:block;font-size:11px;color:#f8fafc;font-weight:600}.wu-card-tx small{display:block;font-size:9px;color:#94a3b8;margin-top:1px}
  .wu-val{font-size:10px;font-weight:700;color:#bae6fd;text-align:right;white-space:nowrap}
  .wu-subpanel{display:none;padding:9px 12px;border-radius:8px;background:rgba(2,6,23,.58);border:1px solid rgba(147,197,253,.18);margin:-3px 0 8px;font-size:9.5px;color:#cbd5e1;font-family:system-ui,-apple-system,sans-serif;line-height:1.55}
  .wu-subpanel.on{display:block}
  .w10-upd-ic{width:22px;height:22px;border-radius:50%;background:linear-gradient(135deg,#38bdf8,#0284c7);display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;box-shadow:0 0 8px rgba(56,189,248,.45)}
  .w10-upd-ic svg{width:13px;height:13px}
  .w11-tb{position:fixed;left:8px;right:8px;bottom:max(6px,env(safe-area-inset-bottom));height:46px;padding:0 7px;border-radius:14px;background:rgba(255,255,255,.01);backdrop-filter:blur(8px) saturate(120%);-webkit-backdrop-filter:blur(8px) saturate(120%);border:1px solid rgba(255,255,255,.1);box-shadow:0 6px 20px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.09);display:flex;align-items:center;justify-content:space-between;gap:4px;z-index:90}
  .w11-tb-left{display:flex;align-items:center;gap:4px;min-width:0}
  .w11-tb-right{display:flex;align-items:center;gap:6px;flex-shrink:0}
  .w11-tb-btn{position:relative;width:32px;height:32px;border-radius:8px;border:none;background:transparent;color:#f1f5f9;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:background .15s,transform .15s}
  .w11-tb-btn:hover,.w11-tb-btn:active,.w11-tb-btn.act{background:rgba(255,255,255,.12)}
  .w11-tb-btn.act::after{content:"";position:absolute;bottom:2px;width:12px;height:2.5px;border-radius:99px;background:#38bdf8}
  .w11-tb-btn.start{overflow:visible}
  .w11-tb-btn.start svg{position:relative;z-index:2;width:18px;height:18px;fill:#fff;filter:drop-shadow(0 0 6px rgba(96,165,250,.75))}
  .w11-tb-btn.start.drop-target{background:rgba(56,189,248,.48);border:1.5px solid #bae6fd;transform:scale(1.22);box-shadow:0 0 18px rgba(56,189,248,.85)}
  .w11-win-shock{position:absolute;inset:-4px;border-radius:50%;background:radial-gradient(circle,rgba(125,211,252,.85) 0%,rgba(56,189,248,.45) 45%,transparent 72%);opacity:0;pointer-events:none;z-index:0}
  #mobShell.boot-go .w11-win-shock{animation:msWinShock 1.6s cubic-bezier(.16,.84,.24,1) 0s forwards}
  .w11-win-comet{position:absolute;inset:-5px;border-radius:50%;padding:2px;background:conic-gradient(from 0deg,transparent 0deg,transparent 245deg,rgba(56,189,248,.28) 290deg,rgba(186,230,253,.88) 342deg,#fff 360deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:0;pointer-events:none;z-index:1;filter:drop-shadow(0 0 6px rgba(125,211,252,.9))}
  #mobShell.boot-go .w11-win-comet{animation:msWinComet 2.8s cubic-bezier(.35,.05,.25,1) .15s forwards}
  .w11-home-bg{border-radius:9px;background:linear-gradient(145deg,rgba(56,189,248,.28),rgba(37,99,235,.4));border:1px solid rgba(186,230,253,.38);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 0 12px rgba(56,189,248,.25);color:#fff}
  .w11-home-bg svg{width:16px;height:16px;stroke:#fff;fill:none;stroke-width:2.2}
  .w11-tb-open{display:none;align-items:center;gap:4px;height:30px;padding:0 7px;border-radius:8px;background:rgba(255,255,255,.1);border:1px solid rgba(186,230,253,.24);color:#fff;font-size:8.5px;font-weight:700;cursor:pointer;font-family:inherit;max-width:84px;white-space:nowrap;overflow:hidden;position:relative}
  .w11-tb-open.on{display:inline-flex}
  .w11-tb-open::after{content:"";position:absolute;left:22%;right:22%;bottom:1px;height:2px;border-radius:99px;background:#38bdf8}
  .w11-tb-open svg{width:12px;height:12px;stroke:#7dd3fc;fill:none;stroke-width:2.2;flex-shrink:0}
  .w11-tb-open span{overflow:hidden;text-overflow:ellipsis}
  .w11-tray-ico{position:relative;min-width:26px;height:29px;border-radius:6px;border:none;background:transparent;color:#f1f5f9;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0 2px;flex-shrink:0}
  .w11-tray-ico:hover{background:rgba(255,255,255,.12)}.w11-tray-ico svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:2.2}.w11-tray-ico.off{color:#fb7185}
  .w11-cell{display:flex;flex-direction:column;align-items:center;line-height:.98;font-family:system-ui,-apple-system,sans-serif}
  .w11-cell b{font-size:9.6px;font-weight:800;color:#fff}.w11-cell small{font-size:7px;color:#bae6fd;white-space:nowrap;font-variant-numeric:tabular-nums}
  .w11-bat{width:28px;height:13px;border:1.3px solid #e2e8f0;border-radius:3px;position:relative;overflow:hidden;background:rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}
  .w11-bat-fill{position:absolute;left:0;top:0;bottom:0;width:85%;background:#16a34a;transition:width .3s,background .3s}
  .w11-bat-txt{position:relative;z-index:2;font-size:7.6px;font-weight:800;color:#fff;font-family:system-ui,-apple-system,sans-serif;text-shadow:0 1px 2px rgba(0,0,0,.95);letter-spacing:-.04em}
  .w11-bat-cap{width:2px;height:6px;background:#e2e8f0;border-radius:0 1px 1px 0;margin-left:1px}
  .w11-tclk{text-align:right;line-height:1.12;font-size:7.6px;color:#e2e8f0;white-space:nowrap;font-variant-numeric:tabular-nums;padding:2px 4px;border-radius:6px;border:none;background:transparent;cursor:pointer;font-family:system-ui,-apple-system,sans-serif}
  .w11-tclk:hover,.w11-tclk.act{background:rgba(255,255,255,.12)}.w11-tclk b{display:block;font-size:9.4px;font-weight:700;color:#fff}
  .w11-tray{position:relative;width:28px;height:29px;border-radius:50%;border:none;background:transparent;color:#f1f5f9;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
  .w11-tray:hover{background:rgba(255,255,255,.12)}.w11-tray svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:2.2}
  .w11-sbadge{display:none;position:absolute;top:-2px;right:-3px;min-width:12px;height:12px;padding:0 2px;border-radius:99px;background:#f59e0b;color:#fff;font-size:7px;font-weight:900;align-items:center;justify-content:center}.w11-sbadge.on{display:inline-flex}
  .w10-sm{position:fixed;left:0;top:max(22px,env(safe-area-inset-top));bottom:calc(64px + env(safe-area-inset-bottom));width:50vw;min-width:196px;max-width:240px;border-radius:0 14px 14px 0;background:rgba(255,255,255,.01);backdrop-filter:blur(10px) saturate(125%);-webkit-backdrop-filter:blur(10px) saturate(125%);border:1px solid rgba(186,230,253,.11);border-left:none;box-shadow:8px 0 24px rgba(0,0,0,.22),inset -1px 0 0 rgba(255,255,255,.06);display:none;overflow:hidden;z-index:95}
  .w10-sm.open{display:flex}
  .w10-rail{width:38px;background:rgba(255,255,255,.01);border-right:1px solid rgba(255,255,255,.06);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:8px 0;flex-shrink:0}
  .w10-rbtn{width:30px;height:30px;border-radius:8px;border:none;background:transparent;color:#e2e8f0;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
  .w10-rbtn:hover{background:rgba(255,255,255,.12)}.w10-rbtn svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.1}
  .w10-rbtn.pwr{background:rgba(239,68,68,.52);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(252,165,165,.75);color:#fff;box-shadow:0 0 12px rgba(239,68,68,.58),inset 0 1px 0 rgba(255,255,255,.35)}
  .w10-rbtn.pwr:hover{background:rgba(239,68,68,.72)}
  .w10-uava{width:26px;height:26px;border-radius:50%;overflow:hidden;border:1.5px solid #60a5fa;background:rgba(15,23,42,.65);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:10px;color:#7dd3fc}
  .w10-uava img{width:100%;height:100%;object-fit:cover;display:block}
  .w10-main{flex:1;display:flex;flex-direction:column;padding:9px 7px;overflow-y:auto;scrollbar-width:none;gap:7px;min-width:0}
  .w10-main::-webkit-scrollbar{display:none}
  .w10-user-hd{border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:6px}
  .w10-user-hd b{display:block;font-size:9.5px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .w10-user-hd small{display:block;font-size:7px;color:#bae6fd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .w10-list{display:flex;flex-direction:column;gap:2px}
  .w10-row{display:flex;align-items:center;gap:7px;padding:5px;border-radius:7px;border:none;background:transparent;color:#f1f5f9;font-size:8.8px;font-weight:700;cursor:pointer;font-family:inherit;text-align:left;width:100%;min-width:0}
  .w10-row:hover{background:rgba(56,189,248,.16)}.w10-row span.nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .w10-ri{width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden}
  .w10-ri.uava{border-radius:50%;padding:1.5px;background:linear-gradient(135deg,#38bdf8,#2563eb)}.w10-ri.uava img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}
  .w10-ri svg{width:12px;height:12px;stroke:#fff;fill:none;stroke-width:2}
  .w10-pin-lbl{margin-left:auto;font-size:7px;padding:2px 5px;border-radius:99px;background:#0284c7;color:#fff;border:none;cursor:pointer;flex-shrink:0}
  .w10-signout{padding:7px 8px;border-radius:8px;border:1px solid rgba(252,165,165,.72);background:rgba(239,68,68,.52);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 0 14px rgba(239,68,68,.42),inset 0 1px 0 rgba(255,255,255,.32);color:#fff;font-size:9.5px;font-weight:700;cursor:pointer;font-family:inherit;text-shadow:0 1px 3px rgba(0,0,0,.45)}
  .w10-signout:hover{background:rgba(239,68,68,.72)}
  .w11-rec-it{font-size:8px;color:#f1f5f9;display:flex;justify-content:space-between;padding:4px 6px;border-radius:6px;background:rgba(255,255,255,.05)}
  .w12-cal{position:fixed;right:8px;bottom:calc(62px + env(safe-area-inset-bottom));width:min(252px,calc(100vw - 16px));padding:12px;border-radius:14px;background:rgba(15,23,48,.58);backdrop-filter:blur(26px) saturate(160%);-webkit-backdrop-filter:blur(26px) saturate(160%);border:1px solid rgba(255,255,255,.24);box-shadow:0 20px 48px rgba(0,0,0,.6);display:none;z-index:95;user-select:none}
  .w12-cal.open{display:block}
  .w12-cal-hd{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,.14)}
  .w12-cal-hd b{font-size:12px;color:#fff}.w12-cal-hd span{font-size:8.5px;color:#93c5fd}
  .w12-cal-g{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:9px;font-family:system-ui,-apple-system,sans-serif}
  .w12-cal-d{color:#93c5fd;font-weight:700;font-size:7.6px;padding-bottom:3px}.w12-cal-n{padding:4px 0;border-radius:6px;color:#e2e8f0}
  .w12-cal-n.now{background:#0284c7;color:#fff;font-weight:800;box-shadow:0 0 10px rgba(56,189,248,.6)}.w12-cal-n.dim{opacity:.28}
  .w12-pop{position:fixed;right:8px;bottom:calc(62px + env(safe-area-inset-bottom));width:min(260px,calc(100vw - 16px));padding:10px;border-radius:14px;background:rgba(15,23,48,.78);backdrop-filter:blur(26px);-webkit-backdrop-filter:blur(26px);border:1px solid rgba(255,255,255,.22);box-shadow:0 18px 42px rgba(0,0,0,.55);display:none;z-index:95}
  .w12-pop.open{display:block}
  .w12-notif-it{font-size:9.5px;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.12);color:#e2e8f0}.w12-notif-it:last-child{border-bottom:none}
  .w12-notif-it small{display:block;color:#93c5fd;font-size:8px;margin-top:2px}
  .ms-hide{display:none!important}
  `;

  const iconSvg = d => `<svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
  const userAvatarHtml = (sizeSm = false) => {
    const nm = curUser?.name || curUser?.nik || '?', url = curUser?.profileUrl || '';
    return url ? `<img src="${esc(url)}" alt="">` : (sizeSm ? esc(String(nm).trim().charAt(0).toUpperCase() || '?') : `<b>${esc(String(nm).trim().charAt(0).toUpperCase() || '?')}</b>`);
  };

  function startHarmonizedBoot() {
    if (bootFxStarted) return;
    bootFxStarted = true;
    const shell = $('mobShell'), grid = $('msEarthGrid'), snd = new Audio('assets/windows11.mp3');
    snd.volume = 0.85;
    const fire = () => {
      shell?.classList.remove('boot-go'); void shell?.offsetWidth; shell?.classList.add('boot-go');
      grid?.animate([{ transform:`translate(${earthEnd.x - 190}px, ${earthEnd.y}px)` }, { transform:`translate(${earthEnd.x}px, ${earthEnd.y}px)` }], { duration: 2800, easing:'cubic-bezier(.16,.84,.24,1)', fill:'forwards' });
    };
    snd.play().then(fire).catch(() => {
      fire();
      const unlock = () => { snd.currentTime = 0; snd.play().then(fire).catch(() => {}); document.removeEventListener('pointerdown', unlock, true); document.removeEventListener('touchstart', unlock, true); };
      document.addEventListener('pointerdown', unlock, true); document.addEventListener('touchstart', unlock, true);
    });
  }

  const launchNativeExt = key => {
    const a = EXT_APPS[key]; if (!a) return;
    if (/Android/i.test(navigator.userAgent || '') && key !== 'whatsapp') location.href = `intent://#Intent;package=${a.pkg};S.browser_fallback_url=${encodeURIComponent(a.web)};end`;
    else if (key === 'whatsapp') { const w = window.open(a.scheme, '_blank'); if (!w) window.open(a.web, '_blank'); }
    else window.open(a.web, '_blank');
  };
  window.openQmapsExtApp = key => window.openMobWin(key);
  window.openQmapsWhatsApp = () => window.openMobWin('whatsapp');

  const HTML = `
  <div id="mobShell">
    <div id="w12Ptr" class="w12-ptr" aria-hidden="true"><span class="w12-ptr-comet"></span>${WIN_LOGO_SVG}</div>
    <div class="w12-bg">
      <div class="w12-stars"></div><div id="msAurora" class="w12-aurora"></div><div id="msComet" class="w12-comet"></div><div id="msSun" class="w12-sun"></div><div id="msMoon" class="w12-moon"></div><div class="w12-glow"></div>
      <div class="w12-earth-wrap" id="msEarthWrap" aria-hidden="true">
        <div class="w12-earth-atmo"></div>
        <div class="w12-earth" id="msEarthBox"><div class="w12-earth-grid" id="msEarthGrid"></div><div class="w12-earth-shade"></div><div class="w12-earth-rim"></div><span class="w12-earth-pin"></span></div>
        <div class="w12-sat-orbit" style="--sat-delay:${SAT_DELAY}"><span class="w12-sat" style="--sat-delay:${SAT_DELAY}">${SAT_SVG}</span></div>
      </div>
    </div>
    <div class="w12-desk" id="winDesk">
      <div class="w12-greet" id="w12Greet">
        <div class="w12-greet-hi" id="greetHi">GOOD NIGHT</div>
        <div class="w12-greet-nm" id="greetName">-</div>
        <div id="greetCal"></div>
        <div class="w12-greet-day" id="greetDay">Saturday</div>
      </div>
      <div class="w12-logo-wrap" id="msLogoWrap"><img id="msMainLogo" class="w12-logo" src="qmapsportal.png" alt="Q-MAPS"><span class="w12-s-glint" aria-hidden="true"></span></div>
      <div class="w12-icons" id="winDeskIcons"></div>
    </div>
    <div id="w12DropHint" class="w12-drop-hint">Jatuhkan ke tombol Windows untuk menyembunyikan</div>

    <div id="winApp" class="w12-win closed">
      <div class="w12-tbar">
        <div class="w12-title"><span id="winTitleIco" class="w12-tico"></span><span id="winTitleTxt">Performance</span></div>
        <div><button type="button" class="w12-cbtn" id="winMinBtn" title="Minimize">─</button><button type="button" class="w12-cbtn" id="winMaxBtn" title="Maximize">□</button><button type="button" class="w12-cbtn x" id="winCloseBtn" title="Close">✕</button></div>
      </div>
      <div class="w12-body" id="winBody">
        <section id="msTab-home">
          <div class="ms-row" style="font-size:9.5px;margin-bottom:8px;color:#93c5fd"><b>PERFORMANCE OVERVIEW</b><span id="msPerfScope">SCOPE: -</span></div>
          <div class="ms-donut-row" id="msDonutBox"></div><div class="ms-rings" id="msRingsBox"></div><div id="msWaveBox" style="margin-top:10px"></div><div id="msBarBox" style="margin-top:10px"></div><div class="ms-bars" id="msProgBars"></div>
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
        <section id="msTab-update" class="ms-hide">
          <div class="wu-hero">
            <div class="wu-hero-l">
              <div class="wu-ico-wrap"><span id="wuHeroSvg">${UPD_ICON_SVG}</span><span id="wuHeroBadge" class="wu-badge">✓</span></div>
              <div class="wu-stat"><b id="wuStatusTitle">You're up to date</b><small id="wuLastChecked">Last checked: -</small></div>
            </div>
            <button type="button" class="wu-btn" id="wuCheckBtn">Check for updates</button>
          </div>
          <div class="wu-sec-t">More options</div>
          <div class="wu-card">
            <div class="wu-card-l"><span class="wu-card-ic"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg></span><div class="wu-card-tx"><b>Q-Maps Version</b><small>Enterprise Mobile Shell • 2027 UI</small></div></div>
            <span class="wu-val" id="wuVerVal">${QMAPS_VER}</span>
          </div>
          <div class="wu-card">
            <div class="wu-card-l"><span class="wu-card-ic"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path stroke-linecap="round" d="M3 10h18M7 15h3"/></svg></span><div class="wu-card-tx"><b>Storage &amp; APK / File Size</b><small id="wuStorSub">Menghitung cache &amp; data lokal...</small></div></div>
            <span class="wu-val" id="wuStorVal">-</span>
          </div>
          <div class="wu-card clk" id="wuHistBtn">
            <div class="wu-card-l"><span class="wu-card-ic"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg></span><div class="wu-card-tx"><b>Update history</b><small>Catatan pembaruan &amp; versi</small></div></div>
            <span style="color:#94a3b8;font-size:14px">›</span>
          </div>
          <div id="wuHistPanel" class="wu-subpanel">
            <b>• ${QMAPS_VER}</b> — Fixed midnight greeting logic (GOOD NIGHT 00:00–04:59), consistent z=5 globe, ultra-transparent glass calendar, enlarged taskbar tray icons.<br>
            <b>• 2026.12.28 (Build 0390)</b> — Real 3D Satellite Globe &amp; Face Auth mirror optimization.
          </div>
          <div class="wu-card clk" id="wuAdvBtn">
            <div class="wu-card-l"><span class="wu-card-ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path stroke-linecap="round" stroke-linejoin="round" d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.68V4.5a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 110 4h-.09c-.66 0-1.25.4-1.51 1z"/></svg></span><div class="wu-card-tx"><b>Advanced options</b><small>Clear cache, force update &amp; reset layout</small></div></div>
            <span style="color:#94a3b8;font-size:14px">›</span>
          </div>
          <div id="wuAdvPanel" class="wu-subpanel">
            <div class="ms-grid" style="margin-top:4px">
              <button type="button" class="ms-btn ms-pri" style="margin:0;padding:7px;font-size:10px" id="wuForceUpdBtn">↻ Force Update</button>
              <button type="button" class="ms-btn ms-out" style="margin:0;padding:7px;font-size:10px" id="wuResetLayBtn">↺ Reset Ikon</button>
            </div>
          </div>
        </section>
      </div>
    </div>

    <div id="winStartMenu" class="w10-sm">
      <div class="w10-rail">
        <button type="button" class="w10-rbtn" title="User Info" onclick="openMobWin('user')"><span class="w10-uava" id="msHomeAva">?</span></button>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px">
          <button type="button" class="w10-rbtn" title="Folder HP" style="color:#fbbf24" onclick="openMobWin('files')"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/></svg></button>
          <button type="button" class="w10-rbtn pwr" id="winSmRailOut" title="Sign Out"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v9m5.657-4.657a8 8 0 11-11.314 0"/></svg></button>
        </div>
      </div>
      <div class="w10-main">
        <div class="w10-user-hd"><b id="msHomeName">-</b><small><span id="msHomeNik">-</span> • <span id="msHomeWh">-</span></small></div>
        <div style="font-size:8px;font-weight:700;color:#93c5fd;letter-spacing:.06em">ALL APPS</div>
        <div class="w10-list" id="winStartIcons"></div>
        <div style="font-size:8px;font-weight:700;color:#93c5fd;letter-spacing:.06em;margin-top:2px">RECENT</div>
        <div id="w12RecList" style="display:flex;flex-direction:column;gap:3px"></div>
        <div style="margin-top:auto;display:flex;flex-direction:column;gap:5px;padding-top:4px;border-top:1px solid rgba(255,255,255,.1)">
          <button type="button" class="w10-row" id="winSmUpdBtn"><span class="w10-upd-ic">${UPD_ICON_SVG}</span><span class="nm">Q-Maps Update</span></button>
          <button type="button" id="winSmPower" class="w10-signout">Sign Out</button>
        </div>
      </div>
    </div>

    <div id="winCalPop" class="w12-cal"></div>
    <div id="winNotifPop" class="w12-pop"></div>

    <footer class="w11-tb" id="winTaskbar">
      <div class="w11-tb-left">
        <button type="button" id="winStartBtn" class="w11-tb-btn start" aria-label="Start" title="Start">
          <span class="w11-win-shock" aria-hidden="true"></span><span class="w11-win-comet" aria-hidden="true"></span>
          ${WIN_LOGO_SVG}
        </button>
        <button type="button" id="winHomeBtn" class="w11-tb-btn w11-home-bg" aria-label="Home" title="Home Desktop">
          <svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>
        </button>
        <button type="button" id="winActivePill" class="w11-tb-open" title="Menu Aktif"><span id="winActiveIco"></span><span id="winActiveLbl"></span></button>
      </div>
      <div class="w11-tb-right">
        <button type="button" id="msNetBtn" class="w11-tray-ico" title="Wi-Fi / Jaringan"></button>
        <button type="button" id="msSyncBtn" class="w11-tray-ico" title="Hard Refresh">
          <svg id="msSyncIcon" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
          <span id="msSyncBadge" class="w11-sbadge"></span>
        </button>
        <div style="display:flex;align-items:center;flex-shrink:0" title="Baterai"><span class="w11-bat"><span id="msBatFill" class="w11-bat-fill"></span><span id="msBatPct" class="w11-bat-txt">85%</span></span><span class="w11-bat-cap"></span></div>
        <button type="button" id="winClkBtn" class="w11-tclk" title="Kalender"><b id="winClkTime">--:--:--</b><span id="winClkDate">--/--/----</span></button>
        <button type="button" id="msBellBtn" class="w11-tray" title="Notifikasi"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 11-6 0"/></svg><span id="msBellDot" style="display:none;position:absolute;top:5px;right:4px;width:5.5px;height:5.5px;border-radius:50%;background:#fb7185"></span></button>
      </div>
    </footer>
  </div>`;

  const getCoords = () => {
    const la = Number(window.state?.lat), ln = Number(window.state?.lng);
    const has = Number.isFinite(la) && Number.isFinite(ln) && (la !== 0 || ln !== 0);
    return { lat: has ? la : -3.3194, lng: has ? ln : 114.5908, has };
  };

  function getLogoBounds(lw) {
    const halfH = (lw.offsetHeight || 76) / 2, tbTop = ($('winTaskbar')?.getBoundingClientRect().top) || (innerHeight - 52);
    const minLogoL = innerWidth * 0.5 - (lw.offsetWidth || 280) / 2, maxLogoR = innerWidth * 0.5 + (lw.offsetWidth || 280) / 2;
    let minY = 12 + halfH, maxY = tbTop - 10 - halfH;
    const g = $('w12Greet');
    if (g) { const r = g.getBoundingClientRect(); if (r.right > minLogoL && r.left < maxLogoR) minY = Math.max(minY, r.bottom + 8 + halfH); }
    [...document.querySelectorAll('#winDeskIcons .w12-ico')].filter(el => { const r = el.getBoundingClientRect(); return r.right > minLogoL + 6 && r.left < maxLogoR - 6; }).forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.bottom <= (deskLayout.logoY ?? innerHeight * 0.41)) minY = Math.max(minY, r.bottom + 6 + halfH);
      else if (r.top >= (deskLayout.logoY ?? innerHeight * 0.41)) maxY = Math.min(maxY, r.top - 6 - halfH);
    });
    return { minY, maxY: Math.max(minY, maxY) };
  }

  function placeLogo() {
    const lw = $('msLogoWrap'), g = $('w12Greet'), er = $('msEarthWrap');
    if (!lw || !g || !er) return;
    let y = deskLayout.logoY;
    if (!Number.isFinite(y)) { const topY = g.getBoundingClientRect().bottom, botY = er.offsetTop; y = botY > topY + 20 ? (topY + botY) / 2 : innerHeight * 0.43; }
    const b = getLogoBounds(lw);
    lw.style.top = Math.max(b.minY, Math.min(b.maxY, y)).toFixed(1) + 'px';
  }

  function bindLogoDrag() {
    const lw = $('msLogoWrap'); if (!lw) return;
    let down = false, armed = false, moved = false, sy = 0, oy = 0, holdT = null;
    lw.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      down = true; armed = false; moved = false; sy = e.clientY; oy = parseFloat(lw.style.top) || innerHeight * 0.43;
      holdT = setTimeout(() => { if (!down) return; armed = true; lw.classList.add('dragging'); lw.setPointerCapture?.(e.pointerId); navigator.vibrate?.(18); }, 450);
    });
    lw.addEventListener('pointermove', e => {
      if (!down) return; const dy = e.clientY - sy;
      if (!armed) { if (Math.abs(dy) > 10) { clearTimeout(holdT); down = false; } return; }
      moved = true; const b = getLogoBounds(lw);
      lw.style.top = Math.max(b.minY, Math.min(b.maxY, oy + dy)).toFixed(1) + 'px';
    });
    const end = () => {
      clearTimeout(holdT); if (!down) return; down = false; lw.classList.remove('dragging');
      if (!armed) return; armed = false;
      if (moved) { deskLayout.logoY = Math.round(parseFloat(lw.style.top) || innerHeight * 0.43); saveLayout(); }
      placeLogo();
    };
    lw.addEventListener('pointerup', end); lw.addEventListener('pointercancel', end);
  }

  function updateGreeting() {
    const now = new Date(), hr = now.getHours();
    const hi = (hr < 5 || hr >= 21) ? 'GOOD NIGHT' : hr < 12 ? 'GOOD MORNING' : hr < 17 ? 'GOOD AFTERNOON' : 'GOOD EVENING';
    if ($('greetHi')) $('greetHi').textContent = hi;
    if ($('greetName')) $('greetName').textContent = curUser?.name || curUser?.nik || '-';
    if ($('greetCal')) $('greetCal').innerHTML = glassCalSvg(MONS_EN[now.getMonth()], now.getDate());
    if ($('greetDay')) $('greetDay').textContent = DAYS_EN[now.getDay()];
    placeLogo();
  }

  function cycleAurora() {
    const el = $('msAurora'); if (!el) return;
    const palettes = [
      'radial-gradient(ellipse at 30% 55%,rgba(16,185,129,.58) 0%,rgba(56,189,248,.45) 38%,rgba(139,92,246,.34) 68%,transparent 100%)',
      'radial-gradient(ellipse at 65% 50%,rgba(56,189,248,.56) 0%,rgba(34,197,94,.46) 40%,rgba(45,212,191,.34) 70%,transparent 100%)',
      'radial-gradient(ellipse at 45% 55%,rgba(139,92,246,.52) 0%,rgba(56,189,248,.48) 38%,rgba(16,185,129,.38) 70%,transparent 100%)'
    ];
    el.style.background = palettes[Math.floor(Math.random() * palettes.length)];
    el.style.top = (6 + Math.random() * 24).toFixed(1) + '%';
    clearTimeout(auroraTimer); auroraTimer = setTimeout(cycleAurora, 14000);
  }

  function launchRandomComet() {
    const el = $('msComet'); if (!el) return;
    const x = 18 + Math.random() * 76, y = 4 + Math.random() * 34, ang = -18 - Math.random() * 28;
    const dx = -(120 + Math.random() * 140), dy = 70 + Math.random() * 90, dur = 1100 + Math.random() * 700;
    el.style.left = x + '%'; el.style.top = y + '%';
    el.animate([
      { transform:`translate(0,0) rotate(${ang}deg)`, opacity:0 },
      { transform:`translate(${dx*0.15}px,${dy*0.15}px) rotate(${ang}deg)`, opacity:.9, offset:.15 },
      { transform:`translate(${dx}px,${dy}px) rotate(${ang}deg)`, opacity:0 }
    ], { duration: dur, easing:'ease-out', fill:'none' });
    clearTimeout(cometTimer); cometTimer = setTimeout(launchRandomComet, 7000 + Math.random() * 12000);
  }

  function updateSkyBodies() {
    const sunEl = $('msSun'), moonEl = $('msMoon'); if (!sunEl || !moonEl) return;
    const now = new Date(), hr = now.getHours() + now.getMinutes() / 60, sunArc = (hr - 6) / 12;
    if (sunArc >= 0 && sunArc <= 1) {
      sunEl.style.left = (16 + sunArc * 68).toFixed(1) + '%'; sunEl.style.top = (44 - Math.sin(sunArc * Math.PI) * 28).toFixed(1) + '%';
      sunEl.style.display = 'block'; moonEl.style.display = 'none';
    } else {
      const mArc = Math.max(0, Math.min(1, (hr >= 18 ? hr - 18 : hr + 6) / 12));
      moonEl.style.left = (16 + mArc * 68).toFixed(1) + '%'; moonEl.style.top = (44 - Math.sin(mArc * Math.PI) * 26).toFixed(1) + '%';
      moonEl.style.display = 'block'; sunEl.style.display = 'none';
    }
  }

  function updateEarthBg() {
    const box = $('msEarthBox'), grid = $('msEarthGrid'); if (!box || !grid) return;
    const { lat, lng } = getCoords(), z = 5, n = Math.pow(2, z);
    const xf = ((lng + 180) / 360) * n, yf = ((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * n;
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
    earthEnd.x = +(bw * 0.48 - (256 + fx * 256)).toFixed(1);
    earthEnd.y = +(bh * 0.38 - (256 + fy * 256)).toFixed(1);
    grid.style.transform = `translate(${earthEnd.x}px, ${earthEnd.y}px)`;
  }

  async function sampleSpeed() {
    if (!navigator.onLine) { liveSpeed = '0 Kbps'; updateNetIcon(); return; }
    try {
      const t0 = performance.now(), r = await rawFetch(`${API_BASE}/favicon.ico?_sp=${Date.now()}`, { cache:'no-store' }).catch(() => null);
      const dt = Math.max(25, performance.now() - t0), c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const baseMbps = Number(c?.downlink || 4.2), est = r ? Math.max(0.1, Math.min(99, baseMbps * (120 / dt))) : baseMbps * (0.8 + Math.random() * 0.4);
      liveSpeed = est >= 1 ? `${est.toFixed(1)}Mbps` : `${Math.round(est * 1000)}Kbps`;
    } catch {}
    updateNetIcon();
  }
  function updateNetIcon() {
    const btn = $('msNetBtn'); if (!btn) return;
    const on = navigator.onLine; btn.classList.toggle('off', !on);
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!on) { btn.innerHTML = `<span class="w11-cell"><b style="color:#fda4af">OFF</b><small>0 Kbps</small></span>`; return; }
    if (c && c.type === 'wifi') btn.innerHTML = `<svg viewBox="0 0 24 24"><path stroke-linecap="round" d="M2 8.5a15 15 0 0120 0M5.5 12a10 10 0 0113 0M9 15.5a5 5 0 016 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none"/></svg>`;
    else btn.innerHTML = `<span class="w11-cell"><b>${esc((c?.effectiveType || '4g').toUpperCase())}</b><small>${esc(liveSpeed || (c?.downlink ? `${Number(c.downlink).toFixed(1)}Mbps` : '--Mbps'))}</small></span>`;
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
    for (let i = 1; i <= (7 - ((first + last) % 7)) % 7; i++) cells += `<div class="w12-cal-n dim">${i}</div>`;
    el.innerHTML = `<div class="w12-cal-hd"><b>${mons[m]} ${y}</b><span>${days[now.getDay()]}, ${today}</span></div><div class="w12-cal-g">${cells}</div>`;
  }

  async function refreshUpdateInfo() {
    const last = localStorage.getItem(K_UPD) || new Date().toLocaleString('en-US', { month:'numeric', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit' });
    if ($('wuLastChecked')) $('wuLastChecked').textContent = `Last checked: ${last}`;
    let lsBytes = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); lsBytes += ((k?.length || 0) + (localStorage.getItem(k)?.length || 0)) * 2; } } catch {}
    let usage = 0, quota = 0;
    if (navigator.storage?.estimate) {
      try { const est = await navigator.storage.estimate(); usage = Number(est.usage || 0); quota = Number(est.quota || 0); } catch {}
    }
    const tot = usage || lsBytes;
    if ($('wuStorVal')) $('wuStorVal').textContent = fmtB(tot);
    if ($('wuStorSub')) $('wuStorSub').textContent = quota ? `Data lokal: ${fmtB(lsBytes)} • Kuota: ${fmtB(quota)}` : `Cache & data lokal: ${fmtB(lsBytes)}`;
  }

  async function runCheckForUpdates() {
    const btn = $('wuCheckBtn'), svg = $('wuHeroSvg')?.querySelector('svg'), badge = $('wuHeroBadge'), st = $('wuStatusTitle');
    if (!btn) return;
    btn.disabled = true; btn.textContent = 'Checking...'; svg?.classList.add('ms-spin');
    if (badge) { badge.className = 'wu-badge wait'; badge.textContent = '…'; }
    if (st) st.textContent = 'Checking for updates...';
    let hasUpdate = false;
    try {
      await clearBrowserCaches();
      if (navigator.serviceWorker?.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.allSettled(regs.map(r => r.update()));
        hasUpdate = regs.some(r => Boolean(r.waiting || r.installing));
      }
      await new Promise(r => setTimeout(r, 900));
    } catch {}
    const ts = new Date().toLocaleString('en-US', { month:'numeric', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit' });
    localStorage.setItem(K_UPD, ts);
    if ($('wuLastChecked')) $('wuLastChecked').textContent = `Last checked: ${ts}`;
    svg?.classList.remove('ms-spin'); btn.disabled = false; btn.textContent = 'Check for updates';
    if (badge) { badge.className = 'wu-badge'; badge.textContent = '✓'; }
    if (st) st.textContent = hasUpdate ? 'Update available • Ready' : "You're up to date";
    await refreshUpdateInfo();
    logMsg(hasUpdate ? 'Pembaruan Q-Maps tersedia. Gunakan Force Update.' : `Q-Maps v${QMAPS_VER} sudah paling baru.`);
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
    $('w12Ptr')?.classList.add('on'); updateSyncTask(1);
    try {
      await clearBrowserCaches(); localStorage.removeItem(K_STOCK);
      if (navigator.serviceWorker?.getRegistrations) await Promise.allSettled((await navigator.serviceWorker.getRegistrations()).map(r => r.update()));
    } catch {}
    setTimeout(() => { const u = new URL(location.href); u.searchParams.set('_hr', String(Date.now())); location.replace(u.toString()); }, 320);
  }
  window.hardRefreshQmapsMobile = hardRefreshApp;

  function bindPullToRefresh() {
    const desk = $('winDesk'), ptr = $('w12Ptr'); if (!desk) return;
    let sy = 0, dy = 0, pulling = false;
    desk.addEventListener('touchstart', e => {
      if (e.touches.length !== 1 || e.target.closest('.w12-ico,.w12-greet,.w12-logo-wrap') || !$('winApp')?.classList.contains('closed')) return;
      sy = e.touches[0].clientY; dy = 0; pulling = sy < innerHeight * 0.6;
    }, { passive: true });
    desk.addEventListener('touchmove', e => { if (!pulling) return; dy = e.touches[0].clientY - sy; if (dy > 18) ptr?.classList.add('on'); }, { passive: true });
    const done = () => { if (!pulling) return; pulling = false; dy > 75 ? hardRefreshApp() : ptr?.classList.remove('on'); dy = 0; };
    desk.addEventListener('touchend', done); desk.addEventListener('touchcancel', done);
  }

  function closePopups() {
    startOpen = notifOpen = calOpen = false;
    $('winStartMenu')?.classList.remove('open'); $('winStartBtn')?.classList.remove('act');
    $('winNotifPop')?.classList.remove('open'); $('winCalPop')?.classList.remove('open'); $('winClkBtn')?.classList.remove('act');
  }
  function updateActivePill(app) {
    const p = $('winActivePill'); if (!p) return;
    if (!app) { p.classList.remove('on'); return; }
    $('winActiveIco').innerHTML = iconSvg(app.d); $('winActiveLbl').textContent = app.short; p.classList.add('on');
  }
  window.openMobWin = function (id) {
    closePopups(); activeWinId = id;
    const app = id === 'update' ? UPD_APP : (APPS.find(a => a.id === id) || APPS[0]), isExt = Boolean(EXT_APPS[id]);
    $('winApp')?.classList.remove('closed'); $('winTitleTxt').textContent = app.name;
    const ti = $('winTitleIco'); ti.style.background = app.bg; ti.innerHTML = iconSvg(app.d);
    $('winBody')?.classList.toggle('is-frame', isExt);
    ['home','callsheet','maps','kpp','program','files','user','update'].forEach(k => $(`msTab-${k}`)?.classList.toggle('ms-hide', k !== id));
    $('msTab-ext')?.classList.toggle('ms-hide', !isExt);
    if (isExt) { curExtKey = id; const ea = EXT_APPS[id]; $('msExtInfo').textContent = `${ea.name} (iframe) • Jika diblokir →`; $('msExtFrame').src = ea.web; }
    else { curExtKey = ''; $('msExtFrame').src = 'about:blank'; }
    updateActivePill(app);
    if (id === 'home') renderPerf(); if (id === 'callsheet') renderHistory();
    if (id === 'maps') { window.startLiveGpsTracking?.(); updateMap(); }
    if (id === 'program' && !stockCache.length && navigator.onLine) loadStock(false);
    if (id === 'update') refreshUpdateInfo();
  };
  window.switchMobileTab = window.openMobWin;
  const hideWin = () => { $('winApp')?.classList.add('closed'); $('winBody')?.classList.remove('is-frame'); $('msExtFrame').src = 'about:blank'; activeWinId = ''; curExtKey = ''; updateActivePill(null); };

  const cellW = () => (innerWidth - PAD_X * 2) / COLS;
  const cellXY = (c, r) => ({ x: PAD_X + c * cellW() + (cellW() - 64) / 2, y: PAD_Y + r * ROW_H });
  const maxRow = () => Math.max(0, Math.floor((innerHeight - 130 - PAD_Y) / ROW_H));
  const getCell = (id, idx) => deskLayout.cell[id] || DEF_CELL[id] || [idx % COLS, Math.floor(idx / COLS)];
  const inGreet = (c, r, gc, gr) => c >= gc && c < gc + G_COLS && r >= gr && r < gr + G_ROWS;

  function placeGreet() {
    const gr = $('w12Greet'); if (!gr) return;
    const cw = cellW(), [gc, grw] = deskLayout.greet || DEF_G;
    gr.style.width = (cw * G_COLS - 12) + 'px'; gr.style.height = Math.max(108, ROW_H * G_ROWS - 28) + 'px';
    gr.style.left = (PAD_X + gc * cw + 6) + 'px'; gr.style.top = Math.max(8, PAD_Y + grw * ROW_H + 2) + 'px';
    requestAnimationFrame(placeLogo);
  }
  function bindGreetDrag() {
    const gr = $('w12Greet'); if (!gr) return;
    let down = false, armed = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0, holdT = null;
    gr.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      down = true; armed = false; moved = false; sx = e.clientX; sy = e.clientY; ox = parseFloat(gr.style.left) || 0; oy = parseFloat(gr.style.top) || 0;
      holdT = setTimeout(() => { if (!down) return; armed = true; gr.classList.add('dragging'); gr.setPointerCapture?.(e.pointerId); navigator.vibrate?.(18); }, 450);
    });
    gr.addEventListener('pointermove', e => {
      if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!armed) { if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { clearTimeout(holdT); down = false; } return; }
      moved = true;
      gr.style.left = Math.max(4, Math.min(innerWidth - gr.offsetWidth - 4, ox + dx)) + 'px';
      gr.style.top = Math.max(4, Math.min(innerHeight - 130, oy + dy)) + 'px';
    });
    const end = () => {
      clearTimeout(holdT); if (!down) return; down = false; gr.classList.remove('dragging');
      if (!armed) return; armed = false; if (!moved) { placeGreet(); return; }
      const cw = cellW(), tc = Math.max(0, Math.min(COLS - G_COLS, Math.round((parseFloat(gr.style.left) - PAD_X) / cw)));
      const tr = Math.max(0, Math.min(Math.max(0, maxRow() - G_ROWS + 1), Math.round((parseFloat(gr.style.top) - PAD_Y) / ROW_H)));
      if (!APPS.some((a, i) => !deskLayout.hidden.includes(a.id) && inGreet(...getCell(a.id, i), tc, tr))) { deskLayout.greet = [tc, tr]; saveLayout(); }
      placeGreet();
    };
    gr.addEventListener('pointerup', end); gr.addEventListener('pointercancel', end);
  }

  function bindDesktopDrag(el, id) {
    let down = false, armed = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0, holdT = null;
    const startBtn = $('winStartBtn'), hint = $('w12DropHint');
    const isOverStart = (cx, cy) => { if (!startBtn) return false; const r = startBtn.getBoundingClientRect(); return cx >= r.left - 20 && cx <= r.right + 20 && cy >= r.top - 22 && cy <= r.bottom + 14; };
    const cleanup = () => { clearTimeout(holdT); el.classList.remove('dragging'); startBtn?.classList.remove('drop-target'); hint?.classList.remove('on'); };
    el.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      down = true; armed = false; moved = false; sx = e.clientX; sy = e.clientY; ox = parseFloat(el.style.left) || 0; oy = parseFloat(el.style.top) || 0;
      holdT = setTimeout(() => { if (!down) return; armed = true; el.classList.add('dragging'); hint?.classList.add('on'); el.setPointerCapture?.(e.pointerId); navigator.vibrate?.(18); }, 450);
    });
    el.addEventListener('pointermove', e => {
      if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!armed) { if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { clearTimeout(holdT); down = false; } return; }
      moved = true; el.style.left = Math.max(2, Math.min(innerWidth - 66, ox + dx)) + 'px'; el.style.top = Math.max(4, Math.min(innerHeight - 130, oy + dy)) + 'px';
      startBtn?.classList.toggle('drop-target', isOverStart(e.clientX, e.clientY));
    });
    const end = e => {
      if (!down) return cleanup(); down = false; cleanup();
      if (!armed) return window.openMobWin(id); armed = false; if (!moved) return;
      if (isOverStart(e.clientX, e.clientY)) {
        if (!deskLayout.hidden.includes(id)) deskLayout.hidden.push(id);
        delete deskLayout.cell[id]; saveLayout(); buildIcons();
        logMsg(`${APPS.find(a => a.id === id)?.short || id} dipindahkan ke menu Windows`);
      } else {
        const cw = cellW(), [gc, grw] = deskLayout.greet || DEF_G;
        const tc = Math.max(0, Math.min(COLS - 1, Math.round((parseFloat(el.style.left) + 32 - PAD_X - cw / 2) / cw)));
        const tr = Math.max(0, Math.min(maxRow(), Math.round((parseFloat(el.style.top) - PAD_Y) / ROW_H)));
        if (!inGreet(tc, tr, gc, grw)) {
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
    placeGreet();
    const deskEl = $('winDeskIcons'), visible = APPS.filter(a => !deskLayout.hidden.includes(a.id)), doIntro = !introPlayed;
    if (doIntro) { introPlayed = true; setTimeout(startHarmonizedBoot, 200); }
    deskEl.innerHTML = visible.map(a => a.id === 'user'
      ? `<button type="button" class="w12-ico${doIntro ? ' intro-rl' : ''}" data-desk-id="user"><span class="w12-ico-b uava">${userAvatarHtml(false)}</span><span class="lbl">${a.short}</span></button>`
      : `<button type="button" class="w12-ico${doIntro ? ' intro-rl' : ''}" data-desk-id="${a.id}"><span class="w12-ico-b" style="background:${a.bg}">${iconSvg(a.d)}</span><span class="lbl">${a.short}</span></button>`
    ).join('');
    visible.forEach((a, i) => {
      const el = deskEl.querySelector(`[data-desk-id="${a.id}"]`); if (!el) return;
      const [c, r] = getCell(a.id, i), p = cellXY(c, r);
      el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
      if (doIntro) el.style.animationDelay = (2.55 + (COLS - 1 - c) * 0.08 + r * 0.05).toFixed(2) + 's';
      bindDesktopDrag(el, a.id);
    });
    $('winStartIcons').innerHTML = APPS.map(a => {
      const hid = deskLayout.hidden.includes(a.id);
      const ico = a.id === 'user' ? `<span class="w10-ri uava">${userAvatarHtml(true)}</span>` : `<span class="w10-ri" style="background:${a.bg}">${iconSvg(a.d)}</span>`;
      return `<button type="button" class="w10-row" data-sm-app="${a.id}">${ico}<span class="nm">${a.name}</span>${hid ? `<span class="w10-pin-lbl" data-pin-back="${a.id}">+ Pin</span>` : ''}</button>`;
    }).join('');
    document.querySelectorAll('[data-sm-app]').forEach(el => { el.onclick = e => { if (!e.target.closest('[data-pin-back]')) window.openMobWin(el.dataset.smApp); }; });
    document.querySelectorAll('[data-pin-back]').forEach(el => {
      el.onclick = e => { e.stopPropagation(); deskLayout.hidden = deskLayout.hidden.filter(x => x !== el.dataset.pinBack); saveLayout(); buildIcons(); logMsg('Ikon dikembalikan ke desktop'); };
    });
    requestAnimationFrame(placeLogo);
  }
  function renderPickedFiles(files) {
    pickedFiles = Array.from(files || []); $('msFileCnt').textContent = pickedFiles.length;
    const el = $('msFileList'); if (!pickedFiles.length) return (el.innerHTML = 'Belum ada file dipilih.');
    el.innerHTML = `<div class="ms-fgrid">` + pickedFiles.slice(0, 24).map(f => {
      const isImg = /^image\//.test(f.type), url = isImg ? URL.createObjectURL(f) : '';
      return `<div class="ms-fcard">${isImg ? `<img src="${url}" alt="">` : `<div style="height:78px;border-radius:5px;background:rgba(56,189,248,.16);display:flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:5px">📄</div>`}<b>${esc(f.name)}</b><span style="color:#94a3b8;font-size:8.5px">${fmtB(f.size)}</span></div>`;
    }).join('') + `</div>`;
  }
  const renderNotifs = () => {
    const el = $('winNotifPop'); if (!el) return;
    el.innerHTML = `<div style="font-size:9px;font-weight:700;color:#93c5fd;margin-bottom:4px">NOTIFIKASI &amp; LOG</div>` +
      (notifs.length ? notifs.map(n => `<div class="w12-notif-it">${esc(n.t)}<small>${esc(n.time)}</small></div>`).join('') : `<div style="font-size:9px;color:#94a3b8;padding:6px 2px">Belum ada notifikasi.</div>`);
  };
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
      installFetchHook(); updateEarthBg(); buildIcons(); bindGreetDrag(); bindLogoDrag(); renderNotifs(); renderRecs(); renderCalendar(); bindPullToRefresh();
      $('msMainLogo')?.addEventListener('load', placeLogo);
      sampleSpeed(); updateSkyBodies();
      auroraTimer = setTimeout(cycleAurora, 14000); cometTimer = setTimeout(launchRandomComet, 2200);
      if (!earthTimer) earthTimer = setInterval(() => { updateEarthBg(); updateSkyBodies(); updateGreeting(); }, 8000);
      if (!spdTimer) spdTimer = setInterval(sampleSpeed, 3000);
      window.addEventListener('resize', () => { buildIcons(); updateEarthBg(); placeLogo(); });

      const updClks = () => {
        const n = new Date();
        if ($('winClkTime')) $('winClkTime').textContent = `${p2(n.getHours())}:${p2(n.getMinutes())}:${p2(n.getSeconds())}`;
        if ($('winClkDate')) $('winClkDate').textContent = `${p2(n.getDate())}/${p2(n.getMonth() + 1)}/${n.getFullYear()}`;
      };
      updClks(); if (!clkTimer) clkTimer = setInterval(updClks, 1000);

      const paintBat = (lv, chg) => {
        const pct = Math.max(5, Math.min(100, Math.round(lv * 100))), f = $('msBatFill');
        if (f) { f.style.width = pct + '%'; f.style.background = pct <= 20 ? '#ef4444' : '#16a34a'; }
        if ($('msBatPct')) $('msBatPct').textContent = `${pct}%${chg ? '⚡' : ''}`;
      };
      if (navigator.getBattery) navigator.getBattery().then(b => { const u = () => paintBat(b.level, b.charging); u(); b.addEventListener('levelchange', u); b.addEventListener('chargingchange', u); }).catch(() => paintBat(0.85, false));
      else paintBat(0.85, false);

      $('msFilePick').onchange = e => renderPickedFiles(e.target.files); $('msDirPick').onchange = e => renderPickedFiles(e.target.files);
      $('msExtOpenBtn').onclick = () => curExtKey && launchNativeExt(curExtKey);
      $('winMinBtn').onclick = hideWin; $('winCloseBtn').onclick = hideWin;
      $('winHomeBtn').onclick = () => { closePopups(); hideWin(); };
      $('winActivePill').onclick = () => activeWinId && window.openMobWin(activeWinId);
      $('winMaxBtn').onclick = () => { winMax = !winMax; $('winApp').classList.toggle('max', winMax); };
      $('winStartBtn').onclick = e => { e.stopPropagation(); const o = !startOpen; closePopups(); startOpen = o; $('winStartMenu').classList.toggle('open', o); $('winStartBtn').classList.toggle('act', o); };
      $('winSmUpdBtn').onclick = () => window.openMobWin('update');
      $('wuCheckBtn').onclick = runCheckForUpdates;
      $('wuHistBtn').onclick = () => $('wuHistPanel')?.classList.toggle('on');
      $('wuAdvBtn').onclick = () => $('wuAdvPanel')?.classList.toggle('on');
      $('wuForceUpdBtn').onclick = hardRefreshApp;
      $('wuResetLayBtn').onclick = () => { localStorage.removeItem(K_LAY); deskLayout = loadLayout(); buildIcons(); logMsg('Layout ikon desktop direset'); };
      $('msNetBtn').onclick = e => { e.stopPropagation(); location.href = 'intent:#Intent;action=android.settings.WIFI_SETTINGS;end'; };
      $('winClkBtn').onclick = e => { e.stopPropagation(); const o = !calOpen; closePopups(); calOpen = o; if (o) renderCalendar(); $('winCalPop').classList.toggle('open', o); $('winClkBtn').classList.toggle('act', o); };
      $('msBellBtn').onclick = e => { e.stopPropagation(); const o = !notifOpen; closePopups(); notifOpen = o; $('winNotifPop').classList.toggle('open', o); $('msBellDot').style.display = 'none'; };
      document.addEventListener('pointerdown', e => {
        if (!startOpen && !notifOpen && !calOpen) return;
        if (!e.target.closest('#winStartMenu,#winStartBtn,#winNotifPop,#msBellBtn,#winCalPop,#winClkBtn')) closePopups();
      }, true);
      $('msSyncBtn').onclick = hardRefreshApp;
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
      $('msGpsRefBtn').onclick = () => { window.startLiveGpsTracking?.(true); updateMap(); updateEarthBg(); logMsg('Memperbarui GPS...'); };
      $('msGpsExtBtn').onclick = () => { const { lat, lng, has } = getCoords(); if (!has) return logMsg('GPS belum aktif'); window.open(`https://maps.google.com/?q=${lat},${lng}`, '_blank'); };
      const doLogout = () => { if (!confirm('Sign out dari akun ini?')) return; localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload(); };
      $('msLogoutBtn').onclick = doLogout; $('winSmPower').onclick = doLogout; $('winSmRailOut').onclick = doLogout;
      navigator.connection?.addEventListener?.('change', () => { updateNetIcon(); sampleSpeed(); });
      window.addEventListener('online', () => { updateNetIcon(); hardRefreshApp(); });
      window.addEventListener('offline', updateNetIcon);
      if (!mapTimer) mapTimer = setInterval(() => { if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap(); }, 2500);
    }
    const nm = curUser.name || curUser.nik || '-', wh = curUser.wh || '-', reg = curUser.region || '-';
    $('msWhLbl').textContent = wh; $('msHomeName').textContent = nm; $('msHomeNik').textContent = curUser.nik || '-'; $('msHomeWh').textContent = wh;
    $('msHomeAva').innerHTML = userAvatarHtml(true);
    $('msUserDetail').innerHTML = `<b>NIK:</b> ${esc(curUser.nik||'-')}<br><b>Nama:</b> ${esc(nm)}<br><b>Jabatan:</b> ${esc(curUser.position||'-')}<br><b>Region:</b> ${esc(reg)}<br><b>Warehouse:</b> ${esc(wh)}<br><b>Device:</b> ${esc(window.state?.deviceId||'-')}`;
    buildIcons(); updateGreeting(); requestAnimationFrame(placeLogo);
    try { stockCache = JSON.parse(localStorage.getItem(K_STOCK) || '[]'); } catch { stockCache = []; }
    fillBrands(); renderStock(); renderHistory(); renderPerf();
  };
})();
