// =========================================================================
// QMAPS MODULE: USER INFORMATION (RADIAL INFOGRAPHIC + LOCAL LEAFLET MAP)
// File: qmaps/js/user-information.js
// =========================================================================
(function () {
  window.__QMAPS_USER_INFO_LOADED__ = true;
  let profLeafletMap = null, profLeafletMarker = null;

  const STYLE_CSS = `
    .uinfo-stage{background:radial-gradient(circle at 50% 42%,#f8fafc 0%,#e9eff7 55%,#dce5f2 100%);border:1px solid #c5d4e6;border-radius:14px;box-shadow:0 8px 26px rgba(15,35,66,.08);position:relative;overflow:hidden}
    .uinfo-hub{position:relative;z-index:2;width:214px;height:214px;border-radius:9999px;background:linear-gradient(145deg,#fff 0%,#e9f0f8 100%);border:6px solid #fff;box-shadow:0 18px 36px rgba(15,35,66,.22),inset 0 2px 6px rgba(255,255,255,.95),0 0 0 1px rgba(148,163,184,.35);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;text-align:center;flex-shrink:0}
    .uinfo-row{display:flex;align-items:center;gap:8px;position:relative;z-index:1;transition:transform .16s ease}
    .uinfo-row:hover{transform:translateY(-1px)}
    .uinfo-meta{flex:1;min-width:0;padding:4px 8px;background:rgba(255,255,255,.88);border:1px solid rgba(186,204,226,.7);border-radius:6px;box-shadow:0 2px 6px rgba(15,23,42,.05)}
    .uinfo-num{width:40px;height:40px;border-radius:6px;color:#fff;font-size:18px;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 6px 14px rgba(15,23,42,.22),inset 0 1px 0 rgba(255,255,255,.45)}
    .uinfo-beam-l,.uinfo-beam-r{display:none}
    @media (min-width:1024px){
      .uinfo-beam-l,.uinfo-beam-r{display:block;height:14px;width:28px;opacity:.85;flex-shrink:0}
      .uinfo-beam-l{clip-path:polygon(0 0,100% 34%,100% 66%,0 100%);margin-left:-8px}
      .uinfo-beam-r{clip-path:polygon(0 34%,100% 0,100% 100%,0 66%);margin-right:-8px}
    }
  `;

  function injectStyle() {
    if (document.getElementById('qmapsUserInfoStyle')) return;
    const s = document.createElement('style'); s.id = 'qmapsUserInfoStyle'; s.textContent = STYLE_CSS; document.head.appendChild(s);
  }

  const uRowL = (n, title, id, grad, clr, extra = '') =>
    `<div class="uinfo-row justify-end"><div class="uinfo-meta text-right"><div class="text-[9.5px] font-extrabold uppercase tracking-wide" style="color:${clr}">${title}</div><div id="${id}" class="text-[10.5px] font-bold text-slate-800 ${extra || 'truncate'}">-</div></div><div class="uinfo-num" style="background:${grad}">${n}</div><div class="uinfo-beam-l" style="background:${grad}"></div></div>`;

  const uRowR = (n, title, id, grad, clr, extra = '') =>
    `<div class="uinfo-row justify-start"><div class="uinfo-beam-r" style="background:${grad}"></div><div class="uinfo-num" style="background:${grad}">${n}</div><div class="uinfo-meta text-left"><div class="text-[9.5px] font-extrabold uppercase tracking-wide" style="color:${clr}">${title}</div><div id="${id}" class="text-[10.5px] font-bold text-slate-800 ${extra || 'truncate'}">-</div></div></div>`;

  const SECTION_HTML = `
  <section id="tab-profile" class="hidden flex-1 flex-col min-h-0 p-2.5 sm:p-3 gap-3 bg-[#e6edf6] overflow-y-auto">
    <div class="uinfo-stage p-3 sm:p-5">
      <div class="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-3 lg:gap-0">
        <div class="flex flex-col gap-2.5">
          ${uRowL(1, 'Employee No.', 'profNik', 'linear-gradient(135deg,#e11d48,#be123c)', '#be123c')}
          ${uRowL(2, 'Position', 'profPosition', 'linear-gradient(135deg,#c026d3,#86198f)', '#a21caf')}
          ${uRowL(3, 'User / Region', 'profRegion', 'linear-gradient(135deg,#9333ea,#6b21a8)', '#7e22ce')}
          ${uRowL(4, 'Unit', 'profUnit', 'linear-gradient(135deg,#4f46e5,#3730a3)', '#4338ca')}
          ${uRowL(5, 'AMO', 'profAmo', 'linear-gradient(135deg,#1d4ed8,#1e3a8a)', '#1d4ed8')}
        </div>
        <div class="flex flex-col items-center justify-center mx-auto my-2 lg:my-0 lg:px-1">
          <div class="uinfo-hub">
            <div id="profileAvatarWrapper" class="w-24 h-24 rounded-full border-[3px] border-[#1d4b8a] bg-[#e6edf6] flex items-center justify-center text-blue-600 overflow-hidden shadow-md shrink-0"></div>
            <div id="profFullName" class="mt-2 text-[11.5px] font-extrabold text-[#123462] leading-tight truncate max-w-[175px]">-</div>
            <div id="profileStatusPill" class="mt-0.5 inline-flex items-center gap-1 text-[8.5px] font-bold text-amber-700 leading-tight">Foto Profil Belum Dilengkapi</div>
            <div class="flex items-center gap-1.5 mt-2">
              <button id="openProfileCameraTabBtn" type="button" class="px-2 py-0.5 rounded-full bg-[#1d4b8a] hover:bg-[#14396b] text-white text-[9px] font-bold cursor-pointer transition">📷 Foto</button>
              <button id="logoutBtn" type="button" class="px-2 py-0.5 rounded-full bg-white hover:bg-rose-50 border border-[#d65a5a] text-[#d65a5a] text-[9px] font-bold cursor-pointer transition">Sign-Out</button>
            </div>
          </div>
        </div>
        <div class="flex flex-col gap-2.5">
          ${uRowR(6, 'Warehouse', 'profWh', 'linear-gradient(135deg,#0284c7,#0369a1)', '#0369a1')}
          ${uRowR(7, 'Phone Number', 'profPhone', 'linear-gradient(135deg,#0891b2,#0e7490)', '#0e7490')}
          ${uRowR(8, 'Login Date', 'profLoginDate', 'linear-gradient(135deg,#0d9488,#0f766e)', '#0f766e')}
          ${uRowR(9, 'GPS Coordinate', 'profLoginLocation', 'linear-gradient(135deg,#059669,#047857)', '#047857', 'break-all text-[9.5px]')}
          ${uRowR(10, 'Url Profile', 'profProfileUrlText', 'linear-gradient(135deg,#65a30d,#4d7c0f)', '#4d7c0f', 'break-all text-[9px] text-[#1d4b8a]')}
        </div>
      </div>
    </div>
    <div class="bg-white border border-[#b7c7dc] rounded-xl shadow-xs overflow-hidden flex flex-col flex-1 min-h-[300px]">
      <div class="px-3.5 py-2 bg-gradient-to-r from-[#eef3f9] to-[#dce6f2] border-b border-[#c5d4e6] flex items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#16345d] flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-[#1d4b8a] text-white inline-flex items-center justify-center text-[9px]">▸</span>My Location (Local Map)</span>
        <span id="profLocationCoordBadge" class="text-[10px] font-bold text-[#1d4b8a] bg-white/80 border border-[#b7c7dc] px-2 py-0.5 rounded-full truncate">-</span>
      </div>
      <div id="profLocalLeafletMap" class="w-full flex-1 min-h-[265px] z-10 bg-[#dbe4f0]"></div>
    </div>
  </section>`;

  function getActiveUser() {
    if (window.state?.currentUser) return window.state.currentUser;
    try { return JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) { return null; }
  }

  function populateUserFields(u) {
    if (!u) return;
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v || '-'; };
    const unitLabel = String(u.unit || 'MOTOR').toUpperCase();
    setT('profFullName', u.name); setT('profNik', u.nik); setT('profPosition', u.position);
    setT('profRegion', u.region); setT('profUnit', unitLabel); setT('profAmo', u.amo);
    setT('profWh', u.wh); setT('profPhone', u.whatsapp); setT('profLoginDate', u.loginDate);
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
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20104A] System Manager > User Information');
    populateUserFields(getActiveUser());
    setTimeout(() => { window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20104A] System Manager > User Information'); window.updateProfileLocationMap?.(); }, 180);
  };
  window.openUserInformationView = window.mountUserInformationView;
})();