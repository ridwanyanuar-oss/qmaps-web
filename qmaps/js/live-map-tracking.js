// =========================================================================
// QMAPS MODULE: REAL 3D LIVE MAP, HELICOPTER FLIGHT HUD & HELIPADS
// File: qmaps/js/live-map.js (LIGHTWEIGHT WEBLGL 3D + REAL-TIME FX)
// Sumber data customer: /api/cust_detail (Cust Detail Inquiry)
// WH: Gedung Kantor 3 Lantai (BJM/BTL/HLS WH) + Security Roblox-Style
// Helipad: Bandara Helikopter Khusus di samping BJM/BTL/HLS WH (aman dari kantor)
// Helikopter: Black Hawk UH-60 + Baling-baling Berputar + Analog Control
// Senjata: SMG Emas & Bazoka Nuklir (teropong auto-close + proyektil slow-mo di peta)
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
        osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '&copy; OpenStreetMap' }
      },
      layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm' }]
    }
  };

  let glMap = null;
  let vehicleMarker = null;
  let vehicleEl = null;
  let srMarkers = [];
  let whMarkers = [];
  let heliMarker = null;
  let heliEl = null;
  let keyMonsterTimer = null;
  let keyMonsterRaf = null;
  let activeKeyMonsterMarker = null;
  let activeKeyMonsterSpot = null;
  let isKeyMonsterFrozen = false;
  let selectedWeapon = 'bazooka'; // 'smg' | 'bazooka'
  let realGpsWatchId = null;
  let lastGpsFix = null;
  let gpsDeniedNotified = false;
  let is3dNavActive = true;
  let isFollowDeviceMode = true;
  let isFetchingRoute = false;
  let moveEndDebounceTimer = null;
  let currentOutletSubFilter = 'ALL';
  let currentRosterFilter = 'ALL';
  let radarDetectorMuted = localStorage.getItem('qmaps_radar_muted') === '1';
  let radarDetectionRadiusMeters = Number(localStorage.getItem('qmaps_radar_radius_m') || 1000);
  let isMapLeftDrawerHidden = localStorage.getItem('qmaps_map_drawer_hidden') === '1';
  let activeStyleKey = 'default';
  let audioCtx = null;

  // Lokasi Kantor WH
  const QMAPS_WAREHOUSE_LOCATIONS = [
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410452, lng: 114.672451 },
    { code: 'BTL', name: 'Batulicin_Wh',   label: 'WH BATULICIN',   lat: -3.415696, lng: 115.977721 },
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384557 }
  ];

  // Lokasi Helipad Khusus (digeser ~120m ke timur agar tidak mengganggu gedung WH)
  const QMAPS_HELIPAD_LOCATIONS = QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({
    code: wh.code,
    name: `Helipad ${wh.code} WH`,
    label: `H • ${wh.code}`,
    lat: wh.lat + 0.00018,
    lng: wh.lng + 0.00112
  }));

  // State Helikopter
  const heliState = {
    active: false,
    landed: true,
    homeCode: 'BJM',
    lat: QMAPS_HELIPAD_LOCATIONS[0].lat,
    lng: QMAPS_HELIPAD_LOCATIONS[0].lng,
    heading: 0,      // derajat
    altitude: 0,     // 0 (darat) s/d 100 (tinggi) -> otomatis kontrol zoom & pitch
    speed: 0,        // 0 s/d 100
    throttle: 0,     // -1 .. 1 (maju/mundur dari analog)
    steer: 0,        // -1 .. 1 (belok kiri/kanan dari analog)
    climb: 0,        // -1 .. 1 (turun/naik)
    rafId: null,
    lastTs: 0,
    rotorAudioGain: null,
    rotorAudioOsc: null
  };

  // =======================================================================
  // 0. AUDIO SYNTHESIZER (WEB AUDIO API - LEDAKAN, SMG & HELIKOPTER RINGAN)
  // =======================================================================
  function getAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function updateHeliRotorSound(isPlaying) {
    try {
      if (!isPlaying) {
        if (heliState.rotorAudioGain && audioCtx) {
          heliState.rotorAudioGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.12);
        }
        return;
      }
      const ctx = getAudioContext();
      if (!ctx) return;
      if (!heliState.rotorAudioOsc) {
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const masterGain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.value = 52;
        lfo.type = 'sine';
        lfo.frequency.value = 11; // chop baling-baling
        lfoGain.gain.value = 0.045;

        filter.type = 'lowpass';
        filter.frequency.value = 140;

        masterGain.gain.value = 0.0001;
        lfo.connect(lfoGain);
        lfoGain.connect(masterGain.gain);
        osc.connect(filter);
        filter.connect(masterGain);
        masterGain.connect(ctx.destination);

        osc.start();
        lfo.start();
        heliState.rotorAudioOsc = osc;
        heliState.rotorAudioGain = masterGain;
      }
      const targetVol = heliState.landed ? 0.015 : (0.035 + (heliState.speed / 100) * 0.03);
      heliState.rotorAudioGain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.15);
    } catch (_) {}
  }

  function playSmgShotSound() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.14), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.032));
    const noise = ctx.createBufferSource(); noise.buffer = buf;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.setValueAtTime(1400, now);
    const gain = ctx.createGain(); gain.gain.setValueAtTime(0.38, now); gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
    noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination); noise.start(now);
  }

  function playBazookaLaunchSound() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.38);
    oGain.gain.setValueAtTime(0.55, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(oGain); oGain.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.46);

    const dur = 1.6;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
    const noise = ctx.createBufferSource(); noise.buffer = buf;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.linearRampToValueAtTime(1020, now + dur * 0.6);
    filter.frequency.linearRampToValueAtTime(220, now + dur);
    filter.Q.value = 1.6;
    const gain = ctx.createGain(); gain.gain.setValueAtTime(0.32, now); gain.gain.exponentialRampToValueAtTime(0.01, now + dur);
    noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination); noise.start(now);
  }

  function playNuclearBoomSound() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 3.2;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 1.8);
    subGain.gain.setValueAtTime(0.95, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    sub.connect(subGain); subGain.connect(ctx.destination);
    sub.start(now); sub.stop(now + 2.6);

    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 1.15));
    const noise = ctx.createBufferSource(); noise.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + dur);
    const nGain = ctx.createGain(); nGain.gain.setValueAtTime(0.9, now); nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(lp); lp.connect(nGain); nGain.connect(ctx.destination); noise.start(now);
  }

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
    if (z >= 13) return 0.54;
    if (z >= 12) return 0.44;
    if (z >= 11) return 0.36;
    if (z >= 10) return 0.30;
    if (z >= 9)  return 0.25;
    return 0.22;
  }

  function applyZoomScaleCssVars() {
    const mapEl = document.getElementById('gojekLiveMap');
    if (!mapEl || !glMap) return;
    const z = glMap.getZoom();
    const s = computeZoomScale(z);
    const kmScale = Math.max(0.58, Math.min(1.05, s * 1.15));
    mapEl.style.setProperty('--qmaps-zoom-scale', s.toFixed(3));
    mapEl.style.setProperty('--qmaps-km-scale', kmScale.toFixed(3));
    mapEl.classList.toggle('qmaps-zoom-far', z < 11.5);
    mapEl.classList.toggle('qmaps-zoom-very-far', z < 9.0);
  }

  // =======================================================================
  // 1. LOADER MAPLIBRE GL JS & CSS ANIMASI
  // =======================================================================
  function ensureMapLibreLoaded() {
    if (typeof window.maplibregl !== 'undefined' && typeof window.maplibregl.Map === 'function') return Promise.resolve(true);
    if (!document.getElementById('qmaps-maplibre-css')) {
      const link = document.createElement('link');
      link.id = 'qmaps-maplibre-css'; link.rel = 'stylesheet'; link.href = MAPLIBRE_CSS;
      document.head.appendChild(link);
    }
    return new Promise((resolve) => {
      if (document.getElementById('qmaps-maplibre-js')) {
        const chk = setInterval(() => { if (typeof window.maplibregl !== 'undefined') { clearInterval(chk); resolve(true); } }, 60);
        setTimeout(() => { clearInterval(chk); resolve(typeof window.maplibregl !== 'undefined'); }, 6000);
        return;
      }
      const s = document.createElement('script');
      s.id = 'qmaps-maplibre-js'; s.src = MAPLIBRE_JS;
      s.onload = () => resolve(true); s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  function ensureWhOfficeStyles() {
    if (document.getElementById('qmaps-wh-office-style')) return;
    const style = document.createElement('style');
    style.id = 'qmaps-wh-office-style';
    style.textContent = `
      .qmaps-zoom-scalable { transform: scale(var(--qmaps-zoom-scale, 1)); transform-origin: bottom center; will-change: transform; transition: transform 0.12s linear; }
      .qmaps-km-scalable { transform: scale(var(--qmaps-km-scale, 1)); transform-origin: bottom center; will-change: transform; transition: transform 0.12s linear; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-wh-staff-detail { display: none !important; }
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-veh-label,
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-sr-label { display: none !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-node-dot { display: block !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-svg-wrap { display: none !important; }

      @keyframes qmapsSecurityPatrol { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-7px); } 75% { transform: translateX(9px); } }
      @keyframes qmapsGuardWave { 0%,100% { transform: rotate(0deg); } 50% { transform: rotate(-28deg); } }
      @keyframes qmapsStaffWalk { 0%,100% { transform: translateX(0); } 50% { transform: translateX(12px); } }
      @keyframes qmapsKeyFloat { 0%,100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-10px) rotate(4deg); } }
      @keyframes qmapsKeyShadow { 0%,100% { transform: scale(1); opacity: 0.36; } 50% { transform: scale(0.72); opacity: 0.16; } }
      @keyframes qmapsKeyPulseRing { 0% { transform: translate(-50%,-50%) scale(0.5); opacity: 0.9; } 100% { transform: translate(-50%,-50%) scale(2.2); opacity: 0; } }
      @keyframes qmapsRotorSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      @keyframes qmapsScopeLock { 0% { transform: scale(1.4) rotate(-14deg); opacity: 0; } 100% { transform: scale(1) rotate(0); opacity: 1; } }
      @keyframes qmapsShockwave { 0% { transform: translate(-50%,-50%) scale(0.2); opacity: 0.98; border-width: 12px; } 100% { transform: translate(-50%,-50%) scale(4.5); opacity: 0; border-width: 1px; } }
      @keyframes qmapsMushroomStem { 0% { transform: translate(-50%,0) scaleY(0.1) scaleX(0.5); opacity: 0; } 25% { opacity: 0.96; } 100% { transform: translate(-50%,-95px) scaleY(1.2) scaleX(1.05); opacity: 0.12; } }
      @keyframes qmapsMushroomCap { 0% { transform: translate(-50%,-50%) scale(0.15); opacity: 0; } 20% { opacity: 1; } 60% { transform: translate(-50%,-155%) scale(1.3); opacity: 0.96; } 100% { transform: translate(-50%,-205%) scale(1.85); opacity: 0; } }
      @keyframes qmapsFlashBang { 0% { opacity: 0; } 15% { opacity: 0.92; } 100% { opacity: 0; } }
      @keyframes qmapsScreenShake {
        0%,100% { transform: translate(0,0); } 15% { transform: translate(-9px,7px); } 30% { transform: translate(10px,-8px); }
        45% { transform: translate(-7px,-6px); } 60% { transform: translate(8px,5px); } 80% { transform: translate(-4px,3px); }
      }

      .qmaps-security-patrol { animation: qmapsSecurityPatrol 6.4s ease-in-out infinite; }
      .qmaps-guard-arm { animation: qmapsGuardWave 2.2s ease-in-out infinite; transform-origin: 22px 24px; }
      .qmaps-staff-walk { animation: qmapsStaffWalk 5.2s ease-in-out infinite; }
      .qmaps-key-monster-float { animation: qmapsKeyFloat 2.1s ease-in-out infinite; transform-origin: center center; filter: drop-shadow(0 0 10px rgba(250,204,21,0.95)) drop-shadow(0 6px 10px rgba(2,6,23,0.55)); }
      .qmaps-key-monster-shadow { animation: qmapsKeyShadow 2.1s ease-in-out infinite; transform-origin: center center; }
      .qmaps-key-pulse-ring { position: absolute; left: 50%; top: 55%; width: 42px; height: 42px; border-radius: 999px; border: 3px solid #FACC15; pointer-events: none; animation: qmapsKeyPulseRing 1.9s ease-out infinite; }
      .qmaps-key-monster-wrap { display: flex; flex-direction: column; align-items: center; cursor: pointer; pointer-events: auto; transition: opacity 0.8s ease; }
      .qmaps-rotor-main-idle { transform-origin: 60px 58px; animation: qmapsRotorSpin 1.6s linear infinite; }
      .qmaps-rotor-main-fly  { transform-origin: 60px 58px; animation: qmapsRotorSpin 0.16s linear infinite; }
      .qmaps-rotor-tail-spin { transform-origin: 60px 118px; animation: qmapsRotorSpin 0.12s linear infinite; }
      .qmaps-scope-ring-anim { animation: qmapsScopeLock 0.42s cubic-bezier(0.22,1,0.36,1) forwards; }
      .qmaps-screen-shake { animation: qmapsScreenShake 0.85s ease-out; }
    `;
    document.head.appendChild(style);
  }

  // =======================================================================
  // 2. SVG HELIKOPTER 3D (BLACK HAWK UH-60 OLIVE DRAB), WH CREW, MONSTER & KENDARAAN
  // =======================================================================
  function getBlackHawkHeliSvg(w = 96, h = 112, flying = false) {
    const rotorClass = flying ? 'qmaps-rotor-main-fly' : 'qmaps-rotor-main-idle';
    const blurOpacity = flying ? 0.24 : 0.05;
    return `
      <svg viewBox="0 0 120 140" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 ${flying ? 26 : 6}px ${flying ? 18 : 6}px rgba(2,6,23,${flying ? 0.34 : 0.5}));" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bhOlive" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#6B705C"/>
            <stop offset="50%" stop-color="#4A5240"/>
            <stop offset="100%" stop-color="#282E22"/>
          </linearGradient>
          <linearGradient id="bhCanopy" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#0F172A"/>
            <stop offset="65%" stop-color="#1E293B"/>
            <stop offset="100%" stop-color="#38BDF8"/>
          </linearGradient>
        </defs>

        <!-- Ekor Boom & Stabilizer Horizontal -->
        <polygon points="54,78 66,78 63,124 57,124" fill="url(#bhOlive)" stroke="#1C1917" stroke-width="1.2"/>
        <polygon points="40,118 80,118 84,126 36,126" fill="#3F4736" stroke="#1C1917" stroke-width="1.2"/>
        <!-- Baling-baling Ekor (Tail Rotor) -->
        <g class="${flying ? 'qmaps-rotor-tail-spin' : ''}">
          <rect x="50" y="116.5" width="20" height="3" rx="1.5" fill="#1C1917"/>
          <rect x="58.5" y="108" width="3" height="20" rx="1.5" fill="#1C1917"/>
        </g>

        <!-- Sayap Stub / Pylon Senjata Kiri-Kanan -->
        <polygon points="28,60 44,58 44,68 30,70" fill="#3A4132" stroke="#1C1917" stroke-width="1"/>
        <polygon points="92,60 76,58 76,68 90,70" fill="#3A4132" stroke="#1C1917" stroke-width="1"/>
        <!-- Rocket Pod mini di pylon -->
        <circle cx="32" cy="64" r="3" fill="#1C1917" stroke="#A16207" stroke-width="0.9"/>
        <circle cx="88" cy="64" r="3" fill="#1C1917" stroke="#A16207" stroke-width="0.9"/>

        <!-- Badan Utama Black Hawk UH-60 -->
        <path d="M60,22 C74,22 79,36 78,56 C77,74 71,86 60,88 C49,86 43,74 42,56 C41,36 46,22 60,22 Z"
              fill="url(#bhOlive)" stroke="#1C1917" stroke-width="1.6"/>
        <!-- Kaca Kokpit Depan -->
        <path d="M47,30 Q60,22 73,30 L71,44 Q60,39 49,44 Z" fill="url(#bhCanopy)" stroke="#0F172A" stroke-width="1.1"/>
        <!-- Twin Turbine Exhaust Housings -->
        <rect x="47" y="47" width="10" height="24" rx="4" fill="#363C2E" stroke="#1C1917" stroke-width="1"/>
        <rect x="63" y="47" width="10" height="24" rx="4" fill="#363C2E" stroke="#1C1917" stroke-width="1"/>
        <ellipse cx="52" cy="70" rx="3.2" ry="2.2" fill="#0F172A"/>
        <ellipse cx="68" cy="70" rx="3.2" ry="2.2" fill="#0F172A"/>

        <!-- Lampu Navigasi -->
        <circle cx="29" cy="64" r="1.8" fill="#EF4444"/>
        <circle cx="91" cy="64" r="1.8" fill="#22C55E"/>

        <!-- Efek Blur Putaran Baling-baling Utama -->
        <circle cx="60" cy="58" r="52" fill="#0F172A" opacity="${blurOpacity}"/>

        <!-- Baling-baling Utama (4 Blade Berputar) -->
        <g class="${rotorClass}">
          <rect x="57" y="4" width="6" height="108" rx="3" fill="#27272A" stroke="#09090B" stroke-width="0.8"/>
          <rect x="57.5" y="6" width="5" height="9" rx="1" fill="#FACC15" opacity="0.85"/>
          <rect x="57.5" y="101" width="5" height="9" rx="1" fill="#FACC15" opacity="0.85"/>
          <rect x="6" y="55" width="108" height="6" rx="3" fill="#27272A" stroke="#09090B" stroke-width="0.8"/>
          <rect x="8" y="55.5" width="9" height="5" rx="1" fill="#FACC15" opacity="0.85"/>
          <rect x="103" y="55.5" width="9" height="5" rx="1" fill="#FACC15" opacity="0.85"/>
          <!-- Hub Tengah -->
          <circle cx="60" cy="58" r="6.5" fill="#18181B" stroke="#71717A" stroke-width="1.4"/>
          <circle cx="60" cy="58" r="2.2" fill="#D4D4D8"/>
        </g>
      </svg>
    `;
  }

  function getWhPlazaCrewSvg() {
    return `
      <svg viewBox="0 0 74 44" width="60" height="36" style="width:60px;height:36px;display:block;overflow:visible;filter:drop-shadow(0 3px 3px rgba(2,6,23,0.38));" xmlns="http://www.w3.org/2000/svg">
        <g class="qmaps-staff-walk">
          <ellipse cx="14" cy="39" rx="5" ry="1.8" fill="#020617" opacity="0.32"/>
          <rect x="11" y="30" width="2.8" height="8" rx="0.5" fill="#334155"/>
          <rect x="14.2" y="30" width="2.8" height="8" rx="0.5" fill="#334155"/>
          <rect x="9.8" y="21" width="8.4" height="9.2" rx="1" fill="#0284C7" stroke="#0C4A6E" stroke-width="0.7"/>
          <rect x="11" y="14.5" width="6" height="6" rx="1" fill="#FDE68A" stroke="#78350F" stroke-width="0.6"/>
        </g>
        <rect x="53" y="20" width="15" height="20" rx="1.2" fill="#1E293B" stroke="#0F172A" stroke-width="1"/>
        <rect x="55.5" y="22.5" width="10" height="7.5" rx="0.6" fill="#FEF08A"/>
        <rect x="50.5" y="17.5" width="20" height="3.2" rx="0.6" fill="#0284C7"/>
        <g class="qmaps-security-patrol">
          <ellipse cx="36" cy="39.5" rx="6.5" ry="2.2" fill="#020617" opacity="0.38"/>
          <rect x="31.5" y="30" width="3.8" height="9" rx="0.6" fill="#0F172A"/>
          <rect x="36.5" y="30" width="3.8" height="9" rx="0.6" fill="#0F172A"/>
          <rect x="30" y="19.5" width="12" height="11" rx="1.2" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.9"/>
          <rect x="36.5" y="22.5" width="2.6" height="2.6" rx="0.4" fill="#FACC15"/>
          <rect x="30" y="28.5" width="12" height="1.8" fill="#0F172A"/>
          <rect x="26.2" y="20" width="3.4" height="8.5" rx="0.7" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.7"/>
          <rect x="42.4" y="20" width="3.4" height="8.5" rx="0.7" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.7" class="qmaps-guard-arm"/>
          <rect x="31.5" y="11" width="9" height="8.2" rx="1.2" fill="#FDE68A" stroke="#78350F" stroke-width="0.7"/>
          <circle cx="34.2" cy="14.5" r="0.9" fill="#0F172A"/><circle cx="37.8" cy="14.5" r="0.9" fill="#0F172A"/>
          <path d="M34 16.8 Q36 18 38 16.8" fill="none" stroke="#78350F" stroke-width="0.8" stroke-linecap="round"/>
          <rect x="30.2" y="8" width="11.6" height="3.6" rx="0.8" fill="#0F172A"/>
          <rect x="29" y="10.6" width="14" height="1.4" rx="0.5" fill="#1E3A8A"/>
          <circle cx="36" cy="9.7" r="1" fill="#FACC15"/>
        </g>
      </svg>
    `;
  }

  function getGoldenKeyMonsterSvg(w = 48, h = 74) {
    return `
      <svg viewBox="0 0 100 160" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="kmGoldFace" cx="45%" cy="38%" r="58%">
            <stop offset="0%" stop-color="#FEF08A"/><stop offset="40%" stop-color="#FACC15"/><stop offset="78%" stop-color="#CA8A04"/><stop offset="100%" stop-color="#713F12"/>
          </radialGradient>
          <linearGradient id="kmGoldShaft" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#A16207"/><stop offset="30%" stop-color="#FEF9C3"/><stop offset="55%" stop-color="#EAB308"/><stop offset="85%" stop-color="#CA8A04"/><stop offset="100%" stop-color="#713F12"/>
          </linearGradient>
        </defs>
        <path d="M31 24 C31 9, 69 9, 69 24 L69 32 L31 32 Z" fill="url(#kmGoldFace)" stroke="#713F12" stroke-width="2.4"/>
        <ellipse cx="50" cy="21" rx="10" ry="7.5" fill="#0F172A" opacity="0.22" stroke="#713F12" stroke-width="2.2"/>
        <path d="M40 84 L60 84 L60 98 L65 101 L60 107 L68 112 L61 119 L67 125 L59 132 L64 139 L50 153 L40 142 L40 84 Z" fill="url(#kmGoldShaft)" stroke="#713F12" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M32 76 Q36 86 42 84 L58 84 Q64 86 68 76 Z" fill="url(#kmGoldShaft)" stroke="#713F12" stroke-width="2"/>
        <path d="M50 28 C76 28, 86 46, 84 62 C82 77, 68 85, 50 85 C32 85, 18 77, 16 62 C14 46, 24 28, 50 28 Z" fill="url(#kmGoldFace)" stroke="#713F12" stroke-width="2.6"/>
        <ellipse cx="38" cy="49.5" rx="7.2" ry="4.2" fill="#FEF9C3" stroke="#713F12" stroke-width="1.6"/><circle cx="38" cy="50" r="2.7" fill="#1C1917"/>
        <ellipse cx="62" cy="49.5" rx="7.2" ry="4.2" fill="#FEF9C3" stroke="#713F12" stroke-width="1.6"/><circle cx="62" cy="50" r="2.7" fill="#1C1917"/>
        <path d="M46 50 L43 58 Q50 61.5 57 58 L54 50" fill="none" stroke="#854D0E" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M31 69 Q50 61.5 69 69 Q50 74.5 31 69 Z" fill="#EAB308" stroke="#713F12" stroke-width="1.8"/>
      </svg>
    `;
  }

  window.getGoCarVan3DSvg = function (w = 56, h = 64) {
    return `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 8px 8px rgba(2,6,23,0.45));" xmlns="http://www.w3.org/2000/svg"><ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.32"/><rect x="21" y="72" width="13" height="22" rx="5" fill="#0F172A"/><rect x="76" y="72" width="13" height="22" rx="5" fill="#0F172A"/><path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F1F5F9" stroke="#64748B" stroke-width="2"/><path d="M30 27 Q55 21 80 27 L82 48 Q55 44 28 48 Z" fill="#0284C7" stroke="#0F172A" stroke-width="1.5"/><text x="55" y="60" text-anchor="middle" fill="#0369A1" font-family="system-ui,sans-serif" font-weight="900" font-size="9.5">ESSE</text><rect x="23" y="62" width="16" height="8" rx="3.5" fill="#EF4444"/><rect x="71" y="62" width="16" height="8" rx="3.5" fill="#EF4444"/></svg>`;
  };

  window.getPoliceCar3DSvg = function (w = 54, h = 62) {
    return `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 8px 8px rgba(2,6,23,0.45));" xmlns="http://www.w3.org/2000/svg"><ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.34"/><path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F8FAFC" stroke="#1E293B" stroke-width="2"/><rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/><rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/><rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/><path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="#1E293B"/><text x="55" y="76" text-anchor="middle" fill="#F8FAFC" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5">POLICE</text></svg>`;
  };

  window.getGoRideMotor3DSvg = function (w = 46, h = 56) {
    return `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 7px 6px rgba(2,6,23,0.42));" xmlns="http://www.w3.org/2000/svg"><ellipse cx="46" cy="92" rx="20" ry="10" fill="#020617" opacity="0.32"/><rect x="39" y="62" width="14" height="28" rx="6" fill="#0F172A"/><path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#0284C7" stroke="#082F49" stroke-width="1.8"/><circle cx="46" cy="34" r="15" fill="#38BDF8" stroke="#0C4A6E" stroke-width="2"/></svg>`;
  };

  window.getRedMotor3DSvg = function (w = 34, h = 42) {
    return `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><circle cx="46" cy="34" r="15" fill="#EF4444" stroke="#7F1D1D" stroke-width="2"/><path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.8"/></svg>`;
  };

  window.getRedVan3DSvg = function (w = 38, h = 44) {
    return `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="2"/><text x="55" y="72" text-anchor="middle" fill="#FEE2E2" font-family="system-ui,sans-serif" font-weight="900" font-size="14">OFF</text></svg>`;
  };

  // =======================================================================
  // 3. HELPER GEOMETRI, JARAK & BEARING
  // =======================================================================
  window.calcDistanceMeters = function (lat1, lon1, lat2, lon2) {
    if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return null;
    const R = 6371000, toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  window.calcBearingDegrees = function (lat1, lon1, lat2, lon2) {
    const toRad = d => (d * Math.PI) / 180, toDeg = r => (r * 180) / Math.PI;
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  };

  window.formatDistanceText = function (m) {
    if (m === null || isNaN(m)) return 'Koordinat belum diisi';
    return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(2).replace('.', ',')} km`;
  };

  window.formatTravelEstimate = function (m) {
    if (m === null || isNaN(m)) return 'Jarak tidak tersedia';
    const roadM = Math.round(m * 1.25);
    const dStr = roadM < 1000 ? `${roadM} m` : `${(roadM / 1000).toFixed(1).replace('.', ',')} km`;
    const mins = Math.max(1, Math.round((roadM / 1000) / 40 * 60));
    return `${dStr} • ±${mins < 60 ? `${mins} mnt` : `${Math.floor(mins / 60)} jam ${mins % 60} mnt`}`;
  };

  function parseLatlongCust(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || s === '-') return null;
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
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

  function rectPoly(lng, lat, halfW, halfH) {
    return [[[lng - halfW, lat - halfH], [lng + halfW, lat - halfH], [lng + halfW, lat + halfH], [lng - halfW, lat + halfH], [lng - halfW, lat - halfH]]];
  }

  // =======================================================================
  // 4. TOMBOL 3D / 2D & HELIKOPTER CONTROL HUD (ANALOG + ALTITUDE/ZOOM)
  // =======================================================================
  window.setMap3DNavigationTilt = function (enable) {
    is3dNavActive = Boolean(enable);
    const btn = document.getElementById('qmapsToggle3dBtn');
    if (btn) {
      btn.textContent = is3dNavActive ? '3D ON' : '2D';
      btn.style.background = is3dNavActive ? '#4F46E5' : 'rgba(15,23,42,0.72)';
    }
    if (glMap) {
      glMap.easeTo({ pitch: is3dNavActive ? 60 : 0, bearing: is3dNavActive ? (state.heading || 0) : 0, zoom: is3dNavActive ? Math.max(glMap.getZoom(), 16.5) : glMap.getZoom(), duration: 600 });
    }
  };

  function ensureFloatingMapButtons() {
    const mapBox = document.getElementById('mapContainerBox');
    if (!mapBox) return;

    if (!document.getElementById('qmapsToggle3dBtn')) {
      const btn = document.createElement('button');
      btn.id = 'qmapsToggle3dBtn'; btn.type = 'button';
      btn.textContent = is3dNavActive ? '3D ON' : '2D';
      btn.style.cssText = 'position:absolute;right:12px;bottom:64px;z-index:45;height:32px;padding:0 11px;border-radius:8px;background:#4F46E5;border:1px solid rgba(255,255,255,0.35);color:#fff;font-size:10px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.32);';
      btn.onclick = () => window.setMap3DNavigationTilt(!is3dNavActive);
      mapBox.appendChild(btn);
    }

    if (!document.getElementById('qmapsHeliQuickBtn')) {
      const hBtn = document.createElement('button');
      hBtn.id = 'qmapsHeliQuickBtn'; hBtn.type = 'button';
      hBtn.textContent = '🚁 HELI';
      hBtn.title = 'Naik / Terbangkan Helikopter Black Hawk';
      hBtn.style.cssText = 'position:absolute;right:12px;bottom:104px;z-index:45;height:32px;padding:0 11px;border-radius:8px;background:#3F6212;border:1px solid #FACC15;color:#FEF08A;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.36);';
      hBtn.onclick = () => window.toggleHelicopterPilotMode();
      mapBox.appendChild(hBtn);
    }
  }

  function buildHeliHud() {
    if (document.getElementById('qmapsHeliHud')) return;
    const mapBox = document.getElementById('mapContainerBox') || document.body;
    const hud = document.createElement('div');
    hud.id = 'qmapsHeliHud';
    hud.style.cssText = `
      position:absolute;inset:0;pointer-events:none;z-index:55;display:none;
    `;
    hud.innerHTML = `
      <!-- Panel Telemetri Atas -->
      <div style="position:absolute;top:12px;left:50%;transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:999px;background:rgba(15,23,42,0.88);border:1.5px solid #FACC15;color:#F8FAFC;font-family:monospace;font-size:10.5px;font-weight:800;box-shadow:0 8px 20px rgba(0,0,0,0.45);">
        <span>🚁 UH-60</span>
        <span id="qmapsHeliAltText" style="color:#38BDF8;">ALT: 0m</span>
        <span id="qmapsHeliSpdText" style="color:#FDE047;">SPD: 0%</span>
        <button type="button" onclick="window.landAtNearestHelipad()" style="padding:2px 8px;border-radius:6px;border:none;background:#0284C7;color:#fff;font-size:9.5px;font-weight:800;cursor:pointer;">🛬 LAND WH</button>
        <button type="button" onclick="window.toggleHelicopterPilotMode(false)" style="padding:2px 8px;border-radius:6px;border:none;background:#EF4444;color:#fff;font-size:9.5px;font-weight:800;cursor:pointer;">✕</button>
      </div>

      <!-- Analog Joystick Kiri (Maju/Mundur/Belok Kiri-Kanan) -->
      <div id="qmapsHeliJoystickBase" style="position:absolute;left:56px;bottom:24px;width:112px;height:112px;border-radius:999px;background:rgba(15,23,42,0.72);border:2px solid rgba(250,204,21,0.75);pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 18px rgba(0,0,0,0.55);">
        <div id="qmapsHeliJoystickKnob" style="width:46px;height:46px;border-radius:999px;background:radial-gradient(circle at 35% 35%,#FDE047,#B45309);border:2px solid #FEF9C3;box-shadow:0 4px 12px rgba(0,0,0,0.5);cursor:grab;"></div>
        <span style="position:absolute;top:4px;font-size:8px;color:#CBD5E1;font-weight:900;">MAJU</span>
        <span style="position:absolute;bottom:4px;font-size:8px;color:#CBD5E1;font-weight:900;">MUNDUR</span>
        <span style="position:absolute;left:6px;font-size:9px;color:#CBD5E1;font-weight:900;">↺</span>
        <span style="position:absolute;right:6px;font-size:9px;color:#CBD5E1;font-weight:900;">↻</span>
      </div>

      <!-- Kontrol Kanan: Naik/Turun (Auto Zoom Out/In) + Kecepatan + Tembak Bazoka -->
      <div style="position:absolute;right:18px;bottom:148px;pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:6px;">
        <button type="button" id="qmapsHeliUpBtn"
          style="width:74px;padding:7px 0;border-radius:10px;border:1.5px solid #38BDF8;background:rgba(2,132,199,0.9);color:#fff;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.4);">
          ⬆ NAIK
        </button>
        <button type="button" id="qmapsHeliDownBtn"
          style="width:74px;padding:7px 0;border-radius:10px;border:1.5px solid #94A3B8;background:rgba(30,41,59,0.9);color:#fff;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.4);">
          ⬇ TURUN
        </button>
        <div style="display:flex;flex-direction:column;align-items:center;padding:4px 8px;border-radius:10px;background:rgba(15,23,42,0.82);border:1px solid rgba(255,255,255,0.22);">
          <span style="font-size:8px;color:#FDE047;font-weight:900;">THROTTLE</span>
          <input id="qmapsHeliThrottleRange" type="range" min="0" max="100" value="35"
            style="width:66px;accent-color:#FACC15;cursor:pointer;"/>
        </div>
        <button type="button" onclick="window.fireFromHelicopter('bazooka')"
          style="width:82px;padding:8px 0;border-radius:999px;border:2px solid #FEF08A;background:linear-gradient(135deg,#DC2626,#7F1D1D);color:#fff;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 0 16px rgba(239,68,68,0.7);">
          ☢️ BAZOKA
        </button>
      </div>
    `;
    mapBox.appendChild(hud);

    // Logika Drag Analog Joystick
    const base = document.getElementById('qmapsHeliJoystickBase');
    const knob = document.getElementById('qmapsHeliJoystickKnob');
    let dragging = false;
    const maxR = 36;

    const updateStick = (clientX, clientY) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      heliState.steer = dx / maxR;      // -1 kiri .. +1 kanan
      heliState.throttle = -dy / maxR;  // +1 maju .. -1 mundur
    };
    const resetStick = () => {
      dragging = false;
      knob.style.transform = 'translate(0px, 0px)';
      heliState.steer = 0;
      heliState.throttle = 0;
    };

    base.addEventListener('pointerdown', (e) => { dragging = true; base.setPointerCapture(e.pointerId); updateStick(e.clientX, e.clientY); });
    base.addEventListener('pointermove', (e) => { if (dragging) updateStick(e.clientX, e.clientY); });
    base.addEventListener('pointerup', resetStick);
    base.addEventListener('pointercancel', resetStick);

    // Tombol Naik / Turun (Hold atau Klik)
    const upBtn = document.getElementById('qmapsHeliUpBtn');
    const dnBtn = document.getElementById('qmapsHeliDownBtn');
    upBtn.addEventListener('pointerdown', () => { heliState.climb = 1; });
    upBtn.addEventListener('pointerup',   () => { heliState.climb = 0; });
    upBtn.addEventListener('pointerleave',() => { heliState.climb = 0; });
    dnBtn.addEventListener('pointerdown', () => { heliState.climb = -1; });
    dnBtn.addEventListener('pointerup',   () => { heliState.climb = 0; });
    dnBtn.addEventListener('pointerleave',() => { heliState.climb = 0; });
  }

  function startHeliPhysicsLoop() {
    if (heliState.rafId) return;
    heliState.lastTs = performance.now();
    const tick = (now) => {
      if (!heliState.active || !glMap) { heliState.rafId = null; return; }
      const dt = Math.min(0.08, (now - heliState.lastTs) / 1000);
      heliState.lastTs = now;

      // Naik / Turun otomatis mengatur zoom peta (naik = zoom out, turun = zoom in)
      if (heliState.climb !== 0) {
        heliState.altitude = Math.max(0, Math.min(100, heliState.altitude + heliState.climb * 45 * dt));
        heliState.landed = heliState.altitude <= 2;
      }

      // Kecepatan dari slider throttle
      const sliderVal = Number(document.getElementById('qmapsHeliThrottleRange')?.value || 35);
      const speedFactor = (0.3 + sliderVal / 100 * 1.9);

      // Belok kiri/kanan
      if (Math.abs(heliState.steer) > 0.08) {
        heliState.heading = (heliState.heading + heliState.steer * 95 * dt + 360) % 360;
      }

      // Maju/mundur jika sudah mengudara
      let moveSpd = 0;
      if (Math.abs(heliState.throttle) > 0.08 && !heliState.landed) {
        const rad = (heliState.heading * Math.PI) / 180;
        const stepDeg = 0.00055 * speedFactor * heliState.throttle * dt;
        heliState.lng += Math.sin(rad) * stepDeg;
        heliState.lat += Math.cos(rad) * stepDeg;
        moveSpd = Math.round(Math.abs(heliState.throttle) * sliderVal);
      }
      heliState.speed = moveSpd;

      // Update posisi marker helikopter
      if (heliMarker) heliMarker.setLngLat([heliState.lng, heliState.lat]);
      const altEl = document.getElementById('qmapsHeliAltText');
      const spdEl = document.getElementById('qmapsHeliSpdText');
      if (altEl) altEl.textContent = `ALT: ${Math.round(heliState.altitude * 4)}m`;
      if (spdEl) spdEl.textContent = `SPD: ${heliState.speed}%`;

      // Auto-camera: tinggi (altitude=100) -> zoom 12.2, rendah (altitude=0) -> zoom 17.6
      const targetZoom = 17.6 - (heliState.altitude / 100) * 5.4;
      const targetPitch = Math.max(25, 62 - (heliState.altitude / 100) * 32);
      glMap.jumpTo({
        center: [heliState.lng, heliState.lat],
        zoom: targetZoom,
        pitch: targetPitch,
        bearing: heliState.heading
      });

      updateHeliRotorSound(true);
      heliState.rafId = requestAnimationFrame(tick);
    };
    heliState.rafId = requestAnimationFrame(tick);
  }

  window.toggleHelicopterPilotMode = function (forceState) {
    if (!glMap) return;
    buildHeliHud();
    const next = typeof forceState === 'boolean' ? forceState : !heliState.active;
    heliState.active = next;
    isFollowDeviceMode = !next;

    const hud = document.getElementById('qmapsHeliHud');
    const qBtn = document.getElementById('qmapsHeliQuickBtn');
    if (hud) hud.style.display = next ? 'block' : 'none';
    if (qBtn) qBtn.style.background = next ? '#DC2626' : '#3F6212';

    if (next) {
      getAudioContext();
      if (heliState.altitude < 18) { heliState.altitude = 24; heliState.landed = false; }
      refreshHelicopterSvg();
      startHeliPhysicsLoop();
      if (typeof showToast === 'function') showToast('🚁 Mode Pilot Black Hawk aktif! Gunakan Analog & Naik/Turun.', 'success');
    } else {
      updateHeliRotorSound(false);
      refreshHelicopterSvg();
      if (heliState.rafId) { cancelAnimationFrame(heliState.rafId); heliState.rafId = null; }
    }
  };

  window.landAtNearestHelipad = function () {
    let best = QMAPS_HELIPAD_LOCATIONS[0];
    let minD = Infinity;
    QMAPS_HELIPAD_LOCATIONS.forEach(hp => {
      const d = window.calcDistanceMeters(heliState.lat, heliState.lng, hp.lat, hp.lng) || 0;
      if (d < minD) { minD = d; best = hp; }
    });
    heliState.lat = best.lat;
    heliState.lng = best.lng;
    heliState.altitude = 0;
    heliState.landed = true;
    heliState.speed = 0;
    heliState.homeCode = best.code;
    if (heliMarker) heliMarker.setLngLat([best.lng, best.lat]);
    refreshHelicopterSvg();
    updateHeliRotorSound(false);
    if (glMap) glMap.easeTo({ center: [best.lng, best.lat], zoom: 17.5, pitch: 58, duration: 850 });
    if (typeof showToast === 'function') showToast(`🛬 Helikopter mendarat di ${best.name}`, 'success');
  };

  function refreshHelicopterSvg() {
    if (!heliEl) return;
    heliEl.innerHTML = `
      <div class="qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;">
        <div style="margin-bottom:2px;padding:1.5px 7px;border-radius:999px;background:rgba(15,23,42,0.88);color:#FDE047;font-size:8px;font-weight:900;border:1px solid #FACC15;white-space:nowrap;">
          ${heliState.active && !heliState.landed ? '🚁 FLYING' : '🚁 KLIK TERBANG'}
        </div>
        ${getBlackHawkHeliSvg(92, 108, !heliState.landed)}
      </div>
    `;
  }

  function renderHelicopterMarker() {
    if (!glMap) return;
    ensureWhOfficeStyles();
    if (!heliMarker) {
      heliEl = document.createElement('div');
      heliEl.style.cssText = 'cursor:pointer;pointer-events:auto;display:flex;flex-direction:column;align-items:center;';
      heliEl.title = 'Klik untuk Terbangkan Helikopter Black Hawk!';
      heliEl.addEventListener('click', (e) => {
        e.stopPropagation();
        window.toggleHelicopterPilotMode(true);
      });
      refreshHelicopterSvg();
      heliMarker = new window.maplibregl.Marker({ element: heliEl, anchor: 'center' })
        .setLngLat([heliState.lng, heliState.lat])
        .addTo(glMap);
    } else {
      heliMarker.setLngLat([heliState.lng, heliState.lat]);
      refreshHelicopterSvg();
    }
  }

  // =======================================================================
  // 5. GEOJSON GEDUNG KANTOR WH 3 LANTAI, HELIPAD & OUTLET 3D
  // =======================================================================
  function ensureHelipadBadgeImage() {
    if (!glMap || glMap.hasImage('qmaps-helipad-h')) return;
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#334155';
    ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#FACC15'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(64, 64, 48, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(42, 34, 12, 60);
    ctx.fillRect(74, 34, 12, 60);
    ctx.fillRect(42, 58, 44, 12);
    const imgData = ctx.getImageData(0, 0, 128, 128);
    glMap.addImage('qmaps-helipad-h', { width: 128, height: 128, data: new Uint8Array(imgData.data.buffer) });
  }

  function buildHelipadsGeoJson() {
    const features = [];
    QMAPS_HELIPAD_LOCATIONS.forEach(hp => {
      // Landasan Beton Helipad
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: rectPoly(hp.lng, hp.lat, 0.00024, 0.00024) },
        properties: { color: '#334155', base: 0, height: 1.2, name: hp.name }
      });
      // Menara Kontrol Mini di sudut helipad
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: rectPoly(hp.lng + 0.00022, hp.lat + 0.00018, 0.00004, 0.00004) },
        properties: { color: '#0F172A', base: 1.2, height: 11, name: hp.name }
      });
    });
    return { type: 'FeatureCollection', features };
  }

  function buildHelipadPointsGeoJson() {
    return {
      type: 'FeatureCollection',
      features: QMAPS_HELIPAD_LOCATIONS.map(hp => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [hp.lng, hp.lat] },
        properties: { code: hp.code, label: hp.label, name: hp.name }
      }))
    };
  }

  function buildWh3DBuildingsGeoJson() {
    const features = [];
    QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const lng = wh.lng, lat = wh.lat;
      const props = { code: wh.code, name: wh.name, lat, lng };
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.00024, 0.00019) }, properties: { ...props, color: '#E2E8F0', base: 0, height: 0.8 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.00016, 0.00012) }, properties: { ...props, color: '#F8FAFC', base: 0.8, height: 8 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.000165, 0.000125) }, properties: { ...props, color: '#0284C7', base: 8, height: 10.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.000155, 0.000115) }, properties: { ...props, color: '#F1F5F9', base: 10.5, height: 18 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.00016, 0.00012) }, properties: { ...props, color: '#38BDF8', base: 18, height: 20.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.00015, 0.00011) }, properties: { ...props, color: '#E2E8F0', base: 20.5, height: 28 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.00016, 0.00012) }, properties: { ...props, color: '#0F172A', base: 28, height: 30.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(lng, lat, 0.00006, 0.00005) }, properties: { ...props, color: '#334155', base: 30.5, height: 35 } });
    });
    return { type: 'FeatureCollection', features };
  }

  function buildWhPointsGeoJson() {
    return {
      type: 'FeatureCollection',
      features: QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({
        type: 'Feature', geometry: { type: 'Point', coordinates: [wh.lng, wh.lat] },
        properties: { code: wh.code, name: wh.name, label: `${wh.code} • WH`, lat: wh.lat, lng: wh.lng }
      }))
    };
  }

  function getFastSideOffsetCoord(lng, lat, seedStr = '', stepDeg = 0.00016) {
    let hash = 0; const s = String(seedStr || '');
    for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
    const angle = ((Math.abs(hash) % 4) * 90 + 45) * (Math.PI / 180);
    return { lng: lng + Math.cos(angle) * stepDeg, lat: lat + Math.sin(angle) * stepDeg };
  }

  function resolveNonOverlappingCoord(lng, lat, seedStr, occupied) {
    const isFree = (cLng, cLat) => {
      for (const w of QMAPS_WAREHOUSE_LOCATIONS) if (Math.hypot(cLng - w.lng, cLat - w.lat) < 0.00046) return false;
      for (const h of QMAPS_HELIPAD_LOCATIONS)   if (Math.hypot(cLng - h.lng, cLat - h.lat) < 0.00042) return false;
      for (const o of occupied)                  if (Math.hypot(cLng - o.lng, cLat - o.lat) < 0.00018) return false;
      return true;
    };
    const cand = getFastSideOffsetCoord(lng, lat, seedStr, 0.00014);
    if (isFree(cand.lng, cand.lat)) return cand;
    const angles = [0, 60, 120, 180, 240, 300, 30, 90, 150, 210, 270, 330];
    for (const r of [0.00024, 0.00038, 0.00054]) {
      for (const deg of angles) {
        const rad = (deg * Math.PI) / 180;
        const cLng = lng + Math.cos(rad) * r, cLat = lat + Math.sin(rad) * r;
        if (isFree(cLng, cLat)) return { lng: cLng, lat: cLat };
      }
    }
    return cand;
  }

  function ensureKppPlanBadgeImage() {
    if (!glMap || glMap.hasImage('kpp-plan-badge')) return;
    const canvas = document.createElement('canvas'); canvas.width = 96; canvas.height = 42;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#064E3B'; ctx.fillRect(45, 30, 6, 12);
    ctx.fillStyle = '#059669'; ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(4, 3, 88, 28, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('KPP', 48, 17.5);
    const imgData = ctx.getImageData(0, 0, 96, 42);
    glMap.addImage('kpp-plan-badge', { width: 96, height: 42, data: new Uint8Array(imgData.data.buffer) });
  }

  function resolveOutletPalette(o) {
    const isKpp = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
    const isTarget = Boolean(state.selectedTargetOutletId && String(state.selectedTargetOutletId) === String(o.id));
    if (isTarget) return { isKpp, isTarget: true, dot: '#0284C7', wall: '#F0F9FF', roof1: '#0369A1', roof2: '#0284C7', roof3: '#38BDF8', wallH: 10 };
    if (isKpp || o.status === 'Sukses') return { isKpp, isTarget: false, dot: '#10B981', wall: '#F8FAFC', roof1: '#047857', roof2: '#059669', roof3: '#34D399', wallH: 8.5 };
    if (o.status === 'Pending') return { isKpp, isTarget: false, dot: '#F59E0B', wall: '#FFFBEB', roof1: '#B45309', roof2: '#D97706', roof3: '#FBBF24', wallH: 7.5 };
    return { isKpp, isTarget: false, dot: '#EF4444', wall: '#FFFFFF', roof1: '#991B1B', roof2: '#DC2626', roof3: '#F87171', wallH: 7 };
  }

  function buildOutletsPointGeoJson() {
    const features = [];
    (state.outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      const pal = resolveOutletPalette(o);
      if (currentOutletSubFilter === 'KPP' && !pal.isKpp) return;
      if (currentOutletSubFilter === 'NON_KPP' && pal.isKpp) return;
      const rawLng = Number(o.lng), rawLat = Number(o.lat);
      const side = getFastSideOffsetCoord(rawLng, rawLat, o.id, 0.00014);
      const idStr = String(o.id || '').trim(), nameStr = String(o.name || o.company || '-').trim();
      features.push({
        type: 'Feature', geometry: { type: 'Point', coordinates: [side.lng, side.lat] },
        properties: { id: idStr, name: nameStr, labelText: nameStr !== idStr ? `${idStr}\n${nameStr}` : idStr, reg: String(o.reg || '-'), status: String(o.status || '-'), color: pal.dot, isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0, lat: rawLat, lng: rawLng }
      });
    });
    return { type: 'FeatureCollection', features };
  }

  function buildOutlets3DBuildingsGeoJson() {
    const features = [];
    if (!glMap || glMap.getZoom() < 13.8) return { type: 'FeatureCollection', features };
    const bounds = glMap.getBounds();
    const padLng = Math.max(0.004, (bounds.getEast() - bounds.getWest()) * 0.18);
    const padLat = Math.max(0.004, (bounds.getNorth() - bounds.getSouth()) * 0.18);
    const minLng = bounds.getWest() - padLng, maxLng = bounds.getEast() + padLng;
    const minLat = bounds.getSouth() - padLat, maxLat = bounds.getNorth() + padLat;
    const occupied = [];
    for (let i = 0; i < (state.outlets || []).length; i++) {
      if (occupied.length >= 180) break;
      const o = state.outlets[i];
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) continue;
      const rawLng = Number(o.lng), rawLat = Number(o.lat);
      if (rawLng < minLng || rawLng > maxLng || rawLat < minLat || rawLat > maxLat) continue;
      const pal = resolveOutletPalette(o);
      if (currentOutletSubFilter === 'KPP' && !pal.isKpp) return;
      if (currentOutletSubFilter === 'NON_KPP' && pal.isKpp) continue;
      const pos = resolveNonOverlappingCoord(rawLng, rawLat, o.id, occupied);
      occupied.push(pos);
      const baseH = pal.wallH;
      const baseProps = { id: String(o.id || '').trim(), name: String(o.name || o.company || '-').trim(), reg: String(o.reg || '-'), status: String(o.status || '-'), isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0, lat: rawLat, lng: rawLng };
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(pos.lng, pos.lat, 0.000042, 0.000034) }, properties: { ...baseProps, color: pal.wall, base: 0, height: baseH } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(pos.lng, pos.lat, 0.000054, 0.000044) }, properties: { ...baseProps, color: pal.roof1, base: baseH, height: baseH + 1.4 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(pos.lng, pos.lat, 0.000036, 0.000028) }, properties: { ...baseProps, color: pal.roof2, base: baseH + 1.4, height: baseH + 3.0 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rectPoly(pos.lng, pos.lat, 0.000020, 0.000014) }, properties: { ...baseProps, color: pal.roof3, base: baseH + 3.0, height: baseH + 4.2 } });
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
    const lat = Number(p.lat), lng = Number(p.lng);
    const distMeters = (state.lat !== null && state.lng !== null) ? window.calcDistanceMeters(state.lat, state.lng, lat, lng) : null;
    const distInfo = distMeters !== null ? `<br><span style="color:#0369A1;font-weight:700;">📏 ${window.formatTravelEstimate(distMeters)}</span>` : '';
    const kppTag = Number(p.isKpp) === 1 ? `<span style="display:inline-block;margin-left:4px;padding:1px 6px;border-radius:999px;background:#059669;color:#fff;font-size:9px;font-weight:900;">KPP</span>` : '';
    new window.maplibregl.Popup({ offset: 18 }).setLngLat([lng, lat]).setHTML(`
      <div style="font-family:sans-serif;min-width:180px;line-height:1.4;color:#0F172A;">
        <b>${p.id} • ${p.name}</b>${kppTag}<br>
        <span style="font-size:10px;color:#475569;">REG: <b>${p.reg}</b> • Status: ${p.status}</span>${distInfo}
        <div style="margin-top:8px;">
          <button type="button" onclick="window.goToSelectedOutlet('${safeId}')" style="width:100%;padding:6px 10px;border:none;border-radius:6px;background:#4F46E5;color:#fff;font-size:10.5px;font-weight:800;cursor:pointer;">🧭 Direct Rute (3D Live GPS)</button>
        </div>
      </div>`).addTo(glMap);
    if (state.lat !== null && state.lng !== null) {
      state.selectedTargetOutletId = String(p.id);
      window.renderOutletsOnMap();
      window.drawRouteToTargetOutlet(state.lat, state.lng);
    }
  }

  function ensureDataLayers() {
    if (!glMap) return;
    ensureKppPlanBadgeImage();
    ensureHelipadBadgeImage();

    try {
      const styleLayers = (glMap.getStyle() && glMap.getStyle().layers) || [];
      if (!styleLayers.some(l => l.id === 'qmaps-3d-buildings') && glMap.getSource('openmaptiles')) {
        const labelId = styleLayers.find(l => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
        glMap.addLayer({ id: 'qmaps-3d-buildings', source: 'openmaptiles', 'source-layer': 'building', type: 'fill-extrusion', minzoom: 14.5, paint: { 'fill-extrusion-color': '#CBD5E1', 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['coalesce', ['get', 'render_height'], 10]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.42 } }, labelId);
      }
    } catch (_) {}

    if (!glMap.getSource('qmaps-route-src')) glMap.addSource('qmaps-route-src', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    if (!glMap.getLayer('qmaps-route-outline')) glMap.addLayer({ id: 'qmaps-route-outline', type: 'line', source: 'qmaps-route-src', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#1E1B4B', 'line-width': 11, 'line-opacity': 0.78 } });
    if (!glMap.getLayer('qmaps-route-line')) glMap.addLayer({ id: 'qmaps-route-line', type: 'line', source: 'qmaps-route-src', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#06B6D4', 'line-width': 6.5, 'line-opacity': 0.98 } });

    // Helipad Khusus (Dekat Kantor WH)
    if (!glMap.getSource('qmaps-helipads-3d-src')) glMap.addSource('qmaps-helipads-3d-src', { type: 'geojson', data: buildHelipadsGeoJson() });
    if (!glMap.getLayer('qmaps-helipads-3d-layer')) glMap.addLayer({ id: 'qmaps-helipads-3d-layer', type: 'fill-extrusion', source: 'qmaps-helipads-3d-src', minzoom: 11.5, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.96 } });
    if (!glMap.getSource('qmaps-helipads-pts-src')) glMap.addSource('qmaps-helipads-pts-src', { type: 'geojson', data: buildHelipadPointsGeoJson() });
    if (!glMap.getLayer('qmaps-helipads-symbol')) {
      glMap.addLayer({
        id: 'qmaps-helipads-symbol', type: 'symbol', source: 'qmaps-helipads-pts-src',
        layout: { 'icon-image': 'qmaps-helipad-h', 'icon-size': ['interpolate', ['linear'], ['zoom'], 6, 0.14, 12, 0.24, 16, 0.42, 18, 0.56], 'icon-allow-overlap': true, 'text-field': ['get', 'label'], 'text-size': 9.5, 'text-offset': [0, 1.8], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': '#FDE047', 'text-halo-color': '#0F172A', 'text-halo-width': 1.8 }
      });
    }

    // Gedung WH 3 Lantai
    if (!glMap.getSource('qmaps-wh-3d-src')) glMap.addSource('qmaps-wh-3d-src', { type: 'geojson', data: buildWh3DBuildingsGeoJson() });
    if (!glMap.getLayer('qmaps-wh-3d-layer')) glMap.addLayer({ id: 'qmaps-wh-3d-layer', type: 'fill-extrusion', source: 'qmaps-wh-3d-src', minzoom: 11.5, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.98 } });
    if (!glMap.getSource('qmaps-wh-pts-src')) glMap.addSource('qmaps-wh-pts-src', { type: 'geojson', data: buildWhPointsGeoJson() });
    if (!glMap.getLayer('qmaps-wh-nodes')) glMap.addLayer({ id: 'qmaps-wh-nodes', type: 'circle', source: 'qmaps-wh-pts-src', maxzoom: 12.2, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 4.5, 9, 7, 12, 9], 'circle-color': '#0284C7', 'circle-stroke-width': 2.5, 'circle-stroke-color': '#FFFFFF' } });
    if (!glMap.getLayer('qmaps-wh-labels')) glMap.addLayer({ id: 'qmaps-wh-labels', type: 'symbol', source: 'qmaps-wh-pts-src', layout: { 'text-field': ['get', 'label'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 9, 12, 11, 16, 12.5], 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-allow-overlap': true }, paint: { 'text-color': '#0C4A6E', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2.2 } });

    // Titik & Bangunan 3D Outlet
    if (!glMap.getSource('qmaps-outlets-src')) glMap.addSource('qmaps-outlets-src', { type: 'geojson', data: buildOutletsPointGeoJson() });
    if (!glMap.getLayer('qmaps-outlets-circles')) {
      glMap.addLayer({ id: 'qmaps-outlets-circles', type: 'circle', source: 'qmaps-outlets-src', maxzoom: 14.3, paint: { 'circle-radius': ['case', ['==', ['get', 'isTarget'], 1], 8.5, ['interpolate', ['linear'], ['zoom'], 4, 3.2, 8, 4.5, 11, 5.5, 14, 7]], 'circle-color': ['get', 'color'], 'circle-stroke-width': ['case', ['==', ['get', 'isTarget'], 1], 2.2, 1.4], 'circle-stroke-color': '#FFFFFF', 'circle-opacity': 0.96 } });
      glMap.on('click', 'qmaps-outlets-circles', handleOutletClick);
    }
    if (!glMap.getSource('qmaps-outlets-3d-src')) glMap.addSource('qmaps-outlets-3d-src', { type: 'geojson', data: buildOutlets3DBuildingsGeoJson() });
    if (!glMap.getLayer('qmaps-outlets-3d-layer')) {
      glMap.addLayer({ id: 'qmaps-outlets-3d-layer', type: 'fill-extrusion', source: 'qmaps-outlets-3d-src', minzoom: 13.8, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.96 } });
      glMap.on('click', 'qmaps-outlets-3d-layer', handleOutletClick);
    }
    if (!glMap.getLayer('qmaps-outlets-kpp-plan')) {
      glMap.addLayer({ id: 'qmaps-outlets-kpp-plan', type: 'symbol', source: 'qmaps-outlets-src', minzoom: 14.5, filter: ['==', ['get', 'isKpp'], 1], layout: { 'icon-image': 'kpp-plan-badge', 'icon-size': ['interpolate', ['linear'], ['zoom'], 14.5, 0.42, 17, 0.62, 19, 0.78], 'icon-offset': [0, -28], 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
      glMap.on('click', 'qmaps-outlets-kpp-plan', handleOutletClick);
    }
    if (!glMap.getLayer('qmaps-outlets-labels')) {
      glMap.addLayer({ id: 'qmaps-outlets-labels', type: 'symbol', source: 'qmaps-outlets-src', minzoom: 15.2, layout: { 'text-field': ['get', 'labelText'], 'text-size': ['interpolate', ['linear'], ['zoom'], 15.2, 9.5, 18, 11.5], 'text-line-height': 1.15, 'text-max-width': 12, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#0F172A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2.0 } });
      glMap.on('click', 'qmaps-outlets-labels', handleOutletClick);
    }
  }

  // =======================================================================
  // 5B. PROYEKTIL SLOW-MOTION LANGSUNG DI ATAS PETA + LEDAKAN NUKLIR
  // =======================================================================
  function spawnNuclearExplosionOnMap(targetLng, targetLat, isNuke = true) {
    if (!glMap) return;
    const mapBox = document.getElementById('mapContainerBox') || document.body;
    const pt = glMap.project([targetLng, targetLat]);
    const boxRect = mapBox.getBoundingClientRect();
    const x = pt.x;
    const y = pt.y;

    const fxWrap = document.createElement('div');
    fxWrap.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:0;height:0;pointer-events:none;z-index:70;`;
    mapBox.appendChild(fxWrap);

    if (isNuke) {
      playNuclearBoomSound();
      mapBox.classList.remove('qmaps-screen-shake');
      void mapBox.offsetWidth;
      mapBox.classList.add('qmaps-screen-shake');

      // Flash putih sekilas
      const flash = document.createElement('div');
      flash.style.cssText = 'position:fixed;inset:0;background:#FFFFFF;opacity:0;pointer-events:none;z-index:9990;animation:qmapsFlashBang 0.95s ease-out forwards;';
      document.body.appendChild(flash);
      setTimeout(() => flash.remove(), 1000);

      // Batang & Tudung Awan Jamur Nuklir
      const stem = document.createElement('div');
      stem.style.cssText = 'position:absolute;left:0;top:0;width:62px;height:130px;border-radius:30px 30px 10px 10px;background:radial-gradient(circle at 50% 25%,#FEF08A 0%,#F97316 45%,#7C2D12 85%,#1C1917 100%);filter:blur(2px);animation:qmapsMushroomStem 2.9s cubic-bezier(0.14,0.78,0.22,1) forwards;';
      fxWrap.appendChild(stem);

      const cap = document.createElement('div');
      cap.style.cssText = 'position:absolute;left:0;top:0;width:190px;height:98px;border-radius:999px;background:radial-gradient(circle at 50% 60%,#FFFFFF 0%,#FEF08A 28%,#F97316 58%,#B91C1C 80%,#292524 100%);box-shadow:0 0 60px rgba(249,115,22,0.95);filter:blur(2px);animation:qmapsMushroomCap 3.1s cubic-bezier(0.12,0.76,0.22,1) forwards;';
      fxWrap.appendChild(cap);
    }

    // Gelombang kejut
    (isNuke ? [0, 200] : [0]).forEach(d => {
      setTimeout(() => {
        const ring = document.createElement('div');
        ring.style.cssText = `position:absolute;left:0;top:0;width:${isNuke ? 90 : 54}px;height:${isNuke ? 90 : 54}px;border-radius:999px;border:${isNuke ? 12 : 6}px solid ${isNuke ? '#FFFFFF' : '#FEF08A'};animation:qmapsShockwave ${isNuke ? 1.9 : 1.3}s cubic-bezier(0.16,1,0.3,1) forwards;`;
        fxWrap.appendChild(ring);
      }, d);
    });

    // Serpihan emas slow-motion
    const colors = isNuke ? ['#FFFFFF', '#FEF08A', '#FACC15', '#F97316', '#DC2626'] : ['#FEF08A', '#FACC15', '#CA8A04'];
    const count = isNuke ? 28 : 16;
    for (let i = 0; i < count; i++) {
      const shard = document.createElement('div');
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const dist = (isNuke ? 95 : 55) + Math.random() * (isNuke ? 140 : 85);
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist + 40;
      shard.style.cssText = `
        position:absolute;left:0;top:0;width:${8 + Math.random() * 12}px;height:${6 + Math.random() * 10}px;
        background:${colors[i % colors.length]};clip-path:polygon(15% 0%,100% 25%,80% 100%,0% 80%);
        transition:transform ${isNuke ? 2.4 : 1.7}s cubic-bezier(0.08,0.82,0.17,1),opacity ${isNuke ? 2.4 : 1.7}s ease-out;
        transform:translate(0,0) rotate(0deg) scale(1);opacity:1;
      `;
      fxWrap.appendChild(shard);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        shard.style.transform = `translate(${dx}px,${dy}px) rotate(${(Math.random() - 0.5) * 720}deg) scale(0.2)`;
        shard.style.opacity = '0';
      }));
    }

    setTimeout(() => fxWrap.remove(), 3400);
    if (boxRect.width < 0) return;
  }

  // Luncurkan peluru / roket bazoka melintasi koordinat nyata peta secara slow-motion
  window.launchProjectileOnMap = function (fromLng, fromLat, toLng, toLat, weapon = 'bazooka', onImpact) {
    if (!glMap) return;
    const isNuke = weapon === 'bazooka';
    if (isNuke) playBazookaLaunchSound();
    else playSmgShotSound();

    const projEl = document.createElement('div');
    const heading = window.calcBearingDegrees(fromLat, fromLng, toLat, toLng);
    projEl.style.cssText = isNuke
      ? `width:38px;height:12px;border-radius:999px;background:linear-gradient(90deg,#7F1D1D 0%,#DC2626 25%,#F97316 58%,#FEF08A 86%,#FFFFFF 100%);box-shadow:0 0 18px #F97316,0 0 34px #FEF08A;transform:rotate(${heading - 90}deg);`
      : `width:22px;height:5px;border-radius:999px;background:linear-gradient(90deg,#F97316,#FACC15,#FFFFFF);box-shadow:0 0 12px #FACC15;transform:rotate(${heading - 90}deg);`;

    const projMarker = new window.maplibregl.Marker({ element: projEl, anchor: 'center' })
      .setLngLat([fromLng, fromLat])
      .addTo(glMap);

    const durMs = isNuke ? 1650 : 720; // Slow motion nyata di atas peta
    const t0 = performance.now();

    const step = (now) => {
      const p = Math.min(1, (now - t0) / durMs);
      // Ease sedikit agar dramatis
      const curLng = fromLng + (toLng - fromLng) * p;
      const curLat = fromLat + (toLat - fromLat) * p;
      projMarker.setLngLat([curLng, curLat]);

      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        projMarker.remove();
        spawnNuclearExplosionOnMap(toLng, toLat, isNuke);
        if (typeof onImpact === 'function') onImpact();
      }
    };
    requestAnimationFrame(step);
  };

  window.fireFromHelicopter = function (weapon = 'bazooka') {
    if (!glMap) return;
    let targetLng, targetLat;
    const hitMonster = Boolean(activeKeyMonsterMarker);
    if (hitMonster) {
      const ll = activeKeyMonsterMarker.getLngLat();
      targetLng = ll.lng; targetLat = ll.lat;
    } else {
      const rad = (heliState.heading * Math.PI) / 180;
      targetLng = heliState.lng + Math.sin(rad) * 0.0022;
      targetLat = heliState.lat + Math.cos(rad) * 0.0022;
    }

    window.launchProjectileOnMap(heliState.lng, heliState.lat, targetLng, targetLat, weapon, () => {
      if (hitMonster) {
        removeActiveKeyMonster();
        if (typeof showToast === 'function') showToast('☢️💥 Monster Kunci hancur oleh Bazoka Helikopter!', 'success');
      }
    });
  };

  // =======================================================================
  // 5C. MONSTER KUNCI + TEROPONG (AUTO-CLOSE SAAT SHOOT -> SLOW-MO DI PETA)
  // =======================================================================
  function getHighTrafficHotspots() {
    const outlets = (state.outlets || []).filter(o => o.lat !== null && o.lng !== null && !isNaN(o.lat) && !isNaN(o.lng));
    if (outlets.length < 3) return QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({ lat: wh.lat, lng: wh.lng, count: 1, label: wh.label }));
    const grid = new Map(), cell = 0.005;
    for (const o of outlets) {
      const key = `${Math.floor(o.lng / cell)}_${Math.floor(o.lat / cell)}`;
      if (!grid.has(key)) grid.set(key, { sumLat: 0, sumLng: 0, count: 0, label: o.city || o.reg || 'AREA PADAT' });
      const g = grid.get(key); g.sumLat += Number(o.lat); g.sumLng += Number(o.lng); g.count += 1;
    }
    return Array.from(grid.values()).sort((a, b) => b.count - a.count).slice(0, 8)
      .map(g => ({ lat: g.sumLat / g.count, lng: g.sumLng / g.count, count: g.count, label: g.label }));
  }

  function removeActiveKeyMonster() {
    if (keyMonsterRaf) { cancelAnimationFrame(keyMonsterRaf); keyMonsterRaf = null; }
    if (activeKeyMonsterMarker) { activeKeyMonsterMarker.remove(); activeKeyMonsterMarker = null; }
    activeKeyMonsterSpot = null; isKeyMonsterFrozen = false;
  }

  window.closeKeyMonsterScope = function () {
    document.getElementById('qmapsKeyScopeOverlay')?.remove();
    isKeyMonsterFrozen = false;
  };

  window.selectScopeWeapon = function (weaponKey) {
    selectedWeapon = weaponKey === 'smg' ? 'smg' : 'bazooka';
    const bSmg = document.getElementById('qmapsBtnWpnSmg'), bBz = document.getElementById('qmapsBtnWpnBazooka'), sBtn = document.getElementById('qmapsShootBtn');
    if (bSmg) bSmg.style.background = selectedWeapon === 'smg' ? '#D97706' : 'rgba(15,23,42,0.75)';
    if (bBz)  bBz.style.background  = selectedWeapon === 'bazooka' ? '#DC2626' : 'rgba(15,23,42,0.75)';
    if (sBtn) sBtn.textContent = selectedWeapon === 'bazooka' ? '☢️ FIRE BAZOOKA' : '🔥 SHOOT SMG';
  };

  window.fireKeyMonsterShoot = function () {
    if (!activeKeyMonsterMarker || !glMap) { window.closeKeyMonsterScope(); return; }
    const targetLL = activeKeyMonsterMarker.getLngLat();
    const shooterLng = heliState.active ? heliState.lng : (state.lng ?? targetLL.lng - 0.0018);
    const shooterLat = heliState.active ? heliState.lat : (state.lat ?? targetLL.lat - 0.0018);

    // TUTUP TEROPONG OTOMATIS -> lihat langsung peluru/bazoka meluncur slow-mo di peta!
    window.closeKeyMonsterScope();

    glMap.easeTo({
      center: [(shooterLng + targetLL.lng) / 2, (shooterLat + targetLL.lat) / 2],
      zoom: Math.min(glMap.getZoom(), 15.8),
      pitch: 56,
      duration: 500
    });

    window.launchProjectileOnMap(shooterLng, shooterLat, targetLL.lng, targetLL.lat, selectedWeapon, () => {
      removeActiveKeyMonster();
      if (typeof showToast === 'function') {
        showToast(selectedWeapon === 'bazooka' ? '☢️💥 Monster Kunci hancur berkeping-keping!' : '💥 Monster Kunci berhasil ditembak!', 'success');
      }
    });
  };

  window.openKeyMonsterScope = function () {
    if (!activeKeyMonsterMarker) return;
    ensureWhOfficeStyles();
    isKeyMonsterFrozen = true;
    getAudioContext();

    const spotLabel = (activeKeyMonsterSpot && activeKeyMonsterSpot.label) || 'ZONA PADAT';
    const spotCount = (activeKeyMonsterSpot && activeKeyMonsterSpot.count) || 0;
    document.getElementById('qmapsKeyScopeOverlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'qmapsKeyScopeOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:radial-gradient(circle at 50% 48%,rgba(15,23,42,0.18) 0%,rgba(15,23,42,0.72) 44%,rgba(2,6,23,0.96) 72%);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(2px);';
    overlay.innerHTML = `
      <button type="button" onclick="window.closeKeyMonsterScope()" style="position:absolute;top:18px;right:18px;z-index:20;padding:6px 12px;border-radius:8px;background:rgba(15,23,42,0.85);border:1px solid rgba(255,255,255,0.28);color:#fff;font-size:11px;font-weight:800;cursor:pointer;">✕ Batal</button>
      <div style="position:absolute;top:20px;left:50%;transform:translateX(-50%);padding:4px 14px;border-radius:999px;background:rgba(15,23,42,0.88);border:1.5px solid #EF4444;color:#FCA5A5;font-family:monospace;font-size:11px;font-weight:900;">🎯 TARGET LOCKED • ${spotLabel} (${spotCount} OUTLET)</div>
      <div class="qmaps-scope-ring-anim" style="position:relative;width:290px;height:290px;max-width:76vw;max-height:76vw;border-radius:999px;border:3px solid rgba(250,204,21,0.9);box-shadow:0 0 24px rgba(239,68,68,0.45),inset 0 0 36px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;pointer-events:none;">
        <div style="position:absolute;left:0;right:0;top:50%;height:1.5px;background:rgba(239,68,68,0.8);"></div>
        <div style="position:absolute;top:0;bottom:0;left:50%;width:1.5px;background:rgba(239,68,68,0.8);"></div>
        <div style="position:absolute;width:24px;height:24px;border-radius:999px;border:2px solid #EF4444;"></div>
        <div class="qmaps-key-monster-float">${getGoldenKeyMonsterSvg(92, 144)}</div>
      </div>
      <div style="position:fixed;left:50%;bottom:88px;transform:translateX(-50%);display:flex;gap:8px;padding:4px;border-radius:999px;background:rgba(2,6,23,0.8);border:1px solid rgba(255,255,255,0.2);">
        <button id="qmapsBtnWpnSmg" type="button" onclick="window.selectScopeWeapon('smg')" style="padding:5px 12px;border-radius:999px;border:none;background:${selectedWeapon === 'smg' ? '#D97706' : 'rgba(15,23,42,0.75)'};color:#fff;font-size:10px;font-weight:800;cursor:pointer;">🔫 SMG Emas</button>
        <button id="qmapsBtnWpnBazooka" type="button" onclick="window.selectScopeWeapon('bazooka')" style="padding:5px 12px;border-radius:999px;border:none;background:${selectedWeapon === 'bazooka' ? '#DC2626' : 'rgba(15,23,42,0.75)'};color:#fff;font-size:10px;font-weight:800;cursor:pointer;">🚀 Bazoka Nuklir</button>
      </div>
      <button id="qmapsShootBtn" type="button" onclick="window.fireKeyMonsterShoot()" style="position:fixed;left:50%;bottom:28px;transform:translateX(-50%);padding:12px 34px;border-radius:999px;border:2.5px solid #FEF08A;background:linear-gradient(135deg,#DC2626,#991B1B);color:#fff;font-size:14px;font-weight:900;letter-spacing:1.6px;cursor:pointer;box-shadow:0 0 22px rgba(239,68,68,0.75);">${selectedWeapon === 'bazooka' ? '☢️ FIRE BAZOOKA' : '🔥 SHOOT SMG'}</button>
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
    const angle = Math.random() * Math.PI * 2, d = 0.0014;
    const sLng = spot.lng - Math.cos(angle) * d * 0.5, sLat = spot.lat - Math.sin(angle) * d * 0.5;
    const eLng = spot.lng + Math.cos(angle) * d * 0.5, eLat = spot.lat + Math.sin(angle) * d * 0.5;

    const wrap = document.createElement('div');
    wrap.className = 'qmaps-key-monster-wrap'; wrap.style.opacity = '0';
    wrap.innerHTML = `<div class="qmaps-km-scalable" style="position:relative;display:flex;flex-direction:column;align-items:center;"><div class="qmaps-key-pulse-ring"></div><div class="qmaps-km-label" style="margin-bottom:2px;padding:1.5px 7px;border-radius:999px;background:rgba(15,23,42,0.92);color:#FDE047;font-size:8.5px;font-weight:900;border:1px solid #FACC15;white-space:nowrap;">🎯 KLIK TEMBAK (${spot.count})</div><div class="qmaps-key-monster-float">${getGoldenKeyMonsterSvg(48, 74)}</div><div class="qmaps-key-monster-shadow" style="width:28px;height:7px;border-radius:999px;background:#020617;margin-top:2px;"></div></div>`;
    wrap.addEventListener('click', (e) => { e.stopPropagation(); window.openKeyMonsterScope(); });

    activeKeyMonsterMarker = new window.maplibregl.Marker({ element: wrap, anchor: 'bottom' }).setLngLat([sLng, sLat]).addTo(glMap);
    requestAnimationFrame(() => { wrap.style.opacity = '1'; });
    const t0 = performance.now(), dur = 18000;
    const step = (now) => {
      if (!activeKeyMonsterMarker || !glMap || !isLiveMapVisible()) { removeActiveKeyMonster(); return; }
      if (isKeyMonsterFrozen) { keyMonsterRaf = requestAnimationFrame(step); return; }
      const p = Math.min(1, (now - t0) / dur);
      activeKeyMonsterMarker.setLngLat([sLng + (eLng - sLng) * p, sLat + (eLat - sLat) * p]);
      if (p >= 0.88) wrap.style.opacity = '0';
      if (p < 1) keyMonsterRaf = requestAnimationFrame(step);
      else setTimeout(() => { if (!isKeyMonsterFrozen) removeActiveKeyMonster(); }, 850);
    };
    keyMonsterRaf = requestAnimationFrame(step);
  };

  function startKeyMonsterScheduler() {
    if (keyMonsterTimer) return;
    setTimeout(() => window.spawnFloatingKeyMonster(), 3500);
    keyMonsterTimer = setInterval(() => {
      if (isLiveMapVisible() && !isKeyMonsterFrozen && !activeKeyMonsterMarker) window.spawnFloatingKeyMonster();
    }, 24000);
  }

  // =======================================================================
  // 6. INISIALISASI PETA 3D MAPLIBRE GL JS
  // =======================================================================
  window.initGojekMap = async function () {
    if (glMap) { ensureFloatingMapButtons(); applyZoomScaleCssVars(); setTimeout(() => glMap.resize(), 150); return; }
    const mapEl = document.getElementById('gojekLiveMap');
    if (!mapEl) return;
    if (!(await ensureMapLibreLoaded())) {
      mapEl.innerHTML = '<div style="padding:20px;text-align:center;color:#B91C1C;font-weight:700;">Gagal memuat MapLibre GL JS 3D.</div>';
      return;
    }

    ensureWhOfficeStyles();
    const startLat = state.lat !== null ? state.lat : QMAPS_WAREHOUSE_LOCATIONS[0].lat;
    const startLng = state.lng !== null ? state.lng : QMAPS_WAREHOUSE_LOCATIONS[0].lng;
    mapEl.innerHTML = ''; mapEl.style.transform = 'none';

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
        return glMap.flyToOriginal({ center: [latLngOrOpts[1], latLngOrOpts[0]], zoom: zoomOpt || glMap.getZoom(), pitch: is3dNavActive ? 60 : 0, duration: 750 });
      }
      return glMap.flyToOriginal(latLngOrOpts);
    };
    window.gojekMap = glMap;

    glMap.on('zoom', applyZoomScaleCssVars);
    glMap.on('dragstart', () => { if (!heliState.active) isFollowDeviceMode = false; });
    glMap.on('moveend', () => {
      applyZoomScaleCssVars();
      if (moveEndDebounceTimer) clearTimeout(moveEndDebounceTimer);
      moveEndDebounceTimer = setTimeout(() => { if (glMap && glMap.getZoom() >= 13.8) refresh3DBuildingsViewportOnly(); }, 220);
    });

    glMap.on('load', () => {
      applyZoomScaleCssVars();
      ensureDataLayers();
      window.renderWarehouseMarkersOnMap();
      renderHelicopterMarker();
      window.renderSrPointsOnMap();
      if (state.lat !== null && state.lng !== null) window.updateVehicleOnMap(state.lat, state.lng, state.heading || 0, false);
      window.syncLiveMapCustomersFromCustDetail();
      window.startRealDeviceGpsTracking(false, true);
      startKeyMonsterScheduler();
    });

    glMap.on('style.load', () => {
      applyZoomScaleCssVars();
      ensureDataLayers();
      window.renderOutletsOnMap();
      window.renderWarehouseMarkersOnMap();
      renderHelicopterMarker();
    });

    ensureFloatingMapButtons();
  };

  // =======================================================================
  // 7. REAL GPS TRACKER PERANGKAT (TANPA SPAM TOAST)
  // =======================================================================
  window.startRealDeviceGpsTracking = function (recenter = false, silent = false) {
    if (!navigator.geolocation) return;
    if (recenter && !heliState.active) isFollowDeviceMode = true;
    if (realGpsWatchId !== null) {
      navigator.geolocation.getCurrentPosition((pos) => {
        gpsDeniedNotified = false;
        state.lat = pos.coords.latitude; state.lng = pos.coords.longitude;
        if (pos.coords.heading !== null && !isNaN(pos.coords.heading)) state.heading = pos.coords.heading;
        window.updateVehicleOnMap(state.lat, state.lng, state.heading, !heliState.active);
      }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
      return;
    }
    realGpsWatchId = navigator.geolocation.watchPosition((pos) => {
      gpsDeniedNotified = false;
      const { latitude, longitude, heading, speed } = pos.coords;
      const prev = lastGpsFix;
      let nextH = state.heading || 0;
      if (heading !== null && !isNaN(heading) && (speed === null || speed > 0.4)) nextH = heading;
      else if (prev && (window.calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0) >= 2) {
        nextH = window.calcBearingDegrees(prev.lat, prev.lng, latitude, longitude);
      }
      state.lat = latitude; state.lng = longitude; state.heading = nextH;
      lastGpsFix = { lat: latitude, lng: longitude };
      window.updateVehicleOnMap(latitude, longitude, nextH, isFollowDeviceMode && !heliState.active);
    }, (err) => {
      if (err && err.code === 1 && !silent && !gpsDeniedNotified && isLiveMapVisible()) {
        gpsDeniedNotified = true;
        if (typeof showToast === 'function') showToast('Izin lokasi diblokir browser. Izinkan Lokasi di pengaturan situs.', 'warning');
      }
    }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 });
  };
  window.startLiveGpsTracking = window.startRealDeviceGpsTracking;

  // =======================================================================
  // 8. VEHICLE, OUTLET, RUTE & PLAZA SECURITY WH
  // =======================================================================
  function buildVehiclePopupHtml() {
    const u = state.currentUser || {};
    const coord = (state.lat !== null && state.lng !== null) ? `${state.lat.toFixed(5)}, ${state.lng.toFixed(5)}` : 'Menunggu GPS';
    return `<div style="font-family:sans-serif;min-width:165px;line-height:1.35;color:#0F172A;"><b>${u.name || 'User Aktif'}</b> (${u.region || '-'})<br><span style="font-size:10px;color:#475569;">${u.position || '-'} • ${(u.unit || 'MOTOR').toUpperCase()}</span><br><span style="font-size:9.5px;font-family:monospace;color:#059669;">📍 ${coord}</span></div>`;
  }

  window.updateVehicleOnMap = function (lat, lng, headingDeg = null, centerMap = false) {
    if (!glMap || lat === null || lng === null) return;
    if (headingDeg !== null && !isNaN(headingDeg)) state.heading = headingDeg;
    const pos = (state.currentUser && state.currentUser.position) ? String(state.currentUser.position).trim().toUpperCase() : '';
    const isStandardSr = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    const svg = !isStandardSr ? window.getPoliceCar3DSvg(54, 62) : (isUserVanUnit() ? window.getGoCarVan3DSvg(56, 64) : window.getGoRideMotor3DSvg(46, 56));
    const regText = (state.currentUser && state.currentUser.region) ? state.currentUser.region : 'REG';

    if (!vehicleMarker) {
      vehicleEl = document.createElement('div');
      vehicleEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;';
      vehicleEl.innerHTML = `<div class="qmaps-veh-node-dot" style="display:none;width:13px;height:13px;border-radius:999px;background:#EF4444;border:2px solid #fff;"></div><div class="qmaps-veh-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><div class="qmaps-veh-label" style="margin-bottom:2px;padding:1.5px 9px;border-radius:999px;background:rgba(15,23,42,0.78);color:#fff;font-size:9.5px;font-weight:800;border:1px solid #38BDF8;white-space:nowrap;">${regText}</div><div>${svg}</div></div>`;
      vehicleMarker = new window.maplibregl.Marker({ element: vehicleEl, anchor: 'bottom' }).setLngLat([lng, lat]).setPopup(new window.maplibregl.Popup({ offset: 26 }).setHTML(buildVehiclePopupHtml())).addTo(glMap);
    } else {
      vehicleMarker.setLngLat([lng, lat]);
    }
    if (centerMap && isFollowDeviceMode && !heliState.active) {
      glMap.easeTo({ center: [lng, lat], bearing: is3dNavActive ? (state.heading || 0) : 0, pitch: is3dNavActive ? 60 : 0, duration: 600 });
    }
  };

  window.renderOutletsOnMap = function () {
    if (!glMap) return;
    ensureDataLayers();
    glMap.getSource('qmaps-outlets-src')?.setData(buildOutletsPointGeoJson());
    refresh3DBuildingsViewportOnly();
  };

  window.clearRouteLayers = function () {
    glMap?.getSource('qmaps-route-src')?.setData({ type: 'FeatureCollection', features: [] });
  };

  window.drawRouteToTargetOutlet = async function (userLat, userLng) {
    if (!glMap || !state.selectedTargetOutletId) { window.clearRouteLayers(); return; }
    const target = (state.outlets || []).find(o => String(o.id) === String(state.selectedTargetOutletId));
    if (!target || target.lat === null || target.lng === null || isFetchingRoute) return;
    isFetchingRoute = true;
    try {
      const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${userLng},${userLat};${target.lng},${target.lat}?overview=full&geometries=geojson`);
      const data = await res.json();
      if (data.code === 'Ok' && data.routes?.[0]) {
        const coords = data.routes[0].geometry.coordinates;
        glMap.getSource('qmaps-route-src')?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[userLng, userLat], ...coords, [target.lng, target.lat]] } }] });
      }
    } catch (_) {} finally { isFetchingRoute = false; }
  };

  window.goToSelectedOutlet = function (outletId) {
    const target = (state.outlets || []).find(o => String(o.id) === String(outletId));
    if (!target || target.lat === null || target.lng === null) return;
    state.selectedTargetOutletId = String(target.id);
    if (heliState.active) window.toggleHelicopterPilotMode(false);
    isFollowDeviceMode = true; is3dNavActive = true;
    window.renderOutletsOnMap();
    if (state.lat !== null && state.lng !== null) {
      window.drawRouteToTargetOutlet(state.lat, state.lng);
      window.setMap3DNavigationTilt(true);
      glMap.easeTo({ center: [state.lng, state.lat], zoom: 17.5, pitch: 62, bearing: window.calcBearingDegrees(state.lat, state.lng, target.lat, target.lng), duration: 850 });
    }
  };
  window.focusOutletOnMap = window.goToSelectedOutlet;

  window.renderWarehouseMarkersOnMap = function () {
    ensureWhOfficeStyles();
    whMarkers.forEach(m => m.remove()); whMarkers = [];
    if (!glMap) return;
    QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const el = document.createElement('div');
      el.innerHTML = `<div class="qmaps-wh-staff-detail qmaps-zoom-scalable">${getWhPlazaCrewSvg()}</div>`;
      const m = new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([wh.lng, wh.lat - 0.00018])
        .setPopup(new window.maplibregl.Popup({ offset: 28 }).setHTML(`<b>🏢 ${wh.name}</b><br><span style="font-size:10px;color:#475569;">Kantor 3 Lantai 3D • Security Aktif</span>`))
        .addTo(glMap);
      whMarkers.push(m);
    });
    applyZoomScaleCssVars();
  };

  // =======================================================================
  // 9. PEER SR & DRAWER ROSTER
  // =======================================================================
  function parseLatLngFlexible(u) {
    const la = Number(u?.lat ?? u?.latitude), ln = Number(u?.lng ?? u?.longitude);
    if (!isNaN(la) && !isNaN(ln) && (la !== 0 || ln !== 0)) return { lat: la, lng: ln };
    const m = String(u?.login_location || u?.loginLocation || '').match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
    return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
  }

  window.isUserActiveToday = function (u) {
    const d = String(u?.loginDate || '').trim();
    if (!d || d === '-' || d.toLowerCase().includes('belum')) return false;
    const now = new Date(), dd = String(now.getDate()).padStart(2, '0'), mm = String(now.getMonth() + 1).padStart(2, '0'), yyyy = now.getFullYear();
    return d.includes(`${dd}/${mm}/${yyyy}`) || d.includes(`${yyyy}-${mm}-${dd}`);
  };

  window.updateUserStatusListSummary = function () {
    const users = Array.isArray(state.srPoints) ? state.srPoints : [];
    const act = users.filter(u => window.isUserActiveToday(u)).length;
    if (typeof setSafeText === 'function') {
      setSafeText('drawerUserActiveBadge', act); setSafeText('drawerUserNonActiveBadge', users.length - act);
      setSafeText('rosterCountAll', users.length); setSafeText('rosterCountAct', act); setSafeText('rosterCountNon', users.length - act);
    }
  };

  window.syncLiveActiveUsersFromServer = async function () {
    if (!state.currentUser) return;
    try {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) return;
      const rows = (await resp.json())?.users || [];
      if (!rows.length) return;
      state.srPoints = rows.map(u => {
        const c = parseLatLngFlexible(u);
        return { nik: String(u.nik || '').trim(), name: u.name_sr || u.name || u.region || '-', position: u.position || '', region: u.region || '-', wh: u.wh || '-', unit: u.unit || 'MOTOR', loginDate: String(u.login_date || '').trim() || '-', lat: c?.lat ?? null, lng: c?.lng ?? null };
      });
      window.updateUserStatusListSummary();
      window.renderSrPointsOnMap();
    } catch (_) {}
  };
  setInterval(() => { if (state.currentUser && isLiveMapVisible()) window.syncLiveActiveUsersFromServer(); }, 25000);

  window.renderSrPointsOnMap = function () {
    srMarkers.forEach(m => m.remove()); srMarkers = [];
    if (!glMap) return;
    const myNik = String(state.currentUser?.nik || '').trim();
    (state.srPoints || []).forEach(sr => {
      if (sr.lat === null || sr.lng === null || String(sr.nik || '').trim() === myNik) return;
      const isAct = window.isUserActiveToday(sr), isVan = String(sr.unit || '').toUpperCase().includes('VAN');
      const svg = !isFieldStaffPosition(sr.position) ? window.getPoliceCar3DSvg(34, 40) : (isAct ? (isVan ? window.getGoCarVan3DSvg(34, 40) : window.getGoRideMotor3DSvg(30, 36)) : (isVan ? window.getRedVan3DSvg(32, 38) : window.getRedMotor3DSvg(28, 34)));
      const el = document.createElement('div');
      el.innerHTML = `<div class="qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><span class="qmaps-sr-label" style="padding:1px 6px;border-radius:999px;background:rgba(15,23,42,0.78);color:#fff;font-size:8.5px;font-weight:800;white-space:nowrap;">${sr.region} • ${sr.name}</span>${svg}</div>`;
      srMarkers.push(new window.maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([sr.lng, sr.lat]).addTo(glMap));
    });
    applyZoomScaleCssVars();
  };

  // =======================================================================
  // 10. UI CONTROLS & DATA CUSTOMER DARI /api/cust_detail
  // =======================================================================
  window.toggleMapLayerPicker = () => { document.getElementById('radarRadiusMenu')?.classList.add('hidden'); document.getElementById('mapLayerPickerBar')?.classList.toggle('hidden'); };
  window.selectMapBaseLayer = (k) => { if (!glMap) return; activeStyleKey = k === 'satellite' ? 'osm_raster' : (k === 'terrain' ? 'bright' : 'default'); glMap.setStyle(MAP_STYLES[activeStyleKey]); };
  window.toggleMapOverlayLayer = () => {};
  window.renderCctvPointsOnMap = () => {};
  window.toggleRadarRadiusMenu = (e) => { e?.stopPropagation(); document.getElementById('mapLayerPickerBar')?.classList.add('hidden'); document.getElementById('radarRadiusMenu')?.classList.toggle('hidden'); };
  window.setRadarDetectionRadius = (m) => { radarDetectionRadiusMeters = Number(m) || 1000; localStorage.setItem('qmaps_radar_radius_m', String(radarDetectionRadiusMeters)); const l = document.getElementById('radarRadiusBtnLabel'); if (l) l.textContent = radarDetectionRadiusMeters >= 9999999 ? 'ALL' : `${radarDetectionRadiusMeters / 1000}KM`; document.getElementById('radarRadiusMenu')?.classList.add('hidden'); window.renderSrPointsOnMap(); };
  window.toggleRadarDetectorMute = () => { radarDetectorMuted = !radarDetectorMuted; localStorage.setItem('qmaps_radar_muted', radarDetectorMuted ? '1' : '0'); document.getElementById('radarUnmuteIcon')?.classList.toggle('hidden', radarDetectorMuted); document.getElementById('radarMuteIcon')?.classList.toggle('hidden', !radarDetectorMuted); };
  window.toggleMapLeftDrawer = () => { isMapLeftDrawerHidden = !isMapLeftDrawerHidden; localStorage.setItem('qmaps_map_drawer_hidden', isMapLeftDrawerHidden ? '1' : '0'); const d = document.getElementById('mapLeftControlDrawer'); if (d) d.style.transform = isMapLeftDrawerHidden ? 'translateX(-44px)' : 'translateX(0px)'; };
  window.closeAllMapSubDrawers = () => ['userRosterSubDrawer', 'outletRosterSubDrawer'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
  window.toggleUserRosterSubDrawer = (e) => { e?.stopPropagation(); const s = document.getElementById('userRosterSubDrawer'); if (!s) return; document.getElementById('outletRosterSubDrawer')?.classList.add('hidden'); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); };
  window.toggleOutletRosterSubDrawer = (e) => { e?.stopPropagation(); const s = document.getElementById('outletRosterSubDrawer'); if (!s) return; document.getElementById('userRosterSubDrawer')?.classList.add('hidden'); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); if (o) window.renderOutletSubDrawerList(); };
  window.setOutletSubDrawerFilter = (m) => { currentOutletSubFilter = m; window.renderOutletSubDrawerList(); window.renderOutletsOnMap(); };
  window.setUserRosterFilter = (m) => { currentRosterFilter = m; window.renderSrPointsOnMap(); };

  window.renderOutletSubDrawerList = function () {
    const c = document.getElementById('outletSubDrawerCardsContainer'); if (!c) return;
    const q = (document.getElementById('subDrawerOutletSearchInput')?.value || '').trim().toLowerCase();
    const list = (state.outlets || []).filter(o => {
      const k = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
      if (currentOutletSubFilter === 'KPP' && !k) return false;
      if (currentOutletSubFilter === 'NON_KPP' && k) return false;
      return !q || String(o.id || '').toLowerCase().includes(q) || String(o.name || '').toLowerCase().includes(q);
    }).slice(0, 80);
    c.innerHTML = list.map(o => `<div onclick="goToSelectedOutlet('${String(o.id).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg bg-slate-950/40 hover:bg-slate-950/65 border border-white/15 cursor-pointer"><div class="text-[8.5px] text-amber-200 truncate">${o.id}</div><div class="text-[9px] text-white truncate">${o.name}</div><div class="text-[7.5px] text-sky-300 truncate">${o.reg} • ${o.category}</div></div>`).join('');
  };

  window.syncLiveMapCustomersFromCustDetail = async function () {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') return;
    try {
      const resp = await fetch(`/api/cust_detail?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const json = await resp.json();
      const rows = Array.isArray(json?.rows) ? json.rows : (Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []));
      if (!rows.length) return;
      const mapped = rows.map((r, i) => {
        let c = parseLatlongCust(r.latlong);
        if (!c && r.lat != null && r.lng != null) { const la = parseFloat(r.lat), ln = parseFloat(r.lng); if (Number.isFinite(la) && Number.isFinite(ln)) c = { lat: la, lng: ln }; }
        const id = String(r.customer || r.id || `CUST_${i + 1}`).trim();
        return { id, customer: id, name: r.company || r.name || id, company: r.company || '', reg: String(r.region || r.reg || '').trim().toUpperCase(), category: r.ch || r.channel || '', kppStatus: r.kpp_status || r.kppStatus || '', status: r.kpp_status || r.kppStatus || '-', lat: c?.lat ?? null, lng: c?.lng ?? null };
      });
      if (typeof state !== 'undefined' && state) state.outlets = mapped;
      if (window.state) window.state.outlets = mapped;
      if (typeof setSafeText === 'function') { setSafeText('drawerOutletCountBadge', mapped.length); setSafeText('subDrawerOutletTotalLabel', `${mapped.length.toLocaleString('id-ID')} Outlet`); }
      window.renderOutletsOnMap(); window.renderOutletSubDrawerList();
    } catch (_) {}
  };
})();
