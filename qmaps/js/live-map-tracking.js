// =========================================================================
// QMAPS MODULE: LIVE MAP TRACKING, REAL GPS 3D NAVIGATION & OSM ROUTING
// File: qmaps/js/live-map.js
// Sumber data customer: /api/cust_detail (Cust Detail Inquiry)
// Pergerakan: 100% GPS Asli Perangkat (tanpa animasi/fake movement)
// =========================================================================
(function () {
  window.__QMAPS_LIVE_MAP_LOADED__ = true;

  // =======================================================================
  // 1. IKON KENDARAAN 3D (ROTASI 360° MULUS DI ATAS PETA MIRING 3D)
  // =======================================================================
  window.getGoCarVan3DSvg = function (w = 56, h = 76) {
    return `
      <svg viewBox="0 0 110 140" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 12px 10px rgba(2,6,23,0.48));" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="v3dRoof" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="55%" stop-color="#F1F5F9"/>
            <stop offset="100%" stop-color="#CBD5E1"/>
          </linearGradient>
          <linearGradient id="v3dBody" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#94A3B8"/>
            <stop offset="100%" stop-color="#334155"/>
          </linearGradient>
          <linearGradient id="v3dGlass" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#0F172A"/>
            <stop offset="50%" stop-color="#1E3A8A"/>
            <stop offset="100%" stop-color="#38BDF8"/>
          </linearGradient>
          <linearGradient id="v3dBeam" x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.65"/>
            <stop offset="100%" stop-color="#FEF08A" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <!-- Sorot Lampu Depan -->
        <polygon points="30,22 14,-22 96,-22 80,22" fill="url(#v3dBeam)" />
        <!-- Bayangan Bodi 3D (Ekstrusi Bawah) -->
        <ellipse cx="55" cy="84" rx="34" ry="48" fill="#020617" opacity="0.34"/>
        <!-- Roda -->
        <rect x="19" y="34" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <rect x="81" y="34" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <rect x="19" y="88" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <rect x="81" y="88" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <!-- Sasis / Ekstrusi Samping Bodi -->
        <rect x="23" y="20" width="64" height="106" rx="20" fill="url(#v3dBody)" stroke="#1E293B" stroke-width="1.6"/>
        <!-- Spion -->
        <path d="M23 44 L11 48 L13 55 L23 51 Z" fill="#FFFFFF" stroke="#0284C7" stroke-width="1.5"/>
        <path d="M87 44 L99 48 L97 55 L87 51 Z" fill="#FFFFFF" stroke="#0284C7" stroke-width="1.5"/>
        <!-- Atap 3D Mengkilap -->
        <rect x="27" y="13" width="56" height="100" rx="18" fill="url(#v3dRoof)" stroke="#64748B" stroke-width="1.4"/>
        <!-- Lampu Depan -->
        <path d="M31 18 Q38 14 45 19 L42 23 L30 22 Z" fill="#FEF08A" stroke="#F59E0B" stroke-width="0.9"/>
        <path d="M79 18 Q72 14 65 19 L68 23 L80 22 Z" fill="#FEF08A" stroke="#F59E0B" stroke-width="0.9"/>
        <!-- Kaca Depan -->
        <path d="M31 37 Q55 28 79 37 L74 56 Q55 51 36 56 Z" fill="url(#v3dGlass)"/>
        <path d="M36 39 Q48 34 60 36 L55 52 Q45 50 38 52 Z" fill="#FFFFFF" opacity="0.18"/>
        <!-- Panel Atap Tengah -->
        <rect x="33" y="58" width="44" height="42" rx="7" fill="#FFFFFF" stroke="#7DD3FC" stroke-width="1.4"/>
        <rect x="34" y="59" width="4.5" height="40" rx="2" fill="#0284C7"/>
        <rect x="71.5" y="59" width="4.5" height="40" rx="2" fill="#0284C7"/>
        <text x="55" y="83" text-anchor="middle" fill="#0369A1" font-family="system-ui,sans-serif" font-weight="900" font-size="12" letter-spacing="1.4">ESSE</text>
        <!-- Kaca Belakang -->
        <path d="M37 102 Q55 106 73 102 L76 111 Q55 115 34 111 Z" fill="url(#v3dGlass)"/>
        <!-- Lampu Rem Merah -->
        <rect x="30" y="118" width="14" height="4.5" rx="2" fill="#EF4444" stroke="#7F1D1D" stroke-width="0.8"/>
        <rect x="66" y="118" width="14" height="4.5" rx="2" fill="#EF4444" stroke="#7F1D1D" stroke-width="0.8"/>
      </svg>
    `;
  };

  window.getPoliceCar3DSvg = function (w = 52, h = 72) {
    return `
      <svg viewBox="0 0 110 140" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 12px 10px rgba(2,6,23,0.48));" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="p3dBeam" x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.58"/>
            <stop offset="100%" stop-color="#FEF08A" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <polygon points="30,22 16,-18 94,-18 80,22" fill="url(#p3dBeam)" />
        <ellipse cx="55" cy="84" rx="34" ry="48" fill="#020617" opacity="0.38"/>
        <rect x="19" y="34" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <rect x="81" y="34" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <rect x="19" y="88" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <rect x="81" y="88" width="10" height="22" rx="4.5" fill="#0F172A"/>
        <rect x="23" y="20" width="64" height="106" rx="20" fill="#1E293B" stroke="#0F172A" stroke-width="1.6"/>
        <rect x="27" y="13" width="56" height="100" rx="18" fill="#F8FAFC" stroke="#475569" stroke-width="1.4"/>
        <path d="M31 16 Q55 11 79 16 L75 37 Q55 33 35 37 Z" fill="#0F172A"/>
        <path d="M31 38 Q55 32 79 38 L74 55 Q55 51 36 55 Z" fill="#1E293B"/>
        <rect x="33" y="57" width="44" height="42" rx="8" fill="#FFFFFF" stroke="#64748B" stroke-width="1.2"/>
        <rect x="31" y="66" width="48" height="10" rx="4" fill="#020617"/>
        <rect x="33.5" y="68" width="17" height="6" rx="2" fill="#EF4444"/>
        <rect x="52" y="68" width="6" height="6" rx="1" fill="#FFFFFF"/>
        <rect x="59.5" y="68" width="17" height="6" rx="2" fill="#2563EB"/>
        <text x="55" y="90" text-anchor="middle" fill="#0F172A" font-family="system-ui,sans-serif" font-weight="900" font-size="9.5" letter-spacing="1.2">POLICE</text>
        <path d="M35 100 Q55 104 75 100 L77 111 Q55 115 33 111 Z" fill="#0F172A"/>
        <rect x="30" y="118" width="14" height="4.5" rx="2" fill="#EF4444"/>
        <rect x="66" y="118" width="14" height="4.5" rx="2" fill="#EF4444"/>
      </svg>
    `;
  };

  window.getGoRideMotor3DSvg = function (w = 46, h = 64) {
    return `
      <svg viewBox="0 0 92 128" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 10px 8px rgba(2,6,23,0.45));" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="m3dBeam" x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.6"/>
            <stop offset="100%" stop-color="#FEF08A" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <polygon points="37,18 22,-18 70,-18 55,18" fill="url(#m3dBeam)" />
        <ellipse cx="46" cy="70" rx="22" ry="42" fill="#020617" opacity="0.34"/>
        <rect x="41" y="14" width="10" height="24" rx="5" fill="#0F172A"/>
        <rect x="40" y="84" width="12" height="24" rx="5" fill="#0F172A"/>
        <path d="M36 25 Q46 17 56 25 L54 39 L38 39 Z" fill="#0284C7" stroke="#082F49" stroke-width="1.3"/>
        <rect x="21" y="36" width="50" height="5.5" rx="2.7" fill="#1E293B"/>
        <path d="M34 67 L58 67 L54 94 L38 94 Z" fill="#0284C7" stroke="#082F49" stroke-width="1.3"/>
        <rect x="26" y="43" width="40" height="31" rx="15" fill="#0369A1" stroke="#082F49" stroke-width="1.3"/>
        <circle cx="46" cy="54" r="14.5" fill="#38BDF8" stroke="#082F49" stroke-width="1.4"/>
        <path d="M34 48 Q46 41 58 48 Q55 53 46 52 Q37 53 34 48 Z" fill="#020617"/>
      </svg>
    `;
  };

  window.getRedMotor3DSvg = function (w = 34, h = 46) {
    return `
      <svg viewBox="0 0 92 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="47" cy="64" rx="22" ry="42" fill="#020617" opacity="0.34"/>
        <rect x="41" y="12" width="10" height="24" rx="5" fill="#0F172A"/>
        <path d="M36 23 Q46 15 56 23 L54 37 L38 37 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.2"/>
        <rect x="21" y="34" width="50" height="5.5" rx="2.7" fill="#1E293B"/>
        <rect x="40" y="82" width="12" height="24" rx="5" fill="#0F172A"/>
        <path d="M34 65 L58 65 L54 92 L38 92 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.2"/>
        <rect x="26" y="41" width="40" height="31" rx="15" fill="#991B1B" stroke="#7F1D1D" stroke-width="1.3"/>
        <circle cx="46" cy="52" r="14.5" fill="#EF4444" stroke="#7F1D1D" stroke-width="1.4"/>
        <path d="M34 46 Q46 39 58 46 Q55 51 46 50 Q37 51 34 46 Z" fill="#020617"/>
      </svg>
    `;
  };

  window.getRedVan3DSvg = function (w = 36, h = 52) {
    return `
      <svg viewBox="0 0 110 130" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="56" cy="74" rx="34" ry="50" fill="#020617" opacity="0.36"/>
        <rect x="24" y="18" width="62" height="102" rx="18" fill="#7F1D1D" stroke="#450A0A" stroke-width="1.5"/>
        <rect x="27" y="13" width="56" height="98" rx="16" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.3"/>
        <path d="M31 35 Q55 28 79 35 L75 53 Q55 49 35 53 Z" fill="#0F172A"/>
        <rect x="33" y="55" width="44" height="44" rx="7" fill="#FEE2E2" stroke="#991B1B" stroke-width="1.3"/>
        <text x="55" y="81" text-anchor="middle" fill="#991B1B" font-family="system-ui,sans-serif" font-weight="900" font-size="12">OFF</text>
      </svg>
    `;
  };

  window.getOutletStoreSvg = function (status, isSelectedTarget = false) {
    let awningDark = '#DC2626', awningLight = '#FCA5A5', wallStroke = '#991B1B', doorFill = '#EF4444';
    if (status === 'Sukses') {
      awningDark = '#059669'; awningLight = '#6EE7B7'; wallStroke = '#065F46'; doorFill = '#10B981';
    } else if (status === 'Pending') {
      awningDark = '#D97706'; awningLight = '#FDE68A'; wallStroke = '#92400E'; doorFill = '#F59E0B';
    }
    if (isSelectedTarget) {
      awningDark = '#0284C7'; awningLight = '#BAE6FD'; wallStroke = '#0C4A6E'; doorFill = '#0EA5E9';
    }
    const size = isSelectedTarget ? 30 : 24;
    return `
      <svg viewBox="0 0 44 44" width="${size}" height="${size}" style="width:${size}px;height:${size}px;display:block;filter:drop-shadow(0 4px 5px rgba(2,6,23,0.35));" xmlns="http://www.w3.org/2000/svg">
        <rect x="7" y="16" width="30" height="22" rx="2.5" fill="#FFFFFF" stroke="${wallStroke}" stroke-width="2"/>
        <rect x="11" y="21" width="10" height="8" rx="1.2" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/>
        <rect x="24" y="21" width="9" height="16" rx="1.2" fill="${doorFill}" stroke="${wallStroke}" stroke-width="1.3"/>
        <path d="M4 15 L8 7 L36 7 L40 15 Z" fill="${awningDark}" stroke="${wallStroke}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M13 7 L11 15 L17 15 L18 7 Z" fill="${awningLight}"/>
        <path d="M26 7 L27 15 L33 15 L31 7 Z" fill="${awningLight}"/>
      </svg>
    `;
  };

  // =======================================================================
  // 2. RUMUS JARAK, BEARING & ESTIMASI PERJALANAN
  // =======================================================================
  window.calcDistanceMeters = function (lat1, lon1, lat2, lon2) {
    if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return null;
    const R = 6371000;
    const toRad = deg => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  window.calcBearingDegrees = function (lat1, lon1, lat2, lon2) {
    const toRad = deg => (deg * Math.PI) / 180;
    const toDeg = rad => (rad * 180) / Math.PI;
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x =
      Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
      Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  };

  window.formatDistanceText = function (meters) {
    if (meters === null || isNaN(meters)) return 'Koordinat belum diisi';
    if (meters < 1000) return `${meters} m`;
    return `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
  };

  window.formatTravelEstimate = function (meters) {
    if (meters === null || isNaN(meters)) return 'Jarak tidak tersedia';
    const roadMeters = Math.round(meters * 1.25);
    const distStr = roadMeters < 1000 ? `${roadMeters} m` : `${(roadMeters / 1000).toFixed(1).replace('.', ',')} km`;
    const totalMins = Math.max(1, Math.round((roadMeters / 1000) / 40 * 60));
    const timeStr = totalMins < 60 ? `${totalMins} mnt` : `${Math.floor(totalMins / 60)} jam ${totalMins % 60} mnt`;
    return `${distStr} • ±${timeStr}`;
  };

  // =======================================================================
  // 3. STATE, REAL GPS TRACKER & MODE PERSPEKTIF 3D
  // =======================================================================
  let vehicleMarker = null;
  let outletMarkersLayer = null;
  let srMarkersLayer = null;
  let cctvMarkersLayer = null;
  let whMarkersLayer = null;
  let srLaserLayer = null;
  let routeOutlinePolyline = null;
  let routePolyline = null;
  let isFetchingRoute = false;
  let realGpsWatchId = null;
  let lastGpsFix = null;
  let lastVehicleViewKey = '';
  let is3dTiltActive = false;
  let isFollowDeviceMode = false;
  let smoothMoveRaf = null;

  let radarDetectorMuted = localStorage.getItem('qmaps_radar_muted') === '1';
  let radarDetectionRadiusMeters = Number(localStorage.getItem('qmaps_radar_radius_m') || 1000);
  let currentRosterFilter = 'ALL';
  let currentOutletSubFilter = 'ALL';
  let isMapLeftDrawerHidden = localStorage.getItem('qmaps_map_drawer_hidden') === '1';

  const QMAPS_WAREHOUSE_LOCATIONS = [
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410452, lng: 114.672451 },
    { code: 'BTL', name: 'Batulicin_Wh', label: 'WH BATULICIN', lat: -3.415696, lng: 115.977721 },
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384557 }
  ];

  function inject3dNavStyles() {
    if (document.getElementById('qmaps-3d-nav-style')) return;
    const style = document.createElement('style');
    style.id = 'qmaps-3d-nav-style';
    style.textContent = `
      #mapContainerBox {
        perspective: 950px;
        overflow: hidden;
      }
      #gojekLiveMap {
        transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        transform-origin: 50% 62%;
        will-change: transform;
      }
      #gojekLiveMap.qmaps-nav-3d-active {
        transform: rotateX(40deg) scale(1.18) translateY(-6%);
      }
      #gojekLiveMap .vehicle-rotator {
        transition: transform 0.35s linear;
        transform-origin: center center;
        will-change: transform;
      }
    `;
    document.head.appendChild(style);
  }

  window.setMap3DNavigationTilt = function (enable) {
    inject3dNavStyles();
    is3dTiltActive = Boolean(enable);
    const mapEl = document.getElementById('gojekLiveMap');
    if (mapEl) mapEl.classList.toggle('qmaps-nav-3d-active', is3dTiltActive);
    const btn = document.getElementById('qmapsToggle3dBtn');
    if (btn) {
      btn.textContent = is3dTiltActive ? '3D ON' : '3D';
      btn.style.background = is3dTiltActive ? '#4F46E5' : 'rgba(15,23,42,0.72)';
      btn.style.color = '#FFFFFF';
    }
    setTimeout(() => { if (window.gojekMap) window.gojekMap.invalidateSize(false); }, 580);
  };

  function ensure3dToggleButton() {
    const mapBox = document.getElementById('mapContainerBox');
    if (!mapBox || document.getElementById('qmapsToggle3dBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'qmapsToggle3dBtn';
    btn.type = 'button';
    btn.textContent = is3dTiltActive ? '3D ON' : '3D';
    btn.title = 'Aktifkan / Matikan Kemiringan Peta 3D';
    btn.style.cssText = 'position:absolute;right:12px;bottom:64px;z-index:45;height:32px;padding:0 10px;border-radius:8px;background:rgba(15,23,42,0.72);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.3);color:#fff;font-size:10px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.28);';
    btn.onclick = () => window.setMap3DNavigationTilt(!is3dTiltActive);
    mapBox.appendChild(btn);
  }

  function isUserVanUnit() {
    const unitStr = (state.currentUser && state.currentUser.unit) ? state.currentUser.unit.toUpperCase() : 'MOTOR';
    return unitStr.includes('VAN') || unitStr.includes('MOBIL') || unitStr.includes('CAR');
  }

  function isFieldStaffPosition(posRaw) {
    const p = String(posRaw || '').toUpperCase().replace(/\s+/g, '-').trim();
    return p === 'SR' || p.startsWith('SR-') || p === 'DRIVER' || p === 'MD';
  }

  function getMapElementZoomScale() {
    if (!window.gojekMap) return 1;
    const z = window.gojekMap.getZoom();
    if (z >= 16) return 1.0;
    if (z === 15) return 0.85;
    if (z === 14) return 0.72;
    if (z === 13) return 0.60;
    if (z === 12) return 0.50;
    if (z >= 10) return 0.40;
    if (z >= 8) return 0.32;
    return 0.25;
  }

  function parseLatlongCust(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || s === '-') return null;
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }

  // Interpolasi halus HANYA di antara 2 titik GPS asli perangkat
  function smoothGlideToRealGps(fromLat, fromLng, toLat, toLng, headingDeg) {
    if (smoothMoveRaf) cancelAnimationFrame(smoothMoveRaf);
    const start = performance.now();
    const duration = 650;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const curLat = fromLat + (toLat - fromLat) * ease;
      const curLng = fromLng + (toLng - fromLng) * ease;
      window.updateVehicleOnMap(curLat, curLng, headingDeg, isFollowDeviceMode);
      if (t < 1) {
        smoothMoveRaf = requestAnimationFrame(step);
      } else {
        smoothMoveRaf = null;
      }
    };
    smoothMoveRaf = requestAnimationFrame(step);
  }

  window.startRealDeviceGpsTracking = function (recenter = false) {
    if (!navigator.geolocation) {
      if (typeof showToast === 'function') showToast('Perangkat ini tidak mendukung GPS Geolocation.', 'warning');
      return;
    }
    if (recenter) isFollowDeviceMode = true;

    if (realGpsWatchId !== null) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, heading } = pos.coords;
          state.lat = latitude;
          state.lng = longitude;
          const nextHeading = (heading !== null && !isNaN(heading)) ? heading : state.heading;
          window.updateVehicleOnMap(latitude, longitude, nextHeading, true);
          if (state.selectedTargetOutletId) window.drawRouteToTargetOutlet(latitude, longitude);
        },
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
      return;
    }

    realGpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, heading, speed } = pos.coords;
        const prev = lastGpsFix;
        let nextHeading = state.heading || 0;

        if (heading !== null && !isNaN(heading) && (speed === null || speed > 0.4)) {
          nextHeading = heading;
        } else if (prev) {
          const movedMeters = calcDistanceMeters(prev.lat, prev.lng, latitude, longitude);
          if (movedMeters !== null && movedMeters >= 2) {
            nextHeading = calcBearingDegrees(prev.lat, prev.lng, latitude, longitude);
          }
        }

        state.lat = latitude;
        state.lng = longitude;
        state.heading = nextHeading;
        lastGpsFix = { lat: latitude, lng: longitude };

        if (prev) {
          const distJump = calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0;
          if (distJump >= 1 && distJump <= 250) {
            smoothGlideToRealGps(prev.lat, prev.lng, latitude, longitude, nextHeading);
          } else {
            window.updateVehicleOnMap(latitude, longitude, nextHeading, isFollowDeviceMode);
          }
        } else {
          window.updateVehicleOnMap(latitude, longitude, nextHeading, true);
        }

        // Perbarui garis rute secara real-time saat perangkat berpindah
        if (state.selectedTargetOutletId && prev) {
          const moved = calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0;
          if (moved >= 12) window.drawRouteToTargetOutlet(latitude, longitude);
        }
      },
      (err) => {
        if (err && err.code === 1 && typeof showToast === 'function') {
          showToast('Izin lokasi GPS ditolak. Aktifkan GPS perangkat untuk pelacakan real-time.', 'warning');
        }
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
  };

  // Alias kompatibilitas dengan dashboard-shell.js
  window.startLiveGpsTracking = window.startRealDeviceGpsTracking;

  window.getActiveTargetOutletInfo = function (userLat, userLng) {
    if (userLat === null || userLng === null) return null;
    if (state.selectedTargetOutletId) {
      const chosen = state.outlets.find(
        o => String(o.id) === String(state.selectedTargetOutletId) && o.lat !== null && o.lng !== null && !isNaN(o.lat) && !isNaN(o.lng)
      );
      if (chosen) {
        return { outlet: chosen, distance: calcDistanceMeters(userLat, userLng, chosen.lat, chosen.lng), isManual: true };
      }
      state.selectedTargetOutletId = null;
    }
    return null;
  };

  window.fitMapToUserAndTargetOutlet = function (userLat, userLng, forceZoom = false) {
    if (!window.gojekMap || userLat === null || userLng === null) return;
    if (!forceZoom && state.hasAutoZoomedToNearest) return;
    state.hasAutoZoomedToNearest = true;

    const targetInfo = getActiveTargetOutletInfo(userLat, userLng);
    if (targetInfo && targetInfo.outlet && targetInfo.outlet.lat !== null && targetInfo.outlet.lng !== null) {
      const bounds = L.latLngBounds([[userLat, userLng], [targetInfo.outlet.lat, targetInfo.outlet.lng]]);
      if (bounds.isValid()) {
        window.gojekMap.fitBounds(bounds, { paddingTopLeft: [60, 65], paddingBottomRight: [60, 65], maxZoom: 18, animate: true, duration: 0.7 });
        return;
      }
    }
    window.gojekMap.setView([userLat, userLng], 18, { animate: false });
  };

  window.clearRouteLayers = function () {
    if (!window.gojekMap) return;
    if (routeOutlinePolyline) { window.gojekMap.removeLayer(routeOutlinePolyline); routeOutlinePolyline = null; }
    if (routePolyline) { window.gojekMap.removeLayer(routePolyline); routePolyline = null; }
  };

  window.goToSelectedOutlet = function (outletId) {
    const target = state.outlets.find(o => String(o.id) === String(outletId));
    if (!target || target.lat === null || target.lng === null) {
      if (typeof showToast === 'function') showToast('Koordinat outlet tidak valid.', 'warning');
      return;
    }
    state.selectedTargetOutletId = String(target.id);
    isFollowDeviceMode = true;
    window.setMap3DNavigationTilt(true);
    if (window.gojekMap) window.gojekMap.closePopup();
    renderOutletsOnMap(false);

    if (state.lat !== null && state.lng !== null) {
      fitMapToUserAndTargetOutlet(state.lat, state.lng, true);
      window.drawRouteToTargetOutlet(state.lat, state.lng);
      window.startRealDeviceGpsTracking(true);
    } else if (window.gojekMap) {
      window.gojekMap.setView([target.lat, target.lng], 17, { animate: false });
    }
    if (typeof showToast === 'function') showToast(`Rute aktif ke ${target.id} – ${target.name} (GPS Perangkat Real-Time)`, 'success');
  };

  window.focusOutletOnMap = function (outletId) {
    window.goToSelectedOutlet(outletId);
  };

  window.drawRouteToTargetOutlet = async function (userLat, userLng) {
    if (!window.gojekMap) return;
    const targetInfo = getActiveTargetOutletInfo(userLat, userLng);
    if (!targetInfo || !targetInfo.outlet) { clearRouteLayers(); return; }
    const targetOutlet = targetInfo.outlet;
    if (isFetchingRoute) return;
    isFetchingRoute = true;
    try {
      const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${userLng},${userLat};${targetOutlet.lng},${targetOutlet.lat}?overview=full&geometries=geojson`);
      const data = await res.json();
      clearRouteLayers();
      if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
        const coords = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
        const fullCoords = [[userLat, userLng], ...coords, [targetOutlet.lat, targetOutlet.lng]];
        routeOutlinePolyline = L.polyline(fullCoords, { color: '#1E1B4B', weight: 8, opacity: 0.72 }).addTo(window.gojekMap);
        routePolyline = L.polyline(fullCoords, { color: '#4F46E5', weight: 5, opacity: 0.96 }).addTo(window.gojekMap);

        // Hadapkan kendaraan ke titik awal jalan rute sambil menunggu perangkat mulai bergerak
        if (fullCoords.length >= 2 && (!lastGpsFix || (calcDistanceMeters(lastGpsFix.lat, lastGpsFix.lng, userLat, userLng) || 0) < 2)) {
          const initialBearing = calcBearingDegrees(fullCoords[0][0], fullCoords[0][1], fullCoords[1][0], fullCoords[1][1]);
          window.updateVehicleOnMap(userLat, userLng, initialBearing, false);
        }
      }
    } catch (_) {} finally { isFetchingRoute = false; }
  };

  // =======================================================================
  // 4. LAYER PICKER & INISIALISASI MAP (DEFAULT: OPENSTREETMAP + CANVAS)
  // =======================================================================
  window.toggleMapLayerPicker = function () {
    const bar = document.getElementById('mapLayerPickerBar');
    if (bar) {
      document.getElementById('radarRadiusMenu')?.classList.add('hidden');
      bar.classList.toggle('hidden');
    }
  };

  window.selectMapBaseLayer = function (layerKey) {
    if (!window.gojekMap || !window.mapBaseLayers || !window.mapBaseLayers[layerKey]) return;
    if (window.activeBaseLayerKey && window.mapBaseLayers[window.activeBaseLayerKey]) {
      window.gojekMap.removeLayer(window.mapBaseLayers[window.activeBaseLayerKey]);
    }
    window.mapBaseLayers[layerKey].addTo(window.gojekMap);
    window.activeBaseLayerKey = layerKey;

    if (window.satelliteRoadLabelsLayer && window.satelliteLabelsLayer) {
      if (layerKey === 'satellite') {
        if (!window.gojekMap.hasLayer(window.satelliteRoadLabelsLayer)) window.satelliteRoadLabelsLayer.addTo(window.gojekMap);
        if (!window.gojekMap.hasLayer(window.satelliteLabelsLayer)) window.satelliteLabelsLayer.addTo(window.gojekMap);
      } else {
        if (window.gojekMap.hasLayer(window.satelliteRoadLabelsLayer)) window.gojekMap.removeLayer(window.satelliteRoadLabelsLayer);
        if (window.gojekMap.hasLayer(window.satelliteLabelsLayer)) window.gojekMap.removeLayer(window.satelliteLabelsLayer);
      }
    }
  };

  window.toggleMapOverlayLayer = function (overlayKey) {
    if (!window.gojekMap || overlayKey !== 'traffic' || !window.trafficOverlayLayer) return;
    window.isTrafficOverlayActive = !window.isTrafficOverlayActive;
    if (window.isTrafficOverlayActive) {
      window.trafficOverlayLayer.addTo(window.gojekMap);
      if (typeof showToast === 'function') showToast('Layer Traffic diaktifkan', 'success');
    } else {
      window.gojekMap.removeLayer(window.trafficOverlayLayer);
      if (typeof showToast === 'function') showToast('Layer Traffic dinonaktifkan', 'info');
    }
  };

  window.initGojekMap = function () {
    inject3dNavStyles();
    if (window.gojekMap) {
      ensure3dToggleButton();
      setTimeout(() => window.gojekMap.invalidateSize(), 150);
      return;
    }
    const mapEl = document.getElementById('gojekLiveMap');
    if (!mapEl) return;

    const startLat = state.lat !== null ? state.lat : -3.31943;
    const startLng = state.lng !== null ? state.lng : 114.59075;
    const isWebDesktop = typeof isAndroidApkEnvironment === 'function' ? !isAndroidApkEnvironment() : true;

    const map = L.map('gojekLiveMap', {
      center: [startLat, startLng],
      zoom: 17,
      minZoom: 2,
      maxZoom: 22,
      worldCopyJump: true,
      preferCanvas: true,
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: isWebDesktop,
      fadeAnimation: isWebDesktop,
      markerZoomAnimation: false
    });
    window.gojekMap = map;
    if (typeof gojekMap !== 'undefined') gojekMap = map;

    window.mapBaseLayers = {
      default: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxNativeZoom: 19, maxZoom: 21 }),
      dark: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxNativeZoom: 19, maxZoom: 21, className: 'qmaps-dark-tiles' }),
      satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 17, maxZoom: 21 }),
      terrain: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxNativeZoom: 17, maxZoom: 21 }),
      transit: L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', { maxNativeZoom: 19, maxZoom: 21 }),
      biking: L.tileLayer('https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', { maxNativeZoom: 19, maxZoom: 21 })
    };

    window.satelliteRoadLabelsLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      { maxNativeZoom: 17, maxZoom: 22, opacity: 0.9, pane: 'overlayPane' }
    );
    window.satelliteLabelsLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxNativeZoom: 17, maxZoom: 22, opacity: 1, pane: 'overlayPane' }
    );

    // Default: OpenStreetMap (Gratis, Ringan & Detail)
    window.activeBaseLayerKey = 'default';
    window.mapBaseLayers.default.addTo(map);

    window.trafficOverlayLayer = L.tileLayer('https://mt0.google.com/vt/lyrs=h@159000000,traffic|seconds_into_week:-1&style=3&x={x}&y={y}&z={z}', {
      maxNativeZoom: 19,
      maxZoom: 22,
      opacity: 0.85
    });

    outletMarkersLayer = L.layerGroup().addTo(map);
    srMarkersLayer = L.layerGroup().addTo(map);
    cctvMarkersLayer = L.layerGroup().addTo(map);
    whMarkersLayer = L.layerGroup().addTo(map);

    // Matikan auto-follow saat user menggeser peta secara manual
    map.on('dragstart', () => {
      isFollowDeviceMode = false;
    });

    map.on('zoomend', () => {
      const el = document.getElementById('gojekLiveMap');
      if (el) el.classList.toggle('show-outlet-labels', map.getZoom() >= 16);
      if (state.lat !== null && state.lng !== null) updateVehicleOnMap(state.lat, state.lng, state.heading, false);
      renderOutletsOnMap(false);
      renderSrPointsOnMap();
      renderWarehouseMarkersOnMap();
    });

    map.on('moveend', () => {
      if (state.isSupervisorOrAbove) renderOutletsOnMap(false);
    });

    ensure3dToggleButton();

    if (state.lat !== null && state.lng !== null) {
      updateVehicleOnMap(state.lat, state.lng, state.heading, true);
    }
    renderOutletsOnMap(false);
    renderSrPointsOnMap();
    renderWarehouseMarkersOnMap();
    window.syncLiveMapCustomersFromCustDetail();
    window.startRealDeviceGpsTracking(false);
    setTimeout(() => { if (window.gojekMap) window.gojekMap.invalidateSize(true); }, 250);
  };

  // =======================================================================
  // 5. VEHICLE, PEER SR, OUTLET & WAREHOUSE MARKERS
  // =======================================================================
  function buildVehiclePopupHtml() {
    const u = state.currentUser || {};
    const regCode = u.region || '-';
    const userName = u.name || 'User Aktif';
    const unitLabel = (u.unit || 'MOTOR').toUpperCase();
    const whLabel = u.wh || '-';
    const posLabel = u.position || '-';
    const coordLabel = (state.lat !== null && state.lng !== null)
      ? `${state.lat.toFixed(5)}, ${state.lng.toFixed(5)}`
      : (u.loginLocation || 'Menunggu GPS');

    return `
      <div style="font-family:'Plus Jakarta Sans',sans-serif;min-width:175px;line-height:1.35;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
          <span style="background:#0284C7;color:#FFFFFF;font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;">USER: ${regCode}</span>
          <span style="background:#E0F2FE;color:#0369A1;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px;">${unitLabel}</span>
        </div>
        <div style="font-size:12px;font-weight:800;color:#0F172A;margin-top:2px;">${userName}</div>
        <div style="font-size:10px;color:#475569;margin-top:2px;">${posLabel} • <b>${whLabel}</b></div>
        <div style="font-size:9.5px;font-family:monospace;color:#059669;font-weight:700;margin-top:4px;padding-top:4px;border-top:1px solid #E2E8F0;">📍 ${coordLabel}</div>
      </div>
    `;
  }

  window.updateVehicleOnMap = function (lat, lng, headingDeg = null, centerMap = false) {
    if (!window.gojekMap || lat === null || lng === null) return;
    if (headingDeg !== null && !isNaN(headingDeg)) state.heading = headingDeg;

    const pos = (state.currentUser && state.currentUser.position) ? String(state.currentUser.position).trim().toUpperCase() : '';
    const isStandardSr = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    const isVan = isUserVanUnit();
    const viewKey = `${isStandardSr}|${isVan}`;
    const vehicleSvg = !isStandardSr ? getPoliceCar3DSvg() : (isVan ? getGoCarVan3DSvg() : getGoRideMotor3DSvg());

    const regText = (state.currentUser && state.currentUser.region) ? state.currentUser.region : 'REG';
    const zScale = getMapElementZoomScale();
    const baseVehScale = 0.85 * zScale;
    const showOwnBadge = !window.gojekMap || window.gojekMap.getZoom() >= 10;

    if (!vehicleMarker) {
      const iconHtml = `
        <div id="ownVehicleScaleBox" style="width:96px;height:108px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transform:scale(${baseVehScale.toFixed(3)});transform-origin:center center;">
          <div id="floatingVehicleRegBadge" style="display:${showOwnBadge ? 'block' : 'none'};margin-bottom:2px;padding:1.5px 9px;border-radius:999px;background:rgba(15,23,42,0.62);color:#FFFFFF;font-size:9.5px;font-weight:800;border:1px solid rgba(125,211,252,0.7);white-space:nowrap;">${regText}</div>
          <div style="position:relative;width:78px;height:82px;display:flex;align-items:center;justify-content:center;">
            <div class="qmaps-red-radar-circle" style="width:68px;height:68px;"></div>
            <div id="vehicleRotator" class="vehicle-rotator" style="position:relative;z-index:10;display:flex;align-items:center;justify-content:center;transform:rotate(${state.heading}deg);">${vehicleSvg}</div>
          </div>
        </div>
      `;
      const customIcon = L.divIcon({ html: iconHtml, className: 'gojek-vehicle-wrapper', iconSize: [96, 108], iconAnchor: [48, 64] });
      vehicleMarker = L.marker([lat, lng], { icon: customIcon, zIndexOffset: 1000 }).bindPopup(buildVehiclePopupHtml()).addTo(window.gojekMap);
      lastVehicleViewKey = viewKey;
    } else {
      vehicleMarker.setLatLng([lat, lng]);
      if (vehicleMarker.isPopupOpen()) {
        vehicleMarker.setPopupContent(buildVehiclePopupHtml());
      }
      const scaleBox = document.getElementById('ownVehicleScaleBox');
      if (scaleBox) scaleBox.style.transform = `scale(${baseVehScale.toFixed(3)})`;
      const rotator = document.getElementById('vehicleRotator');
      if (rotator) {
        if (viewKey !== lastVehicleViewKey) {
          rotator.innerHTML = vehicleSvg;
          lastVehicleViewKey = viewKey;
        }
        rotator.style.transform = `rotate(${state.heading}deg)`;
      }
    }

    if (centerMap) {
      window.gojekMap.panTo([lat, lng], { animate: true, duration: 0.4 });
    }
  };

  window.renderWarehouseMarkersOnMap = function () {
    if (!window.gojekMap || !whMarkersLayer) return;
    whMarkersLayer.clearLayers();
    const zScale = getMapElementZoomScale();

    QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const whIcon = L.divIcon({
        html: `<div style="padding:2px 8px;border-radius:999px;background:rgba(2,6,23,0.85);color:#7DD3FC;font-size:9px;font-weight:800;border:1px solid #38BDF8;white-space:nowrap;transform:scale(${zScale.toFixed(3)});">🏢 ${wh.code} • WH</div>`,
        className: 'gojek-vehicle-wrapper',
        iconSize: [80, 24],
        iconAnchor: [40, 12]
      });
      L.marker([wh.lat, wh.lng], { icon: whIcon, zIndexOffset: 920 })
        .bindPopup(`<b>${wh.name}</b><br>📍 ${wh.lat.toFixed(6)}, ${wh.lng.toFixed(6)}`)
        .addTo(whMarkersLayer);
    });
  };

  window.renderCctvPointsOnMap = function () {
    if (!window.gojekMap || !cctvMarkersLayer) return;
    cctvMarkersLayer.clearLayers();
  };

  window.getOutletStatusColor = function (status, isTarget = false) {
    if (isTarget) return '#0284C7';
    if (status === 'Sukses') return '#10B981';
    if (status === 'Pending') return '#F59E0B';
    return '#EF4444';
  };

  window.renderOutletsOnMap = function (recalcRoute = true) {
    if (!window.gojekMap || !outletMarkersLayer) return;
    outletMarkersLayer.clearLayers();

    const currentZoom = window.gojekMap.getZoom();
    const mapBounds = window.gojekMap.getBounds().pad(0.2);
    const useLightweightDots = currentZoom <= 13;
    const MAX_MAP_MARKERS = currentZoom <= 11 ? 300 : 180;
    let renderedCount = 0;

    (state.outlets || []).forEach(outlet => {
      if (outlet.lat === null || outlet.lng === null || isNaN(outlet.lat) || isNaN(outlet.lng)) return;

      const isKpp = String(outlet.kppStatus || '').trim().toUpperCase() === 'KPP';
      if (currentOutletSubFilter === 'KPP' && !isKpp) return;
      if (currentOutletSubFilter === 'NON_KPP' && isKpp) return;

      if (renderedCount >= MAX_MAP_MARKERS) return;
      if (state.outlets.length > 100 && !mapBounds.contains([outlet.lat, outlet.lng])) return;
      renderedCount++;

      const idStr = String(outlet.id);
      const safeId = idStr.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const isTarget = Boolean(state.selectedTargetOutletId && String(state.selectedTargetOutletId) === idStr);
      const fillColor = isKpp && !isTarget
        ? '#059669'
        : getOutletStatusColor(outlet.status, isTarget);

      const distMeters = (state.lat !== null && state.lng !== null)
        ? calcDistanceMeters(state.lat, state.lng, outlet.lat, outlet.lng)
        : null;
      const distInfo = distMeters !== null ? `<br><span style="color:#0369A1;font-weight:700;">📏 ${formatTravelEstimate(distMeters)}</span>` : '';

      // Hanya tombol Direct Rute di dalam aplikasi (tanpa tombol/link Google Maps)
      const popupHtml = `
        <div style="font-family:sans-serif;min-width:175px;line-height:1.4;">
          <b>${idStr} • ${outlet.name || '-'}</b><br>
          <span style="font-size:10px;color:#475569;">REG: <b>${outlet.reg || '-'}</b> • Status: ${outlet.status || '-'}</span>
          ${distInfo}
          <div style="margin-top:8px;">
            <button type="button" onclick="window.goToSelectedOutlet('${safeId}')"
              style="width:100%;padding:6px 10px;border:none;border-radius:6px;background:#4F46E5;color:#FFFFFF;font-size:10.5px;font-weight:800;cursor:pointer;">
              🧭 Direct Rute (3D Live GPS)
            </button>
          </div>
        </div>
      `;

      let layerObj = null;
      if (useLightweightDots) {
        layerObj = L.circleMarker([outlet.lat, outlet.lng], {
          radius: isTarget ? 5.5 : 3.8,
          fillColor,
          color: '#FFFFFF',
          weight: 0.9,
          fillOpacity: 0.92,
          opacity: 0.92
        }).bindPopup(popupHtml).addTo(outletMarkersLayer);
      } else {
        const iconHtml = getOutletStoreSvg(outlet.status, isTarget);
        const labelHtml = `<span style="font-size:8.5px;font-weight:800;color:#0F172A;background:rgba(255,255,255,0.88);padding:0 4px;border-radius:4px;white-space:nowrap;">${idStr}</span>`;

        const pinIcon = L.divIcon({
          html: `<div style="display:flex;flex-direction:column;align-items:center;">${labelHtml}${iconHtml}</div>`,
          className: 'gojek-vehicle-wrapper',
          iconSize: [76, 42],
          iconAnchor: [38, 38]
        });
        layerObj = L.marker([outlet.lat, outlet.lng], { icon: pinIcon, zIndexOffset: isTarget ? 800 : 0 })
          .bindPopup(popupHtml)
          .addTo(outletMarkersLayer);
      }

      // Klik ikon customer langsung menggambar rute di peta
      layerObj.on('click', () => {
        if (state.lat !== null && state.lng !== null) {
          state.selectedTargetOutletId = idStr;
          window.drawRouteToTargetOutlet(state.lat, state.lng);
        }
      });
    });

    if (recalcRoute && state.lat !== null && state.lng !== null && state.selectedTargetOutletId) {
      window.drawRouteToTargetOutlet(state.lat, state.lng);
    }
  };

  // =======================================================================
  // 6. RADAR, PEER SR & DRAWER ROSTER
  // =======================================================================
  function parseLatLngFlexible(u) {
    if (!u || typeof u !== 'object') return null;
    const directLat = Number(u.lat ?? u.latitude);
    const directLng = Number(u.lng ?? u.longitude);
    if (!isNaN(directLat) && !isNaN(directLng) && (directLat !== 0 || directLng !== 0)) {
      return { lat: directLat, lng: directLng };
    }
    const rawStr = String(u.login_location || u.loginLocation || '').trim();
    const match = rawStr.match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
    if (match) return { lat: Number(match[1]), lng: Number(match[2]) };
    return null;
  }

  window.isUserActiveToday = function (u) {
    if (!u) return false;
    const rawDate = String(u.loginDate || '').trim();
    if (!rawDate || rawDate === '-' || rawDate.toLowerCase().includes('belum')) return false;
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = String(now.getFullYear());
    return rawDate.includes(`${dd}/${mm}/${yyyy}`) || rawDate.includes(`${yyyy}-${mm}-${dd}`);
  };

  window.updateUserStatusListSummary = function () {
    const users = Array.isArray(state.srPoints) ? state.srPoints : [];
    const activeCount = users.filter(u => isUserActiveToday(u)).length;
    const nonActiveCount = users.length - activeCount;
    if (typeof setSafeText === 'function') {
      setSafeText('drawerUserActiveBadge', activeCount);
      setSafeText('drawerUserNonActiveBadge', nonActiveCount);
      setSafeText('rosterCountAll', users.length);
      setSafeText('rosterCountAct', activeCount);
      setSafeText('rosterCountNon', nonActiveCount);
    }
  };

  window.syncLiveActiveUsersFromServer = async function () {
    if (!state.currentUser) return;
    try {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) return;
      const json = await resp.json();
      const rows = Array.isArray(json.users) ? json.users : [];
      if (rows.length === 0) return;

      state.srPoints = rows.map(u => {
        const coords = parseLatLngFlexible(u);
        return {
          nik: String(u.nik || '').trim(),
          name: u.name_sr || u.name || u.region || '-',
          position: u.position || '',
          amo: u.amo || '-',
          region: u.region || '-',
          wh: u.wh || '-',
          nikLeader: String(u.nik_leader || '').trim(),
          leader: u.leader || '-',
          unit: u.unit || 'MOTOR',
          profileUrl: u.profile_url || '',
          loginDate: String(u.login_date || '').trim() || '-',
          isLoggedIn: Boolean(coords),
          lat: coords ? coords.lat : null,
          lng: coords ? coords.lng : null
        };
      });
      updateUserStatusListSummary();
      renderSrPointsOnMap();
    } catch (_) {}
  };

  setInterval(() => {
    if (state.currentUser && !document.hidden) syncLiveActiveUsersFromServer();
  }, 25000);

  window.renderSrPointsOnMap = function () {
    if (!window.gojekMap || !srMarkersLayer) return;
    srMarkersLayer.clearLayers();
    if (!srLaserLayer) srLaserLayer = L.layerGroup().addTo(window.gojekMap);
    else srLaserLayer.clearLayers();

    const u = state.currentUser || {};
    const myNik = String(u.nik || '').trim();
    const zScale = getMapElementZoomScale();

    (state.srPoints || []).forEach(sr => {
      if (sr.lat === null || sr.lng === null || String(sr.nik || '').trim() === myNik) return;
      const posUp = String(sr.position || '').toUpperCase().trim();
      const isAct = isUserActiveToday(sr);
      const isVan = String(sr.unit || '').toUpperCase().includes('VAN');
      const svg = !isFieldStaffPosition(posUp)
        ? getPoliceCar3DSvg(34, 48)
        : (isAct ? (isVan ? getGoCarVan3DSvg(34, 48) : getGoRideMotor3DSvg(34, 48)) : (isVan ? getRedVan3DSvg(34, 48) : getRedMotor3DSvg(34, 48)));

      const srIcon = L.divIcon({
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:scale(${zScale.toFixed(3)});"><span style="padding:1px 6px;border-radius:999px;background:rgba(15,23,42,0.75);color:#fff;font-size:8.5px;font-weight:800;white-space:nowrap;">${sr.region} • ${sr.name}</span>${svg}</div>`,
        className: 'gojek-vehicle-wrapper',
        iconSize: [96, 80],
        iconAnchor: [48, 65]
      });

      L.marker([sr.lat, sr.lng], { icon: srIcon, zIndexOffset: 900 })
        .bindPopup(`<b>${sr.name}</b> (${posUp} • ${sr.region})<br>WH: ${sr.wh}<br>📍 ${sr.lat.toFixed(5)}, ${sr.lng.toFixed(5)}`)
        .addTo(srMarkersLayer);
    });
  };

  window.toggleRadarRadiusMenu = function (e) {
    if (e) e.stopPropagation();
    document.getElementById('mapLayerPickerBar')?.classList.add('hidden');
    document.getElementById('radarRadiusMenu')?.classList.toggle('hidden');
  };

  window.setRadarDetectionRadius = function (meters) {
    radarDetectionRadiusMeters = Number(meters) || 1000;
    localStorage.setItem('qmaps_radar_radius_m', String(radarDetectionRadiusMeters));
    const lbl = document.getElementById('radarRadiusBtnLabel');
    if (lbl) lbl.textContent = radarDetectionRadiusMeters >= 9999999 ? 'ALL' : `${radarDetectionRadiusMeters / 1000}KM`;
    document.getElementById('radarRadiusMenu')?.classList.add('hidden');
    renderSrPointsOnMap();
  };

  window.toggleRadarDetectorMute = function () {
    radarDetectorMuted = !radarDetectorMuted;
    localStorage.setItem('qmaps_radar_muted', radarDetectorMuted ? '1' : '0');
    document.getElementById('radarUnmuteIcon')?.classList.toggle('hidden', radarDetectorMuted);
    document.getElementById('radarMuteIcon')?.classList.toggle('hidden', !radarDetectorMuted);
  };

  window.toggleMapLeftDrawer = function () {
    isMapLeftDrawerHidden = !isMapLeftDrawerHidden;
    localStorage.setItem('qmaps_map_drawer_hidden', isMapLeftDrawerHidden ? '1' : '0');
    const drawer = document.getElementById('mapLeftControlDrawer');
    if (drawer) drawer.style.transform = isMapLeftDrawerHidden ? 'translateX(-44px)' : 'translateX(0px)';
  };

  window.closeAllMapSubDrawers = function () {
    ['userRosterSubDrawer', 'outletRosterSubDrawer'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
  };

  window.toggleUserRosterSubDrawer = function (e) {
    if (e) e.stopPropagation();
    const sub = document.getElementById('userRosterSubDrawer');
    if (!sub) return;
    document.getElementById('outletRosterSubDrawer')?.classList.add('hidden');
    const willOpen = sub.classList.contains('hidden');
    sub.classList.toggle('hidden', !willOpen);
    sub.classList.toggle('flex', willOpen);
  };

  window.toggleOutletRosterSubDrawer = function (e) {
    if (e) e.stopPropagation();
    const sub = document.getElementById('outletRosterSubDrawer');
    if (!sub) return;
    document.getElementById('userRosterSubDrawer')?.classList.add('hidden');
    const willOpen = sub.classList.contains('hidden');
    sub.classList.toggle('hidden', !willOpen);
    sub.classList.toggle('flex', willOpen);
    if (willOpen) renderOutletSubDrawerList();
  };

  window.setOutletSubDrawerFilter = function (mode) {
    currentOutletSubFilter = mode;
    renderOutletSubDrawerList();
    renderOutletsOnMap(false);
  };

  window.setUserRosterFilter = function (mode) {
    currentRosterFilter = mode;
    renderSrPointsOnMap();
  };

  window.renderOutletSubDrawerList = function () {
    const container = document.getElementById('outletSubDrawerCardsContainer');
    if (!container) return;
    const q = (document.getElementById('subDrawerOutletSearchInput')?.value || '').trim().toLowerCase();
    const list = (state.outlets || []).filter(o => {
      const isKpp = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
      if (currentOutletSubFilter === 'KPP' && !isKpp) return false;
      if (currentOutletSubFilter === 'NON_KPP' && isKpp) return false;
      return !q || String(o.id || '').toLowerCase().includes(q) || String(o.name || '').toLowerCase().includes(q);
    }).slice(0, 80);

    container.innerHTML = list.map(o => `
      <div onclick="goToSelectedOutlet('${String(o.id).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg bg-slate-950/40 hover:bg-slate-950/65 border border-white/15 cursor-pointer">
        <div class="text-[8.5px] text-amber-200 truncate">${o.id}</div>
        <div class="text-[9px] text-white truncate">${o.name}</div>
        <div class="text-[7.5px] text-sky-300 truncate">${o.reg} • ${o.category}</div>
      </div>
    `).join('');
  };

  // =======================================================================
  // 7. MUAT DATA CUSTOMER LANGSUNG DARI /api/cust_detail (CUST DETAIL INQUIRY)
  // =======================================================================
  window.syncLiveMapCustomersFromCustDetail = async function () {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') return;
    try {
      const resp = await fetch(`/api/cust_detail?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const json = await resp.json();
      const rows = Array.isArray(json?.rows) ? json.rows : [];
      if (!rows.length) return;

      const mappedOutlets = rows.map((r, idx) => {
        const c = parseLatlongCust(r.latlong);
        const idVal = String(r.customer || `CUST_${idx + 1}`).trim();
        return {
          id: idVal,
          customer: idVal,
          name: r.company || idVal,
          company: r.company || '',
          amo: r.amo || '',
          wh: r.ws_name || '',
          reg: String(r.region || '').trim().toUpperCase(),
          channel: r.ch || '',
          category: r.ch || '',
          cycle: r.cycle || '',
          kppStatus: r.kpp_status || '',
          status: r.kpp_status || '-',
          srNik: r.sr_nik || '',
          srName: r.sr_name || '',
          leader: r.leader_name || '',
          phone: r.phone || '',
          address: r.address || '',
          city: r.city || '',
          lat: c ? c.lat : null,
          lng: c ? c.lng : null,
          latlong: r.latlong || ''
        };
      });

      if (typeof state !== 'undefined' && state) state.outlets = mappedOutlets;
      if (window.state) window.state.outlets = mappedOutlets;

      if (typeof setSafeText === 'function') {
        setSafeText('drawerOutletCountBadge', mappedOutlets.length);
        setSafeText('subDrawerOutletTotalLabel', `${mappedOutlets.length.toLocaleString('id-ID')} Outlet`);
      }

      if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
      if (typeof renderOutletSubDrawerList === 'function') renderOutletSubDrawerList();
    } catch (_) {}
  };
})();