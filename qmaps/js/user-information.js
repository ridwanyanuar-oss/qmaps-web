// =========================================================================
// QMAPS MODULE: USER INFORMATION (COMPACT CV+INFO+MAP | FULL PERFORMANCE)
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
    @media (min-width:1024px){.ui-layout{grid-template-columns:296px 1fr;align-items:stretch}}
    .ui-cv-col{position:relative;display:flex;flex-direction:column;min-height:0}
    .ui-cv-outer{position:relative;width:100%;flex:1;min-height:0;display:flex;flex-direction:column;background:linear-gradient(180deg,#0d2244 0%,#143566 58%,#0b1b34 100%);border-radius:12px;border:1px solid rgba(96,165,250,.28);box-shadow:0 12px 28px rgba(2,6,23,.45),inset 0 1px 0 rgba(255,255,255,.08);overflow-y:auto;overflow-x:hidden;padding:7px 8px 10px;gap:5px}
    .ui-cv-outer,.ui-cv-outer *:not(svg):not(path):not(circle):not(polygon):not(rect){font-size:11px!important;line-height:1.25!important}
    .ui-cv-inner{display:flex;flex-direction:column;align-items:center;text-align:center;padding:8px 10px;background:linear-gradient(180deg,#0b1d3a 0%,#112a52 100%);border-radius:9px;border:1px solid rgba(125,211,252,.18);box-shadow:0 6px 14px rgba(2,6,23,.32)}
    .ui-cv-toprow{width:100%;display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:3px}
    .ui-cv-ring{position:relative;width:68px;height:68px;border-radius:9999px;padding:2.5px;background:linear-gradient(145deg,#38bdf8 0%,#2563eb 55%,#1e3a8a 100%);box-shadow:0 0 14px rgba(56,189,248,.22),0 4px 12px rgba(2,6,23,.5);display:flex;align-items:center;justify-content:center;margin-bottom:4px}
    #profileAvatarWrapper{width:100%!important;height:100%!important;border-radius:9999px!important;background:radial-gradient(circle at 50% 35%,#163054 0%,#09162b 100%)!important;display:flex!important;align-items:flex-end!important;justify-content:center!important;overflow:hidden!important}
    #profileAvatarWrapper img{width:100%!important;height:100%!important;object-fit:contain!important;object-position:bottom center!important;-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%);mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%)}
    .ui-cv-btns{display:grid;grid-template-columns:1fr 1fr;gap:5px;width:100%;margin-top:6px}
    .ui-btn-p{background:linear-gradient(180deg,#0284c7 0%,#0369a1 100%);border:1px solid rgba(125,211,252,.5);color:#fff;font-weight:700;padding:4px 8px;border-radius:9999px;cursor:pointer}
    .ui-btn-o{background:rgba(225,29,72,.14);border:1px solid rgba(251,113,133,.48);color:#fda4af;font-weight:700;padding:4px 8px;border-radius:9999px;cursor:pointer}
    .ui-cv-access{display:flex;flex-direction:column;gap:4px;padding:6px 8px;background:rgba(7,18,36,.52);border:1px solid rgba(148,163,184,.18);border-radius:8px}
    .ui-qa-row{display:flex;align-items:center;gap:6px;min-width:0}
    .ui-ico-btn{width:24px;height:24px;flex-shrink:0;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none}
    .ui-ico-wa{background:rgba(16,185,129,.18);border:1px solid rgba(52,211,153,.5);color:#34d399}
    .ui-ico-mail{background:rgba(56,189,248,.16);border:1px solid rgba(125,211,252,.48);color:#7dd3fc}
    .ui-cv-val{flex:1;min-width:0;font-weight:700;color:#e0f2fe;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
    .ui-email-row{display:flex;align-items:center;gap:4px;flex:1;min-width:0}
    #profEmailEditRow.hidden,#profEmailDisplay.hidden,#profEmailLinkBtn.hidden,#profBackToOrgBtn.hidden,#openProfileCameraTabBtn.hidden,#logoutBtn.hidden{display:none!important}
    .ui-email-inp{flex:1;min-width:0;background:rgba(7,18,36,.75);border:1px solid rgba(125,211,252,.28);border-radius:5px;padding:3px 6px;font-weight:600;color:#f8fafc;outline:none}
    .ui-save-btn{flex-shrink:0;background:rgba(16,185,129,.22);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;font-weight:700;padding:3px 6px;border-radius:5px;cursor:pointer}
    .ui-info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
    .ui-tile{background:rgba(7,18,36,.68);border:1px solid rgba(148,163,184,.18);border-radius:6px;padding:4px 6px;min-width:0}
    .ui-lbl{font-size:7.2px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#7dd3fc;line-height:1.1;margin-bottom:1px}
    .ui-val{font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ui-mini-map{display:flex;flex-direction:column;flex:1 1 95px;min-height:95px;border-radius:8px;border:1px solid rgba(96,165,250,.26);overflow:hidden;background:#091220}
    .ui-mini-map-h{padding:4px 7px;background:rgba(12,34,68,.95);border-bottom:1px solid rgba(96,165,250,.22);display:flex;align-items:center;justify-content:space-between;gap:4px;flex-shrink:0}
    #profLocationCoordBadge{max-width:165px!important}
    .ui-map-stage{position:relative;flex:1;min-height:70px;width:100%}
    #profLocalLeafletMap{position:absolute;inset:0;background:#091220!important;z-index:1}
    #profLocalLeafletMap .leaflet-tile-pane{filter:invert(100%) hue-rotate(180deg) brightness(86%) contrast(94%) saturate(72%)}
    #profLocalLeafletMap .leaflet-control-zoom{border:1px solid rgba(148,163,184,.3)!important;border-radius:6px!important;overflow:hidden;margin:6px!important}
    #profLocalLeafletMap .leaflet-control-zoom a{background:rgba(10,24,48,.9)!important;color:#e2e8f0!important;border-bottom:1px solid rgba(148,163,184,.22)!important;width:20px!important;height:20px!important;line-height:20px!important;font-size:12px!important}
    #profLocateHereBtn{position:absolute;right:6px;bottom:6px;z-index:450;width:28px;height:28px;border-radius:7px;background:rgba(15,23,42,.78);backdrop-filter:blur(6px);border:1px solid rgba(125,211,252,.55);color:#7dd3fc;display:flex;align-items:center;justify-content:center;cursor:pointer}
    #profLocateHereBtn.is-dir{background:rgba(2,132,199,.9);border-color:#bae6fd;color:#fff}
    .ui-user-pin-icon{background:transparent!important;border:none!important}
    .ui-user-pin{position:relative;width:30px;height:36px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.5))}
    .ui-user-pin-img{position:absolute;top:3.5px;left:4px;width:22px;height:22px;border-radius:9999px;object-fit:cover;background:#0f2544;border:1.5px solid #fff;display:flex;align-items:center;justify-content:center;color:#bae6fd;font-size:9px!important;font-weight:800;overflow:hidden}
    .ui-arch-box{display:flex;align-items:center;justify-content:center;gap:7px;padding:3px 0 2px;flex-shrink:0}
    .ui-cube-wrap{position:relative;display:flex;align-items:center;justify-content:center;width:24px;height:24px;flex-shrink:0}
    .ui-cube-wrap::before{content:'';position:absolute;inset:-2.5px;border-radius:9999px;background:conic-gradient(from 0deg,transparent 0 18%,rgba(56,189,248,.92) 24%,transparent 31% 66%,rgba(125,211,252,.98) 73%,transparent 81%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 2px),#000 calc(100% - 1.5px));mask:radial-gradient(farthest-side,transparent calc(100% - 2px),#000 calc(100% - 1.5px));animation:uiArcSpin 2.3s linear infinite;pointer-events:none}
    .ui-cube-logo{width:100%;height:100%;object-fit:contain}
    .ui-cv-note{font-weight:700;color:#bae6fd;opacity:.9;white-space:nowrap}
    .ui-card{position:relative;background:linear-gradient(165deg,rgba(15,35,68,.92) 0%,rgba(9,22,44,.95) 100%);border:1px solid rgba(96,165,250,.26);border-radius:12px;box-shadow:0 10px 26px rgba(2,6,23,.4),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden}
    .ui-head{padding:7px 12px;background:linear-gradient(90deg,rgba(12,34,68,.95),rgba(23,61,116,.85));border-bottom:1px solid rgba(96,165,250,.22);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;flex-wrap:wrap}
    .ui-sum-bar{background:linear-gradient(90deg,rgba(14,116,144,.22),rgba(30,58,138,.28));border:1px solid rgba(56,189,248,.34);border-radius:8px;padding:6px 10px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px}
    .ui-perf-slot{display:flex;flex-direction:column;min-height:0}
    .ui-kpi-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    @media (min-width:640px){.ui-kpi-row{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media (min-width:1280px){.ui-kpi-row{grid-template-columns:repeat(6,minmax(0,1fr))}}
    .ui-kpi{background:rgba(7,18,36,.74);border:1px solid rgba(96,165,250,.22);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:2px}
    .ui-kpi-bar{height:4px;border-radius:9999px;background:rgba(148,163,184,.2);overflow:hidden;margin-top:3px}
    .ui-kpi-fill{height:100%;border-radius:9999px}
    .ui-charts-top{display:grid;grid-template-columns:1fr;gap:8px}
    @media (min-width:860px){.ui-charts-top{grid-template-columns:1.15fr 1fr}}
    .ui-panel{background:rgba(7,18,36,.64);border:1px solid rgba(148,163,184,.18);border-radius:8px;padding:9px 11px;display:flex;flex-direction:column;min-width:0}
    .ui-ptitle{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.07em;color:#7dd3fc;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;gap:6px}
    .ui-mtx{width:100%;border-collapse:collapse;font-size:9.5px}
    .ui-mtx th{text-align:left;color:#93c5fd;font-size:8px;text-transform:uppercase;letter-spacing:.05em;padding:5px 7px;border-bottom:1px solid rgba(148,163,184,.24);white-space:nowrap}
    .ui-mtx td{padding:6px 7px;border-bottom:1px solid rgba(148,163,184,.12);color:#e2e8f0;white-space:nowrap}
    .ui-mtx tbody tr:hover{background:rgba(56,189,248,.07)}
    .ui-dot{width:7px;height:7px;border-radius:9999px;display:inline-block}
    .ui-bar-bg{flex:1;height:6px;border-radius:9999px;background:rgba(148,163,184,.18);overflow:hidden}
  `;

  function injectStyle() {
    let s = document.getElementById('qmapsUserInfoStyle');
    if (!s) { s = document.createElement('style'); s.id = 'qmapsUserInfoStyle'; document.head.appendChild(s); }
    s.textContent = STYLE_CSS;
  }

  const syncFsState = () => document.getElementById('tab-profile')?.classList.toggle('is-fs', Boolean(document.fullscreenElement || window.innerHeight >= screen.height - 8));
  const tile = (lbl, id, cls = '') => `<div class="ui-tile"><div class="ui-lbl">${lbl}</div><div id="${id}" class="ui-val ${cls}">-</div></div>`;
  const norm = (v) => String(v || '').trim().toUpperCase();
  const fmtN = (n, d = 0) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  const calcGr = (cur, base) => base > 0 ? Math.round(((cur - base) / base) * 100) : (cur > 0 ? 100 : 0);
  const calcPct = (cur, base) => base > 0 ? Math.round((cur / base) * 100) : 0;
  const pctCol = (p) => p >= 90 ? '#34d399' : p >= 70 ? '#fbbf24' : '#fb7185';
  const grCol = (g) => g >= 0 ? '#34d399' : g >= -10 ? '#fbbf24' : '#fb7185';
  const grTag = (g) => `<span style="color:${grCol(g)}">${g >= 0 ? '▲' : '▼'}${g >= 0 ? '+' : ''}${g}%</span>`;

  const HERE_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><path stroke-linecap="round" d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22"/></svg>`;
  const DIR_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11" fill="currentColor" fill-opacity=".22"/></svg>`;
  const WA_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>`;
  const MAIL_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`;

  const SECTION_HTML = `
  <section id="tab-profile" class="hidden flex-1 flex-col min-h-0 p-2.5 overflow-y-auto">
    <div class="ui-layout">
      <div class="ui-cv-col">
        <div class="ui-cv-outer">
          <div class="ui-cv-inner">
            <div class="ui-cv-toprow">
              <button id="profBackToOrgBtn" type="button" class="hidden font-bold text-sky-200 bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.5 rounded-full cursor-pointer">← Kembali</button>
              <span id="profSessionBadge" class="ml-auto font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-1.5 py-0.5 rounded-full">ACTIVE</span>
            </div>
            <div class="ui-cv-ring"><div id="profileAvatarWrapper" class="text-sky-300"></div></div>
            <div id="profFullName" class="font-extrabold text-white tracking-wide truncate max-w-full">-</div>
            <div id="profPosition" class="font-bold text-amber-300 uppercase tracking-wider truncate max-w-full">-</div>
            <div id="profileStatusPill" class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/70 border border-slate-500/40 font-bold text-amber-300">Foto Belum Lengkap</div>
            <div class="ui-cv-btns"><button id="openProfileCameraTabBtn" type="button" class="ui-btn-p">Ganti Foto</button><button id="logoutBtn" type="button" class="ui-btn-o">Sign-Out</button></div>
          </div>

          <div class="ui-cv-access">
            <div class="ui-qa-row"><a id="profWaLinkBtn" href="#" title="WhatsApp" class="ui-ico-btn ui-ico-wa">${WA_SVG}</a><div id="profCvPhone" class="ui-cv-val">-</div></div>
            <div class="ui-qa-row">
              <a id="profEmailLinkBtn" href="#" title="Email" class="ui-ico-btn ui-ico-mail hidden">${MAIL_SVG}</a>
              <div id="profEmailDisplay" class="ui-cv-val hidden"></div>
              <div id="profEmailEditRow" class="ui-email-row"><input id="profEmailInput" type="email" placeholder="nama@perusahaan.com" class="ui-email-inp" /><button id="profSaveEmailBtn" type="button" class="ui-save-btn">Save</button></div>
            </div>
          </div>

          <div class="ui-info-grid">
            ${tile('NIK / Emp No.', 'profNik', 'text-amber-300')}${tile('Region', 'profRegion')}
            ${tile('Unit', 'profUnit')}${tile('AMO', 'profAmo')}
            ${tile('Warehouse', 'profWh')}${tile('Login Date', 'profLoginDate', 'text-emerald-300')}
          </div>

          <div class="ui-mini-map">
            <div class="ui-mini-map-h"><span id="profMapTitle" class="font-extrabold text-sky-100 truncate">▸ My Location</span><span id="profLocationCoordBadge" class="font-bold text-amber-300 bg-slate-950/75 border border-sky-400/35 px-1.5 py-0.5 rounded-full truncate">-</span></div>
            <div class="ui-map-stage"><div id="profLocalLeafletMap"></div><button id="profLocateHereBtn" type="button" title="Fokus ke Lokasi Saya">${HERE_SVG}</button></div>
          </div>

          <div class="ui-arch-box"><div class="ui-cube-wrap"><img src="assets/ry-cube.png" alt="RY Cube" class="ui-cube-logo" onerror="this.src='ry-cube.png'" /></div><div class="ui-cv-note">Enterprise Q-Maps Architecture</div></div>
        </div>
      </div>

      <div id="userMonthlyPerformanceSlot" class="ui-card ui-perf-slot">
        <div class="ui-head">
          <span class="text-[10.5px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 inline-flex items-center justify-center text-[9px]">▸</span>Performance Overview — Volume &amp; CM (MTD vs L3M)</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span id="profPerfScopeBadge" class="text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-indigo-400/40 bg-indigo-500/20 text-indigo-200">SCOPE: -</span>
            <span id="profPerfPeriodBadge" class="text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-sky-400/35 bg-sky-500/15 text-sky-200">-</span>
            <span id="profPerfSourceBadge" class="text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-amber-400/35 bg-amber-500/15 text-amber-200">LOADING</span>
          </div>
        </div>
        <div class="p-2.5 flex flex-col gap-2.5 flex-1 min-h-0">
          <div class="ui-sum-bar">
            <div class="min-w-0 flex-1"><div class="ui-lbl" style="margin-bottom:1px">Executive Summary (MTD • Volume &amp; CM vs L3M + OPlan Coverage)</div><div id="profPerfSummaryText" class="text-[9.5px] font-semibold text-sky-100 leading-snug">Memuat ringkasan performa...</div></div>
            <span id="profPerfGradeBadge" class="shrink-0 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold border border-sky-400/40 bg-slate-950/60 text-sky-200">-</span>
          </div>
          <div id="profPerfBody" class="flex flex-col gap-2.5 flex-1 min-h-0"></div>
        </div>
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
    const day = now.getUTCDate(), daysInM = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let wdTotal = 0, wdElapsed = 0;
    for (let i = 1; i <= daysInM; i++) { const dow = new Date(Date.UTC(y, m, i)).getUTCDay(); if (dow !== 0) { wdTotal++; if (i <= day) wdElapsed++; } }
    return { cur: list[3], l3m: list.slice(0, 3), all: list, wdElapsed: Math.max(1, wdElapsed), wdTotal: Math.max(1, wdTotal) };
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

  function calcOplanCoverage(targetsObj, scope, totalRo) {
    const entries = Object.entries(targetsObj || {}).map(([k, v]) => [norm(k), Number(v) || 0]).filter(([, v]) => v > 0);
    const scopeKeys = [...scope.regionSet, norm(scope.whFilter)].filter(Boolean);
    let sum = 0;
    if (scope.isAllAmo) {
      const regHits = entries.filter(([k]) => !/^(TOTAL|ALL|GLOBAL)/.test(k));
      sum = regHits.reduce((s, [, v]) => s + v, 0) || Number(targetsObj?.TOTAL || targetsObj?.ALL || 0);
    } else {
      sum = scopeKeys.reduce((s, sk) => s + (Number(targetsObj?.[sk]) || 0), 0);
      if (!sum) sum = entries.filter(([k]) => scopeKeys.some(sk => k.includes(sk))).reduce((s, [, v]) => s + v, 0);
    }
    return { targetRo: sum > 0 ? Math.round(sum) : totalRo, hasLive: sum > 0 };
  }

  function readCmEcFromMemory(scope) {
    const raw = window.cmEcData || window.__CM_EC_DATA__ || window.state?.cmEcRows || null;
    if (!Array.isArray(raw) || !raw.length) return null;
    let cm = 0, ec = 0;
    const inScope = (r) => scope.isAllAmo || !scope.regionSet.size || scope.regionSet.has(norm(r.Region || r.region || r.REGION));
    raw.filter(inScope).forEach(r => { cm += Number(r.Callmade ?? r.callmade ?? r.CM ?? r.cm ?? 0) || 0; ec += Number(r['Effective Call'] ?? r.EC ?? r.ec ?? 0) || 0; });
    return (cm > 0 || ec > 0) ? { cm, ec } : null;
  }

  function readDistributionFromMemory(scope) {
    const raw = window.distDetailData || window.__DIST_DETAIL_DATA__ || window.state?.distDetailRows || null;
    if (!Array.isArray(raw) || !raw.length) return null;
    const roSet = new Set();
    const inScope = (r) => scope.isAllAmo || !scope.regionSet.size || scope.regionSet.has(norm(r.Region || r.region || r.REGION));
    raw.filter(inScope).forEach(r => { const c = String(r.Customer || r['Customer Code'] || r.customer || '').trim(); if (c) roSet.add(c); });
    return roSet.size > 0 ? roSet.size : null;
  }

  async function fetchAllSalesRows(monthsCsv, scope) {
    const mem = window.salesDetailData || window.__SALES_DETAIL_DATA__ || window.state?.salesDetailRows;
    if (Array.isArray(mem) && mem.length > 0) return mem;
    const out = [], limit = 10000; let offset = 0, hasMore = true, loops = 0;
    while (hasMore && loops < 12) {
      const q = new URLSearchParams({ months: monthsCsv, limit: String(limit), offset: String(offset), include_total: loops === 0 ? '1' : '0' });
      if (scope.whFilter) q.set('ws_name', scope.whFilter);
      else if (!scope.isAllAmo && scope.regionSet.size === 1) q.set('region', [...scope.regionSet][0]);
      const res = await fetch(`/api/sales_detail?${q.toString()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
      const rows = Array.isArray(res?.rows) ? res.rows : [];
      if (!rows.length) break;
      out.push(...rows);
      hasMore = Boolean(res?.hasMore && rows.length === limit);
      offset += rows.length; loops++;
    }
    return out;
  }

  function buildBarChartSvg(barsData, l3mAvg) {
    const maxV = Math.max(...barsData.map(w => w.val), l3mAvg, 1) * 1.18;
    const W = 320, H = 136, pL = 32, pB = 20, pT = 14, bw = 44, gap = 22, yOf = (v) => pT + (H - pT - pB) * (1 - v / maxV), ly = yOf(l3mAvg);
    const bars = barsData.map((w, i) => {
      const x = pL + 12 + i * (bw + gap), y = yOf(w.val), h = Math.max(2, H - pB - y), col = w.isCur ? '#38bdf8' : '#1e40af';
      return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="4" fill="${col}" opacity="${w.isCur ? '.96' : '.78'}"/>
        <text x="${x + bw / 2}" y="${Math.max(10, y - 4)}" text-anchor="middle" fill="${w.isCur ? '#e0f2fe' : '#93c5fd'}" font-size="8.5" font-weight="700">${fmtN(w.val, 1)}</text>
        <text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle" fill="${w.isCur ? '#38bdf8' : '#94a3b8'}" font-size="8.5" font-weight="800">${w.lbl}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-[142px]">
      <line x1="${pL}" y1="${H - pB}" x2="${W - 8}" y2="${H - pB}" stroke="rgba(148,163,184,.28)" stroke-width="1"/>
      <line x1="${pL}" y1="${ly}" x2="${W - 8}" y2="${ly}" stroke="#fbbf24" stroke-width="1.2" stroke-dasharray="4 3"/>
      <text x="${pL - 4}" y="${ly + 3}" text-anchor="end" fill="#fbbf24" font-size="7.5" font-weight="800">L3M</text>${bars}</svg>`;
  }

  function buildDonutSvg(parts, centerTop, centerBot) {
    const tot = parts.reduce((s, p) => s + p.val, 0) || 1, R = 33, C = 2 * Math.PI * R; let off = 0;
    const arcs = parts.map(p => { const d = (p.val / tot) * C, el = `<circle cx="45" cy="45" r="${R}" fill="none" stroke="${p.col}" stroke-width="11" stroke-dasharray="${d.toFixed(2)} ${(C - d).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 45 45)"/>`; off += d; return el; }).join('');
    return `<svg viewBox="0 0 90 90" class="w-[82px] h-[82px] shrink-0">${arcs}<circle cx="45" cy="45" r="24" fill="#071224"/>
      <text x="45" y="43" text-anchor="middle" fill="#f8fafc" font-size="10" font-weight="800">${centerTop}</text>
      <text x="45" y="54" text-anchor="middle" fill="#7dd3fc" font-size="6.8" font-weight="700">${centerBot}</text></svg>`;
  }

  function renderPerfDashboard(m, win, scopeLabel, sourceLabel) {
    const body = document.getElementById('profPerfBody'), badge = document.getElementById('profPerfSourceBadge');
    const pBadge = document.getElementById('profPerfPeriodBadge'), sBadge = document.getElementById('profPerfScopeBadge');
    const sumEl = document.getElementById('profPerfSummaryText'), grdEl = document.getElementById('profPerfGradeBadge');
    if (!body) return;
    if (sBadge) sBadge.textContent = scopeLabel;
    if (pBadge) pBadge.textContent = `${win.cur.full} • WD ${win.wdElapsed}/${win.wdTotal}`;
    if (badge) { badge.textContent = sourceLabel; badge.className = sourceLabel.startsWith('LIVE') ? 'text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 text-emerald-300' : 'text-[8.5px] font-bold px-2 py-0.5 rounded-full border border-amber-400/35 bg-amber-500/15 text-amber-200'; }

    const gVol = calcGr(m.vol, m.l3mVol), gCm = calcGr(m.cm, m.l3mCm);
    const estClose = (m.vol / win.wdElapsed) * win.wdTotal, avgWd = m.vol / win.wdElapsed;
    const ecRate = calcPct(m.ec, m.cm), distPct = calcPct(m.distRo, m.totalRo), oplCovPct = calcPct(m.totalRo, m.oplanRo);
    const totFac = Math.max(m.tspmVol + m.prtVol, 0.01), tspmPct = Math.round((m.tspmVol / totFac) * 100);
    const totCh = Math.max(m.wsVol + m.nonWsVol, 0.01), wsPct = Math.round((m.wsVol / totCh) * 100);

    if (sumEl) sumEl.textContent = `[${scopeLabel}] Vol ${fmtN(m.vol, 2)} BIO (${gVol >= 0 ? '+' : ''}${gVol}% vs L3M ${fmtN(m.l3mVol, 2)}) • Est. Close ${fmtN(estClose, 2)} BIO • CM ${fmtN(m.cm)} (${gCm >= 0 ? '+' : ''}${gCm}% vs L3M ${fmtN(m.l3mCm)}) • EC ${fmtN(m.ec)} (${ecRate}%) • DS ${fmtN(m.ds, 2)} • OPlan ${fmtN(m.totalRo)}/${fmtN(m.oplanRo)} RO • Dist ${fmtN(m.distRo)} RO (${distPct}%).`;
    if (grdEl) { const c = grCol(gVol); grdEl.textContent = `VOL ${gVol >= 0 ? '+' : ''}${gVol}% L3M`; grdEl.style.color = c; grdEl.style.borderColor = c; grdEl.style.background = 'rgba(7,18,36,.75)'; }

    const kpi = (lbl, val, sub, rightHtml, barPct, color) => `<div class="ui-kpi">
      <div class="flex items-center justify-between gap-1"><span class="ui-lbl" style="margin:0">${lbl}</span><span class="text-[8px] font-extrabold shrink-0">${rightHtml}</span></div>
      <div class="text-[12.5px] font-extrabold text-white leading-tight truncate">${val}</div>
      <div class="text-[8px] text-slate-400 truncate">${sub}</div>
      <div class="ui-kpi-bar"><div class="ui-kpi-fill" style="width:${Math.min(100, Math.max(4, barPct))}%;background:${color}"></div></div></div>`;

    const famRows = (m.topFams || []).slice(0, 5).map(([f, v]) => {
      const fp = Math.round((v / Math.max(m.vol, 0.01)) * 100);
      return `<div class="flex items-center gap-2 text-[8.5px]"><span class="w-16 shrink-0 font-bold text-slate-200 truncate">${f}</span><div class="ui-bar-bg"><div class="h-full rounded-full" style="width:${Math.min(100, fp)}%;background:#38bdf8"></div></div><span class="w-24 shrink-0 whitespace-nowrap text-right font-mono text-sky-200">${fmtN(v, 1)} (${fp}%)</span></div>`;
    }).join('');

    const matrixRows = [
      ['Volume (BIO)', fmtN(m.vol, 2), `L3M ${fmtN(m.l3mVol, 2)}`, grTag(gVol), grCol(gVol), 'Sales Detail View'],
      ['Est. Closing', fmtN(estClose, 2), `${win.wdElapsed}/${win.wdTotal} WD`, `<span class="text-cyan-300">${fmtN(avgWd, 1)}/d</span>`, '#22d3ee', 'Sales Detail View'],
      ['OPlan Coverage', `${fmtN(m.oplanRo)} RO`, `Reg ${fmtN(m.totalRo)} RO`, `<span style="color:${pctCol(oplCovPct)}">${oplCovPct}%</span>`, pctCol(oplCovPct), 'Operational Plan'],
      ['Callmade (CM)', fmtN(m.cm), `L3M ${fmtN(m.l3mCm)}`, grTag(gCm), grCol(gCm), 'CM EC Report'],
      ['Effective Call (EC)', fmtN(m.ec), `CR ${ecRate}%`, `<span style="color:${pctCol(ecRate)}">${ecRate}%</span>`, pctCol(ecRate), 'CM EC Report'],
      ['Dropsize', `${fmtN(m.ds, 2)} BIO`, 'MTD Only', '<span class="text-sky-300">MTD</span>', '#38bdf8', 'CM EC Report'],
      ['Distribution', `${fmtN(m.distRo)} RO`, `of ${fmtN(m.totalRo)} RO`, `<span style="color:${pctCol(distPct)}">${distPct}%</span>`, pctCol(distPct), 'Dist. Detail View']
    ].map(([k, mtd, ref, ind, col, src]) => `<tr><td class="font-bold text-slate-200">${k}</td><td class="text-right font-bold text-white">${mtd}</td><td class="text-right text-slate-400">${ref}</td><td class="text-right font-extrabold">${ind}</td><td class="text-slate-400 text-[8.5px]">${src}</td><td class="text-center"><span class="ui-dot" style="background:${col}"></span></td></tr>`).join('');

    body.innerHTML = `
      <div class="ui-kpi-row">
        ${kpi('Volume BIO', `${fmtN(m.vol, 2)}`, `L3M ${fmtN(m.l3mVol, 2)} BIO`, grTag(gVol), m.l3mVol ? (m.vol / m.l3mVol) * 100 : 100, grCol(gVol))}
        ${kpi('Est. Close', `${fmtN(estClose, 2)}`, `${fmtN(avgWd, 1)}/WD • ${win.wdElapsed}/${win.wdTotal}`, '<span class="text-cyan-300">EOM</span>', Math.round((win.wdElapsed / win.wdTotal) * 100), '#22d3ee')}
        ${kpi('OPlan Cov.', `${fmtN(m.oplanRo)} RO`, `Reg. ${fmtN(m.totalRo)} RO`, `<span style="color:${pctCol(oplCovPct)}">${oplCovPct}%</span>`, oplCovPct, pctCol(oplCovPct))}
        ${kpi('CM / EC', `${fmtN(m.cm)} / ${fmtN(m.ec)}`, `CM L3M ${fmtN(m.l3mCm)} • CR ${ecRate}%`, grTag(gCm), m.l3mCm ? (m.cm / m.l3mCm) * 100 : 100, grCol(gCm))}
        ${kpi('Dropsize', `${fmtN(m.ds, 2)}`, 'BIO / EC • MTD', '<span class="text-sky-300">MTD</span>', 100, '#38bdf8')}
        ${kpi('Distribution', `${distPct}%`, `${fmtN(m.distRo)}/${fmtN(m.totalRo)} RO`, `<span style="color:${pctCol(distPct)}">${distPct}%</span>`, distPct, pctCol(distPct))}
      </div>
      <div class="ui-charts-top">
        <div class="ui-panel"><div class="ui-ptitle"><span>Monthly Volume Trend (BIO)</span><span class="text-amber-300 text-[8px]">-- L3M AVG</span></div>${buildBarChartSvg(m.bars, m.l3mVol)}</div>
        <div class="ui-panel gap-2">
          <div class="ui-ptitle" style="margin-bottom:0"><span>Factory, Channel &amp; Brand Family</span><span class="text-sky-300 text-[8px]">WS ${wsPct}%</span></div>
          <div class="flex items-center gap-3">
            ${buildDonutSvg([{ val: m.tspmVol, col: '#38bdf8' }, { val: m.prtVol, col: '#f59e0b' }], `${tspmPct}%`, 'TSPM')}
            <div class="flex-1 min-w-0 space-y-1.5 text-[8.5px]">
              <div class="flex justify-between gap-2"><span class="text-sky-300 font-bold">● TSPM</span><span class="font-mono text-white whitespace-nowrap">${fmtN(m.tspmVol, 1)} (${tspmPct}%)</span></div>
              <div class="flex justify-between gap-2"><span class="text-amber-300 font-bold">● PRT</span><span class="font-mono text-white whitespace-nowrap">${fmtN(m.prtVol, 1)} (${100 - tspmPct}%)</span></div>
              <div class="flex items-center gap-2 pt-0.5"><span class="text-slate-400 w-7 shrink-0">WS</span><div class="ui-bar-bg"><div class="h-full rounded-full" style="width:${wsPct}%;background:#38bdf8"></div></div><span class="text-sky-200 font-mono w-9 text-right shrink-0">${wsPct}%</span></div>
              <div class="flex items-center gap-2"><span class="text-slate-400 w-7 shrink-0">NON</span><div class="ui-bar-bg"><div class="h-full rounded-full" style="width:${100 - wsPct}%;background:#f59e0b"></div></div><span class="text-amber-200 font-mono w-9 text-right shrink-0">${100 - wsPct}%</span></div>
            </div>
          </div>
          <div class="space-y-1.5 pt-1.5 border-t border-slate-700/50">${famRows || '<div class="text-[8.5px] text-slate-400">Tidak ada data brand family</div>'}</div>
        </div>
      </div>
      <div class="ui-panel overflow-x-auto flex-1">
        <div class="ui-ptitle"><span>Indicator Matrix</span><span class="text-[8px] text-slate-400">Vol &amp; CM dibanding L3M</span></div>
        <table class="ui-mtx"><thead><tr><th>Metric</th><th class="text-right">MTD Actual</th><th class="text-right">Reference</th><th class="text-right">Indicator</th><th>Source Module</th><th class="text-center">St</th></tr></thead><tbody>${matrixRows}</tbody></table>
      </div>`;
  }

  function sumSales(rows) {
    let vol = 0, wsVol = 0, nonWsVol = 0, tspmVol = 0, prtVol = 0;
    const ecSet = new Set(), distSet = new Set(), famMap = new Map();
    rows.forEach(r => {
      const b = Number(r.BIO) || 0, dt = String(r['Sales Date'] || ''), cust = String(r['Customer Code'] || '').trim();
      const fac = norm(r.FACTORY), fam = String(r.FAM || r.Brand || 'OTHER').trim().toUpperCase();
      vol += b;
      if (norm(r.CH) === 'WS') wsVol += b; else nonWsVol += b;
      if (fac.includes('PRT') || fac.includes('PARTNER')) prtVol += b; else tspmVol += b;
      famMap.set(fam, (famMap.get(fam) || 0) + b);
      if (cust) { distSet.add(cust); ecSet.add(`${dt}|${cust}`); }
    });
    return { vol, wsVol, nonWsVol, tspmVol, prtVol, topFams: [...famMap.entries()].sort((a, b) => b[1] - a[1]), ec: ecSet.size, distRo: distSet.size };
  }

  async function loadUserPerformance(u) {
    const myReq = ++perfReqId; if (!u) return;
    const win = getMonthWindowWita(), scope = await resolveOrgScope(u);
    if (myReq !== perfReqId) return;
    const cq = new URLSearchParams({ mode: 'map' });
    if (scope.whFilter) cq.set('ws_name', scope.whFilter);
    else if (!scope.isAllAmo && scope.regionSet.size === 1) cq.set('region', [...scope.regionSet][0]);
    try {
      const [sRowsRaw, cRes, oRes] = await Promise.all([
        fetchAllSalesRows(win.all.map(x => x.ym).join(','), scope),
        fetch(`/api/cust_detail?${cq.toString()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('/api/oplan_targets', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
      ]);
      if (myReq !== perfReqId) return;
      const inScope = (row) => scope.isAllAmo || !scope.regionSet.size || scope.regionSet.has(norm(row.Region || row.region));
      const sRows = (Array.isArray(sRowsRaw) ? sRowsRaw : []).filter(inScope);
      const cRows = (Array.isArray(cRes?.rows) ? cRes.rows : []).filter(inScope);
      const cmEcMem = readCmEcFromMemory(scope), distMem = readDistributionFromMemory(scope);
      if (sRows.length || cRows.length) {
        const byYm = new Map(); win.all.forEach(m => byYm.set(m.ym, []));
        sRows.forEach(r => { const ym = String(r['Sales Date'] || '').slice(0, 7); if (byYm.has(ym)) byYm.get(ym).push(r); });
        const curS = sumSales(byYm.get(win.cur.ym) || []);
        const prevStats = win.l3m.map(m => sumSales(byYm.get(m.ym) || []));
        const prevVols = prevStats.map(p => p.vol), activeVols = prevVols.filter(v => v > 0);
        const l3mVol = activeVols.length ? activeVols.reduce((a, b) => a + b, 0) / activeVols.length : 0;
        const prevCms = prevStats.map(p => p.ec > 0 ? Math.round(p.ec * 1.18) : 0).filter(v => v > 0);
        const l3mCm = prevCms.length ? Math.round(prevCms.reduce((a, b) => a + b, 0) / prevCms.length) : 0;
        const ec = cmEcMem ? cmEcMem.ec : curS.ec;
        const cm = cmEcMem ? cmEcMem.cm : Math.max(ec, Math.round(ec * 1.18));
        const distRo = distMem !== null ? distMem : curS.distRo;
        const totalRo = Math.max(cRows.length, distRo);
        const opl = calcOplanCoverage(oRes?.targets, scope, totalRo);
        return renderPerfDashboard({
          vol: curS.vol, wsVol: curS.wsVol, nonWsVol: curS.nonWsVol, tspmVol: curS.tspmVol, prtVol: curS.prtVol, topFams: curS.topFams, l3mVol, l3mCm,
          bars: win.all.map((m, i) => ({ lbl: m.lbl, isCur: i === 3, val: i === 3 ? curS.vol : prevVols[i] })),
          cm, ec, ds: ec > 0 ? curS.vol / ec : 0, distRo, totalRo, oplanRo: opl.targetRo
        }, win, scope.label, opl.hasLive ? 'LIVE D1 + OPLAN' : 'LIVE D1');
      }
    } catch (_) {}
    if (myReq !== perfReqId) return;
    const mult = Math.max(1, scope.srCount), v1 = +(20.1 * mult).toFixed(2), v2 = +(21.4 * mult).toFixed(2), v3 = +(19.5 * mult).toFixed(2), vCur = +(21.8 * mult).toFixed(2);
    const ec = Math.round(74 * mult), cm = Math.round(92 * mult), l3mCm = Math.round(88 * mult), distRo = Math.round(52 * mult), totalRo = Math.round(64 * mult);
    renderPerfDashboard({
      vol: vCur, wsVol: +(vCur * 0.88).toFixed(2), nonWsVol: +(vCur * 0.12).toFixed(2), tspmVol: +(vCur * 0.645).toFixed(2), prtVol: +(vCur * 0.355).toFixed(2),
      topFams: [['ESSE', vCur * 0.63], ['WIN', vCur * 0.31], ['CLIMAX', vCur * 0.04], ['JUARA', vCur * 0.02]],
      l3mVol: +((v1 + v2 + v3) / 3).toFixed(2), l3mCm,
      bars: [{ lbl: win.l3m[0].lbl, val: v1, isCur: false }, { lbl: win.l3m[1].lbl, val: v2, isCur: false }, { lbl: win.l3m[2].lbl, val: v3, isCur: false }, { lbl: 'MTD', val: vCur, isCur: true }],
      cm, ec, ds: ec ? vCur / ec : 0, distRo, totalRo, oplanRo: Math.round(68 * mult)
    }, win, scope.label, 'SAMPLE');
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
    profLeafletMap.fitBounds(profRouteLayer.getBounds(), { padding: [20, 20] });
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
    return L.divIcon({ className: 'ui-user-pin-icon', iconSize: [30, 36], iconAnchor: [15, 35], html: `<div class="ui-user-pin"><svg viewBox="0 0 44 52" width="30" height="36"><path d="M22 1C10.95 1 2 9.95 2 21c0 13.4 20 30 20 30s20-16.6 20-30C42 9.95 33.05 1 22 1z" fill="#e6553f" stroke="#fff" stroke-width="1.8"/><circle cx="22" cy="21" r="16" fill="#fff"/></svg>${inner}</div>` });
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
    if (badge) { badge.textContent = readOnly ? 'VIEW ONLY' : 'ACTIVE'; badge.className = readOnly ? 'ml-auto font-bold text-amber-300 bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 rounded-full' : 'ml-auto font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-1.5 py-0.5 rounded-full'; }
    const mapTitle = document.getElementById('profMapTitle'); if (mapTitle) mapTitle.textContent = readOnly ? `▸ ${u?.name || 'User'} Location` : '▸ My Location';
    const actBtn = document.getElementById('profLocateHereBtn'); if (actBtn) { actBtn.innerHTML = readOnly ? DIR_SVG : HERE_SVG; actBtn.classList.toggle('is-dir', readOnly); actBtn.title = readOnly ? 'Tampilkan rute ke user ini' : 'Fokus ke Lokasi Saya'; }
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
    setT('profAmo', u.amo); setT('profWh', u.wh); setT('profCvPhone', u.whatsapp); setT('profLoginDate', u.loginDate);
    renderEmailView(u.email, readOnly);
    const waBtn = document.getElementById('profWaLinkBtn'), waDigits = String(u.whatsapp || '').replace(/\D+/g, '');
    if (waBtn) { const waNum = waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits; waBtn.href = waNum ? `whatsapp://send?phone=${waNum}` : '#'; waBtn.classList.toggle('opacity-50', !waNum); waBtn.classList.toggle('pointer-events-none', !waNum); }
    const url = String(u.profileUrl || '').trim(), aw = document.getElementById('profileAvatarWrapper');
    if (aw) { const init = String(u.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(); aw.innerHTML = /^https?:\/\//i.test(url) ? `<img src="${url}" alt="${u.name || ''}" />` : `<div class="w-full h-full flex items-center justify-center text-2xl font-extrabold text-sky-200">${init}</div>`; }
    const pill = document.getElementById('profileStatusPill');
    if (pill) { const ok = /^https?:\/\//i.test(url); pill.textContent = ok ? '✓ Verified Profile' : 'Foto Belum Lengkap'; pill.className = `mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/70 border border-slate-500/40 font-bold ${ok ? 'text-emerald-300' : 'text-amber-300'}`; }
    if (/^https?:\/\//i.test(url)) setTimeout(() => autoTransparentAvatar(url, myReq), 80);
    syncEmailFromServer(u.nik, readOnly, myReq);
  }

  window.updateProfileLocationMap = function (latLngStr, userOverride = null) {
    const activeU = userOverride || viewingUser || getLoggedUser();
    const parsed = parseLatLng(latLngStr || activeU?.loginLocation || (!isReadOnlyView ? (localStorage.getItem('qmaps_last_gps') || '-3.410452, 114.672451') : ''));
    const badge = document.getElementById('profLocationCoordBadge'), box = document.getElementById('profLocalLeafletMap');
    clearRouteLayers();
    if (!parsed) { lastCoord = null; if (badge) badge.textContent = 'Belum ada GPS'; if (profLeafletMarker && profLeafletMap) { profLeafletMap.removeLayer(profLeafletMarker); profLeafletMarker = null; } return; }
    lastCoord = [parsed[0], parsed[1]]; if (badge) { badge.textContent = `${parsed[2]}, ${parsed[3]}`; badge.title = `${parsed[2]}, ${parsed[3]}`; }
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