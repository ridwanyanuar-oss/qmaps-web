// =========================================================================
// QMAPS MODULE: FACE REGISTRATION, BIOMETRIC VOICE & LASER SCANNER ENGINE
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
  // 0. CSS ANIMASI LASER SCANNER, HUD BIOMETRIK & UKURAN HAMPIR FULLSCREEN
  // =========================================================================
  function injectBiometricScannerStyles() {
    if (document.getElementById('qmapsBiometricHudStyles')) return;
    const style = document.createElement('style');
    style.id = 'qmapsBiometricHudStyles';
    style.textContent = `
      @keyframes qmapsLaserSweep {
        0%   { top: 6%; opacity: 0.2; }
        15%  { opacity: 1; }
        50%  { top: 90%; opacity: 1; }
        85%  { opacity: 1; }
        100% { top: 6%; opacity: 0.2; }
      }
      @keyframes qmapsHudPulse {
        0%, 100% { box-shadow: 0 0 28px rgba(56, 189, 248, 0.4), inset 0 0 22px rgba(56, 189, 248, 0.25); }
        50%      { box-shadow: 0 0 52px rgba(56, 189, 248, 0.85), inset 0 0 34px rgba(56, 189, 248, 0.5); }
      }
      .qmaps-face-modal-card {
        width: 96vw;
        max-width: 96vw;
        height: 94vh;
        max-height: 94vh;
        display: flex;
        flex-direction: column;
      }
      .qmaps-face-modal-body {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 18px;
        padding: 16px;
      }
      .qmaps-hud-circle {
        position: relative;
        width: min(82vw, 66vh);
        height: min(82vw, 66vh);
        border-radius: 9999px;
        overflow: hidden;
        background: #000000;
        flex-shrink: 0;
      }
      .qmaps-hud-circle-enroll {
        width: min(76vw, 56vh);
        height: min(76vw, 56vh);
      }
      .qmaps-laser-beam {
        position: absolute;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, transparent 0%, #38bdf8 20%, #e0f2fe 50%, #38bdf8 80%, transparent 100%);
        box-shadow: 0 0 14px 3px rgba(56, 189, 248, 0.85), 0 -12px 24px rgba(56, 189, 248, 0.35);
        animation: qmapsLaserSweep 2.1s ease-in-out infinite;
        z-index: 20;
        pointer-events: none;
      }
      .qmaps-scan-grid {
        background-image:
          linear-gradient(rgba(56, 189, 248, 0.12) 1px, transparent 1px),
          linear-gradient(90deg, rgba(56, 189, 248, 0.12) 1px, transparent 1px);
        background-size: 24px 24px;
      }
      .qmaps-hud-ring-active {
        animation: qmapsHudPulse 1.8s ease-in-out infinite;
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
      playTone(920, 0.00, 0.08, 0.045, 'sine', 1240);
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

  // 2. Deteksi Wajah Manusia & Ekstrak 128 Angka Descriptor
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
  // 4A. MODAL REGISTRASI WAJAH PERTAMA KALI (HAMPIR FULLSCREEN)
  // =========================================================================
  window.openFirstTimeFaceEnrollmentModal = async function (userRecord, onEnrolledSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    playBiometricSfx('init');
    speakBotVoice('Verifying your credential. Scanning face. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 font-sans">
        <div class="qmaps-face-modal-card rounded-2xl bg-slate-900 border border-amber-400/50 shadow-2xl overflow-hidden text-white">
          <div class="px-5 py-3 bg-gradient-to-r from-slate-900 via-[#1E3A5F] to-slate-900 border-b border-white/10 flex items-center justify-between shrink-0">
            <div>
              <div class="text-sm font-extrabold tracking-wider uppercase text-amber-300">Registrasi Wajah Wajib</div>
              <div class="text-xs text-slate-300">${userRecord.name} • NIK: <strong>${userRecord.nik}</strong></div>
            </div>
            <button type="button" onclick="closeQmapsFaceAuthModal()" class="w-9 h-9 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer">✕</button>
          </div>

          <div class="qmaps-face-modal-body">
            <div id="faHudCircle" class="qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-amber-400/85 qmaps-hud-ring-active">
              <video id="faVideoEl" autoplay playsinline muted class="w-full h-full object-cover scale-x-[-1]"></video>
              <canvas id="faCanvasEl" class="hidden w-full h-full object-cover"></canvas>
              <div class="qmaps-scan-grid pointer-events-none absolute inset-0"></div>
              <div id="faLaserBeam" class="qmaps-laser-beam"></div>
            </div>

            <div id="faStatusEl" class="text-center text-sm font-bold text-amber-200 min-h-[40px] flex items-center justify-center px-3 max-w-xl">
              Verifying Your Credential... Scanning face. Please look directly at the camera.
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
      statusEl.className = 'text-center text-sm font-bold text-rose-400 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Izinkan akses kamera');
      captureBtn.disabled = true;
      return;
    }

    captureBtn.addEventListener('click', async () => {
      captureBtn.disabled = true;
      captureBtn.textContent = '⏳ SCANNING FACE...';
      playBiometricSfx('tick');
      statusEl.textContent = 'Scanning face. Please look directly at the camera...';

      const w = videoEl.videoWidth || 640;
      const h = videoEl.videoHeight || 480;
      canvasEl.width = w;
      canvasEl.height = h;
      const ctx = canvasEl.getContext('2d');
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoEl, 0, 0, w, h);

      try {
        const scan = await window.verifyHumanFaceAndExtractDescriptor(canvasEl);
        if (!scan.valid) {
          playBiometricSfx('denied');
          speakBotVoice('Scan failed. Please adjust your position and try again.');
          if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-rose-500';
          statusEl.className = 'text-center text-sm font-bold text-rose-400 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
          statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
          captureBtn.disabled = false;
          captureBtn.textContent = '📸 COBA DAFTARKAN ULANG';
          return;
        }

        const photoBase64 = canvasEl.toDataURL('image/jpeg', 0.85);
        playBiometricSfx('granted');
        if (hudCircle) hudCircle.className = 'qmaps-hud-circle qmaps-hud-circle-enroll border-4 border-emerald-400 shadow-[0_0_45px_rgba(16,185,129,0.75)]';
        statusEl.className = 'text-center text-sm font-extrabold text-emerald-300 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
        statusEl.textContent = 'Face recognized. Identity verified. Access granted. Welcome back, To The Q-maps System';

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
        playBiometricSfx('denied');
        speakBotVoice('Scan failed. Please adjust your position and try again.');
        statusEl.className = 'text-center text-sm font-bold text-rose-400 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
        statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
        captureBtn.disabled = false;
        captureBtn.textContent = '📸 COBA LAGI';
      }
    });
  };

  // =========================================================================
  // 4B. MODAL VERIFIKASI & LOGIN WAJAH (HAMPIR FULLSCREEN + LASER + SUARA BOT)
  // =========================================================================
  window.openQmapsFaceLoginModal = async function (optionalNik, onMatchedSuccess) {
    injectBiometricScannerStyles();
    stopFaceAuthCamera();
    const targetNik = String(optionalNik || '').trim();

    playBiometricSfx('init');
    speakBotVoice('Verifying your credential. Scanning face. Please look directly at the camera.');

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 font-sans">
        <div class="qmaps-face-modal-card rounded-2xl bg-slate-900 border border-sky-400/50 shadow-2xl overflow-hidden text-white">
          <div class="px-5 py-3 bg-gradient-to-r from-slate-900 via-[#1E3A5F] to-slate-900 border-b border-white/10 flex items-center justify-between shrink-0">
            <div class="flex items-center gap-2.5">
              <span class="text-lg">🤳</span>
              <div>
                <div class="text-sm font-extrabold tracking-wider uppercase text-sky-300">FACE BIOMETRIC LOGIN</div>
                <div class="text-xs text-slate-300">${targetNik ? 'Verifikasi NIK: ' + targetNik : 'Biometric Face Scanner'}</div>
              </div>
            </div>
            <button type="button" onclick="closeQmapsFaceAuthModal()" class="w-9 h-9 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer">✕</button>
          </div>

          <div class="qmaps-face-modal-body">
            <div id="faHudCircle" class="qmaps-hud-circle border-4 border-sky-400/90 qmaps-hud-ring-active">
              <video id="faVideoEl" autoplay playsinline muted class="w-full h-full object-cover scale-x-[-1]"></video>
              <div class="qmaps-scan-grid pointer-events-none absolute inset-0"></div>
              <div id="faLaserBeam" class="qmaps-laser-beam"></div>
              <div class="pointer-events-none absolute inset-3 rounded-full border-2 border-dashed border-amber-300/80 animate-spin" style="animation-duration:8s;"></div>
            </div>

            <div id="faStatusEl" class="text-center text-sm font-bold text-sky-200 min-h-[40px] flex items-center justify-center px-3 max-w-xl">
              Verifying Your Credential...
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const statusEl = document.getElementById('faStatusEl');
    const videoEl = document.getElementById('faVideoEl');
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
        statusEl.className = 'text-center text-sm font-bold text-rose-400 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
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
        statusEl.className = 'text-center text-sm font-bold text-amber-300 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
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

      statusEl.textContent = 'Scanning face. Please look directly at the camera.';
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

      const runScan = async () => {
        if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;
        attempts++;
        playBiometricSfx('tick');

        const scan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (scan.valid) {
          detectedAnyHumanFace = true;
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
            scanLoopRunning = false;
            playBiometricSfx('granted');
            if (laserBeam) laserBeam.style.display = 'none';
            if (hudCircle) {
              hudCircle.className = 'qmaps-hud-circle border-4 border-emerald-400 shadow-[0_0_45px_rgba(16,185,129,0.75)]';
            }
            statusEl.className = 'text-center text-sm font-extrabold text-emerald-400 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
            statusEl.textContent = 'Face recognized. Identity verified. Access granted. Welcome back, To The Q-maps System';

            await speakBotVoice(
              'Face recognized. Identity verified. Access granted. Welcome back to the Q-maps System.'
            );

            stopFaceAuthCamera();
            if (typeof onMatchedSuccess === 'function') onMatchedSuccess(bestMatch);
            return;
          }
        }

        if (attempts >= 18) {
          scanLoopRunning = false;
          playBiometricSfx('denied');
          if (laserBeam) laserBeam.style.display = 'none';
          if (hudCircle) {
            hudCircle.className = 'qmaps-hud-circle border-4 border-rose-500 shadow-[0_0_45px_rgba(239,68,68,0.65)]';
          }
          statusEl.className = 'text-center text-sm font-extrabold text-rose-400 min-h-[40px] flex items-center justify-center px-3 max-w-xl';

          if (detectedAnyHumanFace) {
            statusEl.textContent = 'Face not recognized. Access denied.';
            speakBotVoice('Face not recognized. Access denied.');
          } else {
            statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
            speakBotVoice('Scan failed. Please adjust your position and try again.');
          }
          return;
        }

        statusEl.textContent = `Scanning face (${attempts}/18). Please look directly at the camera...`;
        setTimeout(runScan, 620);
      };

      setTimeout(runScan, 650);
    } catch (err) {
      playBiometricSfx('denied');
      speakBotVoice('Scan failed. Please adjust your position and try again.');
      statusEl.className = 'text-center text-sm font-bold text-rose-400 min-h-[40px] flex items-center justify-center px-3 max-w-xl';
      statusEl.textContent = 'Scan failed. Please adjust your position and try again.';
    }
  };
})();
