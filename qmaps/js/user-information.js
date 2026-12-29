// =========================================================================
// QMAPS MODULE: USER INFORMATION (NAVY BENTO + AUTO BG + SQUARE DARK MAP)
// File: qmaps/js/user-information.js
// =========================================================================
(function () {
  window.__QMAPS_USER_INFO_LOADED__ = true;
  let profLeafletMap = null, profLeafletMarker = null, lastCoord = [-3.410452, 114.672451];
  const BC_TEXT = '[RMUM20104A] System Manager > User Information.';

  const STYLE_CSS = `
    #tab-profile{background:linear-gradient(155deg,#081529 0%,#0f2342 52%,#071120 100%);color:#e2e8f0}
    @keyframes uiBub{0%,100%{transform:translateY(0);opacity:.38}50%{transform:translateY(-6px);opacity:.72}}
    .ui-wrap{display:grid;grid-template-columns:1fr;gap:10px;width:100%}
    @media (min-width:1024px){.ui-wrap{grid-template-columns:270px 1fr 270px;align-items:stretch}}
    .ui-card{position:relative;background:linear-gradient(165deg,rgba(15,35,68,.92) 0%,rgba(9,22,44,.95) 100%);border:1px solid rgba(96,165,250,.26);border-radius:10px;box-shadow:0 10px 26px rgba(2,6,23,.4),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden}
    .ui-hero{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:16px 14px;gap:6px;background:radial-gradient(circle at 50% 22%,rgba(56,189,248,.2) 0%,rgba(15,35,68,.92) 58%,rgba(8,19,38,.96) 100%)}
    .ui-bub{position:absolute;border-radius:9999px;pointer-events:none;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.5),rgba(125,211,252,.14) 60%,transparent);border:1px solid rgba(255,255,255,.18);animation:uiBub 6s ease-in-out infinite}
    .ui-ava-ring{padding:0;border-radius:0;background:none;box-shadow:none;margin-bottom:-6px}
    #profileAvatarWrapper{background:transparent!important;border-radius:0!important;width:148px!important;height:126px!important;display:flex!important;align-items:flex-end!important;justify-content:center!important;overflow:hidden!important}
    #profileAvatarWrapper img{width:100%!important;height:100%!important;object-fit:contain!important;object-position:bottom center!important;filter:brightness(1.06) contrast(1.04) saturate(1.06) drop-shadow(0 6px 16px rgba(56,189,248,.22)) drop-shadow(0 8px 14px rgba(2,6,23,.65));-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 72%,transparent 100%),linear-gradient(to right,transparent 0%,#000 10%,#000 90%,transparent 100%);-webkit-mask-composite:source-in;mask-image:linear-gradient(to bottom,#000 0%,#000 72%,transparent 100%),linear-gradient(to right,transparent 0%,#000 10%,#000 90%,transparent 100%);mask-composite:intersect}
    .ui-head{padding:7px 12px;background:linear-gradient(90deg,rgba(12,34,68,.95),rgba(23,61,116,.85));border-bottom:1px solid rgba(96,165,250,.22);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0}
    .ui-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:10px}
    @media (min-width:768px){.ui-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
    .ui-tile{background:rgba(7,18,36,.68);border:1px solid rgba(148,163,184,.18);border-radius:7px;padding:7px 9px;min-width:0;transition:border-color .15s,background .15s}
    .ui-tile:hover{border-color:rgba(56,189,248,.48);background:rgba(14,34,66,.82)}
    .ui-lbl{font-size:8.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#7dd3fc;margin-bottom:2px}
    .ui-val{font-size:10.5px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ui-btn-p{background:linear-gradient(180deg,#2563eb 0%,#1d4ed8 100%);border:1px solid rgba(147,197,253,.45);color:#fff;font-size:9.5px;font-weight:700;padding:5px 10px;border-radius:6px;cursor:pointer}
    .ui-btn-o{background:rgba(225,29,72,.14);border:1px solid rgba(251,113,133,.45);color:#fda4af;font-size:9.5px;font-weight:700;padding:5px 10px;border-radius:6px;cursor:pointer}
    .ui-btn-o:hover{background:rgba(225,29,72,.28);color:#fff}
    .ui-map-box{display:flex;flex-direction:column;min-height:248px;height:100%}
    .ui-map-stage{position:relative;flex:1;min-height:212px;width:100%}
    #profLocalLeafletMap{position:absolute;inset:0;background:#091220!important;z-index:1}
    #profLocalLeafletMap .leaflet-tile-pane{filter:invert(100%) hue-rotate(180deg) brightness(86%) contrast(94%) saturate(72%)}
    #profLocalLeafletMap .leaflet-control-zoom{border:1px solid rgba(148,163,184,.3)!important;border-radius:7px!important;overflow:hidden;margin:8px!important}
    #profLocalLeafletMap .leaflet-control-zoom a{background:rgba(10,24,48,.9)!important;color:#e2e8f0!important;border-bottom:1px solid rgba(148,163,184,.22)!important;width:24px!important;height:24px!important;line-height:24px!important;font-size:13px!important}
    #profLocateHereBtn{position:absolute;right:8px;bottom:8px;z-index:450;width:32px;height:32px;border-radius:8px;background:rgba(15,23,42,.72);backdrop-filter:blur(8px);border:1px solid rgba(125,211,252,.55);color:#7dd3fc;display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px rgba(56,189,248,.38);cursor:pointer;transition:transform .15s,background .15s}
    #profLocateHereBtn:hover{background:rgba(14,116,144,.82);transform:scale(1.06)}
    .ui-user-pin-icon{background:transparent!important;border:none!important}
    .ui-user-pin{position:relative;width:44px;height:52px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.55))}
    .ui-user-pin-img{position:absolute;top:5px;left:6px;width:32px;height:32px;border-radius:9999px;object-fit:cover;background:#0f2544;border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#bae6fd;font-size:11px;font-weight:800;overflow:hidden}
    .ui-perf-slot{flex:1;min-height:220px;border:1px dashed rgba(96,165,250,.28);border-radius:10px;background:rgba(9,22,44,.45)}
  `;

  function injectStyle() {
    let s = document.getElementById('qmapsUserInfoStyle');
    if (!s) { s = document.createElement('style'); s.id = 'qmapsUserInfoStyle'; document.head.appendChild(s); }
    s.textContent = STYLE_CSS;
  }

  const tile = (lbl, id, cls = '', span = '') =>
    `<div class="ui-tile ${span}"><div class="ui-lbl">${lbl}</div><div id="${id}" class="ui-val ${cls}">-</div></div>`;
  const HERE_SVG = `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="7.5" stroke-opacity=".9"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><path stroke-linecap="round" d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22"/></svg>`;

  const SECTION_HTML = `
  <section id="tab-profile" class="hidden flex-1 flex-col min-h-0 p-2.5 sm:p-3 gap-2.5 overflow-y-auto">
    <div class="ui-wrap shrink-0">
      <div class="ui-card ui-hero">
        <span class="ui-bub w-10 h-10 -top-2 left-4" style="animation-delay:0s"></span>
        <span class="ui-bub w-6 h-6 top-12 right-5" style="animation-delay:1.4s"></span>
        <span class="ui-bub w-8 h-8 bottom-3 left-6" style="animation-delay:2.6s"></span>
        <div class="ui-ava-ring relative z-10"><div id="profileAvatarWrapper" class="text-sky-300"></div></div>
        <div class="relative z-10 min-w-0 w-full">
          <div id="profFullName" class="text-[12.5px] font-extrabold text-white tracking-wide truncate">-</div>
          <div id="profPosition" class="text-[9.5px] font-bold text-amber-300 uppercase tracking-wider mt-0.5 truncate">-</div>
        </div>
        <div id="profileStatusPill" class="relative z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/70 border border-slate-500/40 text-[8.5px] font-bold text-amber-300">Foto Profil Belum Dilengkapi</div>
        <div class="relative z-10 grid grid-cols-2 gap-1.5 w-full pt-1">
          <button id="openProfileCameraTabBtn" type="button" class="ui-btn-p">Ganti Foto</button>
          <button id="logoutBtn" type="button" class="ui-btn-o">Sign-Out</button>
        </div>
      </div>

      <div class="ui-card flex flex-col">
        <div class="ui-head">
          <span class="text-[10.5px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-sky-400/20 border border-sky-300/40 text-sky-200 inline-flex items-center justify-center text-[9px]">▸</span>User Information</span>
          <span class="text-[9px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full">ACTIVE SESSION</span>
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
          ${tile('Url Profile', 'profProfileUrlText', 'text-[9px] text-sky-300 font-normal whitespace-normal break-all', 'col-span-2 md:col-span-4')}
        </div>
      </div>

      <div class="ui-card ui-map-box">
        <div class="ui-head">
          <span class="text-[10px] font-extrabold text-sky-100 truncate">▸ My Location</span>
          <span id="profLocationCoordBadge" class="text-[8.5px] font-bold text-amber-300 bg-slate-950/70 border border-sky-400/35 px-1.5 py-0.5 rounded-full truncate max-w-[140px]">-</span>
        </div>
        <div class="ui-map-stage">
          <div id="profLocalLeafletMap"></div>
          <button id="profLocateHereBtn" type="button" title="Fokus ke Lokasi Saya">${HERE_SVG}</button>
        </div>
      </div>
    </div>
    <div id="userMonthlyPerformanceSlot" class="ui-perf-slot"></div>
  </section>`;

  const setBreadcrumb = (t) => { const el = document.getElementById('gnisBreadcrumbTitle'); if (el) el.textContent = t; };
  const getActiveUser = () => {
    if (window.state?.currentUser) return window.state.currentUser;
    try { return JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) { return null; }
  };

  function buildUserPinIcon(user) {
    const url = String(user?.profileUrl || '').trim();
    const init = String(user?.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const inner = url.startsWith('http') ? `<img src="${url}" alt="user" class="ui-user-pin-img" />` : `<div class="ui-user-pin-img">${init || 'U'}</div>`;
    return L.divIcon({
      className: 'ui-user-pin-icon', iconSize: [44, 52], iconAnchor: [22, 50],
      html: `<div class="ui-user-pin"><svg viewBox="0 0 44 52" width="44" height="52"><path d="M22 1C10.95 1 2 9.95 2 21c0 13.4 20 30 20 30s20-16.6 20-30C42 9.95 33.05 1 22 1z" fill="#e6553f" stroke="#fff" stroke-width="1.5"/><circle cx="22" cy="21" r="16" fill="#fff"/></svg>${inner}</div>`
    });
  }

  async function autoTransparentAvatar(url) {
    const img = document.querySelector('#profileAvatarWrapper img');
    if (!img || !url || !url.startsWith('http')) return;
    const key = 'qmaps_png_avatar_v2_' + url.slice(-24);
    const cached = sessionStorage.getItem(key);
    if (cached) { img.src = cached; return; }
    try {
      await window.loadExternalScriptOnce?.('js/bg-remover.js');
      const png = await window.removeBgToTransparentPng?.(url, 420, true);
      if (png) { sessionStorage.setItem(key, png); img.src = png; }
    } catch (_) {}
  }

  function populateUserFields(u) {
    if (!u) return;
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v || '-'; };
    setT('profFullName', u.name); setT('profNik', u.nik); setT('profPosition', u.position);
    setT('profRegion', u.region); setT('profUnit', String(u.unit || 'MOTOR').toUpperCase());
    setT('profAmo', u.amo); setT('profWh', u.wh); setT('profPhone', u.whatsapp); setT('profLoginDate', u.loginDate);
    if (window.state?.lat != null && window.state?.lng != null) setT('profLoginLocation', `${window.state.lat}, ${window.state.lng}`);
    if (typeof window.updateProfileUiState === 'function') window.updateProfileUiState(u);
    else {
      const aw = document.getElementById('profileAvatarWrapper'), url = String(u.profileUrl || '').trim();
      if (aw && url.startsWith('http')) aw.innerHTML = `<img src="${url}" alt="${u.name || ''}" />`;
      if (url) setT('profProfileUrlText', url);
    }
    if (u.profileUrl) setTimeout(() => autoTransparentAvatar(String(u.profileUrl).trim()), 150);
  }

  window.updateProfileLocationMap = function (latLngStr) {
    const fb = (typeof state !== 'undefined' && state.lat != null && state.lng != null)
      ? `${state.lat}, ${state.lng}` : (localStorage.getItem('qmaps_last_gps') || '-3.410452, 114.672451');
    const m = String(latLngStr || document.getElementById('profLoginLocation')?.textContent || fb).trim().match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return;
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]); lastCoord = [lat, lng];
    const badge = document.getElementById('profLocationCoordBadge'); if (badge) badge.textContent = `${m[1]}, ${m[2]}`;
    const box = document.getElementById('profLocalLeafletMap');
    if (!box || typeof L === 'undefined') return;
    const icon = buildUserPinIcon(getActiveUser());
    if (!profLeafletMap) {
      profLeafletMap = L.map(box, { zoomControl: true, attributionControl: false }).setView(lastCoord, 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(profLeafletMap);
      profLeafletMarker = L.marker(lastCoord, { icon }).addTo(profLeafletMap);
    } else {
      profLeafletMap.setView(lastCoord, 16);
      profLeafletMarker?.setLatLng(lastCoord)?.setIcon(icon);
    }
    setTimeout(() => profLeafletMap?.invalidateSize?.(), 150);
  };

  function bindEvents() {
    document.getElementById('openProfileCameraTabBtn')?.addEventListener('click', () => window.openProfileCameraModal?.());
    document.getElementById('profLocateHereBtn')?.addEventListener('click', () => {
      window.startLiveGpsTracking?.(true);
      const lat = window.state?.lat, lng = window.state?.lng;
      if (lat != null && lng != null) { lastCoord = [Number(lat), Number(lng)]; window.updateProfileLocationMap(`${lat}, ${lng}`); }
      profLeafletMap?.flyTo?.(lastCoord, 17, { animate: true, duration: 0.7 });
      window.showToast?.('Fokus ke lokasi Anda...', 'info');
    });
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      localStorage.removeItem('qmaps_logged_user'); localStorage.removeItem('qmaps_session_token');
      if (window.state) window.state.currentUser = null;
      document.getElementById('appShell')?.classList.add('hidden');
      document.getElementById('loginScreen')?.classList.remove('hidden');
      window.showToast?.('Anda telah keluar dari sesi.', 'info');
    });
  }

  window.mountUserInformationView = function () {
    injectStyle();
    let sec = document.getElementById('tab-profile');
    if (!sec) {
      const mainEl = document.querySelector('#appShell main'); if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', SECTION_HTML);
      bindEvents();
      sec = document.getElementById('tab-profile');
    }
    window.hideAllWorkspaceSections?.();
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    window.setActiveTopRibbon?.('profile');
    setBreadcrumb(BC_TEXT);
    populateUserFields(getActiveUser());
    setTimeout(() => { setBreadcrumb(BC_TEXT); window.updateProfileLocationMap?.(); }, 180);
  };
  window.openUserInformationView = window.mountUserInformationView;
})();