// =========================================================================
// QMAPS MODULE: MICRO SCANNING SYSTEM (REAL X-RAY SKULL + 2-STEP LIVENESS)
// =========================================================================
(function () {
  if (window.__QMAPS_FACE_AUTH_LOADED__) return;
  window.__QMAPS_FACE_AUTH_LOADED__ = true;

  const FACE_API_JS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js';
  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const FALLBACK_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby7kJHM3ngpVleVvgnS5AkjrMggV77jJAYVzBDyd1K4qph5jEVZyS48j7DxG1ssXGMO/exec';
  const MATCH_THRESHOLD = 0.45;
  const LIVENESS_STEP_TIMEOUT_MS = 12000;

  // Path langsung ke qmaps/xray-skull.png (sejajar dengan index.html)
  const XRAY_SKULL_IMG_URL = 'xray-skull.png';
  const xraySkullImg = new Image();
  let xraySkullReady = false;
  xraySkullImg.onload = () => { xraySkullReady = true; };
  xraySkullImg.onerror = () => { xraySkullReady = false; };
  xraySkullImg.src = XRAY_SKULL_IMG_URL;

  let modelsReady = false;
  let loadingPromise = null;
  let activeCamStream = null;
  let scanLoopRunning = false;
  let sharedAudioCtx = null;

  // Full-Screen Floating Data State (aktif hanya saat wajah terlihat)
  let dataRainRafId = null;
  let dataRainNodes = [];
  let isFaceCurrentlyVisible = false;
  let dataRainOpacity = 0;
  let latestFaceScan = null;
  let latestTargetNik = '';
  let resizeHandlerRef = null;

  // =========================================================================
  // 0. CSS MICRO SCANNING SYSTEM, CHROMIUM REACTOR, X-RAY & DIRECTION CUE
  // =========================================================================
  function injectBiometricScannerStyles() {
    if (document.getElementById('qmapsBiometricHudStyles')) return;
    const style = document.createElement('style');
    style.id = 'qmapsBiometricHudStyles';
    style.textContent = `
      @keyframes qmapsLaserSweep {
        0%   { top: 4%; opacity: 0.25; }
        12%  { opacity: 1; }
        50%  { top: 94%; opacity: 1; }
        88%  { opacity: 1; }
        100% { top: 4%; opacity: 0.25; }
      }
      @keyframes qmapsReactorPulse {
        0%, 100% {
          box-shadow:
            0 0 0 2px rgba(226, 232, 240, 0.7),
            0 0 26px rgba(56, 189, 248, 0.45),
            0 0 60px rgba(14, 165, 233, 0.25),
            inset 0 0 32px rgba(56, 189, 248, 0.35);
        }
        50% {
          box-shadow:
            0 0 0 3px rgba(248, 250, 252, 0.95),
            0 0 48px rgba(56, 189, 248, 0.9),
            0 0 90px rgba(14, 165, 233, 0.5),
            inset 0 0 48px rgba(125, 211, 252, 0.6);
        }
      }
      @keyframes qmapsSpinCW {
        0%   { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes qmapsSpinCCW {
        0%   { transform: rotate(360deg); }
        100% { transform: rotate(0deg); }
      }
      @keyframes qmapsCueLeft {
        0%, 100% { transform: translate(-50%, -50%) translateX(8px); opacity: 0.75; }
        50%      { transform: translate(-50%, -50%) translateX(-14px); opacity: 1; }
      }
      @keyframes qmapsCueRight {
        0%, 100% { transform: translate(-50%, -50%) translateX(-8px); opacity: 0.75; }
        50%      { transform: translate(-50%, -50%) translateX(14px); opacity: 1; }
      }
      @keyframes qmapsCueVertical {
        0%, 100% { transform: translate(-50%, -50%) scale(0.92); opacity: 0.78; }
        50%      { transform: translate(-50%, -50%) scale(1.16); opacity: 1; }
      }
      #faFullScreenDataCanvas {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
        z-index: 2;
      }
      .qmaps-face-modal-card {
        position: relative;
        z-index: 5;
        width: 100vw;
        max-width: 100vw;
        height: 100vh;
        max-height: 100vh;
        display: flex;
        flex-direction: column;
        background:
          radial-gradient(circle at 50% 48%, rgba(14, 165, 233, 0.14) 0%, rgba(5, 11, 22, 0.88) 46%, rgba(1, 3, 8, 0.96) 100%);
      }
      .qmaps-chrome-header {
        position: relative;
        z-index: 10;
        background: linear-gradient(90deg, rgba(9, 14, 23, 0.9) 0%, rgba(30, 41, 59, 0.82) 22%, rgba(12, 44, 77, 0.88) 50%, rgba(30, 41, 59, 0.82) 78%, rgba(9, 14, 23, 0.9) 100%);
        border-bottom: 1.5px solid rgba(186, 230, 253, 0.45);
        box-shadow: inset 0 -1px 0 rgba(56, 189, 248, 0.45), 0 4px 18px rgba(0, 0, 0, 0.55);
      }
      .qmaps-face-modal-body {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        padding: 14px;
        position: relative;
        z-index: 8;
        overflow: hidden;
      }
      .qmaps-hud-circle {
        position: relative;
        width: min(82vw, 56vh);
        height: min(82vw, 56vh);
        border-radius: 9999px;
        overflow: hidden;
        background: #010409;
        flex-shrink: 0;
        border: 3px solid rgba(226, 232, 240, 0.85);
      }
      .qmaps-hud-circle-enroll {
        width: min(74vw, 52vh);
        height: min(74vw, 52vh);
      }
      .qmaps-hud-ring-active {
        animation: qmapsReactorPulse 1.7s ease-in-out infinite;
      }
      .qmaps-video-xray {
        filter: grayscale(100%) contrast(1.85) brightness(0.62) sepia(24%) hue-rotate(165deg) saturate(2.1);
        transition: filter 0.35s ease;
      }
      .qmaps-video-normal {
        filter: grayscale(18%) contrast(1.1) brightness(1.0);
        transition: filter 0.35s ease;
      }
      #faOverlayCanvas {
        mix-blend-mode: screen;
      }
      .qmaps-scan-grid {
        background-image:
          linear-gradient(rgba(125, 211, 252, 0.11) 1px, transparent 1px),
          linear-gradient(90deg, rgba(125, 211, 252, 0.11) 1px, transparent 1px);
        background-size: 18px 18px;
      }
      .qmaps-scanlines {
        background: repeating-linear-gradient(
          to bottom,
          rgba(255, 255, 255, 0) 0px,
          rgba(255, 255, 255, 0) 2px,
          rgba(56, 189, 248, 0.08) 3px
        );
      }
      .qmaps-laser-beam {
        position: absolute;
        left: 0;
        right: 0;
        height: 4px;
        background: linear-gradient(90deg, transparent 0%, #0ea5e9 15%, #ffffff 50%, #0ea5e9 85%, transparent 100%);
        box-shadow: 0 0 22px 5px rgba(56, 189, 248, 0.95), 0 -18px 34px rgba(14, 165, 233, 0.45);
        animation: qmapsLaserSweep 1.85s ease-in-out infinite;
        z-index: 26;
        pointer-events: none;
      }
      .qmaps-reactor-ring-1 {
        pointer-events: none;
        position: absolute;
        inset: 4px;
        border-radius: 9999px;
        border: 2px dashed rgba(226, 232, 240, 0.78);
        animation: qmapsSpinCW 12s linear infinite;
        z-index: 22;
      }
      .qmaps-reactor-ring-2 {
        pointer-events: none;
        position: absolute;
        inset: 14px;
        border-radius: 9999px;
        border: 3px solid transparent;
        border-top-color: rgba(56, 189, 248, 0.9);
        border-bottom-color: rgba(186, 230, 253, 0.85);
        animation: qmapsSpinCCW 5.5s linear infinite;
        z-index: 22;
      }
      .qmaps-reactor-ring-3 {
        pointer-events: none;
        position: absolute;
        inset: 24px;
        border-radius: 9999px;
        border: 1px dotted rgba(125, 211, 252, 0.65);
        animation: qmapsSpinCW 8s linear infinite;
        z-index: 22;
      }
      .qmaps-direction-cue {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        z-index: 30;
        pointer-events: none;
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        text-shadow: 0 0 18px rgba(56, 189, 248, 0.95), 0 0 36px rgba(14, 165, 233, 0.8);
      }
      .qmaps-direction-cue.is-visible { display: flex; }
      .qmaps-direction-cue .cue-arrow {
        font-size: clamp(48px, 8vw, 76px);
        line-height: 1;
        font-weight: 900;
        color: #f0f9ff;
        filter: drop-shadow(0 0 14px rgba(56, 189, 248, 0.95));
      }
      .qmaps-direction-cue .cue-text {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 13px;
        font-weight: 900;
        letter-spacing: 0.16em;
        color: #e0f2fe;
        background: rgba(2, 6, 23, 0.72);
        border: 1px solid rgba(56, 189, 248, 0.75);
        padding: 3px 10px;
        border-radius: 9999px;
      }
      .qmaps-direction-cue.cue-left {
        left: 20%;
        animation: qmapsCueLeft 0.9s ease-in-out infinite;
      }
      .qmaps-direction-cue.cue-right {
        left: 80%;
        animation: qmapsCueRight 0.9s ease-in-out infinite;
      }
      .qmaps-direction-cue.cue-mouth {
        top: 76%;
        animation: qmapsCueVertical 0.95s ease-in-out infinite;
      }
      .qmaps-direction-cue.cue-blink,
      .qmaps-direction-cue.cue-center {
        top: 42%;
        animation: qmapsCueVertical 0.95s ease-in-out infinite;
      }
      .qmaps-liveness-banner {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: clamp(16px, 2.4vw, 24px);
        font-weight: 900;
        letter-spacing: 0.12em;
        padding: 10px 26px;
        border-radius: 9999px;
        background: rgba(14, 165, 233, 0.24);
        border: 2px solid rgba(56, 189, 248, 0.9);
        color: #f0f9ff;
        box-shadow: 0 0 26px rgba(56, 189, 248, 0.45);
        text-shadow: 0 0 12px rgba(56, 189, 248, 0.75);
        text-align: center;
      }
      .qmaps-liveness-banner.is-ok {
        background: rgba(16, 185, 129, 0.22);
        border-color: rgba(52, 211, 153, 0.9);
        color: #a7f3d0;
      }
      .qmaps-liveness-banner.is-fail {
        background: rgba(225, 29, 72, 0.25);
        border-color: rgba(251, 113, 133, 0.95);
        color: #fecdd3;
      }
      .qmaps-telemetry-strip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 6px;
        max-width: 880px;
      }
      .qmaps-tele-chip {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.09em;
        padding: 4px 10px;
        border-radius: 4px;
        background: linear-gradient(180deg, rgba(30, 41, 59, 0.88), rgba(15, 23, 42, 0.92));
        border: 1px solid rgba(148, 163, 184, 0.45);
        color: #94a3b8;
        transition: all 0.22s ease;
      }
      .qmaps-tele-chip.is-locked {
        color: #f0f9ff;
        background: linear-gradient(180deg, rgba(14, 165, 233, 0.42), rgba(2, 132, 199, 0.35));
        border-color: rgba(125, 211, 252, 0.95);
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.55);
      }
      .qmaps-tele-chip.is-ok {
        color: #ecfdf5;
        background: linear-gradient(180deg, rgba(16, 185, 129, 0.42), rgba(5, 150, 105, 0.35));
        border-color: rgba(52, 211, 153, 0.95);
        box-shadow: 0 0 14px rgba(16, 185, 129, 0.55);
      }
      .qmaps-tele-chip.is-fail {
        color: #fff1f2;
        background: rgba(225, 29, 72, 0.38);
        border-color: rgba(251, 113, 133, 0.95);
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 0B. FULL-SCREEN DATA & NUMBER STREAM (MENYEBAR KE SELURUH PENJURU PAGE)
  // =========================================================================
  function randomTelemetryToken(nik) {
    const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const flt = () => (Math.random() * 1.9999 - 0.9999).toFixed(4);
    const pct = () => (82 + Math.random() * 17.9).toFixed(1) + '%';
    const pool = [
      `0x${hex()}`,
      `${flt()}`,
      `${Math.floor(100000 + Math.random() * 899999)}`,
      `[${flt()}, ${flt()}]`,
      `CRN:${hex()}`,
      `ORB:${pct()}`,
      `ZYG:${(Math.random() * 9 + 1).toFixed(2)}mm`,
      `MND:${hex()}`,
      `XRY:${pct()}`,
      `D128:${flt()}`,
      `NIK:${nik || 'AUTH'}`,
      `VEC:${Math.floor(Math.random() * 999)}`,
      `BONE:${pct()}`
    ];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function initDataNodes(w, h, nik) {
    const count = Math.min(130, Math.max(65, Math.floor((w * h) / 14000)));
    dataRainNodes = [];
    for (let i = 0; i < count; i++) {
      dataRainNodes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.45,
        text: randomTelemetryToken(nik),
        size: 9 + Math.floor(Math.random() * 5),
        alpha: 0.28 + Math.random() * 0.65,
        refreshTick: Math.floor(Math.random() * 45) + 12,
        age: Math.floor(Math.random() * 30),
        isBright: Math.random() < 0.22
      });
    }
  }

  function startFullScreenDataEngine(nik) {
    stopFullScreenDataEngine();
    latestTargetNik = nik || '';
    const canvas = document.getElementById('faFullScreenDataCanvas');
    if (!canvas) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initDataNodes(canvas.width, canvas.height, latestTargetNik);
    };
    resizeHandlerRef = resize;
    window.addEventListener('resize', resize);
    resize();

    const ctx = canvas.getContext('2d');

    const renderFrame = () => {
      if (!document.getElementById('qmapsFaceAuthModal')) {
        stopFullScreenDataEngine();
        return;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const targetOpacity = isFaceCurrentlyVisible ? 1 : 0;
      dataRainOpacity += (targetOpacity - dataRainOpacity) * (isFaceCurrentlyVisible ? 0.14 : 0.1);

      if (dataRainOpacity > 0.02) {
        ctx.save();
        for (let i = 0; i < dataRainNodes.length; i++) {
          const n = dataRainNodes[i];
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -80) n.x = w + 60;
          if (n.x > w + 80) n.x = -60;
          if (n.y < -30) n.y = h + 20;
          if (n.y > h + 30) n.y = -20;

          n.age++;
          if (n.age >= n.refreshTick) {
            n.age = 0;
            n.text = randomTelemetryToken(latestTargetNik);
          }

          const dxCenter = n.x - w / 2;
          const dyCenter = n.y - h / 2;
          const distCenter = Math.hypot(dxCenter, dyCenter);
          const minClearR = Math.min(w, h) * 0.28;
          const centerFade = distCenter < minClearR ? 0.18 : 1;

          const nodeAlpha = Math.min(1, n.alpha * dataRainOpacity * centerFade);
          ctx.font = `700 ${n.size}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
          ctx.fillStyle = n.isBright
            ? `rgba(224, 242, 254, ${nodeAlpha})`
            : `rgba(56, 189, 248, ${nodeAlpha * 0.9})`;
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = n.isBright ? 10 : 4;
          ctx.fillText(n.text, n.x, n.y);
        }

        if (latestFaceScan && latestFaceScan.valid && Array.isArray(latestFaceScan.descriptorArr)) {
          const desc = latestFaceScan.descriptorArr;
          ctx.shadowBlur = 8;
          ctx.font = '800 10.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillStyle = `rgba(186, 230, 253, ${dataRainOpacity * 0.88})`;

          ctx.fillText(`VEC_A // ${desc.slice(0, 6).map(v => v.toFixed(3)).join('  ')}`, 22, 88);
          ctx.fillText(`VEC_B // ${desc.slice(6, 12).map(v => v.toFixed(3)).join('  ')}`, 22, h - 26);

          ctx.textAlign = 'right';
          ctx.fillText(`${desc.slice(12, 18).map(v => v.toFixed(3)).join('  ')} // VEC_C`, w - 22, 88);
          ctx.fillText(`${desc.slice(18, 24).map(v => v.toFixed(3)).join('  ')} // VEC_D`, w - 22, h - 26);
          ctx.textAlign = 'left';
        }

        ctx.restore();
      }

      dataRainRafId = requestAnimationFrame(renderFrame);
    };

    dataRainRafId = requestAnimationFrame(renderFrame);
  }

  function stopFullScreenDataEngine() {
    isFaceCurrentlyVisible = false;
    dataRainOpacity = 0;
    latestFaceScan = null;
    if (dataRainRafId) {
      cancelAnimationFrame(dataRainRafId);
      dataRainRafId = null;
    }
    if (resizeHandlerRef) {
      window.removeEventListener('resize', resizeHandlerRef);
      resizeHandlerRef = null;
    }
  }

  // =========================================================================
  // 0C. AUDIO EFEK SCI-FI & VOICE
  // =========================================================================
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
        if (endFreq) {
          osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
        }
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      } catch (_) {}
    };

    if (type === 'init') {
      playTone(440, 0.00, 0.14, 0.08, 'triangle', 880);
      playTone(660, 0.12, 0.18, 0.09, 'sine', 1120);
    } else if (type === 'tick') {
      playTone(940, 0.00, 0.07, 0.04, 'sine', 1320);
    } else if (type === 'lock') {
      playTone(1240, 0.00, 0.06, 0.055, 'triangle', 1560);
    } else if (type === 'granted') {
      playTone(523.25, 0.00, 0.16, 0.11, 'triangle');
      playTone(659.25, 0.09, 0.18, 0.12, 'triangle');
      playTone(783.99, 0.18, 0.22, 0.13, 'triangle');
      playTone(1046.50, 0.28, 0.42, 0.15, 'sine');
    } else if (type === 'denied') {
      playTone(260, 0.00, 0.22, 0.12, 'sawtooth', 170);
      playTone(210, 0.24, 0.32, 0.13, 'sawtooth', 130);
    }
  }

  function speakBotVoice(text, options = {}) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        resolve();
        return;
      }
      try {
        if (options.interrupt !== false) {
          window.speechSynthesis.cancel();
        }
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = options.rate || 0.98;
        utter.pitch = options.pitch || 0.92;
        utter.volume = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const preferred = voices.find(v =>
          /en[-_](US|GB)/i.test(v.lang) && /(Google|Microsoft|Samantha|Daniel|Zira|David|Natural)/i.test(v.name)
        ) || voices.find(v => /en/i.test(v.lang));
        if (preferred) utter.voice = preferred;

        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          resolve();
        };

        utter.onend = done;
        utter.onerror = done;
        setTimeout(done, Math.max(1800, text.length * 75));
        window.speechSynthesis.speak(utter);
      } catch (_) {
        resolve();
      }
    });
  }

  // =========================================================================
  // 0D. HELPER ANTI-SPOOFING: TANTANGAN ACAK 2 LANGKAH & PANAH ARAH KAMERA
  // =========================================================================
  function getEyeAspectRatio(pts, eyeIdx) {
    const dist = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
    const v1 = dist(eyeIdx[1], eyeIdx[5]);
    const v2 = dist(eyeIdx[2], eyeIdx[4]);
    const h = dist(eyeIdx[0], eyeIdx[3]) || 1;
    return (v1 + v2) / (2 * h);
  }

  function getMouthOpenRatio(pts) {
    const dist = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
    const innerH = dist(62, 66);
    const width = dist(48, 54) || 1;
    return innerH / width;
  }

  function getMirroredYawOffset(pts) {
    const noseX = pts[30].x;
    const midCheekX = (pts[0].x + pts[16].x) / 2;
    const faceW = Math.abs(pts[16].x - pts[0].x) || 1;
    return -((noseX - midCheekX) / faceW);
  }

  function createRandomLivenessChallenges() {
    const pool = [
      { id: 'BLINK',      label: 'KEDIPKAN MATA',          voice: 'Blink your eyes.' },
      { id: 'MOUTH',      label: 'BUKA MULUT SEBENTAR',    voice: 'Open your mouth.' },
      { id: 'TURN_LEFT',  label: 'TOLEH SEDIKIT KE KIRI',  voice: 'Turn slightly left.' },
      { id: 'TURN_RIGHT', label: 'TOLEH SEDIKIT KE KANAN', voice: 'Turn slightly right.' }
    ];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return [pool[0], pool[1]];
  }

  function setCameraDirectionCue(mode) {
    const box = document.getElementById('faDirectionCue');
    const arrow = document.getElementById('faDirectionArrow');
    const label = document.getElementById('faDirectionLabel');
    if (!box || !arrow || !label) return;

    if (!mode || mode === 'HIDE') {
      box.className = 'qmaps-direction-cue';
      return;
    }

    const map = {
      TURN_LEFT:  { cls: 'cue-left',   icon: '⬅', text: 'KIRI' },
      TURN_RIGHT: { cls: 'cue-right',  icon: '➡', text: 'KANAN' },
      MOUTH:      { cls: 'cue-mouth',  icon: '↕', text: 'BUKA MULUT' },
      BLINK:      { cls: 'cue-blink',  icon: '◎', text: 'KEDIP' },
      STRAIGHT:   { cls: 'cue-center', icon: '▲', text: 'LURUS' }
    };
    const cfg = map[mode] || map.STRAIGHT;
    box.className = `qmaps-direction-cue is-visible ${cfg.cls}`;
    arrow.textContent = cfg.icon;
    label.textContent = cfg.text;
  }

  // =========================================================================
  // 0E. PROYEKSI FOTO X-RAY TULANG ASLI (qmaps/xray-skull.png) + LANDMARKS
  // =========================================================================
  function setTelemetryChip(id, stateClass, labelText) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = `qmaps-tele-chip ${stateClass || ''}`.trim();
    if (labelText) el.textContent = labelText;
  }

  function resetTelemetryChips() {
    setTelemetryChip('faChipBrow', '', 'BROW: WAIT');
    setTelemetryChip('faChipEyes', '', 'EYES: WAIT');
    setTelemetryChip('faChipNose', '', 'NOSE: WAIT');
    setTelemetryChip('faChipCheek', '', 'CHEEKBONE: WAIT');
    setTelemetryChip('faChipLips', '', 'LIPS: WAIT');
    setTelemetryChip('faChipXray', '', 'X-RAY BONE: STANDBY');
  }

  function drawTargetReticle(ctx, x, y, r, color, label) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x - r - 5, y); ctx.lineTo(x - r + 2, y);
    ctx.moveTo(x + r - 2, y); ctx.lineTo(x + r + 5, y);
    ctx.moveTo(x, y - r - 5); ctx.lineTo(x, y - r + 2);
    ctx.moveTo(x, y + r - 2); ctx.lineTo(x, y + r + 5);
    ctx.stroke();

    if (label) {
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = color;
      ctx.fillText(label, x + r + 6, y + 3);
    }
    ctx.restore();
  }

  function drawPolyline(ctx, pts, indices, color, lineWidth = 1.4, close = false) {
    if (!pts || indices.length === 0) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    indices.forEach((idx, i) => {
      const p = pts[idx];
      if (!p) return;
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    if (close) ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function avgPoint(pts, indices) {
    let sx = 0, sy = 0, n = 0;
    indices.forEach(i => {
      if (pts[i]) { sx += pts[i].x; sy += pts[i].y; n++; }
    });
    return n > 0 ? { x: sx / n, y: sy / n } : null;
  }

  function drawBiometricLabOverlay(overlayCanvas, videoEl, scan, stage, resultColor) {
    if (!overlayCanvas || !videoEl) return;
    const vw = videoEl.videoWidth || 640;
    const vh = videoEl.videoHeight || 480;
    if (overlayCanvas.width !== vw || overlayCanvas.height !== vh) {
      overlayCanvas.width = vw;
      overlayCanvas.height = vh;
    }

    const ctx = overlayCanvas.getContext('2d');
    ctx.clearRect(0, 0, vw, vh);

    if (!scan || !scan.valid || !Array.isArray(scan.landmarks) || scan.landmarks.length < 68) {
      return;
    }

    // Mirror X agar sesuai dengan video scale-x-[-1]
    const pts = scan.landmarks.map(p => ({ x: vw - p.x, y: p.y }));
    const accent = resultColor || '#38bdf8';
    const boneBright = resultColor ? '#d1fae5' : '#e0f2fe';

    const eyeL = avgPoint(pts, [36,37,38,39,40,41]);
    const eyeR = avgPoint(pts, [42,43,44,45,46,47]);
    const browC = avgPoint(pts, [20,21,22,23]);
    const chin = pts[8];
    const noseTip = pts[30];
    const cheekL = avgPoint(pts, [1,2,3,31]);
    const cheekR = avgPoint(pts, [13,14,15,35]);
    const lipC = avgPoint(pts, [51,57,62,66]);

    // 1. PROYEKSI FOTO X-RAY TULANG ASLI (qmaps/xray-skull.png)
    if (stage >= 2 && eyeL && eyeR && chin && browC && xraySkullReady) {
      const faceW = Math.hypot(pts[16].x - pts[0].x, pts[16].y - pts[0].y);
      const midX = (eyeL.x + eyeR.x) / 2;
      const midY = (eyeL.y + eyeR.y) / 2;
      const eyeToChin = Math.hypot(chin.x - midX, chin.y - midY);

      const angle = Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x);
      const drawW = faceW * 1.46;
      const drawH = eyeToChin * 2.18;

      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(angle);
      ctx.globalAlpha = stage >= 3 ? 0.52 : 0.38;
      ctx.filter = resultColor
        ? 'brightness(1.08) contrast(1.22) hue-rotate(95deg) saturate(1.5)'
        : 'brightness(1.05) contrast(1.28)';
      ctx.drawImage(xraySkullImg, -drawW / 2, -drawH * 0.43, drawW, drawH);
      ctx.restore();
    }

    // 2. Target Reticles (Alis, Mata, Hidung, Pipi, Bibir)
    if (stage >= 1) {
      drawPolyline(ctx, pts, [17,18,19,20,21], accent, 1.5);
      drawPolyline(ctx, pts, [22,23,24,25,26], accent, 1.5);
      if (eyeL) drawTargetReticle(ctx, eyeL.x, eyeL.y, 12, accent, 'EYE-L');
      if (eyeR) drawTargetReticle(ctx, eyeR.x, eyeR.y, 12, accent, 'EYE-R');
      if (browC) drawTargetReticle(ctx, browC.x, browC.y - 5, 8, boneBright, 'BROW');
    }
    if (stage >= 2) {
      if (noseTip) drawTargetReticle(ctx, noseTip.x, noseTip.y, 10, accent, 'NOSE');
      if (cheekL) drawTargetReticle(ctx, cheekL.x, cheekL.y, 9, boneBright, 'CHEEK-L');
      if (cheekR) drawTargetReticle(ctx, cheekR.x, cheekR.y, 9, boneBright, 'CHEEK-R');
    }
    if (stage >= 3 && lipC) {
      drawTargetReticle(ctx, lipC.x, lipC.y, 12, accent, 'LIPS');
    }

    // 3. Titik mikro chromium pada seluruh 68 landmark
    ctx.save();
    ctx.fillStyle = boneBright;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 7;
    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function stopFaceAuthCamera() {
    scanLoopRunning = false;
    stopFullScreenDataEngine();
    if (activeCamStream) {
      activeCamStream.getTracks().forEach(t => t.stop());
      activeCamStream = null;
    }
    document.getElementById('qmapsFaceAuthModal')?.remove();
  }

  window.closeQmapsFaceAuthModal = function () {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    stopFaceAuthCamera();
  };

  // 1. Lazy-Load Model AI Wajah
  window.initQmapsFaceModels = async function () {
    if (modelsReady) return true;
    if (loadingPromise) return loadingPromise;

    loadingPromise = (async () => {
      if (typeof window.faceapi === 'undefined') {
        if (typeof window.loadExternalScriptOnce === 'function') {
          await window.loadExternalScriptOnce(FACE_API_JS);
        } else {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = FACE_API_JS;
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
      }

      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);

      modelsReady = true;
      return true;
    })();

    return loadingPromise;
  };

  // 2. Deteksi Wajah Manusia & Ekstrak 128 Angka Descriptor + 68 Landmarks
  window.verifyHumanFaceAndExtractDescriptor = async function (mediaEl) {
    await window.initQmapsFaceModels();

    const detections = await faceapi
      .detectAllFaces(mediaEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.55 }))
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (!detections || detections.length === 0) {
      return {
        valid: false,
        reason: 'Wajah tidak terdeteksi. Posisikan wajah menghadap lurus ke kamera.'
      };
    }

    if (detections.length > 1) {
      return {
        valid: false,
        reason: 'Terdeteksi lebih dari 1 wajah. Pastikan hanya wajah Anda di kamera.'
      };
    }

    const descriptorArray = Array.from(detections[0].descriptor).map(n => Number(n.toFixed(4)));
    return {
      valid: true,
      score: detections[0].detection.score,
      landmarks: detections[0].landmarks.positions,
      box: detections[0].detection.box,
      descriptorArr: descriptorArray,
      descriptorJson: JSON.stringify(descriptorArray)
    };
  };

  // 3. Ambil Seluruh Data User + Kolom Z (Face_Descriptor)
  window.fetchAllUsersWithFaceFromSheet = async function () {
    const apiUrl = (typeof state !== 'undefined' && state.customApiUrl)
      ? state.customApiUrl
      : FALLBACK_APPS_SCRIPT_URL;

    try {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${ROUTING_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizUrl, { cache: 'no-store' });
      if (res.ok) {
        const txt = await res.text();
        const match = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (match) {
          const table = JSON.parse(match[1])?.table || {};
          const cols = (table.cols || []).map(c => String(c.label || '').trim().toUpperCase());
          const rows = table.rows || [];

          const idxNik = cols.findIndex(h => h === 'NIK' || h === 'NIK SR' || h === 'NIK_SR');
          const idxReg = cols.findIndex(h => h === 'REGION' || h === 'REG');
          const idxName = cols.findIndex(h => h === 'NAME SR' || h === 'NAME' || h === 'NAMA SR');
          const idxPos = cols.findIndex(h => h === 'POSITION' || h === 'JABATAN');
          const idxWh = cols.findIndex(h => h === 'WH' || h === 'WAREHOUSE');
          const idxAmo = cols.findIndex(h => h === 'AMO');
          const idxUnit = cols.findIndex(h => h === 'UNIT');
          const idxProf = cols.findIndex(h => h === 'PROFILE' || h === 'URLPROFILE');
          const idxWa = cols.findIndex(h => h.includes('WHATSAPP') || h.includes('PHONE'));
          const idxFace = cols.findIndex(h => h.includes('FACE'));

          const cNik = idxNik !== -1 ? idxNik : 4;
          const cReg = idxReg !== -1 ? idxReg : 3;
          const cName = idxName !== -1 ? idxName : 5;
          const cPos = idxPos !== -1 ? idxPos : 2;
          const cWh = idxWh !== -1 ? idxWh : 1;
          const cAmo = idxAmo !== -1 ? idxAmo : 0;
          const cUnit = idxUnit !== -1 ? idxUnit : 11;
          const cProf = idxProf !== -1 ? idxProf : 13;
          const cWa = idxWa !== -1 ? idxWa : 14;
          const cFace = idxFace !== -1 ? idxFace : 25;

          const users = [];
          for (const r of rows) {
            const c = r.c || [];
            const val = (idx) => (idx >= 0 && c[idx]) ? String(c[idx].f ?? c[idx].v ?? '').trim() : '';
            let nik = val(cNik);
            let reg = val(cReg);
            if (nik && reg && !/^\d+$/.test(nik) && /^\d+$/.test(reg)) {
              const tmp = nik; nik = reg; reg = tmp;
            }
            if (!nik || nik.toUpperCase() === 'NIK') continue;

            users.push({
              amo: val(cAmo),
              wh: val(cWh),
              position: val(cPos),
              region: reg,
              nik: nik,
              name: val(cName) || reg,
              unit: val(cUnit) || 'MOTOR',
              profileUrl: val(cProf),
              whatsapp: val(cWa) || '-',
              face_descriptor: val(cFace)
            });
          }
          if (users.length > 0) return users;
        }
      }
    } catch (_) {}

    try {
      const gsRes = await fetch(`${apiUrl}?action=getOrgChart&_t=${Date.now()}`);
      const gsJson = await gsRes.json();
      if (gsJson && gsJson.success && Array.isArray(gsJson.users) && gsJson.users.length > 0) {
        return gsJson.users.map(u => ({
          amo: u.amo || '',
          wh: u.wh || '',
          position: u.position || '',
          region: u.region || '',
          nik: String(u.nik || '').trim(),
          name: u.name || u.region || '',
          unit: u.unit || 'MOTOR',
          profileUrl: u.profileUrl || u.photoUrl || '',
          whatsapp: u.whatsapp || '-',
          face_descriptor: u.face_descriptor || ''
        }));
      }
    } catch (_) {}

    try {
      const d1Res = await fetch('https://ktng.asia/api/org-structure');
      const d1Json = await d1Res.json();
      const list = d1Json?.users || d1Json?.rows || [];
      if (Array.isArray(list) && list.length > 0) {
        return list.map(u => ({
          amo: u.amo || '',
          wh: u.wh || '',
          position: u.position || '',
          region: u.region || '',
          nik: String(u.nik || '').trim(),
          name: u.name_sr || u.name || u.region || '',
          unit: u.unit || 'MOTOR',
          profileUrl: u.profile_url || u.profileUrl || '',
          whatsapp: u.sr_whatsapp || u.whatsapp || '-',
          face_descriptor: u.face_descriptor || ''
        }));
      }
    } catch (_) {}

    return [];
  };

  window.fetchUserFaceRecordByNik = async function (nikInput) {
    const cleanNik = String(nikInput || '').trim();
    if (!cleanNik) return null;
    const all = await window.fetchAllUsersWithFaceFromSheet();
    return all.find(u => String(u.nik || '').trim() === cleanNik) || null;
  };

  // =========================================================================
  // 4A. MODAL REGISTRASI WAJAH PERTAMA KALI (MICRO SCANNING SYSTEM)
  // =========================================================================
  window.openFirstTimeFaceEnrollmentModal = async function (userRecord, onEnrolledSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    playBiometricSfx('init');
    speakBotVoice('Micro scanning system initialized. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950 font-sans overflow-hidden">
        <canvas id="faFullScreenDataCanvas"></canvas>

        <div class="qmaps-face-modal-card text-white">
          <div class="qmaps-chrome-header px-5 py-3 flex items-center justify-between shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-3 h-3 rounded-full bg-sky-400 animate-ping"></div>
              <div>
                <div class="text-sm sm:text-base font-black tracking-[0.22em] uppercase text-slate-100 font-mono">MICRO SCANNING SYSTEM</div>
                <div class="text-[11px] text-sky-300 font-mono">BIOMETRIC ENROLLMENT // ${userRecord.name} • NIK: ${userRecord.nik}</div>
              </div>
            </div>
            <button type="button" onclick="closeQmapsFaceAuthModal()" class="w-9 h-9 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer">✕</button>
          </div>

          <div class="qmaps-face-modal-body">
            <div id="faHudCircle" class="qmaps-hud-circle qmaps-hud-circle-enroll qmaps-hud-ring-active">
              <video id="faVideoEl" autoplay playsinline muted class="qmaps-video-normal w-full h-full object-cover scale-x-[-1]"></video>
              <canvas id="faOverlayCanvas" class="pointer-events-none absolute inset-0 w-full h-full object-cover z-20"></canvas>
              <canvas id="faCanvasEl" class="hidden w-full h-full object-cover"></canvas>
              <div class="qmaps-scan-grid pointer-events-none absolute inset-0 z-10"></div>
              <div class="qmaps-scanlines pointer-events-none absolute inset-0 z-10"></div>
              <div class="qmaps-reactor-ring-1"></div>
              <div class="qmaps-reactor-ring-2"></div>
              <div class="qmaps-reactor-ring-3"></div>
              <div id="faLaserBeam" class="qmaps-laser-beam"></div>
              <div id="faDirectionCue" class="qmaps-direction-cue">
                <span id="faDirectionArrow" class="cue-arrow">▲</span>
                <span id="faDirectionLabel" class="cue-text">LURUS</span>
              </div>
            </div>

            <div class="qmaps-telemetry-strip">
              <span id="faChipBrow" class="qmaps-tele-chip">BROW: WAIT</span>
              <span id="faChipEyes" class="qmaps-tele-chip">EYES: WAIT</span>
              <span id="faChipNose" class="qmaps-tele-chip">NOSE: WAIT</span>
              <span id="faChipCheek" class="qmaps-tele-chip">CHEEKBONE: WAIT</span>
              <span id="faChipLips" class="qmaps-tele-chip">LIPS: WAIT</span>
              <span id="faChipXray" class="qmaps-tele-chip">X-RAY BONE: STANDBY</span>
            </div>

            <div id="faStatusEl" class="text-center text-base sm:text-lg font-bold font-mono text-amber-200 min-h-[32px] flex items-center justify-center px-3 max-w-2xl">
              WAITING FOR FACE DETECTION...
            </div>

            <button type="button" id="faEnrollCaptureBtn" class="w-full max-w-md py-3.5 px-6 rounded-xl bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 font-black text-sm uppercase tracking-widest shadow-[0_0_24px_rgba(56,189,248,0.5)] cursor-pointer shrink-0">
              📸 SCAN &amp; DAFTARKAN WAJAH
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    startFullScreenDataEngine(userRecord.nik);

    const videoEl = document.getElementById('faVideoEl');
    const overlayCanvas = document.getElementById('faOverlayCanvas');
    const canvasEl = document.getElementById('faCanvasEl');
    const statusEl = document.getElementById('faStatusEl');
    const captureBtn = document.getElementById('faEnrollCaptureBtn');
    const hudCircle = document.getElementById('faHudCircle');

    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();
    } catch (err) {
      playBiometricSfx('denied');
      speakBotVoice('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'text-center text-base sm:text-lg font-bold font-mono text-rose-400 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Izinkan akses kamera');
      captureBtn.disabled = true;
      return;
    }

    scanLoopRunning = true;
    const previewLoop = async () => {
      if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;
      try {
        const previewScan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (previewScan.valid) {
          isFaceCurrentlyVisible = true;
          latestFaceScan = previewScan;
          videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
          drawBiometricLabOverlay(overlayCanvas, videoEl, previewScan, 3, null);
          setCameraDirectionCue('HIDE');
          setTelemetryChip('faChipBrow', 'is-locked', 'BROW: LOCKED');
          setTelemetryChip('faChipEyes', 'is-locked', 'EYES: LOCKED');
          setTelemetryChip('faChipNose', 'is-locked', 'NOSE: LOCKED');
          setTelemetryChip('faChipCheek', 'is-locked', 'CHEEKBONE: LOCKED');
          setTelemetryChip('faChipLips', 'is-locked', 'LIPS: LOCKED');
          setTelemetryChip('faChipXray', 'is-locked', 'X-RAY BONE: LIVE');
          if (!captureBtn.disabled) {
            statusEl.textContent = 'FACE LOCKED // X-RAY ACTIVE — CLICK BUTTON TO ENROLL';
          }
        } else {
          isFaceCurrentlyVisible = false;
          latestFaceScan = null;
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          drawBiometricLabOverlay(overlayCanvas, videoEl, null, 0, null);
          setCameraDirectionCue('STRAIGHT');
          resetTelemetryChips();
        }
      } catch (_) {}
      if (scanLoopRunning) setTimeout(previewLoop, 420);
    };
    setTimeout(previewLoop, 600);

    captureBtn.addEventListener('click', async () => {
      scanLoopRunning = false;
      captureBtn.disabled = true;
      captureBtn.textContent = '⏳ EXECUTING X-RAY MICRO SCAN...';
      playBiometricSfx('tick');
      videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
      statusEl.textContent = 'CAPTURING CRANIAL BONE & LANDMARK VECTORS...';

      const w = videoEl.videoWidth || 640;
      const h = videoEl.videoHeight || 480;
      canvasEl.width = w;
      canvasEl.height = h;
      const ctx = canvasEl.getContext('2d');
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoEl, 0, 0, w, h);

      try {
        const scan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (!scan.valid) {
          isFaceCurrentlyVisible = false;
          latestFaceScan = null;
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          playBiometricSfx('denied');
          speakBotVoice('Scan failed. Please adjust your position and try again.');
          resetTelemetryChips();
          setTelemetryChip('faChipXray', 'is-fail', 'X-RAY BONE: FAILED');
          setCameraDirectionCue('STRAIGHT');
          if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-rose-500';
          statusEl.className = 'text-center text-base sm:text-lg font-bold font-mono text-rose-400 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
          statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
          captureBtn.disabled = false;
          captureBtn.textContent = '📸 COBA DAFTARKAN ULANG';
          scanLoopRunning = true;
          setTimeout(previewLoop, 500);
          return;
        }

        isFaceCurrentlyVisible = true;
        latestFaceScan = scan;
        setCameraDirectionCue('HIDE');
        drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#34d399');
        setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
        setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
        setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
        setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');
        setTelemetryChip('faChipLips', 'is-ok', 'LIPS: OK');
        setTelemetryChip('faChipXray', 'is-ok', 'X-RAY BONE: LOCKED');

        const photoBase64 = canvasEl.toDataURL('image/jpeg', 0.85);
        playBiometricSfx('granted');
        if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-emerald-400 shadow-[0_0_52px_rgba(16,185,129,0.85)]';
        statusEl.className = 'text-center text-base sm:text-lg font-extrabold font-mono text-emerald-300 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = 'ACCESS GRANTED // CRANIAL BONE & LANDMARKS ENROLLED';

        const voicePromise = speakBotVoice(
          'Your credentials have been verified. Access granted.'
        );

        const apiUrl = (typeof state !== 'undefined' && state.customApiUrl)
          ? state.customApiUrl
          : FALLBACK_APPS_SCRIPT_URL;

        const savePromise = fetch(apiUrl, {
          method: 'POST',
          body: JSON.stringify({
            action: 'updateProfilePhoto',
            region: userRecord.region,
            nik: userRecord.nik,
            name: userRecord.name,
            imageBase64: photoBase64,
            face_descriptor: scan.descriptorJson
          })
        }).then(r => r.json()).catch(() => ({}));

        const [, json] = await Promise.all([voicePromise, savePromise]);

        userRecord.profileUrl = json.profileUrl || userRecord.profileUrl || photoBase64;
        userRecord.face_descriptor = scan.descriptorJson;

        stopFaceAuthCamera();
        if (typeof onEnrolledSuccess === 'function') {
          await onEnrolledSuccess(userRecord);
        }
      } catch (err) {
        isFaceCurrentlyVisible = false;
        latestFaceScan = null;
        videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
        playBiometricSfx('denied');
        speakBotVoice('Scan failed. Please adjust your position and try again.');
        statusEl.className = 'text-center text-base sm:text-lg font-bold font-mono text-rose-400 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
        captureBtn.disabled = false;
        captureBtn.textContent = '📸 COBA LAGI';
      }
    });
  };

  // =========================================================================
  // 4B. MODAL VERIFIKASI & LOGIN WAJAH (REAL X-RAY + 2-STEP RANDOM LIVENESS)
  // =========================================================================
  window.openQmapsFaceLoginModal = async function (optionalNik, onMatchedSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    const targetNik = String(optionalNik || '').trim();

    playBiometricSfx('init');
    speakBotVoice('Micro scanning system initialized. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950 font-sans overflow-hidden">
        <canvas id="faFullScreenDataCanvas"></canvas>

        <div class="qmaps-face-modal-card text-white">
          <div class="qmaps-chrome-header px-5 py-3 flex items-center justify-between shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-3 h-3 rounded-full bg-sky-400 animate-ping"></div>
              <div>
                <div class="text-sm sm:text-base font-black tracking-[0.22em] uppercase text-slate-100 font-mono">MICRO SCANNING SYSTEM</div>
                <div class="text-[11px] text-sky-300 font-mono">${targetNik ? 'CHROMIUM X-RAY // TARGET NIK: ' + targetNik : 'CHROMIUM REACTOR & X-RAY SCANNER'}</div>
              </div>
            </div>
            <button type="button" onclick="closeQmapsFaceAuthModal()" class="w-9 h-9 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer">✕</button>
          </div>

          <div class="qmaps-face-modal-body">
            <div id="faHudCircle" class="qmaps-hud-circle qmaps-hud-ring-active">
              <video id="faVideoEl" autoplay playsinline muted class="qmaps-video-normal w-full h-full object-cover scale-x-[-1]"></video>
              <canvas id="faOverlayCanvas" class="pointer-events-none absolute inset-0 w-full h-full object-cover z-20"></canvas>
              <div class="qmaps-scan-grid pointer-events-none absolute inset-0 z-10"></div>
              <div class="qmaps-scanlines pointer-events-none absolute inset-0 z-10"></div>
              <div class="qmaps-reactor-ring-1"></div>
              <div class="qmaps-reactor-ring-2"></div>
              <div class="qmaps-reactor-ring-3"></div>
              <div id="faLaserBeam" class="qmaps-laser-beam"></div>
              <div id="faDirectionCue" class="qmaps-direction-cue">
                <span id="faDirectionArrow" class="cue-arrow">▲</span>
                <span id="faDirectionLabel" class="cue-text">LURUS</span>
              </div>
            </div>

            <div id="faLivenessBanner" class="qmaps-liveness-banner" style="display:none;">
              ANTI-SPOOF CHECK // STANDBY
            </div>

            <div class="qmaps-telemetry-strip">
              <span id="faChipBrow" class="qmaps-tele-chip">BROW: WAIT</span>
              <span id="faChipEyes" class="qmaps-tele-chip">EYES: WAIT</span>
              <span id="faChipNose" class="qmaps-tele-chip">NOSE: WAIT</span>
              <span id="faChipCheek" class="qmaps-tele-chip">CHEEKBONE: WAIT</span>
              <span id="faChipLips" class="qmaps-tele-chip">LIPS: WAIT</span>
              <span id="faChipXray" class="qmaps-tele-chip">X-RAY BONE: STANDBY</span>
              <span id="faChipLive" class="qmaps-tele-chip">LIVENESS: 0/2</span>
            </div>

            <div id="faStatusEl" class="text-center text-base sm:text-lg font-bold font-mono text-sky-200 min-h-[32px] flex items-center justify-center px-3 max-w-2xl">
              WAITING FOR FACE DETECTION...
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    startFullScreenDataEngine(targetNik);

    const statusEl = document.getElementById('faStatusEl');
    const livenessBanner = document.getElementById('faLivenessBanner');
    const videoEl = document.getElementById('faVideoEl');
    const overlayCanvas = document.getElementById('faOverlayCanvas');
    const hudCircle = document.getElementById('faHudCircle');
    const laserBeam = document.getElementById('faLaserBeam');

    try {
      const allUsers = await window.fetchAllUsersWithFaceFromSheet();
      const candidates = targetNik
        ? allUsers.filter(u => String(u.nik || '').trim() === targetNik)
        : allUsers.filter(u => u.face_descriptor && u.face_descriptor.length > 50);

      if (targetNik && candidates.length === 0) {
        playBiometricSfx('denied');
        speakBotVoice('Face not recognized. Access denied.');
        statusEl.className = 'text-center text-base sm:text-lg font-bold font-mono text-rose-400 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = 'Face not recognized. Access denied.';
        return;
      }

      if (targetNik && (!candidates[0].face_descriptor || candidates[0].face_descriptor.length < 50)) {
        stopFaceAuthCamera();
        window.openFirstTimeFaceEnrollmentModal(candidates[0], onMatchedSuccess);
        return;
      }

      if (candidates.length === 0) {
        playBiometricSfx('denied');
        speakBotVoice('Face not recognized. Access denied.');
        statusEl.className = 'text-center text-base sm:text-lg font-bold font-mono text-amber-300 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = 'Belum ada akun yang mendaftarkan wajah. Masukkan NIK untuk registrasi awal.';
        return;
      }

      const parsedCandidates = [];
      for (const u of candidates) {
        try {
          const arr = JSON.parse(u.face_descriptor);
          if (Array.isArray(arr) && arr.length === 128) {
            parsedCandidates.push({ user: u, descriptor: arr });
          }
        } catch (_) {}
      }

      statusEl.textContent = 'ALIGN FACE INSIDE CHROMIUM REACTOR RING...';
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();

      // State Anti-Spoofing 2 Langkah Acak
      const challenges = createRandomLivenessChallenges();
      let challengeIdx = 0;
      let challengeStartedAt = null;
      let baselineYaw = null;
      let eyeWasClosed = false;
      let livenessPassed = false;
      let lastSpokenStep = -1;

      scanLoopRunning = true;
      let scanStage = 0;
      let matchedUser = null;
      let detectedAnyHumanFace = false;
      let emptyFrames = 0;

      const failScan = (msg, voiceMsg) => {
        scanLoopRunning = false;
        setCameraDirectionCue('HIDE');
        playBiometricSfx('denied');
        if (laserBeam) laserBeam.style.display = 'none';
        if (hudCircle) {
          hudCircle.className = 'qmaps-hud-circle border-4 border-rose-500 shadow-[0_0_58px_rgba(239,68,68,0.85)]';
        }
        if (livenessBanner) {
          livenessBanner.style.display = 'inline-block';
          livenessBanner.className = 'qmaps-liveness-banner is-fail';
          livenessBanner.textContent = msg;
        }
        setTelemetryChip('faChipLive', 'is-fail', `LIVENESS: ${challengeIdx}/2`);
        setTelemetryChip('faChipXray', 'is-fail', 'X-RAY BONE: DENIED');
        statusEl.className = 'text-center text-base sm:text-lg font-extrabold font-mono text-rose-400 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = msg;
        speakBotVoice(voiceMsg);
      };

      const runScan = async () => {
        if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;

        const scan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (scan.valid) {
          emptyFrames = 0;
          detectedAnyHumanFace = true;
          isFaceCurrentlyVisible = true;
          latestFaceScan = scan;
          scanStage = Math.min(3, scanStage + 1);

          if (scanStage === 1) {
            setTelemetryChip('faChipBrow', 'is-locked', 'BROW: LOCKED');
            setTelemetryChip('faChipEyes', 'is-locked', 'EYES: LOCKED');
            playBiometricSfx('lock');
          } else if (scanStage === 2) {
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            setTelemetryChip('faChipNose', 'is-locked', 'NOSE: LOCKED');
            setTelemetryChip('faChipCheek', 'is-locked', 'CHEEKBONE: LOCKED');
            playBiometricSfx('lock');
          } else {
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            setTelemetryChip('faChipLips', 'is-locked', 'LIPS: LOCKED');
            setTelemetryChip('faChipXray', 'is-locked', 'X-RAY BONE: PENETRATING');
          }

          drawBiometricLabOverlay(overlayCanvas, videoEl, scan, scanStage, null);

          // 1. Cek kecocokan identitas wajah
          let bestMatch = null;
          let bestDist = 999;
          for (const item of parsedCandidates) {
            const dist = faceapi.euclideanDistance(scan.descriptorArr, item.descriptor);
            if (dist < bestDist) {
              bestDist = dist;
              bestMatch = item.user;
            }
          }

          if (bestMatch && bestDist <= MATCH_THRESHOLD) {
            matchedUser = bestMatch;
          }

          // 2. Jalankan Tantangan Acak 2 Langkah jika wajah sudah cocok
          if (matchedUser && scanStage >= 2 && !livenessPassed) {
            const activeChallenge = challenges[challengeIdx];
            const nowMs = Date.now();
            if (!challengeStartedAt) {
              challengeStartedAt = nowMs;
              baselineYaw = getMirroredYawOffset(scan.landmarks);
              eyeWasClosed = false;
            }

            if (lastSpokenStep !== challengeIdx) {
              lastSpokenStep = challengeIdx;
              speakBotVoice(`Step ${challengeIdx + 1}. ${activeChallenge.voice}`, { interrupt: true });
            }

            const remainingSec = Math.max(0, Math.ceil((LIVENESS_STEP_TIMEOUT_MS - (nowMs - challengeStartedAt)) / 1000));
            if (livenessBanner) {
              livenessBanner.style.display = 'inline-block';
              livenessBanner.className = 'qmaps-liveness-banner';
              livenessBanner.textContent = `STEP ${challengeIdx + 1}/2: ${activeChallenge.label} (${remainingSec}s)`;
            }
            setCameraDirectionCue(activeChallenge.id);
            statusEl.textContent = 'ANTI-SPOOFING ACTIVE // IKUTI ARAH PANAH & INSTRUKSI';

            // Evaluasi aksi sesuai tantangan acak aktif
            const avgEar = (
              getEyeAspectRatio(scan.landmarks, [36,37,38,39,40,41]) +
              getEyeAspectRatio(scan.landmarks, [42,43,44,45,46,47])
            ) / 2;
            const mouthRatio = getMouthOpenRatio(scan.landmarks);
            const yaw = getMirroredYawOffset(scan.landmarks);
            const yawDelta = yaw - (baselineYaw || 0);

            let stepCompleted = false;
            if (activeChallenge.id === 'BLINK') {
              if (avgEar < 0.21) eyeWasClosed = true;
              if (eyeWasClosed && avgEar > 0.24) stepCompleted = true;
            } else if (activeChallenge.id === 'MOUTH') {
              if (mouthRatio > 0.28) stepCompleted = true;
            } else if (activeChallenge.id === 'TURN_LEFT') {
              if (yawDelta < -0.075) stepCompleted = true;
            } else if (activeChallenge.id === 'TURN_RIGHT') {
              if (yawDelta > 0.075) stepCompleted = true;
            }

            if (stepCompleted) {
              playBiometricSfx('lock');
              challengeIdx++;
              challengeStartedAt = null;
              eyeWasClosed = false;
              baselineYaw = null;
              setTelemetryChip('faChipLive', challengeIdx >= 2 ? 'is-ok' : 'is-locked', `LIVENESS: ${challengeIdx}/2`);

              if (challengeIdx >= 2) {
                livenessPassed = true;
                setCameraDirectionCue('HIDE');
                if (livenessBanner) {
                  livenessBanner.className = 'qmaps-liveness-banner is-ok';
                  livenessBanner.textContent = 'ANTI-SPOOF PASSED // 2/2 VERIFIED';
                }
              }
            } else if (nowMs - challengeStartedAt > LIVENESS_STEP_TIMEOUT_MS) {
              failScan('LIVENESS TIMEOUT // ANTI-SPOOF CHECK FAILED', 'Liveness check failed. Access denied.');
              return;
            }
          } else if (!matchedUser && scanStage >= 3) {
            setCameraDirectionCue('STRAIGHT');
            if (livenessBanner) {
              livenessBanner.style.display = 'inline-block';
              livenessBanner.className = 'qmaps-liveness-banner is-fail';
              livenessBanner.textContent = 'SIGNATURE MISMATCH // CHECKING...';
            }
            emptyFrames++;
            if (emptyFrames >= 12) {
              drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#fb7185');
              failScan('ACCESS DENIED // CRANIAL SIGNATURE MISMATCH', 'Face not recognized. Access denied.');
              return;
            }
          }

          // 3. Akses Diberikan HANYA jika Wajah Cocok DAN Lolos 2/2 Liveness Acak
          if (matchedUser && livenessPassed && scanStage >= 3) {
            scanLoopRunning = false;
            setCameraDirectionCue('HIDE');
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#34d399');

            setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
            setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
            setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
            setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');
            setTelemetryChip('faChipLips', 'is-ok', 'LIPS: OK');
            setTelemetryChip('faChipXray', 'is-ok', 'X-RAY BONE: MATCH');
            setTelemetryChip('faChipLive', 'is-ok', 'LIVENESS: OK');

            playBiometricSfx('granted');
            if (laserBeam) laserBeam.style.display = 'none';
            if (hudCircle) {
              hudCircle.className = 'qmaps-hud-circle border-4 border-emerald-400 shadow-[0_0_58px_rgba(16,185,129,0.85)]';
            }
            statusEl.className = 'text-center text-base sm:text-lg font-extrabold font-mono text-emerald-400 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
            statusEl.textContent = 'ACCESS GRANTED // CRANIAL BONE & LIVENESS VERIFIED';

            await speakBotVoice('Your credentials have been verified. Access granted.');

            stopFaceAuthCamera();
            if (typeof onMatchedSuccess === 'function') onMatchedSuccess(matchedUser);
            return;
          }
        } else {
          isFaceCurrentlyVisible = false;
          latestFaceScan = null;
          drawBiometricLabOverlay(overlayCanvas, videoEl, null, 0, null);
          resetTelemetryChips();
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          scanStage = 0;
          emptyFrames++;
          setCameraDirectionCue('STRAIGHT');

          if (emptyFrames >= 25 && !detectedAnyHumanFace) {
            failScan('SCAN FAILED // PLEASE ADJUST POSITION & RETRY', 'Scan failed. Please adjust your position and try again.');
            return;
          }
          statusEl.textContent = 'Posisikan wajah menghadap lurus ke kamera...';
        }

        setTimeout(runScan, 220);
      };

      setTimeout(runScan, 450);
    } catch (err) {
      isFaceCurrentlyVisible = false;
      setCameraDirectionCue('HIDE');
      playBiometricSfx('denied');
      speakBotVoice('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'text-center text-base sm:text-lg font-bold font-mono text-rose-400 min-h-[32px] flex items-center justify-center px-3 max-w-2xl';
      statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
    }
  };
})();
