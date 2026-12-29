// =========================================================================
// QMAPS MODULE: USER INFORMATION (DARK SAPPHIRE CV + BENTO + IN-MAP ROUTE)
// File: qmaps/js/user-information.js
// =========================================================================
(function () {
  window.__QMAPS_USER_INFO_LOADED__ = true;
  let profLeafletMap = null, profLeafletMarker = null, profOriginMarker = null, profRouteLayer = null;
  let lastCoord = [-3.410452, 114.672451], viewingUser = null, isReadOnlyView = false, avatarReqId = 0, mountTimer = null;
  const BC_TEXT = '[RMUM20104A] System Manager > User Information.';
  const API_BASE = 'https://ktng.asia/api/users';

  const STYLE_CSS = `
    #tab-profile{background:linear-gradient(155deg,#081529 0%,#0f2342 52%,#071120 100%);color:#e2e8f0}
    @keyframes uiArcSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
    .ui-layout{display:grid;grid-template-columns:1fr;gap:10px;width:100%;flex:1;min-height:0}
    @media (min-width:1024px){.ui-layout{grid-template-columns:256px 1fr 270px;grid-template-rows:auto 1fr;align-items:stretch}.ui-cv-col{grid-row:1/3}.ui-perf-slot{grid-column:2/4}}
    .ui-cv-col{position:relative;display:flex;flex-direction:column;min-height:0}
    .ui-cv-outer{position:relative;width:100%;flex:1;min-height:0;display:flex;flex-direction:column;background:linear-gradient(180deg,#0d2244 0%,#163a70 58%,#0c1d38 100%);border-radius:12px 12px 36px 36px;border:1px solid rgba(96,165,250,.28);box-shadow:0 12px 28px rgba(2,6,23,.45),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden;padding-bottom:10px}
    .ui-cv-inner{position:relative;z-index:2;width:100%;display:flex;flex-direction:column;align-items:center;text-align:center;padding:12px 14px 12px;background:linear-gradient(180deg,#0b1d3a 0%,#112a52 78%,#0e2446 100%);border-radius:12px 12px 32px 32px;border-bottom:1px solid rgba(125,211,252,.22);box-shadow:0 8px 18px rgba(2,6,23,.38)}
    .ui-cv-ring{position:relative;width:102px;height:102px;border-radius:9999px;padding:3px;background:linear-gradient(145deg,#38bdf8 0%,#2563eb 55%,#1e3a8a 100%);box-shadow:0 0 16px rgba(56,189,248,.22),0 6px 14px rgba(2,6,23,.5);display:flex;align-items:center;justify-content:center;margin-bottom:6px;transition:all .25s ease}
    #profileAvatarWrapper{width:100%!important;height:100%!important;border-radius:9999px!important;background:radial-gradient(circle at 50% 35%,#163054 0%,#09162b 100%)!important;display:flex!important;align-items:flex-end!important;justify-content:center!important;overflow:hidden!important}
    #profileAvatarWrapper img{width:100%!important;height:100%!important;object-fit:contain!important;object-position:bottom center!important;filter:brightness(1.01) contrast(1.03) saturate(1.05);-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%);mask-image:linear-gradient(to bottom,#000 0%,#000 84%,transparent 100%)}
    .ui-cv-div{display:flex;align-items:center;gap:8px;width:84%;margin:6px 0 4px;font-size:8px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#93c5fd}
    .ui-cv-div::before,.ui-cv-div::after{content:'';flex:1;height:1px;background:rgba(147,197,253,.28)}
    .ui-cv-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;width:90%;padding-top:8px}
    .ui-cv-access{position:relative;z-index:2;padding:4px 14px 4px;display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;text-align:center}
    .ui-cv-contact-item{display:flex;flex-direction:column;align-items:center;gap:2px;width:100%}
    .ui-ico-btn{width:32px;height:32px;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;transition:transform .15s,filter .15s,width .25s,height .25s}
    .ui-ico-btn:hover{transform:scale(1.08);filter:brightness(1.12)}
    .ui-ico-wa{background:rgba(16,185,129,.18);border:1px solid rgba(52,211,153,.5);color:#34d399;box-shadow:0 0 10px rgba(16,185,129,.22)}
    .ui-ico-mail{background:rgba(56,189,248,.16);border:1px solid rgba(125,211,252,.48);color:#7dd3fc;box-shadow:0 0 10px rgba(56,189,248,.2)}
    .ui-cv-val{width:100%;text-align:center;font-size:10px;font-weight:700;color:#e0f2fe;letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ui-email-row{display:flex;align-items:center;gap:5px;width:100%}
    #profEmailEditRow.hidden,#profEmailDisplay.hidden,#profEmailLinkBtn.hidden,#profBackToOrgBtn.hidden,#openProfileCameraTabBtn.hidden,#logoutBtn.hidden{display:none!important}
    .ui-email-inp{flex:1;min-width:0;background:rgba(7,18,36,.68);border:1px solid rgba(125,211,252,.28);border-radius:6px;padding:4px 7px;font-size:9.5px;font-weight:600;color:#f8fafc;outline:none}
    .ui-email-inp:focus{border-color:#38bdf8;box-shadow:0 0 0 1px rgba(56,189,248,.35)}
    .ui-save-btn{flex-shrink:0;background:rgba(16,185,129,.2);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;font-size:8.5px;font-weight:700;padding:4px 8px;border-radius:6px;cursor:pointer}
    .ui-save-btn:hover{background:rgba(16,185,129,.35);color:#fff}
    .ui-save-btn:disabled{opacity:.55;cursor:wait}
    .ui-arch-box{margin-top:auto;padding:6px 12px 4px;display:flex;flex-direction:column;align-items:center;gap:4px;width:100%;position:relative;z-index:2;flex-shrink:0}
    .ui-cube-wrap{position:relative;display:flex;align-items:center;justify-content:center;width:36px;height:36px;transition:width .25s ease,height .25s ease}
    .ui-cube-wrap::before{content:'';position:absolute;inset:-4px;border-radius:9999px;background:conic-gradient(from 0deg,transparent 0 18%,rgba(56,189,248,.92) 24%,transparent 31% 66%,rgba(125,211,252,.98) 73%,transparent 81%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px));mask:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px));animation:uiArcSpin 2.3s linear infinite;pointer-events:none}
    .ui-cube-logo{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 2px 6px rgba(2,6,23,.6))}
    .ui-cv-note{font-size:8px;font-weight:700;color:#bae6fd;opacity:.88;text-align:center;letter-spacing:.04em;line-height:1.2}
    #tab-profile.is-fs .ui-cv-outer{border-radius:12px 12px 44px 44px;padding-bottom:18px}
    #tab-profile.is-fs .ui-cv-inner{padding:18px 16px 20px;border-radius:12px 12px 38px 38px}
    #tab-profile.is-fs .ui-cv-ring{width:128px;height:128px;margin-bottom:10px}
    #tab-profile.is-fs .ui-cv-div{margin:12px 0 8px;font-size:8.5px}
    #tab-profile.is-fs .ui-cv-btns{gap:8px;padding-top:12px}
    #tab-profile.is-fs .ui-cv-access{padding:6px 18px 8px;gap:10px}
    #tab-profile.is-fs .ui-cv-contact-item{gap:4px}
    #tab-profile.is-fs .ui-ico-btn{width:38px;height:38px}
    #tab-profile.is-fs .ui-cv-val{font-size:10.5px}
    #tab-profile.is-fs .ui-arch-box{padding:10px 14px 4px;gap:7px}
    #tab-profile.is-fs .ui-cube-wrap{width:82px;height:82px}
    #tab-profile.is-fs .ui-cv-note{font-size:8.5px}
    .ui-card{position:relative;background:linear-gradient(165deg,rgba(15,35,68,.92) 0%,rgba(9,22,44,.95) 100%);border:1px solid rgba(96,165,250,.26);border-radius:10px;box-shadow:0 10px 26px rgba(2,6,23,.4),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden}
    .ui-head{padding:7px 12px;background:linear-gradient(90deg,rgba(12,34,68,.95),rgba(23,61,116,.85));border-bottom:1px solid rgba(96,165,250,.22);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0}
    .ui-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:10px}
    @media (min-width:768px){.ui-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
    .ui-tile{background:rgba(7,18,36,.68);border:1px solid rgba(148,163,184,.18);border-radius:7px;padding:7px 9px;min-width:0;transition:border-color .15s,background .15s}
    .ui-tile:hover{border-color:rgba(56,189,248,.48);background:rgba(14,34,66,.82)}
    .ui-lbl{font-size:8.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#7dd3fc;margin-bottom:2px}
    .ui-val{font-size:10.5px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ui-copy-btn{flex-shrink:0;background:rgba(56,189,248,.14);border:1px solid rgba(56,189,248,.35);color:#7dd3fc;font-size:8.5px;font-weight:700;padding:2px 7px;border-radius:4px;cursor:pointer}
    .ui-copy-btn:hover{background:rgba(56,189,248,.28);color:#fff}
    .ui-btn-p{background:linear-gradient(180deg,#0284c7 0%,#0369a1 100%);border:1px solid rgba(125,211,252,.5);color:#fff;font-size:9.5px;font-weight:700;padding:5px 10px;border-radius:9999px;cursor:pointer;transition:filter .15s}
    .ui-btn-p:hover{filter:brightness(1.12)}
    .ui-btn-o{background:rgba(225,29,72,.14);border:1px solid rgba(251,113,133,.48);color:#fda4af;font-size:9.5px;font-weight:700;padding:5px 10px;border-radius:9999px;cursor:pointer;transition:background .15s,color .15s}
    .ui-btn-o:hover{background:rgba(225,29,72,.32);color:#fff}
    .ui-map-box{display:flex;flex-direction:column;min-height:236px;height:100%}
    .ui-map-stage{position:relative;flex:1;min-height:200px;width:100%}
    #profLocalLeafletMap{position:absolute;inset:0;background:#091220!important;z-index:1}
    #profLocalLeafletMap .leaflet-tile-pane{filter:invert(100%) hue-rotate(180deg) brightness(86%) contrast(94%) saturate(72%)}
    #profLocalLeafletMap .leaflet-control-zoom{border:1px solid rgba(148,163,184,.3)!important;border-radius:7px!important;overflow:hidden;margin:8px!important}
    #profLocalLeafletMap .leaflet-control-zoom a{background:rgba(10,24,48,.9)!important;color:#e2e8f0!important;border-bottom:1px solid rgba(148,163,184,.22)!important;width:24px!important;height:24px!important;line-height:24px!important;font-size:13px!important}
    #profLocateHereBtn{position:absolute;right:8px;bottom:8px;z-index:450;width:32px;height:32px;border-radius:8px;background:rgba(15,23,42,.72);backdrop-filter:blur(8px);border:1px solid rgba(125,211,252,.55);color:#7dd3fc;display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px rgba(56,189,248,.38);cursor:pointer;transition:transform .15s,background .15s}
    #profLocateHereBtn.is-dir{background:rgba(2,132,199,.88);border-color:#bae6fd;color:#fff}
    #profLocateHereBtn:hover{transform:scale(1.06)}
    .ui-user-pin-icon{background:transparent!important;border:none!important}
    .ui-user-pin{position:relative;width:44px;height:52px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.55))}
    .ui-user-pin-img{position:absolute;top:5px;left:6px;width:32px;height:32px;border-radius:9999px;object-fit:cover;background:#0f2544;border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#bae6fd;font-size:11px;font-weight:800;overflow:hidden}
    .ui-perf-slot{min-height:190px;border:1px dashed rgba(96,165,250,.28);border-radius:10px;background:rgba(9,22,44,.45)}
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

  const tile = (lbl, id, cls = '', span = '') =>
    `<div class="ui-tile ${span}"><div class="ui-lbl">${lbl}</div><div id="${id}" class="ui-val ${cls}">-</div></div>`;
  const HERE_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="7.5" stroke-opacity=".9"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><path stroke-linecap="round" d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22"/></svg>`;
  const DIR_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11" fill="currentColor" fill-opacity=".22"/></svg>`;
  const WA_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.04 0C5.47 0 .12 5.35.12 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.28-1.65a11.9 11.9 0 0 0 5.76 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.45-8.42zM12.05 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.63-.24-.37a9.87 9.87 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.91 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"/></svg>`;
  const MAIL_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`;

  const SECTION_HTML = `
  <section id="tab-profile" class="hidden flex-1 flex-col min-h-0 p-2.5 sm:p-3 overflow-y-auto">
    <div class="ui-layout">
      <div class="ui-cv-col">
        <div class="ui-cv-outer">
          <div class="ui-cv-inner">
            <div class="ui-cv-ring"><div id="profileAvatarWrapper" class="text-sky-300"></div></div>
            <div id="profFullName" class="text-[12.5px] font-extrabold text-white tracking-wide truncate max-w-full">-</div>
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
            <div class="ui-cv-contact-item">
              <a id="profWaLinkBtn" href="#" title="Buka WhatsApp Desktop" class="ui-ico-btn ui-ico-wa">${WA_SVG}</a>
              <div id="profCvPhone" class="ui-cv-val">-</div>
            </div>
            <div class="ui-cv-contact-item">
              <a id="profEmailLinkBtn" href="#" title="Kirim Email" class="ui-ico-btn ui-ico-mail hidden">${MAIL_SVG}</a>
              <div id="profEmailDisplay" class="ui-cv-val hidden"></div>
              <div id="profEmailEditRow" class="ui-email-row">
                <input id="profEmailInput" type="email" placeholder="nama@perusahaan.com" class="ui-email-inp" />
                <button id="profSaveEmailBtn" type="button" class="ui-save-btn">Save</button>
              </div>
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
            <button id="profBackToOrgBtn" type="button" class="hidden text-[9px] font-bold text-sky-200 bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 rounded-full cursor-pointer hover:bg-sky-500/30">← Kembali</button>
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
          <div class="ui-tile col-span-2 md:col-span-4">
            <div class="ui-lbl">Url Profile</div>
            <div class="flex items-center justify-between gap-2 min-w-0">
              <div id="profProfileUrlText" class="ui-val text-[9.5px] text-sky-300 font-normal flex-1 min-w-0">-</div>
              <button id="profCopyUrlBtn" type="button" class="ui-copy-btn">Copy</button>
            </div>
          </div>
        </div>
      </div>

      <div class="ui-card ui-map-box">
        <div class="ui-head">
          <span id="profMapTitle" class="text-[10px] font-extrabold text-sky-100 truncate">▸ My Location</span>
          <span id="profLocationCoordBadge" class="text-[8.5px] font-bold text-amber-300 bg-slate-950/70 border border-sky-400/35 px-1.5 py-0.5 rounded-full truncate max-w-[140px]">-</span>
        </div>
        <div class="ui-map-stage">
          <div id="profLocalLeafletMap"></div>
          <button id="profLocateHereBtn" type="button" title="Fokus ke Lokasi Saya">${HERE_SVG}</button>
        </div>
      </div>

      <div id="userMonthlyPerformanceSlot" class="ui-perf-slot"></div>
    </div>
  </section>`;

  const setBreadcrumb = (t) => { const el = document.getElementById('gnisBreadcrumbTitle'); if (el) el.textContent = t; };
  const getLoggedUser = () => {
    if (window.state?.currentUser) return window.state.currentUser;
    try { return JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) { return null; }
  };
  const parseLatLng = (s) => {
    const m = String(s || '').trim().match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    return m ? [parseFloat(m[1]), parseFloat(m[2]), m[1], m[2]] : null;
  };
  const clearRouteLayers = () => {
    if (profRouteLayer && profLeafletMap) { profLeafletMap.removeLayer(profRouteLayer); profRouteLayer = null; }
    if (profOriginMarker && profLeafletMap) { profLeafletMap.removeLayer(profOriginMarker); profOriginMarker = null; }
  };

  async function drawInMapRoute(origin, dest) {
    if (!profLeafletMap || !origin || !dest) return;
    clearRouteLayers();
    const badge = document.getElementById('profLocationCoordBadge');
    const me = getLoggedUser();
    profOriginMarker = L.circleMarker([origin[0], origin[1]], {
      radius: 7, color: '#ffffff', weight: 2, fillColor: '#0284c7', fillOpacity: 1
    }).addTo(profLeafletMap).bindTooltip(`Anda (${me?.name || 'Origin'})`, { direction: 'top', offset: [0, -6] });

    if (badge) badge.textContent = 'Menghitung rute...';
    let latlngs = [[origin[0], origin[1]], [dest[0], dest[1]]], dashed = true, info = '';
    try {
      const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${origin[1]},${origin[0]};${dest[1]},${dest[0]}?overview=full&geometries=geojson`);
      const data = await res.json();
      const rt = data?.routes?.[0];
      if (rt?.geometry?.coordinates?.length) {
        latlngs = rt.geometry.coordinates.map(c => [c[1], c[0]]);
        dashed = false;
        const km = (rt.distance / 1000).toFixed(1), min = Math.max(1, Math.round(rt.duration / 60));
        info = `${km} km • ${min} mnt`;
      }
    } catch (_) {}

    profRouteLayer = L.polyline(latlngs, {
      color: '#38bdf8', weight: dashed ? 3 : 4, opacity: 0.92,
      dashArray: dashed ? '6, 6' : null, lineJoin: 'round', lineCap: 'round'
    }).addTo(profLeafletMap);
    profLeafletMap.fitBounds(profRouteLayer.getBounds(), { padding: [24, 24] });
    if (badge) badge.textContent = info || 'Garis lurus';
    window.showToast?.(info ? `Rute ditampilkan: ${info}` : 'Menampilkan garis arah ke lokasi target.', info ? 'success' : 'info');
  }

  function renderEmailView(rawEmail, readOnly = false) {
    const email = String(rawEmail || '').trim();
    const row = document.getElementById('profEmailEditRow'), disp = document.getElementById('profEmailDisplay');
    const link = document.getElementById('profEmailLinkBtn'), inp = document.getElementById('profEmailInput');
    if (inp) inp.value = email;
    const filled = Boolean(email);
    row?.classList.toggle('hidden', readOnly || filled);
    disp?.classList.toggle('hidden', !filled);
    link?.classList.toggle('hidden', !filled);
    if (filled) {
      if (disp) { disp.textContent = email; disp.title = email; }
      if (link) { link.href = `mailto:${email}`; link.title = `Kirim email ke ${email}`; }
    }
  }

  function buildUserPinIcon(user) {
    const url = String(user?.profileUrl || '').trim();
    const init = String(user?.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const inner = /^https?:\/\//i.test(url) ? `<img src="${url}" alt="user" class="ui-user-pin-img" />` : `<div class="ui-user-pin-img">${init || 'U'}</div>`;
    return L.divIcon({
      className: 'ui-user-pin-icon', iconSize: [44, 52], iconAnchor: [22, 50],
      html: `<div class="ui-user-pin"><svg viewBox="0 0 44 52" width="44" height="52"><path d="M22 1C10.95 1 2 9.95 2 21c0 13.4 20 30 20 30s20-16.6 20-30C42 9.95 33.05 1 22 1z" fill="#e6553f" stroke="#fff" stroke-width="1.5"/><circle cx="22" cy="21" r="16" fill="#fff"/></svg>${inner}</div>`
    });
  }

  async function autoTransparentAvatar(url, reqId) {
    const img = document.querySelector('#profileAvatarWrapper img');
    if (!img || !url || !/^https?:\/\//i.test(url)) return;
    const key = 'qmaps_png_avatar_v2_' + url.slice(-24), cached = sessionStorage.getItem(key);
    if (cached) { if (reqId === avatarReqId) img.src = cached; return; }
    try {
      await window.loadExternalScriptOnce?.('js/bg-remover.js');
      const png = await window.removeBgToTransparentPng?.(url, 420, true);
      if (png && reqId === avatarReqId) { sessionStorage.setItem(key, png); img.src = png; }
    } catch (_) {}
  }

  function applyModeChrome(u, readOnly) {
    document.getElementById('openProfileCameraTabBtn')?.classList.toggle('hidden', readOnly);
    document.getElementById('logoutBtn')?.classList.toggle('hidden', readOnly);
    document.getElementById('profBackToOrgBtn')?.classList.toggle('hidden', !readOnly);
    const badge = document.getElementById('profSessionBadge');
    if (badge) {
      badge.textContent = readOnly ? 'VIEW ONLY' : 'ACTIVE SESSION';
      badge.className = readOnly
        ? 'text-[9px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 rounded-full'
        : 'text-[9px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full';
    }
    const mapTitle = document.getElementById('profMapTitle');
    if (mapTitle) mapTitle.textContent = readOnly ? `▸ ${u?.name || 'User'} Location` : '▸ My Location';
    const actBtn = document.getElementById('profLocateHereBtn');
    if (actBtn) {
      actBtn.innerHTML = readOnly ? DIR_SVG : HERE_SVG;
      actBtn.classList.toggle('is-dir', readOnly);
      actBtn.title = readOnly ? `Tampilkan rute ke ${u?.name || 'lokasi user'}` : 'Fokus ke Lokasi Saya';
    }
  }

  async function syncEmailFromServer(nik, readOnly, reqId) {
    if (!nik) return;
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(nik)}`, { cache: 'no-store' });
      const data = await res.json();
      if (reqId !== avatarReqId) return;
      const email = String(data?.user?.email || '').trim();
      const inp = document.getElementById('profEmailInput');
      if (readOnly || document.activeElement !== inp) renderEmailView(email, readOnly);
      if (!readOnly) {
        const u = getLoggedUser();
        if (u && u.email !== email) { u.email = email; localStorage.setItem('qmaps_logged_user', JSON.stringify(u)); }
      }
    } catch (_) {}
  }

  async function saveUserEmail() {
    if (isReadOnlyView) return;
    const u = getLoggedUser(), nik = String(u?.nik || '').trim();
    const inp = document.getElementById('profEmailInput'), btn = document.getElementById('profSaveEmailBtn');
    const email = String(inp?.value || '').trim().toLowerCase();
    if (!nik) return window.showToast?.('NIK user tidak ditemukan.', 'warning');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return window.showToast?.('Format email tidak valid.', 'warning');
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(nik)}/email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || 'Gagal menyimpan email');
      if (u) { u.email = email; localStorage.setItem('qmaps_logged_user', JSON.stringify(u)); }
      renderEmailView(email, false);
      window.showToast?.('Email berhasil disimpan!', 'success');
    } catch (err) { window.showToast?.(err?.message || 'Gagal menyimpan email.', 'error'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = 'Save'; } }
  }

  function populateUserFields(u, readOnly) {
    if (!u) return;
    const myReq = ++avatarReqId;
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v || '-'; };
    const regionVal = (u.region && u.region.toUpperCase() !== String(u.name || '').toUpperCase()) ? u.region : (u.amo || u.region);
    setT('profFullName', u.name); setT('profNik', u.nik); setT('profPosition', u.position);
    setT('profRegion', regionVal); setT('profUnit', String(u.unit || u.vehicle || '-').toUpperCase());
    setT('profAmo', u.amo); setT('profWh', u.wh); setT('profPhone', u.whatsapp); setT('profCvPhone', u.whatsapp);
    setT('profLoginDate', u.loginDate);
    const locVal = readOnly ? String(u.loginLocation || '').trim() : (window.state?.lat != null && window.state?.lng != null ? `${window.state.lat}, ${window.state.lng}` : String(u.loginLocation || '').trim());
    setT('profLoginLocation', locVal);
    renderEmailView(u.email, readOnly);
    const waBtn = document.getElementById('profWaLinkBtn'), waDigits = String(u.whatsapp || '').replace(/\D+/g, '');
    if (waBtn) {
      const waNum = waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits;
      waBtn.href = waNum ? `whatsapp://send?phone=${waNum}` : '#';
      waBtn.classList.toggle('opacity-50', !waNum);
      waBtn.classList.toggle('pointer-events-none', !waNum);
    }
    const url = String(u.profileUrl || '').trim();
    const aw = document.getElementById('profileAvatarWrapper');
    if (aw) {
      const init = String(u.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
      aw.innerHTML = /^https?:\/\//i.test(url) ? `<img src="${url}" alt="${u.name || ''}" />` : `<div class="w-full h-full flex items-center justify-center text-3xl font-extrabold text-sky-200">${init}</div>`;
    }
    const pill = document.getElementById('profileStatusPill');
    if (pill) {
      const ok = /^https?:\/\//i.test(url);
      pill.textContent = ok ? '✓ Verified Profile' : 'Foto Profil Belum Dilengkapi';
      pill.className = `inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900/70 border border-slate-500/40 text-[8.5px] font-bold ${ok ? 'text-emerald-300' : 'text-amber-300'}`;
    }
    setT('profProfileUrlText', url);
    const urlEl = document.getElementById('profProfileUrlText');
    if (urlEl) urlEl.title = url;
    if (/^https?:\/\//i.test(url)) setTimeout(() => autoTransparentAvatar(url, myReq), 80);
    syncEmailFromServer(u.nik, readOnly, myReq);
  }

  window.updateProfileLocationMap = function (latLngStr, userOverride = null) {
    const activeU = userOverride || viewingUser || getLoggedUser();
    const parsed = parseLatLng(latLngStr || activeU?.loginLocation || (!isReadOnlyView ? (localStorage.getItem('qmaps_last_gps') || '-3.410452, 114.672451') : ''));
    const badge = document.getElementById('profLocationCoordBadge');
    const box = document.getElementById('profLocalLeafletMap');
    clearRouteLayers();
    if (!parsed) {
      lastCoord = null;
      if (badge) badge.textContent = 'Belum ada GPS';
      if (profLeafletMarker && profLeafletMap) { profLeafletMap.removeLayer(profLeafletMarker); profLeafletMarker = null; }
      return;
    }
    lastCoord = [parsed[0], parsed[1]];
    if (badge) badge.textContent = `${parsed[2]}, ${parsed[3]}`;
    if (!box || typeof L === 'undefined') return;
    const icon = buildUserPinIcon(activeU);
    if (!profLeafletMap) {
      profLeafletMap = L.map(box, { zoomControl: true, attributionControl: false }).setView(lastCoord, 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(profLeafletMap);
      profLeafletMarker = L.marker(lastCoord, { icon }).addTo(profLeafletMap);
    } else {
      profLeafletMap.setView(lastCoord, 16);
      if (profLeafletMarker) profLeafletMarker.setLatLng(lastCoord).setIcon(icon);
      else profLeafletMarker = L.marker(lastCoord, { icon }).addTo(profLeafletMap);
    }
    setTimeout(() => profLeafletMap?.invalidateSize?.(), 120);
  };

  function bindEvents() {
    document.getElementById('openProfileCameraTabBtn')?.addEventListener('click', () => { if (!isReadOnlyView) window.openProfileCameraModal?.(); });
    document.getElementById('profBackToOrgBtn')?.addEventListener('click', () => window.openOrgChartModule?.());
    document.getElementById('profSaveEmailBtn')?.addEventListener('click', saveUserEmail);
    document.getElementById('profEmailInput')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveUserEmail(); } });
    document.getElementById('profEmailLinkBtn')?.addEventListener('click', () => {
      const em = (document.getElementById('profEmailDisplay')?.textContent || '').trim();
      if (em) navigator.clipboard?.writeText(em).then(() => window.showToast?.(`Email ${em} disalin & membuka mail app...`, 'info')).catch(() => {});
    });
    document.getElementById('profCopyUrlBtn')?.addEventListener('click', async () => {
      const txt = (document.getElementById('profProfileUrlText')?.textContent || '').trim();
      if (!txt || txt === '-' || txt === 'Belum terisi') return window.showToast?.('URL profil belum tersedia.', 'warning');
      try { await navigator.clipboard.writeText(txt); window.showToast?.('URL profil disalin!', 'success'); }
      catch (_) { window.showToast?.('Gagal menyalin URL profil.', 'error'); }
    });
    document.getElementById('profLocateHereBtn')?.addEventListener('click', () => {
      if (isReadOnlyView) {
        if (!lastCoord) return window.showToast?.('Lokasi GPS user ini belum tersedia.', 'warning');
        const me = getLoggedUser();
        const origin = parseLatLng(window.state?.lat != null && window.state?.lng != null ? `${window.state.lat},${window.state.lng}` : (me?.loginLocation || localStorage.getItem('qmaps_last_gps')));
        if (!origin) return window.showToast?.('Lokasi GPS Anda belum terkunci.', 'warning');
        drawInMapRoute(origin, lastCoord);
        return;
      }
      window.startLiveGpsTracking?.(true);
      const lat = window.state?.lat, lng = window.state?.lng;
      if (lat != null && lng != null) window.updateProfileLocationMap(`${lat}, ${lng}`, viewingUser);
      if (lastCoord) profLeafletMap?.flyTo?.(lastCoord, 17, { animate: true, duration: 0.7 });
      window.showToast?.('Fokus ke lokasi Anda...', 'info');
    });
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      localStorage.removeItem('qmaps_logged_user'); localStorage.removeItem('qmaps_session_token');
      if (window.state) window.state.currentUser = null;
      document.getElementById('appShell')?.classList.add('hidden');
      document.getElementById('loginScreen')?.classList.remove('hidden');
      window.showToast?.('Anda telah keluar dari sesi.', 'info');
    });
    window.addEventListener('resize', syncFsState);
    document.addEventListener('fullscreenchange', syncFsState);
  }

  window.mountUserInformationView = function (targetUser = null) {
    injectStyle();
    if (mountTimer) { clearTimeout(mountTimer); mountTimer = null; }
    let sec = document.getElementById('tab-profile');
    if (!sec) {
      const mainEl = document.querySelector('#appShell main'); if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', SECTION_HTML);
      bindEvents();
      sec = document.getElementById('tab-profile');
    }
    const logged = getLoggedUser();
    isReadOnlyView = Boolean(targetUser && String(targetUser.nik || '').trim() !== String(logged?.nik || '').trim());
    viewingUser = targetUser || logged;
    window.hideAllWorkspaceSections?.();
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    window.setActiveTopRibbon?.('profile');
    setBreadcrumb(isReadOnlyView ? `${BC_TEXT.replace(/\.$/, '')} (View Only: ${viewingUser?.name || '-'}).` : BC_TEXT);
    applyModeChrome(viewingUser, isReadOnlyView);
    populateUserFields(viewingUser, isReadOnlyView);
    syncFsState();
    const locStr = isReadOnlyView ? (viewingUser?.loginLocation || '') : (window.state?.lat != null && window.state?.lng != null ? `${window.state.lat}, ${window.state.lng}` : viewingUser?.loginLocation);
    const uSnap = viewingUser;
    mountTimer = setTimeout(() => { window.updateProfileLocationMap?.(locStr, uSnap); }, 100);
  };
  window.openUserInformationView = window.mountUserInformationView;
})();