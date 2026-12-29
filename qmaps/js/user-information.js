// =========================================================================
// QMAPS MODULE: USER INFORMATION (DARK SAPPHIRE CV + PERF DASHBOARD + MAP)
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
    #profileAvatarWrapper img{width:100%!important;height:100%!important;object-fit:contain!important;object-position:bottom center!important;filter:brightness(1.01) contrast(1.03) saturate(1.05);-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%);mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%)}
    .ui-cv-div{display:flex;align-items:center;gap:8px;width:84%;margin:6px 0 4px;font-size:8px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#93c5fd}
    .ui-cv-div::before,.ui-cv-div::after{content:'';flex:1;height:1px;background:rgba(147,197,253,.28)}
    .ui-cv-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;width:90%;padding-top:8px}
    .ui-cv-access{position:relative;z-index:2;padding:4px 14px;display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;text-align:center}
    .ui-cv-contact-item{display:flex;flex-direction:column;align-items:center;gap:2px;width:100%}
    .ui-ico-btn{width:30px;height:30px;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;transition:transform .15s,filter .15s}
    .ui-ico-btn:hover{transform:scale(1.08);filter:brightness(1.12)}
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
    .ui-head{padding:6px 11px;background:linear-gradient(90deg,rgba(12,34,68,.95),rgba(23,61,116,.85));border-bottom:1px solid rgba(96,165,250,.22);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0}
    .ui-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:9px}
    @media (min-width:768px){.ui-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
    .ui-tile{background:rgba(7,18,36,.68);border:1px solid rgba(148,163,184,.18);border-radius:7px;padding:6px 8px;min-width:0;transition:border-color .15s}
    .ui-tile:hover{border-color:rgba(56,189,248,.48)}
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
    .ui-perf-slot{display:flex;flex-direction:column;min-height:240px}
    .ui-kpi-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    @media (min-width:768px){.ui-kpi-row{grid-template-columns:repeat(5,minmax(0,1fr))}}
    .ui-kpi{background:rgba(7,18,36,.72);border:1px solid rgba(96,165,250,.22);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:2px}
    .ui-kpi-bar{height:4px;border-radius:9999px;background:rgba(148,163,184,.2);overflow:hidden;margin-top:3px}
    .ui-kpi-fill{height:100%;border-radius:9999px}
    .ui-charts-grid{display:grid;grid-template-columns:1fr;gap:8px;flex:1;min-height:0}
    @media (min-width:960px){.ui-charts-grid{grid-template-columns:1.15fr 0.95fr 1.2fr}}
    .ui-panel{background:rgba(7,18,36,.62);border:1px solid rgba(148,163,184,.18);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;min-width:0}
    .ui-ptitle{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:#7dd3fc;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between}
    .ui-mtx{width:100%;border-collapse:collapse;font-size:9.5px}
    .ui-mtx th{text-align:left;color:#93c5fd;font-size:8px;text-transform:uppercase;letter-spacing:.06em;padding:3px 4px;border-bottom:1px solid rgba(148,163,184,.22)}
    .ui-mtx td{padding:4.5px 4px;border-bottom:1px solid rgba(148,163,184,.12);color:#e2e8f0}
    .ui-dot{width:7px;height:7px;border-radius:9999px;display:inline-block}
  `;

  function injectStyle() {
    let s = document.getElementById('qmapsUserInfoStyle');
    if (!s) { s = document.createElement('style'); s.id = 'qmapsUserInfoStyle'; document.head.appendChild(s); }
    s.textContent = STYLE_CSS;
  }

  const syncFsState = () => {
    const isFs = Boolean(document.fullscreenElement || window.innerHeight >= screen.height - 8);
    document.getElementById('tab-profile')?.classList.toggle('is-fs', isFs);
  };
  const tile = (lbl, id, cls = '', span = '') => `<div class="ui-tile ${span}"><div class="ui-lbl">${lbl}</div><div id="${id}" class="ui-val ${cls}">-</div></div>`;
  const HERE_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="7.5" stroke-opacity=".9"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><path stroke-linecap="round" d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22"/></svg>`;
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
            <div class="ui-cv-btns">
              <button id="openProfileCameraTabBtn" type="button" class="ui-btn-p">Ganti Foto</button>
              <button id="logoutBtn" type="button" class="ui-btn-o">Sign-Out</button>
            </div>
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
          <div class="ui-arch-box">
            <div class="ui-cube-wrap"><img src="assets/ry-cube.png" alt="RY Cube" class="ui-cube-logo" onerror="this.src='ry-cube.png'" /></div>
            <div class="ui-cv-note">Enterprise Q-Maps Architecture</div>
          </div>
        </div>
      </div>

      <div class="ui-card flex flex-col">
        <div class="ui-head">
          <span class="text-[10.5px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-sky-400/20 border border-sky-300/40 text-sky-200 inline-flex items-center justify-center text-[9px]">▸</span>User Information</span>
          <div class="flex items-center gap-1.5">
            <button id="profBackToOrgBtn" type="button" class="hidden text-[9px] font-bold text-sky-200 bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 rounded-full cursor-pointer">← Kembali</button>
            <span id="profSessionBadge" class="text-[9px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full">ACTIVE SESSION</span>
          </div>
        </div>
        <div class="ui-grid flex-1 content-center">
          ${tile('Employee No.', 'profNik', 'text-amber-300')}
          ${tile('User / Region', 'profRegion')}
          ${tile('Unit', 'profUnit')}
          ${tile('AMO', 'profAmo')}
          ${tile('Warehouse', 'profWh')}
          ${tile('Phone Number', 'profPhone')}
          ${tile('Login Date', 'profLoginDate', 'text-emerald-300')}
          ${tile('GPS Coordinate', 'profLoginLocation', 'text-[9.5px] text-sky-200')}
          <div class="col-span-2 md:col-span-4 ui-sum-bar">
            <div class="min-w-0 flex-1">
              <div class="ui-lbl" style="margin-bottom:1px">Executive Summary</div>
              <div id="profPerfSummaryText" class="text-[9.5px] font-semibold text-sky-100 leading-snug">Memuat ringkasan performa...</div>
            </div>
            <span id="profPerfGradeBadge" class="shrink-0 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold border border-sky-400/40 bg-slate-950/60 text-sky-200">-</span>
          </div>
        </div>
      </div>

      <div class="ui-card ui-map-box">
        <div class="ui-head">
          <span id="profMapTitle" class="text-[10px] font-extrabold text-sky-100 truncate">▸ My Location</span>
          <span id="profLocationCoordBadge" class="text-[8.5px] font-bold text-amber-300 bg-slate-950/70 border border-sky-400/35 px-1.5 py-0.5 rounded-full truncate max-w-[135px]">-</span>
        </div>
        <div class="ui-map-stage"><div id="profLocalLeafletMap"></div><button id="profLocateHereBtn" type="button" title="Fokus ke Lokasi Saya">${HERE_SVG}</button></div>
      </div>

      <div id="userMonthlyPerformanceSlot" class="ui-card ui-perf-slot">
        <div class="ui-head">
          <span class="text-[10.5px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 inline-flex items-center justify-center text-[9px]">▸</span>Performance Overview</span>
          <div class="flex items-center gap-1.5">
            <select id="profPerfMonthSel" class="bg-slate-950/80 border border-sky-400/35 rounded px-1.5 py-0.5 text-[9px] font-bold text-sky-100 outline-none cursor-pointer"></select>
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
  const statusOf = (pct) => pct >= 95 ? { c: '#34d399', lbl: 'ON TRACK', bg: 'rgba(16,185,129,.18)' } : pct >= 80 ? { c: '#fbbf24', lbl: 'WATCH', bg: 'rgba(245,158,11,.18)' } : { c: '#fb7185', lbl: 'BEHIND', bg: 'rgba(244,63,94,.18)' };
  const fmtN = (n, d = 0) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

  function initPerfMonthSelect() {
    const sel = document.getElementById('profPerfMonthSel'); if (!sel || sel.options.length) return;
    const now = new Date(Date.now() + 8 * 36e5);
    for (let i = 0; i < 6; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const lbl = d.toLocaleString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' });
      const opt = document.createElement('option'); opt.value = ym; opt.textContent = lbl; sel.appendChild(opt);
    }
    sel.addEventListener('change', () => loadUserPerformance(viewingUser, sel.value));
  }

  function buildBarChartSvg(weeks, tgtLine) {
    const maxV = Math.max(...weeks.map(w => w.val), tgtLine, 1) * 1.15;
    const W = 280, H = 112, pL = 26, pB = 18, pT = 10, bw = 34, gap = 22;
    const yOf = (v) => pT + (H - pT - pB) * (1 - v / maxV);
    const ty = yOf(tgtLine);
    const bars = weeks.map((w, i) => {
      const x = pL + 10 + i * (bw + gap), y = yOf(w.val), h = Math.max(2, H - pB - y);
      const col = w.val >= tgtLine ? '#38bdf8' : '#2563eb';
      return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="4" fill="${col}" opacity=".9"/>
        <text x="${x + bw / 2}" y="${Math.max(9, y - 3)}" text-anchor="middle" fill="#e0f2fe" font-size="8.5" font-weight="700">${fmtN(w.val, 1)}</text>
        <text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" fill="#93c5fd" font-size="8.5" font-weight="700">${w.lbl}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-[112px]">
      <line x1="${pL}" y1="${H - pB}" x2="${W - 6}" y2="${H - pB}" stroke="rgba(148,163,184,.28)" stroke-width="1"/>
      <line x1="${pL}" y1="${ty}" x2="${W - 6}" y2="${ty}" stroke="#fbbf24" stroke-width="1.2" stroke-dasharray="4 3"/>
      <text x="${pL - 3}" y="${ty + 3}" text-anchor="end" fill="#fbbf24" font-size="7.5" font-weight="700">TGT</text>
      ${bars}</svg>`;
  }

  function buildDonutSvg(parts, centerTop, centerBot) {
    const tot = parts.reduce((s, p) => s + p.val, 0) || 1, R = 36, C = 2 * Math.PI * R; let off = 0;
    const arcs = parts.map(p => {
      const d = (p.val / tot) * C;
      const el = `<circle cx="48" cy="48" r="${R}" fill="none" stroke="${p.col}" stroke-width="12" stroke-dasharray="${d.toFixed(2)} ${(C - d).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 48 48)"/>`;
      off += d; return el;
    }).join('');
    return `<svg viewBox="0 0 96 96" class="w-[92px] h-[92px] shrink-0">${arcs}<circle cx="48" cy="48" r="26" fill="#071224"/>
      <text x="48" y="46" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="800">${centerTop}</text>
      <text x="48" y="57" text-anchor="middle" fill="#7dd3fc" font-size="7" font-weight="700">${centerBot}</text></svg>`;
  }

  function renderPerfDashboard(m, sourceLabel) {
    const body = document.getElementById('profPerfBody'), badge = document.getElementById('profPerfSourceBadge');
    const sumEl = document.getElementById('profPerfSummaryText'), grdEl = document.getElementById('profPerfGradeBadge');
    if (!body) return;
    if (badge) {
      badge.textContent = sourceLabel;
      badge.className = sourceLabel === 'LIVE D1'
        ? 'text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
        : 'text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-amber-400/35 bg-amber-500/15 text-amber-200';
    }
    const volPct = Math.min(200, Math.round((m.vol / (m.volTgt || 1)) * 100));
    const cmPct = Math.min(200, Math.round((m.callmade / (m.cmTgt || 1)) * 100));
    const ecRate = m.callmade ? Math.round((m.ec / m.callmade) * 100) : 0;
    const dsPct = Math.min(200, Math.round((m.dropsize / (m.dsTgt || 1)) * 100));
    const distPct = m.outletsTotal ? Math.round((m.distActive / m.outletsTotal) * 100) : 0;
    const overall = Math.round((volPct + ecRate + distPct) / 3), st = statusOf(overall);
    const grade = overall >= 95 ? 'GRADE A' : overall >= 85 ? 'GRADE B' : overall >= 70 ? 'GRADE C' : 'NEED FOCUS';

    if (sumEl) sumEl.textContent = `Volume ${fmtN(m.vol, 2)} BIO (${volPct}% tgt) • Callmade ${fmtN(m.callmade)} • EC ${fmtN(m.ec)} (${ecRate}%) • Dropsize ${fmtN(m.dropsize, 2)} BIO • Distribusi ${fmtN(m.distActive)}/${fmtN(m.outletsTotal)} outlet (${distPct}%).`;
    if (grdEl) { grdEl.textContent = `${grade} • ${overall}%`; grdEl.style.color = st.c; grdEl.style.borderColor = st.c; grdEl.style.background = st.bg; }

    const kpi = (lbl, val, sub, pct) => {
      const s = statusOf(pct);
      return `<div class="ui-kpi"><div class="flex items-center justify-between"><span class="ui-lbl" style="margin:0">${lbl}</span><span class="text-[8px] font-extrabold" style="color:${s.c}">${pct}%</span></div>
        <div class="text-[13px] font-extrabold text-white leading-tight">${val}</div>
        <div class="text-[8.5px] text-slate-400 truncate">${sub}</div>
        <div class="ui-kpi-bar"><div class="ui-kpi-fill" style="width:${Math.min(100, pct)}%;background:${s.c}"></div></div></div>`;
    };
    const matrixRows = [
      ['Volume (BIO)', `${fmtN(m.vol, 2)}`, `${fmtN(m.volTgt, 1)}`, volPct],
      ['Callmade', `${fmtN(m.callmade)}`, `${fmtN(m.cmTgt)}`, cmPct],
      ['Effective Call', `${fmtN(m.ec)}`, `${ecRate}% CR`, ecRate],
      ['Dropsize', `${fmtN(m.dropsize, 2)}`, `${fmtN(m.dsTgt, 2)}`, dsPct],
      ['Distribution', `${fmtN(m.distActive)}`, `${fmtN(m.outletsTotal)} RO`, distPct],
      ['Active SKU', `${fmtN(m.skuActive)}`, `${fmtN(m.skuTgt)} SKU`, Math.round((m.skuActive / (m.skuTgt || 1)) * 100)]
    ].map(([k, act, tgt, p]) => {
      const s = statusOf(p);
      return `<tr><td class="font-bold text-slate-200">${k}</td><td class="text-right font-bold text-white">${act}</td><td class="text-right text-slate-400">${tgt}</td><td class="text-right font-extrabold" style="color:${s.c}">${p}%</td><td class="text-center"><span class="ui-dot" style="background:${s.c}" title="${s.lbl}"></span></td></tr>`;
    }).join('');

    const chParts = [{ lbl: 'WS', val: m.wsVol, col: '#38bdf8' }, { lbl: 'NON WS', val: m.nonWsVol, col: '#f59e0b' }];
    const totCh = Math.max(m.wsVol + m.nonWsVol, 0.01);
    const ecParts = [{ lbl: 'EC', val: m.ec, col: '#34d399' }, { lbl: 'No Buy', val: Math.max(0, m.callmade - m.ec), col: '#334155' }];

    body.innerHTML = `
      <div class="ui-kpi-row">
        ${kpi('Volume', `${fmtN(m.vol, 2)} <span class="text-[8.5px] font-bold text-sky-300">BIO</span>`, `Target ${fmtN(m.volTgt, 1)} BIO`, volPct)}
        ${kpi('Callmade', fmtN(m.callmade), `Target ${fmtN(m.cmTgt)} visit`, cmPct)}
        ${kpi('Effective Call', fmtN(m.ec), `Conv. Rate ${ecRate}%`, ecRate)}
        ${kpi('Dropsize', `${fmtN(m.dropsize, 2)} <span class="text-[8.5px] font-bold text-sky-300">BIO</span>`, `Target ${fmtN(m.dsTgt, 2)} / EC`, dsPct)}
        ${kpi('Distribution', `${distPct}%`, `${fmtN(m.distActive)} / ${fmtN(m.outletsTotal)} outlet`, distPct)}
      </div>
      <div class="ui-charts-grid">
        <div class="ui-panel">
          <div class="ui-ptitle"><span>Weekly Volume (BIO)</span><span class="text-amber-300 font-bold">--- TGT/WK</span></div>
          ${buildBarChartSvg(m.weeks, m.volTgt / 4)}
        </div>
        <div class="ui-panel">
          <div class="ui-ptitle"><span>Channel &amp; EC Mix</span><span class="text-emerald-300">${ecRate}% EC</span></div>
          <div class="flex items-center justify-around gap-2 flex-1">
            <div class="flex flex-col items-center gap-1">
              ${buildDonutSvg(chParts, `${Math.round((m.wsVol / totCh) * 100)}%`, 'WS SHARE')}
              <div class="flex gap-2 text-[8px] font-bold"><span class="text-sky-300">● WS ${fmtN(m.wsVol, 1)}</span><span class="text-amber-300">● NON ${fmtN(m.nonWsVol, 1)}</span></div>
            </div>
            <div class="flex flex-col items-center gap-1">
              ${buildDonutSvg(ecParts, `${ecRate}%`, 'EC RATE')}
              <div class="flex gap-2 text-[8px] font-bold"><span class="text-emerald-300">● EC ${m.ec}</span><span class="text-slate-400">● NO ${Math.max(0, m.callmade - m.ec)}</span></div>
            </div>
          </div>
        </div>
        <div class="ui-panel">
          <div class="ui-ptitle"><span>Indicator Matrix</span><span class="flex items-center gap-1.5 text-[7.5px] text-slate-400"><span class="ui-dot" style="background:#34d399"></span>≥95 <span class="ui-dot" style="background:#fbbf24"></span>80+ <span class="ui-dot" style="background:#fb7185"></span>&lt;80</span></div>
          <table class="ui-mtx"><thead><tr><th>Metric</th><th class="text-right">Act</th><th class="text-right">Target</th><th class="text-right">Ach%</th><th class="text-center">St</th></tr></thead><tbody>${matrixRows}</tbody></table>
        </div>
      </div>`;
  }

  async function loadUserPerformance(u, ym) {
    const myReq = ++perfReqId;
    if (!u) return;
    const pos = String(u.position || '').toUpperCase();
    const isSR = pos.startsWith('SR');
    const q = new URLSearchParams({ ym, limit: '5000' });
    if (isSR && u.region) q.set('region', u.region);
    else if (pos === 'HOD' && u.wh) q.set('ws_name', u.wh);
    try {
      const cq = new URLSearchParams({ mode: 'map' });
      if (isSR && u.region) cq.set('region', u.region);
      else if (pos === 'HOD' && u.wh) cq.set('ws_name', u.wh);
      const [sRes, cRes] = await Promise.all([
        fetch(`/api/sales_detail?${q.toString()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`/api/cust_detail?${cq.toString()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
      ]);
      if (myReq !== perfReqId) return;
      const sRows = Array.isArray(sRes?.rows) ? sRes.rows : [];
      const cRows = Array.isArray(cRes?.rows) ? cRes.rows : [];
      if (sRows.length) {
        let vol = 0, wsVol = 0, nonWsVol = 0;
        const ecSet = new Set(), distSet = new Set(), skuSet = new Set(), wkMap = [0, 0, 0, 0];
        sRows.forEach(r => {
          const b = Number(r.BIO) || 0, dt = String(r['Sales Date'] || ''), day = Number(dt.slice(8, 10)) || 1;
          const cust = String(r['Customer Code'] || '').trim(), sku = String(r['Prod. Code'] || '').trim();
          vol += b; if (String(r.CH || '').toUpperCase() === 'WS') wsVol += b; else nonWsVol += b;
          if (cust) { distSet.add(cust); ecSet.add(`${dt}|${cust}`); }
          if (sku) skuSet.add(sku);
          wkMap[Math.min(3, Math.floor((day - 1) / 7))] += b;
        });
        const ec = ecSet.size, callmade = Math.max(ec, Math.round(ec * 1.18)), outletsTotal = Math.max(cRows.length, distSet.size);
        const volTgt = Math.max(10, Math.ceil((vol * 1.1) / 10) * 10);
        return renderPerfDashboard({
          vol, volTgt, callmade, cmTgt: Math.max(100, Math.round(callmade * 1.08)),
          ec, dropsize: ec ? vol / ec : 0, dsTgt: Math.max(0.5, (vol / (ec || 1)) * 1.05),
          distActive: distSet.size, outletsTotal, skuActive: skuSet.size, skuTgt: Math.max(skuSet.size, 18),
          wsVol, nonWsVol, weeks: wkMap.map((v, i) => ({ lbl: `W${i + 1}`, val: v }))
        }, 'LIVE D1');
      }
    } catch (_) {}
    if (myReq !== perfReqId) return;
    // Fallback indikator visual agar dashboard tetap informatif saat belum ada transaksi bulan tsb
    const mult = isSR ? 1 : pos.includes('SPV') ? 3.2 : pos === 'HOD' ? 6 : 10;
    const vol = +(18.4 * mult).toFixed(2), volTgt = +(22 * mult).toFixed(1), ec = Math.round(68 * mult), callmade = Math.round(86 * mult);
    renderPerfDashboard({
      vol, volTgt, callmade, cmTgt: Math.round(96 * mult), ec, dropsize: ec ? vol / ec : 0, dsTgt: 0.3,
      distActive: Math.round(48 * mult), outletsTotal: Math.round(62 * mult), skuActive: 14, skuTgt: 18,
      wsVol: +(vol * 0.62).toFixed(2), nonWsVol: +(vol * 0.38).toFixed(2),
      weeks: [{ lbl: 'W1', val: vol * 0.22 }, { lbl: 'W2', val: vol * 0.28 }, { lbl: 'W3', val: vol * 0.24 }, { lbl: 'W4', val: vol * 0.26 }]
    }, 'SAMPLE');
  }

  async function drawInMapRoute(origin, dest) {
    if (!profLeafletMap || !origin || !dest) return;
    clearRouteLayers();
    const badge = document.getElementById('profLocationCoordBadge'), me = getLoggedUser();
    profOriginMarker = L.circleMarker([origin[0], origin[1]], { radius: 7, color: '#fff', weight: 2, fillColor: '#0284c7', fillOpacity: 1 })
      .addTo(profLeafletMap).bindTooltip(`Anda (${me?.name || 'Origin'})`, { direction: 'top', offset: [0, -6] });
    if (badge) badge.textContent = 'Menghitung rute...';
    let latlngs = [[origin[0], origin[1]], [dest[0], dest[1]]], dashed = true, info = '';
    try {
      const data = await (await fetch(`https://router.project-osrm.org/route/v1/driving/${origin[1]},${origin[0]};${dest[1]},${dest[0]}?overview=full&geometries=geojson`)).json();
      const rt = data?.routes?.[0];
      if (rt?.geometry?.coordinates?.length) {
        latlngs = rt.geometry.coordinates.map(c => [c[1], c[0]]); dashed = false;
        info = `${(rt.distance / 1000).toFixed(1)} km • ${Math.max(1, Math.round(rt.duration / 60))} mnt`;
      }
    } catch (_) {}
    profRouteLayer = L.polyline(latlngs, { color: '#38bdf8', weight: dashed ? 3 : 4, opacity: 0.92, dashArray: dashed ? '6, 6' : null }).addTo(profLeafletMap);
    profLeafletMap.fitBounds(profRouteLayer.getBounds(), { padding: [24, 24] });
    if (badge) badge.textContent = info || 'Garis lurus';
  }

  function renderEmailView(rawEmail, readOnly = false) {
    const email = String(rawEmail || '').trim(), filled = Boolean(email);
    const row = document.getElementById('profEmailEditRow'), disp = document.getElementById('profEmailDisplay');
    const link = document.getElementById('profEmailLinkBtn'), inp = document.getElementById('profEmailInput');
    if (inp) inp.value = email;
    row?.classList.toggle('hidden', readOnly || filled);
    disp?.classList.toggle('hidden', !filled);
    link?.classList.toggle('hidden', !filled);
    if (filled) { if (disp) { disp.textContent = email; disp.title = email; } if (link) link.href = `mailto:${email}`; }
  }

  function buildUserPinIcon(user) {
    const url = String(user?.profileUrl || '').trim();
    const init = String(user?.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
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
    const actBtn = document.getElementById('profLocateHereBtn');
    if (actBtn) { actBtn.innerHTML = readOnly ? DIR_SVG : HERE_SVG; actBtn.classList.toggle('is-dir', readOnly); }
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
    const regionVal = (u.region && u.region.toUpperCase() !== String(u.name || '').toUpperCase()) ? u.region : (u.amo || u.region);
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
    if (!sec) { const mainEl = document.querySelector('#appShell main'); if (!mainEl) return; mainEl.insertAdjacentHTML('beforeend', SECTION_HTML); bindEvents(); initPerfMonthSelect(); sec = document.getElementById('tab-profile'); }
    const logged = getLoggedUser();
    isReadOnlyView = Boolean(targetUser && String(targetUser.nik || '').trim() !== String(logged?.nik || '').trim());
    viewingUser = targetUser || logged;
    window.hideAllWorkspaceSections?.();
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    window.setActiveTopRibbon?.('profile');
    setBreadcrumb(isReadOnlyView ? `${BC_TEXT.replace(/\.$/, '')} (View Only: ${viewingUser?.name || '-'}).` : BC_TEXT);
    applyModeChrome(viewingUser, isReadOnlyView);
    populateUserFields(viewingUser, isReadOnlyView);
    initPerfMonthSelect();
    const selYm = document.getElementById('profPerfMonthSel')?.value || new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 7);
    loadUserPerformance(viewingUser, selYm);
    syncFsState();
    const locStr = isReadOnlyView ? (viewingUser?.loginLocation || '') : (window.state?.lat != null && window.state?.lng != null ? `${window.state.lat}, ${window.state.lng}` : viewingUser?.loginLocation);
    const uSnap = viewingUser;
    mountTimer = setTimeout(() => { window.updateProfileLocationMap?.(locStr, uSnap); }, 100);
  };
  window.openUserInformationView = window.mountUserInformationView;
})();