// =========================================================================
// QMAPS MODULE: USER INFORMATION (CV + MTD VS L3M & OPLAN + REPORT MNT.)
// File: qmaps/js/user-information.js
// =========================================================================
(function () {
  window.__QMAPS_USER_INFO_LOADED__ = true;
  let profLeafletMap = null, profLeafletMarker = null, profOriginMarker = null, profRouteLayer = null;
  let lastCoord = [-3.410452, 114.672451], viewingUser = null, isReadOnlyView = false, avatarReqId = 0, mountTimer = null, perfReqId = 0;
  const BC_TEXT = '[RMUM20104A] System Manager > User Information.';
  const API_BASE = 'https://ktng.asia/api/users';

  const STYLE_CSS = `
    #tab-profile{background:linear-gradient(155deg,#081529 0%,#0f2342 52%,#071120 100%);color:#e2e8f0}
    @keyframes uiArcSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
    .ui-layout{display:grid;grid-template-columns:1fr;gap:10px;width:100%;flex:1;min-height:0}
    @media (min-width:1024px){.ui-layout{grid-template-columns:248px 1fr 264px;grid-template-rows:auto 1fr;align-items:stretch}.ui-cv-col{grid-row:1/3}.ui-perf-slot{grid-column:2/4}}
    .ui-cv-col{position:relative;display:flex;flex-direction:column;min-height:0}
    .ui-cv-outer{position:relative;width:100%;flex:1;min-height:0;display:flex;flex-direction:column;background:linear-gradient(180deg,#0d2244 0%,#163a70 58%,#0c1d38 100%);border-radius:12px 12px 34px 34px;border:1px solid rgba(96,165,250,.28);box-shadow:0 12px 28px rgba(2,6,23,.45),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden;padding-bottom:10px}
    .ui-cv-inner{position:relative;z-index:2;width:100%;display:flex;flex-direction:column;align-items:center;text-align:center;padding:12px 14px;background:linear-gradient(180deg,#0b1d3a 0%,#112a52 78%,#0e2446 100%);border-radius:12px 12px 30px 30px;border-bottom:1px solid rgba(125,211,252,.22);box-shadow:0 8px 18px rgba(2,6,23,.38)}
    .ui-cv-ring{position:relative;width:96px;height:96px;border-radius:9999px;padding:3px;background:linear-gradient(145deg,#38bdf8 0%,#2563eb 55%,#1e3a8a 100%);box-shadow:0 0 16px rgba(56,189,248,.22),0 6px 14px rgba(2,6,23,.5);display:flex;align-items:center;justify-content:center;margin-bottom:6px;transition:all .25s ease}
    #profileAvatarWrapper{width:100%!important;height:100%!important;border-radius:9999px!important;background:radial-gradient(circle at 50% 35%,#163054 0%,#09162b 100%)!important;display:flex!important;align-items:flex-end!important;justify-content:center!important;overflow:hidden!important}
    #profileAvatarWrapper img{width:100%!important;height:100%!important;object-fit:contain!important;object-position:bottom center!important;-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%);mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%)}
    .ui-cv-div{display:flex;align-items:center;gap:8px;width:84%;margin:6px 0 4px;font-size:8px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#93c5fd}
    .ui-cv-div::before,.ui-cv-div::after{content:'';flex:1;height:1px;background:rgba(147,197,253,.28)}
    .ui-cv-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;width:90%;padding-top:8px}
    .ui-cv-access{position:relative;z-index:2;padding:4px 14px;display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;text-align:center}
    .ui-cv-contact-item{display:flex;flex-direction:column;align-items:center;gap:2px;width:100%}
    .ui-ico-btn{width:30px;height:30px;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;transition:transform .15s}
    .ui-ico-btn:hover{transform:scale(1.08)}
    .ui-ico-wa{background:rgba(16,185,129,.18);border:1px solid rgba(52,211,153,.5);color:#34d399}
    .ui-ico-mail{background:rgba(56,189,248,.16);border:1px solid rgba(125,211,252,.48);color:#7dd3fc}
    .ui-cv-val{width:100%;text-align:center;font-size:9.5px;font-weight:700;color:#e0f2fe;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ui-email-row{display:flex;align-items:center;gap:5px;width:100%}
    #profEmailEditRow.hidden,#profEmailDisplay.hidden,#profEmailLinkBtn.hidden,#profBackToOrgBtn.hidden,#openProfileCameraTabBtn.hidden,#logoutBtn.hidden{display:none!important}
    .ui-email-inp{flex:1;min-width:0;background:rgba(7,18,36,.68);border:1px solid rgba(125,211,252,.28);border-radius:6px;padding:4px 7px;font-size:9.5px;font-weight:600;color:#f8fafc;outline:none}
    .ui-save-btn{flex-shrink:0;background:rgba(16,185,129,.2);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;font-size:8.5px;font-weight:700;padding:4px 8px;border-radius:6px;cursor:pointer}
    .ui-arch-box{margin-top:auto;padding:6px 12px 4px;display:flex;flex-direction:column;align-items:center;gap:4px;width:100%;position:relative;z-index:2;flex-shrink:0}
    .ui-cube-wrap{position:relative;display:flex;align-items:center;justify-content:center;width:36px;height:36px}
    .ui-cube-wrap::before{content:'';position:absolute;inset:-4px;border-radius:9999px;background:conic-gradient(from 0deg,transparent 0 18%,rgba(56,189,248,.92) 24%,transparent 31% 66%,rgba(125,211,252,.98) 73%,transparent 81%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px));mask:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px));animation:uiArcSpin 2.3s linear infinite;pointer-events:none}
    .ui-cube-logo{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 2px 6px rgba(2,6,23,.6))}
    .ui-cv-note{font-size:8px;font-weight:700;color:#bae6fd;opacity:.88;text-align:center;line-height:1.2}
    #tab-profile.is-fs .ui-cv-ring{width:120px;height:120px}
    #tab-profile.is-fs .ui-cube-wrap{width:70px;height:70px}
    .ui-card{position:relative;background:linear-gradient(165deg,rgba(15,35,68,.92) 0%,rgba(9,22,44,.95) 100%);border:1px solid rgba(96,165,250,.26);border-radius:10px;box-shadow:0 10px 26px rgba(2,6,23,.4),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden}
    .ui-head{padding:6px 11px;background:linear-gradient(90deg,rgba(12,34,68,.95),rgba(23,61,116,.85));border-bottom:1px solid rgba(96,165,250,.22);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;flex-wrap:wrap}
    .ui-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:9px}
    @media (min-width:768px){.ui-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
    .ui-tile{background:rgba(7,18,36,.68);border:1px solid rgba(148,163,184,.18);border-radius:7px;padding:6px 8px;min-width:0}
    .ui-lbl{font-size:8px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#7dd3fc;margin-bottom:2px}
    .ui-val{font-size:10px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ui-sum-bar{background:linear-gradient(90deg,rgba(14,116,144,.22),rgba(30,58,138,.28));border:1px solid rgba(56,189,248,.34);border-radius:7px;padding:6px 9px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px}
    .ui-btn-p{background:linear-gradient(180deg,#0284c7 0%,#0369a1 100%);border:1px solid rgba(125,211,252,.5);color:#fff;font-size:9.5px;font-weight:700;padding:5px 10px;border-radius:9999px;cursor:pointer}
    .ui-btn-o{background:rgba(225,29,72,.14);border:1px solid rgba(251,113,133,.48);color:#fda4af;font-size:9.5px;font-weight:700;padding:5px 10px;border-radius:9999px;cursor:pointer}
    .ui-map-box{display:flex;flex-direction:column;min-height:224px;height:100%}
    .ui-map-stage{position:relative;flex:1;min-height:186px;width:100%}
    #profLocalLeafletMap{position:absolute;inset:0;background:#091220!important;z-index:1}
    #profLocalLeafletMap .leaflet-tile-pane{filter:invert(100%) hue-rotate(180deg) brightness(86%) contrast(94%) saturate(72%)}
    #profLocalLeafletMap .leaflet-control-zoom{border:1px solid rgba(148,163,184,.3)!important;border-radius:7px!important;overflow:hidden;margin:8px!important}
    #profLocalLeafletMap .leaflet-control-zoom a{background:rgba(10,24,48,.9)!important;color:#e2e8f0!important;border-bottom:1px solid rgba(148,163,184,.22)!important;width:24px!important;height:24px!important;line-height:24px!important;font-size:13px!important}
    #profLocateHereBtn{position:absolute;right:8px;bottom:8px;z-index:450;width:32px;height:32px;border-radius:8px;background:rgba(15,23,42,.72);backdrop-filter:blur(8px);border:1px solid rgba(125,211,252,.55);color:#7dd3fc;display:flex;align-items:center;justify-content:center;cursor:pointer}
    #profLocateHereBtn.is-dir{background:rgba(2,132,199,.88);border-color:#bae6fd;color:#fff}
    .ui-user-pin-icon{background:transparent!important;border:none!important}
    .ui-user-pin{position:relative;width:44px;height:52px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.55))}
    .ui-user-pin-img{position:absolute;top:5px;left:6px;width:32px;height:32px;border-radius:9999px;object-fit:cover;background:#0f2544;border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#bae6fd;font-size:11px;font-weight:800;overflow:hidden}
    .ui-perf-slot{display:flex;flex-direction:column;min-height:248px}
    .ui-kpi-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    @media (min-width:768px){.ui-kpi-row{grid-template-columns:repeat(5,minmax(0,1fr))}}
    .ui-kpi{background:rgba(7,18,36,.72);border:1px solid rgba(96,165,250,.22);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:2px}
    .ui-kpi-bar{height:4px;border-radius:9999px;background:rgba(148,163,184,.2);overflow:hidden;margin-top:3px}
    .ui-kpi-fill{height:100%;border-radius:9999px}
    .ui-charts-grid{display:grid;grid-template-columns:1fr;gap:8px;flex:1;min-height:0}
    @media (min-width:960px){.ui-charts-grid{grid-template-columns:1.08fr 0.9fr 1.38fr}}
    .ui-panel{background:rgba(7,18,36,.62);border:1px solid rgba(148,163,184,.18);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;min-width:0}
    .ui-ptitle{font-size:8.5px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:#7dd3fc;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;gap:4px}
    .ui-mtx{width:100%;border-collapse:collapse;font-size:9px}
    .ui-mtx th{text-align:left;color:#93c5fd;font-size:7.5px;text-transform:uppercase;letter-spacing:.05em;padding:3px 3px;border-bottom:1px solid rgba(148,163,184,.22);white-space:nowrap}
    .ui-mtx td{padding:4.5px 3px;border-bottom:1px solid rgba(148,163,184,.12);color:#e2e8f0;white-space:nowrap}
    .ui-dot{width:7px;height:7px;border-radius:9999px;display:inline-block}
  `;

  function injectStyle() {
    let s = document.getElementById('qmapsUserInfoStyle');
    if (!s) { s = document.createElement('style'); s.id = 'qmapsUserInfoStyle'; document.head.appendChild(s); }
    s.textContent = STYLE_CSS;
  }

  const syncFsState = () => document.getElementById('tab-profile')?.classList.toggle('is-fs', Boolean(document.fullscreenElement || window.innerHeight >= screen.height - 8));
  const tile = (lbl, id, cls = '', span = '') => `<div class="ui-tile ${span}"><div class="ui-lbl">${lbl}</div><div id="${id}" class="ui-val ${cls}">-</div></div>`;
  const norm = (v) => String(v || '').trim().toUpperCase();
  const fmtN = (n, d = 0) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  const calcGr = (cur, base) => base > 0 ? Math.round(((cur - base) / base) * 100) : (cur > 0 ? 100 : 0);
  const calcAch = (cur, tgt) => tgt > 0 ? Math.round((cur / tgt) * 100) : 0;
  const grCol = (gr) => gr >= 0 ? '#34d399' : gr >= -10 ? '#fbbf24' : '#fb7185';
  const achCol = (p) => p >= 95 ? '#34d399' : p >= 80 ? '#fbbf24' : '#fb7185';
  const grTag = (gr) => `<span style="color:${grCol(gr)}">${gr >= 0 ? '▲' : '▼'}${gr >= 0 ? '+' : ''}${gr}%</span>`;

  const HERE_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><path stroke-linecap="round" d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22"/></svg>`;
  const DIR_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11" fill="currentColor" fill-opacity=".22"/></svg>`;
  const WA_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.04 0C5.47 0 .12 5.35.12 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.28-1.65a11.9 11.9 0 0 0 5.76 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.45-8.42zM12.05 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.63-.24-.37a9.87 9.87 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.91 9.88z"/></svg>`;
  const MAIL_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`;

  const SECTION_HTML = `
  <section id="tab-profile" class="hidden flex-1 flex-col min-h-0 p-2.5 overflow-y-auto">
    <div class="ui-layout">
      <div class="ui-cv-col">
        <div class="ui-cv-outer">
          <div class="ui-cv-inner">
            <div class="ui-cv-ring"><div id="profileAvatarWrapper" class="text-sky-300"></div></div>
            <div id="profFullName" class="text-[12px] font-extrabold text-white tracking-wide truncate max-w-full">-</div>
            <div id="profPosition" class="text-[9px] font-bold text-amber-300 uppercase tracking-wider mt-0.5 truncate max-w-full">-</div>
            <div class="ui-cv-div">PROFILE</div>
            <div id="profileStatusPill" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900/70 border border-slate-500/40 text-[8.5px] font-bold text-amber-300">Foto Profil Belum Dilengkapi</div>
            <div class="ui-cv-btns"><button id="openProfileCameraTabBtn" type="button" class="ui-btn-p">Ganti Foto</button><button id="logoutBtn" type="button" class="ui-btn-o">Sign-Out</button></div>
          </div>
          <div class="ui-cv-access">
            <div class="ui-cv-div" style="margin:6px 0 2px">QUICK ACCESS</div>
            <div class="ui-cv-contact-item"><a id="profWaLinkBtn" href="#" title="WhatsApp" class="ui-ico-btn ui-ico-wa">${WA_SVG}</a><div id="profCvPhone" class="ui-cv-val">-</div></div>
            <div class="ui-cv-contact-item">
              <a id="profEmailLinkBtn" href="#" title="Email" class="ui-ico-btn ui-ico-mail hidden">${MAIL_SVG}</a>
              <div id="profEmailDisplay" class="ui-cv-val hidden"></div>
              <div id="profEmailEditRow" class="ui-email-row"><input id="profEmailInput" type="email" placeholder="nama@perusahaan.com" class="ui-email-inp" /><button id="profSaveEmailBtn" type="button" class="ui-save-btn">Save</button></div>
            </div>
          </div>
          <div class="ui-arch-box"><div class="ui-cube-wrap"><img src="assets/ry-cube.png" alt="RY Cube" class="ui-cube-logo" onerror="this.src='ry-cube.png'" /></div><div class="ui-cv-note">Enterprise Q-Maps Architecture</div></div>
        </div>
      </div>

      <div class="ui-card flex flex-col">
        <div class="ui-head">
          <span class="text-[10.5px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-sky-400/20 border border-sky-300/40 text-sky-200 inline-flex items-center justify-center text-[9px]">▸</span>User Information</span>
          <div class="flex items-center gap-1.5"><button id="profBackToOrgBtn" type="button" class="hidden text-[9px] font-bold text-sky-200 bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 rounded-full cursor-pointer">← Kembali</button><span id="profSessionBadge" class="text-[9px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full">ACTIVE SESSION</span></div>
        </div>
        <div class="ui-grid flex-1 content-center">
          ${tile('Employee No.', 'profNik', 'text-amber-300')}${tile('User / Region', 'profRegion')}${tile('Unit', 'profUnit')}${tile('AMO', 'profAmo')}
          ${tile('Warehouse', 'profWh')}${tile('Phone Number', 'profPhone')}${tile('Login Date', 'profLoginDate', 'text-emerald-300')}${tile('GPS Coordinate', 'profLoginLocation', 'text-[9.5px] text-sky-200')}
          <div class="col-span-2 md:col-span-4 ui-sum-bar">
            <div class="min-w-0 flex-1"><div class="ui-lbl" style="margin-bottom:1px">Executive Summary (Report MNT. • MTD vs OPlan &amp; L3M)</div><div id="profPerfSummaryText" class="text-[9.5px] font-semibold text-sky-100 leading-snug">Memuat ringkasan performa...</div></div>
            <span id="profPerfGradeBadge" class="shrink-0 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold border border-sky-400/40 bg-slate-950/60 text-sky-200">-</span>
          </div>
        </div>
      </div>

      <div class="ui-card ui-map-box">
        <div class="ui-head"><span id="profMapTitle" class="text-[10px] font-extrabold text-sky-100 truncate">▸ My Location</span><span id="profLocationCoordBadge" class="text-[8.5px] font-bold text-amber-300 bg-slate-950/70 border border-sky-400/35 px-1.5 py-0.5 rounded-full truncate max-w-[135px]">-</span></div>
        <div class="ui-map-stage"><div id="profLocalLeafletMap"></div><button id="profLocateHereBtn" type="button" title="Fokus ke Lokasi Saya">${HERE_SVG}</button></div>
      </div>

      <div id="userMonthlyPerformanceSlot" class="ui-card ui-perf-slot">
        <div class="ui-head">
          <span class="text-[10.5px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 inline-flex items-center justify-center text-[9px]">▸</span>Performance Overview — Report MNT. (MTD vs OPlan &amp; L3M)</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span id="profPerfScopeBadge" class="text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-indigo-400/40 bg-indigo-500/20 text-indigo-200">SCOPE: -</span>
            <span id="profPerfPeriodBadge" class="text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-sky-400/35 bg-sky-500/15 text-sky-200">-</span>
            <span id="profPerfSourceBadge" class="text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-amber-400/35 bg-amber-500/15 text-amber-200">LOADING</span>
          </div>
        </div>
        <div id="profPerfBody" class="p-2.5 flex flex-col gap-2 flex-1 min-h-0"></div>
      </div>
    </div>
  </section>`;

  const setBreadcrumb = (t) => { const el = document.getElementById('gnisBreadcrumbTitle'); if (el) el.textContent = t; };
  const getLoggedUser = () => { if (window.state?.currentUser) return window.state.currentUser; try { return JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) { return null; } };
  const parseLatLng = (s) => { const m = String(s || '').trim().match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/); return m ? [parseFloat(m[1]), parseFloat(m[2]), m[1], m[2]] : null; };
  const clearRouteLayers = () => { if (profRouteLayer && profLeafletMap) { profLeafletMap.removeLayer(profRouteLayer); profRouteLayer = null; } if (profOriginMarker && profLeafletMap) { profLeafletMap.removeLayer(profOriginMarker); profOriginMarker = null; } };

  function getMonthWindowWita() {
    const now = new Date(Date.now() + 8 * 36e5), y = now.getUTCFullYear(), m = now.getUTCMonth(), list = [];
    for (let i = 3; i >= 0; i--) {
      const d = new Date(Date.UTC(y, m - i, 1));
      list.push({ ym: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, lbl: i === 0 ? 'MTD' : d.toLocaleString('id-ID', { month: 'short', timeZone: 'UTC' }).toUpperCase(), full: d.toLocaleString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase() });
    }
    return { cur: list[3], l3m: list.slice(0, 3), all: list };
  }

  async function resolveOrgScope(u) {
    const pos = norm(u?.position), nik = norm(u?.nik), name = norm(u?.name), reg = norm(u?.region), wh = norm(u?.wh);
    if (!window.__qmsOrgCache) {
      try { const j = await (await fetch('/api/org-structure', { cache: 'no-store' })).json(); if (Array.isArray(j?.users)) window.__qmsOrgCache = j.users; } catch (_) {}
    }
    const allUsers = Array.isArray(window.__qmsOrgCache) ? window.__qmsOrgCache : [];
    const allSr = allUsers.filter(x => { const p = norm(x.position); return ['SR-RT', 'SR-WS', 'SR-MO', 'SR'].includes(p) || p.startsWith('SR-'); });
    const isAllAmo = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS', 'MD'].includes(pos);
    let vis = [], label = `REGION • ${u?.region || '-'}`, whFilter = '';
    if (isAllAmo) { vis = allSr; label = `ALL AMO${vis.length ? ` • ${vis.length} SR` : ''}`; }
    else if (pos === 'HOD') { vis = allSr.filter(s => norm(s.wh) === wh); whFilter = u?.wh || ''; label = `WH ${u?.wh || '-'}${vis.length ? ` • ${vis.length} SR` : ''}`; }
    else if (pos === 'SPV-WS' || pos === 'SPV-RT' || pos.startsWith('SPV')) { vis = allSr.filter(s => (nik && norm(s.nik_leader) === nik) || (name && norm(s.leader) === name) || (reg && norm(s.leader) === reg)); label = `TIM SPV • ${vis.length} SR`; }
    else { vis = reg ? [{ region: u.region }] : []; }
    const regionSet = new Set(vis.map(s => norm(s.region)).filter(Boolean));
    if (!regionSet.size && (pos.startsWith('SR') || !pos) && reg) regionSet.add(reg);
    return { pos, isAllAmo, whFilter, regionSet, srCount: vis.length || (isAllAmo ? 10 : 1), label };
  }

  function pickOplanTargets(targetsObj, scope, cur, l3m) {
    const entries = Object.entries(targetsObj || {}).map(([k, v]) => [norm(k), Number(v) || 0]);
    const findVal = (regexList) => {
      for (const re of regexList) {
        const hit = entries.find(([k, v]) => v > 0 && re.test(k));
        if (hit) return hit[1];
      }
      return 0;
    };
    const scopeKeys = [...scope.regionSet, norm(scope.whFilter)].filter(Boolean);
    const volByKey = scopeKeys.reduce((sum, sk) => sum + (Number(targetsObj?.[sk]) || Number(targetsObj?.[`VOL_${sk}`]) || 0), 0);
    const vol = volByKey > 0 ? volByKey : (findVal([/VOL|VOLUME|TARGET_BIO|OPLAN_VOL/]) || Math.max(10, Math.round(Math.max(cur.vol, l3m.vol) * 1.12 * 10) / 10));
    const cm = findVal([/CALLMADE|OPLAN_CM|^CM$/]) || Math.max(20, Math.round(Math.max(cur.callmade, l3m.callmade) * 1.08));
    const ec = findVal([/EC_TARGET|OPLAN_EC|^EC$/]) || Math.max(10, Math.round(Math.max(cur.ec, l3m.ec) * 1.1));
    const ds = findVal([/DROPSIZE|OPLAN_DS|^DS$/]) || +(ec > 0 ? vol / ec : Math.max(cur.dropsize, l3m.dropsize)).toFixed(2);
    const dist = findVal([/DIST|ACTIVE_RO|OPLAN_DIST/]) || Math.min(cur.outletsTotal || 9999, Math.max(cur.distActive, Math.round((cur.outletsTotal || cur.distActive) * 0.85)));
    const sku = findVal([/SKU|ACTIVE_SKU|OPLAN_SKU/]) || Math.max(cur.skuActive, 18);
    const hasLive = volByKey > 0 || entries.some(([k, v]) => v > 0 && /OPLAN|VOL|CALLMADE|EC|DIST|DROPSIZE|SKU/.test(k));
    return { vol, cm, ec, ds, dist, sku, hasLive };
  }

  function readCmEcReportFromMemory(scope) {
    const raw = window.cmEcData || window.__CM_EC_DATA__ || window.state?.cmEcRows || null;
    if (!Array.isArray(raw) || !raw.length) return null;
    let cm = 0, ec = 0;
    const inScope = (r) => scope.isAllAmo || !scope.regionSet.size || scope.regionSet.has(norm(r.Region || r.region || r.REGION));
    raw.filter(inScope).forEach(r => {
      cm += Number(r.Callmade ?? r.callmade ?? r.CM ?? r.cm ?? 0) || 0;
      ec += Number(r['Effective Call'] ?? r.EC ?? r.ec ?? 0) || 0;
    });
    return (cm > 0 || ec > 0) ? { cm, ec } : null;
  }

  function buildBarChartSvg(barsData, l3mAvg, oplanVol) {
    const maxV = Math.max(...barsData.map(w => w.val), l3mAvg, oplanVol, 1) * 1.2;
    const W = 280, H = 114, pL = 30, pB = 18, pT = 10, bw = 36, gap = 18, yOf = (v) => pT + (H - pT - pB) * (1 - v / maxV);
    const ly = yOf(l3mAvg), oy = yOf(oplanVol);
    const bars = barsData.map((w, i) => {
      const x = pL + 10 + i * (bw + gap), y = yOf(w.val), h = Math.max(2, H - pB - y), col = w.isCur ? '#38bdf8' : '#1e40af';
      return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="4" fill="${col}" opacity="${w.isCur ? '.96' : '.78'}"/>
        <text x="${x + bw / 2}" y="${Math.max(9, y - 3)}" text-anchor="middle" fill="${w.isCur ? '#e0f2fe' : '#93c5fd'}" font-size="8" font-weight="700">${fmtN(w.val, 1)}</text>
        <text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" fill="${w.isCur ? '#38bdf8' : '#94a3b8'}" font-size="8" font-weight="800">${w.lbl}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-[114px]">
      <line x1="${pL}" y1="${H - pB}" x2="${W - 6}" y2="${H - pB}" stroke="rgba(148,163,184,.28)" stroke-width="1"/>
      <line x1="${pL}" y1="${oy}" x2="${W - 6}" y2="${oy}" stroke="#34d399" stroke-width="1.2" stroke-dasharray="3 2"/>
      <text x="${pL - 3}" y="${oy + 3}" text-anchor="end" fill="#34d399" font-size="6.8" font-weight="800">OPL</text>
      <line x1="${pL}" y1="${ly}" x2="${W - 6}" y2="${ly}" stroke="#fbbf24" stroke-width="1.2" stroke-dasharray="4 3"/>
      <text x="${pL - 3}" y="${ly + 3}" text-anchor="end" fill="#fbbf24" font-size="6.8" font-weight="800">L3M</text>${bars}</svg>`;
  }

  function buildDonutSvg(parts, centerTop, centerBot) {
    const tot = parts.reduce((s, p) => s + p.val, 0) || 1, R = 34, C = 2 * Math.PI * R; let off = 0;
    const arcs = parts.map(p => { const d = (p.val / tot) * C, el = `<circle cx="46" cy="46" r="${R}" fill="none" stroke="${p.col}" stroke-width="11" stroke-dasharray="${d.toFixed(2)} ${(C - d).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 46 46)"/>`; off += d; return el; }).join('');
    return `<svg viewBox="0 0 92 92" class="w-[86px] h-[86px] shrink-0">${arcs}<circle cx="46" cy="46" r="25" fill="#071224"/>
      <text x="46" y="44" text-anchor="middle" fill="#f8fafc" font-size="10.5" font-weight="800">${centerTop}</text>
      <text x="46" y="55" text-anchor="middle" fill="#7dd3fc" font-size="6.8" font-weight="700">${centerBot}</text></svg>`;
  }

  function renderPerfDashboard(cur, l3m, opl, barsData, win, scopeLabel, sourceLabel) {
    const body = document.getElementById('profPerfBody'), badge = document.getElementById('profPerfSourceBadge');
    const pBadge = document.getElementById('profPerfPeriodBadge'), sBadge = document.getElementById('profPerfScopeBadge');
    const sumEl = document.getElementById('profPerfSummaryText'), grdEl = document.getElementById('profPerfGradeBadge');
    if (!body) return;
    if (sBadge) sBadge.textContent = scopeLabel;
    if (pBadge) pBadge.textContent = `${win.cur.full} vs OPlan & L3M`;
    if (badge) { badge.textContent = sourceLabel; badge.className = sourceLabel.startsWith('LIVE') ? 'text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 text-emerald-300' : 'text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-amber-400/35 bg-amber-500/15 text-amber-200'; }

    const aVol = calcAch(cur.vol, opl.vol), aCm = calcAch(cur.callmade, opl.cm), aEc = calcAch(cur.ec, opl.ec), aDs = calcAch(cur.dropsize, opl.ds), aDist = calcAch(cur.distActive, opl.dist), aSku = calcAch(cur.skuActive, opl.sku);
    const gVol = calcGr(cur.vol, l3m.vol), gCm = calcGr(cur.callmade, l3m.callmade), gEc = calcGr(cur.ec, l3m.ec), gDs = calcGr(cur.dropsize, l3m.dropsize), gDist = calcGr(cur.distActive, l3m.distActive), gSku = calcGr(cur.skuActive, l3m.skuActive);
    const ecRate = cur.callmade ? Math.round((cur.ec / cur.callmade) * 100) : 0, distPct = cur.outletsTotal ? Math.round((cur.distActive / cur.outletsTotal) * 100) : 0;
    const avgAch = Math.round((aVol + aCm + aEc + aDist) / 4);

    if (sumEl) sumEl.textContent = `[${scopeLabel}] MTD ${fmtN(cur.vol, 2)}/${fmtN(opl.vol, 1)} BIO (${aVol}% OPlan | ${gVol >= 0 ? '+' : ''}${gVol}% L3M) • CM ${fmtN(cur.callmade)} (${aCm}%) • EC ${fmtN(cur.ec)} (${ecRate}% CR) • Dropsize ${fmtN(cur.dropsize, 2)} BIO • Dist ${fmtN(cur.distActive)}/${fmtN(cur.outletsTotal)} RO (${distPct}%).`;
    if (grdEl) { const c = achCol(avgAch); grdEl.textContent = `OPLAN ${avgAch}%`; grdEl.style.color = c; grdEl.style.borderColor = c; grdEl.style.background = 'rgba(7,18,36,.75)'; }

    const kpi = (lbl, val, sub, ach, gr) => {
      const c = achCol(ach);
      return `<div class="ui-kpi"><div class="flex items-center justify-between"><span class="ui-lbl" style="margin:0">${lbl}</span><span class="text-[8px] font-extrabold">${grTag(gr)}</span></div>
        <div class="text-[12.5px] font-extrabold text-white leading-tight">${val}</div>
        <div class="flex items-center justify-between text-[8px] text-slate-400 gap-1"><span class="truncate">${sub}</span><span class="font-extrabold shrink-0" style="color:${c}">${ach}%</span></div>
        <div class="ui-kpi-bar"><div class="ui-kpi-fill" style="width:${Math.min(100, Math.max(4, ach))}%;background:${c}"></div></div></div>`;
    };
    const matrixRows = [
      ['Volume', fmtN(cur.vol, 1), fmtN(opl.vol, 1), aVol, fmtN(l3m.vol, 1), gVol],
      ['Callmade', fmtN(cur.callmade), fmtN(opl.cm), aCm, fmtN(l3m.callmade), gCm],
      ['Eff. Call', fmtN(cur.ec), fmtN(opl.ec), aEc, fmtN(l3m.ec), gEc],
      ['Dropsize', fmtN(cur.dropsize, 2), fmtN(opl.ds, 2), aDs, fmtN(l3m.dropsize, 2), gDs],
      ['Dist. RO', fmtN(cur.distActive), fmtN(opl.dist), aDist, fmtN(l3m.distActive), gDist],
      ['Active SKU', fmtN(cur.skuActive), fmtN(opl.sku), aSku, fmtN(l3m.skuActive), gSku]
    ].map(([k, mtd, op, ap, lm, gp]) => `<tr><td class="font-bold text-slate-200">${k}</td><td class="text-right font-bold text-white">${mtd}</td><td class="text-right text-emerald-300">${op}</td><td class="text-right font-extrabold" style="color:${achCol(ap)}">${ap}%</td><td class="text-right text-slate-400">${lm}</td><td class="text-right font-bold">${grTag(gp)}</td><td class="text-center"><span class="ui-dot" style="background:${achCol(ap)}"></span></td></tr>`).join('');

    const chParts = [{ lbl: 'WS', val: cur.wsVol, col: '#38bdf8' }, { lbl: 'NON', val: cur.nonWsVol, col: '#f59e0b' }], totCh = Math.max(cur.wsVol + cur.nonWsVol, 0.01);
    const ecParts = [{ lbl: 'EC', val: cur.ec, col: '#34d399' }, { lbl: 'NO', val: Math.max(0, cur.callmade - cur.ec), col: '#334155' }];

    body.innerHTML = `
      <div class="ui-kpi-row">
        ${kpi('Volume', `${fmtN(cur.vol, 2)} <span class="text-[8px] text-sky-300">BIO</span>`, `OPlan ${fmtN(opl.vol, 1)}`, aVol, gVol)}
        ${kpi('Callmade', fmtN(cur.callmade), `OPlan ${fmtN(opl.cm)}`, aCm, gCm)}
        ${kpi('Effective Call', fmtN(cur.ec), `OPlan ${fmtN(opl.ec)} • CR ${ecRate}%`, aEc, gEc)}
        ${kpi('Dropsize', `${fmtN(cur.dropsize, 2)} <span class="text-[8px] text-sky-300">BIO</span>`, `OPlan ${fmtN(opl.ds, 2)}`, aDs, gDs)}
        ${kpi('Distribution', `${distPct}%`, `${fmtN(cur.distActive)}/${fmtN(cur.outletsTotal)} RO`, aDist, gDist)}
      </div>
      <div class="ui-charts-grid">
        <div class="ui-panel"><div class="ui-ptitle"><span>Volume: MTD vs OPlan &amp; L3M</span><span class="text-[7.5px]"><span class="text-emerald-300">--OPL</span> <span class="text-amber-300">--L3M</span></span></div>${buildBarChartSvg(barsData, l3m.vol, opl.vol)}</div>
        <div class="ui-panel">
          <div class="ui-ptitle"><span>Channel &amp; EC Mix (MTD)</span><span class="text-emerald-300">${ecRate}% EC</span></div>
          <div class="flex items-center justify-around gap-1.5 flex-1">
            <div class="flex flex-col items-center gap-1">${buildDonutSvg(chParts, `${Math.round((cur.wsVol / totCh) * 100)}%`, 'WS SHARE')}<div class="flex gap-2 text-[7.5px] font-bold"><span class="text-sky-300">● WS ${fmtN(cur.wsVol, 1)}</span><span class="text-amber-300">● NON ${fmtN(cur.nonWsVol, 1)}</span></div></div>
            <div class="flex flex-col items-center gap-1">${buildDonutSvg(ecParts, `${ecRate}%`, 'EC RATE')}<div class="flex gap-2 text-[7.5px] font-bold"><span class="text-emerald-300">● EC ${cur.ec}</span><span class="text-slate-400">● NO ${Math.max(0, cur.callmade - cur.ec)}</span></div></div>
          </div>
        </div>
        <div class="ui-panel overflow-x-auto">
          <div class="ui-ptitle"><span>Indicator Matrix (OPlan &amp; L3M)</span><span class="flex items-center gap-1 text-[7px] text-slate-400"><span class="ui-dot" style="background:#34d399"></span>≥95 <span class="ui-dot" style="background:#fbbf24"></span>80+ <span class="ui-dot" style="background:#fb7185"></span>&lt;80</span></div>
          <table class="ui-mtx"><thead><tr><th>Metric</th><th class="text-right">MTD</th><th class="text-right">OPlan</th><th class="text-right">Ach%</th><th class="text-right">L3M</th><th class="text-right">vs L3M</th><th class="text-center">St</th></tr></thead><tbody>${matrixRows}</tbody></table>
        </div>
      </div>`;
  }

  function summarizeSalesRows(rows, outletsTotal) {
    let vol = 0, wsVol = 0, nonWsVol = 0;
    const ecSet = new Set(), distSet = new Set(), skuSet = new Set();
    rows.forEach(r => {
      const b = Number(r.BIO) || 0, dt = String(r['Sales Date'] || ''), cust = String(r['Customer Code'] || '').trim(), sku = String(r['Prod. Code'] || '').trim();
      vol += b; if (norm(r.CH) === 'WS') wsVol += b; else nonWsVol += b;
      if (cust) { distSet.add(cust); ecSet.add(`${dt}|${cust}`); }
      if (sku) skuSet.add(sku);
    });
    const ec = ecSet.size, callmade = Math.max(ec, Math.round(ec * 1.18));
    return { vol, wsVol, nonWsVol, ec, callmade, dropsize: ec ? vol / ec : 0, distActive: distSet.size, outletsTotal: Math.max(outletsTotal, distSet.size), skuActive: skuSet.size };
  }

  async function loadUserPerformance(u) {
    const myReq = ++perfReqId; if (!u) return;
    const win = getMonthWindowWita(), scope = await resolveOrgScope(u);
    if (myReq !== perfReqId) return;
    const q = new URLSearchParams({ months: win.all.map(x => x.ym).join(','), limit: '10000' });
    const cq = new URLSearchParams({ mode: 'map' });
    if (scope.whFilter) { q.set('ws_name', scope.whFilter); cq.set('ws_name', scope.whFilter); }
    else if (!scope.isAllAmo && scope.regionSet.size === 1) { const r1 = [...scope.regionSet][0]; q.set('region', r1); cq.set('region', r1); }
    try {
      const [sRes, cRes, oRes] = await Promise.all([
        fetch(`/api/sales_detail?${q.toString()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`/api/cust_detail?${cq.toString()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('/api/oplan_targets', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
      ]);
      if (myReq !== perfReqId) return;
      const inScope = (row) => scope.isAllAmo || !scope.regionSet.size || scope.regionSet.has(norm(row.Region || row.region));
      const sRows = (Array.isArray(sRes?.rows) ? sRes.rows : []).filter(inScope);
      const cRows = (Array.isArray(cRes?.rows) ? cRes.rows : []).filter(inScope);
      const cmEcMem = readCmEcReportFromMemory(scope);
      if (sRows.length || cRows.length) {
        const byYm = new Map(); win.all.forEach(m => byYm.set(m.ym, []));
        sRows.forEach(r => { const ym = String(r['Sales Date'] || '').slice(0, 7); if (byYm.has(ym)) byYm.get(ym).push(r); });
        const cur = summarizeSalesRows(byYm.get(win.cur.ym) || [], cRows.length);
        if (cmEcMem) { cur.callmade = cmEcMem.cm; cur.ec = cmEcMem.ec; cur.dropsize = cur.ec ? cur.vol / cur.ec : cur.dropsize; }
        const prevStats = win.l3m.map(m => summarizeSalesRows(byYm.get(m.ym) || [], cRows.length));
        const activePrev = prevStats.filter(p => p.vol > 0 || p.ec > 0), div = activePrev.length || 1;
        const avg = (k) => activePrev.reduce((s, p) => s + p[k], 0) / div;
        const l3mAvg = { vol: avg('vol'), callmade: Math.round(avg('callmade')), ec: Math.round(avg('ec')), dropsize: avg('dropsize'), distActive: Math.round(avg('distActive')), skuActive: Math.round(avg('skuActive')) };
        const opl = pickOplanTargets(oRes?.targets, scope, cur, l3mAvg);
        return renderPerfDashboard(cur, l3mAvg, opl, win.all.map((m, i) => ({ lbl: m.lbl, isCur: i === 3, val: i === 3 ? cur.vol : prevStats[i].vol })), win, scope.label, opl.hasLive ? 'LIVE D1 + OPLAN' : 'LIVE D1');
      }
    } catch (_) {}
    if (myReq !== perfReqId) return;
    const mult = Math.max(1, scope.srCount);
    const v1 = +(20.1 * mult).toFixed(2), v2 = +(21.4 * mult).toFixed(2), v3 = +(19.5 * mult).toFixed(2), vCur = +(21.8 * mult).toFixed(2);
    const l3mVol = +((v1 + v2 + v3) / 3).toFixed(2), ecCur = Math.round(74 * mult), cmCur = Math.round(92 * mult);
    const cur = { vol: vCur, wsVol: +(vCur * 0.62).toFixed(2), nonWsVol: +(vCur * 0.38).toFixed(2), ec: ecCur, callmade: cmCur, dropsize: ecCur ? vCur / ecCur : 0, distActive: Math.round(52 * mult), outletsTotal: Math.round(64 * mult), skuActive: 15 };
    const l3m = { vol: l3mVol, callmade: Math.round(88 * mult), ec: Math.round(69 * mult), dropsize: +(l3mVol / (69 * mult)).toFixed(2), distActive: Math.round(49 * mult), skuActive: 14 };
    const opl = { vol: +(24 * mult).toFixed(1), cm: Math.round(98 * mult), ec: Math.round(80 * mult), ds: 0.3, dist: Math.round(56 * mult), sku: 18 };
    renderPerfDashboard(cur, l3m, opl, [{ lbl: win.l3m[0].lbl, val: v1, isCur: false }, { lbl: win.l3m[1].lbl, val: v2, isCur: false }, { lbl: win.l3m[2].lbl, val: v3, isCur: false }, { lbl: 'MTD', val: vCur, isCur: true }], win, scope.label, 'SAMPLE');
  }

  async function drawInMapRoute(origin, dest) {
    if (!profLeafletMap || !origin || !dest) return;
    clearRouteLayers();
    const badge = document.getElementById('profLocationCoordBadge'), me = getLoggedUser();
    profOriginMarker = L.circleMarker([origin[0], origin[1]], { radius: 7, color: '#fff', weight: 2, fillColor: '#0284c7', fillOpacity: 1 }).addTo(profLeafletMap).bindTooltip(`Anda (${me?.name || 'Origin'})`, { direction: 'top', offset: [0, -6] });
    if (badge) badge.textContent = 'Menghitung rute...';
    let latlngs = [[origin[0], origin[1]], [dest[0], dest[1]]], dashed = true, info = '';
    try {
      const rt = (await (await fetch(`https://router.project-osrm.org/route/v1/driving/${origin[1]},${origin[0]};${dest[1]},${dest[0]}?overview=full&geometries=geojson`)).json())?.routes?.[0];
      if (rt?.geometry?.coordinates?.length) { latlngs = rt.geometry.coordinates.map(c => [c[1], c[0]]); dashed = false; info = `${(rt.distance / 1000).toFixed(1)} km • ${Math.max(1, Math.round(rt.duration / 60))} mnt`; }
    } catch (_) {}
    profRouteLayer = L.polyline(latlngs, { color: '#38bdf8', weight: dashed ? 3 : 4, opacity: 0.92, dashArray: dashed ? '6, 6' : null }).addTo(profLeafletMap);
    profLeafletMap.fitBounds(profRouteLayer.getBounds(), { padding: [24, 24] });
    if (badge) badge.textContent = info || 'Garis lurus';
  }

  function renderEmailView(rawEmail, readOnly = false) {
    const email = String(rawEmail || '').trim(), filled = Boolean(email);
    const inp = document.getElementById('profEmailInput'); if (inp) inp.value = email;
    document.getElementById('profEmailEditRow')?.classList.toggle('hidden', readOnly || filled);
    document.getElementById('profEmailDisplay')?.classList.toggle('hidden', !filled);
    document.getElementById('profEmailLinkBtn')?.classList.toggle('hidden', !filled);
    if (filled) { const disp = document.getElementById('profEmailDisplay'), link = document.getElementById('profEmailLinkBtn'); if (disp) { disp.textContent = email; disp.title = email; } if (link) link.href = `mailto:${email}`; }
  }

  function buildUserPinIcon(user) {
    const url = String(user?.profileUrl || '').trim(), init = String(user?.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const inner = /^https?:\/\//i.test(url) ? `<img src="${url}" alt="user" class="ui-user-pin-img" />` : `<div class="ui-user-pin-img">${init || 'U'}</div>`;
    return L.divIcon({ className: 'ui-user-pin-icon', iconSize: [44, 52], iconAnchor: [22, 50], html: `<div class="ui-user-pin"><svg viewBox="0 0 44 52" width="44" height="52"><path d="M22 1C10.95 1 2 9.95 2 21c0 13.4 20 30 20 30s20-16.6 20-30C42 9.95 33.05 1 22 1z" fill="#e6553f" stroke="#fff" stroke-width="1.5"/><circle cx="22" cy="21" r="16" fill="#fff"/></svg>${inner}</div>` });
  }

  async function autoTransparentAvatar(url, reqId) {
    const img = document.querySelector('#profileAvatarWrapper img'); if (!img || !url || !/^https?:\/\//i.test(url)) return;
    const key = 'qmaps_png_avatar_v2_' + url.slice(-24), cached = sessionStorage.getItem(key);
    if (cached) { if (reqId === avatarReqId) img.src = cached; return; }
    try { await window.loadExternalScriptOnce?.('js/bg-remover.js'); const png = await window.removeBgToTransparentPng?.(url, 420, true); if (png && reqId === avatarReqId) { sessionStorage.setItem(key, png); img.src = png; } } catch (_) {}
  }

  function applyModeChrome(u, readOnly) {
    document.getElementById('openProfileCameraTabBtn')?.classList.toggle('hidden', readOnly);
    document.getElementById('logoutBtn')?.classList.toggle('hidden', readOnly);
    document.getElementById('profBackToOrgBtn')?.classList.toggle('hidden', !readOnly);
    const badge = document.getElementById('profSessionBadge');
    if (badge) { badge.textContent = readOnly ? 'VIEW ONLY' : 'ACTIVE SESSION'; badge.className = readOnly ? 'text-[9px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 rounded-full' : 'text-[9px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full'; }
    const mapTitle = document.getElementById('profMapTitle'); if (mapTitle) mapTitle.textContent = readOnly ? `▸ ${u?.name || 'User'} Location` : '▸ My Location';
    const actBtn = document.getElementById('profLocateHereBtn'); if (actBtn) { actBtn.innerHTML = readOnly ? DIR_SVG : HERE_SVG; actBtn.classList.toggle('is-dir', readOnly); }
  }

  async function syncEmailFromServer(nik, readOnly, reqId) {
    if (!nik) return;
    try {
      const data = await (await fetch(`${API_BASE}/${encodeURIComponent(nik)}`, { cache: 'no-store' })).json();
      if (reqId !== avatarReqId) return;
      const email = String(data?.user?.email || '').trim(), inp = document.getElementById('profEmailInput');
      if (readOnly || document.activeElement !== inp) renderEmailView(email, readOnly);
      if (!readOnly) { const u = getLoggedUser(); if (u && u.email !== email) { u.email = email; localStorage.setItem('qmaps_logged_user', JSON.stringify(u)); } }
    } catch (_) {}
  }

  async function saveUserEmail() {
    if (isReadOnlyView) return;
    const u = getLoggedUser(), nik = String(u?.nik || '').trim(), inp = document.getElementById('profEmailInput'), btn = document.getElementById('profSaveEmailBtn');
    const email = String(inp?.value || '').trim().toLowerCase();
    if (!nik) return window.showToast?.('NIK user tidak ditemukan.', 'warning');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return window.showToast?.('Format email tidak valid.', 'warning');
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(nik)}/email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const data = await res.json(); if (!res.ok || !data?.success) throw new Error(data?.message || 'Gagal menyimpan email');
      if (u) { u.email = email; localStorage.setItem('qmaps_logged_user', JSON.stringify(u)); }
      renderEmailView(email, false); window.showToast?.('Email berhasil disimpan!', 'success');
    } catch (err) { window.showToast?.(err?.message || 'Gagal menyimpan email.', 'error'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = 'Save'; } }
  }

  function populateUserFields(u, readOnly) {
    if (!u) return;
    const myReq = ++avatarReqId, setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v || '-'; };
    const regionVal = (u.region && norm(u.region) !== norm(u.name)) ? u.region : (u.amo || u.region);
    setT('profFullName', u.name); setT('profNik', u.nik); setT('profPosition', u.position);
    setT('profRegion', regionVal); setT('profUnit', String(u.unit || u.vehicle || '-').toUpperCase());
    setT('profAmo', u.amo); setT('profWh', u.wh); setT('profPhone', u.whatsapp); setT('profCvPhone', u.whatsapp); setT('profLoginDate', u.loginDate);
    setT('profLoginLocation', readOnly ? String(u.loginLocation || '').trim() : (window.state?.lat != null && window.state?.lng != null ? `${window.state.lat}, ${window.state.lng}` : String(u.loginLocation || '').trim()));
    renderEmailView(u.email, readOnly);
    const waBtn = document.getElementById('profWaLinkBtn'), waDigits = String(u.whatsapp || '').replace(/\D+/g, '');
    if (waBtn) { const waNum = waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits; waBtn.href = waNum ? `whatsapp://send?phone=${waNum}` : '#'; waBtn.classList.toggle('opacity-50', !waNum); waBtn.classList.toggle('pointer-events-none', !waNum); }
    const url = String(u.profileUrl || '').trim(), aw = document.getElementById('profileAvatarWrapper');
    if (aw) { const init = String(u.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(); aw.innerHTML = /^https?:\/\//i.test(url) ? `<img src="${url}" alt="${u.name || ''}" />` : `<div class="w-full h-full flex items-center justify-center text-3xl font-extrabold text-sky-200">${init}</div>`; }
    const pill = document.getElementById('profileStatusPill');
    if (pill) { const ok = /^https?:\/\//i.test(url); pill.textContent = ok ? '✓ Verified Profile' : 'Foto Profil Belum Dilengkapi'; pill.className = `inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900/70 border border-slate-500/40 text-[8.5px] font-bold ${ok ? 'text-emerald-300' : 'text-amber-300'}`; }
    if (/^https?:\/\//i.test(url)) setTimeout(() => autoTransparentAvatar(url, myReq), 80);
    syncEmailFromServer(u.nik, readOnly, myReq);
  }

  window.updateProfileLocationMap = function (latLngStr, userOverride = null) {
    const activeU = userOverride || viewingUser || getLoggedUser();
    const parsed = parseLatLng(latLngStr || activeU?.loginLocation || (!isReadOnlyView ? (localStorage.getItem('qmaps_last_gps') || '-3.410452, 114.672451') : ''));
    const badge = document.getElementById('profLocationCoordBadge'), box = document.getElementById('profLocalLeafletMap');
    clearRouteLayers();
    if (!parsed) { lastCoord = null; if (badge) badge.textContent = 'Belum ada GPS'; if (profLeafletMarker && profLeafletMap) { profLeafletMap.removeLayer(profLeafletMarker); profLeafletMarker = null; } return; }
    lastCoord = [parsed[0], parsed[1]]; if (badge) badge.textContent = `${parsed[2]}, ${parsed[3]}`;
    if (!box || typeof L === 'undefined') return;
    const icon = buildUserPinIcon(activeU);
    if (!profLeafletMap) { profLeafletMap = L.map(box, { zoomControl: true, attributionControl: false }).setView(lastCoord, 16); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(profLeafletMap); profLeafletMarker = L.marker(lastCoord, { icon }).addTo(profLeafletMap); }
    else { profLeafletMap.setView(lastCoord, 16); if (profLeafletMarker) profLeafletMarker.setLatLng(lastCoord).setIcon(icon); else profLeafletMarker = L.marker(lastCoord, { icon }).addTo(profLeafletMap); }
    setTimeout(() => profLeafletMap?.invalidateSize?.(), 120);
  };

  function bindEvents() {
    document.getElementById('openProfileCameraTabBtn')?.addEventListener('click', () => { if (!isReadOnlyView) window.openProfileCameraModal?.(); });
    document.getElementById('profBackToOrgBtn')?.addEventListener('click', () => window.openOrgChartModule?.());
    document.getElementById('profSaveEmailBtn')?.addEventListener('click', saveUserEmail);
    document.getElementById('profEmailInput')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveUserEmail(); } });
    document.getElementById('profLocateHereBtn')?.addEventListener('click', () => {
      if (isReadOnlyView) {
        if (!lastCoord) return window.showToast?.('Lokasi GPS user ini belum tersedia.', 'warning');
        const me = getLoggedUser(), origin = parseLatLng(window.state?.lat != null && window.state?.lng != null ? `${window.state.lat},${window.state.lng}` : (me?.loginLocation || localStorage.getItem('qmaps_last_gps')));
        if (!origin) return window.showToast?.('Lokasi GPS Anda belum terkunci.', 'warning');
        return drawInMapRoute(origin, lastCoord);
      }
      window.startLiveGpsTracking?.(true);
      const lat = window.state?.lat, lng = window.state?.lng;
      if (lat != null && lng != null) window.updateProfileLocationMap(`${lat}, ${lng}`, viewingUser);
      if (lastCoord) profLeafletMap?.flyTo?.(lastCoord, 17, { animate: true, duration: 0.7 });
    });
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      localStorage.removeItem('qmaps_logged_user'); localStorage.removeItem('qmaps_session_token');
      if (window.state) window.state.currentUser = null;
      document.getElementById('appShell')?.classList.add('hidden');
      document.getElementById('loginScreen')?.classList.remove('hidden');
    });
    window.addEventListener('resize', syncFsState);
    document.addEventListener('fullscreenchange', syncFsState);
  }

  window.mountUserInformationView = function (targetUser = null) {
    injectStyle(); if (mountTimer) { clearTimeout(mountTimer); mountTimer = null; }
    let sec = document.getElementById('tab-profile');
    if (!sec) { const mainEl = document.querySelector('#appShell main'); if (!mainEl) return; mainEl.insertAdjacentHTML('beforeend', SECTION_HTML); bindEvents(); sec = document.getElementById('tab-profile'); }
    const logged = getLoggedUser();
    isReadOnlyView = Boolean(targetUser && String(targetUser.nik || '').trim() !== String(logged?.nik || '').trim());
    viewingUser = targetUser || logged;
    window.hideAllWorkspaceSections?.();
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    window.setActiveTopRibbon?.('profile');
    setBreadcrumb(isReadOnlyView ? `${BC_TEXT.replace(/\.$/, '')} (View Only: ${viewingUser?.name || '-'}).` : BC_TEXT);
    applyModeChrome(viewingUser, isReadOnlyView);
    populateUserFields(viewingUser, isReadOnlyView);
    loadUserPerformance(viewingUser);
    syncFsState();
    const locStr = isReadOnlyView ? (viewingUser?.loginLocation || '') : (window.state?.lat != null && window.state?.lng != null ? `${window.state.lat}, ${window.state.lng}` : viewingUser?.loginLocation);
    const uSnap = viewingUser;
    mountTimer = setTimeout(() => { window.updateProfileLocationMap?.(locStr, uSnap); }, 100);
  };
  window.openUserInformationView = window.mountUserInformationView;
})();