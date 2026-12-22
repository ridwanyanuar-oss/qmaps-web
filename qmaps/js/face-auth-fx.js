// =========================================================================
// QMAPS MODULE: FACE AUTH VISUAL & AUDIO FX (SEPARATED FROM face-auth.js)
// Includes: Audio/Heartbeat, Geo-Lock Maps (Globe+Leaflet), Data Rain,
//           DNA Double Helix, Radar Sweep, ECG Wave & X-Ray Skull Overlay
// =========================================================================
(function () {
  if (window.__QMAPS_FACE_AUTH_FX_LOADED__) return;
  window.__QMAPS_FACE_AUTH_FX_LOADED__ = true;

  const FACE_SCAN_AUDIO_URL = 'assets/face-scan.mp3';
  const FACE_SCAN_BASE_VOL = 0.14;
  const FACE_SCAN_DUCK_VOL = 0.04;
  const XRAY_FRONT_IMG_URL = 'assets/xray-skull-front.png';
  const XRAY_SIDE_IMG_URL  = 'assets/xray-skull-side.png';

  const XRAY_CAL = {
    frontCropY: 1.0, frontWScale: 1.96, frontHScale: 2.44, frontEyeY: 0.372, frontMinAspect: 0.78, frontMaxAspect: 0.96,
    sideCropY: 1.0,  sideWScale: 1.88,  sideHScale: 2.68,  sideEyeX: 0.65,   sideEyeY: 0.375,
    eyeOffsetY: 0, noseOffsetY: 0, lipOffsetY: 0
  };

  const xrayFrontImg = new Image();
  const xraySideImg  = new Image();
  let xrayFrontReady = false;
  let xraySideReady  = false;
  xrayFrontImg.onload = () => { xrayFrontReady = true; };
  xrayFrontImg.onerror = () => { xrayFrontReady = false; };
  xrayFrontImg.src = XRAY_FRONT_IMG_URL;
  xraySideImg.onload = () => { xraySideReady = true; };
  xraySideImg.onerror = () => { xraySideReady = false; };
  xraySideImg.src = XRAY_SIDE_IMG_URL;

  const MESH_EDGES = [
    [17,27],[19,27],[21,27],[22,27],[24,27],[26,27],
    [17,36],[19,37],[21,39],[22,42],[24,44],[26,45],
    [0,36],[1,36],[2,31],[3,31],[4,48],[5,48],[6,59],[7,58],[8,57],
    [16,45],[15,45],[14,35],[13,35],[12,54],[11,54],[10,55],[9,56],
    [36,31],[39,27],[39,29],[39,31],[42,27],[42,29],[42,35],[45,35],
    [31,48],[32,49],[33,51],[34,53],[35,54],
    [30,31],[30,35],[30,48],[30,54],[27,30]
  ];

  let faceScanAudioEl = null;
  let sharedAudioCtx = null;
  let heartbeatTimer = null;
  let faceScanDuckTimer = null;

  let globeMapInstance = null;
  let streetMapInstance = null;
  let geoUpdateTimer = null;
  let geoInitDelayTimer = null;
  let globeSpinLockTimer = null;
  let geoResizeRef = null;

  let xraySideBlend = 0;
  let xraySideDir = 1;
  let ecgWaveHistory = [];
  let dataRainRafId = null;
  let dataRainNodes = [];
  let dataRainOpacity = 0;
  let resizeHandlerRef = null;

  function getAudioCtx() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
      return sharedAudioCtx;
    } catch (_) {
      return null;
    }
  }

  function startFaceScanAudio() {
    try {
      if (!faceScanAudioEl) {
        faceScanAudioEl = new Audio(FACE_SCAN_AUDIO_URL);
        faceScanAudioEl.loop = true;
        faceScanAudioEl.volume = FACE_SCAN_BASE_VOL;
      }
      faceScanAudioEl.volume = FACE_SCAN_BASE_VOL;
      faceScanAudioEl.currentTime = 0;
      const p = faceScanAudioEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => playBiometricSfx('init'));
    } catch (_) {
      playBiometricSfx('init');
    }
  }

  function stopFaceScanAudio() {
    if (faceScanDuckTimer) { clearTimeout(faceScanDuckTimer); faceScanDuckTimer = null; }
    if (!faceScanAudioEl) return;
    try {
      faceScanAudioEl.pause();
      faceScanAudioEl.currentTime = 0;
      faceScanAudioEl.volume = FACE_SCAN_BASE_VOL;
    } catch (_) {}
  }

  function playBiometricSfx(type) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const playTone = (freq, startOffset, duration, vol = 0.09, wave = 'sine', endFreq = null) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      } catch (_) {}
    };

    if (type === 'init') { playTone(440, 0, 0.14, 0.07, 'triangle', 880); playTone(660, 0.12, 0.18, 0.08, 'sine', 1120); }
    else if (type === 'tick') { playTone(940, 0, 0.07, 0.04, 'sine', 1320); }
    else if (type === 'lock') { playTone(1240, 0, 0.06, 0.05, 'triangle', 1560); }
    else if (type === 'granted') {
      playTone(523.25, 0, 0.16, 0.11, 'triangle');
      playTone(659.25, 0.09, 0.18, 0.12, 'triangle');
      playTone(783.99, 0.18, 0.22, 0.13, 'triangle');
      playTone(1046.50, 0.28, 0.42, 0.15, 'sine');
    } else if (type === 'denied') {
      playTone(260, 0, 0.22, 0.12, 'sawtooth', 170);
      playTone(210, 0.24, 0.32, 0.13, 'sawtooth', 130);
    }
  }

  function playSingleHeartThump(freqStart, freqEnd, gainPeak, duration, offsetSec = 0) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + offsetSec;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const boost = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqStart, t0);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + duration);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(360, t0);
      boost.gain.setValueAtTime(2.0, t0);
      comp.threshold.setValueAtTime(-3, t0);
      comp.knee.setValueAtTime(4, t0);
      comp.ratio.setValueAtTime(10, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(boost);
      boost.connect(comp);
      comp.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    } catch (_) {}
  }

  function startHeartbeatAudio(getState) {
    stopHeartbeatAudio();
    const tick = () => {
      const st = getState();
      if (!st.running || !document.getElementById('qmapsFaceAuthModal')) return;
      const bpm = Math.max(48, Math.min(165, st.bpm || 72));
      const intervalMs = Math.round(60000 / bpm);
      if (st.visible) {
        if (faceScanAudioEl && !faceScanAudioEl.paused) {
          faceScanAudioEl.volume = FACE_SCAN_DUCK_VOL;
          if (faceScanDuckTimer) clearTimeout(faceScanDuckTimer);
          faceScanDuckTimer = setTimeout(() => {
            if (faceScanAudioEl && !faceScanAudioEl.paused) faceScanAudioEl.volume = FACE_SCAN_BASE_VOL;
          }, Math.min(420, Math.round(intervalMs * 0.45)));
        }
        playSingleHeartThump(105, 44, 2.70, 0.20, 0);
        playSingleHeartThump(136, 58, 1.84, 0.16, Math.min(0.24, intervalMs * 0.00027));
      }
      heartbeatTimer = setTimeout(tick, intervalMs);
    };
    tick();
  }

  function stopHeartbeatAudio() {
    if (heartbeatTimer) { clearTimeout(heartbeatTimer); heartbeatTimer = null; }
    if (faceScanDuckTimer) { clearTimeout(faceScanDuckTimer); faceScanDuckTimer = null; }
  }

  function speakBotVoice(text, options = {}) {
    if (typeof window.playQmapsVoice === 'function') return window.playQmapsVoice(text, options);
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return resolve();
      try {
        if (options.interrupt !== false) window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 1.0;
        utter.pitch = 1.0;
        utter.volume = 0.85;
        const voices = window.speechSynthesis.getVoices();
        const preferred = voices.find(v =>
          /en[-_](US|GB)/i.test(v.lang) && /(Google|Microsoft|Samantha|Daniel|Zira|David|Natural|Neural)/i.test(v.name)
        ) || voices.find(v => /en/i.test(v.lang));
        if (preferred) utter.voice = preferred;
        let finished = false;
        const done = () => { if (!finished) { finished = true; resolve(); } };
        utter.onend = done;
        utter.onerror = done;
        setTimeout(done, Math.max(1800, text.length * 75));
        window.speechSynthesis.speak(utter);
      } catch (_) {
        resolve();
      }
    });
  }

  function getGeoFullscreenBgHtml() {
    return `
      <div class="qmaps-geo-bg-layer" aria-hidden="true">
        <div class="qmaps-geo-half qmaps-geo-half-left"><div id="faGlobeSatMap" class="qmaps-geo-half-map"></div></div>
        <div class="qmaps-geo-half qmaps-geo-half-right">
          <div id="faStreetZoomMap" class="qmaps-geo-half-map"></div>
          <div class="qmaps-geo-ping"></div>
          <div class="qmaps-geo-crosshair"></div>
        </div>
      </div>
      <div class="qmaps-geo-vignette" aria-hidden="true"></div>
      <div id="faTerminalLogBox" class="qmaps-terminal-log" aria-hidden="true"></div>
      <div id="faSessionWatermark" class="qmaps-session-watermark" aria-hidden="true"></div>
      <div class="qmaps-geo-hud-tag qmaps-geo-hud-tag-left">
        <span>🌐 GLOBE</span>
        <span id="faGlobeStatusBadge" class="qmaps-geo-badge is-spinning">SPINNING</span>
        <span id="faGlobeCoordsText">SCANNING...</span>
      </div>
      <div class="qmaps-geo-hud-tag qmaps-geo-hud-tag-right">
        <span>🗺️ STREET [DARK]</span>
        <span id="faStreetStatusBadge" class="qmaps-geo-badge is-spinning">ZOOMING</span>
        <span id="faStreetCoordsText">LOCATING...</span>
      </div>
    `;
  }

  function resolveCurrentCoords() {
    const hasStateGps = typeof state !== 'undefined' && state.lat !== null && state.lng !== null && !isNaN(Number(state.lat)) && !isNaN(Number(state.lng));
    return hasStateGps
      ? { lat: Number(state.lat), lng: Number(state.lng), locked: Boolean(state.gpsLocked) }
      : { lat: -3.319437, lng: 114.590755, locked: false };
  }

  function updateGeoLockReadout(coords, isLocking = false) {
    const latStr = coords.lat.toFixed(5);
    const lngStr = coords.lng.toFixed(5);
    const gBadge = document.getElementById('faGlobeStatusBadge');
    const sBadge = document.getElementById('faStreetStatusBadge');
    const gText = document.getElementById('faGlobeCoordsText');
    const sText = document.getElementById('faStreetCoordsText');
    if (gBadge) { gBadge.textContent = isLocking ? 'SPINNING' : (coords.locked ? 'LOCKED' : 'LIVE'); gBadge.className = `qmaps-geo-badge${isLocking ? ' is-spinning' : ''}`; }
    if (sBadge) { sBadge.textContent = isLocking ? 'ZOOMING' : (coords.locked ? 'LOCKED' : 'LIVE'); sBadge.className = `qmaps-geo-badge${isLocking ? ' is-spinning' : ''}`; }
    if (gText) gText.textContent = `${latStr}, ${lngStr}`;
    if (sText) sText.textContent = `${latStr}, ${lngStr} • Z16`;
  }

  function destroyGeoLockMaps() {
    if (geoInitDelayTimer) { clearTimeout(geoInitDelayTimer); geoInitDelayTimer = null; }
    if (globeSpinLockTimer) { clearTimeout(globeSpinLockTimer); globeSpinLockTimer = null; }
    if (geoUpdateTimer) { clearInterval(geoUpdateTimer); geoUpdateTimer = null; }
    if (geoResizeRef) { window.removeEventListener('resize', geoResizeRef); geoResizeRef = null; }
    if (globeMapInstance) {
      try {
        if (typeof globeMapInstance._destructor === 'function') globeMapInstance._destructor();
        else if (typeof globeMapInstance.remove === 'function') globeMapInstance.remove();
      } catch (_) {}
      globeMapInstance = null;
    }
    if (streetMapInstance) { try { streetMapInstance.remove(); } catch (_) {} streetMapInstance = null; }
  }

  async function initGeoLockMaps(onVerified) {
    if (geoUpdateTimer) { clearInterval(geoUpdateTimer); geoUpdateTimer = null; }
    const globeEl = document.getElementById('faGlobeSatMap');
    const streetEl = document.getElementById('faStreetZoomMap');
    if (!globeEl || !streetEl) return;

    const coords = resolveCurrentCoords();
    updateGeoLockReadout(coords, true);

    if (typeof window.L !== 'undefined') {
      try {
        streetMapInstance = L.map(streetEl, {
          center: [coords.lat, coords.lng], zoom: 5, zoomControl: false, attributionControl: false,
          dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false
        });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(streetMapInstance);
        setTimeout(() => {
          try {
            streetMapInstance?.invalidateSize();
            streetMapInstance?.flyTo([coords.lat, coords.lng], 16, { animate: true, duration: 2.2 });
          } catch (_) {}
        }, 250);
      } catch (_) {}
    }

    try {
      if (typeof window.Globe === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
        await window.loadExternalScriptOnce('https://unpkg.com/globe.gl@2.35.1/dist/globe.gl.min.js');
      }
      if (typeof window.Globe !== 'undefined' && document.getElementById('faGlobeSatMap')) {
        globeEl.innerHTML = '';
        const globe = window.Globe()(globeEl)
          .width(globeEl.clientWidth || Math.floor(window.innerWidth / 2))
          .height(globeEl.clientHeight || window.innerHeight)
          .backgroundColor('rgba(0,0,0,0)')
          .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
          .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
          .showAtmosphere(true).atmosphereColor('#38bdf8').atmosphereAltitude(0.24)
          .ringsData([{ lat: coords.lat, lng: coords.lng, maxR: 10, propagationSpeed: 2.8, repeatPeriod: 950 }])
          .ringColor(() => '#34d399')
          .pointsData([{ lat: coords.lat, lng: coords.lng, size: 0.7, color: '#38bdf8' }])
          .pointAltitude(0.04).pointRadius('size').pointColor('color');
        const controls = globe.controls();
        controls.enableZoom = false; controls.enablePan = false;
        controls.autoRotate = true; controls.autoRotateSpeed = 8.5;
        globe.pointOfView({ lat: 12, lng: coords.lng - 140, altitude: 2.9 }, 0);
        globeMapInstance = globe;

        globeSpinLockTimer = setTimeout(() => {
          if (!globeMapInstance) return;
          const target = resolveCurrentCoords();
          try {
            globeMapInstance.controls().autoRotate = false;
            globeMapInstance
              .ringsData([{ lat: target.lat, lng: target.lng, maxR: 10, propagationSpeed: 2.8, repeatPeriod: 950 }])
              .pointsData([{ lat: target.lat, lng: target.lng, size: 0.7, color: '#38bdf8' }])
              .pointOfView({ lat: target.lat, lng: target.lng, altitude: 1.45 }, 1700);
          } catch (_) {}
          updateGeoLockReadout(target, false);
          if (typeof onVerified === 'function') onVerified();
        }, 1200);
      }
    } catch (_) {
      updateGeoLockReadout(coords, false);
    }

    geoResizeRef = () => {
      try {
        if (globeMapInstance && globeEl) {
          globeMapInstance.width(globeEl.clientWidth || Math.floor(window.innerWidth / 2));
          globeMapInstance.height(globeEl.clientHeight || window.innerHeight);
        }
      } catch (_) {}
      try { streetMapInstance?.invalidateSize(); } catch (_) {}
    };
    window.addEventListener('resize', geoResizeRef);

    geoUpdateTimer = setInterval(() => {
      if (!document.getElementById('qmapsFaceAuthModal')) { destroyGeoLockMaps(); return; }
      const nextCoords = resolveCurrentCoords();
      updateGeoLockReadout(nextCoords, false);
      try {
        if (globeMapInstance && !globeMapInstance.controls().autoRotate) {
          globeMapInstance
            .ringsData([{ lat: nextCoords.lat, lng: nextCoords.lng, maxR: 10, propagationSpeed: 2.8, repeatPeriod: 950 }])
            .pointsData([{ lat: nextCoords.lat, lng: nextCoords.lng, size: 0.7, color: '#38bdf8' }])
            .pointOfView({ lat: nextCoords.lat, lng: nextCoords.lng, altitude: 1.45 }, 700);
        }
      } catch (_) {}
      try { streetMapInstance?.panTo([nextCoords.lat, nextCoords.lng], { animate: true, duration: 0.6 }); } catch (_) {}
    }, 3500);
  }

  function scheduleGeoLockMaps(onVerified, delayMs = 550) {
    if (geoInitDelayTimer) clearTimeout(geoInitDelayTimer);
    geoInitDelayTimer = setTimeout(() => {
      if (document.getElementById('qmapsFaceAuthModal')) initGeoLockMaps(onVerified);
    }, delayMs);
  }

  function randomTelemetryToken(nik, hash, bpm) {
    const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const flt = () => (Math.random() * 1.9999 - 0.9999).toFixed(4);
    const pct = () => (82 + Math.random() * 17.9).toFixed(1) + '%';
    const pool = [`0x${hex()}`, flt(), `${Math.floor(100000 + Math.random() * 899999)}`, `[${flt()}, ${flt()}]`, `CRN:${hex()}`, `ORB:${pct()}`, `VAS:${pct()}`, `ZYG:${(Math.random() * 9 + 1).toFixed(2)}mm`, `MND:${hex()}`, `XRY:${pct()}`, `D128:${flt()}`, `NIK:${nik || 'AUTH'}`, `SHA:${(hash || '----').slice(0, 4)}`, `BPM:${bpm || 72}`];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function initDataNodes(w, h, nik, hash, bpm) {
    const count = Math.min(130, Math.max(65, Math.floor((w * h) / 14000)));
    dataRainNodes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.45,
      text: randomTelemetryToken(nik, hash, bpm),
      size: 9 + Math.floor(Math.random() * 4), alpha: 0.35 + Math.random() * 0.58,
      refreshTick: Math.floor(Math.random() * 45) + 12, age: Math.floor(Math.random() * 30), isBright: Math.random() < 0.25
    }));
  }

  function drawDnaDoubleHelix(ctx, xCenter, yTop, height, timeSec, alpha) {
    if (alpha <= 0.02 || height < 80) return;
    const rungColors = ['rgba(244,63,94,0.78)', 'rgba(56,189,248,0.80)', 'rgba(251,146,60,0.78)', 'rgba(248,250,252,0.75)'];
    const dotPalette = ['#f43f5e', '#38bdf8', '#fb923c', '#f8fafc'];
    ctx.save(); ctx.globalAlpha = alpha;
    const steps = 22, amp = 24, dy = height / steps;
    const s1 = [], s2 = [];
    for (let i = 0; i < steps; i++) {
      const y = yTop + i * dy, phase = timeSec * 1.9 + i * 0.42;
      const x1 = xCenter + Math.sin(phase) * amp, x2 = xCenter - Math.sin(phase) * amp, depth = Math.cos(phase);
      s1.push({ x: x1, y }); s2.push({ x: x2, y });
      ctx.strokeStyle = rungColors[i % 4]; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
      const c1 = dotPalette[i % 4];
      ctx.fillStyle = depth > 0 ? c1 : 'rgba(56,189,248,0.55)'; ctx.shadowColor = c1; ctx.shadowBlur = depth > 0 ? 6 : 0;
      ctx.beginPath(); ctx.arc(x1, y, depth > 0 ? 2.8 : 1.7, 0, Math.PI * 2); ctx.fill();
      const c2 = dotPalette[(i + 2) % 4];
      ctx.fillStyle = depth < 0 ? c2 : 'rgba(244,63,94,0.55)'; ctx.shadowColor = c2; ctx.shadowBlur = depth < 0 ? 6 : 0;
      ctx.beginPath(); ctx.arc(x2, y, depth < 0 ? 2.8 : 1.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
    const g1 = ctx.createLinearGradient(xCenter, yTop, xCenter, yTop + height);
    g1.addColorStop(0, 'rgba(56,189,248,0.72)'); g1.addColorStop(0.35, 'rgba(248,250,252,0.65)'); g1.addColorStop(0.7, 'rgba(251,146,60,0.72)'); g1.addColorStop(1, 'rgba(244,63,94,0.72)');
    ctx.strokeStyle = g1; ctx.lineWidth = 1.4; ctx.beginPath(); s1.forEach((p, idx) => idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    const g2 = ctx.createLinearGradient(xCenter, yTop, xCenter, yTop + height);
    g2.addColorStop(0, 'rgba(244,63,94,0.72)'); g2.addColorStop(0.35, 'rgba(251,146,60,0.72)'); g2.addColorStop(0.7, 'rgba(248,250,252,0.65)'); g2.addColorStop(1, 'rgba(56,189,248,0.72)');
    ctx.strokeStyle = g2; ctx.lineWidth = 1.4; ctx.beginPath(); s2.forEach((p, idx) => idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    ctx.font = '700 8px ui-monospace, monospace'; ctx.fillStyle = 'rgba(224,242,254,0.7)'; ctx.textAlign = 'center';
    ctx.fillText('DNA // HELIX', xCenter, yTop + height + 13);
    ctx.restore();
  }

  function drawRadarSweepAroundHud(ctx, timeSec) {
    const hud = document.getElementById('faHudCircle');
    if (!hud) return;
    const rect = hud.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const r = Math.min(rect.width, rect.height) / 2 + 16;
    ctx.save();
    ctx.strokeStyle = 'rgba(56,189,248,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    const angle = (timeSec * 1.45) % (Math.PI * 2);
    const grad = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r);
    grad.addColorStop(0, 'rgba(56,189,248,0)'); grad.addColorStop(1, 'rgba(56,189,248,0.28)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, angle - 0.52, angle); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(125,211,252,0.85)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(angle) * (r - 18), cy + Math.sin(angle) * (r - 18)); ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ba = i * (Math.PI / 2) + 0.35;
      const diff = Math.abs(((angle - ba) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      ctx.fillStyle = `rgba(110,231,183,${Math.max(0.2, 1 - diff * 1.6).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(cx + Math.cos(ba) * r, cy + Math.sin(ba) * r, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawLiveEcgWave(timeSec, visible, bpm) {
    const c = document.getElementById('faEcgCanvas');
    if (!c) return;
    const ctx = c.getContext('2d'), w = c.width, h = c.height;
    if (!visible) { ecgWaveHistory = []; ctx.clearRect(0, 0, w, h); return; }
    const phase = (timeSec * Math.max(0.8, (bpm || 72) / 60)) % 1;
    let yVal = 0;
    if (phase > 0.10 && phase < 0.16) yVal = -0.22;
    else if (phase >= 0.20 && phase < 0.23) yVal = 0.28;
    else if (phase >= 0.23 && phase < 0.27) yVal = -0.95;
    else if (phase >= 0.27 && phase < 0.31) yVal = 0.42;
    else if (phase >= 0.42 && phase < 0.54) yVal = -0.26;
    ecgWaveHistory.push(yVal);
    if (ecgWaveHistory.length > w) ecgWaveHistory.shift();
    ctx.clearRect(0, 0, w, h);
    ctx.save(); ctx.strokeStyle = 'rgba(244,63,94,0.96)'; ctx.lineWidth = 1.9; ctx.shadowColor = '#f43f5e'; ctx.shadowBlur = 7;
    ctx.beginPath();
    const startX = w - ecgWaveHistory.length;
    ecgWaveHistory.forEach((v, i) => {
      const x = startX + i, y = h * 0.58 + v * (h * 0.38);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.restore();
  }

  function updateSessionWatermark(region, hash, bpm) {
    const el = document.getElementById('faSessionWatermark');
    if (!el) return;
    const devId = (typeof state !== 'undefined' && state.deviceId) ? state.deviceId : 'UNKNOWN';
    el.innerHTML = `
      <div>${new Date().toISOString().replace('T', ' ').slice(0, 23)} UTC</div>
      <div>DEVICE // ${devId.toUpperCase()}</div>
      <div>REGION // ${region}</div>
      <div>HASH // ${hash}</div>
      <div>PULSE // ${bpm} BPM</div>
    `;
  }

  function avgPoint(pts, idx) {
    let sx = 0, sy = 0, n = 0;
    idx.forEach(i => { if (pts[i]) { sx += pts[i].x; sy += pts[i].y; n++; } });
    return n > 0 ? { x: sx / n, y: sy / n } : null;
  }
  const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const sampleQuad = (p0, cp, p2, t) => {
    const mt = 1 - t;
    return { x: mt * mt * p0.x + 2 * mt * t * cp.x + t * t * p2.x, y: mt * mt * p0.y + 2 * mt * t * cp.y + t * t * p2.y };
  };

  function drawTargetReticle(ctx, x, y, r, color, label) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.0, r * 0.16); ctx.shadowColor = color; ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    const tick = Math.max(3, r * 0.55);
    ctx.beginPath();
    ctx.moveTo(x - r - tick, y); ctx.lineTo(x - r + 1.5, y);
    ctx.moveTo(x + r - 1.5, y); ctx.lineTo(x + r + tick, y);
    ctx.moveTo(x, y - r - tick); ctx.lineTo(x, y - r + 1.5);
    ctx.moveTo(x, y + r - 1.5); ctx.lineTo(x, y + r + tick);
    ctx.stroke();
    if (label) {
      const fSize = Math.max(7.5, Math.min(10, Math.round(r * 1.05)));
      ctx.font = `bold ${fSize}px monospace`; ctx.fillStyle = color;
      ctx.fillText(label, x + r + tick + 2, y + fSize * 0.35);
    }
    ctx.restore();
  }

  function drawPolyline(ctx, pts, indices, color, lineWidth = 1.4) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.beginPath();
    indices.forEach((idx, i) => { const p = pts[idx]; if (p) i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); });
    ctx.stroke(); ctx.restore();
  }

  function drawEyeballAndCorneaXray(ctx, center, eyePts, accent, timeSec) {
    if (!center || !eyePts || eyePts.length < 6) return;
    const ballR = Math.max(5.5, Math.hypot(eyePts[3].x - eyePts[0].x, eyePts[3].y - eyePts[0].y) * 0.44);
    const irisR = ballR * 0.54, pupilR = irisR * (0.38 + Math.sin(timeSec * 2.8) * 0.05);
    ctx.save();
    const g = ctx.createRadialGradient(center.x - ballR * 0.25, center.y - ballR * 0.25, ballR * 0.1, center.x, center.y, ballR);
    g.addColorStop(0, 'rgba(224,242,254,0.48)'); g.addColorStop(0.68, 'rgba(56,189,248,0.26)'); g.addColorStop(1, 'rgba(14,165,233,0.08)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(center.x, center.y, ballR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(186,230,253,0.72)'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.strokeStyle = accent; ctx.shadowColor = accent; ctx.shadowBlur = 7; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(center.x, center.y, irisR, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(2,6,23,0.85)';
    ctx.beginPath(); ctx.arc(center.x, center.y, pupilR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(center.x - irisR * 0.34, center.y - irisR * 0.34, Math.max(1.1, pupilR * 0.45), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawVascularBloodFlowXray(ctx, pts, timeSec, faceW) {
    const jawL = pts[2], jawLowL = pts[5], jawR = pts[14], jawLowR = pts[11], chin = pts[8];
    const noseBridge = pts[27], noseTip = pts[30], noseL = pts[31], noseR = pts[35];
    const mouthL = pts[48], mouthR = pts[54], lipBot = pts[57];
    const browLOut = pts[17], browLIn = pts[21], browROut = pts[26], browRIn = pts[22];
    const templeL = { x: pts[0].x - faceW * 0.04, y: browLOut.y - faceW * 0.14 };
    const templeR = { x: pts[16].x + faceW * 0.04, y: browROut.y - faceW * 0.14 };
    const foreheadL = { x: browLIn.x - faceW * 0.10, y: browLIn.y - faceW * 0.30 };
    const foreheadR = { x: browRIn.x + faceW * 0.10, y: browRIn.y - faceW * 0.30 };
    const lw = Math.max(0.75, Math.min(1.4, faceW / 180));
    const vessels = [
      { p0: jawLowL, cp: lerpPt(jawL, mouthL, 0.55), p2: mouthL, speed: 0.72, phase: 0.0, width: 1.6 * lw, color: 'rgba(244,63,94,0.62)' },
      { p0: mouthL, cp: lerpPt(pts[1], noseL, 0.72), p2: noseL, speed: 0.72, phase: 0.35, width: 1.35 * lw, color: 'rgba(244,63,94,0.58)' },
      { p0: noseL, cp: lerpPt(pts[39], noseBridge, 0.4), p2: noseBridge, speed: 0.68, phase: 0.65, width: 1.15 * lw, color: 'rgba(251,113,133,0.54)' },
      { p0: jawLowR, cp: lerpPt(jawR, mouthR, 0.55), p2: mouthR, speed: 0.72, phase: 0.1, width: 1.6 * lw, color: 'rgba(244,63,94,0.62)' },
      { p0: mouthR, cp: lerpPt(pts[15], noseR, 0.72), p2: noseR, speed: 0.72, phase: 0.45, width: 1.35 * lw, color: 'rgba(244,63,94,0.58)' },
      { p0: noseR, cp: lerpPt(pts[42], noseBridge, 0.4), p2: noseBridge, speed: 0.68, phase: 0.75, width: 1.15 * lw, color: 'rgba(251,113,133,0.54)' },
      { p0: pts[0], cp: lerpPt(browLOut, templeL, 0.5), p2: foreheadL, speed: 0.62, phase: 0.2, width: 1.2 * lw, color: 'rgba(239,68,68,0.50)' },
      { p0: pts[16], cp: lerpPt(browROut, templeR, 0.5), p2: foreheadR, speed: 0.62, phase: 0.55, width: 1.2 * lw, color: 'rgba(239,68,68,0.50)' },
      { p0: chin, cp: lerpPt(jawLowL, lipBot, 0.5), p2: mouthL, speed: 0.52, phase: 0.8, width: 1.0 * lw, color: 'rgba(225,29,72,0.48)' },
      { p0: chin, cp: lerpPt(jawLowR, lipBot, 0.5), p2: mouthR, speed: 0.52, phase: 0.3, width: 1.0 * lw, color: 'rgba(225,29,72,0.48)' }
    ];
    const pulse = 0.72 + Math.sin(timeSec * 5.2) * 0.28;
    ctx.save(); ctx.lineCap = 'round';
    vessels.forEach(v => {
      ctx.strokeStyle = v.color; ctx.lineWidth = v.width; ctx.shadowColor = '#f43f5e'; ctx.shadowBlur = 6 * pulse;
      ctx.beginPath(); ctx.moveTo(v.p0.x, v.p0.y); ctx.quadraticCurveTo(v.cp.x, v.cp.y, v.p2.x, v.p2.y); ctx.stroke();
      for (let k = 0; k < 2; k++) {
        const t = (timeSec * v.speed + v.phase + k * 0.5) % 1;
        const pt = sampleQuad(v.p0, v.cp, v.p2, t);
        ctx.fillStyle = `rgba(255,115,130,${(0.95 * Math.sin(t * Math.PI)).toFixed(2)})`;
        ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 9;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(1.3, v.width * 1.1), 0, Math.PI * 2); ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawBiometricLabOverlay(overlayCanvas, videoEl, scan, stage, resultColor, getMirroredYaw, nowTs) {
    if (!overlayCanvas || !videoEl) return;
    const vw = videoEl.videoWidth || 640, vh = videoEl.videoHeight || 480;
    const hud = document.getElementById('faHudCircle');
    const cw = hud?.clientWidth || vw, ch = hud?.clientHeight || vh;
    if (overlayCanvas.width !== cw || overlayCanvas.height !== ch) { overlayCanvas.width = cw; overlayCanvas.height = ch; }
    const ctx = overlayCanvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);
    if (!scan || !scan.valid || !Array.isArray(scan.landmarks) || scan.landmarks.length < 68) return;

    const coverScale = Math.max(cw / vw, ch / vh);
    const ox = (cw - vw * coverScale) / 2, oy = (ch - vh * coverScale) / 2;
    const pts = scan.landmarks.map(p => ({ x: (vw - p.x) * coverScale + ox, y: p.y * coverScale + oy }));
    const timeSec = (nowTs || performance.now()) * 0.001;
    const accent = resultColor || '#38bdf8', boneBright = resultColor ? '#d1fae5' : '#e0f2fe';

    const eyeLPts = [pts[36], pts[37], pts[38], pts[39], pts[40], pts[41]];
    const eyeRPts = [pts[42], pts[43], pts[44], pts[45], pts[46], pts[47]];
    const eyeL = avgPoint(pts, [36, 37, 38, 39, 40, 41]), eyeR = avgPoint(pts, [42, 43, 44, 45, 46, 47]);
    const browC = avgPoint(pts, [20, 21, 22, 23]), chin = pts[8], noseTip = pts[30];
    const cheekL = avgPoint(pts, [1, 2, 3, 31]), cheekR = avgPoint(pts, [13, 14, 15, 35]);
    const lipC = avgPoint(pts, [51, 57, 62, 66]);
    const faceW = Math.hypot(pts[16].x - pts[0].x, pts[16].y - pts[0].y);
    const unitR = Math.max(5.5, Math.min(11, faceW * 0.052));

    if (stage >= 1) {
      ctx.save();
      ctx.strokeStyle = accent === '#34d399' ? 'rgba(52,211,153,0.28)' : 'rgba(125,211,252,0.24)';
      ctx.lineWidth = 0.75; ctx.beginPath();
      MESH_EDGES.forEach(([a, b]) => { if (pts[a] && pts[b]) { ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); } });
      ctx.stroke(); ctx.restore();
    }

    if (stage >= 2 && eyeL && eyeR && chin && browC) {
      const midX = (eyeL.x + eyeR.x) / 2, midY = (eyeL.y + eyeR.y) / 2;
      const eyeToChin = Math.hypot(chin.x - midX, chin.y - midY);
      const angle = Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x);
      const rawYaw = getMirroredYaw(scan.landmarks), absYaw = Math.abs(rawYaw);
      const targetBlend = absYaw <= 0.075 ? 0 : Math.min(1, (absYaw - 0.075) / 0.13);
      xraySideBlend += (targetBlend - xraySideBlend) * 0.16;
      if (absYaw > 0.045) xraySideDir = rawYaw >= 0 ? 1 : -1;

      const baseFilter = resultColor === '#34d399' ? 'brightness(1.12) contrast(1.22) saturate(1.15)' : (resultColor === '#fb7185' ? 'brightness(1.02) contrast(1.2) saturate(0.7)' : 'brightness(1.08) contrast(1.26)');
      const maxAlpha = stage >= 3 ? 0.58 : 0.36;

      if (xrayFrontReady && xraySideBlend < 0.98) {
        const rawH = eyeToChin * XRAY_CAL.frontHScale;
        const clampedW = Math.max(rawH * XRAY_CAL.frontMinAspect, Math.min(rawH * XRAY_CAL.frontMaxAspect, faceW * XRAY_CAL.frontWScale));
        ctx.save(); ctx.translate(midX, midY); ctx.rotate(angle);
        ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = maxAlpha * (1 - xraySideBlend); ctx.filter = baseFilter;
        ctx.drawImage(xrayFrontImg, 0, 0, xrayFrontImg.naturalWidth || 1024, (xrayFrontImg.naturalHeight || 1024) * XRAY_CAL.frontCropY, -clampedW / 2, -rawH * XRAY_CAL.frontEyeY, clampedW, rawH);
        ctx.restore();
      }
      if (xraySideReady && xraySideBlend > 0.02) {
        const stableRef = Math.max(faceW, eyeToChin * 0.95);
        const sw = stableRef * XRAY_CAL.sideWScale * (0.78 + 0.22 * xraySideBlend);
        const sh = eyeToChin * XRAY_CAL.sideHScale;
        ctx.save(); ctx.translate(midX, midY); ctx.rotate(angle * 0.85); if (xraySideDir < 0) ctx.scale(-1, 1);
        ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = maxAlpha * xraySideBlend; ctx.filter = baseFilter;
        ctx.drawImage(xraySideImg, 0, 0, xraySideImg.naturalWidth || 1024, (xraySideImg.naturalHeight || 1024) * XRAY_CAL.sideCropY, -sw * (XRAY_CAL.sideEyeX - (1 - xraySideBlend) * 0.08), -sh * XRAY_CAL.sideEyeY, sw, sh);
        ctx.restore();
      }
    }

    if (stage >= 2) drawVascularBloodFlowXray(ctx, pts, timeSec, faceW);
    if (stage >= 1) {
      if (eyeL) drawEyeballAndCorneaXray(ctx, { x: eyeL.x, y: eyeL.y + XRAY_CAL.eyeOffsetY }, eyeLPts, accent, timeSec);
      if (eyeR) drawEyeballAndCorneaXray(ctx, { x: eyeR.x, y: eyeR.y + XRAY_CAL.eyeOffsetY }, eyeRPts, accent, timeSec);
      drawPolyline(ctx, pts, [17, 18, 19, 20, 21], accent, 1.25);
      drawPolyline(ctx, pts, [22, 23, 24, 25, 26], accent, 1.25);
      if (browC) drawTargetReticle(ctx, browC.x, browC.y - unitR * 0.5, unitR * 0.85, boneBright, 'BROW');
    }
    if (stage >= 2) {
      if (noseTip) drawTargetReticle(ctx, noseTip.x, noseTip.y + XRAY_CAL.noseOffsetY, unitR, accent, 'NOSE');
      if (cheekL) drawTargetReticle(ctx, cheekL.x, cheekL.y, unitR * 0.9, boneBright, 'CHEEK-L');
      if (cheekR) drawTargetReticle(ctx, cheekR.x, cheekR.y, unitR * 0.9, boneBright, 'CHEEK-R');
    }
    if (stage >= 3 && lipC) drawTargetReticle(ctx, lipC.x, lipC.y + XRAY_CAL.lipOffsetY, unitR * 1.15, accent, 'LIPS');

    ctx.save(); ctx.fillStyle = boneBright; ctx.shadowColor = accent; ctx.shadowBlur = 5;
    const dotR = Math.max(1.0, Math.min(1.6, faceW * 0.007));
    pts.forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
  }

  function startFullScreenDataEngine(getState, stepAutoZoom, getMirroredYaw) {
    stopFullScreenDataEngine();
    const canvas = document.getElementById('faFullScreenDataCanvas');
    if (!canvas) return;
    const resize = () => {
      canvas.width = window.innerWidth; canvas.height = window.innerHeight;
      const st = getState();
      initDataNodes(canvas.width, canvas.height, st.nik, st.hash, st.bpm);
    };
    resizeHandlerRef = resize;
    window.addEventListener('resize', resize);
    resize();

    const ctx = canvas.getContext('2d');
    let lastWatermarkAt = 0;
    const render = (nowTs) => {
      if (!document.getElementById('qmapsFaceAuthModal')) { stopFullScreenDataEngine(); return; }
      const st = getState();
      const timeSec = (nowTs || performance.now()) * 0.001;
      stepAutoZoom();
      drawLiveEcgWave(timeSec, st.visible, st.bpm);
      if (nowTs - lastWatermarkAt > 120) { lastWatermarkAt = nowTs; updateSessionWatermark(st.region, st.hash, st.bpm); }
      if (st.visible && st.scan?.valid && st.stage >= 1) {
        drawBiometricLabOverlay(document.getElementById('faOverlayCanvas'), document.getElementById('faVideoEl'), st.scan, st.stage, st.resultColor, getMirroredYaw, nowTs);
      }

      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      drawRadarSweepAroundHud(ctx, timeSec);

      const hud = document.getElementById('faHudCircle');
      if (hud && w >= 780) {
        const rect = hud.getBoundingClientRect();
        const dnaH = Math.min(290, rect.height * 0.92), dnaY = rect.top + (rect.height - dnaH) / 2;
        const leftX = Math.max(195, rect.left - 66), rightX = Math.min(w - 195, rect.right + 66);
        if (leftX < rect.left - 34) drawDnaDoubleHelix(ctx, leftX, dnaY, dnaH, timeSec, 0.72);
        if (rightX > rect.right + 34) drawDnaDoubleHelix(ctx, rightX, dnaY, dnaH, timeSec + 1.5, 0.72);
      }

      dataRainOpacity += ((st.visible ? 1 : 0) - dataRainOpacity) * (st.visible ? 0.14 : 0.1);
      if (dataRainOpacity > 0.02) {
        ctx.save();
        const minClearR = Math.min(w, h) * 0.25;
        for (let i = 0; i < dataRainNodes.length; i++) {
          const n = dataRainNodes[i];
          n.x += n.vx; n.y += n.vy;
          if (n.x < -80) n.x = w + 60; if (n.x > w + 80) n.x = -60;
          if (n.y < -30) n.y = h + 20; if (n.y > h + 30) n.y = -20;
          if (++n.age >= n.refreshTick) { n.age = 0; n.text = randomTelemetryToken(st.nik, st.hash, st.bpm); }
          const fade = Math.hypot(n.x - w / 2, n.y - h / 2) < minClearR ? 0.14 : 1;
          const a = Math.min(1, n.alpha * dataRainOpacity * fade);
          ctx.font = `700 ${n.size}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
          ctx.fillStyle = n.isBright ? `rgba(224,242,254,${a})` : `rgba(56,189,248,${a * 0.92})`;
          ctx.shadowColor = '#020617'; ctx.shadowBlur = 8;
          ctx.fillText(n.text, n.x, n.y);
        }
        if (st.scan?.valid && Array.isArray(st.scan.descriptorArr)) {
          const d = st.scan.descriptorArr;
          ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillStyle = `rgba(224,242,254,${dataRainOpacity * 0.9})`;
          ctx.fillText(`VEC_A // ${d.slice(0, 6).map(v => v.toFixed(3)).join('  ')}`, 18, 70);
          ctx.fillText(`VEC_B // ${d.slice(6, 12).map(v => v.toFixed(3)).join('  ')}`, 18, h - 46);
          ctx.textAlign = 'right';
          ctx.fillText(`${d.slice(12, 18).map(v => v.toFixed(3)).join('  ')} // VEC_C`, w - 18, 70);
          ctx.fillText(`${d.slice(18, 24).map(v => v.toFixed(3)).join('  ')} // VEC_D`, w - 18, h - 46);
          ctx.textAlign = 'left';
        }
        ctx.restore();
      }
      dataRainRafId = requestAnimationFrame(render);
    };
    dataRainRafId = requestAnimationFrame(render);
  }

  function stopFullScreenDataEngine() {
    dataRainOpacity = 0; xraySideBlend = 0; ecgWaveHistory = [];
    if (dataRainRafId) { cancelAnimationFrame(dataRainRafId); dataRainRafId = null; }
    if (resizeHandlerRef) { window.removeEventListener('resize', resizeHandlerRef); resizeHandlerRef = null; }
  }

  window.QmapsFaceFX = {
    startFaceScanAudio, stopFaceScanAudio, playBiometricSfx,
    startHeartbeatAudio, stopHeartbeatAudio, speakBotVoice,
    getGeoFullscreenBgHtml, scheduleGeoLockMaps, destroyGeoLockMaps,
    startFullScreenDataEngine, stopFullScreenDataEngine, drawBiometricLabOverlay
  };
})();
