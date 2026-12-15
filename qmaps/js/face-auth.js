// =========================================================================
// QMAPS MODULE: FACE VERIFICATION & FACE LOGIN ENGINE (100% CLIENT-SIDE)
// =========================================================================
(function () {
  if (window.__QMAPS_FACE_AUTH_LOADED__) return;
  window.__QMAPS_FACE_AUTH_LOADED__ = true;

  const FACE_API_JS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/dist/face-api.js';
  const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
  const SHEET_IDS = [
    '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqISI',
    '1UMqNSufnXIdksa_9_Gk47iaF7MSQNBdtg_UUCDUqISI'
  ];
  const MATCH_THRESHOLD = 0.46;

  let modelsReady = false;
  let loadingPromise = null;
  let faceLoginStream = null;
  let faceLoginLoopActive = false;

  // 1. Lazy-Load Model AI Wajah (Hanya diunduh saat kamera dibuka)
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

  // 2. Deteksi Wajah Manusia & Ekstrak Descriptor (128 Angka)
  window.verifyHumanFaceAndExtractDescriptor = async function (mediaEl) {
    await window.initQmapsFaceModels();

    const detections = await faceapi
      .detectAllFaces(mediaEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.55 }))
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (!detections || detections.length === 0) {
      return {
        valid: false,
        reason: 'Wajah manusia tidak terdeteksi. Pastikan wajah terlihat jelas dengan cahaya cukup.'
      };
    }

    if (detections.length > 1) {
      return {
        valid: false,
        reason: 'Terdeteksi lebih dari 1 wajah. Pastikan hanya wajah Anda sendiri di kamera.'
      };
    }

    const descriptorArray = Array.from(detections[0].descriptor).map(n => Number(n.toFixed(4)));
    return {
      valid: true,
      score: detections[0].detection.score,
      descriptorJson: JSON.stringify(descriptorArray)
    };
  };

  // 3. Bandingkan Wajah Kamera dengan Data Descriptor Tersimpan
  window.compareFaceWithSavedDescriptor = async function (mediaEl, savedDescriptorJson) {
    if (!savedDescriptorJson) {
      return { matched: false, reason: 'Akun ini belum memiliki data wajah terverifikasi.' };
    }

    const scan = await window.verifyHumanFaceAndExtractDescriptor(mediaEl);
    if (!scan.valid) {
      return { matched: false, reason: scan.reason };
    }

    let savedArr;
    try {
      savedArr = typeof savedDescriptorJson === 'string' ? JSON.parse(savedDescriptorJson) : savedDescriptorJson;
    } catch (_) {
      return { matched: false, reason: 'Format data biometrik wajah tidak valid.' };
    }

    if (!Array.isArray(savedArr) || savedArr.length !== 128) {
      return { matched: false, reason: 'Data biometrik wajah belum lengkap.' };
    }

    const currentArr = JSON.parse(scan.descriptorJson);
    const distance = faceapi.euclideanDistance(currentArr, savedArr);

    return {
      matched: distance <= MATCH_THRESHOLD,
      distance: Number(distance.toFixed(4)),
      reason: distance <= MATCH_THRESHOLD
        ? 'Wajah terverifikasi cocok!'
        : 'Wajah tidak cocok dengan pemilik NIK ini.'
    };
  };

  // 4. Ambil Data User & Kolom Z (Face_Descriptor) dari Google Sheet Tab "Lvl"
  window.fetchUserFaceRecordByNik = async function (nikInput) {
    const cleanNik = String(nikInput || '').trim();
    if (!cleanNik) return null;

    for (const sid of SHEET_IDS) {
      try {
        const url = `https://docs.google.com/spreadsheets/d/${sid}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) continue;
        const txt = await res.text();
        const match = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (!match) continue;

        const rows = JSON.parse(match[1])?.table?.rows || [];
        for (const r of rows) {
          const c = r.c || [];
          const val = (idx) => String(c[idx]?.f || c[idx]?.v || '').trim();
          if (val(4) === cleanNik) {
            return {
              amo: val(0),
              wh: val(1),
              position: val(2),
              region: val(3),
              nik: val(4),
              name: val(5),
              nik_leader: val(6),
              leader: val(7),
              unit: val(11),
              profileUrl: val(13),
              whatsapp: val(14),
              face_descriptor: val(25) // Kolom Z (Index 25)
            };
          }
        }
      } catch (_) {}
    }
    return null;
  };

  // 5. Modal Scanner Login Menggunakan Wajah
  function stopFaceLoginCamera() {
    faceLoginLoopActive = false;
    if (faceLoginStream) {
      faceLoginStream.getTracks().forEach(t => t.stop());
      faceLoginStream = null;
    }
    document.getElementById('qmapsFaceLoginModal')?.remove();
  }

  window.openQmapsFaceLoginModal = async function (nikVal, onSuccessCallback) {
    stopFaceLoginCamera();

    const modalHtml = `
      <div id="qmapsFaceLoginModal" class="fixed inset-0 z-[2147483645] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 font-sans">
        <div class="w-full max-w-sm rounded-2xl bg-slate-900 border border-sky-400/40 shadow-2xl overflow-hidden text-white">
          <div class="px-4 py-3 bg-gradient-to-r from-slate-900 via-[#1E3A5F] to-slate-900 border-b border-white/10 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-base">🤳</span>
              <div>
                <div class="text-xs font-extrabold tracking-wider uppercase text-sky-300">Face Biometric Login</div>
                <div class="text-[10px] text-slate-300">NIK: <strong id="flNikLabel">${nikVal}</strong></div>
              </div>
            </div>
            <button type="button" id="flCloseBtn" class="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>

          <div class="p-4 flex flex-col items-center space-y-3">
            <div class="relative w-56 h-56 rounded-full overflow-hidden border-4 border-sky-400/70 shadow-[0_0_30px_rgba(56,189,248,0.3)] bg-black">
              <video id="flVideoPreview" autoplay playsinline muted class="w-full h-full object-cover scale-x-[-1]"></video>
              <div id="flScanRing" class="pointer-events-none absolute inset-2 rounded-full border-2 border-dashed border-amber-300/80 animate-spin" style="animation-duration:8s;"></div>
            </div>

            <div id="flStatusText" class="text-center text-xs font-bold text-sky-200 min-h-[34px] flex items-center justify-center px-2">
              Memeriksa data biometrik akun...
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    document.getElementById('flCloseBtn')?.addEventListener('click', stopFaceLoginCamera);

    const statusEl = document.getElementById('flStatusText');
    const videoEl = document.getElementById('flVideoPreview');

    try {
      const userRecord = await window.fetchUserFaceRecordByNik(nikVal);
      if (!userRecord) {
        statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[34px] flex items-center justify-center';
        statusEl.textContent = 'NIK tidak ditemukan di database.';
        return;
      }

      if (!userRecord.face_descriptor || userRecord.face_descriptor.length < 50) {
        statusEl.className = 'text-center text-xs font-bold text-amber-300 min-h-[34px] flex items-center justify-center';
        statusEl.textContent = 'Akun ini belum verifikasi wajah. Login dengan NIK lalu klik "Ganti Foto" di Setting My Environment.';
        return;
      }

      statusEl.textContent = 'Menyiapkan kamera & model AI wajah...';
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 480 }, audio: false }),
        window.initQmapsFaceModels()
      ]);

      faceLoginStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();

      statusEl.textContent = 'Arahkan wajah Anda ke dalam lingkaran kamera...';
      faceLoginLoopActive = true;
      let attempts = 0;

      const scanLoop = async () => {
        if (!faceLoginLoopActive || !document.getElementById('qmapsFaceLoginModal')) return;
        attempts++;

        const result = await window.compareFaceWithSavedDescriptor(videoEl, userRecord.face_descriptor);
        if (result.matched) {
          faceLoginLoopActive = false;
          statusEl.className = 'text-center text-xs font-extrabold text-emerald-400 min-h-[34px] flex items-center justify-center';
          statusEl.textContent = `✓ Cocok (${userRecord.name})! Membuka sistem...`;
          setTimeout(() => {
            stopFaceLoginCamera();
            if (typeof onSuccessCallback === 'function') onSuccessCallback(userRecord);
          }, 500);
          return;
        }

        if (attempts >= 20) {
          faceLoginLoopActive = false;
          statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[34px] flex items-center justify-center';
          statusEl.textContent = result.reason || 'Verifikasi wajah gagal. Silakan coba lagi.';
          return;
        }

        statusEl.textContent = `Memindai wajah (${attempts}/20)... ${result.reason}`;
        setTimeout(scanLoop, 650);
      };

      setTimeout(scanLoop, 700);
    } catch (err) {
      statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[34px] flex items-center justify-center';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Periksa izin kamera');
    }
  };
})();
