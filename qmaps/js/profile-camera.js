// =========================================================================
// QMAPS MODULE: PROFILE CAMERA & PHOTO UPLOAD (LAZY-LOADED ON DEMAND)
// =========================================================================
(function () {
  window.__QMAPS_PROFILE_CAMERA_LOADED__ = true;

  const CAMERA_MODAL_HTML = `
  <div id="profileCameraModal" class="hidden fixed inset-0 z-[1050] bg-slate-950/85 flex items-center justify-center p-4">
    <div class="bg-white rounded-3xl w-full max-w-[360px] overflow-hidden shadow-2xl border border-slate-100">
      <div class="bg-gradient-to-r from-[#2166E5] to-[#13429E] text-white px-4 py-3 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="text-base">📷</span>
          <div>
            <h3 class="text-xs font-extrabold tracking-wide uppercase">Lengkapi Foto Profil</h3>
            <p class="text-[10px] text-blue-100">Tersimpan ke Sheet Lvl • Kolom N (Profile)</p>
          </div>
        </div>
        <button id="closeCameraModalBtn" type="button" class="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-xs font-bold cursor-pointer">✕</button>
      </div>

      <div class="p-4 space-y-3">
        <div class="relative w-full aspect-square rounded-2xl bg-slate-900 overflow-hidden border-2 border-slate-200 flex items-center justify-center">
          <video id="cameraVideoFeed" autoplay playsinline muted class="w-full h-full object-cover"></video>
          <img id="capturedPhotoPreview" alt="Hasil Foto Profil" class="hidden w-full h-full object-cover" />
          <canvas id="photoCaptureCanvas" class="hidden"></canvas>
          <div id="faceGuideOverlay" class="pointer-events-none absolute inset-6 rounded-full border-2 border-dashed border-white/60"></div>
          <button id="switchCameraFacingBtn" type="button" title="Putar Kamera Depan/Belakang" class="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-900/70 text-white border border-white/25 flex items-center justify-center text-sm shadow cursor-pointer">🔄</button>
        </div>

        <input id="nativeCameraFileInput" type="file" accept="image/*" capture="user" class="hidden" />

        <div id="cameraCaptureControls" class="grid grid-cols-2 gap-2">
          <button id="useNativeCameraBtn" type="button" class="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[11px] uppercase transition cursor-pointer">📁 Kamera HP</button>
          <button id="snapPhotoBtn" type="button" class="py-3 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-extrabold text-[11px] uppercase shadow-md shadow-blue-600/25 transition cursor-pointer">📸 Ambil Foto</button>
        </div>

        <div id="cameraConfirmControls" class="hidden grid grid-cols-2 gap-2">
          <button id="retakePhotoBtn" type="button" class="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[11px] uppercase transition cursor-pointer">Ulangi Foto</button>
          <button id="uploadProfilePhotoBtn" type="button" class="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-extrabold text-[11px] uppercase shadow-md shadow-emerald-600/25 flex items-center justify-center gap-1.5 transition cursor-pointer">
            <span id="uploadPhotoSpinner" class="hidden w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
            <span id="uploadPhotoLabel">✓ Simpan Profil</span>
          </button>
        </div>
      </div>
    </div>
  </div>
  `;

  let isCameraDomMounted = false;

  function ensureCameraModalMounted() {
    if (isCameraDomMounted || document.getElementById('profileCameraModal')) {
      isCameraDomMounted = true;
      return;
    }
    isCameraDomMounted = true;
    document.body.insertAdjacentHTML('beforeend', CAMERA_MODAL_HTML);

    document.getElementById('closeCameraModalBtn')?.addEventListener('click', window.closeProfileCameraModal);
    document.getElementById('switchCameraFacingBtn')?.addEventListener('click', () => {
      state.cameraFacingMode = state.cameraFacingMode === 'user' ? 'environment' : 'user';
      window.startCameraPreview();
    });
    document.getElementById('useNativeCameraBtn')?.addEventListener('click', () => {
      document.getElementById('nativeCameraFileInput')?.click();
    });

    document.getElementById('nativeCameraFileInput')?.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.getElementById('photoCaptureCanvas');
          const maxSize = 480;
          let w = img.width, h = img.height;
          if (w > h && w > maxSize) { h = Math.round((h * maxSize) / w); w = maxSize; }
          else if (h >= w && h > maxSize) { w = Math.round((w * maxSize) / h); h = maxSize; }
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          state.capturedBase64 = canvas.toDataURL('image/jpeg', 0.75);

          window.stopCameraStream();
          const preview = document.getElementById('capturedPhotoPreview');
          preview.src = state.capturedBase64;
          preview.classList.remove('hidden');
          document.getElementById('cameraVideoFeed').classList.add('hidden');
          document.getElementById('faceGuideOverlay').classList.add('hidden');
          document.getElementById('cameraCaptureControls').classList.add('hidden');
          document.getElementById('cameraConfirmControls').classList.remove('hidden');
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('snapPhotoBtn')?.addEventListener('click', () => {
      const video = document.getElementById('cameraVideoFeed');
      if (!video || !video.videoWidth || !video.videoHeight) {
        document.getElementById('nativeCameraFileInput')?.click();
        return;
      }
      const canvas = document.getElementById('photoCaptureCanvas');
      const size = 480;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(video.videoWidth, video.videoHeight);
      const sx = (video.videoWidth - minSide) / 2;
      const sy = (video.videoHeight - minSide) / 2;
      if (state.cameraFacingMode === 'user') {
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size);
      state.capturedBase64 = canvas.toDataURL('image/jpeg', 0.75);

      window.stopCameraStream();
      const preview = document.getElementById('capturedPhotoPreview');
      preview.src = state.capturedBase64;
      preview.classList.remove('hidden');
      video.classList.add('hidden');
      document.getElementById('faceGuideOverlay').classList.add('hidden');
      document.getElementById('cameraCaptureControls').classList.add('hidden');
      document.getElementById('cameraConfirmControls').classList.remove('hidden');
    });

    document.getElementById('retakePhotoBtn')?.addEventListener('click', () => {
      window.startCameraPreview();
    });

    document.getElementById('uploadProfilePhotoBtn')?.addEventListener('click', async () => {
      if (!state.capturedBase64 || !state.currentUser) return;
      const btn = document.getElementById('uploadProfilePhotoBtn');
      const spinner = document.getElementById('uploadPhotoSpinner');
      const label = document.getElementById('uploadPhotoLabel');
      btn.disabled = true;
      spinner.classList.remove('hidden');
      label.textContent = 'Menyimpan...';

      try {
        const response = await fetch(state.customApiUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'uploadProfilePhoto',
            region: state.currentUser.region,
            nik: state.currentUser.nik,
            imageBase64: state.capturedBase64
          })
        });
        const res = await response.json();
        if (res && res.success && res.profileUrl) {
          state.currentUser.profileUrl = res.profileUrl;
          localStorage.setItem('qmaps_logged_user', JSON.stringify(state.currentUser));
          if (typeof updateProfileUiState === 'function') updateProfileUiState(state.currentUser);
          window.closeProfileCameraModal();
          if (typeof showToast === 'function') showToast('Foto profil tersimpan ke Sheet Lvl Kolom N!', 'success');
        } else {
          if (typeof showToast === 'function') showToast((res && res.message) || 'Gagal menyimpan foto profil.', 'error');
        }
      } catch (err) {
        if (typeof showToast === 'function') showToast('Gagal mengunggah: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
        spinner.classList.add('hidden');
        label.textContent = '✓ Simpan Profil';
      }
    });
  }

  window.stopCameraStream = function () {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach(track => track.stop());
      state.cameraStream = null;
    }
    const video = document.getElementById('cameraVideoFeed');
    if (video) video.srcObject = null;
  };

  window.startCameraPreview = async function () {
    ensureCameraModalMounted();
    const video = document.getElementById('cameraVideoFeed');
    const preview = document.getElementById('capturedPhotoPreview');
    const guide = document.getElementById('faceGuideOverlay');

    state.capturedBase64 = '';
    preview?.classList.add('hidden');
    video?.classList.remove('hidden');
    guide?.classList.remove('hidden');
    document.getElementById('cameraCaptureControls')?.classList.remove('hidden');
    document.getElementById('cameraConfirmControls')?.classList.add('hidden');

    window.stopCameraStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (typeof showToast === 'function') showToast('Gunakan tombol "Kamera HP" di kiri bawah untuk memotret.', 'info');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: state.cameraFacingMode, width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false
      });
      state.cameraStream = stream;
      if (video) video.srcObject = stream;
    } catch (err) {
      if (typeof showToast === 'function') showToast('Ketuk "Kamera HP" jika pratinjau kamera langsung dibatasi perangkat.', 'warning');
    }
  };

  window.openProfileCameraModal = function () {
    ensureCameraModalMounted();
    document.getElementById('profileCameraModal')?.classList.remove('hidden');
    window.startCameraPreview();
  };

  window.closeProfileCameraModal = function () {
    window.stopCameraStream();
    document.getElementById('profileCameraModal')?.classList.add('hidden');
  };
})();
