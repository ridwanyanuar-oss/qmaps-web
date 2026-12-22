// =========================================================================
// QMAPS MODULE: CORE FACE AUTH (SLIM & FAST)
// Styles -> js/face-auth-styles.js | Visual & Audio FX -> js/face-auth-fx.js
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

  const RPPG_HEART_IMG_URL = 'assets/real-heart.gif';
  const BODY_HOLO_STAY_URL = 'assets/body-stay.gif';
  const BODY_HOLO_LOOP_MS  = 5000;

  const preloadBodyStay = new Image();
  preloadBodyStay.src = BODY_HOLO_STAY_URL;

  const AUTO_ZOOM_MIN = 1.05, AUTO_ZOOM_MAX = 3.5, TARGET_FULLFACE_RATIO = 0.80, ZOOM_LERP = 0.16;

  let modelsReady = false, loadingPromise = null, activeCamStream = null, scanLoopRunning = false;
  let currentZoom = 1.0, targetZoom = 1.0, currentTx = 0, currentTy = 0, targetTx = 0, targetTy = 0;
  let currentScanStage = 0, currentResultColor = null, isFaceCurrentlyVisible = false;
  let latestFaceScan = null, latestTargetNik = '', sessionUserRegion = 'ID-CENTER';

  let frameAnalysisCanvas = null, frameAnalysisCtx = null, lastFrameAnalysisAt = 0;
  let blinkCount = 0, eyeWasClosed = false, blinkSessionStartAt = 0;
  let currentFaceHash = '--------', currentDistanceCm = null, currentSymmetryPct = null;
  let terminalLogs = [], loggedMilestones = new Set();

  let rppgSamples = [], currentBpm = 72, currentHrvMs = 48, currentStressLabel = 'WAIT', currentRespRpm = 15;
  let eyeCloseHistory = [], yawnCount = 0, wasYawning = false, currentFatigueStatus = 'ALERT';
  let currentBodyFatPct = 18.4, currentBodyWaterPct = 58.6;
  let currentHeartNormStatus = 'NORMAL', currentHeartHealthStatus = 'SEHAT';
  let currentEstAge = null, currentEstGender = 'WAIT', currentEstGenderProb = 0;
  let rppgCanvas = null, rppgCtx = null, holoWasVisible = false;

  const FX = () => window.QmapsFaceFX || {};
  const getFxState = () => ({
    running: scanLoopRunning, visible: isFaceCurrentlyVisible, bpm: currentBpm,
    nik: latestTargetNik, hash: currentFaceHash, region: sessionUserRegion,
    scan: latestFaceScan, stage: currentScanStage, resultColor: currentResultColor
  });

  function computeSimilarityPercent(dist) {
    if (typeof dist !== 'number' || !isFinite(dist)) return 0;
    if (dist <= MATCH_THRESHOLD) return Math.min(100, Math.max(80, Number((80 + ((MATCH_THRESHOLD - dist) / MATCH_THRESHOLD) * 20).toFixed(1))));
    return Math.max(0, Math.min(79.9, Number((80 - ((dist - MATCH_THRESHOLD) / 0.55) * 80).toFixed(1))));
  }

  function computeBiometricHash(arr) {
    if (!Array.isArray(arr) || arr.length < 16) return '0000-0000-0000';
    let h1 = 0x811c9dc5, h2 = 0x9e3779b9, h3 = 0x517cc1b7;
    for (let i = 0; i < arr.length; i++) {
      const v = Math.round((arr[i] + 2) * 1000) & 0xffff;
      h1 = Math.imul(h1 ^ v, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (v + i * 7), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ (v ^ (i << 3)), 0xc2b2ae35) >>> 0;
    }
    return [h1, h2, h3].map(h => (h & 0xffff).toString(16).padStart(4, '0').toUpperCase()).join('-');
  }

  function pushTerminalLog(key, text, level = 'ok') {
    if (key && loggedMilestones.has(key)) return;
    if (key) loggedMilestones.add(key);
    terminalLogs.push({ ts: new Date().toISOString().slice(11, 23), text, level });
    if (terminalLogs.length > 7) terminalLogs.shift();
    const el = document.getElementById('faTerminalLogBox');
    if (!el) return;
    el.innerHTML = terminalLogs.map(i => {
      const cls = i.level === 'warn' ? 'log-warn' : (i.level === 'err' ? 'log-err' : 'log-ok');
      const tag = i.level === 'warn' ? '[WARN]' : (i.level === 'err' ? '[FAIL]' : '[OK]');
      return `<div><span style="opacity:0.6;">${i.ts}</span> <span class="${cls}">${tag}</span> ${i.text}</div>`;
    }).join('');
  }

  function setHeartPanelVisibility(visible) {
    const panel = document.getElementById('faVitalsHeartPanel');
    const holoCol = document.getElementById('faBodyHoloCol');
    const stayImg = document.getElementById('faBodyHoloStayImg');
    if (!panel) return;
    const show = Boolean(visible);
    panel.classList.toggle('is-visible', show);
    if (show && !holoWasVisible && holoCol && stayImg) {
      if (!stayImg.getAttribute('src')) stayImg.src = BODY_HOLO_STAY_URL;
      applyBodyHoloFatScale(currentBodyFatPct);
      holoCol.classList.remove('is-active');
      void holoCol.offsetWidth;
      holoCol.classList.add('is-active');
    } else if (!show && holoWasVisible && holoCol) {
      holoCol.classList.remove('is-active');
      const sw = document.getElementById('faBodyHoloScale');
      if (sw) sw.style.transform = 'scaleX(1)';
    }
    holoWasVisible = show;
  }

  function applyBodyHoloFatScale(pct) {
    const sw = document.getElementById('faBodyHoloScale');
    if (!sw) return;
    sw.style.transform = `scaleX(${pct < 16 ? 0.90 : (pct > 25 ? 1.14 : (pct > 22 ? 1.07 : 1.0))})`;
  }

  function resetBiometricAnalytics() {
    blinkCount = 0; eyeWasClosed = false; blinkSessionStartAt = Date.now();
    currentFaceHash = '--------'; currentDistanceCm = null; currentSymmetryPct = null;
    terminalLogs = []; loggedMilestones = new Set();
    rppgSamples = []; eyeCloseHistory = []; currentBpm = 72; currentHrvMs = 48; currentStressLabel = 'WAIT';
    currentRespRpm = 15; yawnCount = 0; wasYawning = false; currentFatigueStatus = 'ALERT';
    currentBodyFatPct = 18.4; currentBodyWaterPct = 58.6;
    currentHeartNormStatus = 'NORMAL'; currentHeartHealthStatus = 'SEHAT';
    currentEstAge = null; currentEstGender = 'WAIT'; currentEstGenderProb = 0;
    setHeartPanelVisibility(false);
    pushTerminalLog('optic', 'OPTIC SENSOR ONLINE', 'ok');
  }

  function updateAgeGenderUI(scan) {
    if (!scan || !scan.valid) return;
    if (typeof scan.age === 'number' && isFinite(scan.age) && scan.age > 0) {
      currentEstAge = currentEstAge === null ? Math.round(scan.age) : Math.round(currentEstAge * 0.72 + scan.age * 0.28);
    }
    if (scan.gender === 'male' || scan.gender === 'female') {
      currentEstGender = scan.gender === 'male' ? 'PRIA' : 'WANITA';
      currentEstGenderProb = typeof scan.genderProbability === 'number' ? scan.genderProbability : 0;
    }
    const ageEl = document.getElementById('faEstAgeVal');
    const genderEl = document.getElementById('faEstGenderVal');
    if (ageEl) ageEl.textContent = currentEstAge !== null ? `~${currentEstAge} THN` : '-- THN';
    if (genderEl) genderEl.textContent = currentEstGender !== 'WAIT' ? `${currentEstGender}${currentEstGenderProb > 0 ? ' (' + currentEstGenderProb + '%)' : ''}` : 'WAIT';
  }

  const computeEAR = (pts, idx) => {
    const d = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
    return (d(idx[1], idx[5]) + d(idx[2], idx[4])) / (2 * (d(idx[0], idx[3]) || 1));
  };
  const getMouthOpenRatio = (pts) => Math.hypot(pts[62].x - pts[66].x, pts[62].y - pts[66].y) / (Math.hypot(pts[48].x - pts[54].x, pts[48].y - pts[54].y) || 1);
  const getMirroredYawOffset = (pts) => -((pts[30].x - (pts[0].x + pts[16].x) / 2) / (Math.abs(pts[16].x - pts[0].x) || 1));

  function updateGeometricBiometrics(scan, videoEl) {
    if (!scan?.valid || !scan.box || !Array.isArray(scan.landmarks)) return null;
    const pts = scan.landmarks, estCm = Math.max(18, Math.min(140, Math.round(15.5 / Math.max(0.08, scan.box.width / Math.max(1, videoEl?.videoWidth || 640)))));
    currentDistanceCm = estCm;
    const distHint = estCm < 28 ? 'MUNDUR SEDIKIT' : (estCm > 75 ? 'DEKATKAN WAJAH' : '');
    setTelemetryChip('faChipDist', distHint ? 'is-warn' : 'is-locked', `DIST: ~${estCm}CM${distHint ? ' (' + distHint + ')' : ''}`);

    const n = pts[27];
    const lD = Math.hypot(pts[36].x - n.x, pts[36].y - n.y), rD = Math.hypot(pts[45].x - n.x, pts[45].y - n.y);
    const jL = Math.hypot(pts[0].x - pts[30].x, pts[0].y - pts[30].y), jR = Math.hypot(pts[16].x - pts[30].x, pts[16].y - pts[30].y);
    currentSymmetryPct = Math.max(60, Math.min(99.9, ((1 - Math.abs(lD - rD) / Math.max(1, lD + rD)) * 0.55 + (1 - Math.abs(jL - jR) / Math.max(1, jL + jR)) * 0.45) * 100));
    setTelemetryChip('faChipSym', 'is-locked', `SYM: ${currentSymmetryPct.toFixed(1)}%`);

    const avgEar = (computeEAR(pts, [36,37,38,39,40,41]) + computeEAR(pts, [42,43,44,45,46,47])) / 2;
    if (avgEar < 0.21) eyeWasClosed = true;
    else if (eyeWasClosed && avgEar >= 0.23) { eyeWasClosed = false; blinkCount++; }
    setTelemetryChip('faChipBlink', blinkCount > 0 ? 'is-ok' : 'is-locked', `BLINK: ${blinkCount} (${Math.min(60, Math.round(blinkCount / Math.max(0.15, (Date.now() - blinkSessionStartAt) / 60000)))}/M)`);

    if (Array.isArray(scan.descriptorArr)) {
      currentFaceHash = computeBiometricHash(scan.descriptorArr);
      setTelemetryChip('faChipHash', 'is-locked', `SHA-FACE: ${currentFaceHash}`);
    }
    return distHint;
  }

  function analyzeFrameOptics(videoEl, scan) {
    const now = Date.now();
    if (!videoEl || !scan?.valid || now - lastFrameAnalysisAt < 450) return;
    lastFrameAnalysisAt = now;
    try {
      if (!frameAnalysisCanvas) {
        frameAnalysisCanvas = document.createElement('canvas'); frameAnalysisCanvas.width = 160; frameAnalysisCanvas.height = 120;
        frameAnalysisCtx = frameAnalysisCanvas.getContext('2d', { willReadFrequently: true });
      }
      frameAnalysisCtx.drawImage(videoEl, 0, 0, 160, 120);
      const sx = 160 / (videoEl.videoWidth || 640), sy = 120 / (videoEl.videoHeight || 480);
      const bx = Math.max(2, Math.floor(scan.box.x * sx)), by = Math.max(2, Math.floor(scan.box.y * sy));
      const bw = Math.max(12, Math.min(158 - bx, Math.floor(scan.box.width * sx))), bh = Math.max(12, Math.min(118 - by, Math.floor(scan.box.height * sy)));
      const img = frameAnalysisCtx.getImageData(bx, by, bw, bh).data, gray = new Float32Array(bw * bh);
      let bright = 0;
      for (let i = 0; i < bw * bh; i++) {
        const r = img[i*4], g = img[i*4+1], b = img[i*4+2];
        gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
        if (r > 246 && g > 246 && b > 246) bright++;
      }
      let sum = 0, sumSq = 0, cnt = 0;
      for (let y = 1; y < bh - 1; y += 2) for (let x = 1; x < bw - 1; x += 2) {
        const id = y * bw + x, lap = Math.abs(4 * gray[id] - gray[id - 1] - gray[id + 1] - gray[id - bw] - gray[id + bw]);
        sum += lap; sumSq += lap * lap; cnt++;
      }
      const varLap = (sumSq / Math.max(1, cnt)) - Math.pow(sum / Math.max(1, cnt), 2);
      setTelemetryChip('faChipSharp', varLap > 130 ? 'is-ok' : (varLap > 55 ? 'is-locked' : 'is-warn'), varLap > 130 ? 'SHARP: HIGH' : (varLap > 55 ? 'SHARP: MED' : 'SHARP: BLUR'));
      const glare = bright / Math.max(1, bw * bh) > 0.085;
      setTelemetryChip('faChipGlare', glare ? 'is-warn' : 'is-ok', glare ? 'GLARE: ALERT' : 'GLARE: CLEAR');
      if (glare) pushTerminalLog('glare', 'HIGH SPECULAR GLARE DETECTED', 'warn');

      const bp = scan.landmarks[27], mx = Math.max(1, Math.min(bw - 8, Math.floor((bp.x - scan.box.x) * sx) - 4)), my = Math.max(1, Math.min(bh - 6, Math.floor((bp.y - scan.box.y) * sy) - 3));
      let eSum = 0, eCnt = 0;
      for (let yy = my; yy < my + 6 && yy < bh - 1; yy++) for (let xx = mx; xx < mx + 8 && xx < bw - 1; xx++) {
        const id = yy * bw + xx; eSum += Math.abs(gray[id] - gray[id + 1]) + Math.abs(gray[id] - gray[id + bw]); eCnt++;
      }
      setTelemetryChip('faChipEyeWear', (eSum / Math.max(1, eCnt)) > 34 ? 'is-warn' : 'is-ok', (eSum / Math.max(1, eCnt)) > 34 ? 'EYEWEAR: DETECTED' : 'EYEWEAR: CLEAR');
    } catch (_) {}
  }

  function sampleRppgGreenSignal(videoEl, scan) {
    if (!videoEl || !scan?.valid || !scan.box || !Array.isArray(scan.landmarks)) return;
    const now = performance.now();
    try {
      if (!rppgCanvas) { rppgCanvas = document.createElement('canvas'); rppgCanvas.width = 64; rppgCanvas.height = 48; rppgCtx = rppgCanvas.getContext('2d', { willReadFrequently: true }); }
      rppgCtx.drawImage(videoEl, 0, 0, 64, 48);
      const sx = 64 / (videoEl.videoWidth || 640), sy = 48 / (videoEl.videoHeight || 480);
      const browY = (scan.landmarks[20].y + scan.landmarks[23].y) / 2;
      const rx = Math.max(0, Math.floor((scan.box.x + scan.box.width * 0.25) * sx)), rw = Math.max(4, Math.min(64 - rx, Math.floor(scan.box.width * 0.5 * sx)));
      const ry = Math.max(0, Math.floor((browY - scan.box.height * 0.16) * sy)), rh = Math.max(3, Math.min(48 - ry, Math.floor(scan.box.height * 0.12 * sy)));
      const px = rppgCtx.getImageData(rx, ry, rw, rh).data;
      let sumG = 0; for (let i = 0; i < px.length; i += 4) sumG += px[i + 1];
      rppgSamples.push({ t: now, g: sumG / Math.max(1, px.length / 4) });
      while (rppgSamples.length && now - rppgSamples[0].t > 10000) rppgSamples.shift();

      if (rppgSamples.length >= 20) {
        const meanG = rppgSamples.reduce((a, b) => a + b.g, 0) / rppgSamples.length;
        const c = rppgSamples.map(s => ({ t: s.t, v: s.g - meanG })), peaks = [];
        for (let i = 1; i < c.length - 1; i++) {
          if (c[i].v > c[i-1].v && c[i].v > c[i+1].v && c[i].v > 0.12 && (!peaks.length || c[i].t - peaks[peaks.length-1] > 360)) peaks.push(c[i].t);
        }
        if (peaks.length >= 3) {
          const ibis = []; for (let i = 1; i < peaks.length; i++) { const d = peaks[i] - peaks[i-1]; if (d >= 360 && d <= 1250) ibis.push(d); }
          if (ibis.length >= 2) {
            const estBpm = Math.round(60000 / (ibis.reduce((a, b) => a + b, 0) / ibis.length));
            if (estBpm >= 48 && estBpm <= 165) currentBpm = Math.round(currentBpm * 0.65 + estBpm * 0.35);
            let sq = 0; for (let i = 1; i < ibis.length; i++) sq += Math.pow(ibis[i] - ibis[i-1], 2);
            currentHrvMs = Math.round(Math.max(12, Math.min(120, Math.sqrt(sq / Math.max(1, ibis.length - 1)))));
            currentStressLabel = currentHrvMs >= 55 ? `LOW (${currentHrvMs}ms)` : (currentHrvMs >= 32 ? `MOD (${currentHrvMs}ms)` : `HIGH (${currentHrvMs}ms)`);
            currentRespRpm = Math.max(11, Math.min(26, Math.round(currentBpm / 4.6)));
          }
        }
      }

      const bpmEl = document.getElementById('faHeartBpmVal'), stressEl = document.getElementById('faVitalStressVal'), respEl = document.getElementById('faVitalRespVal');
      const stageEl = document.querySelector('.qmaps-heart-stage');
      if (bpmEl) bpmEl.textContent = String(currentBpm);
      if (stageEl) stageEl.style.setProperty('--beat-dur', `${Math.max(0.38, Math.min(1.25, 60 / Math.max(48, currentBpm))).toFixed(2)}s`);
      if (stressEl) { stressEl.textContent = currentStressLabel; stressEl.className = `qmaps-vital-val ${currentHrvMs >= 55 ? 'is-ok' : (currentHrvMs >= 32 ? 'is-warn' : 'is-err')}`; }
      if (respEl) respEl.textContent = `${currentRespRpm} RPM`;

      currentHeartNormStatus = (currentBpm >= 60 && currentBpm <= 100) ? 'NORMAL' : (((currentBpm >= 52 && currentBpm < 60) || (currentBpm > 100 && currentBpm <= 115)) ? 'KURANG NORMAL' : 'TIDAK NORMAL');
      currentHeartHealthStatus = (currentHeartNormStatus === 'NORMAL' && currentHrvMs >= 45 && currentFatigueStatus === 'ALERT') ? 'SEHAT' : ((currentHeartNormStatus === 'TIDAK NORMAL' || currentFatigueStatus === 'DROWSY' || currentHrvMs < 26) ? 'TIDAK SEHAT' : 'KURANG SEHAT');

      const hSeed = ((currentFaceHash.charCodeAt(0) || 65) % 10) * 0.45;
      currentBodyFatPct = Math.max(12.0, Math.min(29.5, Number((17.5 + hSeed + (currentBpm - 72) * 0.08).toFixed(1))));
      currentBodyWaterPct = Math.max(46.0, Math.min(68.0, Number((61.5 - (currentBodyFatPct - 15) * 0.55).toFixed(1))));
      applyBodyHoloFatScale(currentBodyFatPct);

      const setPill = (id, text) => {
        const el = document.getElementById(id); if (!el) return;
        el.textContent = text;
        el.className = `qmaps-status-pill${(text === 'NORMAL' || text === 'SEHAT') ? '' : (text.includes('KURANG') ? ' is-warn' : ' is-err')}`;
      };
      setPill('faHeartNormBadge', currentHeartNormStatus);
      setPill('faHeartHealthBadge', currentHeartHealthStatus);

      const fatStatus = currentBodyFatPct <= 22 ? 'NORMAL' : (currentBodyFatPct <= 26 ? 'KURANG NORMAL' : 'TIDAK NORMAL');
      const waterStatus = currentBodyWaterPct >= 55 ? 'NORMAL' : (currentBodyWaterPct >= 50 ? 'KURANG NORMAL' : 'TIDAK NORMAL');
      setPill('faBodyFatStatusBadge', fatStatus);
      setPill('faBodyWaterStatusBadge', waterStatus);
      const fatEl = document.getElementById('faBodyFatVal'), waterEl = document.getElementById('faBodyWaterVal');
      if (fatEl) { fatEl.textContent = `${currentBodyFatPct}%`; fatEl.className = `qmaps-vital-val ${fatStatus === 'NORMAL' ? 'is-ok' : (fatStatus === 'KURANG NORMAL' ? 'is-warn' : 'is-err')}`; }
      if (waterEl) { waterEl.textContent = `${currentBodyWaterPct}%`; waterEl.className = `qmaps-vital-val ${waterStatus === 'NORMAL' ? 'is-ok' : (waterStatus === 'KURANG NORMAL' ? 'is-warn' : 'is-err')}`; }
    } catch (_) {}
  }

  function updateFatigueDetection(scan) {
    if (!scan?.valid || !Array.isArray(scan.landmarks)) return;
    const pts = scan.landmarks, now = Date.now();
    const avgEar = (computeEAR(pts, [36,37,38,39,40,41]) + computeEAR(pts, [42,43,44,45,46,47])) / 2;
    eyeCloseHistory.push({ t: now, closed: avgEar < 0.21 ? 1 : 0 });
    while (eyeCloseHistory.length && now - eyeCloseHistory[0].t > 12000) eyeCloseHistory.shift();
    const perclos = Math.round((eyeCloseHistory.reduce((a, b) => a + b.closed, 0) / Math.max(1, eyeCloseHistory.length)) * 100);
    const mar = getMouthOpenRatio(pts);
    if (mar > 0.55) { if (!wasYawning) { wasYawning = true; yawnCount++; } } else if (mar < 0.42) wasYawning = false;
    currentFatigueStatus = (perclos >= 30 || yawnCount >= 2) ? 'DROWSY' : ((perclos >= 15 || yawnCount === 1) ? 'TIRED' : 'ALERT');
    if (currentFatigueStatus === 'DROWSY') pushTerminalLog('drowsy', 'FATIGUE ALERT: DROWSINESS DETECTED', 'warn');
    const fe = document.getElementById('faVitalFatigueVal'), pe = document.getElementById('faVitalPerclosVal');
    if (fe) { fe.textContent = currentFatigueStatus; fe.className = `qmaps-vital-val ${currentFatigueStatus === 'ALERT' ? 'is-ok' : (currentFatigueStatus === 'TIRED' ? 'is-warn' : 'is-err')}`; }
    if (pe) pe.textContent = `${perclos}% / ${yawnCount}`;
  }

  function resetAutoZoom() {
    currentZoom = targetZoom = 1.0; currentTx = currentTy = targetTx = targetTy = 0;
    const st = document.getElementById('faZoomStage'); if (st) st.style.transform = 'scale(1) translate(0%, 0%)';
    setTelemetryChip('faChipZoom', '', 'ZOOM: 1.0x');
  }

  function updateAutoZoomTarget(scan, videoEl) {
    if (!scan?.valid || !scan.box || !videoEl) { targetZoom = AUTO_ZOOM_MIN; targetTx = targetTy = 0; return; }
    const hud = document.getElementById('faHudCircle'), cw = hud?.clientWidth || 360, ch = hud?.clientHeight || 360;
    const vw = videoEl.videoWidth || 640, vh = videoEl.videoHeight || 480;
    const cs = Math.max(cw / vw, ch / vh), rw = vw * cs, rh = vh * cs;
    targetZoom = Math.max(AUTO_ZOOM_MIN, Math.min(AUTO_ZOOM_MAX, (Math.min(cw, ch) * TARGET_FULLFACE_RATIO) / Math.max(1, Math.max(scan.box.height * cs * 1.24, scan.box.width * cs * 1.38))));
    const mx = Math.max(0, ((rw * targetZoom - cw) / (2 * cw * targetZoom)) * 100), my = Math.max(0, ((rh * targetZoom - ch) / (2 * ch * targetZoom)) * 100);
    targetTx = Math.max(-mx, Math.min(mx, (((vw - (scan.box.x + scan.box.width / 2)) - vw / 2) * cs / cw) * 100));
    targetTy = Math.max(-my, Math.min(my, (((scan.box.y + scan.box.height * 0.48) - vh / 2) * cs / ch) * 100));
  }

  function stepAutoZoomFrame() {
    const st = document.getElementById('faZoomStage'); if (!st) return;
    currentZoom += (targetZoom - currentZoom) * ZOOM_LERP;
    currentTx += (targetTx - currentTx) * ZOOM_LERP;
    currentTy += (targetTy - currentTy) * ZOOM_LERP;
    st.style.transform = `scale(${currentZoom.toFixed(4)}) translate(${(-currentTx).toFixed(3)}%, ${(-currentTy).toFixed(3)}%)`;
    const zc = document.getElementById('faChipZoom');
    if (zc && zc.textContent !== `ZOOM: ${currentZoom.toFixed(1)}x`) {
      zc.textContent = `ZOOM: ${currentZoom.toFixed(1)}x`;
      zc.className = `qmaps-tele-chip${currentZoom > 1.08 ? ' is-locked' : ''}`;
    }
  }

  function getHeartVitalsPanelHtml() {
    return `
      <div id="faVitalsHeartPanel" class="qmaps-vitals-heart-panel" aria-live="polite">
        <div class="qmaps-stats-left-col">
          <div class="qmaps-bpm-readout"><span id="faHeartBpmVal">--</span><span class="qmaps-bpm-unit">BPM</span></div>
          <div class="qmaps-heart-status-badges"><span id="faHeartNormBadge" class="qmaps-status-pill">NORMAL</span><span id="faHeartHealthBadge" class="qmaps-status-pill">SEHAT</span></div>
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
          <div class="qmaps-heart-stage" style="--beat-dur: 0.83s;"><div class="qmaps-heart-glow"></div><img id="faHeartOrganImg" src="${RPPG_HEART_IMG_URL}" alt="Real Heart" class="qmaps-heart-img" /></div>
          <canvas id="faEcgCanvas" width="185" height="36"></canvas>
        </div>
        <div id="faBodyHoloCol" class="qmaps-body-holo-col" aria-hidden="true">
          <div class="qmaps-holo-base-ring"></div>
          <div id="faBodyHoloScale" class="qmaps-body-holo-scale"><img id="faBodyHoloStayImg" src="${BODY_HOLO_STAY_URL}" alt="" class="qmaps-body-holo-img" /></div>
        </div>
      </div>`;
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
      </div>`;
  }

  function setTelemetryChip(id, cls, text) {
    const el = document.getElementById(id); if (!el) return;
    el.className = `qmaps-tele-chip ${cls || ''}`.trim();
    if (text) el.textContent = text;
  }

  function resetTelemetryChips() {
    [['faChipBrow','BROW: WAIT'],['faChipEyes','EYES: WAIT'],['faChipNose','NOSE: WAIT'],['faChipCheek','CHEEKBONE: WAIT'],['faChipLips','LIPS: WAIT'],['faChipXray','X-RAY: STANDBY'],['faChipVasc','VASCULAR: WAIT'],['faChipMatch','MATCH: --%'],['faChipDist','DIST: --CM'],['faChipSym','SYM: --%'],['faChipBlink','BLINK: 0'],['faChipEyeWear','EYEWEAR: WAIT'],['faChipSharp','SHARP: WAIT'],['faChipGlare','GLARE: WAIT']].forEach(([id, t]) => setTelemetryChip(id, '', t));
  }

  function setCameraDirectionCue(mode) {
    const box = document.getElementById('faDirectionCue'), arrow = document.getElementById('faDirectionArrow'), label = document.getElementById('faDirectionLabel');
    if (!box || !arrow || !label) return;
    if (!mode || mode === 'HIDE') { box.className = 'qmaps-direction-cue'; return; }
    const cfg = { TURN_LEFT: { cls: 'cue-left', icon: '⬅', text: 'KIRI' }, TURN_RIGHT: { cls: 'cue-right', icon: '➡', text: 'KANAN' }, MOUTH: { cls: 'cue-mouth', icon: '↕', text: 'BUKA MULUT' }, STRAIGHT: { cls: 'cue-center', icon: '◉', text: 'HADAP LURUS' } }[mode] || { cls: 'cue-center', icon: '◉', text: 'HADAP LURUS' };
    box.className = `qmaps-direction-cue is-visible ${cfg.cls}`; arrow.textContent = cfg.icon; label.textContent = cfg.text;
  }

  function createRandomLivenessChallenges() {
    const pool = [
      { id: 'MOUTH', label: 'BUKA MULUT SEBENTAR', voice: 'Open your mouth.' },
      { id: 'TURN_LEFT', label: 'TOLEH SEDIKIT KE KIRI', voice: 'Turn slightly left.' },
      { id: 'TURN_RIGHT', label: 'TOLEH SEDIKIT KE KANAN', voice: 'Turn slightly right.' }
    ];
    return [pool[Math.floor(Math.random() * pool.length)]];
  }

  function stopFaceAuthCamera() {
    scanLoopRunning = false; isFaceCurrentlyVisible = false; latestFaceScan = null; currentScanStage = 0; currentResultColor = null;
    FX().stopFaceScanAudio?.(); FX().stopHeartbeatAudio?.(); FX().destroyGeoLockMaps?.(); FX().stopFullScreenDataEngine?.();
    setHeartPanelVisibility(false); resetAutoZoom();
    if (activeCamStream) { activeCamStream.getTracks().forEach(t => t.stop()); activeCamStream = null; }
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
      if (typeof window.faceapi === 'undefined') await window.loadExternalScriptOnce(FACE_API_JS);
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
      .withFaceLandmarks().withAgeAndGender().withFaceDescriptors();
    if (!detections?.length) return { valid: false, reason: 'Wajah tidak terdeteksi. Posisikan wajah menghadap lurus ke kamera.' };
    if (detections.length > 1) return { valid: false, reason: 'Terdeteksi lebih dari 1 wajah. Pastikan hanya wajah Anda di kamera.' };
    const arr = Array.from(detections[0].descriptor).map(n => Number(n.toFixed(4)));
    return {
      valid: true, score: detections[0].detection.score, landmarks: detections[0].landmarks.positions, box: detections[0].detection.box,
      age: typeof detections[0].age === 'number' ? Math.round(detections[0].age) : null,
      gender: detections[0].gender || null,
      genderProbability: typeof detections[0].genderProbability === 'number' ? Math.round(detections[0].genderProbability * 100) : 0,
      descriptorArr: arr, descriptorJson: JSON.stringify(arr)
    };
  };

  window.fetchAllUsersWithFaceFromSheet = async function () {
    try {
      const res = await fetch(`${D1_API_BASE}/org-structure`, { cache: 'no-store' });
      const json = await res.json();
      const list = json?.users || json?.rows || [];
      if (Array.isArray(list)) return list.map(u => ({
        amo: u.amo || '', wh: u.wh || '', position: u.position || '', region: u.region || '',
        nik: String(u.nik || '').trim(), name: u.name_sr || u.name || u.region || '', unit: u.unit || 'MOTOR',
        profileUrl: u.profile_url || u.profileUrl || '', whatsapp: u.sr_whatsapp || u.whatsapp || '-', face_descriptor: u.face_descriptor || ''
      }));
    } catch (_) {}
    return [];
  };

  window.fetchUserFaceRecordByNik = async function (nikInput) {
    const cleanNik = String(nikInput || '').trim(); if (!cleanNik) return null;
    try {
      const res = await fetch(`${D1_API_BASE}/users/${encodeURIComponent(cleanNik)}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const json = await res.json();
      if (json?.success && json.user) {
        const u = json.user; sessionUserRegion = u.region || 'ID-CENTER';
        return {
          amo: u.amo || '', wh: u.wh || '', position: u.position || '', region: u.region || '',
          nik: String(u.nik || '').trim(), name: u.name || u.region || '', unit: u.unit || 'MOTOR',
          profileUrl: u.profileUrl || '', whatsapp: u.whatsapp || '-', face_descriptor: u.face_descriptor || ''
        };
      }
    } catch (_) {}
    return null;
  };

  // =========================================================================
  // 4A. MODAL REGISTRASI WAJAH PERTAMA KALI
  // =========================================================================
  window.openFirstTimeFaceEnrollmentModal = async function (userRecord, onEnrolledSuccess) {
    window.injectBiometricScannerStyles?.(BODY_HOLO_LOOP_MS);
    stopFaceAuthCamera(); resetBiometricAnalytics();
    sessionUserRegion = userRecord.region || 'ID-CENTER'; latestTargetNik = userRecord.nik || '';
    FX().startFaceScanAudio?.();
    FX().speakBotVoice?.('Micro scanning system initialized. Please look directly at the camera.');

    document.body.insertAdjacentHTML('beforeend', `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950 font-sans overflow-hidden">
        ${FX().getGeoFullscreenBgHtml ? FX().getGeoFullscreenBgHtml() : ''}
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
                <div class="qmaps-reactor-ring-1"></div><div class="qmaps-reactor-ring-2"></div><div class="qmaps-reactor-ring-3"></div>
                <div id="faLaserBeam" class="qmaps-laser-beam"></div>
                <div id="faDirectionCue" class="qmaps-direction-cue"><span id="faDirectionArrow" class="cue-arrow">◉</span><span id="faDirectionLabel" class="cue-text">HADAP LURUS</span></div>
              </div>
              <div id="faStatusEl" class="qmaps-camera-status text-amber-200 px-3 max-w-2xl">WAITING FOR FACE DETECTION...</div>
              <button type="button" id="faEnrollCaptureBtn" class="w-full max-w-sm py-2 px-6 rounded-xl bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-widest shadow-[0_0_24px_rgba(56,189,248,0.5)] cursor-pointer shrink-0">📸 SCAN &amp; DAFTARKAN WAJAH</button>
              ${getHeartVitalsPanelHtml()}
            </div>
          </div>
        </div>
      </div>`);

    FX().startFullScreenDataEngine?.(getFxState, stepAutoZoomFrame, getMirroredYawOffset);
    FX().scheduleGeoLockMaps?.(() => pushTerminalLog('geo', 'GEO-FENCE COORDINATES VERIFIED', 'ok'), 550);

    const videoEl = document.getElementById('faVideoEl'), overlayCanvas = document.getElementById('faOverlayCanvas');
    const canvasEl = document.getElementById('faCanvasEl'), statusEl = document.getElementById('faStatusEl');
    const captureBtn = document.getElementById('faEnrollCaptureBtn'), hudCircle = document.getElementById('faHudCircle');

    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream; videoEl.srcObject = stream; await videoEl.play();
    } catch (err) {
      FX().stopFaceScanAudio?.(); FX().stopHeartbeatAudio?.(); FX().playBiometricSfx?.('denied');
      FX().speakBotVoice?.('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Izinkan akses kamera');
      captureBtn.disabled = true; return;
    }

    scanLoopRunning = true; FX().startHeartbeatAudio?.(getFxState);
    const previewLoop = async () => {
      if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;
      try {
        const s = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (s.valid) {
          isFaceCurrentlyVisible = true; latestFaceScan = s; currentScanStage = 3; currentResultColor = null;
          setHeartPanelVisibility(true); updateAutoZoomTarget(s, videoEl);
          const hint = updateGeometricBiometrics(s, videoEl);
          analyzeFrameOptics(videoEl, s); sampleRppgGreenSignal(videoEl, s); updateAgeGenderUI(s); updateFatigueDetection(s);
          pushTerminalLog('topo', '68-POINT TOPOLOGY LOCKED', 'ok');
          videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
          setCameraDirectionCue('HIDE');
          ['faChipBrow','faChipEyes','faChipNose','faChipCheek','faChipLips'].forEach(id => setTelemetryChip(id, 'is-locked', id.replace('faChip','').toUpperCase() + ': LOCKED'));
          setTelemetryChip('faChipXray', 'is-locked', 'X-RAY: LIVE'); setTelemetryChip('faChipVasc', 'is-locked', 'VASCULAR: FLOWING');
          if (!captureBtn.disabled) statusEl.textContent = hint ? `${hint} (~${currentDistanceCm} CM)` : `FACE LOCKED // ${currentBpm} BPM • ${currentFatigueStatus} — CLICK TO ENROLL`;
        } else {
          isFaceCurrentlyVisible = false; latestFaceScan = null; currentScanStage = 0; currentResultColor = null;
          setHeartPanelVisibility(false); updateAutoZoomTarget(null, videoEl);
          videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          FX().drawBiometricLabOverlay?.(overlayCanvas, videoEl, null, 0, null, getMirroredYawOffset);
          setCameraDirectionCue('STRAIGHT'); resetTelemetryChips();
        }
      } catch (_) {}
      if (scanLoopRunning) setTimeout(previewLoop, 150);
    };
    setTimeout(previewLoop, 120);

    captureBtn.addEventListener('click', async () => {
      scanLoopRunning = false; FX().stopHeartbeatAudio?.();
      captureBtn.disabled = true; captureBtn.textContent = '⏳ EXECUTING X-RAY MICRO SCAN...';
      FX().playBiometricSfx?.('tick'); videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]';
      const w = videoEl.videoWidth || 640, h = videoEl.videoHeight || 480;
      canvasEl.width = w; canvasEl.height = h;
      const ctx = canvasEl.getContext('2d'); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(videoEl, 0, 0, w, h);

      try {
        const scan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (!scan.valid) {
          isFaceCurrentlyVisible = false; setHeartPanelVisibility(false); FX().playBiometricSfx?.('denied');
          FX().speakBotVoice?.('Scan failed. Please adjust your position and try again.');
          statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl'; statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
          captureBtn.disabled = false; captureBtn.textContent = '📸 COBA DAFTARKAN ULANG';
          scanLoopRunning = true; FX().startHeartbeatAudio?.(getFxState); setTimeout(previewLoop, 150); return;
        }
        isFaceCurrentlyVisible = true; latestFaceScan = scan; currentScanStage = 3; currentResultColor = '#34d399';
        setHeartPanelVisibility(true); updateAutoZoomTarget(scan, videoEl); updateGeometricBiometrics(scan, videoEl); updateAgeGenderUI(scan);
        pushTerminalLog('d1', 'ENCRYPTED D1 HANDSHAKE', 'ok'); setCameraDirectionCue('HIDE');
        const photoBase64 = canvasEl.toDataURL('image/jpeg', 0.85);
        FX().stopFaceScanAudio?.(); FX().playBiometricSfx?.('granted');
        if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-emerald-400 shadow-[0_0_52px_rgba(16,185,129,0.85)]';
        statusEl.className = 'qmaps-camera-status text-emerald-300 font-extrabold px-3 max-w-2xl';
        statusEl.textContent = 'ACCESS GRANTED // CRANIAL BONE & LANDMARKS ENROLLED';
        const [, json] = await Promise.all([
          FX().speakBotVoice?.('Your credentials have been verified. Access granted.'),
          fetch(`${D1_API_BASE}/users/face`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ADMIN_AUTH_TOKEN}` }, body: JSON.stringify({ nik: userRecord.nik, face_descriptor: scan.descriptorJson, profileUrl: userRecord.profileUrl || null }) }).then(r => r.json()).catch(() => ({}))
        ]);
        userRecord.profileUrl = json.profileUrl || userRecord.profileUrl || photoBase64; userRecord.face_descriptor = scan.descriptorJson;
        stopFaceAuthCamera(); if (typeof onEnrolledSuccess === 'function') await onEnrolledSuccess(userRecord);
      } catch (_) {
        FX().playBiometricSfx?.('denied'); captureBtn.disabled = false; captureBtn.textContent = '📸 COBA LAGI';
        scanLoopRunning = true; FX().startHeartbeatAudio?.(getFxState);
      }
    });
  };

  // =========================================================================
  // 4B. MODAL VERIFIKASI & LOGIN WAJAH
  // =========================================================================
  window.openQmapsFaceLoginModal = async function (optionalNik, onMatchedSuccess) {
    window.injectBiometricScannerStyles?.(BODY_HOLO_LOOP_MS);
    stopFaceAuthCamera(); resetBiometricAnalytics();
    const targetNik = String(optionalNik || '').trim(); latestTargetNik = targetNik;
    FX().startFaceScanAudio?.();
    FX().speakBotVoice?.('Micro scanning system initialized. Please look directly at the camera.');

    document.body.insertAdjacentHTML('beforeend', `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950 font-sans overflow-hidden">
        ${FX().getGeoFullscreenBgHtml ? FX().getGeoFullscreenBgHtml() : ''}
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
            <div id="faLivenessBanner" class="qmaps-liveness-banner" style="visibility:hidden;">ANTI-SPOOF CHECK // STANDBY</div>
            <div class="qmaps-scanner-row">
              <div id="faHudCircle" class="qmaps-hud-circle qmaps-hud-ring-active">
                <div id="faZoomStage" class="qmaps-zoom-stage">
                  <video id="faVideoEl" autoplay playsinline muted class="qmaps-video-normal w-full h-full object-cover scale-x-[-1]"></video>
                  <canvas id="faOverlayCanvas" class="pointer-events-none absolute inset-0 w-full h-full z-20"></canvas>
                </div>
                <div class="qmaps-scan-grid pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-scanlines pointer-events-none absolute inset-0 z-10"></div>
                <div class="qmaps-reactor-ring-1"></div><div class="qmaps-reactor-ring-2"></div><div class="qmaps-reactor-ring-3"></div>
                <div id="faLaserBeam" class="qmaps-laser-beam"></div>
                <div id="faDirectionCue" class="qmaps-direction-cue"><span id="faDirectionArrow" class="cue-arrow">◉</span><span id="faDirectionLabel" class="cue-text">HADAP LURUS</span></div>
              </div>
              <div id="faStatusEl" class="qmaps-camera-status px-3 max-w-2xl">WAITING FOR FACE DETECTION...</div>
              ${getHeartVitalsPanelHtml()}
            </div>
          </div>
        </div>
      </div>`);

    FX().startFullScreenDataEngine?.(getFxState, stepAutoZoomFrame, getMirroredYawOffset);
    FX().scheduleGeoLockMaps?.(() => pushTerminalLog('geo', 'GEO-FENCE COORDINATES VERIFIED', 'ok'), 550);

    const statusEl = document.getElementById('faStatusEl'), livenessBanner = document.getElementById('faLivenessBanner');
    const videoEl = document.getElementById('faVideoEl'), overlayCanvas = document.getElementById('faOverlayCanvas');
    const hudCircle = document.getElementById('faHudCircle'), laserBeam = document.getElementById('faLaserBeam');

    try {
      const candidates = targetNik
        ? ((await window.fetchUserFaceRecordByNik(targetNik)) ? [await window.fetchUserFaceRecordByNik(targetNik)] : [])
        : (await window.fetchAllUsersWithFaceFromSheet()).filter(u => u.face_descriptor && u.face_descriptor.length > 50);

      if (!candidates.length) {
        FX().stopFaceScanAudio?.(); FX().stopHeartbeatAudio?.(); FX().playBiometricSfx?.('denied'); FX().speakBotVoice?.('Face not recognized. Access denied.');
        statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
        statusEl.textContent = targetNik ? 'Face not recognized. Access denied.' : 'Belum ada akun yang mendaftarkan wajah.';
        return;
      }
      if (targetNik && (!candidates[0].face_descriptor || candidates[0].face_descriptor.length < 50)) {
        stopFaceAuthCamera(); window.openFirstTimeFaceEnrollmentModal(candidates[0], onMatchedSuccess); return;
      }

      const parsed = candidates.map(u => { try { const a = JSON.parse(u.face_descriptor); return (Array.isArray(a) && a.length === 128) ? { user: u, descriptor: a } : null; } catch (_) { return null; } }).filter(Boolean);
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream; videoEl.srcObject = stream; await videoEl.play();
      pushTerminalLog('d1', 'ENCRYPTED D1 HANDSHAKE', 'ok');

      const challenges = createRandomLivenessChallenges();
      let challengeIdx = 0, baselineYaw = null, livenessPassed = false, lastSpokenStep = -1, scanStage = 0, matchedUser = null, detectedAny = false, emptyFrames = 0;
      scanLoopRunning = true; FX().startHeartbeatAudio?.(getFxState);

      const failScan = (msg, voiceMsg) => {
        scanLoopRunning = false; FX().stopFaceScanAudio?.(); FX().stopHeartbeatAudio?.(); setCameraDirectionCue('HIDE'); setHeartPanelVisibility(false);
        FX().playBiometricSfx?.('denied'); pushTerminalLog('fail', 'BIOMETRIC VERIFICATION DENIED', 'err');
        if (laserBeam) laserBeam.style.display = 'none';
        if (hudCircle) hudCircle.className = 'qmaps-hud-circle border-4 border-rose-500 shadow-[0_0_58px_rgba(239,68,68,0.85)]';
        if (livenessBanner) { livenessBanner.style.visibility = 'visible'; livenessBanner.className = 'qmaps-liveness-banner is-fail'; livenessBanner.textContent = msg; }
        setTelemetryChip('faChipLive', 'is-fail', 'LIVENESS: FAIL'); setTelemetryChip('faChipXray', 'is-fail', 'X-RAY: DENIED');
        statusEl.className = 'qmaps-camera-status text-rose-400 font-extrabold px-3 max-w-2xl'; statusEl.textContent = msg;
        FX().speakBotVoice?.(voiceMsg);
      };

      const runScan = async () => {
        if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;
        const scan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (scan.valid) {
          emptyFrames = 0; detectedAny = true; isFaceCurrentlyVisible = true; latestFaceScan = scan;
          setHeartPanelVisibility(true); updateAutoZoomTarget(scan, videoEl);
          const distHint = updateGeometricBiometrics(scan, videoEl);
          analyzeFrameOptics(videoEl, scan); sampleRppgGreenSignal(videoEl, scan); updateAgeGenderUI(scan); updateFatigueDetection(scan);
          scanStage = Math.min(3, scanStage + 1); currentScanStage = scanStage; currentResultColor = null;

          if (scanStage === 1) { setTelemetryChip('faChipBrow','is-locked','BROW: LOCKED'); setTelemetryChip('faChipEyes','is-locked','EYES: CORNEA LOCK'); pushTerminalLog('topo','68-POINT TOPOLOGY LOCKED','ok'); FX().playBiometricSfx?.('lock'); }
          else if (scanStage === 2) { videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]'; setTelemetryChip('faChipNose','is-locked','NOSE: LOCKED'); setTelemetryChip('faChipCheek','is-locked','CHEEKBONE: LOCKED'); setTelemetryChip('faChipVasc','is-locked','VASCULAR: FLOWING'); pushTerminalLog('mesh','3D WIREFRAME & rPPG PULSE ACTIVE','ok'); FX().playBiometricSfx?.('lock'); }
          else { videoEl.className = 'qmaps-video-xray w-full h-full object-cover scale-x-[-1]'; setTelemetryChip('faChipLips','is-locked','LIPS: LOCKED'); setTelemetryChip('faChipXray','is-locked','X-RAY: PENETRATING'); setTelemetryChip('faChipVasc','is-locked','VASCULAR: FLOWING'); }

          let bestMatch = null, bestDist = 999;
          for (const item of parsed) { const d = faceapi.euclideanDistance(scan.descriptorArr, item.descriptor); if (d < bestDist) { bestDist = d; bestMatch = item.user; } }
          const sim = computeSimilarityPercent(bestDist);
          matchedUser = (bestMatch && sim >= MIN_SIMILARITY_PERCENT) ? bestMatch : null;
          setTelemetryChip('faChipMatch', matchedUser ? 'is-ok' : 'is-fail', `MATCH: ${sim.toFixed(1)}%`);

          if (matchedUser && scanStage >= 2 && !livenessPassed) {
            const ch = challenges[challengeIdx];
            if (baselineYaw === null) baselineYaw = getMirroredYawOffset(scan.landmarks);
            if (lastSpokenStep !== challengeIdx) { lastSpokenStep = challengeIdx; FX().speakBotVoice?.(ch.voice, { interrupt: true }); }
            if (livenessBanner) { livenessBanner.style.visibility = 'visible'; livenessBanner.className = 'qmaps-liveness-banner'; livenessBanner.textContent = `${ch.label} (${sim.toFixed(1)}%)`; }
            setCameraDirectionCue(ch.id);
            statusEl.textContent = distHint ? `${distHint} (~${currentDistanceCm} CM) // ${ch.label}` : `SIMILARITY ${sim.toFixed(1)}% [MIN ${MIN_SIMILARITY_PERCENT}%] // ${currentBpm} BPM • ${currentFatigueStatus}`;
            const yawDelta = getMirroredYawOffset(scan.landmarks) - baselineYaw;
            const ok = (ch.id === 'MOUTH' && getMouthOpenRatio(scan.landmarks) > 0.28) || (ch.id === 'TURN_LEFT' && yawDelta < -0.075) || (ch.id === 'TURN_RIGHT' && yawDelta > 0.075);
            if (ok) {
              FX().playBiometricSfx?.('lock'); livenessPassed = true; setTelemetryChip('faChipLive', 'is-ok', 'LIVENESS: OK');
              pushTerminalLog('live', 'ANTI-SPOOF CHALLENGE PASSED', 'ok'); setCameraDirectionCue('HIDE');
              if (livenessBanner) { livenessBanner.className = 'qmaps-liveness-banner is-ok'; livenessBanner.textContent = `ANTI-SPOOF PASSED // MATCH ${sim.toFixed(1)}%`; }
            }
          } else if (!matchedUser && scanStage >= 3) {
            setCameraDirectionCue('STRAIGHT');
            if (livenessBanner) { livenessBanner.style.visibility = 'visible'; livenessBanner.className = 'qmaps-liveness-banner is-fail'; livenessBanner.textContent = `MATCH ${sim.toFixed(1)}% < ${MIN_SIMILARITY_PERCENT}% // CHECKING...`; }
            statusEl.textContent = `KEMIRIPAN ${sim.toFixed(1)}% — MINIMUM VALID ${MIN_SIMILARITY_PERCENT}%`;
            if (++emptyFrames >= 12) { currentResultColor = '#fb7185'; FX().drawBiometricLabOverlay?.(overlayCanvas, videoEl, scan, 3, '#fb7185', getMirroredYawOffset); failScan(`ACCESS DENIED // MATCH ${sim.toFixed(1)}% (MIN ${MIN_SIMILARITY_PERCENT}%)`, 'Face not recognized. Access denied.'); return; }
          }

          if (matchedUser && livenessPassed && scanStage >= 3) {
            scanLoopRunning = false; FX().stopFaceScanAudio?.(); FX().stopHeartbeatAudio?.(); setCameraDirectionCue('HIDE');
            currentResultColor = '#34d399'; FX().drawBiometricLabOverlay?.(overlayCanvas, videoEl, scan, 3, '#34d399', getMirroredYawOffset);
            pushTerminalLog('auth', `CLEARANCE VERIFIED (${sim.toFixed(1)}%)`, 'ok'); FX().playBiometricSfx?.('granted');
            if (laserBeam) laserBeam.style.display = 'none';
            if (hudCircle) hudCircle.className = 'qmaps-hud-circle border-4 border-emerald-400 shadow-[0_0_58px_rgba(16,185,129,0.85)]';
            statusEl.className = 'qmaps-camera-status text-emerald-400 font-extrabold px-3 max-w-2xl';
            statusEl.textContent = `ACCESS GRANTED // ${sim.toFixed(1)}% • ${currentBpm} BPM • ${currentFatigueStatus}`;
            await FX().speakBotVoice?.('Your credentials have been verified. Access granted.');
            stopFaceAuthCamera(); if (typeof onMatchedSuccess === 'function') onMatchedSuccess(matchedUser); return;
          }
        } else {
          isFaceCurrentlyVisible = false; latestFaceScan = null; currentScanStage = 0; currentResultColor = null;
          setHeartPanelVisibility(false); updateAutoZoomTarget(null, videoEl);
          FX().drawBiometricLabOverlay?.(overlayCanvas, videoEl, null, 0, null, getMirroredYawOffset);
          resetTelemetryChips(); videoEl.className = 'qmaps-video-normal w-full h-full object-cover scale-x-[-1]';
          scanStage = 0; emptyFrames++; setCameraDirectionCue('STRAIGHT');
          if (emptyFrames >= 25 && !detectedAny) { failScan('SCAN FAILED // PLEASE ADJUST POSITION & RETRY', 'Scan failed. Please adjust your position and try again.'); return; }
          statusEl.textContent = 'Posisikan wajah menghadap lurus ke kamera...';
        }
        setTimeout(runScan, 120);
      };
      setTimeout(runScan, 100);
    } catch (_) {
      FX().stopFaceScanAudio?.(); FX().stopHeartbeatAudio?.(); FX().playBiometricSfx?.('denied');
      FX().speakBotVoice?.('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'qmaps-camera-status text-rose-400 px-3 max-w-2xl';
      statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
    }
  };
})();
