// =========================================================================
// QMAPS MODULE: PROFILE CAMERA WITH HUMAN FACE VERIFICATION
// =========================================================================
(function () {
  if (window.__QMAPS_PROFILE_CAM_LOADED__) return;
  window.__QMAPS_PROFILE_CAM_LOADED__ = true;

  const ADMIN_AUTH_TOKEN = 'QMAPS_SYNC_2027';

  let profCamStream = null;
  let capturedDataUrl = '';
  let capturedFaceDescriptor = '';

  function stopProfCamera() {
    if (profCamStream) {
      profCamStream.getTracks().forEach(t => t.stop());
      profCamStream = null;
    }
  }

  window.closeProfileCameraModal = function () {
    stopProfCamera();
    document.getElementById('qmapsProfileCamModal')?.remove();
  };

  window.openProfileCameraModal = async function () {
    window.closeProfileCameraModal();
    capturedDataUrl = '';
    capturedFaceDescriptor = '';

    const modalHtml = `
      <div id="qmapsProfileCamModal" class="fixed inset-0 z-[2147483645] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
        <div class="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-2xl overflow-hidden text-xs">
          <div class="bg-[#2B547E] text-white px-4 py-2.5 font-extrabold flex items-center justify-between">
            <span>📷 Verifikasi Wajah &amp; Foto Profil</span>
            <button type="button" onclick="closeProfileCameraModal()" class="text-white/80 hover:text-white font-bold cursor-pointer">✕</button>
          </div>

          <div class="p-4 space-y-3 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
            <div class="relative w-full aspect-square max-w-[270px] mx-auto rounded-xl overflow-hidden border-2 border-sky-500 bg-black shadow-inner">
              <video id="profCamVideo" autoplay playsinline muted class="w-full h-full object-cover scale-x-[-1]"></video>
              <canvas id="profCamCanvas" class="hidden w-full h-full object-cover"></canvas>
              <div class="pointer-events-none absolute inset-6 rounded-full border-2 border-dashed border-amber-300/80"></div>
            </div>

            <div id="profCamStatusBox" class="rounded-lg px-3 py-2 text-center font-bold text-[11px] bg-sky-50 dark:bg-slate-900 border border-sky-200 dark:border-slate-700 text-sky-800 dark:text-sky-300">
              Posisikan wajah Anda di tengah bingkai kamera.
            </div>

            <div class="flex items-center justify-center gap-2 pt-1">
              <button type="button" id="profCamCaptureBtn" class="flex-1 py-2.5 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-extrabold cursor-pointer">
                📸 Ambil &amp; Scan Wajah
              </button>
              <button type="button" id="profCamRetakeBtn" class="hidden py-2.5 px-3 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold cursor-pointer">
                ↻ Ulangi
              </button>
              <button type="button" id="profCamSaveBtn" class="hidden flex-1 py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer">
                💾 Simpan Verified Profile
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const videoEl = document.getElementById('profCamVideo');
    const canvasEl = document.getElementById('profCamCanvas');
    const statusBox = document.getElementById('profCamStatusBox');
    const captureBtn = document.getElementById('profCamCaptureBtn');
    const retakeBtn = document.getElementById('profCamRetakeBtn');
    const saveBtn = document.getElementById('profCamSaveBtn');

    try {
      profCamStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 640, height: 640 },
        audio: false
      });
      videoEl.srcObject = profCamStream;
      await videoEl.play();
    } catch (err) {
      statusBox.className = 'rounded-lg px-3 py-2 text-center font-bold text-[11px] bg-rose-50 border border-rose-300 text-rose-700';
      statusBox.textContent = 'Kamera tidak dapat diakses: ' + (err?.message || 'Izinkan kamera di browser');
      captureBtn.disabled = true;
      return;
    }

    captureBtn.addEventListener('click', async () => {
      captureBtn.disabled = true;
      captureBtn.textContent = '⏳ Memindai Wajah AI...';
      statusBox.className = 'rounded-lg px-3 py-2 text-center font-bold text-[11px] bg-amber-50 border border-amber-300 text-amber-800';
      statusBox.textContent = 'Mendeteksi wajah manusia asli...';

      const w = videoEl.videoWidth || 480;
      const h = videoEl.videoHeight || 480;
      canvasEl.width = w;
      canvasEl.height = h;
      const ctx = canvasEl.getContext('2d');
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoEl, 0, 0, w, h);

      try {
        await window.loadExternalScriptOnce('js/face-auth.js?v=202612251759');
        const check = await window.verifyHumanFaceAndExtractDescriptor(canvasEl);

        if (!check.valid) {
          statusBox.className = 'rounded-lg px-3 py-2 text-center font-bold text-[11px] bg-rose-50 border border-rose-300 text-rose-700';
          statusBox.textContent = '✕ ' + check.reason;
          captureBtn.disabled = false;
          captureBtn.textContent = '📸 Ambil & Scan Wajah';
          return;
        }

        capturedDataUrl = canvasEl.toDataURL('image/jpeg', 0.85);
        capturedFaceDescriptor = check.descriptorJson;

        videoEl.classList.add('hidden');
        canvasEl.classList.remove('hidden');
        captureBtn.classList.add('hidden');
        retakeBtn.classList.remove('hidden');
        saveBtn.classList.remove('hidden');

        statusBox.className = 'rounded-lg px-3 py-2 text-center font-extrabold text-[11px] bg-emerald-50 border border-emerald-300 text-emerald-700';
        statusBox.textContent = `✓ Wajah Manusia Terdeteksi (Akurasi ${Math.round(check.score * 100)}%). Klik Simpan untuk mengaktifkan Verified Profile.`;
      } catch (err) {
        statusBox.className = 'rounded-lg px-3 py-2 text-center font-bold text-[11px] bg-rose-50 border border-rose-300 text-rose-700';
        statusBox.textContent = 'Gagal memproses AI wajah: ' + (err?.message || err);
        captureBtn.disabled = false;
        captureBtn.textContent = '📸 Ambil & Scan Wajah';
      }
    });

    retakeBtn.addEventListener('click', () => {
      capturedDataUrl = '';
      capturedFaceDescriptor = '';
      canvasEl.classList.add('hidden');
      videoEl.classList.remove('hidden');
      retakeBtn.classList.add('hidden');
      saveBtn.classList.add('hidden');
      captureBtn.classList.remove('hidden');
      captureBtn.disabled = false;
      captureBtn.textContent = '📸 Ambil & Scan Wajah';
      statusBox.className = 'rounded-lg px-3 py-2 text-center font-bold text-[11px] bg-sky-50 border border-sky-200 text-sky-800';
      statusBox.textContent = 'Posisikan wajah Anda di tengah bingkai kamera.';
    });

    saveBtn.addEventListener('click', async () => {
      if (!capturedDataUrl || !capturedFaceDescriptor) return;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Menyimpan...';

      const user = (typeof state !== 'undefined' && state.currentUser)
        ? state.currentUser
        : JSON.parse(localStorage.getItem('qmaps_logged_user') || '{}');

      const apiUrl = (typeof state !== 'undefined' && state.customApiUrl)
        ? state.customApiUrl
        : 'https://script.google.com/macros/s/AKfycby7kJHM3ngpVleVvgnS5AkjrMggV77jJAYVzBDyd1K4qph5jEVZyS48j7DxG1ssXGMO/exec';

      try {
        // 1. Kirim foto + face_descriptor ke Google Apps Script (Kolom N & Kolom Z)
        const res = await fetch(apiUrl, {
          method: 'POST',
          body: JSON.stringify({
            action: 'updateProfilePhoto',
            nik: user.nik,
            name: user.name,
            imageBase64: capturedDataUrl,
            face_descriptor: capturedFaceDescriptor
          })
        });
        const json = await res.json().catch(() => ({}));
        const newProfileUrl = json.profileUrl || user.profileUrl || capturedDataUrl;

        // 2. Sinkronkan ke D1 lewat /api/users/face agar tidak menimpa kolom org_structure lainnya
        fetch('https://ktng.asia/api/users/face', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${ADMIN_AUTH_TOKEN}`
          },
          body: JSON.stringify({
            nik: user.nik,
            face_descriptor: capturedFaceDescriptor,
            profileUrl: newProfileUrl
          })
        }).catch(() => {});

        // 3. Perbarui state lokal & UI Verified Profile
        user.profileUrl = newProfileUrl;
        user.face_descriptor = capturedFaceDescriptor;
        if (typeof state !== 'undefined') state.currentUser = user;
        localStorage.setItem('qmaps_logged_user', JSON.stringify(user));

        if (typeof updateProfileUiState === 'function') {
          await updateProfileUiState(user);
        }

        window.closeProfileCameraModal();
        if (typeof showToast === 'function') {
          showToast('✓ Verified Profile aktif & data wajah tersimpan!', 'success');
        }
      } catch (err) {
        statusBox.className = 'rounded-lg px-3 py-2 text-center font-bold text-[11px] bg-rose-50 border border-rose-300 text-rose-700';
        statusBox.textContent = 'Gagal menyimpan ke server: ' + (err?.message || err);
        saveBtn.disabled = false;
        saveBtn.textContent = '💾 Simpan Verified Profile';
      }
    });
  };
})();
