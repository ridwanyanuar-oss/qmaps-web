// =========================================================================
// QMAPS MODULE: MICRO SCANNING SYSTEM (CHROMIUM METALLIC / REACTOR X-RAY)
// =========================================================================
(function () {
  if (window.__QMAPS_FACE_AUTH_LOADED__) return;
  window.__QMAPS_FACE_AUTH_LOADED__ = true;

  const FACE_API_JS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js';
  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const FALLBACK_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby7kJHM3ngpVleVvgnS5AkjrMggV77jJAYVzBDyd1K4qph5jEVZyS48j7DxG1ssXGMO/exec';
  const MATCH_THRESHOLD = 0.45;

  let modelsReady = false;
  let loadingPromise = null;
  let activeCamStream = null;
  let scanLoopRunning = false;
  let sharedAudioCtx = null;
  let codeStreamTimer = null;

  // =========================================================================
  // 0. CSS MICRO SCANNING SYSTEM, CHROMIUM REACTOR & LIVE CODE STREAM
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
      .qmaps-face-modal-card {
        width: 97vw;
        max-width: 97vw;
        height: 95vh;
        max-height: 95vh;
        display: flex;
        flex-direction: column;
        background:
          radial-gradient(circle at 50% 48%, rgba(14, 165, 233, 0.16) 0%, rgba(7, 15, 28, 0.92) 48%, #02050b 100%);
        border: 1px solid rgba(203, 213, 225, 0.55);
        box-shadow:
          0 0 0 1px rgba(56, 189, 248, 0.3),
          0 30px 80px rgba(0, 0, 0, 0.95),
          inset 0 0 50px rgba(14, 165, 233, 0.12);
      }
      .qmaps-chrome-header {
        background: linear-gradient(90deg, #090e17 0%, #1e293b 22%, #0c2c4d 50%, #1e293b 78%, #090e17 100%);
        border-bottom: 1.5px solid rgba(186, 230, 253, 0.5);
        box-shadow: inset 0 -1px 0 rgba(56, 189, 248, 0.5), 0 4px 18px rgba(0, 0, 0, 0.6);
      }
      .qmaps-face-modal-body {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        padding: 12px 16px;
        position: relative;
        overflow: hidden;
      }
      .qmaps-reactor-stage {
        position: relative;
        width: 100%;
        flex: 1;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 20px;
      }
      .qmaps-code-rail {
        flex: 1;
        max-width: 290px;
        height: min(64vh, 520px);
        background: linear-gradient(180deg, rgba(2, 6, 23, 0.85) 0%, rgba(12, 26, 46, 0.65) 50%, rgba(2, 6, 23, 0.85) 100%);
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 10px;
        padding: 10px;
        overflow: hidden;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9.5px;
        line-height: 1.48;
        color: #7dd3fc;
        text-shadow: 0 0 6px rgba(56, 189, 248, 0.55);
        box-shadow: inset 0 0 18px rgba(14, 165, 233, 0.16);
        display: none;
        flex-direction: column;
      }
      @media (min-width: 960px) {
        .qmaps-code-rail {
          display: flex;
        }
      }
      .qmaps-code-rail-title {
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.18em;
        color: #e2e8f0;
        border-bottom: 1px solid rgba(56, 189, 248, 0.4);
        padding-bottom: 4px;
        margin-bottom: 6px;
        display: flex;
        justify-content: space-between;
      }
      .qmaps-code-rail-lines {
        flex: 1;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .qmaps-hud-circle {
        position: relative;
        width: min(82vw, 60vh);
        height: min(82vw, 60vh);
        border-radius: 9999px;
        overflow: hidden;
        background: #020617;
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
        filter: grayscale(100%) contrast(1.85) brightness(0.86) sepia(32%) hue-rotate(160deg) saturate(2.4);
        transition: filter 0.35s ease;
      }
      .qmaps-video-normal {
        filter: grayscale(20%) contrast(1.12) brightness(1.0);
        transition: filter 0.35s ease;
      }
      .qmaps-scan-grid {
        background-image:
          linear-gradient(rgba(125, 211, 252, 0.13) 1px, transparent 1px),
          linear-gradient(90deg, rgba(125, 211, 252, 0.13) 1px, transparent 1px);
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
      .qmaps-telemetry-strip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 6px;
        max-width: 820px;
      }
      .qmaps-tele-chip {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.09em;
        padding: 4px 10px;
        border-radius: 4px;
        background: linear-gradient(180deg, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.95));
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
  // 0B. ENGINE EFEK SUARA SCI-FI & LIVE SCROLLING CODE STREAM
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

  function startTelemetryCodeStreams(nik) {
    stopTelemetryCodeStreams();
    const leftBox = document.getElementById('faCodeRailLeft');
    const rightBox = document.getElementById('faCodeRailRight');
    if (!leftBox && !rightBox) return;

    const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const flt = () => (Math.random() * 1.9999 - 0.9999).toFixed(4);
    const leftLines = [];
    const rightLines = [];

    const leftOps = [
      () => `> SCAN_CRANIUM 0x${hex()} :: ${flt()}`,
      () => `> ORBITAL_EYE_L [${hex()}] OK`,
      () => `> ORBITAL_EYE_R [${hex()}] OK`,
      () => `> NASAL_BRIDGE Z=${(Math.random()*9+1).toFixed(2)}mm`,
      () => `> ZYGOMATIC_ARCH VEC(${flt()})`,
      () => `> MANDIBLE_CURVE 0x${hex()}`,
      () => `> XRAY_DENSITY ${(86 + Math.random()*13).toFixed(1)}%`,
      () => `> AUTH_NIK:${nik || 'AUTO'} -> 0x${hex()}`
    ];

    const rightOps = [
      () => `DESC[128] = [${flt()}, ${flt()}]`,
      () => `BONE_MESH_TRI #${Math.floor(Math.random()*999)} -> SYNC`,
      () => `REACTOR_CORE_TEMP ${(36.2 + Math.random()*1.4).toFixed(2)}°C`,
      () => `USG_ECHO_DEPTH ${(1.4 + Math.random()*3.8).toFixed(2)}cm`,
      () => `HASH::SHA256_${hex()}${hex()}`,
      () => `LIVENESS_PULSE ${(94 + Math.random()*5.8).toFixed(1)}%`,
      () => `DIST_TOLERANCE <= 0.4500`,
      () => `CHROMIUM_BUS_CLK 0x${hex()}`
    ];

    const pushLines = () => {
      if (!document.getElementById('qmapsFaceAuthModal')) {
        stopTelemetryCodeStreams();
        return;
      }
      leftLines.push(leftOps[Math.floor(Math.random() * leftOps.length)]());
      rightLines.push(rightOps[Math.floor(Math.random() * rightOps.length)]());
      if (leftLines.length > 26) leftLines.shift();
      if (rightLines.length > 26) rightLines.shift();

      if (leftBox) {
        leftBox.innerHTML = leftLines.map((l, i) =>
          `<div style="opacity:${0.35 + (i / leftLines.length) * 0.65};color:${i === leftLines.length - 1 ? '#f8fafc' : '#7dd3fc'};">${l}</div>`
        ).join('');
      }
      if (rightBox) {
        rightBox.innerHTML = rightLines.map((l, i) =>
          `<div style="opacity:${0.35 + (i / rightLines.length) * 0.65};color:${i === rightLines.length - 1 ? '#a5f3fc' : '#94a3b8'};">${l}</div>`
        ).join('');
      }
    };

    for (let i = 0; i < 18; i++) pushLines();
    codeStreamTimer = setInterval(pushLines, 160);
  }

  function stopTelemetryCodeStreams() {
    if (codeStreamTimer) {
      clearInterval(codeStreamTimer);
      codeStreamTimer = null;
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
  // 0C. X-RAY / USG / RONTGEN TULANG WAJAH (68 LANDMARKS + CRANIAL WIREFRAME)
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
    ctx.lineWidth = 1.5;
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
      ctx.font = 'bold 9.5px monospace';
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

    const pts = scan.landmarks.map(p => ({ x: vw - p.x, y: p.y }));
    const accent = resultColor || '#38bdf8';
    const boneWhite = resultColor ? '#ecfdf5' : '#e0f2fe';

    // 1. Efek Siluet X-Ray Rongga Mata, Tulang Hidung, Tulang Pipi & Rahang (tahap >= 3)
    if (stage >= 3) {
      const eyeL = avgPoint(pts, [36,37,38,39,40,41]);
      const eyeR = avgPoint(pts, [42,43,44,45,46,47]);
      const browC = avgPoint(pts, [20,21,22,23]);
      const chin = pts[8];

      // Translucent X-Ray Skull Plate (Dibalik Kulit Wajah)
      if (browC && chin) {
        const faceH = Math.hypot(chin.x - browC.x, chin.y - browC.y);
        const skullGrad = ctx.createRadialGradient(
          browC.x, browC.y + faceH * 0.35, faceH * 0.08,
          browC.x, browC.y + faceH * 0.35, faceH * 0.85
        );
        skullGrad.addColorStop(0, resultColor ? `${resultColor}2e` : 'rgba(186, 230, 253, 0.24)');
        skullGrad.addColorStop(0.65, resultColor ? `${resultColor}16` : 'rgba(14, 165, 233, 0.14)');
        skullGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.fillStyle = skullGrad;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i <= 16; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.quadraticCurveTo(pts[16].x, browC.y - faceH * 0.42, browC.x, browC.y - faceH * 0.45);
        ctx.quadraticCurveTo(pts[0].x, browC.y - faceH * 0.42, pts[0].x, pts[0].y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Rongga Mata (Orbital Bone Sockets)
      [eyeL, eyeR].forEach(eye => {
        if (!eye) return;
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
        ctx.strokeStyle = boneWhite;
        ctx.lineWidth = 2.0;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.ellipse(eye.x, eye.y, 17, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      // Rangka Tulang Tengkorak & Zygomatic (Pipi)
      const boneLinks = [
        [0, 17], [1, 36], [2, 31], [3, 48], [4, 48], [5, 59], [6, 58], [8, 57],
        [16, 26], [15, 45], [14, 35], [13, 54], [12, 54], [11, 55], [10, 56], [8, 57],
        [1, 2], [2, 29], [15, 14], [14, 29], [36, 31], [45, 35], [2, 39], [14, 42],
        [21, 27], [22, 27], [21, 22], [39, 27], [42, 27], [39, 28], [42, 28],
        [30, 51], [31, 48], [35, 54], [33, 51], [4, 6], [12, 10], [3, 30], [13, 30]
      ];
      ctx.save();
      ctx.strokeStyle = resultColor ? `${resultColor}cc` : 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 1.25;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 8;
      boneLinks.forEach(([a, b]) => {
        if (!pts[a] || !pts[b]) return;
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      });
      ctx.restore();

      // Garis Tulang Rahang (Mandibula)
      drawPolyline(ctx, pts, [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16], boneWhite, 2.2, false);
    }

    // 2. Alis & Mata (tahap >= 1)
    if (stage >= 1) {
      drawPolyline(ctx, pts, [17,18,19,20,21], accent, 2.0);
      drawPolyline(ctx, pts, [22,23,24,25,26], accent, 2.0);
      drawPolyline(ctx, pts, [36,37,38,39,40,41], boneWhite, 1.6, true);
      drawPolyline(ctx, pts, [42,43,44,45,46,47], boneWhite, 1.6, true);

      const eyeL = avgPoint(pts, [36,37,38,39,40,41]);
      const eyeR = avgPoint(pts, [42,43,44,45,46,47]);
      const browC = avgPoint(pts, [20,21,22,23]);
      if (eyeL) drawTargetReticle(ctx, eyeL.x, eyeL.y, 13, accent, 'EYE-L');
      if (eyeR) drawTargetReticle(ctx, eyeR.x, eyeR.y, 13, accent, 'EYE-R');
      if (browC) drawTargetReticle(ctx, browC.x, browC.y - 5, 9, boneWhite, 'BROW');
    }

    // 3. Hidung & Tulang Pipi (tahap >= 2)
    if (stage >= 2) {
      drawPolyline(ctx, pts, [27,28,29,30], accent, 2.0);
      drawPolyline(ctx, pts, [31,32,33,34,35], accent, 1.8);
      const noseTip = pts[30];
      if (noseTip) drawTargetReticle(ctx, noseTip.x, noseTip.y, 10, accent, 'NOSE');

      const cheekL = avgPoint(pts, [2,3,31]);
      const cheekR = avgPoint(pts, [13,14,35]);
      if (cheekL) drawTargetReticle(ctx, cheekL.x, cheekL.y, 10, boneWhite, 'CHEEK-L');
      if (cheekR) drawTargetReticle(ctx, cheekR.x, cheekR.y, 10, boneWhite, 'CHEEK-R');
    }

    // 4. Bibir & Rahang Bawah (tahap >= 3)
    if (stage >= 3) {
      drawPolyline(ctx, pts, [48,49,50,51,52,53,54,55,56,57,58,59], accent, 1.8, true);
      drawPolyline(ctx, pts, [60,61,62,63,64,65,66,67], boneWhite, 1.3, true);
      const lipC = avgPoint(pts, [51,57,62,66]);
      if (lipC) drawTargetReticle(ctx, lipC.x, lipC.y, 12, accent, 'LIPS');
    }

    // 5. Titik node mikro chromium di seluruh 68 landmark
    ctx.save();
    ctx.fillStyle = boneWhite;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 7;
    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function stopFaceAuthCamera() {
    scanLoopRunning = false;
    stopTelemetryCodeStreams();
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
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-2 font-sans">
        <div class="qmaps-face-modal-card rounded-2xl overflow-hidden text-white">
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
            <div class="qmaps-reactor-stage">
              <div class="qmaps-code-rail">
                <div class="qmaps-code-rail-title"><span>CRANIAL TELEMETRY</span><span class="text-sky-400">LIVE</span></div>
                <div id="faCodeRailLeft" class="qmaps-code-rail-lines"></div>
              </div>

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
              </div>

              <div class="qmaps-code-rail">
                <div class="qmaps-code-rail-title"><span>X-RAY BONE MATRIX</span><span class="text-emerald-400">ACTIVE</span></div>
                <div id="faCodeRailRight" class="qmaps-code-rail-lines"></div>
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

            <div id="faStatusEl" class="text-center text-sm font-bold font-mono text-amber-200 min-h-[30px] flex items-center justify-center px-3 max-w-2xl">
              INITIALIZING CHROMIUM REACTOR SCANNER...
            </div>

            <button type="button" id="faEnrollCaptureBtn" class="w-full max-w-md py-3.5 px-6 rounded-xl bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 font-black text-sm uppercase tracking-widest shadow-[0_0_24px_rgba(56,189,248,0.5)] cursor-pointer shrink-0">
              📸 SCAN &amp; DAFTARKAN WAJAH
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    startTelemetryCodeStreams(userRecord.nik);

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
      statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Izinkan akses kamera');
      captureBtn.disabled = true;
      return;
    }

    captureBtn.addEventListener('click', async () => {
      captureBtn.disabled = true;
      captureBtn.textContent = '⏳ EXECUTING X-RAY MICRO SCAN...';
      playBiometricSfx('tick');
      videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
      statusEl.textContent = 'SCANNING CRANIAL BONE & LANDMARK VECTORS...';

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
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          playBiometricSfx('denied');
          speakBotVoice('Scan failed. Please adjust your position and try again.');
          resetTelemetryChips();
          setTelemetryChip('faChipXray', 'is-fail', 'X-RAY BONE: FAILED');
          if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-rose-500';
          statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
          statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
          captureBtn.disabled = false;
          captureBtn.textContent = '📸 COBA DAFTARKAN ULANG';
          return;
        }

        drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 1, '#38bdf8');
        setTelemetryChip('faChipBrow', 'is-locked', 'BROW: LOCKED');
        setTelemetryChip('faChipEyes', 'is-locked', 'EYES: LOCKED');
        playBiometricSfx('lock');
        await new Promise(r => setTimeout(r, 260));

        drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 2, '#38bdf8');
        setTelemetryChip('faChipNose', 'is-locked', 'NOSE: LOCKED');
        setTelemetryChip('faChipCheek', 'is-locked', 'CHEEKBONE: LOCKED');
        playBiometricSfx('lock');
        await new Promise(r => setTimeout(r, 260));

        drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#34d399');
        setTelemetryChip('faChipLips', 'is-ok', 'LIPS: VERIFIED');
        setTelemetryChip('faChipXray', 'is-ok', 'X-RAY BONE: LOCKED');
        setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
        setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
        setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
        setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');

        const photoBase64 = canvasEl.toDataURL('image/jpeg', 0.85);
        playBiometricSfx('granted');
        if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-emerald-400 shadow-[0_0_52px_rgba(16,185,129,0.85)]';
        statusEl.className = 'text-center text-sm font-extrabold font-mono text-emerald-300 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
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
        videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
        playBiometricSfx('denied');
        speakBotVoice('Scan failed. Please adjust your position and try again.');
        statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
        captureBtn.disabled = false;
        captureBtn.textContent = '📸 COBA LAGI';
      }
    });
  };

  // =========================================================================
  // 4B. MODAL VERIFIKASI & LOGIN WAJAH (MICRO SCANNING SYSTEM + X-RAY)
  // =========================================================================
  window.openQmapsFaceLoginModal = async function (optionalNik, onMatchedSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    const targetNik = String(optionalNik || '').trim();

    playBiometricSfx('init');
    speakBotVoice('Micro scanning system initialized. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-2 font-sans">
        <div class="qmaps-face-modal-card rounded-2xl overflow-hidden text-white">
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
            <div class="qmaps-reactor-stage">
              <div class="qmaps-code-rail">
                <div class="qmaps-code-rail-title"><span>CRANIAL TELEMETRY</span><span class="text-sky-400">LIVE</span></div>
                <div id="faCodeRailLeft" class="qmaps-code-rail-lines"></div>
              </div>

              <div id="faHudCircle" class="qmaps-hud-circle qmaps-hud-ring-active">
                <video id="faVideoEl" autoplay playsinline muted class="qmaps-video-normal w-full h-full object-cover scale-x-[-1]"></video>
                <canvas id="faOverlayCanvas" class="pointer-events-none absolute inset-0 w-full h-full object-cover z-20"></canvas>
                <div class="qmaps-scan-grid pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-scanlines pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-reactor-ring-1"></div>
                <div class="qmaps-reactor-ring-2"></div>
                <div class="qmaps-reactor-ring-3"></div>
                <div id="faLaserBeam" class="qmaps-laser-beam"></div>
              </div>

              <div class="qmaps-code-rail">
                <div class="qmaps-code-rail-title"><span>X-RAY BONE MATRIX</span><span class="text-emerald-400">ACTIVE</span></div>
                <div id="faCodeRailRight" class="qmaps-code-rail-lines"></div>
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

            <div id="faStatusEl" class="text-center text-sm font-bold font-mono text-sky-200 min-h-[30px] flex items-center justify-center px-3 max-w-2xl">
              INITIALIZING CHROMIUM REACTOR PROTOCOL...
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    startTelemetryCodeStreams(targetNik);

    const statusEl = document.getElementById('faStatusEl');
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
        statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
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
        statusEl.className = 'text-center text-sm font-bold font-mono text-amber-300 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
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

      scanLoopRunning = true;
      let attempts = 0;
      let detectedAnyHumanFace = false;
      let scanStage = 0;

      const runScan = async () => {
        if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;
        attempts++;
        playBiometricSfx('tick');

        const scan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (scan.valid) {
          detectedAnyHumanFace = true;
          scanStage = Math.min(3, scanStage + 1);

          if (scanStage === 1) {
            setTelemetryChip('faChipBrow', 'is-locked', 'BROW: LOCKED');
            setTelemetryChip('faChipEyes', 'is-locked', 'EYES: LOCKED');
            playBiometricSfx('lock');
            statusEl.textContent = `SCANNING ORBITAL EYES & BROW [${attempts}/18]...`;
          } else if (scanStage === 2) {
            setTelemetryChip('faChipNose', 'is-locked', 'NOSE: LOCKED');
            setTelemetryChip('faChipCheek', 'is-locked', 'CHEEKBONE: LOCKED');
            playBiometricSfx('lock');
            statusEl.textContent = `SCANNING NASAL BRIDGE & CHEEKBONES [${attempts}/18]...`;
          } else {
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            setTelemetryChip('faChipLips', 'is-locked', 'LIPS: LOCKED');
            setTelemetryChip('faChipXray', 'is-locked', 'X-RAY BONE: PENETRATING');
            statusEl.textContent = `X-RAY FACIAL BONE & SKULL VERIFICATION [${attempts}/18]...`;
          }

          drawBiometricLabOverlay(overlayCanvas, videoEl, scan, scanStage, null);

          let bestMatch = null;
          let bestDist = 999;

          for (const item of parsedCandidates) {
            const dist = faceapi.euclideanDistance(scan.descriptorArr, item.descriptor);
            if (dist < bestDist) {
              bestDist = dist;
              bestMatch = item.user;
            }
          }

          if (bestMatch && bestDist <= MATCH_THRESHOLD && scanStage >= 3) {
            scanLoopRunning = false;
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#34d399');

            setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
            setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
            setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
            setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');
            setTelemetryChip('faChipLips', 'is-ok', 'LIPS: OK');
            setTelemetryChip('faChipXray', 'is-ok', 'X-RAY BONE: MATCH');

            playBiometricSfx('granted');
            if (laserBeam) laserBeam.style.display = 'none';
            if (hudCircle) {
              hudCircle.className = 'qmaps-hud-circle border-4 border-emerald-400 shadow-[0_0_58px_rgba(16,185,129,0.85)]';
            }
            statusEl.className = 'text-center text-sm font-extrabold font-mono text-emerald-400 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
            statusEl.textContent = 'ACCESS GRANTED // CRANIAL BONE & CREDENTIAL VERIFIED';

            await speakBotVoice(
              'Your credentials have been verified. Access granted.'
            );

            stopFaceAuthCamera();
            if (typeof onMatchedSuccess === 'function') onMatchedSuccess(bestMatch);
            return;
          }
        } else {
          drawBiometricLabOverlay(overlayCanvas, videoEl, null, 0, null);
          resetTelemetryChips();
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          scanStage = 0;
          statusEl.textContent = `Scanning face (${attempts}/18). Please look directly at the camera...`;
        }

        if (attempts >= 18) {
          scanLoopRunning = false;
          playBiometricSfx('denied');
          if (laserBeam) laserBeam.style.display = 'none';
          if (hudCircle) {
            hudCircle.className = 'qmaps-hud-circle border-4 border-rose-500 shadow-[0_0_58px_rgba(239,68,68,0.85)]';
          }
          if (detectedAnyHumanFace && scan.valid) {
            drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#fb7185');
          }
          setTelemetryChip('faChipXray', 'is-fail', 'X-RAY BONE: DENIED');
          statusEl.className = 'text-center text-sm font-extrabold font-mono text-rose-400 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';

          if (detectedAnyHumanFace) {
            statusEl.textContent = 'ACCESS DENIED // CRANIAL SIGNATURE MISMATCH';
            speakBotVoice('Face not recognized. Access denied.');
          } else {
            statusEl.textContent = 'SCAN FAILED // PLEASE ADJUST POSITION & RETRY';
            speakBotVoice('Scan failed. Please adjust your position and try again.');
          }
          return;
        }

        setTimeout(runScan, 540);
      };

      setTimeout(runScan, 600);
    } catch (err) {
      playBiometricSfx('denied');
      speakBotVoice('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[30px] flex items-center justify-center px-3 max-w-2xl';
      statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
    }
  };
})();
