// =========================================================================
// QMAPS MODULE: REAL 3D LIVE MAP TRACKING (MAPLIBRE GL JS + OPENFREEMAP/OSM)
// File: qmaps/js/live-map.js (OPTIMIZED - AUTO ZOOM SCALE & ROBLOX WH)
// Sumber data customer: /api/cust_detail (Cust Detail Inquiry)
// Pergerakan: 100% GPS Asli Perangkat (Pitch & Bearing 3D Nyata)
// Outlet: Titik WebGL (zoom jauh) + Toko 3D Beratap + Plang KPP (viewport culling)
// WH: Gedung Kantor 3 Tingkat (BJM/BTL/HLS WH) + Security & Karyawan Roblox-Style
// Event: Monster Kunci Emas + Mode Teropong Lock Target & Golden SMG Slow-Mo
// =========================================================================
(function () {
  window.__QMAPS_LIVE_MAP_LOADED__ = true;

  const MAPLIBRE_CSS = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';
  const MAPLIBRE_JS  = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';

  const MAP_STYLES = {
    default: 'https://tiles.openfreemap.org/styles/liberty',
    positron: 'https://tiles.openfreemap.org/styles/positron',
    bright: 'https://tiles.openfreemap.org/styles/bright',
    osm_raster: {
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '&copy; OpenStreetMap'
        }
      },
      layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm' }]
    }
  };

  let glMap = null;
  let vehicleMarker = null;
  let vehicleEl = null;
  let srMarkers = [];
  let whMarkers = [];
  let keyMonsterTimer = null;
  let keyMonsterRaf = null;
  let activeKeyMonsterMarker = null;
  let activeKeyMonsterSpot = null;
  let isKeyMonsterFrozen = false;
  let realGpsWatchId = null;
  let lastGpsFix = null;
  let gpsDeniedNotified = false;
  let is3dNavActive = true;
  let isFollowDeviceMode = true;
  let isFetchingRoute = false;
  let moveEndDebounceTimer = null;
  let cachedRoadLayerIds = null;
  let currentOutletSubFilter = 'ALL';
  let currentRosterFilter = 'ALL';
  let radarDetectorMuted = localStorage.getItem('qmaps_radar_muted') === '1';
  let radarDetectionRadiusMeters = Number(localStorage.getItem('qmaps_radar_radius_m') || 1000);
  let isMapLeftDrawerHidden = localStorage.getItem('qmaps_map_drawer_hidden') === '1';
  let activeStyleKey = 'default';

  const QMAPS_WAREHOUSE_LOCATIONS = [
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410452, lng: 114.672451 },
    { code: 'BTL', name: 'Batulicin_Wh', label: 'WH BATULICIN', lat: -3.415696, lng: 115.977721 },
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384557 }
  ];

  function isLiveMapVisible() {
    const el = document.getElementById('gojekLiveMap');
    if (!el || document.hidden) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 50 && rect.height > 50;
  }

  function computeZoomScale(zoom) {
    const z = Number(zoom) || 12;
    if (z >= 17) return 1.0;
    if (z >= 16) return 0.9;
    if (z >= 15) return 0.78;
    if (z >= 14) return 0.65;
    if (z >= 13) return 0.52;
    if (z >= 12) return 0.42;
    if (z >= 11) return 0.34;
    if (z >= 10) return 0.27;
    if (z >= 9)  return 0.22;
    if (z >= 8)  return 0.18;
    return 0.15;
  }

  function applyZoomScaleCssVars() {
    const mapEl = document.getElementById('gojekLiveMap');
    if (!mapEl || !glMap) return;
    const z = glMap.getZoom();
    const s = computeZoomScale(z);
    const kmScale = Math.max(0.2, Math.min(1.0, s * 1.15));
    mapEl.style.setProperty('--qmaps-zoom-scale', s.toFixed(3));
    mapEl.style.setProperty('--qmaps-km-scale', kmScale.toFixed(3));
    mapEl.classList.toggle('qmaps-zoom-far', z < 11);
    mapEl.classList.toggle('qmaps-zoom-very-far', z < 9.2);
  }

  // =======================================================================
  // 1. LOADER MAPLIBRE GL JS & CSS ANIMASI
  // =======================================================================
  function ensureMapLibreLoaded() {
    if (typeof window.maplibregl !== 'undefined' && typeof window.maplibregl.Map === 'function') {
      return Promise.resolve(true);
    }
    if (!document.getElementById('qmaps-maplibre-css')) {
      const link = document.createElement('link');
      link.id = 'qmaps-maplibre-css';
      link.rel = 'stylesheet';
      link.href = MAPLIBRE_CSS;
      document.head.appendChild(link);
    }
    return new Promise((resolve) => {
      if (document.getElementById('qmaps-maplibre-js')) {
        const chk = setInterval(() => {
          if (typeof window.maplibregl !== 'undefined') {
            clearInterval(chk);
            resolve(true);
          }
        }, 60);
        setTimeout(() => { clearInterval(chk); resolve(typeof window.maplibregl !== 'undefined'); }, 6000);
        return;
      }
      const s = document.createElement('script');
      s.id = 'qmaps-maplibre-js';
      s.src = MAPLIBRE_JS;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  function ensureWhOfficeStyles() {
    if (document.getElementById('qmaps-wh-office-style')) return;
    const style = document.createElement('style');
    style.id = 'qmaps-wh-office-style';
    style.textContent = `
      .qmaps-zoom-scalable {
        transform: scale(var(--qmaps-zoom-scale, 1));
        transform-origin: bottom center;
        will-change: transform;
        transition: transform 0.12s linear;
      }
      .qmaps-km-scalable {
        transform: scale(var(--qmaps-km-scale, 1));
        transform-origin: bottom center;
        will-change: transform;
        transition: transform 0.12s linear;
      }
      #gojekLiveMap.qmaps-zoom-far .qmaps-wh-full-svg { display: none !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-wh-mini-node { display: flex !important; }
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-veh-label,
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-sr-label,
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-km-label { display: none !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-node-dot { display: block !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-svg-wrap { display: none !important; }

      @keyframes qmapsWorkerBob { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-1.5px); } }
      @keyframes qmapsWorkerWalk { 0%, 100% { transform: translateX(0px); } 50% { transform: translateX(9px); } }
      @keyframes qmapsSecurityPatrol {
        0%, 100% { transform: translateX(0px); }
        25% { transform: translateX(-8px); }
        50% { transform: translateX(0px); }
        75% { transform: translateX(10px); }
      }
      @keyframes qmapsGuardWave { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-28deg); } }
      @keyframes qmapsWindowPulse { 0%, 100% { opacity: 0.92; } 50% { opacity: 0.58; } }
      @keyframes qmapsBeaconBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
      @keyframes qmapsKeyFloat { 0%, 100% { transform: translateY(0px) rotate(-4deg); } 50% { transform: translateY(-11px) rotate(4deg); } }
      @keyframes qmapsKeyShadow { 0%, 100% { transform: scale(1); opacity: 0.34; } 50% { transform: scale(0.72); opacity: 0.16; } }
      @keyframes qmapsScopeLock {
        0% { transform: scale(1.45) rotate(-18deg); opacity: 0; }
        100% { transform: scale(1) rotate(0deg); opacity: 1; }
      }
      @keyframes qmapsRecoil {
        0% { transform: translate(0, 0) rotate(0deg); }
        20% { transform: translate(22px, 18px) rotate(6deg); }
        100% { transform: translate(0, 0) rotate(0deg); }
      }
      @keyframes qmapsBulletSlowMo {
        0% { transform: translate(0, 0) scale(1); opacity: 1; }
        100% { transform: translate(var(--bx), var(--by)) scale(0.35); opacity: 0.95; }
      }
      @keyframes qmapsShockwave {
        0% { transform: translate(-50%, -50%) scale(0.2); opacity: 0.95; border-width: 10px; }
        100% { transform: translate(-50%, -50%) scale(3.4); opacity: 0; border-width: 1px; }
      }
      @keyframes qmapsFlashBang {
        0% { opacity: 0; }
        20% { opacity: 0.85; }
        100% { opacity: 0; }
      }

      .qmaps-office-worker { animation: qmapsWorkerBob 1.25s ease-in-out infinite; transform-origin: center bottom; }
      .qmaps-office-walker { animation: qmapsWorkerWalk 4.6s ease-in-out infinite; }
      .qmaps-security-patrol { animation: qmapsSecurityPatrol 6.4s ease-in-out infinite; }
      .qmaps-guard-arm { animation: qmapsGuardWave 2.2s ease-in-out infinite; transform-origin: 48px 107px; }
      .qmaps-office-glow { animation: qmapsWindowPulse 3.4s ease-in-out infinite; }
      .qmaps-office-beacon { animation: qmapsBeaconBlink 1.5s ease-in-out infinite; }
      .qmaps-key-monster-float {
        animation: qmapsKeyFloat 2.1s ease-in-out infinite;
        transform-origin: center center;
        filter: drop-shadow(0 0 8px rgba(250, 204, 21, 0.8)) drop-shadow(0 6px 8px rgba(2, 6, 23, 0.4));
      }
      .qmaps-key-monster-shadow { animation: qmapsKeyShadow 2.1s ease-in-out infinite; transform-origin: center center; }
      .qmaps-key-monster-wrap {
        display: flex; flex-direction: column; align-items: center;
        cursor: pointer; pointer-events: auto; transition: opacity 0.9s ease;
      }
      .qmaps-scope-ring-anim { animation: qmapsScopeLock 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      .qmaps-smg-recoil { animation: qmapsRecoil 0.55s cubic-bezier(0.18, 0.89, 0.32, 1.28); }
    `;
    document.head.appendChild(style);
  }

  function getGoldenKeyMonsterSvg(w = 48, h = 74) {
    return `
      <svg viewBox="0 0 100 160" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="kmGoldFace" cx="45%" cy="38%" r="58%">
            <stop offset="0%" stop-color="#FEF08A"/>
            <stop offset="40%" stop-color="#FACC15"/>
            <stop offset="78%" stop-color="#CA8A04"/>
            <stop offset="100%" stop-color="#713F12"/>
          </radialGradient>
          <linearGradient id="kmGoldShaft" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#A16207"/>
            <stop offset="30%" stop-color="#FEF9C3"/>
            <stop offset="55%" stop-color="#EAB308"/>
            <stop offset="85%" stop-color="#CA8A04"/>
            <stop offset="100%" stop-color="#713F12"/>
          </linearGradient>
          <linearGradient id="kmLip" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#EAB308"/>
            <stop offset="50%" stop-color="#FEF08A"/>
            <stop offset="100%" stop-color="#854D0E"/>
          </linearGradient>
        </defs>
        <path d="M31 24 C31 9, 69 9, 69 24 L69 32 L31 32 Z" fill="url(#kmGoldFace)" stroke="#713F12" stroke-width="2.4"/>
        <ellipse cx="50" cy="21" rx="10" ry="7.5" fill="#0F172A" opacity="0.22" stroke="#713F12" stroke-width="2.2"/>
        <path d="M40 84 L60 84 L60 98 L65 101 L60 107 L68 112 L61 119 L67 125 L59 132 L64 139 L50 153 L40 142 L40 84 Z"
              fill="url(#kmGoldShaft)" stroke="#713F12" stroke-width="2.2" stroke-linejoin="round"/>
        <line x1="48" y1="88" x2="48" y2="146" stroke="#FEF9C3" stroke-width="2.2" opacity="0.72"/>
        <path d="M32 76 Q36 86 42 84 L58 84 Q64 86 68 76 Z" fill="url(#kmGoldShaft)" stroke="#713F12" stroke-width="2"/>
        <path d="M50 28 C76 28, 86 46, 84 62 C82 77, 68 85, 50 85 C32 85, 18 77, 16 62 C14 46, 24 28, 50 28 Z"
              fill="url(#kmGoldFace)" stroke="#713F12" stroke-width="2.6"/>
        <path d="M29 45 Q38 42 45 45" fill="none" stroke="#713F12" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M55 45 Q62 42 71 45" fill="none" stroke="#713F12" stroke-width="2.4" stroke-linecap="round"/>
        <ellipse cx="38" cy="49.5" rx="7.2" ry="4.2" fill="#FEF9C3" stroke="#713F12" stroke-width="1.6"/>
        <circle cx="38" cy="50" r="2.7" fill="#1C1917"/>
        <circle cx="39" cy="49" r="0.9" fill="#FFFFFF"/>
        <path d="M30.5 48.5 Q38 44.5 45.5 48.5" fill="url(#kmGoldFace)" stroke="#713F12" stroke-width="1.5"/>
        <ellipse cx="62" cy="49.5" rx="7.2" ry="4.2" fill="#FEF9C3" stroke="#713F12" stroke-width="1.6"/>
        <circle cx="62" cy="50" r="2.7" fill="#1C1917"/>
        <circle cx="63" cy="49" r="0.9" fill="#FFFFFF"/>
        <path d="M54.5 48.5 Q62 44.5 69.5 48.5" fill="url(#kmGoldFace)" stroke="#713F12" stroke-width="1.5"/>
        <path d="M46 50 L43 58 Q50 61.5 57 58 L54 50" fill="none" stroke="#854D0E" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        <ellipse cx="45.5" cy="58.2" rx="2.1" ry="1.3" fill="#422006"/>
        <ellipse cx="54.5" cy="58.2" rx="2.1" ry="1.3" fill="#422006"/>
        <path d="M24 58 Q21 67 28 73" fill="none" stroke="#A16207" stroke-width="1.8" opacity="0.7" stroke-linecap="round"/>
        <path d="M76 58 Q79 67 72 73" fill="none" stroke="#A16207" stroke-width="1.8" opacity="0.7" stroke-linecap="round"/>
        <path d="M31 69 Q50 61.5 69 69 Q50 74.5 31 69 Z" fill="url(#kmLip)" stroke="#713F12" stroke-width="1.8"/>
        <path d="M30 69 Q50 67.5 70 69" fill="none" stroke="#422006" stroke-width="1.7" stroke-linecap="round"/>
      </svg>
    `;
  }

  // SVG Golden Low-Poly SMG (perspektif orang pertama sesuai gambar referensi)
  function getGoldenSmgFpsSvg() {
    return `
      <svg viewBox="0 0 320 200" width="290" height="182" style="width:290px;height:182px;display:block;overflow:visible;filter:drop-shadow(0 12px 18px rgba(0,0,0,0.65));" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="smgGoldTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FDE68A"/>
            <stop offset="55%" stop-color="#F59E0B"/>
            <stop offset="100%" stop-color="#B45309"/>
          </linearGradient>
          <linearGradient id="smgGoldSide" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FBBF24"/>
            <stop offset="100%" stop-color="#92400E"/>
          </linearGradient>
          <linearGradient id="smgDark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#334155"/>
            <stop offset="100%" stop-color="#0F172A"/>
          </linearGradient>
          <linearGradient id="smgMag" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#94A3B8"/>
            <stop offset="100%" stop-color="#334155"/>
          </linearGradient>
        </defs>

        <!-- Popor Belakang (Collapsible Stock) -->
        <polygon points="218,74 282,56 286,66 222,84" fill="#64748B" stroke="#1E293B" stroke-width="1.5"/>
        <polygon points="278,48 302,42 308,58 296,92 288,92 292,62 278,60" fill="url(#smgGoldSide)" stroke="#78350F" stroke-width="1.6"/>

        <!-- Receiver Atas Emas -->
        <polygon points="56,92 216,58 228,74 68,108" fill="url(#smgGoldTop)" stroke="#78350F" stroke-width="1.6"/>
        <polygon points="68,108 228,74 224,96 74,128" fill="url(#smgGoldSide)" stroke="#78350F" stroke-width="1.6"/>

        <!-- Visir Belakang & Depan -->
        <polygon points="186,52 198,49 204,61 190,64" fill="#64748B" stroke="#0F172A" stroke-width="1.4"/>
        <circle cx="52" cy="84" r="9" fill="none" stroke="#F59E0B" stroke-width="4.5"/>
        <line x1="52" y1="84" x2="52" y2="93" stroke="#78350F" stroke-width="2"/>

        <!-- Slot Cocking Tube -->
        <polygon points="78,94 114,86 116,91 80,99" fill="#0F172A"/>

        <!-- Laras Depan (Muzzle) -->
        <polygon points="16,108 60,98 63,110 19,120" fill="url(#smgGoldTop)" stroke="#78350F" stroke-width="1.6"/>
        <ellipse cx="17.5" cy="114" rx="4" ry="6.5" fill="#1E293B" stroke="#F59E0B" stroke-width="1.5"/>

        <!-- Handguard Hitam (Depan) -->
        <polygon points="48,106 134,88 142,108 56,128" fill="url(#smgDark)" stroke="#020617" stroke-width="1.6"/>
        <polygon points="56,128 142,108 134,117 62,134" fill="#020617"/>

        <!-- Magasin Lengkung (Abu Metalik) -->
        <path d="M116,118 L138,113 Q134,148 124,184 L104,180 Q114,148 116,118 Z" fill="url(#smgMag)" stroke="#1E293B" stroke-width="1.6"/>

        <!-- Trigger Guard & Pelatuk -->
        <path d="M150,115 L154,136 L176,131 L174,110" fill="none" stroke="#F59E0B" stroke-width="4" stroke-linejoin="round"/>
        <path d="M164,115 Q162,124 167,129" fill="none" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/>

        <!-- Grip Pegangan Emas -->
        <polygon points="178,108 198,103 218,148 196,154" fill="url(#smgGoldSide)" stroke="#78350F" stroke-width="1.6"/>
        <!-- Aksen Merah Selector -->
        <line x1="176" y1="98" x2="188" y2="95" stroke="#EF4444" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="187" cy="102" r="2" fill="#FFFFFF"/>

        <!-- Kilatan Muzzle Flash (muncul saat Shoot) -->
        <g id="qmapsMuzzleFlash" style="opacity:0;transition:opacity 0.08s ease;">
          <polygon points="14,114 -14,96 -2,110 -24,116 -2,120 -12,136 14,120" fill="#FEF08A"/>
          <polygon points="14,114 -4,104 2,114 -6,124 14,118" fill="#FFFFFF"/>
        </g>
      </svg>
    `;
  }

  function getWarehouseOffice3DSvg(whCode) {
    const label = `${whCode} WH`;
    return `
      <svg viewBox="0 0 124 134" width="90" height="96" style="width:90px;height:96px;display:block;overflow:visible;filter:drop-shadow(0 8px 8px rgba(2,6,23,0.42));" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="whFront_${whCode}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#F8FAFC"/>
            <stop offset="100%" stop-color="#CBD5E1"/>
          </linearGradient>
          <linearGradient id="whSide_${whCode}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#94A3B8"/>
            <stop offset="100%" stop-color="#475569"/>
          </linearGradient>
          <linearGradient id="whGlassWarm" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FEF3C7"/>
            <stop offset="100%" stop-color="#38BDF8"/>
          </linearGradient>
          <linearGradient id="whGlassCool" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#BAE6FD"/>
            <stop offset="100%" stop-color="#0284C7"/>
          </linearGradient>
        </defs>
        <polygon points="8,120 96,128 118,112 30,104" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1"/>
        <polygon points="18,108 82,116 108,102 44,94" fill="#020617" opacity="0.22"/>
        <polygon points="82,28 102,37 102,106 82,112" fill="url(#whSide_${whCode})" stroke="#1E293B" stroke-width="1.2"/>
        <rect x="86" y="42" width="11" height="10" rx="1" fill="#0F172A" opacity="0.72"/>
        <rect x="86" y="64" width="11" height="10" rx="1" fill="#38BDF8" opacity="0.68" class="qmaps-office-glow"/>
        <rect x="86" y="86" width="11" height="10" rx="1" fill="#0F172A" opacity="0.72"/>
        <rect x="14" y="28" width="68" height="84" rx="2" fill="url(#whFront_${whCode})" stroke="#334155" stroke-width="1.5"/>
        <polygon points="12,28 82,28 102,37 32,37" fill="#1E293B" stroke="#0F172A" stroke-width="1.2"/>
        <rect x="18" y="12" width="60" height="16" rx="3" fill="#0F172A" stroke="#38BDF8" stroke-width="1.6"/>
        <text x="48" y="23" text-anchor="middle" fill="#7DD3FC" font-family="system-ui,sans-serif" font-weight="900" font-size="10.5" letter-spacing="0.8">${label}</text>
        <line x1="70" y1="12" x2="70" y2="3" stroke="#334155" stroke-width="2"/>
        <circle cx="70" cy="3" r="2.6" fill="#EF4444" class="qmaps-office-beacon"/>
        <rect x="18" y="36" width="26" height="16" rx="1.5" fill="url(#whGlassWarm)" stroke="#1E293B" stroke-width="1.1"/>
        <g class="qmaps-office-worker">
          <rect x="23" y="40.5" width="4.4" height="4.2" rx="0.6" fill="#FDE68A" stroke="#78350F" stroke-width="0.5"/>
          <rect x="22.4" y="44.8" width="5.6" height="5.2" rx="0.6" fill="#2563EB"/>
        </g>
        <rect x="30" y="47.5" width="10" height="3.5" fill="#334155"/>
        <rect x="52" y="36" width="26" height="16" rx="1.5" fill="url(#whGlassCool)" stroke="#1E293B" stroke-width="1.1"/>
        <g class="qmaps-office-walker">
          <rect x="56" y="40.5" width="4.4" height="4.2" rx="0.6" fill="#FDE68A" stroke="#78350F" stroke-width="0.5"/>
          <rect x="55.4" y="44.8" width="5.6" height="5.2" rx="0.6" fill="#10B981"/>
        </g>
        <rect x="12" y="55" width="72" height="3.5" rx="1" fill="#334155"/>
        <rect x="18" y="61" width="26" height="16" rx="1.5" fill="url(#whGlassCool)" stroke="#1E293B" stroke-width="1.1"/>
        <g class="qmaps-office-walker" style="animation-delay:-1.7s;">
          <rect x="23" y="65.5" width="4.4" height="4.2" rx="0.6" fill="#FDE68A" stroke="#78350F" stroke-width="0.5"/>
          <rect x="22.4" y="69.8" width="5.6" height="5.2" rx="0.6" fill="#F97316"/>
        </g>
        <rect x="52" y="61" width="26" height="16" rx="1.5" fill="url(#whGlassWarm)" stroke="#1E293B" stroke-width="1.1" class="qmaps-office-glow"/>
        <g class="qmaps-office-worker" style="animation-delay:-0.6s;">
          <rect x="60" y="65.5" width="4.4" height="4.2" rx="0.6" fill="#FDE68A" stroke="#78350F" stroke-width="0.5"/>
          <rect x="59.4" y="69.8" width="5.6" height="5.2" rx="0.6" fill="#A855F7"/>
        </g>
        <rect x="67" y="72.5" width="8" height="3.5" fill="#334155"/>
        <rect x="12" y="80" width="72" height="3.5" rx="1" fill="#334155"/>
        <rect x="18" y="86" width="18" height="16" rx="1.5" fill="url(#whGlassWarm)" stroke="#1E293B" stroke-width="1.1"/>
        <g class="qmaps-office-worker" style="animation-delay:-0.9s;">
          <rect x="25" y="90.5" width="4.2" height="4" rx="0.6" fill="#FDE68A" stroke="#78350F" stroke-width="0.5"/>
          <rect x="24.4" y="94.6" width="5.4" height="5.2" rx="0.6" fill="#0EA5E9"/>
        </g>
        <rect x="40" y="90" width="16" height="22" rx="1" fill="#0284C7" stroke="#0F172A" stroke-width="1.3"/>
        <line x1="48" y1="90" x2="48" y2="112" stroke="#E0F2FE" stroke-width="1.2"/>
        <rect x="37" y="87" width="22" height="3.5" rx="1" fill="#0F172A"/>
        <rect x="60" y="86" width="18" height="16" rx="1.5" fill="url(#whGlassCool)" stroke="#1E293B" stroke-width="1.1"/>
        <g class="qmaps-office-worker">
          <rect x="67" y="90.5" width="4.2" height="4" rx="0.6" fill="#FDE68A" stroke="#78350F" stroke-width="0.5"/>
          <rect x="66.4" y="94.6" width="5.4" height="5.2" rx="0.6" fill="#EC4899"/>
        </g>
        <rect x="74" y="102" width="12" height="15" rx="1" fill="#1E293B" stroke="#0F172A" stroke-width="0.9"/>
        <rect x="76" y="104" width="8" height="6" rx="0.5" fill="#FEF08A" class="qmaps-office-glow"/>
        <rect x="72" y="100" width="16" height="2.6" rx="0.5" fill="#0284C7"/>
        <g class="qmaps-security-patrol">
          <ellipse cx="42" cy="123" rx="5.5" ry="1.8" fill="#020617" opacity="0.35"/>
          <rect x="38.2" y="114.5" width="3.3" height="8" rx="0.6" fill="#0F172A"/>
          <rect x="42.5" y="114.5" width="3.3" height="8" rx="0.6" fill="#0F172A"/>
          <rect x="37" y="105.5" width="10" height="9.5" rx="1" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.8"/>
          <rect x="42.5" y="108" width="2.2" height="2.2" rx="0.4" fill="#FACC15"/>
          <rect x="37" y="113" width="10" height="1.6" fill="#0F172A"/>
          <rect x="33.8" y="105.8" width="3" height="7.5" rx="0.7" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.6"/>
          <rect x="32.2" y="110.5" width="1.8" height="7" rx="0.7" fill="#0F172A" transform="rotate(-18 33 111)"/>
          <rect x="47.2" y="105.8" width="3" height="7.5" rx="0.7" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.6" class="qmaps-guard-arm"/>
          <rect x="38.2" y="98.2" width="7.6" height="7.2" rx="1.2" fill="#FDE68A" stroke="#78350F" stroke-width="0.7"/>
          <circle cx="40.5" cy="101.4" r="0.75" fill="#0F172A"/>
          <circle cx="43.5" cy="101.4" r="0.75" fill="#0F172A"/>
          <path d="M40.3 103.5 Q42 104.7 43.7 103.5" fill="none" stroke="#78350F" stroke-width="0.7" stroke-linecap="round"/>
          <rect x="37.2" y="95.8" width="9.6" height="3.2" rx="0.8" fill="#0F172A"/>
          <rect x="36.2" y="98" width="11.6" height="1.2" rx="0.5" fill="#1E3A8A"/>
          <circle cx="42" cy="97.3" r="0.85" fill="#FACC15"/>
        </g>
        <g class="qmaps-office-walker" style="animation-delay:-2.3s;">
          <ellipse cx="22" cy="121.5" rx="4.2" ry="1.5" fill="#020617" opacity="0.28"/>
          <rect x="19.3" y="114.5" width="2.4" height="6.5" rx="0.5" fill="#334155"/>
          <rect x="22.3" y="114.5" width="2.4" height="6.5" rx="0.5" fill="#334155"/>
          <rect x="18.2" y="107.2" width="7.6" height="7.5" rx="0.8" fill="#0284C7" stroke="#0C4A6E" stroke-width="0.6"/>
          <rect x="19.2" y="101.2" width="5.6" height="5.6" rx="1" fill="#FDE68A" stroke="#78350F" stroke-width="0.6"/>
        </g>
      </svg>
    `;
  }

  // =======================================================================
  // 2. IKON KENDARAAN 3D
  // =======================================================================
  window.getGoCarVan3DSvg = function (w = 56, h = 64) {
    return `
      <svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 8px 8px rgba(2,6,23,0.45));" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="mlVanTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/><stop offset="70%" stop-color="#E2E8F0"/><stop offset="100%" stop-color="#CBD5E1"/>
          </linearGradient>
          <linearGradient id="mlVanGlass" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#0C4A6E"/><stop offset="100%" stop-color="#38BDF8"/>
          </linearGradient>
        </defs>
        <ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.32"/>
        <rect x="21" y="72" width="13" height="22" rx="5" fill="#0F172A"/>
        <rect x="76" y="72" width="13" height="22" rx="5" fill="#0F172A"/>
        <path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="url(#mlVanTop)" stroke="#64748B" stroke-width="2"/>
        <path d="M30 27 Q55 21 80 27 L82 48 Q55 44 28 48 Z" fill="url(#mlVanGlass)" stroke="#0F172A" stroke-width="1.5"/>
        <path d="M32 52 L78 52 L76 62 L34 62 Z" fill="#FFFFFF" opacity="0.7"/>
        <text x="55" y="60" text-anchor="middle" fill="#0369A1" font-family="system-ui,sans-serif" font-weight="900" font-size="9.5" letter-spacing="1.2">ESSE</text>
        <rect x="23" y="62" width="16" height="8" rx="3.5" fill="#EF4444" stroke="#7F1D1D" stroke-width="1.1"/>
        <rect x="71" y="62" width="16" height="8" rx="3.5" fill="#EF4444" stroke="#7F1D1D" stroke-width="1.1"/>
        <rect x="44" y="70" width="22" height="8" rx="2" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.1"/>
        <rect x="24" y="78" width="62" height="8" rx="3.5" fill="#CBD5E1"/>
      </svg>
    `;
  };

  window.getPoliceCar3DSvg = function (w = 54, h = 62) {
    return `
      <svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 8px 8px rgba(2,6,23,0.45));" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.34"/>
        <rect x="21" y="72" width="13" height="22" rx="5" fill="#0F172A"/>
        <rect x="76" y="72" width="13" height="22" rx="5" fill="#0F172A"/>
        <path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F8FAFC" stroke="#1E293B" stroke-width="2"/>
        <rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/>
        <rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/>
        <rect x="52.5" y="14.5" width="5" height="6" rx="1" fill="#FFFFFF"/>
        <rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/>
        <path d="M30 28 Q55 22 80 28 L82 48 Q55 44 28 48 Z" fill="#0F172A"/>
        <path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="#1E293B"/>
        <rect x="23" y="61" width="16" height="7.5" rx="3" fill="#EF4444"/>
        <rect x="71" y="61" width="16" height="7.5" rx="3" fill="#EF4444"/>
        <text x="55" y="76" text-anchor="middle" fill="#F8FAFC" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5" letter-spacing="1">POLICE</text>
      </svg>
    `;
  };

  window.getGoRideMotor3DSvg = function (w = 46, h = 56) {
    return `
      <svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 7px 6px rgba(2,6,23,0.42));" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="46" cy="92" rx="20" ry="10" fill="#020617" opacity="0.32"/>
        <rect x="39" y="62" width="14" height="28" rx="6" fill="#0F172A"/>
        <path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#0284C7" stroke="#082F49" stroke-width="1.8"/>
        <rect x="36" y="72" width="20" height="6" rx="2.5" fill="#EF4444"/>
        <rect x="18" y="34" width="56" height="6" rx="3" fill="#1E293B"/>
        <circle cx="46" cy="34" r="15" fill="#38BDF8" stroke="#0C4A6E" stroke-width="2"/>
        <path d="M34 30 Q46 22 58 30" stroke="#020617" stroke-width="4" stroke-linecap="round" fill="none"/>
      </svg>
    `;
  };

  window.getRedMotor3DSvg = function (w = 34, h = 42) {
    return `
      <svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="46" cy="92" rx="19" ry="9" fill="#020617" opacity="0.3"/>
        <rect x="39" y="62" width="14" height="28" rx="6" fill="#0F172A"/>
        <path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.8"/>
        <circle cx="46" cy="34" r="15" fill="#EF4444" stroke="#7F1D1D" stroke-width="2"/>
      </svg>
    `;
  };

  window.getRedVan3DSvg = function (w = 38, h = 44) {
    return `
      <svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.3"/>
        <path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="2"/>
        <rect x="32" y="28" width="46" height="20" rx="5" fill="#0F172A"/>
        <text x="55" y="72" text-anchor="middle" fill="#FEE2E2" font-family="system-ui,sans-serif" font-weight="900" font-size="14">OFF</text>
      </svg>
    `;
  };

  // =======================================================================
  // 3. RUMUS JARAK, BEARING & ESTIMASI PERJALANAN
  // =======================================================================
  window.calcDistanceMeters = function (lat1, lon1, lat2, lon2) {
    if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return null;
    const R = 6371000;
    const toRad = deg => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  window.calcBearingDegrees = function (lat1, lon1, lat2, lon2) {
    const toRad = deg => (deg * Math.PI) / 180;
    const toDeg = rad => (rad * 180) / Math.PI;
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  };

  window.formatDistanceText = function (meters) {
    if (meters === null || isNaN(meters)) return 'Koordinat belum diisi';
    return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
  };

  window.formatTravelEstimate = function (meters) {
    if (meters === null || isNaN(meters)) return 'Jarak tidak tersedia';
    const roadMeters = Math.round(meters * 1.25);
    const distStr = roadMeters < 1000 ? `${roadMeters} m` : `${(roadMeters / 1000).toFixed(1).replace('.', ',')} km`;
    const totalMins = Math.max(1, Math.round((roadMeters / 1000) / 40 * 60));
    const timeStr = totalMins < 60 ? `${totalMins} mnt` : `${Math.floor(totalMins / 60)} jam ${totalMins % 60} mnt`;
    return `${distStr} • ±${timeStr}`;
  };

  function parseLatlongCust(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || s === '-') return null;
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }

  function isUserVanUnit() {
    const unitStr = (state.currentUser && state.currentUser.unit) ? state.currentUser.unit.toUpperCase() : 'MOTOR';
    return unitStr.includes('VAN') || unitStr.includes('MOBIL') || unitStr.includes('CAR');
  }

  function isFieldStaffPosition(posRaw) {
    const p = String(posRaw || '').toUpperCase().replace(/\s+/g, '-').trim();
    return p === 'SR' || p.startsWith('SR-') || p === 'DRIVER' || p === 'MD';
  }

  // =======================================================================
  // 4. TOMBOL 3D / 2D & KONTROL KAMERA
  // =======================================================================
  window.setMap3DNavigationTilt = function (enable) {
    is3dNavActive = Boolean(enable);
    const btn = document.getElementById('qmapsToggle3dBtn');
    if (btn) {
      btn.textContent = is3dNavActive ? '3D ON' : '2D';
      btn.style.background = is3dNavActive ? '#4F46E5' : 'rgba(15,23,42,0.72)';
    }
    if (glMap) {
      glMap.easeTo({
        pitch: is3dNavActive ? 60 : 0,
        bearing: is3dNavActive ? (state.heading || 0) : 0,
        zoom: is3dNavActive ? Math.max(glMap.getZoom(), 16.8) : glMap.getZoom(),
        duration: 650
      });
    }
  };

  function ensure3dToggleButton() {
    const mapBox = document.getElementById('mapContainerBox');
    if (!mapBox || document.getElementById('qmapsToggle3dBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'qmapsToggle3dBtn';
    btn.type = 'button';
    btn.textContent = is3dNavActive ? '3D ON' : '2D';
    btn.title = 'Aktifkan / Matikan Mode Navigasi 3D';
    btn.style.cssText = 'position:absolute;right:12px;bottom:64px;z-index:45;height:32px;padding:0 11px;border-radius:8px;background:#4F46E5;border:1px solid rgba(255,255,255,0.35);color:#fff;font-size:10px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.32);';
    btn.onclick = () => window.setMap3DNavigationTilt(!is3dNavActive);
    mapBox.appendChild(btn);
  }

  // =======================================================================
  // 5. OFFSET PINGGIR JALAN & LAYER OUTLET 3D
  // =======================================================================
  function getFastSideOffsetCoord(lng, lat, seedStr = '', stepDeg = 0.00014) {
    let hash = 0;
    const s = String(seedStr || '');
    for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
    const angle = ((Math.abs(hash) % 4) * 90 + 45) * (Math.PI / 180);
    return { lng: lng + Math.cos(angle) * stepDeg, lat: lat + Math.sin(angle) * stepDeg };
  }

  function getMapRoadLayerIds() {
    if (!glMap) return [];
    if (Array.isArray(cachedRoadLayerIds)) return cachedRoadLayerIds;
    const styleLayers = (glMap.getStyle() && glMap.getStyle().layers) || [];
    cachedRoadLayerIds = styleLayers
      .filter(l => l.type === 'line' && /road|highway|street|trunk|primary|secondary|tertiary|motorway|path|track/i.test(`${l.id} ${l['source-layer'] || ''}`))
      .map(l => l.id);
    return cachedRoadLayerIds;
  }

  function getWhRoadsideCoord(lng, lat, code) {
    const fallback = getFastSideOffsetCoord(lng, lat, `WH_${code}`, 0.00024);
    if (!glMap || glMap.getZoom() < 13.5) return fallback;
    const roadLayers = getMapRoadLayerIds();
    if (!roadLayers.length) return fallback;

    try {
      const originPt = glMap.project([lng, lat]);
      const hitRoad = glMap.queryRenderedFeatures(
        [[originPt.x - 10, originPt.y - 10], [originPt.x + 10, originPt.y + 10]],
        { layers: roadLayers }
      );
      if (!hitRoad || hitRoad.length === 0) return { lng, lat };

      const angles = [0, 90, 180, 270, 45, 135, 225, 315];
      for (const r of [0.00020, 0.00028]) {
        for (const deg of angles) {
          const rad = (deg * Math.PI) / 180;
          const candLng = lng + Math.cos(rad) * r;
          const candLat = lat + Math.sin(rad) * r;
          const px = glMap.project([candLng, candLat]);
          const candHit = glMap.queryRenderedFeatures([[px.x - 8, px.y - 8], [px.x + 8, px.y + 8]], { layers: roadLayers });
          if (!candHit || candHit.length === 0) return { lng: candLng, lat: candLat };
        }
      }
    } catch (_) {}
    return fallback;
  }

  function createOutlet3DFootprint(lng, lat, halfW = 0.000055, halfH = 0.000045) {
    return [[
      [lng - halfW, lat - halfH],
      [lng + halfW, lat - halfH],
      [lng + halfW, lat + halfH],
      [lng - halfW, lat + halfH],
      [lng - halfW, lat - halfH]
    ]];
  }

  function ensureKppPlanBadgeImage() {
    if (!glMap || glMap.hasImage('kpp-plan-badge')) return;
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 42;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#064E3B';
    ctx.fillRect(45, 30, 6, 12);
    ctx.fillStyle = '#059669';
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 3, 88, 28, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KPP', 48, 17.5);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    glMap.addImage('kpp-plan-badge', {
      width: canvas.width,
      height: canvas.height,
      data: new Uint8Array(imgData.data.buffer)
    });
  }

  function resolveOutletPalette(o) {
    const isKpp = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
    const isTarget = Boolean(state.selectedTargetOutletId && String(state.selectedTargetOutletId) === String(o.id));
    if (isTarget) {
      return { isKpp, isTarget: true, dot: '#0284C7', wall: '#F0F9FF', roof1: '#0369A1', roof2: '#0284C7', roof3: '#38BDF8', wallH: 18 };
    }
    if (isKpp || o.status === 'Sukses') {
      return { isKpp, isTarget: false, dot: '#10B981', wall: '#F8FAFC', roof1: '#047857', roof2: '#059669', roof3: '#34D399', wallH: 14 };
    }
    if (o.status === 'Pending') {
      return { isKpp, isTarget: false, dot: '#F59E0B', wall: '#FFFBEB', roof1: '#B45309', roof2: '#D97706', roof3: '#FBBF24', wallH: 12 };
    }
    return { isKpp, isTarget: false, dot: '#EF4444', wall: '#FFFFFF', roof1: '#991B1B', roof2: '#DC2626', roof3: '#F87171', wallH: 11 };
  }

  function buildOutletsPointGeoJson() {
    const features = [];
    (state.outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      const pal = resolveOutletPalette(o);
      if (currentOutletSubFilter === 'KPP' && !pal.isKpp) return;
      if (currentOutletSubFilter === 'NON_KPP' && pal.isKpp) return;

      const rawLng = Number(o.lng);
      const rawLat = Number(o.lat);
      const side = getFastSideOffsetCoord(rawLng, rawLat, o.id, 0.00014);
      const idStr = String(o.id || '').trim();
      const nameStr = String(o.name || o.company || '-').trim();
      const labelText = nameStr && nameStr !== idStr ? `${idStr}\n${nameStr}` : idStr;

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [side.lng, side.lat] },
        properties: {
          id: idStr, name: nameStr, labelText,
          reg: String(o.reg || '-'), status: String(o.status || '-'),
          color: pal.dot, isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0,
          lat: rawLat, lng: rawLng
        }
      });
    });
    return { type: 'FeatureCollection', features };
  }

  function buildOutlets3DBuildingsGeoJson() {
    const features = [];
    if (!glMap || glMap.getZoom() < 13.5) {
      return { type: 'FeatureCollection', features };
    }

    const bounds = glMap.getBounds();
    const padLng = Math.max(0.005, (bounds.getEast() - bounds.getWest()) * 0.2);
    const padLat = Math.max(0.005, (bounds.getNorth() - bounds.getSouth()) * 0.2);
    const minLng = bounds.getWest() - padLng;
    const maxLng = bounds.getEast() + padLng;
    const minLat = bounds.getSouth() - padLat;
    const maxLat = bounds.getNorth() + padLat;
    const MAX_3D_OUTLETS = 220;
    let builtCount = 0;

    for (let i = 0; i < (state.outlets || []).length; i++) {
      if (builtCount >= MAX_3D_OUTLETS) break;
      const o = state.outlets[i];
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) continue;

      const rawLng = Number(o.lng);
      const rawLat = Number(o.lat);
      if (rawLng < minLng || rawLng > maxLng || rawLat < minLat || rawLat > maxLat) continue;

      const pal = resolveOutletPalette(o);
      if (currentOutletSubFilter === 'KPP' && !pal.isKpp) continue;
      if (currentOutletSubFilter === 'NON_KPP' && pal.isKpp) continue;

      builtCount++;
      const side = getFastSideOffsetCoord(rawLng, rawLat, o.id, 0.00014);
      const lng = side.lng;
      const lat = side.lat;
      const baseH = pal.wallH * 0.72;

      const baseProps = {
        id: String(o.id || '').trim(), name: String(o.name || o.company || '-').trim(),
        reg: String(o.reg || '-'), status: String(o.status || '-'),
        isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0,
        lat: rawLat, lng: rawLng
      };

      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: createOutlet3DFootprint(lng, lat, 0.000055, 0.000045) },
        properties: { ...baseProps, color: pal.wall, base: 0, height: baseH }
      });
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: createOutlet3DFootprint(lng, lat, 0.000072, 0.000060) },
        properties: { ...baseProps, color: pal.roof1, base: baseH, height: baseH + 2.0 }
      });
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: createOutlet3DFootprint(lng, lat, 0.000048, 0.000040) },
        properties: { ...baseProps, color: pal.roof2, base: baseH + 2.0, height: baseH + 4.2 }
      });
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: createOutlet3DFootprint(lng, lat, 0.000030, 0.000018) },
        properties: { ...baseProps, color: pal.roof3, base: baseH + 4.2, height: baseH + 6.0 }
      });
    }
    return { type: 'FeatureCollection', features };
  }

  function refresh3DBuildingsViewportOnly() {
    if (!glMap) return;
    const bldSrc = glMap.getSource('qmaps-outlets-3d-src');
    if (bldSrc) bldSrc.setData(buildOutlets3DBuildingsGeoJson());
  }

  function handleOutletClick(e) {
    const feat = e.features && e.features[0];
    if (!feat) return;
    const p = feat.properties;
    const safeId = String(p.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const lat = Number(p.lat);
    const lng = Number(p.lng);
    const distMeters = (state.lat !== null && state.lng !== null)
      ? window.calcDistanceMeters(state.lat, state.lng, lat, lng)
      : null;
    const distInfo = distMeters !== null ? `<br><span style="color:#0369A1;font-weight:700;">📏 ${window.formatTravelEstimate(distMeters)}</span>` : '';
    const kppTag = Number(p.isKpp) === 1
      ? `<span style="display:inline-block;margin-left:4px;padding:1px 6px;border-radius:999px;background:#059669;color:#fff;font-size:9px;font-weight:900;">KPP</span>`
      : '';

    new window.maplibregl.Popup({ offset: 18 })
      .setLngLat([lng, lat])
      .setHTML(`
        <div style="font-family:sans-serif;min-width:180px;line-height:1.4;color:#0F172A;">
          <b>${p.id} • ${p.name}</b>${kppTag}<br>
          <span style="font-size:10px;color:#475569;">REG: <b>${p.reg}</b> • Status: ${p.status}</span>
          ${distInfo}
          <div style="margin-top:8px;">
            <button type="button" onclick="window.goToSelectedOutlet('${safeId}')"
              style="width:100%;padding:6px 10px;border:none;border-radius:6px;background:#4F46E5;color:#FFFFFF;font-size:10.5px;font-weight:800;cursor:pointer;">
              🧭 Direct Rute (3D Live GPS)
            </button>
          </div>
        </div>
      `)
      .addTo(glMap);

    if (state.lat !== null && state.lng !== null) {
      state.selectedTargetOutletId = String(p.id);
      window.renderOutletsOnMap();
      window.drawRouteToTargetOutlet(state.lat, state.lng);
    }
  }

  function ensureDataLayers() {
    if (!glMap) return;
    ensureKppPlanBadgeImage();

    try {
      const styleLayers = (glMap.getStyle() && glMap.getStyle().layers) || [];
      const hasBuildingLayer = styleLayers.some(l => l.id === 'qmaps-3d-buildings');
      const openSource = glMap.getSource('openmaptiles') ? 'openmaptiles' : null;
      if (!hasBuildingLayer && openSource) {
        const labelLayerId = styleLayers.find(l => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
        glMap.addLayer({
          id: 'qmaps-3d-buildings',
          source: openSource,
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 14.5,
          paint: {
            'fill-extrusion-color': '#CBD5E1',
            'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['coalesce', ['get', 'render_height'], 10]],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.45
          }
        }, labelLayerId);
      }
    } catch (_) {}

    if (!glMap.getSource('qmaps-route-src')) {
      glMap.addSource('qmaps-route-src', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });
    }
    if (!glMap.getLayer('qmaps-route-outline')) {
      glMap.addLayer({
        id: 'qmaps-route-outline',
        type: 'line',
        source: 'qmaps-route-src',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#1E1B4B', 'line-width': 11, 'line-opacity': 0.78 }
      });
    }
    if (!glMap.getLayer('qmaps-route-line')) {
      glMap.addLayer({
        id: 'qmaps-route-line',
        type: 'line',
        source: 'qmaps-route-src',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#06B6D4', 'line-width': 6.5, 'line-opacity': 0.98 }
      });
    }

    if (!glMap.getSource('qmaps-outlets-src')) {
      glMap.addSource('qmaps-outlets-src', {
        type: 'geojson',
        data: buildOutletsPointGeoJson()
      });
    }
    if (!glMap.getLayer('qmaps-outlets-circles')) {
      glMap.addLayer({
        id: 'qmaps-outlets-circles',
        type: 'circle',
        source: 'qmaps-outlets-src',
        maxzoom: 14.2,
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isTarget'], 1], 7, ['interpolate', ['linear'], ['zoom'], 4, 2.0, 8, 2.8, 11, 3.8, 14, 6.2]],
          'circle-color': ['get', 'color'],
          'circle-stroke-width': ['case', ['==', ['get', 'isTarget'], 1], 2.0, ['interpolate', ['linear'], ['zoom'], 4, 0.5, 11, 1.0, 14, 1.4]],
          'circle-stroke-color': '#FFFFFF',
          'circle-opacity': 0.95
        }
      });
      glMap.on('click', 'qmaps-outlets-circles', handleOutletClick);
      glMap.on('mouseenter', 'qmaps-outlets-circles', () => { glMap.getCanvas().style.cursor = 'pointer'; });
      glMap.on('mouseleave', 'qmaps-outlets-circles', () => { glMap.getCanvas().style.cursor = ''; });
    }

    if (!glMap.getSource('qmaps-outlets-3d-src')) {
      glMap.addSource('qmaps-outlets-3d-src', {
        type: 'geojson',
        data: buildOutlets3DBuildingsGeoJson()
      });
    }
    if (!glMap.getLayer('qmaps-outlets-3d-layer')) {
      glMap.addLayer({
        id: 'qmaps-outlets-3d-layer',
        type: 'fill-extrusion',
        source: 'qmaps-outlets-3d-src',
        minzoom: 13.5,
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.96
        }
      });
      glMap.on('click', 'qmaps-outlets-3d-layer', handleOutletClick);
      glMap.on('mouseenter', 'qmaps-outlets-3d-layer', () => { glMap.getCanvas().style.cursor = 'pointer'; });
      glMap.on('mouseleave', 'qmaps-outlets-3d-layer', () => { glMap.getCanvas().style.cursor = ''; });
    }

    if (!glMap.getLayer('qmaps-outlets-kpp-plan')) {
      glMap.addLayer({
        id: 'qmaps-outlets-kpp-plan',
        type: 'symbol',
        source: 'qmaps-outlets-src',
        minzoom: 14.5,
        filter: ['==', ['get', 'isKpp'], 1],
        layout: {
          'icon-image': 'kpp-plan-badge',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 14.5, 0.42, 17, 0.62, 19, 0.78],
          'icon-offset': [0, -28],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true
        }
      });
      glMap.on('click', 'qmaps-outlets-kpp-plan', handleOutletClick);
    }

    if (!glMap.getLayer('qmaps-outlets-labels')) {
      glMap.addLayer({
        id: 'qmaps-outlets-labels',
        type: 'symbol',
        source: 'qmaps-outlets-src',
        minzoom: 15.2,
        layout: {
          'text-field': ['get', 'labelText'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 15.2, 9.5, 18, 11.5],
          'text-line-height': 1.15,
          'text-max-width': 12,
          'text-offset': [0, 0.9],
          'text-anchor': 'top',
          'text-optional': true
        },
        paint: {
          'text-color': '#0F172A',
          'text-halo-color': '#FFFFFF',
          'text-halo-width': 2.0
        }
      });
      glMap.on('click', 'qmaps-outlets-labels', handleOutletClick);
    }
  }

  // =======================================================================
  // 5B. MONSTER KUNCI EMAS + 5C. TEROPONG LOCK TARGET & GOLDEN SMG SHOOT
  // =======================================================================
  function getHighTrafficHotspots() {
    const outlets = (state.outlets || []).filter(
      o => o.lat !== null && o.lng !== null && !isNaN(o.lat) && !isNaN(o.lng)
    );
    if (outlets.length < 3) {
      return QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({
        lat: wh.lat, lng: wh.lng, count: 1, label: wh.label
      }));
    }

    const grid = new Map();
    const cellSize = 0.004;
    for (let i = 0; i < outlets.length; i++) {
      const o = outlets[i];
      const gx = Math.floor(Number(o.lng) / cellSize);
      const gy = Math.floor(Number(o.lat) / cellSize);
      const key = `${gx}_${gy}`;
      if (!grid.has(key)) {
        grid.set(key, { sumLat: 0, sumLng: 0, count: 0, label: o.city || o.reg || 'AREA PADAT' });
      }
      const g = grid.get(key);
      g.sumLat += Number(o.lat);
      g.sumLng += Number(o.lng);
      g.count += 1;
    }

    return Array.from(grid.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map(g => ({
        lat: g.sumLat / g.count,
        lng: g.sumLng / g.count,
        count: g.count,
        label: g.label
      }));
  }

  function removeActiveKeyMonster() {
    if (keyMonsterRaf) {
      cancelAnimationFrame(keyMonsterRaf);
      keyMonsterRaf = null;
    }
    if (activeKeyMonsterMarker) {
      activeKeyMonsterMarker.remove();
      activeKeyMonsterMarker = null;
    }
    activeKeyMonsterSpot = null;
    isKeyMonsterFrozen = false;
  }

  window.closeKeyMonsterScope = function () {
    const overlay = document.getElementById('qmapsKeyScopeOverlay');
    if (overlay) overlay.remove();
    isKeyMonsterFrozen = false;
  };

  function spawnSlowMoExplosionShards(containerEl) {
    const colors = ['#FEF08A', '#FACC15', '#EAB308', '#CA8A04', '#B45309', '#FFFFFF'];
    const totalShards = 22;
    const targetWrap = document.getElementById('qmapsScopeTargetWrap');
    if (targetWrap) targetWrap.style.opacity = '0';

    // Shockwave ring
    const ring = document.createElement('div');
    ring.style.cssText = 'position:absolute;left:50%;top:50%;width:90px;height:90px;border-radius:999px;border:8px solid #FEF08A;pointer-events:none;z-index:4;animation:qmapsShockwave 1.6s cubic-bezier(0.16,1,0.3,1) forwards;';
    containerEl.appendChild(ring);

    // Pecahan kepingan emas slow-motion
    for (let i = 0; i < totalShards; i++) {
      const shard = document.createElement('div');
      const angle = (Math.PI * 2 * i) / totalShards + (Math.random() - 0.5) * 0.35;
      const dist = 120 + Math.random() * 210;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist + 75;
      const rot = (Math.random() - 0.5) * 720;
      const w = 10 + Math.random() * 18;
      const h = 8 + Math.random() * 16;
      const col = colors[i % colors.length];

      shard.style.cssText = `
        position:absolute;left:50%;top:50%;width:${w}px;height:${h}px;
        margin-left:${-w / 2}px;margin-top:${-h / 2}px;
        background:${col};
        clip-path:polygon(15% 0%, 100% 25%, 80% 100%, 0% 80%);
        box-shadow:0 0 10px rgba(250,204,21,0.85);
        pointer-events:none;z-index:5;opacity:1;
        transition:transform 2.2s cubic-bezier(0.08, 0.82, 0.17, 1), opacity 2.2s ease-out;
        transform:translate(0px, 0px) rotate(0deg) scale(1);
      `;
      containerEl.appendChild(shard);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          shard.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(0.28)`;
          shard.style.opacity = '0';
        });
      });
    }
  }

  window.fireKeyMonsterShoot = function () {
    const overlay = document.getElementById('qmapsKeyScopeOverlay');
    const shootBtn = document.getElementById('qmapsShootBtn');
    const smgBox = document.getElementById('qmapsFpsSmgBox');
    const flashEl = document.getElementById('qmapsMuzzleFlash');
    const screenFlash = document.getElementById('qmapsScreenFlash');
    const statusText = document.getElementById('qmapsScopeStatusText');
    if (!overlay || !smgBox || overlay.dataset.fired === '1') return;

    overlay.dataset.fired = '1';
    if (shootBtn) shootBtn.disabled = true;
    if (statusText) {
      statusText.textContent = 'SLOW MOTION • TARGET IMPACT';
      statusText.style.color = '#FDE047';
    }

    // Recoil + Muzzle flash
    smgBox.classList.remove('qmaps-smg-recoil');
    void smgBox.offsetWidth;
    smgBox.classList.add('qmaps-smg-recoil');
    if (flashEl) {
      flashEl.style.opacity = '1';
      setTimeout(() => { flashEl.style.opacity = '0'; }, 130);
    }

    // Peluru tracer slow motion dari ujung laras ke tengah teropong
    const muzzleRect = smgBox.getBoundingClientRect();
    const startX = muzzleRect.left + 22;
    const startY = muzzleRect.top + 102;
    const endX = window.innerWidth * 0.5;
    const endY = window.innerHeight * 0.48;

    const bullet = document.createElement('div');
    bullet.style.cssText = `
      position:fixed;left:${startX}px;top:${startY}px;width:24px;height:6px;
      border-radius:999px;background:linear-gradient(90deg, #FFFFFF, #FACC15, #F97316);
      box-shadow:0 0 14px #FACC15, 0 0 26px #F97316;
      z-index:10010;pointer-events:none;
      --bx:${endX - startX}px;--by:${endY - startY}px;
      animation:qmapsBulletSlowMo 0.55s cubic-bezier(0.2, 0.7, 0.4, 1) forwards;
    `;
    overlay.appendChild(bullet);

    setTimeout(() => {
      bullet.remove();
      // Hancurkan Monster Kunci di peta & layar
      removeActiveKeyMonster();
      if (screenFlash) {
        screenFlash.style.animation = 'qmapsFlashBang 0.5s ease-out forwards';
      }
      spawnSlowMoExplosionShards(overlay);

      if (statusText) {
        statusText.textContent = '💥 TARGET HANCUR!';
        statusText.style.color = '#4ADE80';
      }
      if (typeof showToast === 'function') {
        showToast('💥 Monster Kunci hancur berkeping-keping (Slow Motion)!', 'success');
      }

      setTimeout(() => {
        window.closeKeyMonsterScope();
      }, 2400);
    }, 530);
  };

  window.openKeyMonsterScope = function () {
    if (!activeKeyMonsterMarker) return;
    ensureWhOfficeStyles();
    isKeyMonsterFrozen = true;

    if (glMap && activeKeyMonsterMarker.getLngLat) {
      const ll = activeKeyMonsterMarker.getLngLat();
      glMap.easeTo({ center: [ll.lng, ll.lat], zoom: Math.max(glMap.getZoom(), 16.5), duration: 450 });
    }

    const existing = document.getElementById('qmapsKeyScopeOverlay');
    if (existing) existing.remove();

    const spotLabel = (activeKeyMonsterSpot && activeKeyMonsterSpot.label) || 'ZONA PADAT';
    const spotCount = (activeKeyMonsterSpot && activeKeyMonsterSpot.count) || 0;

    const overlay = document.createElement('div');
    overlay.id = 'qmapsKeyScopeOverlay';
    overlay.style.cssText = `
      position:fixed;inset:0;z-index:9999;
      background:radial-gradient(circle at 50% 48%, rgba(15,23,42,0.18) 0%, rgba(15,23,42,0.72) 44%, rgba(2,6,23,0.96) 72%);
      display:flex;align-items:center;justify-content:center;overflow:hidden;
      backdrop-filter:blur(2px);
    `;
    overlay.innerHTML = `
      <div id="qmapsScreenFlash" style="position:absolute;inset:0;background:#FEF9C3;opacity:0;pointer-events:none;z-index:12;"></div>

      <!-- Tombol Tutup -->
      <button type="button" onclick="window.closeKeyMonsterScope()"
        style="position:absolute;top:18px;right:18px;z-index:20;padding:6px 12px;border-radius:8px;background:rgba(15,23,42,0.85);border:1px solid rgba(255,255,255,0.28);color:#FFFFFF;font-size:11px;font-weight:800;cursor:pointer;">
        ✕ Batal
      </button>

      <!-- Info Lock Target Atas -->
      <div style="position:absolute;top:20px;left:50%;transform:translateX(-50%);z-index:20;text-align:center;">
        <div id="qmapsScopeStatusText" style="padding:4px 14px;border-radius:999px;background:rgba(15,23,42,0.88);border:1.5px solid #EF4444;color:#FCA5A5;font-family:monospace;font-size:11px;font-weight:900;letter-spacing:1.2px;">
          🎯 TARGET LOCKED • ${spotLabel} (${spotCount} OUTLET)
        </div>
      </div>

      <!-- Teropong Crosshair Lock Target -->
      <div class="qmaps-scope-ring-anim" style="position:relative;width:300px;height:300px;max-width:78vw;max-height:78vw;border-radius:999px;border:3px solid rgba(250,204,21,0.9);box-shadow:0 0 24px rgba(239,68,68,0.45), inset 0 0 36px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:3;">
        <!-- Garis Crosshair -->
        <div style="position:absolute;left:0;right:0;top:50%;height:1.5px;background:rgba(239,68,68,0.8);"></div>
        <div style="position:absolute;top:0;bottom:0;left:50%;width:1.5px;background:rgba(239,68,68,0.8);"></div>
        <div style="position:absolute;width:24px;height:24px;border-radius:999px;border:2px solid #EF4444;"></div>

        <!-- Monster Kunci di Tengah Teropong -->
        <div id="qmapsScopeTargetWrap" class="qmaps-key-monster-float" style="transition:opacity 0.12s ease;">
          ${getGoldenKeyMonsterSvg(92, 144)}
        </div>
      </div>

      <!-- Golden SMG First-Person Perspective (Kanan Bawah) -->
      <div id="qmapsFpsSmgBox" style="position:fixed;right:-14px;bottom:-18px;z-index:15;pointer-events:none;transform-origin:80% 80%;">
        ${getGoldenSmgFpsSvg()}
      </div>

      <!-- Tombol SHOOT -->
      <button id="qmapsShootBtn" type="button" onclick="window.fireKeyMonsterShoot()"
        style="position:fixed;left:50%;bottom:34px;transform:translateX(-50%);z-index:22;padding:12px 34px;border-radius:999px;border:2.5px solid #FEF08A;background:linear-gradient(135deg,#DC2626,#991B1B);color:#FFFFFF;font-size:14px;font-weight:900;letter-spacing:1.6px;cursor:pointer;box-shadow:0 0 22px rgba(239,68,68,0.75), 0 8px 18px rgba(0,0,0,0.5);">
        🔥 SHOOT
      </button>
    `;
    document.body.appendChild(overlay);
  };

  window.spawnFloatingKeyMonster = function () {
    if (!glMap || !isLiveMapVisible() || isKeyMonsterFrozen) return;
    ensureWhOfficeStyles();
    removeActiveKeyMonster();

    const hotspots = getHighTrafficHotspots();
    if (!hotspots.length) return;
    const spot = hotspots[Math.floor(Math.random() * hotspots.length)];
    activeKeyMonsterSpot = spot;

    const angle = Math.random() * Math.PI * 2;
    const travelDist = 0.0014;
    const startLng = spot.lng - Math.cos(angle) * (travelDist * 0.5);
    const startLat = spot.lat - Math.sin(angle) * (travelDist * 0.5);
    const endLng   = spot.lng + Math.cos(angle) * (travelDist * 0.5);
    const endLat   = spot.lat + Math.sin(angle) * (travelDist * 0.5);

    const wrap = document.createElement('div');
    wrap.className = 'qmaps-key-monster-wrap';
    wrap.title = 'Klik untuk Lock Target & Tembak!';
    wrap.style.opacity = '0';
    wrap.innerHTML = `
      <div class="qmaps-km-scalable" style="display:flex;flex-direction:column;align-items:center;">
        <div class="qmaps-km-label" style="margin-bottom:2px;padding:1.5px 7px;border-radius:999px;background:rgba(15,23,42,0.88);color:#FDE047;font-size:8px;font-weight:900;border:1px solid #FACC15;white-space:nowrap;">
          🎯 KLIK TEMBAK (${spot.count})
        </div>
        <div class="qmaps-key-monster-float">
          ${getGoldenKeyMonsterSvg(46, 70)}
        </div>
        <div class="qmaps-key-monster-shadow" style="width:28px;height:7px;border-radius:999px;background:#020617;margin-top:2px;"></div>
      </div>
    `;
    wrap.addEventListener('click', (e) => {
      e.stopPropagation();
      window.openKeyMonsterScope();
    });

    activeKeyMonsterMarker = new window.maplibregl.Marker({ element: wrap, anchor: 'bottom' })
      .setLngLat([startLng, startLat])
      .addTo(glMap);

    requestAnimationFrame(() => { wrap.style.opacity = '1'; });

    const durationMs = 14000;
    const t0 = performance.now();

    const step = (now) => {
      if (!activeKeyMonsterMarker || !glMap || !isLiveMapVisible()) {
        removeActiveKeyMonster();
        return;
      }
      if (isKeyMonsterFrozen) {
        keyMonsterRaf = requestAnimationFrame(step);
        return;
      }
      const p = Math.min(1, (now - t0) / durationMs);
      const curLng = startLng + (endLng - startLng) * p;
      const curLat = startLat + (endLat - startLat) * p;
      activeKeyMonsterMarker.setLngLat([curLng, curLat]);

      if (p >= 0.86) wrap.style.opacity = '0';
      if (p < 1) {
        keyMonsterRaf = requestAnimationFrame(step);
      } else {
        setTimeout(() => { if (!isKeyMonsterFrozen) removeActiveKeyMonster(); }, 950);
      }
    };
    keyMonsterRaf = requestAnimationFrame(step);
  };

  function startKeyMonsterScheduler() {
    if (keyMonsterTimer) return;
    setTimeout(() => { window.spawnFloatingKeyMonster(); }, 5000);
    keyMonsterTimer = setInterval(() => {
      if (isLiveMapVisible() && !isKeyMonsterFrozen && Math.random() < 0.72) {
        window.spawnFloatingKeyMonster();
      }
    }, 28000);
  }

  // =======================================================================
  // 6. INISIALISASI PETA 3D MAPLIBRE GL JS
  // =======================================================================
  window.initGojekMap = async function () {
    if (glMap) {
      ensure3dToggleButton();
      applyZoomScaleCssVars();
      setTimeout(() => glMap.resize(), 150);
      return;
    }
    const mapEl = document.getElementById('gojekLiveMap');
    if (!mapEl) return;

    const ok = await ensureMapLibreLoaded();
    if (!ok) {
      mapEl.innerHTML = '<div style="padding:20px;text-align:center;color:#B91C1C;font-weight:700;">Gagal memuat MapLibre GL JS 3D.</div>';
      return;
    }

    ensureWhOfficeStyles();
    const startLat = state.lat !== null ? state.lat : -3.31943;
    const startLng = state.lng !== null ? state.lng : 114.59075;

    mapEl.innerHTML = '';
    mapEl.style.transform = 'none';

    glMap = new window.maplibregl.Map({
      container: 'gojekLiveMap',
      style: MAP_STYLES[activeStyleKey] || MAP_STYLES.default,
      center: [startLng, startLat],
      zoom: 16.5,
      pitch: is3dNavActive ? 60 : 0,
      bearing: state.heading || 0,
      maxPitch: 75,
      antialias: true
    });

    glMap.invalidateSize = () => glMap.resize();
    glMap.flyToOriginal = glMap.flyTo.bind(glMap);
    glMap.flyTo = function (latLngOrOpts, zoomOpt) {
      if (Array.isArray(latLngOrOpts)) {
        return glMap.flyToOriginal({
          center: [latLngOrOpts[1], latLngOrOpts[0]],
          zoom: zoomOpt || glMap.getZoom(),
          pitch: is3dNavActive ? 60 : 0,
          duration: 750
        });
      }
      return glMap.flyToOriginal(latLngOrOpts);
    };
    window.gojekMap = glMap;

    glMap.on('zoom', applyZoomScaleCssVars);
    glMap.on('dragstart', () => { isFollowDeviceMode = false; });

    glMap.on('moveend', () => {
      applyZoomScaleCssVars();
      if (moveEndDebounceTimer) clearTimeout(moveEndDebounceTimer);
      moveEndDebounceTimer = setTimeout(() => {
        if (glMap && glMap.getZoom() >= 13.5) {
          refresh3DBuildingsViewportOnly();
        }
      }, 220);
    });

    glMap.on('load', () => {
      cachedRoadLayerIds = null;
      applyZoomScaleCssVars();
      ensureDataLayers();
      window.renderWarehouseMarkersOnMap();
      window.renderSrPointsOnMap();
      if (state.lat !== null && state.lng !== null) {
        window.updateVehicleOnMap(state.lat, state.lng, state.heading || 0, false);
      }
      window.syncLiveMapCustomersFromCustDetail();
      window.startRealDeviceGpsTracking(false, true);
      startKeyMonsterScheduler();
    });

    glMap.on('style.load', () => {
      cachedRoadLayerIds = null;
      applyZoomScaleCssVars();
      ensureDataLayers();
      window.renderOutletsOnMap();
      window.renderWarehouseMarkersOnMap();
    });

    ensure3dToggleButton();
  };

  // =======================================================================
  // 7. REAL GPS TRACKER PERANGKAT (TANPA SPAM TOAST DI TAB LAIN)
  // =======================================================================
  window.startRealDeviceGpsTracking = function (recenter = false, silent = false) {
    if (!navigator.geolocation) {
      if (!silent && typeof showToast === 'function') {
        showToast('Perangkat ini tidak mendukung GPS.', 'warning');
      }
      return;
    }
    if (recenter) isFollowDeviceMode = true;

    if (realGpsWatchId !== null) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          gpsDeniedNotified = false;
          const { latitude, longitude, heading } = pos.coords;
          state.lat = latitude;
          state.lng = longitude;
          if (heading !== null && !isNaN(heading)) state.heading = heading;
          window.updateVehicleOnMap(latitude, longitude, state.heading, true);
          if (state.selectedTargetOutletId) window.drawRouteToTargetOutlet(latitude, longitude);
        },
        (err) => {
          if (err && err.code === 1 && !silent && isLiveMapVisible() && typeof showToast === 'function') {
            showToast('Izin lokasi diblokir browser. Klik ikon gembok di address bar lalu ubah Lokasi ke "Izinkan".', 'warning');
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );
      return;
    }

    realGpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        gpsDeniedNotified = false;
        const { latitude, longitude, heading, speed } = pos.coords;
        const prev = lastGpsFix;
        let nextHeading = state.heading || 0;

        if (heading !== null && !isNaN(heading) && (speed === null || speed > 0.4)) {
          nextHeading = heading;
        } else if (prev) {
          const moved = window.calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0;
          if (moved >= 2) nextHeading = window.calcBearingDegrees(prev.lat, prev.lng, latitude, longitude);
        }

        state.lat = latitude;
        state.lng = longitude;
        state.heading = nextHeading;
        lastGpsFix = { lat: latitude, lng: longitude };

        window.updateVehicleOnMap(latitude, longitude, nextHeading, isFollowDeviceMode);

        if (state.selectedTargetOutletId && prev) {
          const moved = window.calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0;
          if (moved >= 12) window.drawRouteToTargetOutlet(latitude, longitude);
        }
      },
      (err) => {
        if (err && err.code === 1 && !silent && !gpsDeniedNotified && isLiveMapVisible()) {
          gpsDeniedNotified = true;
          if (typeof showToast === 'function') {
            showToast('Izin lokasi diblokir browser. Klik ikon gembok di address bar lalu izinkan Lokasi.', 'warning');
          }
        }
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
  };
  window.startLiveGpsTracking = window.startRealDeviceGpsTracking;

  // =======================================================================
  // 8. VEHICLE, OUTLET, RUTE & GEDUNG KANTOR WH 3 TINGKAT (AUTO SCALE)
  // =======================================================================
  function buildVehiclePopupHtml() {
    const u = state.currentUser || {};
    const coord = (state.lat !== null && state.lng !== null) ? `${state.lat.toFixed(5)}, ${state.lng.toFixed(5)}` : 'Menunggu GPS';
    return `
      <div style="font-family:sans-serif;min-width:170px;line-height:1.35;color:#0F172A;">
        <b>${u.name || 'User Aktif'}</b> (${u.region || '-'})<br>
        <span style="font-size:10px;color:#475569;">${u.position || '-'} • ${(u.unit || 'MOTOR').toUpperCase()} • ${u.wh || '-'}</span><br>
        <span style="font-size:9.5px;font-family:monospace;color:#059669;font-weight:700;">📍 ${coord}</span>
      </div>
    `;
  }

  window.updateVehicleOnMap = function (lat, lng, headingDeg = null, centerMap = false) {
    if (!glMap || lat === null || lng === null) return;
    if (headingDeg !== null && !isNaN(headingDeg)) state.heading = headingDeg;

    const pos = (state.currentUser && state.currentUser.position) ? String(state.currentUser.position).trim().toUpperCase() : '';
    const isStandardSr = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    const isVan = isUserVanUnit();
    const vehicleSvg = !isStandardSr ? window.getPoliceCar3DSvg(54, 62) : (isVan ? window.getGoCarVan3DSvg(56, 64) : window.getGoRideMotor3DSvg(46, 56));
    const regText = (state.currentUser && state.currentUser.region) ? state.currentUser.region : 'REG';

    if (!vehicleMarker) {
      vehicleEl = document.createElement('div');
      vehicleEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;pointer-events:auto;';
      vehicleEl.innerHTML = `
        <div class="qmaps-veh-node-dot" style="display:none;width:12px;height:12px;border-radius:999px;background:#0284C7;border:2px solid #FFFFFF;box-shadow:0 0 8px rgba(2,132,199,0.9);"></div>
        <div class="qmaps-veh-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;">
          <div class="qmaps-veh-label" style="margin-bottom:2px;padding:1.5px 9px;border-radius:999px;background:rgba(15,23,42,0.78);color:#fff;font-size:9.5px;font-weight:800;border:1px solid #38BDF8;white-space:nowrap;">${regText}</div>
          <div>${vehicleSvg}</div>
        </div>
      `;
      vehicleMarker = new window.maplibregl.Marker({ element: vehicleEl, anchor: 'bottom' })
        .setLngLat([lng, lat])
        .setPopup(new window.maplibregl.Popup({ offset: 26 }).setHTML(buildVehiclePopupHtml()))
        .addTo(glMap);
    } else {
      vehicleMarker.setLngLat([lng, lat]);
      const p = vehicleMarker.getPopup();
      if (p && p.isOpen()) p.setHTML(buildVehiclePopupHtml());
    }

    if (centerMap && isFollowDeviceMode) {
      glMap.easeTo({
        center: [lng, lat],
        bearing: is3dNavActive ? (state.heading || 0) : 0,
        pitch: is3dNavActive ? 60 : 0,
        duration: 600
      });
    }
  };

  window.renderOutletsOnMap = function () {
    if (!glMap) return;
    ensureDataLayers();
    const ptSrc = glMap.getSource('qmaps-outlets-src');
    if (ptSrc) ptSrc.setData(buildOutletsPointGeoJson());
    refresh3DBuildingsViewportOnly();
  };

  window.clearRouteLayers = function () {
    if (!glMap) return;
    const src = glMap.getSource('qmaps-route-src');
    if (src) src.setData({ type: 'FeatureCollection', features: [] });
  };

  window.drawRouteToTargetOutlet = async function (userLat, userLng) {
    if (!glMap || !state.selectedTargetOutletId) { window.clearRouteLayers(); return; }
    const target = (state.outlets || []).find(o => String(o.id) === String(state.selectedTargetOutletId));
    if (!target || target.lat === null || target.lng === null) { window.clearRouteLayers(); return; }
    if (isFetchingRoute) return;
    isFetchingRoute = true;
    try {
      const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${userLng},${userLat};${target.lng},${target.lat}?overview=full&geometries=geojson`);
      const data = await res.json();
      if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
        const coords = data.routes[0].geometry.coordinates;
        const src = glMap.getSource('qmaps-route-src');
        if (src) {
          src.setData({
            type: 'FeatureCollection',
            features: [{
              type: 'Feature',
              geometry: { type: 'LineString', coordinates: [[userLng, userLat], ...coords, [target.lng, target.lat]] }
            }]
          });
        }
        if (coords.length >= 2) {
          state.heading = window.calcBearingDegrees(coords[0][1], coords[0][0], coords[1][1], coords[1][0]);
        }
      }
    } catch (_) {} finally { isFetchingRoute = false; }
  };

  window.goToSelectedOutlet = function (outletId) {
    const target = (state.outlets || []).find(o => String(o.id) === String(outletId));
    if (!target || target.lat === null || target.lng === null) {
      if (typeof showToast === 'function') showToast('Koordinat outlet tidak valid.', 'warning');
      return;
    }
    state.selectedTargetOutletId = String(target.id);
    isFollowDeviceMode = true;
    is3dNavActive = true;
    window.renderOutletsOnMap();

    if (state.lat !== null && state.lng !== null) {
      window.drawRouteToTargetOutlet(state.lat, state.lng);
      window.setMap3DNavigationTilt(true);
      glMap.easeTo({
        center: [state.lng, state.lat],
        zoom: 17.5,
        pitch: 62,
        bearing: window.calcBearingDegrees(state.lat, state.lng, target.lat, target.lng),
        duration: 850
      });
      window.startRealDeviceGpsTracking(true, false);
    } else if (glMap) {
      glMap.flyToOriginal({ center: [target.lng, target.lat], zoom: 17, pitch: 55, duration: 750 });
    }
    if (typeof showToast === 'function') showToast(`Navigasi 3D aktif menuju ${target.id} – ${target.name}`, 'success');
  };

  window.focusOutletOnMap = window.goToSelectedOutlet;

  window.renderWarehouseMarkersOnMap = function () {
    ensureWhOfficeStyles();
    whMarkers.forEach(m => m.remove());
    whMarkers = [];
    if (!glMap) return;

    QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const pos = getWhRoadsideCoord(wh.lng, wh.lat, wh.code);

      const el = document.createElement('div');
      el.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;pointer-events:auto;';
      el.innerHTML = `
        <div class="qmaps-wh-mini-node" style="display:none;align-items:center;gap:4px;padding:1.5px 6px;border-radius:999px;background:rgba(2,6,23,0.88);border:1.5px solid #38BDF8;color:#7DD3FC;font-size:8px;font-weight:900;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.4);">
          <span style="width:6px;height:6px;border-radius:999px;background:#38BDF8;display:inline-block;"></span>${wh.code}
        </div>
        <div class="qmaps-wh-full-svg qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;">
          ${getWarehouseOffice3DSvg(wh.code)}
          <div style="margin-top:-6px;padding:1.5px 8px;border-radius:999px;background:rgba(2,6,23,0.9);color:#7DD3FC;font-size:8.5px;font-weight:800;border:1px solid #38BDF8;white-space:nowrap;">
            ${wh.code} • WH
          </div>
        </div>
      `;
      const m = new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([pos.lng, pos.lat])
        .setPopup(new window.maplibregl.Popup({ offset: 48 }).setHTML(`
          <div style="font-family:sans-serif;font-size:11px;line-height:1.4;color:#0F172A;">
            <b>🏢 ${wh.name}</b><br>
            <span style="color:#475569;">Gedung Kantor 3 Lantai • Security & Staf Aktif</span><br>
            <span style="font-family:monospace;font-size:9.5px;color:#0284C7;">📍 ${wh.lat.toFixed(6)}, ${wh.lng.toFixed(6)}</span>
          </div>
        `))
        .addTo(glMap);
      whMarkers.push(m);
    });
    applyZoomScaleCssVars();
  };

  // =======================================================================
  // 9. PEER SR & DRAWER ROSTER (AUTO SCALE)
  // =======================================================================
  function parseLatLngFlexible(u) {
    if (!u || typeof u !== 'object') return null;
    const directLat = Number(u.lat ?? u.latitude);
    const directLng = Number(u.lng ?? u.longitude);
    if (!isNaN(directLat) && !isNaN(directLng) && (directLat !== 0 || directLng !== 0)) {
      return { lat: directLat, lng: directLng };
    }
    const rawStr = String(u.login_location || u.loginLocation || '').trim();
    const match = rawStr.match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
    if (match) return { lat: Number(match[1]), lng: Number(match[2]) };
    return null;
  }

  window.isUserActiveToday = function (u) {
    if (!u) return false;
    const rawDate = String(u.loginDate || '').trim();
    if (!rawDate || rawDate === '-' || rawDate.toLowerCase().includes('belum')) return false;
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = String(now.getFullYear());
    return rawDate.includes(`${dd}/${mm}/${yyyy}`) || rawDate.includes(`${yyyy}-${mm}-${dd}`);
  };

  window.updateUserStatusListSummary = function () {
    const users = Array.isArray(state.srPoints) ? state.srPoints : [];
    const activeCount = users.filter(u => window.isUserActiveToday(u)).length;
    const nonActiveCount = users.length - activeCount;
    if (typeof setSafeText === 'function') {
      setSafeText('drawerUserActiveBadge', activeCount);
      setSafeText('drawerUserNonActiveBadge', nonActiveCount);
      setSafeText('rosterCountAll', users.length);
      setSafeText('rosterCountAct', activeCount);
      setSafeText('rosterCountNon', nonActiveCount);
    }
  };

  window.syncLiveActiveUsersFromServer = async function () {
    if (!state.currentUser) return;
    try {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) return;
      const json = await resp.json();
      const rows = Array.isArray(json.users) ? json.users : [];
      if (!rows.length) return;

      state.srPoints = rows.map(u => {
        const coords = parseLatLngFlexible(u);
        return {
          nik: String(u.nik || '').trim(),
          name: u.name_sr || u.name || u.region || '-',
          position: u.position || '',
          amo: u.amo || '-',
          region: u.region || '-',
          wh: u.wh || '-',
          nikLeader: String(u.nik_leader || '').trim(),
          leader: u.leader || '-',
          unit: u.unit || 'MOTOR',
          profileUrl: u.profile_url || '',
          loginDate: String(u.login_date || '').trim() || '-',
          isLoggedIn: Boolean(coords),
          lat: coords ? coords.lat : null,
          lng: coords ? coords.lng : null
        };
      });
      window.updateUserStatusListSummary();
      window.renderSrPointsOnMap();
    } catch (_) {}
  };

  setInterval(() => {
    if (state.currentUser && isLiveMapVisible()) window.syncLiveActiveUsersFromServer();
  }, 25000);

  window.renderSrPointsOnMap = function () {
    srMarkers.forEach(m => m.remove());
    srMarkers = [];
    if (!glMap) return;

    const myNik = String((state.currentUser && state.currentUser.nik) || '').trim();
    (state.srPoints || []).forEach(sr => {
      if (sr.lat === null || sr.lng === null || String(sr.nik || '').trim() === myNik) return;
      const posUp = String(sr.position || '').toUpperCase().trim();
      const isAct = window.isUserActiveToday(sr);
      const isVan = String(sr.unit || '').toUpperCase().includes('VAN');
      const svg = !isFieldStaffPosition(posUp)
        ? window.getPoliceCar3DSvg(34, 40)
        : (isAct ? (isVan ? window.getGoCarVan3DSvg(34, 40) : window.getGoRideMotor3DSvg(30, 36)) : (isVan ? window.getRedVan3DSvg(32, 38) : window.getRedMotor3DSvg(28, 34)));

      const el = document.createElement('div');
      el.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;';
      el.innerHTML = `
        <div class="qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;">
          <span class="qmaps-sr-label" style="padding:1px 6px;border-radius:999px;background:rgba(15,23,42,0.78);color:#fff;font-size:8.5px;font-weight:800;white-space:nowrap;">${sr.region} • ${sr.name}</span>
          ${svg}
        </div>
      `;

      const m = new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([sr.lng, sr.lat])
        .setPopup(new window.maplibregl.Popup({ offset: 18 }).setHTML(`<b>${sr.name}</b> (${posUp} • ${sr.region})<br>WH: ${sr.wh}<br>📍 ${sr.lat.toFixed(5)}, ${sr.lng.toFixed(5)}`))
        .addTo(glMap);
      srMarkers.push(m);
    });
    applyZoomScaleCssVars();
  };

  // =======================================================================
  // 10. UI CONTROLS & DATA CUSTOMER DARI /api/cust_detail
  // =======================================================================
  window.toggleMapLayerPicker = function () {
    document.getElementById('radarRadiusMenu')?.classList.add('hidden');
    document.getElementById('mapLayerPickerBar')?.classList.toggle('hidden');
  };

  window.selectMapBaseLayer = function (layerKey) {
    if (!glMap) return;
    if (layerKey === 'satellite') activeStyleKey = 'osm_raster';
    else if (layerKey === 'terrain') activeStyleKey = 'bright';
    else activeStyleKey = 'default';
    glMap.setStyle(MAP_STYLES[activeStyleKey]);
  };

  window.toggleMapOverlayLayer = function () {};
  window.renderCctvPointsOnMap = function () {};

  window.toggleRadarRadiusMenu = function (e) {
    if (e) e.stopPropagation();
    document.getElementById('mapLayerPickerBar')?.classList.add('hidden');
    document.getElementById('radarRadiusMenu')?.classList.toggle('hidden');
  };

  window.setRadarDetectionRadius = function (meters) {
    radarDetectionRadiusMeters = Number(meters) || 1000;
    localStorage.setItem('qmaps_radar_radius_m', String(radarDetectionRadiusMeters));
    const lbl = document.getElementById('radarRadiusBtnLabel');
    if (lbl) lbl.textContent = radarDetectionRadiusMeters >= 9999999 ? 'ALL' : `${radarDetectionRadiusMeters / 1000}KM`;
    document.getElementById('radarRadiusMenu')?.classList.add('hidden');
    window.renderSrPointsOnMap();
  };

  window.toggleRadarDetectorMute = function () {
    radarDetectorMuted = !radarDetectorMuted;
    localStorage.setItem('qmaps_radar_muted', radarDetectorMuted ? '1' : '0');
    document.getElementById('radarUnmuteIcon')?.classList.toggle('hidden', radarDetectorMuted);
    document.getElementById('radarMuteIcon')?.classList.toggle('hidden', !radarDetectorMuted);
  };

  window.toggleMapLeftDrawer = function () {
    isMapLeftDrawerHidden = !isMapLeftDrawerHidden;
    localStorage.setItem('qmaps_map_drawer_hidden', isMapLeftDrawerHidden ? '1' : '0');
    const drawer = document.getElementById('mapLeftControlDrawer');
    if (drawer) drawer.style.transform = isMapLeftDrawerHidden ? 'translateX(-44px)' : 'translateX(0px)';
  };

  window.closeAllMapSubDrawers = function () {
    ['userRosterSubDrawer', 'outletRosterSubDrawer'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
  };

  window.toggleUserRosterSubDrawer = function (e) {
    if (e) e.stopPropagation();
    const sub = document.getElementById('userRosterSubDrawer');
    if (!sub) return;
    document.getElementById('outletRosterSubDrawer')?.classList.add('hidden');
    const willOpen = sub.classList.contains('hidden');
    sub.classList.toggle('hidden', !willOpen);
    sub.classList.toggle('flex', willOpen);
  };

  window.toggleOutletRosterSubDrawer = function (e) {
    if (e) e.stopPropagation();
    const sub = document.getElementById('outletRosterSubDrawer');
    if (!sub) return;
    document.getElementById('userRosterSubDrawer')?.classList.add('hidden');
    const willOpen = sub.classList.contains('hidden');
    sub.classList.toggle('hidden', !willOpen);
    sub.classList.toggle('flex', willOpen);
    if (willOpen) window.renderOutletSubDrawerList();
  };

  window.setOutletSubDrawerFilter = function (mode) {
    currentOutletSubFilter = mode;
    window.renderOutletSubDrawerList();
    window.renderOutletsOnMap();
  };

  window.setUserRosterFilter = function (mode) {
    currentRosterFilter = mode;
    window.renderSrPointsOnMap();
  };

  window.renderOutletSubDrawerList = function () {
    const container = document.getElementById('outletSubDrawerCardsContainer');
    if (!container) return;
    const q = (document.getElementById('subDrawerOutletSearchInput')?.value || '').trim().toLowerCase();
    const list = (state.outlets || []).filter(o => {
      const isKpp = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
      if (currentOutletSubFilter === 'KPP' && !isKpp) return false;
      if (currentOutletSubFilter === 'NON_KPP' && isKpp) return false;
      return !q || String(o.id || '').toLowerCase().includes(q) || String(o.name || '').toLowerCase().includes(q);
    }).slice(0, 80);

    container.innerHTML = list.map(o => `
      <div onclick="goToSelectedOutlet('${String(o.id).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg bg-slate-950/40 hover:bg-slate-950/65 border border-white/15 cursor-pointer">
        <div class="text-[8.5px] text-amber-200 truncate">${o.id}</div>
        <div class="text-[9px] text-white truncate">${o.name}</div>
        <div class="text-[7.5px] text-sky-300 truncate">${o.reg} • ${o.category}</div>
      </div>
    `).join('');
  };

  window.syncLiveMapCustomersFromCustDetail = async function () {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') return;
    try {
      const resp = await fetch(`/api/cust_detail?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const json = await resp.json();
      const rows = Array.isArray(json?.rows)
        ? json.rows
        : (Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []));
      if (!rows.length) return;

      const mappedOutlets = rows.map((r, idx) => {
        let c = parseLatlongCust(r.latlong);
        if (!c && r.lat != null && r.lng != null) {
          const la = parseFloat(r.lat), ln = parseFloat(r.lng);
          if (Number.isFinite(la) && Number.isFinite(ln)) c = { lat: la, lng: ln };
        }
        const idVal = String(r.customer || r.id || `CUST_${idx + 1}`).trim();
        return {
          id: idVal,
          customer: idVal,
          name: r.company || r.name || idVal,
          company: r.company || '',
          amo: r.amo || '',
          wh: r.ws_name || r.wh || '',
          reg: String(r.region || r.reg || '').trim().toUpperCase(),
          channel: r.ch || r.channel || '',
          category: r.ch || r.channel || '',
          cycle: r.cycle || '',
          kppStatus: r.kpp_status || r.kppStatus || '',
          status: r.kpp_status || r.kppStatus || '-',
          srNik: r.sr_nik || '',
          srName: r.sr_name || '',
          leader: r.leader_name || '',
          phone: r.phone || '',
          address: r.address || '',
          city: r.city || '',
          lat: c ? c.lat : null,
          lng: c ? c.lng : null,
          latlong: r.latlong || ''
        };
      });

      if (typeof state !== 'undefined' && state) state.outlets = mappedOutlets;
      if (window.state) window.state.outlets = mappedOutlets;

      if (typeof setSafeText === 'function') {
        setSafeText('drawerOutletCountBadge', mappedOutlets.length);
        setSafeText('subDrawerOutletTotalLabel', `${mappedOutlets.length.toLocaleString('id-ID')} Outlet`);
      }

      window.renderOutletsOnMap();
      window.renderOutletSubDrawerList();
    } catch (_) {}
  };
})();
