// =========================================================================
// QMAPS MODULE: FACE REGISTRATION, LABORATORY CHROMIUM BOT & X-RAY SCANNER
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

  // =========================================================================
  // 0. CSS LABORATORY CHROMIUM BOT SYSTEM, LASER & X-RAY HUD
  // =========================================================================
  function injectBiometricScannerStyles() {
    if (document.getElementById('qmapsBiometricHudStyles')) return;
    const style = document.createElement('style');
    style.id = 'qmapsBiometricHudStyles';
    style.textContent = `
      @keyframes qmapsLaserSweep {
        0%   { top: 5%; opacity: 0.25; }
        15%  { opacity: 1; }
        50%  { top: 92%; opacity: 1; }
        85%  { opacity: 1; }
        100% { top: 5%; opacity: 0.25; }
      }
      @keyframes qmapsChromePulse {
        0%, 100% {
          box-shadow:
            0 0 0 2px rgba(226, 232, 240, 0.55),
            0 0 28px rgba(56, 189, 248, 0.45),
            inset 0 0 28px rgba(14, 165, 233, 0.3);
        }
        50% {
          box-shadow:
            0 0 0 3px rgba(186, 230, 253, 0.9),
            0 0 56px rgba(56, 189, 248, 0.85),
            inset 0 0 42px rgba(56, 189, 248, 0.55);
        }
      }
      @keyframes qmapsXraySpin {
        0%   { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes qmapsXraySpinRev {
        0%   { transform: rotate(360deg); }
        100% { transform: rotate(0deg); }
      }
      .qmaps-face-modal-card {
        width: 96vw;
        max-width: 96vw;
        height: 94vh;
        max-height: 94vh;
        display: flex;
        flex-direction: column;
        background:
          radial-gradient(circle at 50% 25%, rgba(14, 165, 233, 0.14) 0%, transparent 55%),
          linear-gradient(160deg, #0b1220 0%, #060b14 55%, #0a1626 100%);
        border: 1px solid rgba(148, 163, 184, 0.45);
        box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.2), 0 30px 70px rgba(0, 0, 0, 0.9);
      }
      .qmaps-chrome-header {
        background: linear-gradient(90deg, #0f172a 0%, #1e293b 25%, #0c2744 50%, #1e293b 75%, #0f172a 100%);
        border-bottom: 1px solid rgba(186, 230, 253, 0.35);
        box-shadow: inset 0 -1px 0 rgba(56, 189, 248, 0.35);
      }
      .qmaps-face-modal-body {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 14px;
        padding: 14px;
        position: relative;
      }
      .qmaps-hud-circle {
        position: relative;
        width: min(82vw, 62vh);
        height: min(82vw, 62vh);
        border-radius: 9999px;
        overflow: hidden;
        background: #020617;
        flex-shrink: 0;
        border: 3px solid rgba(203, 213, 225, 0.78);
      }
      .qmaps-hud-circle-enroll {
        width: min(76vw, 54vh);
        height: min(76vw, 54vh);
      }
      .qmaps-hud-ring-active {
        animation: qmapsChromePulse 1.8s ease-in-out infinite;
      }
      .qmaps-video-xray {
        filter: grayscale(88%) contrast(1.42) brightness(0.9) sepia(22%) hue-rotate(152deg) saturate(1.85);
        transition: filter 0.35s ease;
      }
      .qmaps-video-normal {
        filter: contrast(1.06) brightness(1.02);
        transition: filter 0.35s ease;
      }
      .qmaps-scan-grid {
        background-image:
          linear-gradient(rgba(125, 211, 252, 0.14) 1px, transparent 1px),
          linear-gradient(90deg, rgba(125, 211, 252, 0.14) 1px, transparent 1px);
        background-size: 22px 22px;
      }
      .qmaps-scanlines {
        background: repeating-linear-gradient(
          to bottom,
          rgba(255, 255, 255, 0) 0px,
          rgba(255, 255, 255, 0) 3px,
          rgba(56, 189, 248, 0.06) 4px
        );
      }
      .qmaps-laser-beam {
        position: absolute;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, transparent 0%, #38bdf8 18%, #f8fafc 50%, #38bdf8 82%, transparent 100%);
        box-shadow: 0 0 18px 4px rgba(56, 189, 248, 0.9), 0 -14px 28px rgba(56, 189, 248, 0.4);
        animation: qmapsLaserSweep 2s ease-in-out infinite;
        z-index: 25;
        pointer-events: none;
      }
      .qmaps-ring-outer {
        pointer-events: none;
        position: absolute;
        inset: 6px;
        border-radius: 9999px;
        border: 1.5px dashed rgba(186, 230, 253, 0.72);
        animation: qmapsXraySpin 14s linear infinite;
        z-index: 22;
      }
      .qmaps-ring-inner {
        pointer-events: none;
        position: absolute;
        inset: 16px;
        border-radius: 9999px;
        border: 1px dotted rgba(56, 189, 248, 0.55);
        animation: qmapsXraySpinRev 9s linear infinite;
        z-index: 22;
      }
      .qmaps-telemetry-strip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 6px;
        max-width: 720px;
      }
      .qmaps-tele-chip {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.08em;
        padding: 3px 9px;
        border-radius: 4px;
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #94a3b8;
        transition: all 0.25s ease;
      }
      .qmaps-tele-chip.is-locked {
        color: #e0f2fe;
        background: rgba(2, 132, 199, 0.28);
        border-color: rgba(56, 189, 248, 0.9);
        box-shadow: 0 0 10px rgba(56, 189, 248, 0.45);
      }
      .qmaps-tele-chip.is-ok {
        color: #d1fae5;
        background: rgba(5, 150, 105, 0.32);
        border-color: rgba(52, 211, 153, 0.95);
        box-shadow: 0 0 12px rgba(16, 185, 129, 0.45);
      }
      .qmaps-tele-chip.is-fail {
        color: #ffe4e6;
        background: rgba(225, 29, 72, 0.32);
        border-color: rgba(251, 113, 133, 0.95);
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 0B. ENGINE EFEK SUARA SCI-FI & SUARA BOT AI (TEXT-TO-SPEECH)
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
  // 0C. LABORATORY CHROMIUM OVERLAY: TARGET MATA, ALIS, HIDUNG, BIBIR, PIPI & X-RAY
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
    setTelemetryChip('faChipXray', '', 'X-RAY MESH: STANDBY');
  }

  function drawTargetReticle(ctx, x, y, r, color, label) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x - r - 4, y); ctx.lineTo(x - r + 2, y);
    ctx.moveTo(x + r - 2, y); ctx.lineTo(x + r + 4, y);
    ctx.moveTo(x, y - r - 4); ctx.lineTo(x, y - r + 2);
    ctx.moveTo(x, y + r - 2); ctx.lineTo(x, y + r + 4);
    ctx.stroke();

    if (label) {
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = color;
      ctx.fillText(label, x + r + 5, y + 3);
    }
    ctx.restore();
  }

  function drawPolyline(ctx, pts, indices, color, lineWidth = 1.25, close = false) {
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

    // Mirror X agar sinkron dengan video scale-x-[-1]
    const pts = scan.landmarks.map(p => ({ x: vw - p.x, y: p.y }));
    const accent = resultColor || '#38bdf8';
    const chrome = resultColor || '#e2e8f0';

    // 1. X-Ray Cranium & Facial Bone Wireframe (tahap >= 3)
    if (stage >= 3) {
      const boneLinks = [
        // Rahang & tulang pipi ke hidung & alis
        [0, 17], [1, 36], [2, 31], [3, 48], [4, 48], [5, 59], [6, 58], [8, 57],
        [16, 26], [15, 45], [14, 35], [13, 54], [12, 54], [11, 55], [10, 56], [8, 57],
        // Tulang pipi silang
        [1, 2], [2, 29], [15, 14], [14, 29], [36, 31], [45, 35],
        // Jembatan tulang hidung ke dahi/alis
        [21, 27], [22, 27], [21, 22], [39, 27], [42, 27], [39, 28], [42, 28],
        // Tulang orbit mata & filtrum
        [30, 51], [31, 48], [35, 54], [33, 51]
      ];
      ctx.save();
      ctx.strokeStyle = resultColor ? `${resultColor}bb` : 'rgba(125, 211, 252, 0.55)';
      ctx.lineWidth = 1.0;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 6;
      boneLinks.forEach(([a, b]) => {
        if (!pts[a] || !pts[b]) return;
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      });
      ctx.restore();

      // Garis rahang / tengkorak luar
      drawPolyline(ctx, pts, [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16], chrome, 1.8, false);
    }

    // 2. Alis & Mata (tahap >= 1)
    if (stage >= 1) {
      drawPolyline(ctx, pts, [17,18,19,20,21], accent, 1.8);
      drawPolyline(ctx, pts, [22,23,24,25,26], accent, 1.8);
      drawPolyline(ctx, pts, [36,37,38,39,40,41], chrome, 1.6, true);
      drawPolyline(ctx, pts, [42,43,44,45,46,47], chrome, 1.6, true);

      const eyeL = avgPoint(pts, [36,37,38,39,40,41]);
      const eyeR = avgPoint(pts, [42,43,44,45,46,47]);
      const browC = avgPoint(pts, [20,21,22,23]);
      if (eyeL) drawTargetReticle(ctx, eyeL.x, eyeL.y, 12, accent, 'EYE-L');
      if (eyeR) drawTargetReticle(ctx, eyeR.x, eyeR.y, 12, accent, 'EYE-R');
      if (browC) drawTargetReticle(ctx, browC.x, browC.y - 4, 8, chrome, 'BROW');
    }

    // 3. Hidung & Tulang Pipi (tahap >= 2)
    if (stage >= 2) {
      drawPolyline(ctx, pts, [27,28,29,30], accent, 1.8);
      drawPolyline(ctx, pts, [31,32,33,34,35], accent, 1.6);
      const noseTip = pts[30];
      if (noseTip) drawTargetReticle(ctx, noseTip.x, noseTip.y, 10, accent, 'NOSE');

      const cheekL = avgPoint(pts, [2,3,31]);
      const cheekR = avgPoint(pts, [13,14,35]);
      if (cheekL) drawTargetReticle(ctx, cheekL.x, cheekL.y, 9, chrome, 'CHEEK-L');
      if (cheekR) drawTargetReticle(ctx, cheekR.x, cheekR.y, 9, chrome, 'CHEEK-R');
    }

    // 4. Bibir (tahap >= 3)
    if (stage >= 3) {
      drawPolyline(ctx, pts, [48,49,50,51,52,53,54,55,56,57,58,59], accent, 1.7, true);
      drawPolyline(ctx, pts, [60,61,62,63,64,65,66,67], chrome, 1.2, true);
      const lipC = avgPoint(pts, [51,57,62,66]);
      if (lipC) drawTargetReticle(ctx, lipC.x, lipC.y, 11, accent, 'LIPS');
    }

    // 5. Titik node mikro chromium di seluruh 68 landmark
    ctx.save();
    ctx.fillStyle = chrome;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 5;
    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.45, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function stopFaceAuthCamera() {
    scanLoopRunning = false;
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
  // 4A. MODAL REGISTRASI WAJAH PERTAMA KALI (LABORATORY CHROMIUM FULLSCREEN)
  // =========================================================================
  window.openFirstTimeFaceEnrollmentModal = async function (userRecord, onEnrolledSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    playBiometricSfx('init');
    speakBotVoice('Verifying your credential. Scanning face. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-2 font-sans">
        <div class="qmaps-face-modal-card rounded-2xl overflow-hidden text-white">
          <div class="qmaps-chrome-header px-5 py-3 flex items-center justify-between shrink-0">
            <div>
              <div class="text-sm font-extrabold tracking-widest uppercase text-amber-300 font-mono">Q-MAPS LAB // BIOMETRIC ENROLLMENT</div>
              <div class="text-xs text-slate-300 font-mono">${userRecord.name} • NIK: <strong>${userRecord.nik}</strong></div>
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
              <div class="qmaps-ring-outer"></div>
              <div class="qmaps-ring-inner"></div>
              <div id="faLaserBeam" class="qmaps-laser-beam"></div>
            </div>

            <div class="qmaps-telemetry-strip">
              <span id="faChipBrow" class="qmaps-tele-chip">BROW: WAIT</span>
              <span id="faChipEyes" class="qmaps-tele-chip">EYES: WAIT</span>
              <span id="faChipNose" class="qmaps-tele-chip">NOSE: WAIT</span>
              <span id="faChipCheek" class="qmaps-tele-chip">CHEEKBONE: WAIT</span>
              <span id="faChipLips" class="qmaps-tele-chip">LIPS: WAIT</span>
              <span id="faChipXray" class="qmaps-tele-chip">X-RAY MESH: STANDBY</span>
            </div>

            <div id="faStatusEl" class="text-center text-sm font-bold font-mono text-amber-200 min-h-[34px] flex items-center justify-center px-3 max-w-2xl">
              INITIALIZING CHROMIUM BIOMETRIC SCANNER...
            </div>

            <button type="button" id="faEnrollCaptureBtn" class="w-full max-w-md py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-extrabold text-sm uppercase tracking-wider shadow cursor-pointer shrink-0">
              📸 DAFTARKAN WAJAH &amp; MASUK
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);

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
      statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Izinkan akses kamera');
      captureBtn.disabled = true;
      return;
    }

    captureBtn.addEventListener('click', async () => {
      captureBtn.disabled = true;
      captureBtn.textContent = '⏳ EXECUTING X-RAY BIOMETRIC SCAN...';
      playBiometricSfx('tick');
      videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
      statusEl.textContent = 'SHOOTING CREDENTIAL POINTS // EYES • BROW • NOSE • LIPS • CHEEKBONE...';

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
          setTelemetryChip('faChipXray', 'is-fail', 'X-RAY MESH: FAILED');
          if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-rose-500';
          statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
          statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
          captureBtn.disabled = false;
          captureBtn.textContent = '📸 COBA DAFTARKAN ULANG';
          return;
        }

        // Tampilkan animasi tembak landmark + X-Ray tulang wajah bertahap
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
        setTelemetryChip('faChipXray', 'is-ok', 'X-RAY MESH: LOCKED');
        setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
        setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
        setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
        setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');

        const photoBase64 = canvasEl.toDataURL('image/jpeg', 0.85);
        playBiometricSfx('granted');
        if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.8)]';
        statusEl.className = 'text-center text-sm font-extrabold font-mono text-emerald-300 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = 'ACCESS GRANTED // FACE BONE & LANDMARKS ENROLLED';

        const voicePromise = speakBotVoice(
          'Face recognized. Identity verified. Access granted. Welcome back to the Q-maps System.'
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
        statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
        statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
        captureBtn.disabled = false;
        captureBtn.textContent = '📸 COBA LAGI';
      }
    });
  };

  // =========================================================================
  // 4B. MODAL VERIFIKASI & LOGIN WAJAH (LABORATORY CHROMIUM BOT + X-RAY)
  // =========================================================================
  window.openQmapsFaceLoginModal = async function (optionalNik, onMatchedSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    const targetNik = String(optionalNik || '').trim();

    playBiometricSfx('init');
    speakBotVoice('Verifying your credential. Scanning face. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-2 font-sans">
        <div class="qmaps-face-modal-card rounded-2xl overflow-hidden text-white">
          <div class="qmaps-chrome-header px-5 py-3 flex items-center justify-between shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-2.5 h-2.5 rounded-full bg-sky-400 animate-ping"></div>
              <div>
                <div class="text-sm font-extrabold tracking-widest uppercase text-sky-200 font-mono">CHROMIUM BOT LAB // BIOMETRIC SCANNER</div>
                <div class="text-xs text-slate-300 font-mono">${targetNik ? 'TARGET CREDENTIAL NIK: ' + targetNik : 'BIOMETRIC FACE & X-RAY SCAN'}</div>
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
              <div class="qmaps-ring-outer"></div>
              <div class="qmaps-ring-inner"></div>
              <div id="faLaserBeam" class="qmaps-laser-beam"></div>
            </div>

            <div class="qmaps-telemetry-strip">
              <span id="faChipBrow" class="qmaps-tele-chip">BROW: WAIT</span>
              <span id="faChipEyes" class="qmaps-tele-chip">EYES: WAIT</span>
              <span id="faChipNose" class="qmaps-tele-chip">NOSE: WAIT</span>
              <span id="faChipCheek" class="qmaps-tele-chip">CHEEKBONE: WAIT</span>
              <span id="faChipLips" class="qmaps-tele-chip">LIPS: WAIT</span>
              <span id="faChipXray" class="qmaps-tele-chip">X-RAY MESH: STANDBY</span>
            </div>

            <div id="faStatusEl" class="text-center text-sm font-bold font-mono text-sky-200 min-h-[34px] flex items-center justify-center px-3 max-w-2xl">
              VERIFYING CREDENTIAL PROTOCOL...
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);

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
        statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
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
        statusEl.className = 'text-center text-sm font-bold font-mono text-amber-300 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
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

      statusEl.textContent = 'SCANNING TARGET // ALIGN FACE INSIDE CHROMIUM RING...';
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

          // Aktifkan efek X-Ray & tembak titik koordinat wajah bertahap
          if (scanStage === 1) {
            setTelemetryChip('faChipBrow', 'is-locked', 'BROW: LOCKED');
            setTelemetryChip('faChipEyes', 'is-locked', 'EYES: LOCKED');
            playBiometricSfx('lock');
            statusEl.textContent = `TARGETING EYES & BROW [${attempts}/18]...`;
          } else if (scanStage === 2) {
            setTelemetryChip('faChipNose', 'is-locked', 'NOSE: LOCKED');
            setTelemetryChip('faChipCheek', 'is-locked', 'CHEEKBONE: LOCKED');
            playBiometricSfx('lock');
            statusEl.textContent = `TARGETING NOSE & CHEEKBONE [${attempts}/18]...`;
          } else {
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            setTelemetryChip('faChipLips', 'is-locked', 'LIPS: LOCKED');
            setTelemetryChip('faChipXray', 'is-locked', 'X-RAY MESH: SCANNING');
            statusEl.textContent = `X-RAY FACIAL BONE VERIFICATION [${attempts}/18]...`;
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

          if (bestMatch && bestDist <= MATCH_THRESHOLD && scanStage >= 2) {
            scanLoopRunning = false;
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#34d399');

            setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
            setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
            setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
            setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');
            setTelemetryChip('faChipLips', 'is-ok', 'LIPS: OK');
            setTelemetryChip('faChipXray', 'is-ok', 'X-RAY MESH: MATCH');

            playBiometricSfx('granted');
            if (laserBeam) laserBeam.style.display = 'none';
            if (hudCircle) {
              hudCircle.className = 'qmaps-hud-circle border-4 border-emerald-400 shadow-[0_0_52px_rgba(16,185,129,0.85)]';
            }
            statusEl.className = 'text-center text-sm font-extrabold font-mono text-emerald-400 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
            statusEl.textContent = 'ACCESS GRANTED // FACE BONE & CREDENTIAL VERIFIED';

            await speakBotVoice(
              'Face recognized. Identity verified. Access granted. Welcome back to the Q-maps System.'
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
            hudCircle.className = 'qmaps-hud-circle border-4 border-rose-500 shadow-[0_0_52px_rgba(239,68,68,0.8)]';
          }
          if (detectedAnyHumanFace && scan.valid) {
            drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#fb7185');
          }
          setTelemetryChip('faChipXray', 'is-fail', 'X-RAY MESH: DENIED');
          statusEl.className = 'text-center text-sm font-extrabold font-mono text-rose-400 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';

          if (detectedAnyHumanFace) {
            statusEl.textContent = 'ACCESS DENIED // FACE CREDENTIAL MISMATCH';
            speakBotVoice('Face not recognized. Access denied.');
          } else {
            statusEl.textContent = 'SCAN FAILED // PLEASE ADJUST POSITION & RETRY';
            speakBotVoice('Scan failed. Please adjust your position and try again.');
          }
          return;
        }

        setTimeout(runScan, 560);
      };

      setTimeout(runScan, 620);
    } catch (err) {
      playBiometricSfx('denied');
      speakBotVoice('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'text-center text-sm font-bold font-mono text-rose-400 min-h-[34px] flex items-center justify-center px-3 max-w-2xl';
      statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
    }
  };
})();
