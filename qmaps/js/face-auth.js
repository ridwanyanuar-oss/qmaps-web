// =========================================================================
// QMAPS MODULE: MICRO SCANNING SYSTEM (REAL X-RAY SKULL + CLOUDFLARE D1)
// + DUAL X-RAY PROJECTION: FRONT (FIXED TOP-HEAD ALIGN) <-> SIDE (ADAPTIVE)
// + PREDICTIVE SCANNING: rPPG VITALS (BPM, HRV/STRESS, RESP) & FATIGUE (PERCLOS)
// + AI AGE & GENDER ESTIMATION (face-api ageGenderNet)
// + 3-COL VITALS: VERTICAL STATS (LEFT) | HEART+ECG (CENTER) | BODY-STAY (RIGHT)
// + BODY-STAY.GIF: BLUR-TRANSPARENT REVEAL ONCE + STEADY GLOW
// + DYNAMIC HOLOGRAM SCALING (scaleX) BY ESTIMATED BODY FAT %
// + LOUD LUB-DUB AUDIO (BOOST 2X + COMPRESSOR) + AUTO-DUCKING FACE-SCAN.MP3
// =========================================================================
(function () {
  if (window.__QMAPS_FACE_AUTH_LOADED__) return;
  window.__QMAPS_FACE_AUTH_LOADED__ = true;

  const FACE_API_JS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js';
  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
  const D1_API_BASE = 'https://ktng.asia/api';
  const ADMIN_AUTH_TOKEN = 'QMAPS_SYNC_2027';
  const MATCH_THRESHOLD = 0.45;
  const MIN_SIMILARITY_PERCENT = 80;

  // Konfigurasi Audio Scan Wajah, GIF Organ Jantung & Hologram Tubuh (assets/)
  const FACE_SCAN_AUDIO_URL = 'assets/face-scan.mp3';
  const RPPG_HEART_IMG_URL  = 'assets/real-heart.gif';
  const BODY_HOLO_STAY_URL  = 'assets/body-stay.gif'; // satu-satunya file hologram
  // Sesuaikan dengan durasi 1 putaran penuh body-stay.gif (dalam milidetik)
  const BODY_HOLO_LOOP_MS   = 5000;

  // Preload body-stay.gif agar siap instan tanpa flicker
  const preloadBodyStay = new Image();
  preloadBodyStay.src = BODY_HOLO_STAY_URL;

  const FACE_SCAN_BASE_VOL  = 0.14;
  const FACE_SCAN_DUCK_VOL  = 0.04;
  let faceScanAudioEl = null;

  // Konfigurasi Auto-Zoom Full-Face
  const AUTO_ZOOM_MIN = 1.05;
  const AUTO_ZOOM_MAX = 3.5;
  const TARGET_FULLFACE_RATIO = 0.80;
  const ZOOM_LERP = 0.16;

  // Kalibrasi adaptif X-Ray (batas atas kepala diturunkan agar pas)
  const XRAY_CAL = {
    frontCropY: 1.0,
    frontWScale: 1.96,
    frontHScale: 2.44,
    frontEyeY: 0.372,
    frontMinAspect: 0.78,
    frontMaxAspect: 0.96,

    sideCropY: 1.0,
    sideWScale: 1.88,
    sideHScale: 2.68,
    sideEyeX: 0.65,
    sideEyeY: 0.375,

    eyeOffsetY: 0,
    noseOffsetY: 0,
    lipOffsetY: 0
  };

  const XRAY_FRONT_IMG_URL = 'assets/xray-skull-front.png';
  const XRAY_SIDE_IMG_URL  = 'assets/xray-skull-side.png';

  const xrayFrontImg = new Image();
  const xraySideImg  = new Image();
  let xrayFrontReady = false;
  let xraySideReady  = false;

  xrayFrontImg.onload  = () => { xrayFrontReady = true; };
  xrayFrontImg.onerror = () => { xrayFrontReady = false; };
  xrayFrontImg.src     = XRAY_FRONT_IMG_URL;

  xraySideImg.onload   = () => { xraySideReady = true; };
  xraySideImg.onerror  = () => { xraySideReady = false; };
  xraySideImg.src      = XRAY_SIDE_IMG_URL;

  let xraySideBlend = 0;
  let xraySideDir   = 1;

  let modelsReady = false;
  let loadingPromise = null;
  let activeCamStream = null;
  let scanLoopRunning = false;
  let sharedAudioCtx = null;

  let currentZoom = 1.0;
  let targetZoom = 1.0;
  let currentTx = 0;
  let currentTy = 0;
  let targetTx = 0;
  let targetTy = 0;

  let currentScanStage = 0;
  let currentResultColor = null;
  let currentSimilarityPct = null;

  let globeMapInstance = null;
  let streetMapInstance = null;
  let geoUpdateTimer = null;
  let geoInitDelayTimer = null;
  let globeSpinLockTimer = null;
  let geoResizeRef = null;

  let dataRainRafId = null;
  let dataRainNodes = [];
  let isFaceCurrentlyVisible = false;
  let dataRainOpacity = 0;
  let latestFaceScan = null;
  let latestTargetNik = '';
  let resizeHandlerRef = null;

  let frameAnalysisCanvas = null;
  let frameAnalysisCtx = null;
  let lastFrameAnalysisAt = 0;
  let blinkCount = 0;
  let eyeWasClosed = false;
  let blinkSessionStartAt = 0;
  let currentFaceHash = '--------';
  let currentDistanceCm = null;
  let currentSymmetryPct = null;
  let currentEyewearStatus = 'WAIT';
  let currentSharpnessStatus = 'WAIT';
  let currentGlareStatus = 'WAIT';
  let terminalLogs = [];
  let loggedMilestones = new Set();
  let sessionUserRegion = 'ID-CENTER';

  // State rPPG Vitals, Komposisi Tubuh (Estimasi), Age/Gender, Fatigue & Audio
  let rppgSamples = [];
  let ecgWaveHistory = [];
  let currentBpm = 72;
  let currentHrvMs = 48;
  let currentStressLabel = 'WAIT';
  let currentRespRpm = 15;
  let eyeCloseHistory = [];
  let yawnCount = 0;
  let wasYawning = false;
  let currentFatigueStatus = 'ALERT';
  let currentBodyFatPct = 18.4;
  let currentBodyWaterPct = 58.6;
  let currentHeartNormStatus = 'NORMAL';
  let currentHeartHealthStatus = 'SEHAT';
  let currentEstAge = null;
  let currentEstGender = 'WAIT';
  let currentEstGenderProb = 0;
  let rppgCanvas = null;
  let rppgCtx = null;
  let heartbeatTimer = null;
  let faceScanDuckTimer = null;
  let holoWasVisible = false;

  function computeSimilarityPercent(dist) {
    if (typeof dist !== 'number' || !isFinite(dist)) return 0;
    if (dist <= MATCH_THRESHOLD) {
      const pct = 80 + ((MATCH_THRESHOLD - dist) / MATCH_THRESHOLD) * 20;
      return Math.min(100, Math.max(80, Number(pct.toFixed(1))));
    }
    const pct = 80 - ((dist - MATCH_THRESHOLD) / 0.55) * 80;
    return Math.max(0, Math.min(79.9, Number(pct.toFixed(1))));
  }

  function computeBiometricHash(descriptorArr) {
    if (!Array.isArray(descriptorArr) || descriptorArr.length < 16) return '0000-0000-0000';
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    let h3 = 0x517cc1b7;
    for (let i = 0; i < descriptorArr.length; i++) {
      const v = Math.round((descriptorArr[i] + 2) * 1000) & 0xffff;
      h1 = Math.imul(h1 ^ v, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (v + i * 7), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ (v ^ (i << 3)), 0xc2b2ae35) >>> 0;
    }
    const p1 = (h1 & 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const p2 = (h2 & 0xffff).toString(16).padStart(4, '0').toUpperCase();
    const p3 = (h3 & 0xffff).toString(16).padStart(4, '0').toUpperCase();
    return `${p1}-${p2}-${p3}`;
  }

  // =========================================================================
  // 0. CSS MICRO SCANNING SYSTEM + HOLOGRAM REVEAL ONCE & STEADY GLOW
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
      @keyframes qmapsGeoPing {
        0%   { transform: translate(-50%, -50%) scale(0.6); opacity: 0.95; }
        100% { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }
      }
      @keyframes qmapsHeartBeat {
        0%   { transform: scale(1.0); }
        14%  { transform: scale(1.16); }
        28%  { transform: scale(1.02); }
        42%  { transform: scale(1.10); }
        68%  { transform: scale(1.0); }
        100% { transform: scale(1.0); }
      }
      @keyframes qmapsHeartGlow {
        0%, 100% { opacity: 0.32; transform: scale(0.9); }
        18%      { opacity: 0.98; transform: scale(1.22); }
        44%      { opacity: 0.75; transform: scale(1.08); }
      }

      /* ===== 1. KEMUNCULAN SEKALI: TRANSPARAN BLUR -> TERANG TAJAM ===== */
      @keyframes qmapsHoloRevealOnce {
        0% {
          opacity: 0;
          filter: blur(18px) drop-shadow(0 0 28px rgba(56, 189, 248, 0.95)) contrast(1.12) brightness(0.45);
          transform: scale(0.94) translateZ(0);
        }
        100% {
          opacity: 0.96;
          filter: blur(0px) drop-shadow(0 0 18px rgba(56, 189, 248, 0.78)) contrast(1.18) brightness(1.12);
          transform: scale(1.0) translateZ(0);
        }
      }

      /* ===== 2. SETELAH MUNCUL: TETAP TAJAM TANPA BLUR SAAT LOOPING ===== */
      @keyframes qmapsHoloSteadyGlow {
        0%, 100% {
          opacity: 0.94;
          filter: blur(0px) drop-shadow(0 0 16px rgba(56, 189, 248, 0.70)) contrast(1.18) brightness(1.08);
          transform: scale(1.0) translateZ(0);
        }
        50% {
          opacity: 0.99;
          filter: blur(0px) drop-shadow(0 0 24px rgba(56, 189, 248, 0.90)) contrast(1.22) brightness(1.15);
          transform: scale(1.015) translateZ(0);
        }
      }

      @keyframes qmapsHoloBaseGlow {
        0%, 100% { opacity: 0.35; transform: translateX(-50%) scaleX(0.86); }
        50%      { opacity: 0.92; transform: translateX(-50%) scaleX(1.04); }
      }

      .qmaps-scanner-row {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        gap: 6px;
      }

      /* ===== 3 KOLOM: ANGKA VERTIKAL (KIRI) | JANTUNG+ECG (TENGAH) | HOLOGRAM (KANAN) ===== */
      .qmaps-vitals-heart-panel {
        position: relative;
        z-index: 9;
        padding: 4px 6px 8px;
        margin-top: 6px;
        background: transparent;
        border: none;
        box-shadow: none;
        backdrop-filter: none;
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 16px;
        pointer-events: none;
        flex-shrink: 0;
        opacity: 0;
        visibility: hidden;
        transform: translateY(6px) scale(0.96);
        transition: opacity 0.28s ease, transform 0.28s ease, visibility 0.28s ease;
      }
      .qmaps-vitals-heart-panel.is-visible {
        opacity: 1;
        visibility: visible;
        transform: translateY(0) scale(1);
      }

      .qmaps-stats-left-col {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: center;
        gap: 3.5px;
        min-width: 138px;
        text-align: right;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }
      .qmaps-stat-line {
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.06em;
        color: #e0f2fe;
        line-height: 1.25;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
        white-space: nowrap;
      }
      .qmaps-stat-line .stat-lbl {
        color: #7dd3fc;
        font-size: 8.5px;
        margin-right: 4px;
      }

      .qmaps-heart-center-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }
      .qmaps-heart-stage {
        position: relative;
        width: 150px;
        height: 150px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        flex-shrink: 0;
      }
      .qmaps-heart-glow {
        position: absolute;
        inset: 10px;
        border-radius: 9999px;
        background: radial-gradient(circle, rgba(244, 63, 94, 0.52) 0%, rgba(244, 63, 94, 0) 72%);
        pointer-events: none;
        animation: qmapsHeartGlow var(--beat-dur, 0.83s) ease-in-out infinite;
      }
      .qmaps-heart-img {
        position: relative;
        z-index: 2;
        width: 100%;
        height: 100%;
        object-fit: contain;
        background: transparent;
        filter: drop-shadow(0 0 18px rgba(244, 63, 94, 0.78));
        transform-origin: center center;
        animation: qmapsHeartBeat var(--beat-dur, 0.83s) ease-in-out infinite;
      }
      #faEcgCanvas {
        width: 185px;
        height: 36px;
        margin-top: 2px;
        background: transparent;
        border: none;
        display: block;
      }
      .qmaps-bpm-readout {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 26px;
        font-weight: 900;
        line-height: 1.05;
        color: #ff6b81;
        text-shadow: 0 0 14px rgba(244, 63, 94, 0.9), 0 2px 6px rgba(0, 0, 0, 0.95);
        text-align: right;
      }
      .qmaps-bpm-unit {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.14em;
        color: #fecdd3;
        margin-left: 3px;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
      }
      .qmaps-heart-status-badges {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 3px;
        margin: 2px 0;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 8.5px;
        font-weight: 900;
        letter-spacing: 0.08em;
      }
      .qmaps-status-pill {
        padding: 2px 8px;
        border-radius: 9999px;
        background: rgba(2, 6, 23, 0.72);
        border: 1px solid rgba(52, 211, 153, 0.75);
        color: #6ee7b7;
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
      }
      .qmaps-status-pill.is-warn {
        border-color: rgba(251, 191, 36, 0.85);
        color: #fde68a;
      }
      .qmaps-status-pill.is-err {
        border-color: rgba(251, 113, 133, 0.9);
        color: #fda4af;
      }
      .qmaps-vital-val.is-warn { color: #fde68a; }
      .qmaps-vital-val.is-err  { color: #fda4af; }
      .qmaps-vital-val.is-ok   { color: #6ee7b7; }
      .qmaps-vital-val.is-info { color: #bae6fd; }

      /* Kolom Kanan: Hologram Tunggal body-stay.gif */
      .qmaps-body-holo-col {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 128px;
        height: 218px;
        flex-shrink: 0;
        overflow: visible;
      }
      .qmaps-body-holo-scale {
        position: relative;
        z-index: 2;
        width: 100%;
        height: 100%;
        transform-origin: center bottom;
        transition: transform 0.6s ease;
        will-change: transform;
      }
      .qmaps-body-holo-img {
        position: relative;
        height: 100%;
        width: 100%;
        object-fit: contain;
        mix-blend-mode: screen;
        opacity: 0;
        filter: blur(18px);
        pointer-events: none;
        will-change: opacity, filter, transform;
      }
      .qmaps-body-holo-col.is-active .qmaps-body-holo-img {
        animation:
          qmapsHoloRevealOnce 0.85s ease-out forwards,
          qmapsHoloSteadyGlow 4.5s ease-in-out 0.85s infinite;
      }
      .qmaps-holo-base-ring {
        position: absolute;
        left: 50%;
        bottom: 2px;
        width: 86px;
        height: 18px;
        border-radius: 9999px;
        border: 2px solid rgba(125, 211, 252, 0.85);
        background: radial-gradient(ellipse at center, rgba(56, 189, 248, 0.45) 0%, rgba(14, 165, 233, 0.10) 60%, transparent 100%);
        box-shadow: 0 0 18px rgba(56, 189, 248, 0.78), inset 0 0 12px rgba(125, 211, 252, 0.58);
        transform: translateX(-50%);
        opacity: 0;
        z-index: 1;
        pointer-events: none;
        transition: opacity 0.45s ease;
      }
      .qmaps-body-holo-col.is-active .qmaps-holo-base-ring {
        animation: qmapsHoloBaseGlow ${BODY_HOLO_LOOP_MS}ms ease-in-out infinite;
      }

      /* ===== KOMPONEN TELEMETRI VERTIKAL DI SISI KIRI & KANAN UJUNG ===== */
      .qmaps-tele-side {
        position: fixed;
        top: 52%;
        transform: translateY(-50%);
        z-index: 9;
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-width: 175px;
        pointer-events: none;
      }
      .qmaps-tele-side-left {
        left: 14px;
        align-items: flex-start;
      }
      .qmaps-tele-side-right {
        right: 14px;
        align-items: flex-end;
      }

      /* ===== BACKGROUND HALF-FULLSCREEN KIRI (GLOBE) & KANAN (DARK STREET) ===== */
      .qmaps-geo-bg-layer {
        position: fixed;
        inset: 0;
        display: flex;
        width: 100vw;
        height: 100vh;
        z-index: 1;
        overflow: hidden;
        background: #020817;
      }
      .qmaps-geo-half {
        position: relative;
        width: 50vw;
        height: 100vh;
        overflow: hidden;
      }
      .qmaps-geo-half-left {
        background:
          radial-gradient(circle at 20% 25%, rgba(255,255,255,0.55) 0 1px, transparent 1.5px),
          radial-gradient(circle at 75% 18%, rgba(255,255,255,0.45) 0 1px, transparent 1.5px),
          radial-gradient(circle at 82% 72%, rgba(255,255,255,0.5) 0 1px, transparent 1.5px),
          radial-gradient(circle at 18% 80%, rgba(255,255,255,0.4) 0 1px, transparent 1.5px),
          radial-gradient(circle at 42% 50%, #0b2447 0%, #020817 65%, #00030a 100%);
        border-right: 1px solid rgba(56, 189, 248, 0.35);
      }
      .qmaps-geo-half-right {
        background: #020817;
      }
      .qmaps-geo-half-map {
        width: 100%;
        height: 100%;
      }
      .qmaps-geo-half-map canvas {
        width: 100% !important;
        height: 100% !important;
        display: block;
      }
      .qmaps-geo-half-right .leaflet-container {
        width: 100% !important;
        height: 100% !important;
        background: #020817;
      }
      .qmaps-geo-half-right .leaflet-tile-pane {
        filter: invert(100%) hue-rotate(190deg) brightness(0.84) contrast(1.08) saturate(0.72);
      }
      .qmaps-geo-vignette {
        position: fixed;
        inset: 0;
        z-index: 2;
        pointer-events: none;
        background:
          radial-gradient(circle at 50% 44%, rgba(2, 6, 23, 0.62) 0%, rgba(2, 6, 23, 0.28) 38%, rgba(1, 3, 8, 0.56) 100%),
          linear-gradient(180deg, rgba(2, 6, 23, 0.72) 0%, rgba(2, 6, 23, 0.14) 22%, rgba(2, 6, 23, 0.18) 76%, rgba(2, 6, 23, 0.85) 100%);
      }
      .qmaps-geo-hud-tag {
        position: fixed;
        bottom: 10px;
        z-index: 9;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 5px 11px;
        border-radius: 10px;
        background: rgba(2, 6, 23, 0.78);
        border: 1px solid rgba(56, 189, 248, 0.45);
        backdrop-filter: blur(8px);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.1em;
        color: #e0f2fe;
        box-shadow: 0 0 18px rgba(14, 165, 233, 0.25);
        pointer-events: none;
      }
      .qmaps-geo-hud-tag-left { left: 16px; }
      .qmaps-geo-hud-tag-right { right: 16px; }
      .qmaps-geo-badge {
        font-size: 8.5px;
        padding: 1px 6px;
        border-radius: 9999px;
        background: rgba(16, 185, 129, 0.22);
        border: 1px solid rgba(52, 211, 153, 0.75);
        color: #6ee7b7;
      }
      .qmaps-geo-badge.is-spinning {
        background: rgba(56, 189, 248, 0.22);
        border-color: rgba(125, 211, 252, 0.85);
        color: #bae6fd;
      }
      .qmaps-geo-crosshair {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 12px;
        height: 12px;
        border-radius: 9999px;
        transform: translate(-50%, -50%);
        background: #38bdf8;
        border: 2px solid #ffffff;
        box-shadow: 0 0 14px #38bdf8;
        pointer-events: none;
        z-index: 430;
      }
      .qmaps-geo-ping {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 24px;
        height: 24px;
        border-radius: 9999px;
        border: 2px solid #34d399;
        pointer-events: none;
        z-index: 425;
        animation: qmapsGeoPing 1.6s ease-out infinite;
      }

      #faFullScreenDataCanvas {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
        z-index: 4;
      }

      .qmaps-terminal-log {
        position: fixed;
        left: 16px;
        top: 80px;
        z-index: 9;
        width: min(280px, 38vw);
        pointer-events: none;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9px;
        line-height: 1.45;
        color: #7dd3fc;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
        background: linear-gradient(90deg, rgba(2, 6, 23, 0.65) 0%, rgba(2, 6, 23, 0) 100%);
        padding: 5px 10px;
        border-left: 2px solid rgba(56, 189, 248, 0.75);
      }
      .qmaps-terminal-log .log-ok { color: #6ee7b7; }
      .qmaps-terminal-log .log-warn { color: #fde68a; }
      .qmaps-terminal-log .log-err { color: #fda4af; }

      .qmaps-session-watermark {
        position: fixed;
        right: 16px;
        top: 80px;
        z-index: 9;
        pointer-events: none;
        text-align: right;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 8.5px;
        line-height: 1.45;
        letter-spacing: 0.1em;
        color: rgba(186, 230, 253, 0.72);
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
      }

      .qmaps-face-modal-card {
        position: relative;
        z-index: 6;
        width: 100vw;
        max-width: 100vw;
        height: 100vh;
        max-height: 100vh;
        display: flex;
        flex-direction: column;
        background: transparent;
      }
      .qmaps-chrome-header {
        position: relative;
        z-index: 10;
        background: linear-gradient(90deg, rgba(9, 14, 23, 0.86) 0%, rgba(30, 41, 59, 0.72) 22%, rgba(12, 44, 77, 0.78) 50%, rgba(30, 41, 59, 0.72) 78%, rgba(9, 14, 23, 0.86) 100%);
        border-bottom: 1.5px solid rgba(186, 230, 253, 0.45);
        box-shadow: inset 0 -1px 0 rgba(56, 189, 248, 0.45), 0 4px 18px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(8px);
      }
      .qmaps-face-modal-body {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-start;
        gap: 6px;
        padding: 8px 16px 40px;
        position: relative;
        z-index: 8;
        overflow-y: auto;
        overflow-x: hidden;
      }
      .qmaps-hud-circle {
        position: relative;
        width: min(70vw, 48vh);
        height: min(70vw, 48vh);
        border-radius: 9999px;
        overflow: hidden;
        background: #010409;
        flex-shrink: 0;
        border: 3px solid rgba(226, 232, 240, 0.85);
      }
      .qmaps-hud-circle-enroll {
        width: min(66vw, 44vh);
        height: min(66vw, 44vh);
      }
      .qmaps-zoom-stage {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        transform-origin: center center;
        will-change: transform;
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
        font-size: clamp(44px, 7vw, 66px);
        line-height: 1;
        font-weight: 900;
        color: #f0f9ff;
        filter: drop-shadow(0 0 14px rgba(56, 189, 248, 0.95));
      }
      .qmaps-direction-cue .cue-text {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px;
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
      .qmaps-direction-cue.cue-center {
        top: 42%;
        animation: qmapsCueVertical 0.95s ease-in-out infinite;
      }
      .qmaps-liveness-banner {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: clamp(12px, 1.5vw, 17px);
        font-weight: 900;
        letter-spacing: 0.12em;
        padding: 4px 18px;
        border-radius: 9999px;
        background: rgba(14, 165, 233, 0.28);
        border: 2px solid rgba(56, 189, 248, 0.92);
        color: #f0f9ff;
        box-shadow: 0 0 22px rgba(56, 189, 248, 0.5);
        text-shadow: 0 0 12px rgba(56, 189, 248, 0.75);
        text-align: center;
        backdrop-filter: blur(6px);
        min-height: 28px;
        flex-shrink: 0;
      }
      .qmaps-liveness-banner.is-ok {
        background: rgba(16, 185, 129, 0.28);
        border-color: rgba(52, 211, 153, 0.95);
        color: #a7f3d0;
      }
      .qmaps-liveness-banner.is-fail {
        background: rgba(225, 29, 72, 0.3);
        border-color: rgba(251, 113, 133, 0.95);
        color: #fecdd3;
      }
      .qmaps-camera-status {
        margin-top: 2px;
        text-align: center;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: clamp(12px, 1.35vw, 15px);
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #bae6fd;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.95);
        flex-shrink: 0;
      }
      .qmaps-tele-chip {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.07em;
        padding: 3px 8px;
        border-radius: 4px;
        background: linear-gradient(180deg, rgba(15, 23, 42, 0.88), rgba(2, 6, 23, 0.92));
        border: 1px solid rgba(148, 163, 184, 0.45);
        color: #94a3b8;
        transition: all 0.22s ease;
        backdrop-filter: blur(4px);
        white-space: nowrap;
      }
      .qmaps-tele-chip.is-locked {
        color: #f0f9ff;
        background: linear-gradient(180deg, rgba(14, 165, 233, 0.48), rgba(2, 132, 199, 0.42));
        border-color: rgba(125, 211, 252, 0.95);
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.55);
      }
      .qmaps-tele-chip.is-ok {
        color: #ecfdf5;
        background: linear-gradient(180deg, rgba(16, 185, 129, 0.48), rgba(5, 150, 105, 0.42));
        border-color: rgba(52, 211, 153, 0.95);
        box-shadow: 0 0 14px rgba(16, 185, 129, 0.55);
      }
      .qmaps-tele-chip.is-warn {
        color: #fef3c7;
        background: rgba(180, 83, 9, 0.45);
        border-color: rgba(251, 191, 36, 0.9);
      }
      .qmaps-tele-chip.is-fail {
        color: #fff1f2;
        background: rgba(225, 29, 72, 0.44);
        border-color: rgba(251, 113, 133, 0.95);
      }

      @media (max-width: 768px) {
        .qmaps-hud-circle {
          width: min(74vw, 40vh);
          height: min(74vw, 40vh);
        }
        .qmaps-vitals-heart-panel { gap: 8px; }
        .qmaps-stats-left-col { min-width: 102px; gap: 2px; }
        .qmaps-stat-line { font-size: 8px; }
        .qmaps-bpm-readout { font-size: 20px; }
        .qmaps-heart-stage { width: 96px; height: 96px; }
        #faEcgCanvas { width: 120px; height: 28px; }
        .qmaps-body-holo-col { width: 82px; height: 150px; }
        .qmaps-holo-base-ring { width: 58px; height: 13px; }
        .qmaps-tele-side,
        .qmaps-terminal-log,
        .qmaps-session-watermark {
          display: none;
        }
        .qmaps-geo-hud-tag {
          font-size: 8.5px;
          padding: 4px 8px;
          bottom: 8px;
        }
        .qmaps-geo-hud-tag-left { left: 8px; }
        .qmaps-geo-hud-tag-right { right: 8px; }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 0A. TERMINAL LOG, ANALISIS BIOMETRIK, rPPG, AGE/GENDER, FATIGUE & AUDIO
  // =========================================================================
  function pushTerminalLog(key, text, level = 'ok') {
    if (key && loggedMilestones.has(key)) return;
    if (key) loggedMilestones.add(key);
    const ts = new Date().toISOString().slice(11, 23);
    terminalLogs.push({ ts, text, level });
    if (terminalLogs.length > 7) terminalLogs.shift();

    const el = document.getElementById('faTerminalLogBox');
    if (!el) return;
    el.innerHTML = terminalLogs.map(item => {
      const cls = item.level === 'warn' ? 'log-warn' : (item.level === 'err' ? 'log-err' : 'log-ok');
      const tag = item.level === 'warn' ? '[WARN]' : (item.level === 'err' ? '[FAIL]' : '[OK]');
      return `<div><span style="opacity:0.6;">${item.ts}</span> <span class="${cls}">${tag}</span> ${item.text}</div>`;
    }).join('');
  }

  function resetVitalsAndFatigue() {
    rppgSamples = [];
    ecgWaveHistory = [];
    eyeCloseHistory = [];
    currentBpm = 72;
    currentHrvMs = 48;
    currentStressLabel = 'WAIT';
    currentRespRpm = 15;
    yawnCount = 0;
    wasYawning = false;
    currentFatigueStatus = 'ALERT';
    currentBodyFatPct = 18.4;
    currentBodyWaterPct = 58.6;
    currentHeartNormStatus = 'NORMAL';
    currentHeartHealthStatus = 'SEHAT';
    currentEstAge = null;
    currentEstGender = 'WAIT';
    currentEstGenderProb = 0;
    setHeartPanelVisibility(false);
  }

  // Update estimasi Usia & Gender AI (face-api ageGenderNet)
  function updateAgeGenderUI(scan) {
    if (!scan || !scan.valid) return;

    if (typeof scan.age === 'number' && isFinite(scan.age) && scan.age > 0) {
      currentEstAge = currentEstAge === null
        ? Math.round(scan.age)
        : Math.round(currentEstAge * 0.72 + scan.age * 0.28);
    }

    if (scan.gender === 'male' || scan.gender === 'female') {
      currentEstGender = scan.gender === 'male' ? 'PRIA' : 'WANITA';
      currentEstGenderProb = typeof scan.genderProbability === 'number' ? scan.genderProbability : 0;
    }

    const ageEl = document.getElementById('faEstAgeVal');
    const genderEl = document.getElementById('faEstGenderVal');

    if (ageEl) {
      ageEl.textContent = currentEstAge !== null ? `~${currentEstAge} THN` : '-- THN';
    }
    if (genderEl) {
      genderEl.textContent = currentEstGender !== 'WAIT'
        ? `${currentEstGender}${currentEstGenderProb > 0 ? ' (' + currentEstGenderProb + '%)' : ''}`
        : 'WAIT';
    }
  }

  function applyBodyHoloFatScale(bodyFatPct) {
    const scaleWrap = document.getElementById('faBodyHoloScale');
    if (!scaleWrap) return;
    let scaleX = 1.0; // normal (18% - 22%)
    if (bodyFatPct < 16) scaleX = 0.90;       // lebih ramping
    else if (bodyFatPct > 25) scaleX = 1.14;  // lebih berisi
    else if (bodyFatPct > 22) scaleX = 1.07;  // agak berisi

    scaleWrap.style.transform = `scaleX(${scaleX})`;
  }

  function setHeartPanelVisibility(visible) {
    const panel = document.getElementById('faVitalsHeartPanel');
    const holoCol = document.getElementById('faBodyHoloCol');
    const stayImg = document.getElementById('faBodyHoloStayImg');
    if (!panel) return;

    const show = Boolean(visible);
    panel.classList.toggle('is-visible', show);

    if (show && !holoWasVisible && holoCol && stayImg) {
      if (!stayImg.getAttribute('src')) {
        stayImg.src = BODY_HOLO_STAY_URL;
      }
      applyBodyHoloFatScale(currentBodyFatPct);
      holoCol.classList.remove('is-active');
      void holoCol.offsetWidth;
      holoCol.classList.add('is-active');
    } else if (!show && holoWasVisible && holoCol) {
      holoCol.classList.remove('is-active');
      const scaleWrap = document.getElementById('faBodyHoloScale');
      if (scaleWrap) scaleWrap.style.transform = 'scaleX(1)';
    }
    holoWasVisible = show;
  }

  function resetBiometricAnalytics() {
    blinkCount = 0;
    eyeWasClosed = false;
    blinkSessionStartAt = Date.now();
    currentFaceHash = '--------';
    currentDistanceCm = null;
    currentSymmetryPct = null;
    currentEyewearStatus = 'WAIT';
    currentSharpnessStatus = 'WAIT';
    currentGlareStatus = 'WAIT';
    xraySideBlend = 0;
    xraySideDir = 1;
    terminalLogs = [];
    loggedMilestones = new Set();
    resetVitalsAndFatigue();
    pushTerminalLog('optic', 'OPTIC SENSOR ONLINE', 'ok');
  }

  // Sintesis suara degup jantung "LUB-DUB" volume 2x lipat + limiter anti-pecah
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

  function scheduleNextHeartbeat() {
    if (heartbeatTimer) {
      clearTimeout(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;

    const bpm = Math.max(48, Math.min(165, currentBpm || 72));
    const intervalMs = Math.round(60000 / bpm);

    if (isFaceCurrentlyVisible) {
      if (faceScanAudioEl && !faceScanAudioEl.paused) {
        faceScanAudioEl.volume = FACE_SCAN_DUCK_VOL;
        if (faceScanDuckTimer) clearTimeout(faceScanDuckTimer);
        faceScanDuckTimer = setTimeout(() => {
          if (faceScanAudioEl && !faceScanAudioEl.paused) {
            faceScanAudioEl.volume = FACE_SCAN_BASE_VOL;
          }
        }, Math.min(420, Math.round(intervalMs * 0.45)));
      }

      playSingleHeartThump(105, 44, 2.70, 0.20, 0);
      playSingleHeartThump(136, 58, 1.84, 0.16, Math.min(0.24, intervalMs * 0.00027));
    }

    heartbeatTimer = setTimeout(scheduleNextHeartbeat, intervalMs);
  }

  function startHeartbeatAudio() {
    stopHeartbeatAudio();
    scheduleNextHeartbeat();
  }

  function stopHeartbeatAudio() {
    if (heartbeatTimer) {
      clearTimeout(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (faceScanDuckTimer) {
      clearTimeout(faceScanDuckTimer);
      faceScanDuckTimer = null;
    }
  }

  // Layout 3 Kolom: Angka Vertikal + Age/Gender (KIRI) | Jantung+ECG (TENGAH) | body-stay.gif (KANAN)
  function getHeartVitalsPanelHtml() {
    return `
      <div id="faVitalsHeartPanel" class="qmaps-vitals-heart-panel" aria-live="polite">
        <div class="qmaps-stats-left-col">
          <div class="qmaps-bpm-readout"><span id="faHeartBpmVal">--</span><span class="qmaps-bpm-unit">BPM</span></div>
          <div class="qmaps-heart-status-badges">
            <span id="faHeartNormBadge" class="qmaps-status-pill">NORMAL</span>
            <span id="faHeartHealthBadge" class="qmaps-status-pill">SEHAT</span>
          </div>
          <div class="qmaps-stat-line"><span class="stat-lbl">USIA (EST):</span><span id="faEstAgeVal" class="qmaps-vital-val is-info">-- THN</span></div>
          <div class="qmaps-stat-line"><span class="stat-lbl">GENDER (EST):</span><span id="faEstGenderVal" class="qmaps-vital-val is-info">WAIT</span></div>
          <div class="qmaps-stat-line"><span class="stat-lbl">HRV:</span><span id="faVitalStressVal" class="qmaps-vital-val is-ok">WAIT</span></div>
          <div class="qmaps-stat-line"><span class="stat-lbl">RESP:</span><span id="faVitalRespVal" class="qmaps-vital-val">-- RPM</span></div>
          <div class="qmaps-stat-line"><span class="stat-lbl">FATIGUE:</span><span id="faVitalFatigueVal" class="qmaps-vital-val is-ok">ALERT</span></div>
          <div class="qmaps-stat-line"><span class="stat-lbl">PERCLOS:</span><span id="faVitalPerclosVal">0% / 0</span></div>
          <div class="qmaps-stat-line"><span class="stat-lbl">LEMAK (EST):</span><span id="faBodyFatVal" class="qmaps-vital-val is-ok">--%</span></div>
          <div class="qmaps-heart-status-badges"><span id="faBodyFatStatusBadge" class="qmaps-status-pill">NORMAL</span></div>
          <div class="qmaps-stat-line"><span class="stat-lbl">AIR TUBUH:</span><span id="faBodyWaterVal" class="qmaps-vital-val is-ok">--%</span></div>
          <div class="qmaps-heart-status-badges"><span id="faBodyWaterStatusBadge" class="qmaps-status-pill">NORMAL</span></div>
        </div>

        <div class="qmaps-heart-center-col">
          <div class="qmaps-heart-stage" style="--beat-dur: 0.83s;">
            <div class="qmaps-heart-glow"></div>
            <img id="faHeartOrganImg" src="${RPPG_HEART_IMG_URL}" alt="Real Heart" class="qmaps-heart-img" />
          </div>
          <canvas id="faEcgCanvas" width="185" height="36"></canvas>
        </div>

        <div id="faBodyHoloCol" class="qmaps-body-holo-col" aria-hidden="true">
          <div class="qmaps-holo-base-ring"></div>
          <div id="faBodyHoloScale" class="qmaps-body-holo-scale">
            <img id="faBodyHoloStayImg" src="${BODY_HOLO_STAY_URL}" alt="" class="qmaps-body-holo-img" />
          </div>
        </div>
      </div>
    `;
  }

  function getSideTelemetryHtml(includeLiveness = false) {
    return `
      <div class="qmaps-tele-side qmaps-tele-side-left" aria-hidden="true">
        ${includeLiveness ? '<span id="faChipMatch" class="qmaps-tele-chip">MATCH: --%</span>' : ''}
        <span id="faChipDist" class="qmaps-tele-chip">DIST: --CM</span>
        <span id="faChipSym" class="qmaps-tele-chip">SYM: --%</span>
        <span id="faChipBlink" class="qmaps-tele-chip">BLINK: 0</span>
        <span id="faChipEyeWear" class="qmaps-tele-chip">EYEWEAR: WAIT</span>
        <span id="faChipSharp" class="qmaps-tele-chip">SHARP: WAIT</span>
        <span id="faChipGlare" class="qmaps-tele-chip">GLARE: WAIT</span>
        ${includeLiveness ? '<span id="faChipLive" class="qmaps-tele-chip">LIVENESS: 0/1</span>' : ''}
      </div>
      <div class="qmaps-tele-side qmaps-tele-side-right" aria-hidden="true">
        <span id="faChipBrow" class="qmaps-tele-chip">BROW: WAIT</span>
        <span id="faChipEyes" class="qmaps-tele-chip">EYES: WAIT</span>
        <span id="faChipNose" class="qmaps-tele-chip">NOSE: WAIT</span>
        <span id="faChipCheek" class="qmaps-tele-chip">CHEEKBONE: WAIT</span>
        <span id="faChipLips" class="qmaps-tele-chip">LIPS: WAIT</span>
        <span id="faChipXray" class="qmaps-tele-chip">X-RAY: STANDBY</span>
        <span id="faChipVasc" class="qmaps-tele-chip">VASCULAR: WAIT</span>
        <span id="faChipHash" class="qmaps-tele-chip">SHA-FACE: --------</span>
        <span id="faChipZoom" class="qmaps-tele-chip">ZOOM: 1.0x</span>
      </div>
    `;
  }

  function sampleRppgGreenSignal(videoEl, scan) {
    if (!videoEl || !scan || !scan.valid || !scan.box || !Array.isArray(scan.landmarks)) return;
    const now = performance.now();

    try {
      if (!rppgCanvas) {
        rppgCanvas = document.createElement('canvas');
        rppgCanvas.width = 64;
        rppgCanvas.height = 48;
        rppgCtx = rppgCanvas.getContext('2d', { willReadFrequently: true });
      }
      rppgCtx.drawImage(videoEl, 0, 0, 64, 48);
      const vw = videoEl.videoWidth || 640;
      const vh = videoEl.videoHeight || 480;
      const sx = 64 / vw;
      const sy = 48 / vh;

      const browY = (scan.landmarks[20].y + scan.landmarks[23].y) / 2;
      const roiX = Math.max(0, Math.floor((scan.box.x + scan.box.width * 0.25) * sx));
      const roiW = Math.max(4, Math.min(64 - roiX, Math.floor(scan.box.width * 0.5 * sx)));
      const roiY = Math.max(0, Math.floor((browY - scan.box.height * 0.16) * sy));
      const roiH = Math.max(3, Math.min(48 - roiY, Math.floor(scan.box.height * 0.12 * sy)));

      const px = rppgCtx.getImageData(roiX, roiY, roiW, roiH).data;
      let sumG = 0;
      const cnt = px.length / 4;
      for (let i = 0; i < px.length; i += 4) sumG += px[i + 1];
      const avgG = sumG / Math.max(1, cnt);

      rppgSamples.push({ t: now, g: avgG });
      while (rppgSamples.length > 0 && now - rppgSamples[0].t > 10000) {
        rppgSamples.shift();
      }

      if (rppgSamples.length >= 20) {
        const meanG = rppgSamples.reduce((a, b) => a + b.g, 0) / rppgSamples.length;
        const centered = rppgSamples.map(s => ({ t: s.t, v: s.g - meanG }));

        const peaks = [];
        for (let i = 1; i < centered.length - 1; i++) {
          if (centered[i].v > centered[i - 1].v && centered[i].v > centered[i + 1].v && centered[i].v > 0.12) {
            if (peaks.length === 0 || centered[i].t - peaks[peaks.length - 1] > 360) {
              peaks.push(centered[i].t);
            }
          }
        }

        if (peaks.length >= 3) {
          const ibis = [];
          for (let i = 1; i < peaks.length; i++) {
            const diff = peaks[i] - peaks[i - 1];
            if (diff >= 360 && diff <= 1250) ibis.push(diff);
          }
          if (ibis.length >= 2) {
            const meanIbi = ibis.reduce((a, b) => a + b, 0) / ibis.length;
            const estBpm = Math.round(60000 / meanIbi);
            if (estBpm >= 48 && estBpm <= 165) {
              currentBpm = Math.round(currentBpm * 0.65 + estBpm * 0.35);
            }

            let sqSum = 0;
            for (let i = 1; i < ibis.length; i++) {
              const d = ibis[i] - ibis[i - 1];
              sqSum += d * d;
            }
            const rmssd = Math.sqrt(sqSum / Math.max(1, ibis.length - 1));
            currentHrvMs = Math.round(Math.max(12, Math.min(120, rmssd)));
            if (currentHrvMs >= 55) currentStressLabel = `LOW (${currentHrvMs}ms)`;
            else if (currentHrvMs >= 32) currentStressLabel = `MOD (${currentHrvMs}ms)`;
            else currentStressLabel = `HIGH (${currentHrvMs}ms)`;

            currentRespRpm = Math.max(11, Math.min(26, Math.round(currentBpm / 4.6)));
          }
        }
      }

      const bpmEl = document.getElementById('faHeartBpmVal');
      const stressEl = document.getElementById('faVitalStressVal');
      const respEl = document.getElementById('faVitalRespVal');
      const stageEl = document.querySelector('.qmaps-heart-stage');

      if (bpmEl) bpmEl.textContent = String(currentBpm);
      if (stageEl) {
        const beatDur = Math.max(0.38, Math.min(1.25, 60 / Math.max(48, currentBpm)));
        stageEl.style.setProperty('--beat-dur', `${beatDur.toFixed(2)}s`);
      }
      if (stressEl) {
        stressEl.textContent = currentStressLabel;
        stressEl.className = `qmaps-vital-val ${currentHrvMs >= 55 ? 'is-ok' : (currentHrvMs >= 32 ? 'is-warn' : 'is-err')}`;
      }
      if (respEl) respEl.textContent = `${currentRespRpm} RPM`;

      // Klasifikasi Detak Jantung: Normal / Kurang Normal / Tidak Normal
      if (currentBpm >= 60 && currentBpm <= 100) {
        currentHeartNormStatus = 'NORMAL';
      } else if ((currentBpm >= 52 && currentBpm < 60) || (currentBpm > 100 && currentBpm <= 115)) {
        currentHeartNormStatus = 'KURANG NORMAL';
      } else {
        currentHeartNormStatus = 'TIDAK NORMAL';
      }

      // Klasifikasi Kesehatan Gabungan: Sehat / Kurang Sehat / Tidak Sehat
      if (currentHeartNormStatus === 'NORMAL' && currentHrvMs >= 45 && currentFatigueStatus === 'ALERT') {
        currentHeartHealthStatus = 'SEHAT';
      } else if (currentHeartNormStatus === 'TIDAK NORMAL' || currentFatigueStatus === 'DROWSY' || currentHrvMs < 26) {
        currentHeartHealthStatus = 'TIDAK SEHAT';
      } else {
        currentHeartHealthStatus = 'KURANG SEHAT';
      }

      // Estimasi visual Kadar Lemak & Air Tubuh (non-medis)
      const hSeed = ((currentFaceHash.charCodeAt(0) || 65) % 10) * 0.45;
      currentBodyFatPct = Math.max(12.0, Math.min(29.5, Number((17.5 + hSeed + (currentBpm - 72) * 0.08).toFixed(1))));
      currentBodyWaterPct = Math.max(46.0, Math.min(68.0, Number((61.5 - (currentBodyFatPct - 15) * 0.55).toFixed(1))));

      // Terapkan skala lebar dinamis pada body-stay.gif
      applyBodyHoloFatScale(currentBodyFatPct);

      const normBadge = document.getElementById('faHeartNormBadge');
      const healthBadge = document.getElementById('faHeartHealthBadge');
      const fatValEl = document.getElementById('faBodyFatVal');
      const waterValEl = document.getElementById('faBodyWaterVal');

      if (normBadge) {
        normBadge.textContent = currentHeartNormStatus;
        normBadge.className = `qmaps-status-pill${
          currentHeartNormStatus === 'NORMAL' ? '' : (currentHeartNormStatus === 'KURANG NORMAL' ? ' is-warn' : ' is-err')
        }`;
      }
      if (healthBadge) {
        healthBadge.textContent = currentHeartHealthStatus;
        healthBadge.className = `qmaps-status-pill${
          currentHeartHealthStatus === 'SEHAT' ? '' : (currentHeartHealthStatus === 'KURANG SEHAT' ? ' is-warn' : ' is-err')
        }`;
      }
      // Status Lemak Tubuh: NORMAL / KURANG NORMAL / TIDAK NORMAL
      const fatStatus = currentBodyFatPct <= 22
        ? 'NORMAL'
        : (currentBodyFatPct <= 26 ? 'KURANG NORMAL' : 'TIDAK NORMAL');

      // Status Air Tubuh: NORMAL / KURANG NORMAL / TIDAK NORMAL
      const waterStatus = currentBodyWaterPct >= 55
        ? 'NORMAL'
        : (currentBodyWaterPct >= 50 ? 'KURANG NORMAL' : 'TIDAK NORMAL');

      const fatStatusBadge = document.getElementById('faBodyFatStatusBadge');
      const waterStatusBadge = document.getElementById('faBodyWaterStatusBadge');

      if (fatValEl) {
        fatValEl.textContent = `${currentBodyFatPct}%`;
        fatValEl.className = `qmaps-vital-val ${fatStatus === 'NORMAL' ? 'is-ok' : (fatStatus === 'KURANG NORMAL' ? 'is-warn' : 'is-err')}`;
      }
      if (fatStatusBadge) {
        fatStatusBadge.textContent = fatStatus;
        fatStatusBadge.className = `qmaps-status-pill${fatStatus === 'NORMAL' ? '' : (fatStatus === 'KURANG NORMAL' ? ' is-warn' : ' is-err')}`;
      }

      if (waterValEl) {
        waterValEl.textContent = `${currentBodyWaterPct}%`;
        waterValEl.className = `qmaps-vital-val ${waterStatus === 'NORMAL' ? 'is-ok' : (waterStatus === 'KURANG NORMAL' ? 'is-warn' : 'is-err')}`;
      }
      if (waterStatusBadge) {
        waterStatusBadge.textContent = waterStatus;
        waterStatusBadge.className = `qmaps-status-pill${waterStatus === 'NORMAL' ? '' : (waterStatus === 'KURANG NORMAL' ? ' is-warn' : ' is-err')}`;
      }
    } catch (_) {}
  }

  function updateFatigueDetection(scan) {
    if (!scan || !scan.valid || !Array.isArray(scan.landmarks)) return;
    const pts = scan.landmarks;
    const now = Date.now();

    const earL = computeEAR(pts, [36, 37, 38, 39, 40, 41]);
    const earR = computeEAR(pts, [42, 43, 44, 45, 46, 47]);
    const avgEar = (earL + earR) / 2;
    const isClosed = avgEar < 0.21;

    eyeCloseHistory.push({ t: now, closed: isClosed ? 1 : 0 });
    while (eyeCloseHistory.length > 0 && now - eyeCloseHistory[0].t > 12000) {
      eyeCloseHistory.shift();
    }
    const closedSum = eyeCloseHistory.reduce((a, b) => a + b.closed, 0);
    const perclosPct = Math.round((closedSum / Math.max(1, eyeCloseHistory.length)) * 100);

    const mar = getMouthOpenRatio(pts);
    if (mar > 0.55) {
      if (!wasYawning) {
        wasYawning = true;
        yawnCount++;
      }
    } else if (mar < 0.42) {
      wasYawning = false;
    }

    if (perclosPct >= 30 || yawnCount >= 2) {
      currentFatigueStatus = 'DROWSY';
      pushTerminalLog('drowsy', 'FATIGUE ALERT: DROWSINESS DETECTED', 'warn');
    } else if (perclosPct >= 15 || yawnCount === 1) {
      currentFatigueStatus = 'TIRED';
    } else {
      currentFatigueStatus = 'ALERT';
    }

    const fatEl = document.getElementById('faVitalFatigueVal');
    const perEl = document.getElementById('faVitalPerclosVal');
    if (fatEl) {
      fatEl.textContent = currentFatigueStatus;
      fatEl.className = `qmaps-vital-val ${
        currentFatigueStatus === 'ALERT' ? 'is-ok' : (currentFatigueStatus === 'TIRED' ? 'is-warn' : 'is-err')
      }`;
    }
    if (perEl) perEl.textContent = `${perclosPct}% / ${yawnCount}`;
  }

  function drawLiveEcgWave(timeSec) {
    const c = document.getElementById('faEcgCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;

    if (!isFaceCurrentlyVisible) {
      ecgWaveHistory = [];
      ctx.clearRect(0, 0, w, h);
      return;
    }

    const beatFreq = Math.max(0.8, currentBpm / 60);
    const phase = (timeSec * beatFreq) % 1;
    let yVal = 0;
    if (phase > 0.10 && phase < 0.16) yVal = -0.22;
    else if (phase >= 0.20 && phase < 0.23) yVal = 0.28;
    else if (phase >= 0.23 && phase < 0.27) yVal = -0.95;
    else if (phase >= 0.27 && phase < 0.31) yVal = 0.42;
    else if (phase >= 0.42 && phase < 0.54) yVal = -0.26;

    ecgWaveHistory.push(yVal);
    if (ecgWaveHistory.length > w) ecgWaveHistory.shift();

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.96)';
    ctx.lineWidth = 1.9;
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 7;
    ctx.beginPath();
    const startX = w - ecgWaveHistory.length;
    for (let i = 0; i < ecgWaveHistory.length; i++) {
      const x = startX + i;
      const y = h * 0.58 + ecgWaveHistory[i] * (h * 0.38);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function computeEAR(pts, idx) {
    const d = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
    const v1 = d(idx[1], idx[5]);
    const v2 = d(idx[2], idx[4]);
    const h = d(idx[0], idx[3]) || 1;
    return (v1 + v2) / (2 * h);
  }

  function updateGeometricBiometrics(scan, videoEl) {
    if (!scan || !scan.valid || !scan.box || !Array.isArray(scan.landmarks)) return null;
    const vw = videoEl?.videoWidth || 640;
    const pts = scan.landmarks;

    const faceWidthRatio = scan.box.width / Math.max(1, vw);
    const estCm = Math.max(18, Math.min(140, Math.round(15.5 / Math.max(0.08, faceWidthRatio))));
    currentDistanceCm = estCm;

    let distHint = '';
    if (estCm < 28) distHint = 'MUNDUR SEDIKIT';
    else if (estCm > 75) distHint = 'DEKATKAN WAJAH';

    setTelemetryChip(
      'faChipDist',
      distHint ? 'is-warn' : 'is-locked',
      `DIST: ~${estCm}CM${distHint ? ' (' + distHint + ')' : ''}`
    );

    const noseMid = pts[27];
    const leftDist = Math.hypot(pts[36].x - noseMid.x, pts[36].y - noseMid.y);
    const rightDist = Math.hypot(pts[45].x - noseMid.x, pts[45].y - noseMid.y);
    const jawL = Math.hypot(pts[0].x - pts[30].x, pts[0].y - pts[30].y);
    const jawR = Math.hypot(pts[16].x - pts[30].x, pts[16].y - pts[30].y);
    const eyeSym = 1 - Math.abs(leftDist - rightDist) / Math.max(1, leftDist + rightDist);
    const jawSym = 1 - Math.abs(jawL - jawR) / Math.max(1, jawL + jawR);
    currentSymmetryPct = Math.max(60, Math.min(99.9, ((eyeSym * 0.55 + jawSym * 0.45) * 100)));
    setTelemetryChip('faChipSym', 'is-locked', `SYM: ${currentSymmetryPct.toFixed(1)}%`);

    const earL = computeEAR(pts, [36, 37, 38, 39, 40, 41]);
    const earR = computeEAR(pts, [42, 43, 44, 45, 46, 47]);
    const avgEar = (earL + earR) / 2;
    if (avgEar < 0.21) {
      eyeWasClosed = true;
    } else if (eyeWasClosed && avgEar >= 0.23) {
      eyeWasClosed = false;
      blinkCount++;
    }
    const elapsedMin = Math.max(0.15, (Date.now() - blinkSessionStartAt) / 60000);
    const blinkRate = Math.min(60, Math.round(blinkCount / elapsedMin));
    setTelemetryChip('faChipBlink', blinkCount > 0 ? 'is-ok' : 'is-locked', `BLINK: ${blinkCount} (${blinkRate}/M)`);

    if (Array.isArray(scan.descriptorArr)) {
      currentFaceHash = computeBiometricHash(scan.descriptorArr);
      setTelemetryChip('faChipHash', 'is-locked', `SHA-FACE: ${currentFaceHash}`);
    }

    return distHint;
  }

  function analyzeFrameOptics(videoEl, scan) {
    const now = Date.now();
    if (!videoEl || !scan || !scan.valid || now - lastFrameAnalysisAt < 450) return;
    lastFrameAnalysisAt = now;

    try {
      if (!frameAnalysisCanvas) {
        frameAnalysisCanvas = document.createElement('canvas');
        frameAnalysisCanvas.width = 160;
        frameAnalysisCanvas.height = 120;
        frameAnalysisCtx = frameAnalysisCanvas.getContext('2d', { willReadFrequently: true });
      }
      const cw = 160, ch = 120;
      frameAnalysisCtx.drawImage(videoEl, 0, 0, cw, ch);
      const vw = videoEl.videoWidth || 640;
      const vh = videoEl.videoHeight || 480;
      const sx = cw / vw, sy = ch / vh;

      const bx = Math.max(2, Math.floor(scan.box.x * sx));
      const by = Math.max(2, Math.floor(scan.box.y * sy));
      const bw = Math.max(12, Math.min(cw - bx - 2, Math.floor(scan.box.width * sx)));
      const bh = Math.max(12, Math.min(ch - by - 2, Math.floor(scan.box.height * sy)));

      const img = frameAnalysisCtx.getImageData(bx, by, bw, bh).data;
      const gray = new Float32Array(bw * bh);
      let brightPixels = 0;
      let totalPixels = bw * bh;

      for (let i = 0; i < totalPixels; i++) {
        const r = img[i * 4];
        const g = img[i * 4 + 1];
        const b = img[i * 4 + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        gray[i] = lum;
        if (r > 246 && g > 246 && b > 246) brightPixels++;
      }

      let sumLap = 0, sumLapSq = 0, countLap = 0;
      for (let y = 1; y < bh - 1; y += 2) {
        for (let x = 1; x < bw - 1; x += 2) {
          const idx = y * bw + x;
          const lap = Math.abs(4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - bw] - gray[idx + bw]);
          sumLap += lap;
          sumLapSq += lap * lap;
          countLap++;
        }
      }
      const meanLap = sumLap / Math.max(1, countLap);
      const varLap = (sumLapSq / Math.max(1, countLap)) - meanLap * meanLap;
      if (varLap > 130) {
        currentSharpnessStatus = 'HIGH';
        setTelemetryChip('faChipSharp', 'is-ok', 'SHARP: HIGH');
      } else if (varLap > 55) {
        currentSharpnessStatus = 'MED';
        setTelemetryChip('faChipSharp', 'is-locked', 'SHARP: MED');
      } else {
        currentSharpnessStatus = 'LOW';
        setTelemetryChip('faChipSharp', 'is-warn', 'SHARP: BLUR');
      }

      const glareRatio = brightPixels / Math.max(1, totalPixels);
      if (glareRatio > 0.085) {
        currentGlareStatus = 'ALERT';
        setTelemetryChip('faChipGlare', 'is-warn', 'GLARE: ALERT');
        pushTerminalLog('glare', 'HIGH SPECULAR GLARE DETECTED', 'warn');
      } else {
        currentGlareStatus = 'CLEAR';
        setTelemetryChip('faChipGlare', 'is-ok', 'GLARE: CLEAR');
      }

      const bridgePt = scan.landmarks[27];
      const mx = Math.max(1, Math.min(bw - 8, Math.floor((bridgePt.x - scan.box.x) * sx) - 4));
      const my = Math.max(1, Math.min(bh - 6, Math.floor((bridgePt.y - scan.box.y) * sy) - 3));
      let edgeSum = 0, edgeCnt = 0;
      for (let yy = my; yy < my + 6 && yy < bh - 1; yy++) {
        for (let xx = mx; xx < mx + 8 && xx < bw - 1; xx++) {
          const id = yy * bw + xx;
          edgeSum += Math.abs(gray[id] - gray[id + 1]) + Math.abs(gray[id] - gray[id + bw]);
          edgeCnt++;
        }
      }
      const bridgeEdge = edgeSum / Math.max(1, edgeCnt);
      if (bridgeEdge > 34) {
        currentEyewearStatus = 'DETECTED';
        setTelemetryChip('faChipEyeWear', 'is-warn', 'EYEWEAR: DETECTED');
      } else {
        currentEyewearStatus = 'CLEAR';
        setTelemetryChip('faChipEyeWear', 'is-ok', 'EYEWEAR: CLEAR');
      }
    } catch (_) {}
  }

  function resetAutoZoom() {
    currentZoom = 1.0;
    targetZoom = 1.0;
    currentTx = 0;
    currentTy = 0;
    targetTx = 0;
    targetTy = 0;
    const stage = document.getElementById('faZoomStage');
    if (stage) stage.style.transform = 'scale(1) translate(0%, 0%)';
    setTelemetryChip('faChipZoom', '', 'ZOOM: 1.0x');
  }

  function updateAutoZoomTarget(scan, videoEl) {
    if (!scan || !scan.valid || !scan.box || !videoEl) {
      targetZoom = AUTO_ZOOM_MIN;
      targetTx = 0;
      targetTy = 0;
      return;
    }

    const hudCircle = document.getElementById('faHudCircle');
    const cw = hudCircle?.clientWidth || 360;
    const ch = hudCircle?.clientHeight || 360;
    const vw = videoEl.videoWidth || 640;
    const vh = videoEl.videoHeight || 480;

    const coverScale = Math.max(cw / vw, ch / vh);
    const rw = vw * coverScale;
    const rh = vh * coverScale;

    const box = scan.box;
    const skullSpanHeight = box.height * coverScale * 1.24;
    const skullSpanWidth = box.width * coverScale * 1.38;
    const dominantSpan = Math.max(skullSpanHeight, skullSpanWidth);

    const rawZoom = (Math.min(cw, ch) * TARGET_FULLFACE_RATIO) / Math.max(1, dominantSpan);
    targetZoom = Math.max(AUTO_ZOOM_MIN, Math.min(AUTO_ZOOM_MAX, rawZoom));

    const faceCenterX = vw - (box.x + box.width / 2);
    const faceCenterY = box.y + box.height * 0.48;

    const offsetX = (faceCenterX - vw / 2) * coverScale;
    const offsetY = (faceCenterY - vh / 2) * coverScale;

    const pctX = (offsetX / cw) * 100;
    const pctY = (offsetY / ch) * 100;

    const maxTx = Math.max(0, ((rw * targetZoom - cw) / (2 * cw * targetZoom)) * 100);
    const maxTy = Math.max(0, ((rh * targetZoom - ch) / (2 * ch * targetZoom)) * 100);

    targetTx = Math.max(-maxTx, Math.min(maxTx, pctX));
    targetTy = Math.max(-maxTy, Math.min(maxTy, pctY));
  }

  function stepAutoZoomFrame() {
    const stage = document.getElementById('faZoomStage');
    if (!stage) return;

    currentZoom += (targetZoom - currentZoom) * ZOOM_LERP;
    currentTx += (targetTx - currentTx) * ZOOM_LERP;
    currentTy += (targetTy - currentTy) * ZOOM_LERP;

    if (Math.abs(targetZoom - currentZoom) < 0.002) currentZoom = targetZoom;
    if (Math.abs(targetTx - currentTx) < 0.02) currentTx = targetTx;
    if (Math.abs(targetTy - currentTy) < 0.02) currentTy = targetTy;

    stage.style.transform = `scale(${currentZoom.toFixed(4)}) translate(${(-currentTx).toFixed(3)}%, ${(-currentTy).toFixed(3)}%)`;

    const zoomChip = document.getElementById('faChipZoom');
    if (zoomChip) {
      const label = `ZOOM: ${currentZoom.toFixed(1)}x`;
      if (zoomChip.textContent !== label) {
        zoomChip.textContent = label;
        zoomChip.className = `qmaps-tele-chip${currentZoom > 1.08 ? ' is-locked' : ''}`;
      }
    }
  }

  function getGeoFullscreenBgHtml() {
    return `
      <div class="qmaps-geo-bg-layer" aria-hidden="true">
        <div class="qmaps-geo-half qmaps-geo-half-left">
          <div id="faGlobeSatMap" class="qmaps-geo-half-map"></div>
        </div>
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
    if (hasStateGps) {
      return {
        lat: Number(state.lat),
        lng: Number(state.lng),
        locked: Boolean(state.gpsLocked)
      };
    }
    return { lat: -3.319437, lng: 114.590755, locked: false };
  }

  function updateGeoLockReadout(coords, isLocking = false) {
    const latStr = coords.lat.toFixed(5);
    const lngStr = coords.lng.toFixed(5);
    const gBadge = document.getElementById('faGlobeStatusBadge');
    const sBadge = document.getElementById('faStreetStatusBadge');
    const gText = document.getElementById('faGlobeCoordsText');
    const sText = document.getElementById('faStreetCoordsText');
    if (gBadge) {
      gBadge.textContent = isLocking ? 'SPINNING' : (coords.locked ? 'LOCKED' : 'LIVE');
      gBadge.className = `qmaps-geo-badge${isLocking ? ' is-spinning' : ''}`;
    }
    if (sBadge) {
      sBadge.textContent = isLocking ? 'ZOOMING' : (coords.locked ? 'LOCKED' : 'LIVE');
      sBadge.className = `qmaps-geo-badge${isLocking ? ' is-spinning' : ''}`;
    }
    if (gText) gText.textContent = `${latStr}, ${lngStr}`;
    if (sText) sText.textContent = `${latStr}, ${lngStr} • Z16`;
  }

  function destroyGeoLockMaps() {
    if (geoInitDelayTimer) { clearTimeout(geoInitDelayTimer); geoInitDelayTimer = null; }
    if (globeSpinLockTimer) { clearTimeout(globeSpinLockTimer); globeSpinLockTimer = null; }
    if (geoUpdateTimer) { clearInterval(geoUpdateTimer); geoUpdateTimer = null; }
    if (geoResizeRef) {
      window.removeEventListener('resize', geoResizeRef);
      geoResizeRef = null;
    }
    if (globeMapInstance) {
      try {
        if (typeof globeMapInstance._destructor === 'function') globeMapInstance._destructor();
        else if (typeof globeMapInstance.remove === 'function') globeMapInstance.remove();
      } catch (_) {}
      globeMapInstance = null;
    }
    if (streetMapInstance) {
      try { streetMapInstance.remove(); } catch (_) {}
      streetMapInstance = null;
    }
  }

  async function initGeoLockMaps() {
    if (geoUpdateTimer) { clearInterval(geoUpdateTimer); geoUpdateTimer = null; }

    const globeEl = document.getElementById('faGlobeSatMap');
    const streetEl = document.getElementById('faStreetZoomMap');
    if (!globeEl || !streetEl) return;

    const coords = resolveCurrentCoords();
    updateGeoLockReadout(coords, true);

    if (typeof window.L !== 'undefined' && document.getElementById('faStreetZoomMap')) {
      try {
        streetMapInstance = L.map(streetEl, {
          center: [coords.lat, coords.lng],
          zoom: 5,
          zoomControl: false,
          attributionControl: false,
          dragging: false,
          scrollWheelZoom: false,
          doubleClickZoom: false,
          boxZoom: false,
          keyboard: false,
          tap: false
        });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19
        }).addTo(streetMapInstance);

        setTimeout(() => {
          try {
            streetMapInstance?.invalidateSize();
            streetMapInstance?.flyTo([coords.lat, coords.lng], 16, {
              animate: true,
              duration: 2.2
            });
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
        const w = globeEl.clientWidth || Math.floor(window.innerWidth / 2);
        const h = globeEl.clientHeight || window.innerHeight;
        const globe = window.Globe()(globeEl)
          .width(w)
          .height(h)
          .backgroundColor('rgba(0,0,0,0)')
          .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
          .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
          .showAtmosphere(true)
          .atmosphereColor('#38bdf8')
          .atmosphereAltitude(0.24)
          .ringsData([{ lat: coords.lat, lng: coords.lng, maxR: 10, propagationSpeed: 2.8, repeatPeriod: 950 }])
          .ringColor(() => '#34d399')
          .pointsData([{ lat: coords.lat, lng: coords.lng, size: 0.7, color: '#38bdf8' }])
          .pointAltitude(0.04)
          .pointRadius('size')
          .pointColor('color');

        const controls = globe.controls();
        controls.enableZoom = false;
        controls.enablePan = false;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 8.5;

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
          pushTerminalLog('geo', 'GEO-FENCE COORDINATES VERIFIED', 'ok');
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
      if (!document.getElementById('qmapsFaceAuthModal')) {
        destroyGeoLockMaps();
        return;
      }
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

  function scheduleGeoLockMaps(delayMs = 550) {
    if (geoInitDelayTimer) clearTimeout(geoInitDelayTimer);
    geoInitDelayTimer = setTimeout(() => {
      if (!document.getElementById('qmapsFaceAuthModal')) return;
      initGeoLockMaps();
    }, delayMs);
  }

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
      `VAS:${pct()}`,
      `ZYG:${(Math.random() * 9 + 1).toFixed(2)}mm`,
      `MND:${hex()}`,
      `XRY:${pct()}`,
      `D128:${flt()}`,
      `NIK:${nik || 'AUTH'}`,
      `SHA:${currentFaceHash.slice(0, 4)}`,
      `BPM:${currentBpm}`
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
        size: 9 + Math.floor(Math.random() * 4),
        alpha: 0.35 + Math.random() * 0.58,
        refreshTick: Math.floor(Math.random() * 45) + 12,
        age: Math.floor(Math.random() * 30),
        isBright: Math.random() < 0.25
      });
    }
  }

  function drawDnaDoubleHelix(ctx, xCenter, yTop, height, timeSec, alpha) {
    if (alpha <= 0.02 || height < 80) return;
    const rungColors = [
      'rgba(244, 63, 94, 0.78)',
      'rgba(56, 189, 248, 0.80)',
      'rgba(251, 146, 60, 0.78)',
      'rgba(248, 250, 252, 0.75)'
    ];
    const dotPalette = ['#f43f5e', '#38bdf8', '#fb923c', '#f8fafc'];

    ctx.save();
    ctx.globalAlpha = alpha;
    const steps = 22;
    const amp = 24;
    const dy = height / steps;

    const strand1Pts = [];
    const strand2Pts = [];

    for (let i = 0; i < steps; i++) {
      const y = yTop + i * dy;
      const phase = timeSec * 1.9 + i * 0.42;
      const x1 = xCenter + Math.sin(phase) * amp;
      const x2 = xCenter - Math.sin(phase) * amp;
      const depth = Math.cos(phase);

      strand1Pts.push({ x: x1, y });
      strand2Pts.push({ x: x2, y });

      ctx.strokeStyle = rungColors[i % rungColors.length];
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();

      const c1 = dotPalette[i % dotPalette.length];
      ctx.fillStyle = depth > 0 ? c1 : 'rgba(56, 189, 248, 0.55)';
      ctx.shadowColor = c1;
      ctx.shadowBlur = depth > 0 ? 6 : 0;
      ctx.beginPath();
      ctx.arc(x1, y, depth > 0 ? 2.8 : 1.7, 0, Math.PI * 2);
      ctx.fill();

      const c2 = dotPalette[(i + 2) % dotPalette.length];
      ctx.fillStyle = depth < 0 ? c2 : 'rgba(244, 63, 94, 0.55)';
      ctx.shadowColor = c2;
      ctx.shadowBlur = depth < 0 ? 6 : 0;
      ctx.beginPath();
      ctx.arc(x2, y, depth < 0 ? 2.8 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.shadowBlur = 0;
    const grad1 = ctx.createLinearGradient(xCenter, yTop, xCenter, yTop + height);
    grad1.addColorStop(0.0, 'rgba(56, 189, 248, 0.72)');
    grad1.addColorStop(0.35, 'rgba(248, 250, 252, 0.65)');
    grad1.addColorStop(0.7, 'rgba(251, 146, 60, 0.72)');
    grad1.addColorStop(1.0, 'rgba(244, 63, 94, 0.72)');

    ctx.strokeStyle = grad1;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    strand1Pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    const grad2 = ctx.createLinearGradient(xCenter, yTop, xCenter, yTop + height);
    grad2.addColorStop(0.0, 'rgba(244, 63, 94, 0.72)');
    grad2.addColorStop(0.35, 'rgba(251, 146, 60, 0.72)');
    grad2.addColorStop(0.7, 'rgba(248, 250, 252, 0.65)');
    grad2.addColorStop(1.0, 'rgba(56, 189, 248, 0.72)');

    ctx.strokeStyle = grad2;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    strand2Pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    ctx.font = '700 8px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(224, 242, 254, 0.7)';
    ctx.textAlign = 'center';
    ctx.fillText('DNA // HELIX', xCenter, yTop + height + 13);
    ctx.restore();
  }

  function drawRadarSweepAroundHud(ctx, timeSec) {
    const hud = document.getElementById('faHudCircle');
    if (!hud) return;
    const rect = hud.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = Math.min(rect.width, rect.height) / 2 + 16;

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const angle = (timeSec * 1.45) % (Math.PI * 2);
    const sx = cx + Math.cos(angle) * r;
    const sy = cy + Math.sin(angle) * r;

    const grad = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.28)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, angle - 0.52, angle);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * (r - 18), cy + Math.sin(angle) * (r - 18));
    ctx.lineTo(sx, sy);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const ba = i * (Math.PI / 2) + 0.35;
      const diff = Math.abs(((angle - ba) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      const glow = Math.max(0.2, 1 - diff * 1.6);
      ctx.fillStyle = `rgba(110, 231, 183, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ba) * r, cy + Math.sin(ba) * r, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function updateSessionWatermark() {
    const el = document.getElementById('faSessionWatermark');
    if (!el) return;
    const devId = (typeof state !== 'undefined' && state.deviceId) ? state.deviceId : 'UNKNOWN';
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 23);
    el.innerHTML = `
      <div>${ts} UTC</div>
      <div>DEVICE // ${devId.toUpperCase()}</div>
      <div>REGION // ${sessionUserRegion}</div>
      <div>HASH // ${currentFaceHash}</div>
      <div>PULSE // ${currentBpm} BPM</div>
    `;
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
    let lastWatermarkAt = 0;

    const renderFrame = (nowTs) => {
      if (!document.getElementById('qmapsFaceAuthModal')) {
        stopFullScreenDataEngine();
        return;
      }

      const timeSec = (nowTs || performance.now()) * 0.001;
      stepAutoZoomFrame();
      drawLiveEcgWave(timeSec);

      if (nowTs - lastWatermarkAt > 120) {
        lastWatermarkAt = nowTs;
        updateSessionWatermark();
      }

      if (isFaceCurrentlyVisible && latestFaceScan && latestFaceScan.valid && currentScanStage >= 1) {
        const overlayCanvas = document.getElementById('faOverlayCanvas');
        const videoEl = document.getElementById('faVideoEl');
        if (overlayCanvas && videoEl) {
          drawBiometricLabOverlay(overlayCanvas, videoEl, latestFaceScan, currentScanStage, currentResultColor, nowTs || performance.now());
        }
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      drawRadarSweepAroundHud(ctx, timeSec);

      const hud = document.getElementById('faHudCircle');
      if (hud && w >= 780) {
        const rect = hud.getBoundingClientRect();
        const dnaH = Math.min(290, rect.height * 0.92);
        const dnaY = rect.top + (rect.height - dnaH) / 2;
        const leftX = Math.max(195, rect.left - 66);
        const rightX = Math.min(w - 195, rect.right + 66);
        if (leftX < rect.left - 34) {
          drawDnaDoubleHelix(ctx, leftX, dnaY, dnaH, timeSec, 0.72);
        }
        if (rightX > rect.right + 34) {
          drawDnaDoubleHelix(ctx, rightX, dnaY, dnaH, timeSec + 1.5, 0.72);
        }
      }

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
          const minClearR = Math.min(w, h) * 0.25;
          const centerFade = distCenter < minClearR ? 0.14 : 1;

          const nodeAlpha = Math.min(1, n.alpha * dataRainOpacity * centerFade);
          ctx.font = `700 ${n.size}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
          ctx.fillStyle = n.isBright
            ? `rgba(224, 242, 254, ${nodeAlpha})`
            : `rgba(56, 189, 248, ${nodeAlpha * 0.92})`;
          ctx.shadowColor = '#020617';
          ctx.shadowBlur = 8;
          ctx.fillText(n.text, n.x, n.y);
        }

        if (latestFaceScan && latestFaceScan.valid && Array.isArray(latestFaceScan.descriptorArr)) {
          const desc = latestFaceScan.descriptorArr;
          ctx.shadowColor = '#020617';
          ctx.shadowBlur = 9;
          ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillStyle = `rgba(224, 242, 254, ${dataRainOpacity * 0.9})`;

          ctx.fillText(`VEC_A // ${desc.slice(0, 6).map(v => v.toFixed(3)).join('  ')}`, 18, 70);
          ctx.fillText(`VEC_B // ${desc.slice(6, 12).map(v => v.toFixed(3)).join('  ')}`, 18, h - 46);

          ctx.textAlign = 'right';
          ctx.fillText(`${desc.slice(12, 18).map(v => v.toFixed(3)).join('  ')} // VEC_C`, w - 18, 70);
          ctx.fillText(`${desc.slice(18, 24).map(v => v.toFixed(3)).join('  ')} // VEC_D`, w - 18, h - 46);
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
    currentScanStage = 0;
    currentResultColor = null;
    currentSimilarityPct = null;
    xraySideBlend = 0;
    setHeartPanelVisibility(false);
    resetAutoZoom();
    if (dataRainRafId) {
      cancelAnimationFrame(dataRainRafId);
      dataRainRafId = null;
    }
    if (resizeHandlerRef) {
      window.removeEventListener('resize', resizeHandlerRef);
      resizeHandlerRef = null;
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
      if (p && typeof p.catch === 'function') {
        p.catch(() => playBiometricSfx('init'));
      }
    } catch (_) {
      playBiometricSfx('init');
    }
  }

  function stopFaceScanAudio() {
    if (faceScanDuckTimer) {
      clearTimeout(faceScanDuckTimer);
      faceScanDuckTimer = null;
    }
    if (!faceScanAudioEl) return;
    try {
      faceScanAudioEl.pause();
      faceScanAudioEl.currentTime = 0;
      faceScanAudioEl.volume = FACE_SCAN_BASE_VOL;
    } catch (_) {}
  }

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
      playTone(440, 0.00, 0.14, 0.07, 'triangle', 880);
      playTone(660, 0.12, 0.18, 0.08, 'sine', 1120);
    } else if (type === 'tick') {
      playTone(940, 0.00, 0.07, 0.04, 'sine', 1320);
    } else if (type === 'lock') {
      playTone(1240, 0.00, 0.06, 0.05, 'triangle', 1560);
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
    if (typeof window.playQmapsVoice === 'function') {
      return window.playQmapsVoice(text, options);
    }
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
        utter.rate = 1.0;
        utter.pitch = 1.0;
        utter.volume = 0.85;

        const voices = window.speechSynthesis.getVoices();
        const preferred = voices.find(v =>
          /en[-_](US|GB)/i.test(v.lang) && /(Google|Microsoft|Samantha|Daniel|Zira|David|Natural|Neural)/i.test(v.name)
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
      { id: 'MOUTH',      label: 'BUKA MULUT SEBENTAR',    voice: 'Open your mouth.' },
      { id: 'TURN_LEFT',  label: 'TOLEH SEDIKIT KE KIRI',  voice: 'Turn slightly left.' },
      { id: 'TURN_RIGHT', label: 'TOLEH SEDIKIT KE KANAN', voice: 'Turn slightly right.' }
    ];
    return [pool[Math.floor(Math.random() * pool.length)]];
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
      STRAIGHT:   { cls: 'cue-center', icon: '◉', text: 'HADAP LURUS' }
    };
    const cfg = map[mode] || map.STRAIGHT;
    box.className = `qmaps-direction-cue is-visible ${cfg.cls}`;
    arrow.textContent = cfg.icon;
    label.textContent = cfg.text;
  }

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
    setTelemetryChip('faChipXray', '', 'X-RAY: STANDBY');
    setTelemetryChip('faChipVasc', '', 'VASCULAR: WAIT');
    setTelemetryChip('faChipMatch', '', 'MATCH: --%');
    setTelemetryChip('faChipDist', '', 'DIST: --CM');
    setTelemetryChip('faChipSym', '', 'SYM: --%');
    setTelemetryChip('faChipBlink', '', 'BLINK: 0');
    setTelemetryChip('faChipEyeWear', '', 'EYEWEAR: WAIT');
    setTelemetryChip('faChipSharp', '', 'SHARP: WAIT');
    setTelemetryChip('faChipGlare', '', 'GLARE: WAIT');
  }

  function drawTargetReticle(ctx, x, y, r, color, label) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.0, r * 0.16);
    ctx.shadowColor = color;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    const tick = Math.max(3, r * 0.55);
    ctx.beginPath();
    ctx.moveTo(x - r - tick, y); ctx.lineTo(x - r + 1.5, y);
    ctx.moveTo(x + r - 1.5, y); ctx.lineTo(x + r + tick, y);
    ctx.moveTo(x, y - r - tick); ctx.lineTo(x, y - r + 1.5);
    ctx.moveTo(x, y + r - 1.5); ctx.lineTo(x, y + r + tick);
    ctx.stroke();

    if (label) {
      const fSize = Math.max(7.5, Math.min(10, Math.round(r * 1.05)));
      ctx.font = `bold ${fSize}px monospace`;
      ctx.fillStyle = color;
      ctx.fillText(label, x + r + tick + 2, y + fSize * 0.35);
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

  const MESH_EDGES = [
    [17,27],[19,27],[21,27],[22,27],[24,27],[26,27],
    [17,36],[19,37],[21,39],[22,42],[24,44],[26,45],
    [0,36],[1,36],[2,31],[3,31],[4,48],[5,48],[6,59],[7,58],[8,57],
    [16,45],[15,45],[14,35],[13,35],[12,54],[11,54],[10,55],[9,56],
    [36,31],[39,27],[39,29],[39,31],[42,27],[42,29],[42,35],[45,35],
    [31,48],[32,49],[33,51],[34,53],[35,54],
    [30,31],[30,35],[30,48],[30,54],[27,30]
  ];

  function drawFaceMeshWireframe(ctx, pts, accent) {
    ctx.save();
    ctx.strokeStyle = accent === '#34d399'
      ? 'rgba(52, 211, 153, 0.28)'
      : 'rgba(125, 211, 252, 0.24)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    MESH_EDGES.forEach(([a, b]) => {
      if (!pts[a] || !pts[b]) return;
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
    });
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

  function lerpPt(a, b, t) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  function sampleQuadBezier(p0, cp, p2, t) {
    const mt = 1 - t;
    return {
      x: mt * mt * p0.x + 2 * mt * t * cp.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * cp.y + t * t * p2.y
    };
  }

  function drawEyeballAndCorneaXray(ctx, center, eyePts, accent, timeSec) {
    if (!center || !eyePts || eyePts.length < 6) return;
    const eyeWidth = Math.hypot(eyePts[3].x - eyePts[0].x, eyePts[3].y - eyePts[0].y);
    const ballR = Math.max(5.5, eyeWidth * 0.44);
    const irisR = ballR * 0.54;
    const pupilR = irisR * (0.38 + Math.sin(timeSec * 2.8) * 0.05);

    ctx.save();
    const scleraGrad = ctx.createRadialGradient(
      center.x - ballR * 0.25, center.y - ballR * 0.25, ballR * 0.1,
      center.x, center.y, ballR
    );
    scleraGrad.addColorStop(0, 'rgba(224, 242, 254, 0.48)');
    scleraGrad.addColorStop(0.68, 'rgba(56, 189, 248, 0.26)');
    scleraGrad.addColorStop(1, 'rgba(14, 165, 233, 0.08)');
    ctx.fillStyle = scleraGrad;
    ctx.beginPath();
    ctx.arc(center.x, center.y, ballR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 63, 94, 0.52)';
    ctx.lineWidth = 0.65;
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.3;
      const sx = center.x + Math.cos(ang) * ballR * 0.95;
      const sy = center.y + Math.sin(ang) * ballR * 0.95;
      const ex = center.x + Math.cos(ang + 0.14) * irisR * 1.15;
      const ey = center.y + Math.sin(ang + 0.14) * irisR * 1.15;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        center.x + Math.cos(ang - 0.12) * ballR * 0.74,
        center.y + Math.sin(ang - 0.12) * ballR * 0.74,
        ex, ey
      );
      ctx.stroke();
    }

    ctx.strokeStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 7;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(center.x, center.y, irisR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.58)';
    ctx.lineWidth = 0.65;
    const rays = 14;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + timeSec * 0.28;
      ctx.beginPath();
      ctx.moveTo(center.x + Math.cos(a) * (pupilR + 1), center.y + Math.sin(a) * (pupilR + 1));
      ctx.lineTo(center.x + Math.cos(a) * irisR, center.y + Math.sin(a) * irisR);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.beginPath();
    ctx.arc(center.x, center.y, pupilR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(center.x - irisR * 0.34, center.y - irisR * 0.34, Math.max(1.1, pupilR * 0.45), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawVascularBloodFlowXray(ctx, pts, timeSec, faceW) {
    if (!pts || pts.length < 68) return;

    const jawL = pts[2], jawLowL = pts[5], jawR = pts[14], jawLowR = pts[11];
    const chin = pts[8], noseBridge = pts[27], noseTip = pts[30];
    const noseL = pts[31], noseR = pts[35], mouthL = pts[48], mouthR = pts[54], lipBot = pts[57];
    const browLOut = pts[17], browLIn = pts[21], browROut = pts[26], browRIn = pts[22];

    const templeL = { x: pts[0].x - faceW * 0.04, y: browLOut.y - faceW * 0.14 };
    const templeR = { x: pts[16].x + faceW * 0.04, y: browROut.y - faceW * 0.14 };
    const foreheadL = { x: browLIn.x - faceW * 0.10, y: browLIn.y - faceW * 0.30 };
    const foreheadR = { x: browRIn.x + faceW * 0.10, y: browRIn.y - faceW * 0.30 };

    const lwScale = Math.max(0.75, Math.min(1.4, faceW / 180));
    const vessels = [
      { p0: jawLowL, cp: lerpPt(jawL, mouthL, 0.55), p2: mouthL, speed: 0.72, phase: 0.0, width: 1.6 * lwScale, color: 'rgba(244, 63, 94, 0.62)' },
      { p0: mouthL, cp: lerpPt(pts[1], noseL, 0.72), p2: noseL, speed: 0.72, phase: 0.35, width: 1.35 * lwScale, color: 'rgba(244, 63, 94, 0.58)' },
      { p0: noseL, cp: lerpPt(pts[39], noseBridge, 0.4), p2: noseBridge, speed: 0.68, phase: 0.65, width: 1.15 * lwScale, color: 'rgba(251, 113, 133, 0.54)' },
      { p0: jawLowR, cp: lerpPt(jawR, mouthR, 0.55), p2: mouthR, speed: 0.72, phase: 0.1, width: 1.6 * lwScale, color: 'rgba(244, 63, 94, 0.62)' },
      { p0: mouthR, cp: lerpPt(pts[15], noseR, 0.72), p2: noseR, speed: 0.72, phase: 0.45, width: 1.35 * lwScale, color: 'rgba(244, 63, 94, 0.58)' },
      { p0: noseR, cp: lerpPt(pts[42], noseBridge, 0.4), p2: noseBridge, speed: 0.68, phase: 0.75, width: 1.15 * lwScale, color: 'rgba(251, 113, 133, 0.54)' },
      { p0: pts[0], cp: lerpPt(browLOut, templeL, 0.5), p2: foreheadL, speed: 0.62, phase: 0.2, width: 1.2 * lwScale, color: 'rgba(239, 68, 68, 0.50)' },
      { p0: pts[16], cp: lerpPt(browROut, templeR, 0.5), p2: foreheadR, speed: 0.62, phase: 0.55, width: 1.2 * lwScale, color: 'rgba(239, 68, 68, 0.50)' },
      { p0: pts[1], cp: lerpPt(pts[2], noseTip, 0.45), p2: lerpPt(pts[36], mouthL, 0.45), speed: 0.58, phase: 0.15, width: 1.05 * lwScale, color: 'rgba(251, 113, 133, 0.48)' },
      { p0: pts[15], cp: lerpPt(pts[14], noseTip, 0.45), p2: lerpPt(pts[45], mouthR, 0.45), speed: 0.58, phase: 0.4, width: 1.05 * lwScale, color: 'rgba(251, 113, 133, 0.48)' },
      { p0: chin, cp: lerpPt(jawLowL, lipBot, 0.5), p2: mouthL, speed: 0.52, phase: 0.8, width: 1.0 * lwScale, color: 'rgba(225, 29, 72, 0.48)' },
      { p0: chin, cp: lerpPt(jawLowR, lipBot, 0.5), p2: mouthR, speed: 0.52, phase: 0.3, width: 1.0 * lwScale, color: 'rgba(225, 29, 72, 0.48)' }
    ];

    const pulse = 0.72 + Math.sin(timeSec * 5.2) * 0.28;

    ctx.save();
    ctx.lineCap = 'round';
    vessels.forEach(v => {
      ctx.strokeStyle = v.color;
      ctx.lineWidth = v.width;
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 6 * pulse;
      ctx.beginPath();
      ctx.moveTo(v.p0.x, v.p0.y);
      ctx.quadraticCurveTo(v.cp.x, v.cp.y, v.p2.x, v.p2.y);
      ctx.stroke();

      for (let k = 0; k < 2; k++) {
        const t = (timeSec * v.speed + v.phase + k * 0.5) % 1;
        const pt = sampleQuadBezier(v.p0, v.cp, v.p2, t);
        const alpha = Math.sin(t * Math.PI);
        ctx.fillStyle = `rgba(255, 115, 130, ${(0.95 * alpha).toFixed(2)})`;
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(1.3, v.width * 1.1), 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawBiometricLabOverlay(overlayCanvas, videoEl, scan, stage, resultColor, nowTs) {
    if (!overlayCanvas || !videoEl) return;

    const vw = videoEl.videoWidth || 640;
    const vh = videoEl.videoHeight || 480;
    const hudCircle = document.getElementById('faHudCircle');
    const cw = hudCircle?.clientWidth || vw;
    const ch = hudCircle?.clientHeight || vh;

    if (overlayCanvas.width !== cw || overlayCanvas.height !== ch) {
      overlayCanvas.width = cw;
      overlayCanvas.height = ch;
    }

    const ctx = overlayCanvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    if (!scan || !scan.valid || !Array.isArray(scan.landmarks) || scan.landmarks.length < 68) {
      return;
    }

    const coverScale = Math.max(cw / vw, ch / vh);
    const offsetX = (cw - vw * coverScale) / 2;
    const offsetY = (ch - vh * coverScale) / 2;
    const mapPt = (p) => ({
      x: (vw - p.x) * coverScale + offsetX,
      y: p.y * coverScale + offsetY
    });

    const timeSec = (nowTs || performance.now()) * 0.001;
    const pts = scan.landmarks.map(mapPt);
    const accent = resultColor || '#38bdf8';
    const boneBright = resultColor ? '#d1fae5' : '#e0f2fe';

    const eyeLPts = [pts[36], pts[37], pts[38], pts[39], pts[40], pts[41]];
    const eyeRPts = [pts[42], pts[43], pts[44], pts[45], pts[46], pts[47]];
    const eyeL = avgPoint(pts, [36, 37, 38, 39, 40, 41]);
    const eyeR = avgPoint(pts, [42, 43, 44, 45, 46, 47]);
    const browC = avgPoint(pts, [20, 21, 22, 23]);
    const chin = pts[8];
    const noseTip = pts[30];
    const cheekL = avgPoint(pts, [1, 2, 3, 31]);
    const cheekR = avgPoint(pts, [13, 14, 15, 35]);
    const lipC = avgPoint(pts, [51, 57, 62, 66]);
    const faceW = Math.hypot(pts[16].x - pts[0].x, pts[16].y - pts[0].y);
    const unitR = Math.max(5.5, Math.min(11, faceW * 0.052));

    if (stage >= 1) {
      drawFaceMeshWireframe(ctx, pts, accent);
    }

    if (stage >= 2 && eyeL && eyeR && chin && browC) {
      const midX = (eyeL.x + eyeR.x) / 2;
      const midY = (eyeL.y + eyeR.y) / 2;
      const eyeToChin = Math.hypot(chin.x - midX, chin.y - midY);
      const angle = Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x);

      const rawYaw = getMirroredYawOffset(scan.landmarks);
      const YAW_START = 0.075;
      const YAW_FULL  = 0.205;
      const absYaw = Math.abs(rawYaw);
      const targetBlend = absYaw <= YAW_START
        ? 0
        : Math.min(1, (absYaw - YAW_START) / (YAW_FULL - YAW_START));

      xraySideBlend += (targetBlend - xraySideBlend) * 0.16;
      if (absYaw > 0.045) xraySideDir = rawYaw >= 0 ? 1 : -1;

      const baseFilter = resultColor === '#34d399'
        ? 'brightness(1.12) contrast(1.22) saturate(1.15)'
        : (resultColor === '#fb7185'
          ? 'brightness(1.02) contrast(1.2) saturate(0.7)'
          : 'brightness(1.08) contrast(1.26)');
      const maxAlpha = stage >= 3 ? 0.58 : 0.36;

      if (xrayFrontReady && xraySideBlend < 0.98) {
        const srcW = xrayFrontImg.naturalWidth || 1024;
        const srcH = (xrayFrontImg.naturalHeight || 1024) * XRAY_CAL.frontCropY;

        const rawH = eyeToChin * XRAY_CAL.frontHScale;
        const rawW = faceW * XRAY_CAL.frontWScale;
        const clampedW = Math.max(
          rawH * XRAY_CAL.frontMinAspect,
          Math.min(rawH * XRAY_CAL.frontMaxAspect, rawW)
        );

        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(angle);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = maxAlpha * (1 - xraySideBlend);
        ctx.filter = baseFilter;
        ctx.drawImage(
          xrayFrontImg,
          0, 0, srcW, srcH,
          -clampedW / 2, -rawH * XRAY_CAL.frontEyeY, clampedW, rawH
        );
        ctx.restore();
      }

      if (xraySideReady && xraySideBlend > 0.02) {
        const srcW = xraySideImg.naturalWidth || 1024;
        const srcH = (xraySideImg.naturalHeight || 1024) * XRAY_CAL.sideCropY;

        const stableRef = Math.max(faceW, eyeToChin * 0.95);
        const perspX = 0.78 + 0.22 * xraySideBlend;
        const sw = stableRef * XRAY_CAL.sideWScale * perspX;
        const sh = eyeToChin * XRAY_CAL.sideHScale;
        const dynamicEyeX = XRAY_CAL.sideEyeX - (1 - xraySideBlend) * 0.08;

        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(angle * 0.85);
        if (xraySideDir < 0) ctx.scale(-1, 1);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = maxAlpha * xraySideBlend;
        ctx.filter = baseFilter;
        ctx.drawImage(
          xraySideImg,
          0, 0, srcW, srcH,
          -sw * dynamicEyeX, -sh * XRAY_CAL.sideEyeY, sw, sh
        );
        ctx.restore();
      }
    }

    if (stage >= 2) {
      drawVascularBloodFlowXray(ctx, pts, timeSec, faceW);
    }

    if (stage >= 1) {
      if (eyeL) drawEyeballAndCorneaXray(ctx, { x: eyeL.x, y: eyeL.y + XRAY_CAL.eyeOffsetY }, eyeLPts, accent, timeSec);
      if (eyeR) drawEyeballAndCorneaXray(ctx, { x: eyeR.x, y: eyeR.y + XRAY_CAL.eyeOffsetY }, eyeRPts, accent, timeSec);
    }

    if (stage >= 1) {
      drawPolyline(ctx, pts, [17, 18, 19, 20, 21], accent, 1.25);
      drawPolyline(ctx, pts, [22, 23, 24, 25, 26], accent, 1.25);
      if (browC) drawTargetReticle(ctx, browC.x, browC.y - unitR * 0.5, unitR * 0.85, boneBright, 'BROW');
    }
    if (stage >= 2) {
      if (noseTip) drawTargetReticle(ctx, noseTip.x, noseTip.y + XRAY_CAL.noseOffsetY, unitR, accent, 'NOSE');
      if (cheekL) drawTargetReticle(ctx, cheekL.x, cheekL.y, unitR * 0.9, boneBright, 'CHEEK-L');
      if (cheekR) drawTargetReticle(ctx, cheekR.x, cheekR.y, unitR * 0.9, boneBright, 'CHEEK-R');
    }
    if (stage >= 3 && lipC) {
      drawTargetReticle(ctx, lipC.x, lipC.y + XRAY_CAL.lipOffsetY, unitR * 1.15, accent, 'LIPS');
    }

    ctx.save();
    ctx.fillStyle = boneBright;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 5;
    const dotR = Math.max(1.0, Math.min(1.6, faceW * 0.007));
    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function stopFaceAuthCamera() {
    scanLoopRunning = false;
    stopFaceScanAudio();
    stopHeartbeatAudio();
    destroyGeoLockMaps();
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
        faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);

      modelsReady = true;
      return true;
    })();

    return loadingPromise;
  };

  window.verifyHumanFaceAndExtractDescriptor = async function (mediaEl) {
    await window.initQmapsFaceModels();

    const detections = await faceapi
      .detectAllFaces(mediaEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 }))
      .withFaceLandmarks()
      .withAgeAndGender()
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
      age: typeof detections[0].age === 'number' ? Math.round(detections[0].age) : null,
      gender: detections[0].gender || null,
      genderProbability: typeof detections[0].genderProbability === 'number'
        ? Math.round(detections[0].genderProbability * 100)
        : 0,
      descriptorArr: descriptorArray,
      descriptorJson: JSON.stringify(descriptorArray)
    };
  };

  window.fetchAllUsersWithFaceFromSheet = async function () {
    try {
      const d1Res = await fetch(`${D1_API_BASE}/org-structure`, { cache: 'no-store' });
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
    try {
      const res = await fetch(`${D1_API_BASE}/users/${encodeURIComponent(cleanNik)}`, {
        cache: 'no-store'
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json && json.success && json.user) {
        const u = json.user;
        sessionUserRegion = u.region || 'ID-CENTER';
        return {
          amo: u.amo || '',
          wh: u.wh || '',
          position: u.position || '',
          region: u.region || '',
          nik: String(u.nik || '').trim(),
          name: u.name || u.region || '',
          unit: u.unit || 'MOTOR',
          profileUrl: u.profileUrl || '',
          whatsapp: u.whatsapp || '-',
          face_descriptor: u.face_descriptor || ''
        };
      }
    } catch (_) {}
    return null;
  };

  // =========================================================================
  // 4A. MODAL REGISTRASI WAJAH PERTAMA KALI
  // =========================================================================
  window.openFirstTimeFaceEnrollmentModal = async function (userRecord, onEnrolledSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    resetBiometricAnalytics();
    sessionUserRegion = userRecord.region || 'ID-CENTER';
    startFaceScanAudio();
    speakBotVoice('Micro scanning system initialized. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950 font-sans overflow-hidden">
        ${getGeoFullscreenBgHtml()}
        <canvas id="faFullScreenDataCanvas"></canvas>
        ${getSideTelemetryHtml(false)}

        <div class="qmaps-face-modal-card text-white">
          <div class="qmaps-chrome-header px-5 py-2.5 flex items-center justify-between shrink-0">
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
            <div class="qmaps-scanner-row">
              <div id="faHudCircle" class="qmaps-hud-circle qmaps-hud-circle-enroll qmaps-hud-ring-active">
                <div id="faZoomStage" class="qmaps-zoom-stage">
                  <video id="faVideoEl" autoplay playsinline muted class="qmaps-video-normal w-full h-full object-cover scale-x-[-1]"></video>
                  <canvas id="faOverlayCanvas" class="pointer-events-none absolute inset-0 w-full h-full z-20"></canvas>
                </div>
                <canvas id="faCanvasEl" class="hidden w-full h-full object-cover"></canvas>
                <div class="qmaps-scan-grid pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-scanlines pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-reactor-ring-1"></div>
                <div class="qmaps-reactor-ring-2"></div>
                <div class="qmaps-reactor-ring-3"></div>
                <div id="faLaserBeam" class="qmaps-laser-beam"></div>
                <div id="faDirectionCue" class="qmaps-direction-cue">
                  <span id="faDirectionArrow" class="cue-arrow">◉</span>
                  <span id="faDirectionLabel" class="cue-text">HADAP LURUS</span>
                </div>
              </div>

              <div id="faStatusEl" class="qmaps-camera-status text-amber-200 px-3 max-w-2xl">
                WAITING FOR FACE DETECTION...
              </div>

              <button type="button" id="faEnrollCaptureBtn" class="w-full max-w-sm py-2 px-6 rounded-xl bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-widest shadow-[0_0_24px_rgba(56,189,248,0.5)] cursor-pointer shrink-0">
                📸 SCAN &amp; DAFTARKAN WAJAH
              </button>

              ${getHeartVitalsPanelHtml()}
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    startFullScreenDataEngine(userRecord.nik);
    scheduleGeoLockMaps(550);

    const videoEl = document.getElementById('faVideoEl');
    const overlayCanvas = document.getElementById('faOverlayCanvas');
    const canvasEl = document.getElementById('faCanvasEl');
    const statusEl = document.getElementById('faStatusEl');
    const captureBtn = document.getElementById('faEnrollCaptureBtn');
    const hudCircle = document.getElementById('faHudCircle');

    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();
    } catch (err) {
      stopFaceScanAudio();
      stopHeartbeatAudio();
      playBiometricSfx('denied');
      speakBotVoice('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Izinkan akses kamera');
      captureBtn.disabled = true;
      return;
    }

    scanLoopRunning = true;
    startHeartbeatAudio();
    const previewLoop = async () => {
      if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;
      try {
        const previewScan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (previewScan.valid) {
          isFaceCurrentlyVisible = true;
          latestFaceScan = previewScan;
          currentScanStage = 3;
          currentResultColor = null;
          setHeartPanelVisibility(true);
          updateAutoZoomTarget(previewScan, videoEl);
          const distHint = updateGeometricBiometrics(previewScan, videoEl);
          analyzeFrameOptics(videoEl, previewScan);
          sampleRppgGreenSignal(videoEl, previewScan);
          updateAgeGenderUI(previewScan);
          updateFatigueDetection(previewScan);
          pushTerminalLog('topo', '68-POINT TOPOLOGY LOCKED', 'ok');

          videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
          setCameraDirectionCue('HIDE');
          setTelemetryChip('faChipBrow', 'is-locked', 'BROW: LOCKED');
          setTelemetryChip('faChipEyes', 'is-locked', 'EYES: LOCKED');
          setTelemetryChip('faChipNose', 'is-locked', 'NOSE: LOCKED');
          setTelemetryChip('faChipCheek', 'is-locked', 'CHEEKBONE: LOCKED');
          setTelemetryChip('faChipLips', 'is-locked', 'LIPS: LOCKED');
          setTelemetryChip('faChipXray', 'is-locked', 'X-RAY: LIVE');
          setTelemetryChip('faChipVasc', 'is-locked', 'VASCULAR: FLOWING');
          if (!captureBtn.disabled) {
            statusEl.textContent = distHint
              ? `${distHint} (~${currentDistanceCm} CM)`
              : `FACE LOCKED // ${currentBpm} BPM • ${currentFatigueStatus} — CLICK TO ENROLL`;
          }
        } else {
          isFaceCurrentlyVisible = false;
          latestFaceScan = null;
          currentScanStage = 0;
          currentResultColor = null;
          setHeartPanelVisibility(false);
          updateAutoZoomTarget(null, videoEl);
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          drawBiometricLabOverlay(overlayCanvas, videoEl, null, 0, null);
          setCameraDirectionCue('STRAIGHT');
          resetTelemetryChips();
        }
      } catch (_) {}
      if (scanLoopRunning) setTimeout(previewLoop, 150);
    };
    setTimeout(previewLoop, 120);

    captureBtn.addEventListener('click', async () => {
      scanLoopRunning = false;
      stopHeartbeatAudio();
      captureBtn.disabled = true;
      captureBtn.textContent = '⏳ EXECUTING X-RAY MICRO SCAN...';
      playBiometricSfx('tick');
      videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
      statusEl.textContent = 'CAPTURING CRANIAL BONE, CORNEA & VASCULAR VECTORS...';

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
          currentScanStage = 0;
          currentResultColor = null;
          setHeartPanelVisibility(false);
          updateAutoZoomTarget(null, videoEl);
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          playBiometricSfx('denied');
          speakBotVoice('Scan failed. Please adjust your position and try again.');
          resetTelemetryChips();
          setTelemetryChip('faChipXray', 'is-fail', 'X-RAY: FAILED');
          setCameraDirectionCue('STRAIGHT');
          if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-rose-500';
          statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
          statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
          captureBtn.disabled = false;
          captureBtn.textContent = '📸 COBA DAFTARKAN ULANG';
          scanLoopRunning = true;
          startHeartbeatAudio();
          setTimeout(previewLoop, 150);
          return;
        }

        isFaceCurrentlyVisible = true;
        latestFaceScan = scan;
        currentScanStage = 3;
        currentResultColor = '#34d399';
        setHeartPanelVisibility(true);
        updateAutoZoomTarget(scan, videoEl);
        updateGeometricBiometrics(scan, videoEl);
        updateAgeGenderUI(scan);
        pushTerminalLog('d1', 'ENCRYPTED D1 HANDSHAKE', 'ok');
        setCameraDirectionCue('HIDE');
        setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
        setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
        setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
        setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');
        setTelemetryChip('faChipLips', 'is-ok', 'LIPS: OK');
        setTelemetryChip('faChipXray', 'is-ok', 'X-RAY: LOCKED');
        setTelemetryChip('faChipVasc', 'is-ok', 'VASCULAR: OK');

        const photoBase64 = canvasEl.toDataURL('image/jpeg', 0.85);
        stopFaceScanAudio();
        playBiometricSfx('granted');
        if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-emerald-400 shadow-[0_0_52px_rgba(16,185,129,0.85)]';
        statusEl.className = 'qmaps-camera-status text-emerald-300 font-extrabold px-3 max-w-2xl';
        statusEl.textContent = 'ACCESS GRANTED // CRANIAL BONE & LANDMARKS ENROLLED';

        const voicePromise = speakBotVoice(
          'Your credentials have been verified. Access granted.'
        );

        const savePromise = fetch(`${D1_API_BASE}/users/face`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${ADMIN_AUTH_TOKEN}`
          },
          body: JSON.stringify({
            nik: userRecord.nik,
            face_descriptor: scan.descriptorJson,
            profileUrl: userRecord.profileUrl || null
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
        currentScanStage = 0;
        currentResultColor = null;
        setHeartPanelVisibility(false);
        updateAutoZoomTarget(null, videoEl);
        videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
        playBiometricSfx('denied');
        speakBotVoice('Scan failed. Please adjust your position and try again.');
        statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
        statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
        captureBtn.disabled = false;
        captureBtn.textContent = '📸 COBA LAGI';
        scanLoopRunning = true;
        startHeartbeatAudio();
      }
    });
  };

  // =========================================================================
  // 4B. MODAL VERIFIKASI & LOGIN WAJAH
  // =========================================================================
  window.openQmapsFaceLoginModal = async function (optionalNik, onMatchedSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    resetBiometricAnalytics();
    const targetNik = String(optionalNik || '').trim();

    startFaceScanAudio();
    speakBotVoice('Micro scanning system initialized. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950 font-sans overflow-hidden">
        ${getGeoFullscreenBgHtml()}
        <canvas id="faFullScreenDataCanvas"></canvas>
        ${getSideTelemetryHtml(true)}

        <div class="qmaps-face-modal-card text-white">
          <div class="qmaps-chrome-header px-5 py-2.5 flex items-center justify-between shrink-0">
            <div class="flex items-center gap-3">
              <div class="w-3 h-3 rounded-full bg-sky-400 animate-ping"></div>
              <div>
                <div class="text-sm sm:text-base font-black tracking-[0.22em] uppercase text-slate-100 font-mono">MICRO SCANNING SYSTEM</div>
                <div class="text-[11px] text-sky-300 font-mono">${targetNik ? 'CHROMIUM X-RAY // TARGET NIK: ' + targetNik + ' (MIN 80%)' : 'CHROMIUM REACTOR & X-RAY SCANNER (MIN 80%)'}</div>
              </div>
            </div>
            <button type="button" onclick="closeQmapsFaceAuthModal()" class="w-9 h-9 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer">✕</button>
          </div>

          <div class="qmaps-face-modal-body">
            <div id="faLivenessBanner" class="qmaps-liveness-banner" style="visibility:hidden;">
              ANTI-SPOOF CHECK // STANDBY
            </div>

            <div class="qmaps-scanner-row">
              <div id="faHudCircle" class="qmaps-hud-circle qmaps-hud-ring-active">
                <div id="faZoomStage" class="qmaps-zoom-stage">
                  <video id="faVideoEl" autoplay playsinline muted class="qmaps-video-normal w-full h-full object-cover scale-x-[-1]"></video>
                  <canvas id="faOverlayCanvas" class="pointer-events-none absolute inset-0 w-full h-full z-20"></canvas>
                </div>
                <div class="qmaps-scan-grid pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-scanlines pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-reactor-ring-1"></div>
                <div class="qmaps-reactor-ring-2"></div>
                <div class="qmaps-reactor-ring-3"></div>
                <div id="faLaserBeam" class="qmaps-laser-beam"></div>
                <div id="faDirectionCue" class="qmaps-direction-cue">
                  <span id="faDirectionArrow" class="cue-arrow">◉</span>
                  <span id="faDirectionLabel" class="cue-text">HADAP LURUS</span>
                </div>
              </div>

              <div id="faStatusEl" class="qmaps-camera-status px-3 max-w-2xl">
                WAITING FOR FACE DETECTION...
              </div>

              ${getHeartVitalsPanelHtml()}
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    startFullScreenDataEngine(targetNik);
    scheduleGeoLockMaps(550);

    const statusEl = document.getElementById('faStatusEl');
    const livenessBanner = document.getElementById('faLivenessBanner');
    const videoEl = document.getElementById('faVideoEl');
    const overlayCanvas = document.getElementById('faOverlayCanvas');
    const hudCircle = document.getElementById('faHudCircle');
    const laserBeam = document.getElementById('faLaserBeam');

    try {
      let candidates = [];
      if (targetNik) {
        const single = await window.fetchUserFaceRecordByNik(targetNik);
        candidates = single ? [single] : [];
      } else {
        const allUsers = await window.fetchAllUsersWithFaceFromSheet();
        candidates = allUsers.filter(u => u.face_descriptor && u.face_descriptor.length > 50);
      }

      if (targetNik && candidates.length === 0) {
        stopFaceScanAudio();
        stopHeartbeatAudio();
        playBiometricSfx('denied');
        speakBotVoice('Face not recognized. Access denied.');
        statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
        statusEl.textContent = 'Face not recognized. Access denied.';
        return;
      }

      if (targetNik && (!candidates[0].face_descriptor || candidates[0].face_descriptor.length < 50)) {
        stopFaceAuthCamera();
        window.openFirstTimeFaceEnrollmentModal(candidates[0], onMatchedSuccess);
        return;
      }

      if (candidates.length === 0) {
        stopFaceScanAudio();
        stopHeartbeatAudio();
        playBiometricSfx('denied');
        speakBotVoice('Face not recognized. Access denied.');
        statusEl.className = 'qmaps-camera-status text-amber-300 px-3 max-w-2xl';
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
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();

      pushTerminalLog('d1', 'ENCRYPTED D1 HANDSHAKE', 'ok');

      const challenges = createRandomLivenessChallenges();
      let challengeIdx = 0;
      let baselineYaw = null;
      let livenessPassed = false;
      let lastSpokenStep = -1;

      scanLoopRunning = true;
      startHeartbeatAudio();
      let scanStage = 0;
      let matchedUser = null;
      let detectedAnyHumanFace = false;
      let emptyFrames = 0;

      const failScan = (msg, voiceMsg) => {
        scanLoopRunning = false;
        stopFaceScanAudio();
        stopHeartbeatAudio();
        setCameraDirectionCue('HIDE');
        setHeartPanelVisibility(false);
        playBiometricSfx('denied');
        pushTerminalLog('fail', 'BIOMETRIC VERIFICATION DENIED', 'err');
        if (laserBeam) laserBeam.style.display = 'none';
        if (hudCircle) {
          hudCircle.className = 'qmaps-hud-circle border-4 border-rose-500 shadow-[0_0_58px_rgba(239,68,68,0.85)]';
        }
        if (livenessBanner) {
          livenessBanner.style.visibility = 'visible';
          livenessBanner.className = 'qmaps-liveness-banner is-fail';
          livenessBanner.textContent = msg;
        }
        setTelemetryChip('faChipLive', 'is-fail', 'LIVENESS: FAIL');
        setTelemetryChip('faChipXray', 'is-fail', 'X-RAY: DENIED');
        statusEl.className = 'qmaps-camera-status text-rose-400 font-extrabold px-3 max-w-2xl';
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
          setHeartPanelVisibility(true);
          updateAutoZoomTarget(scan, videoEl);
          const distHint = updateGeometricBiometrics(scan, videoEl);
          analyzeFrameOptics(videoEl, scan);
          sampleRppgGreenSignal(videoEl, scan);
          updateAgeGenderUI(scan);
          updateFatigueDetection(scan);

          scanStage = Math.min(3, scanStage + 1);
          currentScanStage = scanStage;
          currentResultColor = null;

          if (scanStage === 1) {
            setTelemetryChip('faChipBrow', 'is-locked', 'BROW: LOCKED');
            setTelemetryChip('faChipEyes', 'is-locked', 'EYES: CORNEA LOCK');
            pushTerminalLog('topo', '68-POINT TOPOLOGY LOCKED', 'ok');
            playBiometricSfx('lock');
          } else if (scanStage === 2) {
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            setTelemetryChip('faChipNose', 'is-locked', 'NOSE: LOCKED');
            setTelemetryChip('faChipCheek', 'is-locked', 'CHEEKBONE: LOCKED');
            setTelemetryChip('faChipVasc', 'is-locked', 'VASCULAR: FLOWING');
            pushTerminalLog('mesh', '3D WIREFRAME & rPPG PULSE ACTIVE', 'ok');
            playBiometricSfx('lock');
          } else {
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            setTelemetryChip('faChipLips', 'is-locked', 'LIPS: LOCKED');
            setTelemetryChip('faChipXray', 'is-locked', 'X-RAY: PENETRATING');
            setTelemetryChip('faChipVasc', 'is-locked', 'VASCULAR: FLOWING');
          }

          let bestMatch = null;
          let bestDist = 999;
          for (const item of parsedCandidates) {
            const dist = faceapi.euclideanDistance(scan.descriptorArr, item.descriptor);
            if (dist < bestDist) {
              bestDist = dist;
              bestMatch = item.user;
            }
          }

          const similarityPct = computeSimilarityPercent(bestDist);
          currentSimilarityPct = similarityPct;

          if (bestMatch && similarityPct >= MIN_SIMILARITY_PERCENT) {
            matchedUser = bestMatch;
            setTelemetryChip('faChipMatch', 'is-ok', `MATCH: ${similarityPct.toFixed(1)}%`);
          } else {
            matchedUser = null;
            setTelemetryChip('faChipMatch', 'is-fail', `MATCH: ${similarityPct.toFixed(1)}%`);
          }

          if (matchedUser && scanStage >= 2 && !livenessPassed) {
            const activeChallenge = challenges[challengeIdx];
            if (baselineYaw === null) {
              baselineYaw = getMirroredYawOffset(scan.landmarks);
            }

            if (lastSpokenStep !== challengeIdx) {
              lastSpokenStep = challengeIdx;
              speakBotVoice(activeChallenge.voice, { interrupt: true });
            }

            if (livenessBanner) {
              livenessBanner.style.visibility = 'visible';
              livenessBanner.className = 'qmaps-liveness-banner';
              livenessBanner.textContent = `${activeChallenge.label} (${similarityPct.toFixed(1)}%)`;
            }
            setCameraDirectionCue(activeChallenge.id);
            statusEl.textContent = distHint
              ? `${distHint} (~${currentDistanceCm} CM) // ${activeChallenge.label}`
              : `SIMILARITY ${similarityPct.toFixed(1)}% [MIN ${MIN_SIMILARITY_PERCENT}%] // ${currentBpm} BPM • ${currentFatigueStatus}`;

            const mouthRatio = getMouthOpenRatio(scan.landmarks);
            const yaw = getMirroredYawOffset(scan.landmarks);
            const yawDelta = yaw - baselineYaw;

            let stepCompleted = false;
            if (activeChallenge.id === 'MOUTH') {
              if (mouthRatio > 0.28) stepCompleted = true;
            } else if (activeChallenge.id === 'TURN_LEFT') {
              if (yawDelta < -0.075) stepCompleted = true;
            } else if (activeChallenge.id === 'TURN_RIGHT') {
              if (yawDelta > 0.075) stepCompleted = true;
            }

            if (stepCompleted) {
              playBiometricSfx('lock');
              challengeIdx++;
              baselineYaw = null;
              setTelemetryChip('faChipLive', 'is-ok', 'LIVENESS: OK');

              if (challengeIdx >= 1) {
                livenessPassed = true;
                pushTerminalLog('live', 'ANTI-SPOOF CHALLENGE PASSED', 'ok');
                setCameraDirectionCue('HIDE');
                if (livenessBanner) {
                  livenessBanner.style.visibility = 'visible';
                  livenessBanner.className = 'qmaps-liveness-banner is-ok';
                  livenessBanner.textContent = `ANTI-SPOOF PASSED // MATCH ${similarityPct.toFixed(1)}%`;
                }
              }
            }
          } else if (!matchedUser && scanStage >= 3) {
            setCameraDirectionCue('STRAIGHT');
            if (livenessBanner) {
              livenessBanner.style.visibility = 'visible';
              livenessBanner.className = 'qmaps-liveness-banner is-fail';
              livenessBanner.textContent = `MATCH ${similarityPct.toFixed(1)}% < ${MIN_SIMILARITY_PERCENT}% // CHECKING...`;
            }
            statusEl.textContent = distHint
              ? `${distHint} (~${currentDistanceCm} CM) — MATCH ${similarityPct.toFixed(1)}%`
              : `KEMIRIPAN ${similarityPct.toFixed(1)}% — MINIMUM VALID ${MIN_SIMILARITY_PERCENT}%`;
            emptyFrames++;
            if (emptyFrames >= 12) {
              currentResultColor = '#fb7185';
              drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#fb7185');
              failScan(`ACCESS DENIED // MATCH ${similarityPct.toFixed(1)}% (MIN ${MIN_SIMILARITY_PERCENT}%)`, 'Face not recognized. Access denied.');
              return;
            }
          }

          if (matchedUser && livenessPassed && scanStage >= 3) {
            scanLoopRunning = false;
            stopFaceScanAudio();
            stopHeartbeatAudio();
            setCameraDirectionCue('HIDE');
            currentResultColor = '#34d399';
            videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
            drawBiometricLabOverlay(overlayCanvas, videoEl, scan, 3, '#34d399');

            pushTerminalLog('auth', `CLEARANCE VERIFIED (${similarityPct.toFixed(1)}%)`, 'ok');
            setTelemetryChip('faChipMatch', 'is-ok', `MATCH: ${similarityPct.toFixed(1)}%`);
            setTelemetryChip('faChipBrow', 'is-ok', 'BROW: OK');
            setTelemetryChip('faChipEyes', 'is-ok', 'EYES: OK');
            setTelemetryChip('faChipNose', 'is-ok', 'NOSE: OK');
            setTelemetryChip('faChipCheek', 'is-ok', 'CHEEKBONE: OK');
            setTelemetryChip('faChipLips', 'is-ok', 'LIPS: OK');
            setTelemetryChip('faChipXray', 'is-ok', 'X-RAY: MATCH');
            setTelemetryChip('faChipVasc', 'is-ok', 'VASCULAR: OK');
            setTelemetryChip('faChipLive', 'is-ok', 'LIVENESS: OK');

            playBiometricSfx('granted');
            if (laserBeam) laserBeam.style.display = 'none';
            if (hudCircle) {
              hudCircle.className = 'qmaps-hud-circle border-4 border-emerald-400 shadow-[0_0_58px_rgba(16,185,129,0.85)]';
            }
            statusEl.className = 'qmaps-camera-status text-emerald-400 font-extrabold px-3 max-w-2xl';
            statusEl.textContent = `ACCESS GRANTED // ${similarityPct.toFixed(1)}% • ${currentBpm} BPM • ${currentFatigueStatus}`;

            await speakBotVoice('Your credentials have been verified. Access granted.');

            stopFaceAuthCamera();
            if (typeof onMatchedSuccess === 'function') onMatchedSuccess(matchedUser);
            return;
          }
        } else {
          isFaceCurrentlyVisible = false;
          latestFaceScan = null;
          currentScanStage = 0;
          currentResultColor = null;
          setHeartPanelVisibility(false);
          updateAutoZoomTarget(null, videoEl);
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

        setTimeout(runScan, 120);
      };

      setTimeout(runScan, 100);
    } catch (err) {
      stopFaceScanAudio();
      stopHeartbeatAudio();
      isFaceCurrentlyVisible = false;
      setHeartPanelVisibility(false);
      updateAutoZoomTarget(null, videoEl);
      setCameraDirectionCue('HIDE');
      playBiometricSfx('denied');
      speakBotVoice('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
      statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
    }
  };
})();
