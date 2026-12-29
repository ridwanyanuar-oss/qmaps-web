// =========================================================================
// QMAPS MODULE: USER INFORMATION (3D RADIAL INFOGRAPHIC + DARK LEAFLET MAP)
// File: qmaps/js/user-information.js
// =========================================================================
(function () {
  window.__QMAPS_USER_INFO_LOADED__ = true;
  let profLeafletMap = null, profLeafletMarker = null;

  const BC_TEXT = '[RMUM20104A] System Manager > User Information.';
  const ITEMS_L = [
    { n:1, t:'Employee No.',   id:'profNik',           c:'#e11d48', d:'#9f1239', tx:'0%' },
    { n:2, t:'Position',       id:'profPosition',      c:'#c026d3', d:'#86198f', tx:'-14px' },
    { n:3, t:'User / Region',  id:'profRegion',        c:'#9333ea', d:'#581c87', tx:'-26px' },
    { n:4, t:'Unit',           id:'profUnit',          c:'#6366f1', d:'#312e81', tx:'-14px' },
    { n:5, t:'AMO',            id:'profAmo',           c:'#4338ca', d:'#1e1b4b', tx:'0%' }
  ];
  const ITEMS_R = [
    { n:6, t:'Warehouse',      id:'profWh',            c:'#2563eb', d:'#1e3a8a', tx:'0%' },
    { n:7, t:'Phone Number',   id:'profPhone',         c:'#0284c7', d:'#075985', tx:'14px' },
    { n:8, t:'Login Date',     id:'profLoginDate',     c:'#06b6d4', d:'#0e7490', tx:'26px' },
    { n:9, t:'GPS Coordinate', id:'profLoginLocation', c:'#10b981', d:'#047857', tx:'14px', ex:'break-all text-[9px]' },
    { n:10,t:'Url Profile',    id:'profProfileUrlText',c:'#84cc16', d:'#3f6212', tx:'0%',   ex:'break-all text-[8.5px] text-[#0ea5e9]' }
  ];

  const STYLE_CSS = `
    #tab-profile{background:linear-gradient(145deg,#0f1f3a 0%,#162d52 48%,#0b1526 100%);color:#e2e8f0}
    .uinfo-stage{position:relative;border-radius:14px;padding:18px 16px;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.98) 0%,rgba(241,245,249,.95) 68%,rgba(226,232,240,.92) 100%);border:1px solid rgba(191,219,254,.45);box-shadow:0 16px 38px rgba(2,6,23,.42);overflow:visible}
    .uinfo-svg-prisms{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;display:none}
    .uinfo-grid{position:relative;z-index:2;display:grid;grid-template-columns:1fr;gap:10px;align-items:center}
    @media (min-width:1024px){
      .uinfo-svg-prisms{display:block}
      .uinfo-grid{grid-template-columns:1fr 228px 1fr;gap:8px;min-height:278px}
      .uinfo-col-l .uinfo-item{transform:translateX(var(--tx))}
      .uinfo-col-r .uinfo-item{transform:translateX(var(--tx))}
    }
    .uinfo-item{display:flex;align-items:center;gap:8px;transition:transform .18s ease}
    .uinfo-item:hover{z-index:5;filter:brightness(1.06)}
    .uinfo-txt{flex:1;min-width:0;line-height:1.2}
    .uinfo-cube{position:relative;width:44px;height:44px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:20px;font-weight:900;text-shadow:3px 3px 0 rgba(0,0,0,.22);border-radius:3px;box-shadow:0 10px 18px -4px rgba(15,23,42,.38),inset 0 2px 0 rgba(255,255,255,.38),inset 0 -3px 0 rgba(0,0,0,.18);overflow:hidden}
    .uinfo-cube::after{content:'';position:absolute;top:0;right:0;bottom:0;width:7px;background:rgba(0,0,0,.16)}
    .uinfo-hub-wrap{position:relative;display:flex;align-items:center;justify-content:center;z-index:4}
    .uinfo-hub{width:196px;height:196px;border-radius:9999px;background:radial-gradient(circle at 35% 30%,#ffffff 0%,#f1f5f9 62%,#cbd5e1 100%);border:8px solid #fff;box-shadow:0 22px 42px rgba(15,23,42,.35),0 6px 14px rgba(15,23,42,.2),inset 0 4px 10px rgba(255,255,255,.95),inset 0 -6px 14px rgba(100,116,139,.25);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px;text-align:center}
    /* Dark Mode Leaflet Map */
    .uinfo-map-card{background:#0b1324;border:1px solid rgba(56,189,248,.28);border-radius:12px;overflow:hidden;box-shadow:0 14px 32px rgba(2,6,23,.45);display:flex;flex-direction:column;flex:1;min-height:270px}
    .uinfo-map-head{background:linear-gradient(90deg,#0c2244 0%,#153c73 55%,#1d4b8a 100%);border-bottom:1px solid rgba(148,163,184,.25);padding:7px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0}
    #profLocalLeafletMap{background:#0b1220!important}
    #profLocalLeafletMap .leaflet-tile-pane{filter:invert(100%) hue-rotate(180deg) brightness(86%) contrast(94%) saturate(72%)}
    #profLocalLeafletMap .leaflet-control-zoom{border:1px solid rgba(148,163,184,.35)!important;border-radius:8px!important;overflow:hidden;margin:10px!important}
    #profLocalLeafletMap .leaflet-control-zoom a{background:rgba(15,23,42,.9)!important;color:#e2e8f0!important;border-bottom:1px solid rgba(148,163,184,.25)!important;width:28px!important;height:28px!important;line-height:28px!important}
    #profLocalLeafletMap .leaflet-control-zoom a:hover{background:#1e3a5f!important;color:#7dd3fc!important}
  `;

  function injectStyle() {
    let s = document.getElementById('qmapsUserInfoStyle');
    if (!s) { s = document.createElement('style'); s.id = 'qmapsUserInfoStyle'; document.head.appendChild(s); }
    s.textContent = STYLE_CSS;
  }

  function setBreadcrumb(text) {
    const el = document.getElementById('gnisBreadcrumbTitle');
    if (el) el.textContent = text;
  }

  // Prisma 3D SVG menghubungkan 5 balok kiri & 5 balok kanan ke lingkaran tengah
  const PRISMS_SVG = `
  <svg class="uinfo-svg-prisms" viewBox="0 0 1000 310" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <filter id="uPrismSh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#0f172a" flood-opacity="0.18"/></filter>
    </defs>
    <g filter="url(#uPrismSh)">
      <polygon points="365,14 398,14 480,130 452,140" fill="#be123c" opacity="0.92"/>
      <polygon points="351,68 386,68 470,142 444,152" fill="#a21caf" opacity="0.92"/>
      <polygon points="339,128 378,128 465,148 465,168 378,180 339,180" fill="#6b21a8" opacity="0.92"/>
      <polygon points="351,188 386,188 470,168 444,178" fill="#3730a3" opacity="0.92"/>
      <polygon points="365,244 398,244 480,180 452,172" fill="#1e1b4b" opacity="0.92"/>
      <polygon points="635,14 602,14 520,130 548,140" fill="#1e3a8a" opacity="0.92"/>
      <polygon points="649,68 614,68 530,142 556,152" fill="#075985" opacity="0.92"/>
      <polygon points="661,128 622,128 535,148 535,168 622,180 661,180" fill="#0e7490" opacity="0.92"/>
      <polygon points="649,188 614,188 530,168 556,178" fill="#047857" opacity="0.92"/>
      <polygon points="635,244 602,244 520,180 548,172" fill="#3f6212" opacity="0.92"/>
    </g>
  </svg>`;

  const renderLeft = (it) => `
    <div class="uinfo-item justify-end" style="--tx:${it.tx}">
      <div class="uinfo-txt text-right">
        <div class="text-[9.5px] font-extrabold uppercase tracking-wide" style="color:${it.c}">${it.t}</div>
        <div id="${it.id}" class="text-[10.5px] font-bold text-slate-700 ${it.ex || 'truncate'}">-</div>
      </div>
      <div class="uinfo-cube" style="background:linear-gradient(145deg,${it.c},${it.d})">${it.n}</div>
    </div>`;

  const renderRight = (it) => `
    <div class="uinfo-item justify-start" style="--tx:${it.tx}">
      <div class="uinfo-cube" style="background:linear-gradient(145deg,${it.c},${it.d})">${it.n}</div>
      <div class="uinfo-txt text-left">
        <div class="text-[9.5px] font-extrabold uppercase tracking-wide" style="color:${it.c}">${it.t}</div>
        <div id="${it.id}" class="text-[10.5px] font-bold text-slate-700 ${it.ex || 'truncate'}">-</div>
      </div>
    </div>`;

  const SECTION_HTML = `
  <section id="tab-profile" class="hidden flex-1 flex-col min-h-0 p-2.5 sm:p-3 gap-2.5 overflow-y-auto">
    <div class="uinfo-stage shrink-0">
      ${PRISMS_SVG}
      <div class="uinfo-grid">
        <div class="uinfo-col-l flex flex-col gap-2">${ITEMS_L.map(renderLeft).join('')}</div>
        <div class="uinfo-hub-wrap my-2 lg:my-0">
          <div class="uinfo-hub">
            <div id="profileAvatarWrapper" class="w-20 h-20 rounded-full border-[3px] border-[#1d4b8a] bg-[#e6edf6] flex items-center justify-center text-blue-600 overflow-hidden shadow-md shrink-0"></div>
            <div id="profFullName" class="mt-1.5 text-[11px] font-extrabold text-[#123462] leading-tight truncate max-w-[162px]">-</div>
            <div id="profileStatusPill" class="mt-0.5 inline-flex items-center gap-1 text-[8.5px] font-bold text-amber-700 leading-tight">Foto Profil Belum Dilengkapi</div>
            <div class="flex items-center gap-1.5 mt-2">
              <button id="openProfileCameraTabBtn" type="button" class="px-2 py-0.5 rounded-full bg-[#1d4b8a] hover:bg-[#14396b] text-white text-[8.5px] font-bold cursor-pointer transition">📷 Foto</button>
              <button id="logoutBtn" type="button" class="px-2 py-0.5 rounded-full bg-white hover:bg-rose-50 border border-[#d65a5a] text-[#d65a5a] text-[8.5px] font-bold cursor-pointer transition">Sign-Out</button>
            </div>
          </div>
        </div>
        <div class="uinfo-col-r flex flex-col gap-2">${ITEMS_R.map(renderRight).join('')}</div>
      </div>
    </div>
    <div class="uinfo-map-card">
      <div class="uinfo-map-head">
        <span class="text-[11px] font-extrabold text-sky-100 flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-sky-400/25 border border-sky-300/40 text-sky-200 inline-flex items-center justify-center text-[9px]">▸</span>My Location (Local Map • Dark Mode)</span>
        <span id="profLocationCoordBadge" class="text-[10px] font-bold text-amber-300 bg-slate-950/60 border border-sky-400/35 px-2.5 py-0.5 rounded-full truncate">-</span>
      </div>
      <div id="profLocalLeafletMap" class="w-full flex-1 min-h-[235px] z-10"></div>
    </div>
  </section>`;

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