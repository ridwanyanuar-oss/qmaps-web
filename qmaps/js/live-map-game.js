// =========================================================================
// QMAPS MODULE: GAME FX & CONTROLLER
// File: qmaps/js/live-map-game.js
// Berisi: Helipad Khusus (H • BJM/BTL/HLS), Helikopter Black Hawk UH-60,
//         Tombol Cepat 🚁 HELI, Analog Control HUD, Monster Kunci Emas,
//         Teropong Lock Target, SMG Emas / Bazoka Nuklir, Proyektil Slow-Mo,
//         Efek Ledakan Awan Jamur Nuklir & Web Audio API
// =========================================================================
(function () {
  window.__QMAPS_GAME_LOADED__ = true;

  let heliMarker = null;
  let heliEl = null;
  let keyMonsterTimer = null;
  let keyMonsterRaf = null;
  let activeKeyMonsterMarker = null;
  let activeKeyMonsterSpot = null;
  let isKeyMonsterFrozen = false;
  let selectedWeapon = 'bazooka'; // 'smg' | 'bazooka'
  let audioCtx = null;

  const getWarehouses = () => window.QMAPS_WAREHOUSE_LOCATIONS || [
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410452, lng: 114.672451 },
    { code: 'BTL', name: 'Batulicin_Wh',   label: 'WH BATULICIN',   lat: -3.415696, lng: 115.977721 },
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384557 }
  ];

  // =======================================================================
  // 0. DEFINISI & LAYER HELIPAD KHUSUS
  // =======================================================================
  window.QMAPS_HELIPAD_LOCATIONS = getWarehouses().map(wh => ({
    code: wh.code,
    name: `Helipad ${wh.code} WH`,
    label: `H • ${wh.code}`,
    lat: wh.lat + 0.00018,
    lng: wh.lng + 0.00112
  }));

  window.ensureHelipadBadgeImage = function (glMap) {
    if (!glMap || glMap.hasImage('qmaps-helipad-h')) return;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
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
    glMap.addImage('qmaps-helipad-h', {
      width: 128,
      height: 128,
      data: new Uint8Array(imgData.data.buffer)
    });
  };

  window.buildHelipadsGeoJson = function () {
    const rp = window.qmapsRectPoly || ((lng, lat, halfW, halfH) => [[
      [lng - halfW, lat - halfH],
      [lng + halfW, lat - halfH],
      [lng + halfW, lat + halfH],
      [lng - halfW, lat + halfH],
      [lng - halfW, lat - halfH]
    ]]);
    const features = [];
    window.QMAPS_HELIPAD_LOCATIONS.forEach(hp => {
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: rp(hp.lng, hp.lat, 0.00024, 0.00024) },
        properties: { color: '#334155', base: 0, height: 1.2, name: hp.name }
      });
      features.push({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: rp(hp.lng + 0.00022, hp.lat + 0.00018, 0.00004, 0.00004) },
        properties: { color: '#0F172A', base: 1.2, height: 11, name: hp.name }
      });
    });
    return { type: 'FeatureCollection', features };
  };

  window.buildHelipadPointsGeoJson = function () {
    return {
      type: 'FeatureCollection',
      features: window.QMAPS_HELIPAD_LOCATIONS.map(hp => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [hp.lng, hp.lat] },
        properties: { code: hp.code, label: hp.label, name: hp.name }
      }))
    };
  };

  window.renderHelipadsOnMap = function (glMap) {
    if (!glMap) return;
    window.ensureHelipadBadgeImage(glMap);
    const vis = window.__QMAPS_GAME_ENABLED__ === false ? 'none' : 'visible';

    if (!glMap.getSource('qmaps-helipads-3d-src')) {
      glMap.addSource('qmaps-helipads-3d-src', {
        type: 'geojson',
        data: window.buildHelipadsGeoJson()
      });
    }
    if (!glMap.getLayer('qmaps-helipads-3d-layer')) {
      glMap.addLayer({
        id: 'qmaps-helipads-3d-layer',
        type: 'fill-extrusion',
        source: 'qmaps-helipads-3d-src',
        minzoom: 11.5,
        layout: { visibility: vis },
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.96
        }
      });
    }
    if (!glMap.getSource('qmaps-helipads-pts-src')) {
      glMap.addSource('qmaps-helipads-pts-src', {
        type: 'geojson',
        data: window.buildHelipadPointsGeoJson()
      });
    }
    if (!glMap.getLayer('qmaps-helipads-symbol')) {
      glMap.addLayer({
        id: 'qmaps-helipads-symbol',
        type: 'symbol',
        source: 'qmaps-helipads-pts-src',
        layout: {
          visibility: vis,
          'icon-image': 'qmaps-helipad-h',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 6, 0.14, 12, 0.24, 16, 0.42, 18, 0.56],
          'icon-allow-overlap': true,
          'text-field': ['get', 'label'],
          'text-size': 9.5,
          'text-offset': [0, 1.8],
          'text-anchor': 'top',
          'text-optional': true
        },
        paint: {
          'text-color': '#FDE047',
          'text-halo-color': '#0F172A',
          'text-halo-width': 1.8
        }
      });
    }
  };

  const getGlMap = () => window.gojekMap || null;
  const isMapVisible = () => {
    const el = document.getElementById('gojekLiveMap');
    if (!el || document.hidden) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 50 && rect.height > 50;
  };
  const isGameEnabled = () => window.__QMAPS_GAME_ENABLED__ !== false;

  // State Helikopter (global agar bisa dibaca live-map-tracking.js)
  const heliState = {
    active: false,
    landed: true,
    homeCode: 'BJM',
    lat: window.QMAPS_HELIPAD_LOCATIONS[0].lat,
    lng: window.QMAPS_HELIPAD_LOCATIONS[0].lng,
    heading: 0,
    altitude: 0,
    speed: 0,
    throttle: 0,
    steer: 0,
    climb: 0,
    rafId: null,
    lastTs: 0,
    rotorAudioGain: null,
    rotorAudioOsc: null
  };
  window.__QMAPS_HELI_STATE__ = heliState;

  // =======================================================================
  // 1. CSS ANIMASI GAME (ROTOR, MONSTER KUNCI, TEROPONG & LEDAKAN NUKLIR)
  // =======================================================================
  window.ensureQmapsGameStyles = function () {
    if (document.getElementById('qmaps-game-style')) return;
    const style = document.createElement('style');
    style.id = 'qmaps-game-style';
    style.textContent = `
      .qmaps-km-scalable {
        transform: scale(var(--qmaps-km-scale, 1));
        transform-origin: bottom center;
        will-change: transform;
        transition: transform 0.12s linear;
      }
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
  };

  // =======================================================================
  // 2. WEB AUDIO API (SUARA HELIKOPTER, SMG, BAZOKA & LEDAKAN NUKLIR)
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

        osc.type = 'sawtooth'; osc.frequency.value = 52;
        lfo.type = 'sine'; lfo.frequency.value = 11; lfoGain.gain.value = 0.045;
        filter.type = 'lowpass'; filter.frequency.value = 140;
        masterGain.gain.value = 0.0001;

        lfo.connect(lfoGain); lfoGain.connect(masterGain.gain);
        osc.connect(filter); filter.connect(masterGain); masterGain.connect(ctx.destination);
        osc.start(); lfo.start();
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

  // =======================================================================
  // 3. SVG HELIKOPTER BLACK HAWK UH-60 & MONSTER KUNCI EMAS
  // =======================================================================
  window.getBlackHawkHeliSvg = function (w = 96, h = 112, flying = false) {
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
        <polygon points="54,78 66,78 63,124 57,124" fill="url(#bhOlive)" stroke="#1C1917" stroke-width="1.2"/>
        <polygon points="40,118 80,118 84,126 36,126" fill="#3F4736" stroke="#1C1917" stroke-width="1.2"/>
        <g class="${flying ? 'qmaps-rotor-tail-spin' : ''}">
          <rect x="50" y="116.5" width="20" height="3" rx="1.5" fill="#1C1917"/>
          <rect x="58.5" y="108" width="3" height="20" rx="1.5" fill="#1C1917"/>
        </g>
        <polygon points="28,60 44,58 44,68 30,70" fill="#3A4132" stroke="#1C1917" stroke-width="1"/>
        <polygon points="92,60 76,58 76,68 90,70" fill="#3A4132" stroke="#1C1917" stroke-width="1"/>
        <circle cx="32" cy="64" r="3" fill="#1C1917" stroke="#A16207" stroke-width="0.9"/>
        <circle cx="88" cy="64" r="3" fill="#1C1917" stroke="#A16207" stroke-width="0.9"/>
        <path d="M60,22 C74,22 79,36 78,56 C77,74 71,86 60,88 C49,86 43,74 42,56 C41,36 46,22 60,22 Z"
              fill="url(#bhOlive)" stroke="#1C1917" stroke-width="1.6"/>
        <path d="M47,30 Q60,22 73,30 L71,44 Q60,39 49,44 Z" fill="url(#bhCanopy)" stroke="#0F172A" stroke-width="1.1"/>
        <rect x="47" y="47" width="10" height="24" rx="4" fill="#363C2E" stroke="#1C1917" stroke-width="1"/>
        <rect x="63" y="47" width="10" height="24" rx="4" fill="#363C2E" stroke="#1C1917" stroke-width="1"/>
        <ellipse cx="52" cy="70" rx="3.2" ry="2.2" fill="#0F172A"/>
        <ellipse cx="68" cy="70" rx="3.2" ry="2.2" fill="#0F172A"/>
        <circle cx="29" cy="64" r="1.8" fill="#EF4444"/>
        <circle cx="91" cy="64" r="1.8" fill="#22C55E"/>
        <circle cx="60" cy="58" r="52" fill="#0F172A" opacity="${blurOpacity}"/>
        <g class="${rotorClass}">
          <rect x="57" y="4" width="6" height="108" rx="3" fill="#27272A" stroke="#09090B" stroke-width="0.8"/>
          <rect x="57.5" y="6" width="5" height="9" rx="1" fill="#FACC15" opacity="0.85"/>
          <rect x="57.5" y="101" width="5" height="9" rx="1" fill="#FACC15" opacity="0.85"/>
          <rect x="6" y="55" width="108" height="6" rx="3" fill="#27272A" stroke="#09090B" stroke-width="0.8"/>
          <rect x="8" y="55.5" width="9" height="5" rx="1" fill="#FACC15" opacity="0.85"/>
          <rect x="103" y="55.5" width="9" height="5" rx="1" fill="#FACC15" opacity="0.85"/>
          <circle cx="60" cy="58" r="6.5" fill="#18181B" stroke="#71717A" stroke-width="1.4"/>
          <circle cx="60" cy="58" r="2.2" fill="#D4D4D8"/>
        </g>
      </svg>
    `;
  };

  window.getGoldenKeyMonsterSvg = function (w = 48, h = 74) {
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
  };

  // =======================================================================
  // 4. TOMBOL CEPAT 🚁 HELI & ANALOG CONTROL HUD
  // =======================================================================
  window.ensureHeliQuickButton = function () {
    const mapBox = document.getElementById('mapContainerBox');
    if (!mapBox) return;
    let hBtn = document.getElementById('qmapsHeliQuickBtn');
    if (!hBtn) {
      hBtn = document.createElement('button');
      hBtn.id = 'qmapsHeliQuickBtn';
      hBtn.type = 'button';
      hBtn.textContent = '🚁 HELI';
      hBtn.title = 'Naik / Terbangkan Helikopter Black Hawk';
      hBtn.style.cssText = 'position:absolute;right:12px;bottom:104px;z-index:45;height:32px;padding:0 11px;border-radius:8px;background:#3F6212;border:1px solid #FACC15;color:#FEF08A;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.36);';
      hBtn.onclick = () => window.toggleHelicopterPilotMode();
      mapBox.appendChild(hBtn);
    }
    hBtn.style.display = isGameEnabled() ? '' : 'none';
    hBtn.style.background = heliState.active ? '#DC2626' : '#3F6212';
  };

  function buildHeliHud() {
    if (document.getElementById('qmapsHeliHud')) return;
    const mapBox = document.getElementById('mapContainerBox') || document.body;
    const hud = document.createElement('div');
    hud.id = 'qmapsHeliHud';
    hud.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:55;display:none;';
    hud.innerHTML = `
      <div style="position:absolute;top:12px;left:50%;transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:999px;background:rgba(15,23,42,0.88);border:1.5px solid #FACC15;color:#F8FAFC;font-family:monospace;font-size:10.5px;font-weight:800;box-shadow:0 8px 20px rgba(0,0,0,0.45);">
        <span>🚁 UH-60</span>
        <span id="qmapsHeliAltText" style="color:#38BDF8;">ALT: 0m</span>
        <span id="qmapsHeliSpdText" style="color:#FDE047;">SPD: 0%</span>
        <button type="button" onclick="window.landAtNearestHelipad()" style="padding:2px 8px;border-radius:6px;border:none;background:#0284C7;color:#fff;font-size:9.5px;font-weight:800;cursor:pointer;">🛬 LAND WH</button>
        <button type="button" onclick="window.toggleHelicopterPilotMode(false)" style="padding:2px 8px;border-radius:6px;border:none;background:#EF4444;color:#fff;font-size:9.5px;font-weight:800;cursor:pointer;">✕</button>
      </div>

      <div id="qmapsHeliJoystickBase" style="position:absolute;left:56px;bottom:24px;width:112px;height:112px;border-radius:999px;background:rgba(15,23,42,0.72);border:2px solid rgba(250,204,21,0.75);pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 18px rgba(0,0,0,0.55);">
        <div id="qmapsHeliJoystickKnob" style="width:46px;height:46px;border-radius:999px;background:radial-gradient(circle at 35% 35%,#FDE047,#B45309);border:2px solid #FEF9C3;box-shadow:0 4px 12px rgba(0,0,0,0.5);cursor:grab;"></div>
        <span style="position:absolute;top:4px;font-size:8px;color:#CBD5E1;font-weight:900;">MAJU</span>
        <span style="position:absolute;bottom:4px;font-size:8px;color:#CBD5E1;font-weight:900;">MUNDUR</span>
        <span style="position:absolute;left:6px;font-size:9px;color:#CBD5E1;font-weight:900;">↺</span>
        <span style="position:absolute;right:6px;font-size:9px;color:#CBD5E1;font-weight:900;">↻</span>
      </div>

      <div style="position:absolute;right:18px;bottom:148px;pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:6px;">
        <button type="button" id="qmapsHeliUpBtn" style="width:74px;padding:7px 0;border-radius:10px;border:1.5px solid #38BDF8;background:rgba(2,132,199,0.9);color:#fff;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.4);">⬆ NAIK</button>
        <button type="button" id="qmapsHeliDownBtn" style="width:74px;padding:7px 0;border-radius:10px;border:1.5px solid #94A3B8;background:rgba(30,41,59,0.9);color:#fff;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.4);">⬇ TURUN</button>
        <div style="display:flex;flex-direction:column;align-items:center;padding:4px 8px;border-radius:10px;background:rgba(15,23,42,0.82);border:1px solid rgba(255,255,255,0.22);">
          <span style="font-size:8px;color:#FDE047;font-weight:900;">THROTTLE</span>
          <input id="qmapsHeliThrottleRange" type="range" min="0" max="100" value="35" style="width:66px;accent-color:#FACC15;cursor:pointer;"/>
        </div>
        <button type="button" onclick="window.fireFromHelicopter('bazooka')" style="width:82px;padding:8px 0;border-radius:999px;border:2px solid #FEF08A;background:linear-gradient(135deg,#DC2626,#7F1D1D);color:#fff;font-size:10px;font-weight:900;cursor:pointer;box-shadow:0 0 16px rgba(239,68,68,0.7);">☢️ BAZOKA</button>
      </div>
    `;
    mapBox.appendChild(hud);

    const base = document.getElementById('qmapsHeliJoystickBase');
    const knob = document.getElementById('qmapsHeliJoystickKnob');
    let dragging = false;
    const maxR = 36;

    const updateStick = (clientX, clientY) => {
      const rect = base.getBoundingClientRect();
      let dx = clientX - (rect.left + rect.width / 2);
      let dy = clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      heliState.steer = dx / maxR;
      heliState.throttle = -dy / maxR;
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
      const glMap = getGlMap();
      if (!heliState.active || !glMap || !isGameEnabled()) { heliState.rafId = null; return; }
      const dt = Math.min(0.08, (now - heliState.lastTs) / 1000);
      heliState.lastTs = now;

      if (heliState.climb !== 0) {
        heliState.altitude = Math.max(0, Math.min(100, heliState.altitude + heliState.climb * 45 * dt));
        heliState.landed = heliState.altitude <= 2;
      }

      const sliderVal = Number(document.getElementById('qmapsHeliThrottleRange')?.value || 35);
      const speedFactor = (0.3 + sliderVal / 100 * 1.9);

      if (Math.abs(heliState.steer) > 0.08) {
        heliState.heading = (heliState.heading + heliState.steer * 95 * dt + 360) % 360;
      }

      let moveSpd = 0;
      if (Math.abs(heliState.throttle) > 0.08 && !heliState.landed) {
        const rad = (heliState.heading * Math.PI) / 180;
        const stepDeg = 0.00055 * speedFactor * heliState.throttle * dt;
        heliState.lng += Math.sin(rad) * stepDeg;
        heliState.lat += Math.cos(rad) * stepDeg;
        moveSpd = Math.round(Math.abs(heliState.throttle) * sliderVal);
      }
      heliState.speed = moveSpd;

      if (heliMarker) heliMarker.setLngLat([heliState.lng, heliState.lat]);
      const altEl = document.getElementById('qmapsHeliAltText');
      const spdEl = document.getElementById('qmapsHeliSpdText');
      if (altEl) altEl.textContent = `ALT: ${Math.round(heliState.altitude * 4)}m`;
      if (spdEl) spdEl.textContent = `SPD: ${heliState.speed}%`;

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

  window.refreshHelicopterSvg = function () {
    if (!heliEl) return;
    heliEl.innerHTML = `
      <div class="qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;">
        <div style="margin-bottom:2px;padding:1.5px 7px;border-radius:999px;background:rgba(15,23,42,0.88);color:#FDE047;font-size:8px;font-weight:900;border:1px solid #FACC15;white-space:nowrap;">
          ${heliState.active && !heliState.landed ? '🚁 FLYING' : '🚁 KLIK TERBANG'}
        </div>
        ${window.getBlackHawkHeliSvg(92, 108, !heliState.landed)}
      </div>
    `;
  };

  window.renderHelicopterMarker = function () {
    const glMap = getGlMap();
    if (!glMap || !isGameEnabled()) return;
    window.ensureQmapsGameStyles();
    window.ensureHeliQuickButton();
    if (!heliMarker) {
      heliEl = document.createElement('div');
      heliEl.style.cssText = 'cursor:pointer;pointer-events:auto;display:flex;flex-direction:column;align-items:center;';
      heliEl.title = 'Klik untuk Terbangkan Helikopter Black Hawk!';
      heliEl.addEventListener('click', (e) => {
        e.stopPropagation();
        window.toggleHelicopterPilotMode(true);
      });
      window.refreshHelicopterSvg();
      heliMarker = new window.maplibregl.Marker({ element: heliEl, anchor: 'center' })
        .setLngLat([heliState.lng, heliState.lat])
        .addTo(glMap);
    } else {
      heliMarker.setLngLat([heliState.lng, heliState.lat]);
      window.refreshHelicopterSvg();
    }
  };

  window.toggleHelicopterPilotMode = function (forceState) {
    if (!getGlMap() || !isGameEnabled()) return;
    buildHeliHud();
    const next = typeof forceState === 'boolean' ? forceState : !heliState.active;
    heliState.active = next;
    if (typeof window.__setQmapsFollowDeviceMode === 'function') window.__setQmapsFollowDeviceMode(!next);

    const hud = document.getElementById('qmapsHeliHud');
    const qBtn = document.getElementById('qmapsHeliQuickBtn');
    if (hud) hud.style.display = next ? 'block' : 'none';
    if (qBtn) qBtn.style.background = next ? '#DC2626' : '#3F6212';

    if (next) {
      getAudioContext();
      if (heliState.altitude < 18) { heliState.altitude = 24; heliState.landed = false; }
      window.refreshHelicopterSvg();
      startHeliPhysicsLoop();
      if (typeof showToast === 'function') showToast('🚁 Mode Pilot Black Hawk aktif! Gunakan Analog & Naik/Turun.', 'success');
    } else {
      updateHeliRotorSound(false);
      window.refreshHelicopterSvg();
      if (heliState.rafId) { cancelAnimationFrame(heliState.rafId); heliState.rafId = null; }
    }
  };

  window.landAtNearestHelipad = function () {
    const pads = window.QMAPS_HELIPAD_LOCATIONS;
    let best = pads[0], minD = Infinity;
    pads.forEach(hp => {
      const d = typeof window.calcDistanceMeters === 'function'
        ? (window.calcDistanceMeters(heliState.lat, heliState.lng, hp.lat, hp.lng) || 0)
        : Math.hypot(heliState.lat - hp.lat, heliState.lng - hp.lng);
      if (d < minD) { minD = d; best = hp; }
    });
    heliState.lat = best.lat;
    heliState.lng = best.lng;
    heliState.altitude = 0;
    heliState.landed = true;
    heliState.speed = 0;
    heliState.homeCode = best.code;
    if (heliMarker) heliMarker.setLngLat([best.lng, best.lat]);
    window.refreshHelicopterSvg();
    updateHeliRotorSound(false);
    const glMap = getGlMap();
    if (glMap) glMap.easeTo({ center: [best.lng, best.lat], zoom: 17.5, pitch: 58, duration: 850 });
    if (typeof showToast === 'function') showToast(`🛬 Helikopter mendarat di ${best.name}`, 'success');
  };

  // =======================================================================
  // 5. EFEK LEDAKAN NUKLIR & PROYEKTIL SLOW-MOTION DI ATAS PETA
  // =======================================================================
  window.spawnNuclearExplosionOnMap = function (targetLng, targetLat, isNuke = true) {
    const glMap = getGlMap();
    if (!glMap) return;
    window.ensureQmapsGameStyles();
    const mapBox = document.getElementById('mapContainerBox') || document.body;
    const pt = glMap.project([targetLng, targetLat]);

    const fxWrap = document.createElement('div');
    fxWrap.style.cssText = `position:absolute;left:${pt.x}px;top:${pt.y}px;width:0;height:0;pointer-events:none;z-index:70;`;
    mapBox.appendChild(fxWrap);

    if (isNuke) {
      playNuclearBoomSound();
      mapBox.classList.remove('qmaps-screen-shake');
      void mapBox.offsetWidth;
      mapBox.classList.add('qmaps-screen-shake');

      const flash = document.createElement('div');
      flash.style.cssText = 'position:fixed;inset:0;background:#FFFFFF;opacity:0;pointer-events:none;z-index:9990;animation:qmapsFlashBang 0.95s ease-out forwards;';
      document.body.appendChild(flash);
      setTimeout(() => flash.remove(), 1000);

      const stem = document.createElement('div');
      stem.style.cssText = 'position:absolute;left:0;top:0;width:62px;height:130px;border-radius:30px 30px 10px 10px;background:radial-gradient(circle at 50% 25%,#FEF08A 0%,#F97316 45%,#7C2D12 85%,#1C1917 100%);filter:blur(2px);animation:qmapsMushroomStem 2.9s cubic-bezier(0.14,0.78,0.22,1) forwards;';
      fxWrap.appendChild(stem);

      const cap = document.createElement('div');
      cap.style.cssText = 'position:absolute;left:0;top:0;width:190px;height:98px;border-radius:999px;background:radial-gradient(circle at 50% 60%,#FFFFFF 0%,#FEF08A 28%,#F97316 58%,#B91C1C 80%,#292524 100%);box-shadow:0 0 60px rgba(249,115,22,0.95);filter:blur(2px);animation:qmapsMushroomCap 3.1s cubic-bezier(0.12,0.76,0.22,1) forwards;';
      fxWrap.appendChild(cap);
    }

    (isNuke ? [0, 200] : [0]).forEach(d => {
      setTimeout(() => {
        const ring = document.createElement('div');
        ring.style.cssText = `position:absolute;left:0;top:0;width:${isNuke ? 90 : 54}px;height:${isNuke ? 90 : 54}px;border-radius:999px;border:${isNuke ? 12 : 6}px solid ${isNuke ? '#FFFFFF' : '#FEF08A'};animation:qmapsShockwave ${isNuke ? 1.9 : 1.3}s cubic-bezier(0.16,1,0.3,1) forwards;`;
        fxWrap.appendChild(ring);
      }, d);
    });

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
  };

  window.launchProjectileOnMap = function (fromLng, fromLat, toLng, toLat, weapon = 'bazooka', onImpact) {
    const glMap = getGlMap();
    if (!glMap) return;
    const isNuke = weapon === 'bazooka';
    if (isNuke) playBazookaLaunchSound();
    else playSmgShotSound();

    const projEl = document.createElement('div');
    const heading = typeof window.calcBearingDegrees === 'function'
      ? window.calcBearingDegrees(fromLat, fromLng, toLat, toLng)
      : 0;
    projEl.style.cssText = isNuke
      ? `width:38px;height:12px;border-radius:999px;background:linear-gradient(90deg,#7F1D1D 0%,#DC2626 25%,#F97316 58%,#FEF08A 86%,#FFFFFF 100%);box-shadow:0 0 18px #F97316,0 0 34px #FEF08A;transform:rotate(${heading - 90}deg);`
      : `width:22px;height:5px;border-radius:999px;background:linear-gradient(90deg,#F97316,#FACC15,#FFFFFF);box-shadow:0 0 12px #FACC15;transform:rotate(${heading - 90}deg);`;

    const projMarker = new window.maplibregl.Marker({ element: projEl, anchor: 'center' })
      .setLngLat([fromLng, fromLat])
      .addTo(glMap);

    const durMs = isNuke ? 1650 : 720;
    const t0 = performance.now();

    const step = (now) => {
      const p = Math.min(1, (now - t0) / durMs);
      projMarker.setLngLat([fromLng + (toLng - fromLng) * p, fromLat + (toLat - fromLat) * p]);
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        projMarker.remove();
        window.spawnNuclearExplosionOnMap(toLng, toLat, isNuke);
        if (typeof onImpact === 'function') onImpact();
      }
    };
    requestAnimationFrame(step);
  };

  window.fireFromHelicopter = function (weapon = 'bazooka') {
    if (!getGlMap() || !isGameEnabled()) return;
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
  // 6. MONSTER KUNCI EMAS + TEROPONG LOCK TARGET (AUTO-CLOSE SAAT SHOOT)
  // =======================================================================
  function getHighTrafficHotspots() {
    const outlets = (window.state?.outlets || []).filter(o => o.lat !== null && o.lng !== null && !isNaN(o.lat) && !isNaN(o.lng));
    if (outlets.length < 3) return getWarehouses().map(wh => ({ lat: wh.lat, lng: wh.lng, count: 1, label: wh.label }));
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
    activeKeyMonsterSpot = null;
    isKeyMonsterFrozen = false;
  }

  window.closeKeyMonsterScope = function () {
    document.getElementById('qmapsKeyScopeOverlay')?.remove();
    isKeyMonsterFrozen = false;
  };

  window.selectScopeWeapon = function (weaponKey) {
    selectedWeapon = weaponKey === 'smg' ? 'smg' : 'bazooka';
    const bSmg = document.getElementById('qmapsBtnWpnSmg');
    const bBz  = document.getElementById('qmapsBtnWpnBazooka');
    const sBtn = document.getElementById('qmapsShootBtn');
    if (bSmg) bSmg.style.background = selectedWeapon === 'smg' ? '#D97706' : 'rgba(15,23,42,0.75)';
    if (bBz)  bBz.style.background  = selectedWeapon === 'bazooka' ? '#DC2626' : 'rgba(15,23,42,0.75)';
    if (sBtn) sBtn.textContent = selectedWeapon === 'bazooka' ? '☢️ FIRE BAZOOKA' : '🔥 SHOOT SMG';
  };

  window.fireKeyMonsterShoot = function () {
    const glMap = getGlMap();
    if (!activeKeyMonsterMarker || !glMap) { window.closeKeyMonsterScope(); return; }
    const targetLL = activeKeyMonsterMarker.getLngLat();
    const shooterLng = heliState.active ? heliState.lng : (window.state?.lng ?? targetLL.lng - 0.0018);
    const shooterLat = heliState.active ? heliState.lat : (window.state?.lat ?? targetLL.lat - 0.0018);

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
    if (!activeKeyMonsterMarker || !isGameEnabled()) return;
    window.ensureQmapsGameStyles();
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
        <div class="qmaps-key-monster-float">${window.getGoldenKeyMonsterSvg(92, 144)}</div>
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
    const glMap = getGlMap();
    if (!glMap || !isMapVisible() || isKeyMonsterFrozen || !isGameEnabled()) return;
    window.ensureQmapsGameStyles();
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
    wrap.innerHTML = `<div class="qmaps-km-scalable" style="position:relative;display:flex;flex-direction:column;align-items:center;"><div class="qmaps-key-pulse-ring"></div><div class="qmaps-km-label" style="margin-bottom:2px;padding:1.5px 7px;border-radius:999px;background:rgba(15,23,42,0.92);color:#FDE047;font-size:8.5px;font-weight:900;border:1px solid #FACC15;white-space:nowrap;">🎯 KLIK TEMBAK (${spot.count})</div><div class="qmaps-key-monster-float">${window.getGoldenKeyMonsterSvg(48, 74)}</div><div class="qmaps-key-monster-shadow" style="width:28px;height:7px;border-radius:999px;background:#020617;margin-top:2px;"></div></div>`;
    wrap.addEventListener('click', (e) => { e.stopPropagation(); window.openKeyMonsterScope(); });

    activeKeyMonsterMarker = new window.maplibregl.Marker({ element: wrap, anchor: 'bottom' }).setLngLat([sLng, sLat]).addTo(glMap);
    requestAnimationFrame(() => { wrap.style.opacity = '1'; });
    const t0 = performance.now(), dur = 18000;
    const step = (now) => {
      if (!activeKeyMonsterMarker || !getGlMap() || !isMapVisible() || !isGameEnabled()) { removeActiveKeyMonster(); return; }
      if (isKeyMonsterFrozen) { keyMonsterRaf = requestAnimationFrame(step); return; }
      const p = Math.min(1, (now - t0) / dur);
      activeKeyMonsterMarker.setLngLat([sLng + (eLng - sLng) * p, sLat + (eLat - sLat) * p]);
      if (p >= 0.88) wrap.style.opacity = '0';
      if (p < 1) keyMonsterRaf = requestAnimationFrame(step);
      else setTimeout(() => { if (!isKeyMonsterFrozen) removeActiveKeyMonster(); }, 850);
    };
    keyMonsterRaf = requestAnimationFrame(step);
  };

  window.startKeyMonsterScheduler = function () {
    if (keyMonsterTimer || !isGameEnabled()) return;
    setTimeout(() => window.spawnFloatingKeyMonster(), 3500);
    keyMonsterTimer = setInterval(() => {
      if (isMapVisible() && isGameEnabled() && !isKeyMonsterFrozen && !activeKeyMonsterMarker) {
        window.spawnFloatingKeyMonster();
      }
    }, 24000);
  };

  // =======================================================================
  // 7. TOGGLE AKTIF / NONAKTIF SELURUH MODUL GAME (TOMBOL GAME: ON/OFF)
  // =======================================================================
  window.setQmapsGameModuleActive = function (active) {
    const glMap = getGlMap();
    window.__QMAPS_GAME_ENABLED__ = Boolean(active);

    if (!active) {
      if (keyMonsterTimer) { clearInterval(keyMonsterTimer); keyMonsterTimer = null; }
      removeActiveKeyMonster();
      window.closeKeyMonsterScope();
      if (heliState.active) window.toggleHelicopterPilotMode(false);
      updateHeliRotorSound(false);
      document.getElementById('qmapsHeliHud')?.remove();
      document.getElementById('qmapsHeliQuickBtn')?.remove();
      if (heliMarker) { heliMarker.remove(); heliMarker = null; heliEl = null; }
      if (glMap) {
        ['qmaps-helipads-3d-layer', 'qmaps-helipads-symbol'].forEach(id => {
          if (glMap.getLayer(id)) glMap.setLayoutProperty(id, 'visibility', 'none');
        });
      }
    } else {
      if (glMap) {
        window.renderHelipadsOnMap(glMap);
        ['qmaps-helipads-3d-layer', 'qmaps-helipads-symbol'].forEach(id => {
          if (glMap.getLayer(id)) glMap.setLayoutProperty(id, 'visibility', 'visible');
        });
      }
      window.ensureHeliQuickButton();
      window.renderHelicopterMarker();
      window.startKeyMonsterScheduler();
    }
  };
})();