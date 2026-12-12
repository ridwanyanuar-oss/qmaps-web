// =========================================================================
// QMAPS MODULE: REAL-TIME GPS TRACKER, WH DEFAULT FALLBACK & D1 SYNC
// =========================================================================
(function () {
  window.__QMAPS_GPS_TRACKER_LOADED__ = true;

  let lastSyncedCoords = '';
  let lastGpsUiUpdate = 0;
  let lastValidGpsTimestamp = 0;
  let gpsWatchId = null;

  function ensureGpsLockOverlayDom() {
    if (document.getElementById('gpsLockOverlay')) return;
    const html = `
      <div id="gpsLockOverlay" class="hidden fixed inset-0 z-[2000] bg-slate-950/95 backdrop-blur-sm text-white flex-col items-center justify-center text-center p-6">
        <div class="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-3xl mb-3 animate-pulse">📍</div>
        <h3 class="text-base font-extrabold tracking-wide uppercase text-white">Izin Lokasi &amp; Kamera Wajib Aktif</h3>
        <p id="gpsLockReason" class="text-xs text-slate-300 mt-2 mb-5 max-w-[320px] leading-relaxed">Klik tombol di bawah untuk mengaktifkan Lokasi &amp; Kamera.</p>
        <button type="button" onclick="requestCameraAndLocationTogether()" class="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg cursor-pointer">📍📷 Izinkan Lokasi &amp; Kamera</button>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);
  }

  window.isAndroidApkEnvironment = function () {
    return Boolean(window.QMapsAndroid) || /; wv\)/i.test(navigator.userAgent || '');
  };

  window.lockAppScreen = function (reasonText) {
    if (!window.isAndroidApkEnvironment()) {
      window.unlockAppScreen();
      return;
    }
    ensureGpsLockOverlayDom();
    state.gpsLocked = false;
    const overlay = document.getElementById('gpsLockOverlay');
    const reasonEl = document.getElementById('gpsLockReason');
    if (reasonEl && reasonText) reasonEl.textContent = reasonText;
    overlay?.classList.remove('hidden');
    overlay?.classList.add('flex');
  };

  window.unlockAppScreen = function () {
    const overlay = document.getElementById('gpsLockOverlay');
    overlay?.classList.add('hidden');
    overlay?.classList.remove('flex');
  };

  window.requestCameraAndLocationTogether = function () {
    if (window.isAndroidApkEnvironment() && window.QMapsAndroid && typeof window.QMapsAndroid.openLocationSettings === 'function') {
      window.QMapsAndroid.openLocationSettings();
      return;
    }
    window.startLiveGpsTracking();
  };

  window.resolveDefaultWhCoordinates = function () {
    let savedUser = state.currentUser;
    if (!savedUser) {
      try { savedUser = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) {}
    }
    const norm = String((savedUser && (savedUser.wh || savedUser.amo)) || '').toUpperCase();
    if (norm.includes('BANJARMASIN')) return { lat: -3.410452, lng: 114.672451, label: 'Banjarmasin_Wh' };
    if (norm.includes('BATULICIN')) return { lat: -3.415696, lng: 115.977721, label: 'Batulicin_Wh' };
    if (norm.includes('HULU SUNGAI')) return { lat: -2.569187, lng: 115.384557, label: 'Hulu Sungai_Wh' };
    return { lat: -3.410452, lng: 114.672451, label: 'Banjarmasin_Wh' };
  };

  window.fallbackToIpNetworkLocation = function (loginGpsText) {
    if (lastValidGpsTimestamp > 0) return;
    const whCoords = window.resolveDefaultWhCoordinates();
    state.lat = whCoords.lat;
    state.lng = whCoords.lng;
    state.gpsLocked = true;
    const coordText = `${state.lat.toFixed(6)}, ${state.lng.toFixed(6)}`;
    if (loginGpsText) {
      loginGpsText.textContent = `${coordText} • WH Default (${whCoords.label})`;
      loginGpsText.className = 'text-sky-200 font-semibold truncate';
    }
    if (typeof setSafeText === 'function') {
      setSafeText('modalGpsStatus', coordText);
      setSafeText('profLoginLocation', coordText);
    }
  };

  window.syncLocationToSheets = function (region, lat, lng) {
    const userNik = (state.currentUser && state.currentUser.nik) ? String(state.currentUser.nik).trim() : '';
    fetch('https://ktng.asia/api/update-location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nik: userNik, region, lat: String(lat), lng: String(lng), deviceId: state.deviceId })
    }).catch(() => {});
  };

  function handleGpsSuccess(position) {
    const nowMs = Date.now();
    const newLat = position.coords.latitude;
    const newLng = position.coords.longitude;
    if (!newLat || !newLng || isNaN(newLat) || isNaN(newLng) || (newLat === 0 && newLng === 0)) return;

    lastValidGpsTimestamp = nowMs;
    window.unlockAppScreen();

    const distMoved = (state.lat !== null && state.lng !== null && typeof calcDistanceMeters === 'function')
      ? calcDistanceMeters(state.lat, state.lng, newLat, newLng)
      : Infinity;
    if (state.gpsLocked && distMoved < 5 && (nowMs - lastGpsUiUpdate < 5000)) return;
    lastGpsUiUpdate = nowMs;

    state.prevLat = state.lat;
    state.prevLng = state.lng;
    state.lat = newLat;
    state.lng = newLng;
    state.gpsLocked = true;

    const coordFormatted = `${state.lat.toFixed(5)}, ${state.lng.toFixed(5)}`;
    const loginGpsText = document.getElementById('loginGpsStatusText');
    if (loginGpsText) {
      loginGpsText.textContent = `${coordFormatted} • Lock-Location`;
      loginGpsText.className = 'text-emerald-200 font-bold truncate';
    }
    if (typeof setSafeText === 'function') {
      setSafeText('modalGpsStatus', coordFormatted);
      setSafeText('profLoginLocation', coordFormatted);
    }

    if (state.currentUser) {
      state.currentUser.loginLocation = coordFormatted;
      if (typeof updateVehicleOnMap === 'function') {
        updateVehicleOnMap(state.lat, state.lng, state.heading, !state.hasAutoZoomedToNearest);
      }
      if (coordFormatted !== lastSyncedCoords) {
        lastSyncedCoords = coordFormatted;
        window.syncLocationToSheets(state.currentUser.region, state.lat, state.lng);
      }
    }
  }

  function handleGpsError() {
    if (!window.isAndroidApkEnvironment()) {
      window.unlockAppScreen();
      window.fallbackToIpNetworkLocation(document.getElementById('loginGpsStatusText'));
    } else {
      window.lockAppScreen('Lokasi perangkat mati atau izin ditolak. Klik tombol di bawah untuk mengaktifkan lokasi.');
    }
  }

  window.startLiveGpsTracking = async function () {
    if (!('geolocation' in navigator)) {
      window.fallbackToIpNetworkLocation(document.getElementById('loginGpsStatusText'));
      return;
    }
    if (gpsWatchId !== null) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
    const geoOptions = { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 };
    navigator.geolocation.getCurrentPosition(handleGpsSuccess, handleGpsError, geoOptions);
    gpsWatchId = navigator.geolocation.watchPosition(handleGpsSuccess, handleGpsError, geoOptions);
  };

  window.hasValidHardwareGps = function () {
    return lastValidGpsTimestamp > 0;
  };
})();
