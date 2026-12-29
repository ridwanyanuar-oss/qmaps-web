// =========================================================================
// QMAPS MODULE: USER INFORMATION (ENTERPRISE NAVY BENTO + DARK LEAFLET MAP)
// File: qmaps/js/user-information.js
// =========================================================================
(function () {
  window.__QMAPS_USER_INFO_LOADED__ = true;
  let profLeafletMap = null, profLeafletMarker = null;
  const BC_TEXT = '[RMUM20104A] System Manager > User Information.';

  const STYLE_CSS = `
    #tab-profile{background:linear-gradient(155deg,#081529 0%,#0f2342 52%,#071120 100%);color:#e2e8f0}
    @keyframes uiBub{0%,100%{transform:translateY(0);opacity:.38}50%{transform:translateY(-6px);opacity:.72}}
    .ui-wrap{display:grid;grid-template-columns:1fr;gap:10px;width:100%}
    @media (min-width:1024px){.ui-wrap{grid-template-columns:270px 1fr;align-items:stretch}}
    .ui-card{position:relative;background:linear-gradient(165deg,rgba(15,35,68,.92) 0%,rgba(9,22,44,.95) 100%);border:1px solid rgba(96,165,250,.26);border-radius:10px;box-shadow:0 10px 26px rgba(2,6,23,.4),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden}
    .ui-hero{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:20px 16px;gap:8px;background:radial-gradient(circle at 50% 18%,rgba(56,189,248,.18) 0%,rgba(15,35,68,.92) 56%,rgba(8,19,38,.96) 100%)}
    .ui-bub{position:absolute;border-radius:9999px;pointer-events:none;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.5),rgba(125,211,252,.14) 60%,transparent);border:1px solid rgba(255,255,255,.18);animation:uiBub 6s ease-in-out infinite}
    .ui-ava-ring{padding:3px;border-radius:9999px;background:linear-gradient(135deg,#38bdf8,#1d4ed8,#fbbf24);box-shadow:0 0 22px rgba(56,189,248,.28)}
    .ui-head{padding:8px 13px;background:linear-gradient(90deg,rgba(12,34,68,.95),rgba(23,61,116,.85));border-bottom:1px solid rgba(96,165,250,.22);display:flex;align-items:center;justify-content:space-between;gap:8px}
    .ui-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:12px}
    @media (min-width:768px){.ui-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
    .ui-tile{background:rgba(7,18,36,.68);border:1px solid rgba(148,163,184,.18);border-radius:7px;padding:8px 10px;min-width:0;transition:border-color .15s,background .15s}
    .ui-tile:hover{border-color:rgba(56,189,248,.48);background:rgba(14,34,66,.82)}
    .ui-lbl{font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#7dd3fc;margin-bottom:2px}
    .ui-val{font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ui-btn-p{background:linear-gradient(180deg,#2563eb 0%,#1d4ed8 100%);border:1px solid rgba(147,197,253,.45);color:#fff;font-size:10px;font-weight:700;padding:6px 12px;border-radius:6px;cursor:pointer;transition:filter .15s}
    .ui-btn-p:hover{filter:brightness(1.12)}
    .ui-btn-o{background:rgba(225,29,72,.14);border:1px solid rgba(251,113,133,.45);color:#fda4af;font-size:10px;font-weight:700;padding:6px 12px;border-radius:6px;cursor:pointer;transition:background .15s}
    .ui-btn-o:hover{background:rgba(225,29,72,.28);color:#fff}
    .ui-map-card{display:flex;flex-direction:column;flex:1;min-height:270px}
    #profLocalLeafletMap{background:#091220!important;flex:1;min-height:230px;z-index:10}
    #profLocalLeafletMap .leaflet-tile-pane{filter:invert(100%) hue-rotate(180deg) brightness(86%) contrast(94%) saturate(72%)}
    #profLocalLeafletMap .leaflet-control-zoom{border:1px solid rgba(148,163,184,.3)!important;border-radius:7px!important;overflow:hidden;margin:10px!important}
    #profLocalLeafletMap .leaflet-control-zoom a{background:rgba(10,24,48,.92)!important;color:#e2e8f0!important;border-bottom:1px solid rgba(148,163,184,.22)!important;width:28px!important;height:28px!important;line-height:28px!important}
    #profLocalLeafletMap .leaflet-control-zoom a:hover{background:#1d4b8a!important;color:#7dd3fc!important}
  `;

  function injectStyle() {
    let s = document.getElementById('qmapsUserInfoStyle');
    if (!s) { s = document.createElement('style'); s.id = 'qmapsUserInfoStyle'; document.head.appendChild(s); }
    s.textContent = STYLE_CSS;
  }

  const tile = (lbl, id, cls = '', span = '') =>
    `<div class="ui-tile ${span}"><div class="ui-lbl">${lbl}</div><div id="${id}" class="ui-val ${cls}">-</div></div>`;

  const SECTION_HTML = `
  <section id="tab-profile" class="hidden flex-1 flex-col min-h-0 p-2.5 sm:p-3 gap-2.5 overflow-y-auto">
    <div class="ui-wrap shrink-0">
      <div class="ui-card ui-hero">
        <span class="ui-bub w-10 h-10 -top-2 left-4" style="animation-delay:0s"></span>
        <span class="ui-bub w-6 h-6 top-12 right-5" style="animation-delay:1.4s"></span>
        <span class="ui-bub w-8 h-8 bottom-3 left-6" style="animation-delay:2.6s"></span>
        <div class="ui-ava-ring relative z-10">
          <div id="profileAvatarWrapper" class="w-24 h-24 rounded-full bg-[#0f2544] flex items-center justify-center text-sky-300 overflow-hidden"></div>
        </div>
        <div class="relative z-10 min-w-0 w-full mt-1">
          <div id="profFullName" class="text-[13px] font-extrabold text-white tracking-wide truncate">-</div>
          <div id="profPosition" class="text-[10px] font-bold text-amber-300 uppercase tracking-wider mt-0.5 truncate">-</div>
        </div>
        <div id="profileStatusPill" class="relative z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-900/70 border border-slate-500/40 text-[9px] font-bold text-amber-300">Foto Profil Belum Dilengkapi</div>
        <div class="relative z-10 grid grid-cols-2 gap-2 w-full pt-2">
          <button id="openProfileCameraTabBtn" type="button" class="ui-btn-p">Ganti Foto</button>
          <button id="logoutBtn" type="button" class="ui-btn-o">Sign-Out</button>
        </div>
      </div>

      <div class="ui-card flex flex-col">
        <div class="ui-head">
          <span class="text-[11px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-sky-400/20 border border-sky-300/40 text-sky-200 inline-flex items-center justify-center text-[9px]">▸</span>User Information</span>
          <span class="text-[9.5px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 rounded-full">ACTIVE SESSION</span>
        </div>
        <div class="ui-grid flex-1 content-center">
          ${tile('Employee No.', 'profNik', 'text-amber-300')}
          ${tile('User / Region', 'profRegion')}
          ${tile('Unit', 'profUnit')}
          ${tile('AMO', 'profAmo')}
          ${tile('Warehouse', 'profWh')}
          ${tile('Phone Number', 'profPhone')}
          ${tile('Login Date', 'profLoginDate', 'text-emerald-300')}
          ${tile('GPS Coordinate', 'profLoginLocation', 'text-[10px] text-sky-200')}
          ${tile('Url Profile', 'profProfileUrlText', 'text-[9.5px] text-sky-300 font-normal whitespace-normal break-all', 'col-span-2 md:col-span-4')}
        </div>
      </div>
    </div>

    <div class="ui-card ui-map-card">
      <div class="ui-head shrink-0">
        <span class="text-[11px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-sky-400/20 border border-sky-300/40 text-sky-200 inline-flex items-center justify-center text-[9px]">▸</span>My Location (Local Map)</span>
        <span id="profLocationCoordBadge" class="text-[10px] font-bold text-amber-300 bg-slate-950/70 border border-sky-400/35 px-2.5 py-0.5 rounded-full truncate">-</span>
      </div>
      <div id="profLocalLeafletMap"></div>
    </div>
  </section>`;

  const setBreadcrumb = (t) => { const el = document.getElementById('gnisBreadcrumbTitle'); if (el) el.textContent = t; };
  const getActiveUser = () => {
    if (window.state?.currentUser) return window.state.currentUser;
    try { return JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) { return null; }
  };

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
      if (aw && url.startsWith('http')) aw.innerHTML = `<img src="${url}" alt="${u.name || ''}" class="w-full h-full object-cover" />`;
      if (url) setT('profProfileUrlText', url);
    }
  }

  window.updateProfileLocationMap = function (latLngStr) {
    const fb = (typeof state !== 'undefined' && state.lat != null && state.lng != null)
      ? `${state.lat}, ${state.lng}` : (localStorage.getItem('qmaps_last_gps') || '-3.410452, 114.672451');
    const m = String(latLngStr || document.getElementById('profLoginLocation')?.textContent || fb).trim().match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return;
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    const badge = document.getElementById('profLocationCoordBadge'); if (badge) badge.textContent = `${m[1]}, ${m[2]}`;
    const box = document.getElementById('profLocalLeafletMap');
    if (!box || typeof L === 'undefined') return;
    if (!profLeafletMap) {
      profLeafletMap = L.map(box, { zoomControl: true, attributionControl: false }).setView([lat, lng], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(profLeafletMap);
      profLeafletMarker = L.marker([lat, lng]).addTo(profLeafletMap);
    } else {
      profLeafletMap.setView([lat, lng], 16);
      profLeafletMarker?.setLatLng([lat, lng]);
    }
    setTimeout(() => profLeafletMap?.invalidateSize?.(), 150);
  };

  function bindEvents() {
    document.getElementById('openProfileCameraTabBtn')?.addEventListener('click', () => window.openProfileCameraModal?.());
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