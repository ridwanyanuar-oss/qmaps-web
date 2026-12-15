// =========================================================================
// QMAPS MODULE: FACE REGISTRATION, 1:1 VERIFICATION & 1:N FACE-ONLY LOGIN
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
  const MATCH_THRESHOLD = 0.45;

  let modelsReady = false;
  let loadingPromise = null;
  let activeCamStream = null;
  let scanLoopRunning = false;

  function stopFaceAuthCamera() {
    scanLoopRunning = false;
    if (activeCamStream) {
      activeCamStream.getTracks().forEach(t => t.stop());
      activeCamStream = null;
    }
    document.getElementById('qmapsFaceAuthModal')?.remove();
  }

  window.closeQmapsFaceAuthModal = stopFaceAuthCamera;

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
        reason: 'Wajah manusia tidak terdeteksi. Pastikan cahaya cukup & wajah menghadap kamera.'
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
      descriptorArr: descriptorArray,
      descriptorJson: JSON.stringify(descriptorArray)
    };
  };

  // 3. Ambil Seluruh Data User + Kolom Z (Face_Descriptor) dari Google Sheet "Lvl"
  window.fetchAllUsersWithFaceFromSheet = async function () {
    for (const sid of SHEET_IDS) {
      try {
        const url = `https://docs.google.com/spreadsheets/d/${sid}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) continue;
        const txt = await res.text();
        const match = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (!match) continue;

        const rows = JSON.parse(match[1])?.table?.rows || [];
        const users = [];
        for (const r of rows) {
          const c = r.c || [];
          const val = (idx) => String(c[idx]?.f || c[idx]?.v || '').trim();
          const nik = val(4);
          const name = val(5);
          if ((!nik && !name) || nik.toUpperCase() === 'NIK') continue;

          users.push({
            amo: val(0),
            wh: val(1),
            position: val(2),
            region: val(3),
            nik: nik,
            name: name || val(3),
            nik_leader: val(6),
            leader: val(7),
            unit: val(11) || 'MOTOR',
            profileUrl: val(13),
            whatsapp: val(14) || '-',
            face_descriptor: val(25) // Kolom Z
          });
        }
        if (users.length > 0) return users;
      } catch (_) {}
    }
    return [];
  };

  window.fetchUserFaceRecordByNik = async function (nikInput) {
    const cleanNik = String(nikInput || '').trim();
    if (!cleanNik) return null;
    const all = await window.fetchAllUsersWithFaceFromSheet();
    return all.find(u => u.nik === cleanNik) || null;
  };

  // =========================================================================
  // 4A. MODAL REGISTRASI WAJAH PERTAMA KALI (UNTUK NIK VALID YANG BELUM PUNYA WAJAH)
  // =========================================================================
  window.openFirstTimeFaceEnrollmentModal = async function (userRecord, onEnrolledSuccess) {
    stopFaceAuthCamera();

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 font-sans">
        <div class="w-full max-w-sm rounded-2xl bg-slate-900 border border-amber-400/50 shadow-2xl overflow-hidden text-white">
          <div class="px-4 py-3 bg-gradient-to-r from-slate-900 via-[#1E3A5F] to-slate-900 border-b border-white/10 flex items-center justify-between">
            <div>
              <div class="text-xs font-extrabold tracking-wider uppercase text-amber-300">Registrasi Wajah Wajib</div>
              <div class="text-[10px] text-slate-300">${userRecord.name} • NIK: <strong>${userRecord.nik}</strong></div>
            </div>
            <button type="button" onclick="closeQmapsFaceAuthModal()" class="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>

          <div class="p-4 flex flex-col items-center space-y-3">
            <div class="relative w-56 h-56 rounded-full overflow-hidden border-4 border-amber-400/80 shadow-[0_0_28px_rgba(251,191,36,0.28)] bg-black">
              <video id="faVideoEl" autoplay playsinline muted class="w-full h-full object-cover scale-x-[-1]"></video>
              <canvas id="faCanvasEl" class="hidden w-full h-full object-cover"></canvas>
            </div>

            <div id="faStatusEl" class="text-center text-xs font-bold text-amber-200 min-h-[36px] flex items-center justify-center px-2">
              NIK valid, tetapi wajah belum terdaftar. Arahkan wajah ke kamera lalu tekan tombol di bawah.
            </div>

            <button type="button" id="faEnrollCaptureBtn" class="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-extrabold text-xs uppercase tracking-wider shadow cursor-pointer">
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

    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 480 }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();
    } catch (err) {
      statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[36px] flex items-center justify-center';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Izinkan akses kamera');
      captureBtn.disabled = true;
      return;
    }

    captureBtn.addEventListener('click', async () => {
      captureBtn.disabled = true;
      captureBtn.textContent = '⏳ MEMINDAI WAJAH...';
      statusEl.textContent = 'Mendeteksi wajah manusia asli...';

      const w = videoEl.videoWidth || 480;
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
          statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[36px] flex items-center justify-center';
          statusEl.textContent = '✕ ' + scan.reason;
          captureBtn.disabled = false;
          captureBtn.textContent = '📸 COBA DAFTARKAN ULANG';
          return;
        }

        const photoBase64 = canvasEl.toDataURL('image/jpeg', 0.85);
        statusEl.className = 'text-center text-xs font-bold text-emerald-300 min-h-[36px] flex items-center justify-center';
        statusEl.textContent = '✓ Wajah valid! Menyimpan ke database biometrik...';

        const apiUrl = (typeof state !== 'undefined' && state.customApiUrl)
          ? state.customApiUrl
          : 'https://script.google.com/macros/s/AKfycby7kJHM3ngpVleVvgnS5AkjrMggV77jJAYVzBDyd1K4qph5jEVZyS48j7DxG1ssXGMO/exec';

        const res = await fetch(apiUrl, {
          method: 'POST',
          body: JSON.stringify({
            action: 'updateProfilePhoto',
            region: userRecord.region,
            nik: userRecord.nik,
            name: userRecord.name,
            imageBase64: photoBase64,
            face_descriptor: scan.descriptorJson
          })
        });
        const json = await res.json().catch(() => ({}));

        userRecord.profileUrl = json.profileUrl || userRecord.profileUrl || photoBase64;
        userRecord.face_descriptor = scan.descriptorJson;

        stopFaceAuthCamera();
        if (typeof onEnrolledSuccess === 'function') {
          await onEnrolledSuccess(userRecord);
        }
      } catch (err) {
        statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[36px] flex items-center justify-center';
        statusEl.textContent = 'Gagal menyimpan wajah: ' + (err?.message || err);
        captureBtn.disabled = false;
        captureBtn.textContent = '📸 COBA LAGI';
      }
    });
  };

  // =========================================================================
  // 4B. MODAL LOGIN WAJAH (BISA TANPA NIK [1:N] ATAU DENGAN NIK [1:1])
  // =========================================================================
  window.openQmapsFaceLoginModal = async function (optionalNik, onMatchedSuccess) {
    stopFaceAuthCamera();
    const targetNik = String(optionalNik || '').trim();

    const modalHtml = `
      <div id="qmapsFaceAuthModal" class="fixed inset-0 z-[2147483645] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 font-sans">
        <div class="w-full max-w-sm rounded-2xl bg-slate-900 border border-sky-400/50 shadow-2xl overflow-hidden text-white">
          <div class="px-4 py-3 bg-gradient-to-r from-slate-900 via-[#1E3A5F] to-slate-900 border-b border-white/10 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-base">🤳</span>
              <div>
                <div class="text-xs font-extrabold tracking-wider uppercase text-sky-300">Face Biometric Login</div>
                <div class="text-[10px] text-slate-300">${targetNik ? 'Verifikasi NIK: ' + targetNik : 'Mode Scan Wajah Otomatis (Tanpa NIK)'}</div>
              </div>
            </div>
            <button type="button" onclick="closeQmapsFaceAuthModal()" class="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>

          <div class="p-4 flex flex-col items-center space-y-3">
            <div class="relative w-56 h-56 rounded-full overflow-hidden border-4 border-sky-400/80 shadow-[0_0_30px_rgba(56,189,248,0.3)] bg-black">
              <video id="faVideoEl" autoplay playsinline muted class="w-full h-full object-cover scale-x-[-1]"></video>
              <div class="pointer-events-none absolute inset-2 rounded-full border-2 border-dashed border-amber-300/80 animate-spin" style="animation-duration:8s;"></div>
            </div>

            <div id="faStatusEl" class="text-center text-xs font-bold text-sky-200 min-h-[36px] flex items-center justify-center px-2">
              Memuat database wajah terdaftar...
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const statusEl = document.getElementById('faStatusEl');
    const videoEl = document.getElementById('faVideoEl');

    try {
      const allUsers = await window.fetchAllUsersWithFaceFromSheet();
      const candidates = targetNik
        ? allUsers.filter(u => u.nik === targetNik)
        : allUsers.filter(u => u.face_descriptor && u.face_descriptor.length > 50);

      if (targetNik && candidates.length === 0) {
        statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[36px] flex items-center justify-center';
        statusEl.textContent = 'NIK tidak ditemukan di database.';
        return;
      }

      if (targetNik && (!candidates[0].face_descriptor || candidates[0].face_descriptor.length < 50)) {
        // NIK valid tapi belum punya database wajah -> alihkan ke Registrasi Wajah!
        stopFaceAuthCamera();
        window.openFirstTimeFaceEnrollmentModal(candidates[0], onMatchedSuccess);
        return;
      }

      if (candidates.length === 0) {
        statusEl.className = 'text-center text-xs font-bold text-amber-300 min-h-[36px] flex items-center justify-center';
        statusEl.textContent = 'Belum ada akun yang mendaftarkan wajah. Masukkan NIK Anda terlebih dahulu untuk registrasi wajah awal.';
        return;
      }

      // Parse seluruh vektor wajah kandidat
      const parsedCandidates = [];
      for (const u of candidates) {
        try {
          const arr = JSON.parse(u.face_descriptor);
          if (Array.isArray(arr) && arr.length === 128) {
            parsedCandidates.push({ user: u, descriptor: arr });
          }
        } catch (_) {}
      }

      statusEl.textContent = 'Membuka kamera & model AI...';
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 480 }, audio: false }),
        window.initQmapsFaceModels()
      ]);
      activeCamStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();

      statusEl.textContent = 'Arahkan wajah Anda ke lingkaran kamera...';
      scanLoopRunning = true;
      let attempts = 0;

      const runScan = async () => {
        if (!scanLoopRunning || !document.getElementById('qmapsFaceAuthModal')) return;
        attempts++;

        const scan = await window.verifyHumanFaceAndExtractDescriptor(videoEl);
        if (scan.valid) {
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
            statusEl.className = 'text-center text-xs font-extrabold text-emerald-400 min-h-[36px] flex items-center justify-center';
            statusEl.textContent = `✓ Wajah Cocok: ${bestMatch.name} (${bestMatch.position})!`;
            setTimeout(() => {
              stopFaceAuthCamera();
              if (typeof onMatchedSuccess === 'function') onMatchedSuccess(bestMatch);
            }, 450);
            return;
          }
        }

        if (attempts >= 25) {
          scanLoopRunning = false;
          statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[36px] flex items-center justify-center';
          statusEl.textContent = scan.valid
            ? 'Wajah tidak cocok dengan database terdaftar.'
            : scan.reason;
          return;
        }

        statusEl.textContent = `Memindai wajah (${attempts}/25)... ${scan.valid ? 'Mencocokkan identitas...' : scan.reason}`;
        setTimeout(runScan, 600);
      };

      setTimeout(runScan, 650);
    } catch (err) {
      statusEl.className = 'text-center text-xs font-bold text-rose-400 min-h-[36px] flex items-center justify-center';
      statusEl.textContent = 'Kamera gagal diakses: ' + (err?.message || 'Periksa izin kamera');
    }
  };
})();
