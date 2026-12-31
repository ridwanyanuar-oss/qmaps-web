// QMAPS MOBILE SHELL - Windows 12 Laptop Edition (Centered Logo + Blue Rose 3D + Bottom-Right Profile)
(function () {
  window.__QMAPS_MOBILE_SHELL_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const API_INPUT = `${API_BASE}/api/mobile/input`, API_STOCK = `${API_BASE}/api/dep_stock_status`, API_PROD = `${API_BASE}/api/product_detail`;
  const K_USER = 'qmaps_logged_user', K_TOK = 'qmaps_session_token', K_DRAFTS = 'qm_mob_drafts', K_STOCK = 'qm_mob_stock_cache';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const todayWita = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  const nowWita = () => new Date(Date.now() + 8 * 36e5).toISOString().replace('T', ' ').slice(0, 19);
  const fmtB = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';
  const authH = () => ({ 'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem(K_TOK) || 'QMAPS_SYNC_2027'}` });
  const toast = (m, t = 'success') => window.showToast?.(m, t);

  const APPS = [
    { id:'home', name:'Performance', short:'Perf', bg:'linear-gradient(135deg,#0ea5e9,#6366f1)', d:'M4 19h16M7 16V9m5 7V5m5 11v-4' },
    { id:'callsheet', name:'Callsheet', short:'Callsheet', bg:'linear-gradient(135deg,#6366f1,#a855f7)', d:'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2' },
    { id:'maps', name:'Live Maps', short:'Maps', bg:'linear-gradient(135deg,#06b6d4,#3b82f6)', d:'M12 21s-6-5.3-6-10a6 6 0 1112 0c0 4.7-6 10-6 10z M12 11a2 2 0 100-4 2 2 0 000 4z' },
    { id:'kpp', name:'KPP Audit', short:'KPP', bg:'linear-gradient(135deg,#10b981,#06b6d4)', d:'M9 11l3 3L22 4 M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11' },
    { id:'program', name:'Program & Stok', short:'Program', bg:'linear-gradient(135deg,#3b82f6,#8b5cf6)', d:'M3 7l9-4 9 4-9 4-9-4z M3 12l9 4 9-4 M3 17l9 4 9-4' },
    { id:'files', name:'Folder HP', short:'Folder', bg:'linear-gradient(135deg,#f59e0b,#eab308)', d:'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z' },
    { id:'whatsapp', name:'WhatsApp', short:'WhatsApp', bg:'linear-gradient(135deg,#22c55e,#16a34a)', d:'M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z' },
    { id:'user', name:'User Info', short:'User', bg:'linear-gradient(135deg,#ec4899,#8b5cf6)', d:'M12 12a4 4 0 100-8 4 4 0 000 8z M4 20a8 8 0 0116 0' }
  ];
  let isMounted = false, curUser = null, photoCall = '', photoKpp = '', stockCache = [], pickedFiles = [], mapTimer = null, clkTimer = null;
  let activeTasks = 0, fetchHooked = false, startOpen = false, notifOpen = false, winMax = false;
  const notifs = [
    { t:'Q-MAPS Laptop Mobile edition aktif.', time:'Baru saja' },
    { t:'Sinkronisasi otomatis berjalan saat online.', time:'Hari ini' }
  ];

  const CSS = `
  @keyframes msSpin{to{transform:rotate(360deg)}}
  .ms-spin{animation:msSpin .8s linear infinite}
  #mobShell{position:fixed;inset:0;display:flex;flex-direction:column;background:radial-gradient(ellipse at 55% 45%,#0f1d3e 0%,#060a18 62%,#02040a 100%);color:#eef2ff;font-family:'Courier New',Courier,monospace;z-index:50;overflow:hidden}
  #mobShell *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .w12-bg{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden}
  .w12-glow{position:absolute;inset:0;background:radial-gradient(circle at 28% 82%,rgba(29,78,216,.55),transparent 52%),radial-gradient(circle at 50% 48%,rgba(14,165,233,.18),transparent 48%),radial-gradient(circle at 82% 20%,rgba(15,23,42,.9),transparent 60%)}
  .w12-rose{position:absolute;left:-22%;bottom:-14%;width:320px;height:320px;pointer-events:none;filter:drop-shadow(0 0 28px rgba(37,99,235,.55));opacity:.92}
  .w12-rose span{position:absolute;border-radius:42% 58% 62% 38% / 44% 38% 62% 56%;background:linear-gradient(145deg,#60a5fa 0%,#2563eb 38%,#1e3a8a 72%,#061229 100%);box-shadow:inset 4px 6px 14px rgba(191,219,254,.55),inset -10px -12px 22px rgba(2,6,23,.85),0 10px 24px rgba(0,0,0,.55)}
  .w12-rose .p1{inset:8px 28px 26px 0;transform:rotate(-24deg)}
  .w12-rose .p2{inset:34px 12px 10px 22px;transform:rotate(18deg);background:linear-gradient(155deg,#3b82f6 0%,#1d4ed8 46%,#0c1f4d 100%)}
  .w12-rose .p3{inset:68px 42px 0 42px;transform:rotate(-12deg);background:linear-gradient(135deg,#93c5fd 0%,#2563eb 42%,#0b1a3f 90%)}
  .w12-rose .p4{inset:108px 72px 12px 66px;transform:rotate(28deg);background:linear-gradient(135deg,#bfdbfe 0%,#3b82f6 36%,#172554 92%)}
  .w12-logo{position:absolute;left:50%;top:50%;width:82%;max-width:320px;height:auto;transform:translate(-50%,-50%);object-fit:contain;opacity:.94;filter:drop-shadow(0 0 26px rgba(56,189,248,.52));pointer-events:none;user-select:none}
  .w12-desk{position:relative;z-index:2;flex:1;overflow-y:auto;padding:max(10px,env(safe-area-inset-top)) 10px 62px;display:flex;flex-direction:column;justify-content:space-between}
  .w12-top-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
  .w12-icons{display:grid;grid-template-columns:repeat(2,62px);gap:10px 4px;align-content:start}
  .w12-ico{background:transparent;border:1px solid transparent;border-radius:8px;padding:5px 2px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;color:#f1f5f9;font-family:inherit;transition:background .15s}
  .w12-ico:active,.w12-ico:hover{background:rgba(56,189,248,.18);border-color:rgba(125,211,252,.38)}
  .w12-ico-b{width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 14px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.35)}
  .w12-ico-b svg{width:18px;height:18px;stroke:#fff;fill:none;stroke-width:2}
  .w12-ico span{font-size:8.2px;font-weight:700;text-align:center;text-shadow:0 1px 4px rgba(0,0,0,.95);line-height:1.1}
  .w12-desk-r{display:flex;flex-direction:column;align-items:flex-end;gap:4px;text-align:right;max-width:52%}
  .w12-bigclk{font-size:32px;font-weight:700;line-height:1;color:#fff;text-shadow:0 4px 18px rgba(56,189,248,.45);font-variant-numeric:tabular-nums}
  .w12-bigdate{font-size:9px;color:#c7d2fe;letter-spacing:.04em}
  .w12-uchip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 4px;border-radius:99px;background:rgba(12,18,40,.68);backdrop-filter:blur(12px);border:1px solid rgba(147,197,253,.34);cursor:pointer;max-width:100%}
  .w12-uava{width:24px;height:24px;border-radius:50%;overflow:hidden;border:1.5px solid #38bdf8;background:#0f172a;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:10px;color:#7dd3fc;flex-shrink:0}
  .w12-uava img{width:100%;height:100%;object-fit:cover;display:block}
  .w12-win{position:fixed;left:8px;right:8px;top:max(10px,env(safe-area-inset-top));bottom:62px;max-width:560px;margin:0 auto;display:flex;flex-direction:column;border-radius:12px;background:rgba(9,13,28,.92);backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);border:1px solid rgba(147,197,253,.32);box-shadow:0 20px 50px rgba(0,0,0,.72);z-index:60;overflow:hidden}
  .w12-win.closed{display:none!important}
  .w12-win.max{left:0;right:0;top:0;bottom:52px;border-radius:0;border-left:none;border-right:none;max-width:none}
  .w12-tbar{display:flex;align-items:center;justify-content:space-between;height:36px;padding:0 6px 0 10px;background:linear-gradient(90deg,rgba(15,35,72,.92),rgba(12,18,40,.92));border-bottom:1px solid rgba(147,197,253,.2);flex-shrink:0}
  .w12-title{display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:700;color:#fff;min-width:0}
  .w12-tico{width:18px;height:18px;border-radius:5px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
  .w12-tico svg{width:11px;height:11px;stroke:#fff;fill:none;stroke-width:2.3}
  .w12-cbtn{width:28px;height:24px;border:none;border-radius:5px;background:transparent;color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit}
  .w12-cbtn:hover{background:rgba(255,255,255,.12)}.w12-cbtn.x:hover{background:#e11d48;color:#fff}
  .w12-body{flex:1;overflow-y:auto;padding:12px}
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
  .ms-lbl{display:block;font-size:9.5px;font-weight:700;color:#93c5fd;margin:7px 0 3px}
  .ms-in{width:100%;padding:8px 10px;border:1px solid rgba(147,197,253,.28);border-radius:7px;font-size:12px;background:rgba(2,6,23,.68);color:#fff;font-family:inherit;outline:none}
  .ms-in:focus{border-color:#38bdf8}
  .ms-btn{width:100%;padding:9px;border:none;border-radius:7px;font-size:11.5px;font-weight:700;cursor:pointer;margin-top:9px;font-family:inherit}
  .ms-pri{background:linear-gradient(135deg,#0284c7,#4f46e5);color:#fff}.ms-ok{background:linear-gradient(135deg,#059669,#10b981);color:#fff}
  .ms-wa{background:linear-gradient(135deg,#22c55e,#15803d);color:#fff}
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
  .w12-dock{position:fixed;left:6px;right:6px;bottom:max(6px,env(safe-area-inset-bottom));display:flex;align-items:center;justify-content:space-between;gap:5px;z-index:90;pointer-events:none}
  .w12-island{pointer-events:auto;height:42px;padding:0 6px;border-radius:12px;background:rgba(10,16,36,.86);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border:1px solid rgba(147,197,253,.3);box-shadow:0 10px 26px rgba(0,0,0,.6);display:flex;align-items:center;gap:3px}
  .w12-start{width:32px;height:32px;border-radius:8px;border:none;background:transparent;color:#38bdf8;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
  .w12-start.open,.w12-start:active{background:rgba(56,189,248,.2);color:#bae6fd}
  .w12-start svg{width:18px;height:18px;fill:currentColor}
  .w12-tb-search{height:28px;border-radius:99px;border:1px solid rgba(147,197,253,.28);background:rgba(255,255,255,.07);color:#cbd5e1;font-size:9px;padding:0 9px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;font-family:inherit;white-space:nowrap}
  .w12-tb-app{width:30px;height:30px;border-radius:7px;border:none;background:transparent;color:#cbd5e1;display:flex;align-items:center;justify-content:center;cursor:pointer;position:relative;flex-shrink:0}
  .w12-tb-app.act{background:rgba(255,255,255,.12);color:#fff}
  .w12-tb-app.act::after{content:"";position:absolute;bottom:2px;width:12px;height:2.5px;border-radius:99px;background:linear-gradient(90deg,#38bdf8,#a855f7)}
  .w12-tb-app.wa{color:#4ade80}
  .w12-tb-app svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2}
  .w12-tray-btn{position:relative;width:26px;height:26px;border-radius:7px;border:none;background:transparent;color:#e0e7ff;display:flex;align-items:center;justify-content:center;cursor:pointer}
  .w12-tray-btn svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.2}
  .w12-dot{width:7px;height:7px;border-radius:50%;background:#34d399;box-shadow:0 0 6px #34d399;margin:0 2px}.w12-dot.off{background:#fb7185;box-shadow:0 0 6px #fb7185}
  .w12-sbadge{display:none;position:absolute;top:0;right:0;min-width:13px;height:13px;padding:0 2px;border-radius:99px;background:#f59e0b;color:#fff;font-size:7.5px;font-weight:900;align-items:center;justify-content:center;border:1px solid #0a1024}
  .w12-sbadge.on{display:inline-flex}
  .w12-tclk{text-align:right;line-height:1.1;font-size:7.8px;padding-left:2px;color:#c7d2fe;white-space:nowrap;font-variant-numeric:tabular-nums}
  .w12-tclk b{display:block;font-size:9px;color:#fff}
  .w12-sm{position:fixed;left:6px;right:6px;bottom:calc(54px + env(safe-area-inset-bottom));max-width:420px;margin:0 auto;display:none;grid-template-columns:44px 1fr;border-radius:14px;background:rgba(10,14,34,.94);backdrop-filter:blur(26px);-webkit-backdrop-filter:blur(26px);border:1px solid rgba(147,197,253,.32);box-shadow:0 22px 52px rgba(0,0,0,.74);overflow:hidden;z-index:95}
  .w12-sm.open{display:grid}
  .w12-sm-rail{background:rgba(0,0,0,.3);border-right:1px solid rgba(147,197,253,.18);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:10px 0}
  .w12-sm-rbtn{width:30px;height:30px;border-radius:7px;border:none;background:transparent;color:#c7d2fe;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:13px}
  .w12-sm-rbtn:hover{background:rgba(56,189,248,.22);color:#fff}
  .w12-sm-main{padding:11px;display:flex;flex-direction:column;gap:9px}
  .w12-sm-search{width:100%;padding:7px 11px;border-radius:99px;border:1px solid rgba(147,197,253,.35);background:rgba(255,255,255,.07);color:#fff;font-size:11px;font-family:inherit;outline:none}
  .w12-sm-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  .w12-sm-rec{display:flex;flex-direction:column;gap:4px;border-top:1px solid rgba(147,197,253,.18);padding-top:7px}
  .w12-rec-it{font-size:9px;color:#e2e8f0;display:flex;justify-content:space-between;padding:3px 5px;border-radius:5px;background:rgba(255,255,255,.05)}
  .w12-notif{position:fixed;right:6px;bottom:calc(54px + env(safe-area-inset-bottom));width:min(276px,calc(100vw - 12px));padding:10px;border-radius:12px;background:rgba(10,14,34,.95);backdrop-filter:blur(22px);border:1px solid rgba(147,197,253,.32);box-shadow:0 18px 42px rgba(0,0,0,.65);display:none;z-index:95}
  .w12-notif.open{display:block}
  .w12-notif-it{font-size:9.5px;padding:6px 4px;border-bottom:1px solid rgba(148,163,184,.16);color:#e2e8f0}.w12-notif-it:last-child{border-bottom:none}
  .w12-notif-it small{display:block;color:#93c5fd;font-size:8px;margin-top:2px}
  .ms-hide{display:none!important}
  `;

  const iconSvg = d => `<svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
  const openWhatsApp = (phone = '', text = '') => {
    const p = String(phone || '').replace(/\D+/g, ''), t = encodeURIComponent(text || '');
    const url = p ? `https://api.whatsapp.com/send?phone=${p}&text=${t}` : `whatsapp://send?text=${t}`;
    const fb = p ? `https://wa.me/${p}?text=${t}` : `https://api.whatsapp.com/send?text=${t}`;
    toast('Membuka WhatsApp...', 'info');
    const w = window.open(url, '_blank'); if (!w) location.href = fb;
  };
  window.openQmapsWhatsApp = openWhatsApp;

  const HTML = `
  <div id="mobShell">
    <div class="w12-bg">
      <div class="w12-glow"></div>
      <div class="w12-rose" aria-hidden="true"><span class="p1"></span><span class="p2"></span><span class="p3"></span><span class="p4"></span></div>
      <img class="w12-logo" src="qmapsportal.png" alt="Q-MAPS">
    </div>
    <div class="w12-desk" id="winDesk">
      <div class="w12-top-row">
        <div class="w12-icons" id="winDeskIcons"></div>
        <div class="w12-desk-r">
          <div id="w12BigClk" class="w12-bigclk">--:--</div>
          <div id="w12BigDate" class="w12-bigdate">-</div>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;margin-top:auto">
        <div class="w12-uchip" onclick="openMobWin('user')">
          <div class="w12-uava" id="msHomeAva">?</div>
          <div style="text-align:left;min-width:0">
            <div id="msHomeName" style="font-size:9.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px">-</div>
            <div style="font-size:7.5px;color:#93c5fd"><span id="msHomeNik">-</span> • <span id="msHomeWh">-</span></div>
          </div>
        </div>
      </div>
    </div>

    <div id="winApp" class="w12-win closed">
      <div class="w12-tbar">
        <div class="w12-title"><span id="winTitleIco" class="w12-tico"></span><span id="winTitleTxt">Performance</span></div>
        <div>
          <button type="button" class="w12-cbtn" id="winMinBtn" title="Minimize">─</button>
          <button type="button" class="w12-cbtn" id="winMaxBtn" title="Maximize">□</button>
          <button type="button" class="w12-cbtn x" id="winCloseBtn" title="Close">✕</button>
        </div>
      </div>
      <div class="w12-body">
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
          <button type="button" class="ms-btn ms-wa" id="msWaQuickBtn">💬 Buka WhatsApp Saya</button>
          <div style="font-size:9.5px;color:#93c5fd;margin:14px 0 4px;border-bottom:1px solid rgba(147,197,253,.22);padding-bottom:3px">FILE TERBUKA (<span id="msFileCnt">0</span>)</div>
          <div id="msFileList" style="font-size:10.5px;color:#94a3b8">Tap "Pilih File / Galeri" atau "Buka Folder HP" untuk mengakses file di perangkat Anda.</div>
        </section>
        <section id="msTab-user" class="ms-hide">
          <div id="msUserDetail" style="font-size:11px;line-height:1.8;color:#e2e8f0;margin-bottom:12px">-</div>
          <button type="button" class="ms-btn ms-wa" onclick="window.openQmapsWhatsApp()">💬 Chat via WhatsApp</button>
          <button type="button" class="ms-btn ms-out" onclick="location.href='index.html?desktop=1'">Buka Versi Desktop</button>
          <button type="button" class="ms-btn ms-err" id="msLogoutBtn">Keluar (Logout)</button>
        </section>
      </div>
    </div>

    <div id="winStartMenu" class="w12-sm">
      <div class="w12-sm-rail">
        <button type="button" class="w12-sm-rbtn" title="Home" onclick="openMobWin('home')">⌂</button>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button type="button" class="w12-sm-rbtn" title="Folder HP" onclick="openMobWin('files')">📁</button>
          <button type="button" class="w12-sm-rbtn" title="WhatsApp" onclick="window.openQmapsWhatsApp()">💬</button>
          <button type="button" class="w12-sm-rbtn" title="User Info" onclick="openMobWin('user')">👤</button>
          <button type="button" class="w12-sm-rbtn" id="winSmPower" title="Logout" style="color:#fda4af">⏻</button>
        </div>
      </div>
      <div class="w12-sm-main">
        <input id="w12Search" class="w12-sm-search" type="search" placeholder="Search apps...">
        <div style="font-size:9px;font-weight:700;color:#93c5fd;letter-spacing:.06em">PINNED APPS</div>
        <div class="w12-sm-grid" id="winStartIcons"></div>
        <div class="w12-sm-rec"><div style="font-size:9px;font-weight:700;color:#93c5fd;margin-bottom:2px">RECOMMENDED</div><div id="w12RecList" style="display:flex;flex-direction:column;gap:4px"></div></div>
      </div>
    </div>

    <div id="winNotifPop" class="w12-notif"></div>

    <div class="w12-dock">
      <div class="w12-island">
        <button type="button" id="winStartBtn" class="w12-start" aria-label="Start"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.6"/><rect x="13" y="3" width="8" height="8" rx="1.6"/><rect x="3" y="13" width="8" height="8" rx="1.6"/><rect x="13" y="13" width="8" height="8" rx="1.6"/></svg></button>
        <button type="button" id="winSearchPill" class="w12-tb-search" title="Cari Aplikasi">⌕ Cari</button>
        <div id="winTaskApps" style="display:flex;align-items:center;gap:2px"></div>
      </div>
      <div class="w12-island">
        <span id="msNetDot" class="w12-dot" title="Status Online"></span>
        <button type="button" id="msSyncBtn" class="w12-tray-btn" title="Sync In-Place">
          <svg id="msSyncIcon" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
          <span id="msSyncBadge" class="w12-sbadge"></span>
        </button>
        <button type="button" id="msBellBtn" class="w12-tray-btn" title="Notifikasi">
          <svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 11-6 0"/></svg>
          <span id="msBellDot" style="position:absolute;top:4px;right:5px;width:6px;height:6px;border-radius:50%;background:#fb7185"></span>
        </button>
        <div class="w12-tclk"><b id="winClkTime">--:--</b><span id="winClkDate">--/--</span></div>
      </div>
    </div>
  </div>`;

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
  async function executeInPlaceSync() {
    updateSyncTask(1);
    try {
      await clearBrowserCaches(); const tasks = [];
      if (navigator.onLine) { tasks.push(syncAll(true)); tasks.push(loadStock(false)); }
      window.startLiveGpsTracking?.(true);
      if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap();
      if (typeof window.manualSyncAll === 'function') tasks.push(Promise.resolve(window.manualSyncAll()));
      await Promise.allSettled(tasks); renderPerf(); renderRecs();
      toast('Data berhasil disinkronisasi langsung!', 'success');
    } catch (e) { toast('Sinkronisasi gagal: ' + (e?.message || e), 'warning'); }
    finally { setTimeout(() => updateSyncTask(-1), 250); }
  }
  function closePopups() { startOpen = false; notifOpen = false; $('winStartMenu')?.classList.remove('open'); $('winStartBtn')?.classList.remove('open'); $('winNotifPop')?.classList.remove('open'); }
  window.openMobWin = function (id) {
    closePopups(); if (id === 'whatsapp') return openWhatsApp();
    const app = APPS.find(a => a.id === id) || APPS[0];
    $('winApp')?.classList.remove('closed'); $('winTitleTxt').textContent = app.name;
    const ti = $('winTitleIco'); ti.style.background = app.bg; ti.innerHTML = iconSvg(app.d);
    ['home','callsheet','maps','kpp','program','files','user'].forEach(k => $(`msTab-${k}`)?.classList.toggle('ms-hide', k !== id));
    document.querySelectorAll('.w12-tb-app').forEach(b => b.classList.toggle('act', b.dataset.app === id));
    if (id === 'home') renderPerf(); if (id === 'callsheet') renderHistory();
    if (id === 'maps') { window.startLiveGpsTracking?.(); updateMap(); }
    if (id === 'program' && !stockCache.length && navigator.onLine) loadStock(false);
  };
  window.switchMobileTab = window.openMobWin;
  const hideWin = () => { $('winApp')?.classList.add('closed'); document.querySelectorAll('.w12-tb-app').forEach(b => b.classList.remove('act')); };

  function buildIcons(filter = '') {
    const q = filter.trim().toLowerCase();
    const ic = a => `<button type="button" class="w12-ico" data-app="${a.id}"><span class="w12-ico-b" style="background:${a.bg}">${iconSvg(a.d)}</span><span>${a.short}</span></button>`;
    if (!q) {
      $('winDeskIcons').innerHTML = APPS.map(ic).join('');
      $('winTaskApps').innerHTML = ['home','callsheet','files','whatsapp'].map(id => { const a = APPS.find(x => x.id === id); return `<button type="button" class="w12-tb-app ${id==='whatsapp'?'wa':''}" data-app="${a.id}" title="${a.name}">${iconSvg(a.d)}</button>`; }).join('');
    }
    const list = q ? APPS.filter(a => a.name.toLowerCase().includes(q) || a.short.toLowerCase().includes(q)) : APPS;
    $('winStartIcons').innerHTML = list.length ? list.map(ic).join('') : `<div style="grid-column:1/-1;font-size:10px;color:#94a3b8;text-align:center;padding:8px">Tidak ditemukan</div>`;
    document.querySelectorAll('[data-app]').forEach(el => { el.onclick = () => window.openMobWin(el.dataset.app); });
  }
  function renderPickedFiles(files) {
    pickedFiles = Array.from(files || []); $('msFileCnt').textContent = pickedFiles.length;
    const el = $('msFileList'); if (!pickedFiles.length) return (el.innerHTML = 'Belum ada file dipilih.');
    el.innerHTML = `<div class="ms-fgrid">` + pickedFiles.slice(0, 24).map(f => {
      const isImg = /^image\//.test(f.type), url = isImg ? URL.createObjectURL(f) : '';
      return `<div class="ms-fcard">${isImg ? `<img src="${url}" alt="">` : `<div style="height:78px;border-radius:5px;background:rgba(56,189,248,.16);display:flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:5px">📄</div>`}<b>${esc(f.name)}</b><span style="color:#94a3b8;font-size:8.5px">${fmtB(f.size)}</span></div>`;
    }).join('') + `</div>`;
  }
  function updateClock() {
    const n = new Date(), p = x => String(x).padStart(2, '0'), hm = `${p(n.getHours())}:${p(n.getMinutes())}`;
    const days = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'], mons = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    if ($('w12BigClk')) $('w12BigClk').textContent = hm;
    if ($('w12BigDate')) $('w12BigDate').textContent = `${days[n.getDay()]}, ${n.getDate()} ${mons[n.getMonth()]} ${n.getFullYear()}`;
    if ($('winClkTime')) $('winClkTime').textContent = hm;
    if ($('winClkDate')) $('winClkDate').textContent = `${p(n.getDate())}/${p(n.getMonth() + 1)}`;
  }
  const renderNotifs = () => { $('winNotifPop').innerHTML = `<div style="font-size:9px;font-weight:700;color:#93c5fd;margin-bottom:4px">NOTIFIKASI MASUK</div>` + notifs.map(n => `<div class="w12-notif-it">${esc(n.t)}<small>${esc(n.time)}</small></div>`).join(''); };
  const getDrafts = () => { try { return JSON.parse(localStorage.getItem(K_DRAFTS) || '[]'); } catch { return []; } };
  const setDrafts = a => { localStorage.setItem(K_DRAFTS, JSON.stringify(a)); renderRecs(); };
  function renderRecs() {
    const el = $('w12RecList'); if (!el) return; const d = getDrafts().slice(0, 2);
    el.innerHTML = d.length ? d.map(r => `<div class="w12-rec-it"><span>${esc(r.outlet_name)}</span><span style="color:${r.synced?'#6ee7b7':'#fcd34d'}">${r.synced?'OK':'Draft'}</span></div>`).join('') : `<div class="w12-rec-it" style="color:#94a3b8"><span>Belum ada aktivitas</span><span>-</span></div>`;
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
    r.onload = e => { const img = new Image(); img.onload = () => { const m = 1024; let w = img.width, h = img.height; if (w > m || h > m) { const s = m / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); } const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img,0,0,w,h); const d = c.toDataURL('image/jpeg',0.65); cb(d); const pv = $(prevId); if (pv) { pv.src = d; pv.style.display = 'block'; } toast(`Foto siap (~${Math.round(d.length*0.75/1024)} KB)`, 'info'); }; img.src = e.target.result; };
    r.readAsDataURL(f);
  }
  async function syncOne(id) {
    const arr = getDrafts(), r = arr.find(x => x.local_id === id); if (!r || r.synced) return false;
    try { const res = await fetch(API_INPUT, { method:'POST', headers:authH(), body:JSON.stringify(r) }); if (!res.ok) return false; r.synced = true; r.photo_base64 = ''; setDrafts(arr); renderHistory(); renderPerf(); return true; } catch { return false; }
  }
  async function syncAll(quiet = false) {
    if (!navigator.onLine) { if (!quiet) toast('Offline: draft aman tersimpan', 'warning'); return; }
    const p = getDrafts().filter(x => !x.synced); if (!p.length) { if (!quiet) toast('Semua draft sudah terkirim', 'info'); return; }
    let ok = 0; for (const r of p) if (await syncOne(r.local_id)) ok++;
    if (!quiet || ok > 0) toast(ok ? `${ok} data terkirim` : 'Gagal sync / endpoint belum siap', ok ? 'success' : 'error');
  }
  const renderHistory = () => { const el = $('msHistList'); if (!el) return; const a = getDrafts(); el.innerHTML = a.length ? a.slice(0,40).map(r => `<div class="ms-item"><div class="ms-row"><b>${esc(r.outlet_name)}</b><span class="ms-pill ${r.synced?'p-ok':'p-wait'}">${r.synced?'Terkirim':'Pending'}</span></div><div style="color:#94a3b8;margin-top:2px">${esc(r.report_type)} • ${esc(r.brand||'-')} • ${r.qty_pack||0} • ${esc(r.created_at)}</div>${r.note?`<div style="margin-top:2px">${esc(r.note)}</div>`:''}</div>`).join('') : 'Belum ada riwayat input.'; };
  function updateMap() {
    const img = $('msMapImg'), emp = $('msMapEmpty'), txt = $('msGpsTxt'); if (!txt) return;
    const lat = Number(window.state?.lat), lng = Number(window.state?.lng), ok = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
    if (!ok) { img?.classList.add('ms-hide'); emp?.classList.remove('ms-hide'); txt.textContent = 'Lat/Lng: Belum terdeteksi'; return; }
    txt.textContent = `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}`;
    const z = 16, n = Math.pow(2, z), x = Math.floor(((lng + 180) / 360) * n), y = Math.floor(((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * n);
    const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    if (img.dataset.src !== url) { img.dataset.src = url; img.onload = () => { img.classList.remove('ms-hide'); emp?.classList.add('ms-hide'); }; img.onerror = () => { img.classList.add('ms-hide'); emp?.classList.remove('ms-hide'); }; img.src = url; }
  }
  async function loadStock(msg) {
    if (!navigator.onLine) { if (msg) toast('Offline: memakai cache lokal', 'info'); return; }
    if ($('msStkList')) $('msStkList').textContent = 'Memuat data...';
    try {
      const wh = curUser?.wh, whQ = wh && wh !== '-' ? `&wh=${encodeURIComponent(wh)}` : '';
      const [pR, sR] = await Promise.all([fetch(`${API_PROD}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${API_STOCK}?limit=5000${whQ}&_t=${Date.now()}`, { cache:'no-store' })]);
      const pJ = await pR.json().catch(() => ({})), sJ = await sR.json().catch(() => ({})), pM = {};
      (Array.isArray(pJ) ? pJ : (pJ.rows || [])).forEach(p => { const c = String(p.prod_code || p['Prod. Code'] || '').trim().toUpperCase(); if (c) pM[c] = p.prod_name || p['Prod. Name'] || p.brand || c; });
      const agg = {}; (sJ.rows || []).forEach(r => { const c = String(r['Prod. Code'] || r.prod_code || '').trim().toUpperCase(), b = pM[c] || r['Prod. Name'] || r.prod_name || c, av = Number(r['Avail Qty.'] || r.avail_qty || 0), ppb = Number(r['Packs per Box'] || r.packs_per_box || 0); if (!agg[b]) agg[b] = { brand:b, pack:0, box:0 }; agg[b].pack += av; if (ppb > 0) agg[b].box += av / ppb; });
      stockCache = Object.values(agg).sort((a,b) => b.pack - a.pack); localStorage.setItem(K_STOCK, JSON.stringify(stockCache)); fillBrands(); renderStock(); renderPerf();
      if (msg) toast(`Data diperbarui (${stockCache.length} brand)`);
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
      installFetchHook(); buildIcons(); renderNotifs(); renderRecs(); updateClock();
      if (!clkTimer) clkTimer = setInterval(updateClock, 15000);
      $('w12Search').oninput = e => buildIcons(e.target.value);
      $('msFilePick').onchange = e => renderPickedFiles(e.target.files);
      $('msDirPick').onchange = e => renderPickedFiles(e.target.files);
      $('msWaQuickBtn').onclick = () => openWhatsApp();
      $('winMinBtn').onclick = hideWin; $('winCloseBtn').onclick = hideWin;
      $('winMaxBtn').onclick = () => { winMax = !winMax; $('winApp').classList.toggle('max', winMax); };
      const toggleStart = e => { e?.stopPropagation?.(); notifOpen = false; $('winNotifPop').classList.remove('open'); startOpen = !startOpen; $('winStartMenu').classList.toggle('open', startOpen); $('winStartBtn').classList.toggle('open', startOpen); if (startOpen) setTimeout(() => $('w12Search')?.focus(), 50); };
      $('winStartBtn').onclick = toggleStart;
      $('winSearchPill').onclick = toggleStart;
      $('msBellBtn').onclick = e => { e.stopPropagation(); startOpen = false; $('winStartMenu').classList.remove('open'); $('winStartBtn').classList.remove('open'); notifOpen = !notifOpen; $('winNotifPop').classList.toggle('open', notifOpen); $('msBellDot').style.display = 'none'; };
      $('winDesk').addEventListener('click', e => { if (e.target.id === 'winDesk' || e.target.id === 'winDeskIcons') closePopups(); });
      $('msSyncBtn').onclick = executeInPlaceSync;
      $('msCallPhoto').onchange = e => compressImg(e.target, 'msCallPrev', d => { photoCall = d; });
      $('msKppPhoto').onchange = e => compressImg(e.target, 'msKppPrev', d => { photoKpp = d; });
      $('msCallSave').onclick = async () => {
        const out = $('msCallOut').value.trim(); if (!out) return toast('Nama Outlet wajib diisi', 'warning');
        const rec = { local_id:'C'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:$('msCallType').value, outlet_name:out, brand:$('msCallBrand').value.trim(), qty_pack:Number($('msCallQty').value||0), note:$('msCallNote').value.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoCall, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msCallOut','msCallBrand','msCallQty','msCallNote','msCallPhoto'].forEach(i => $(i).value = ''); photoCall = ''; $('msCallPrev').style.display = 'none';
        toast('Callsheet tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerf();
      };
      $('msKppSave').onclick = async () => {
        const out = $('msKppOut').value.trim(); if (!out) return toast('ID/Nama Outlet KPP wajib diisi', 'warning');
        const chk = [$('msKppSign').checked?'Signage:OK':'Signage:NO', $('msKppDisp').checked?'Display:OK':'Display:NO', $('msKppStk').checked?'Stok:OK':'Stok:NO'].join(', ');
        const rec = { local_id:'K'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:'KPP', outlet_name:out, brand:$('msKppStat').value, qty_pack:0, note:`[${chk}] ${$('msKppNote').value.trim()}`.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoKpp, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msKppOut','msKppNote','msKppPhoto'].forEach(i => $(i).value = ''); $('msKppSign').checked = $('msKppDisp').checked = $('msKppStk').checked = false; photoKpp = ''; $('msKppPrev').style.display = 'none';
        toast('KPP Inspection tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerf();
      };
      $('msStkRefBtn').onclick = () => loadStock(true); $('msStkSearch').oninput = renderStock;
      $('msGpsRefBtn').onclick = () => { window.startLiveGpsTracking?.(true); updateMap(); toast('Memperbarui GPS...', 'info'); };
      $('msGpsExtBtn').onclick = () => { const la = window.state?.lat, ln = window.state?.lng; if (la == null || ln == null) return toast('GPS belum aktif', 'warning'); window.open(`https://maps.google.com/?q=${la},${ln}`, '_blank'); };
      const doLogout = () => { if (!confirm('Keluar dari akun ini?')) return; localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload(); };
      $('msLogoutBtn').onclick = doLogout; $('winSmPower').onclick = doLogout;
      const updNet = () => $('msNetDot')?.classList.toggle('off', !navigator.onLine);
      window.addEventListener('online', () => { updNet(); executeInPlaceSync(); }); window.addEventListener('offline', updNet); updNet();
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