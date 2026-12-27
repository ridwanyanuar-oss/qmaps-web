// =========================================================================
// QMAPS MODULE: CORE LIVE MAP (MAPLIBRE GL JS + GPS + ROUTING + ROBLOX 3D)
// File: qmaps/js/live-map-tracking.js
// Avatar 2D/Walk Controller & Gedung WH dikelola di live-map-icon.js
// Avatar 3D Three.js (Zero-Asset) dikelola di roblox-3d-avatar-layer.js
// Helipad, Helikopter & Game FX dikelola di live-map-game.js
// =========================================================================
(function () {
  window.__QMAPS_LIVE_MAP_LOADED__ = true;

  const MAPLIBRE_CSS = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';
  const MAPLIBRE_JS  = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';

  const BASE_JS_DIR = (function () {
    const src = document.currentScript?.src || '';
    if (src) return src.replace(/[^/]*$/, '');
    const scripts = document.querySelectorAll('script[src*="live-map-tracking"]');
    if (scripts.length) return scripts[scripts.length - 1].src.replace(/[^/]*$/, '');
    return 'qmaps/js/';
  })();

  const MAP_STYLES = {
    default: 'https://tiles.openfreemap.org/styles/liberty',
    positron: 'https://tiles.openfreemap.org/styles/positron',
    bright: 'https://tiles.openfreemap.org/styles/bright',
    osm_raster: {
      version: 8,
      sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '&copy; OpenStreetMap' } },
      layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm' }]
    }
  };

  let glMap = null, vehicleMarker = null, vehicleEl = null;
  let srMarkers = [], whMarkers = [];
  let realGpsWatchId = null, lastGpsFix = null, gpsDeniedNotified = false;
  let is3dNavActive = true, isFollowDeviceMode = true, isFetchingRoute = false;
  let moveEndDebounceTimer = null, currentOutletSubFilter = 'ALL', currentRosterFilter = 'ALL';
  let radarDetectorMuted = localStorage.getItem('qmaps_radar_muted') === '1';
  let radarDetectionRadiusMeters = Number(localStorage.getItem('qmaps_radar_radius_m') || 1000);
  let radarAudioCtx = null, radarInRangeNiks = new Set(), lastRadarBeepAt = 0;
  let isMapLeftDrawerHidden = localStorage.getItem('qmaps_map_drawer_hidden') === '1';
  let activeStyleKey = 'default';

  // Lacak ID agen 3D yang sedang aktif agar agen lama yang keluar filter bisa dihapus
  const active3dAgentIds = new Set();

  window.__QMAPS_ICONS_ENABLED__ = localStorage.getItem('qmaps_icons_enabled') !== '0';
  window.__QMAPS_GAME_ENABLED__  = localStorage.getItem('qmaps_game_enabled') !== '0';
  window.__QMAPS_VIEW_MODE__     = localStorage.getItem('qmaps_view_mode') || 'full';
  if (window.__QMAPS_VIEW_MODE__ === 'lite') is3dNavActive = false;

  // Lightweight hooks untuk komunikasi dengan live-map-icon.js & live-map-game.js
  window.__setQmapsFollowDeviceMode = (val) => { isFollowDeviceMode = Boolean(val); };
  window.__getQmapsVehicleRef = () => ({ marker: vehicleMarker, el: vehicleEl });
  window.__refreshQmapsOcclusion = () => updateMarkersOcclusion();

  const isWalkActive = () => Boolean(window.__isQmapsWalkActive?.());

  function getAppState() {
    if (!window.state) {
      window.state = (typeof state !== 'undefined' && state) ? state : { lat: null, lng: null, heading: 0, outlets: [], srPoints: [], currentUser: null, selectedTargetOutletId: null };
    }
    return window.state;
  }

  function loadScriptOnce(fileName, loadedFlag) {
    if (window[loadedFlag]) return Promise.resolve(true);
    return new Promise((resolve) => {
      const id = `qmaps-auto-${fileName.replace(/[^a-z0-9]/gi, '_')}`;
      if (document.getElementById(id)) {
        const chk = setInterval(() => { if (window[loadedFlag]) { clearInterval(chk); resolve(true); } }, 50);
        setTimeout(() => { clearInterval(chk); resolve(Boolean(window[loadedFlag])); }, 4000);
        return;
      }
      const s = document.createElement('script');
      s.id = id; s.src = `${BASE_JS_DIR}${fileName}?v=202612271614`;
      s.onload = () => resolve(true); s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function ensureSubModulesLoaded() {
    await loadScriptOnce('live-map-icon.js', '__QMAPS_ICONS_LOADED__');
    await loadScriptOnce('live-map-game.js', '__QMAPS_GAME_LOADED__');
  }

  function isLiveMapVisible() {
    const el = document.getElementById('gojekLiveMap');
    if (!el || document.hidden) return false;
    const r = el.getBoundingClientRect();
    return r.width > 50 && r.height > 50;
  }

  function applyZoomScaleCssVars() {
    const mapEl = document.getElementById('gojekLiveMap');
    if (!mapEl || !glMap) return;
    const z = glMap.getZoom();
    const vehScale  = Math.max(0.28, Math.min(1.05, Math.pow(1.42, z - 18.2)));
    const crewScale = Math.max(0.32, Math.min(1.15, Math.pow(1.38, z - 18.0)));
    const kmScale   = Math.max(0.58, Math.min(1.05, vehScale * 1.15));
    mapEl.style.setProperty('--qmaps-zoom-scale', vehScale.toFixed(3));
    mapEl.style.setProperty('--qmaps-crew-scale', crewScale.toFixed(3));
    mapEl.style.setProperty('--qmaps-km-scale', kmScale.toFixed(3));
    mapEl.classList.toggle('qmaps-zoom-far', z < 13.0);
    mapEl.classList.toggle('qmaps-zoom-very-far', z < 10.0);
  }

  function updateMarkersOcclusion() {
    if (!glMap || typeof window.isMarkerOccludedByWhBuilding !== 'function') return;
    const applyOcc = (m) => {
      if (!m) return;
      const el = m.getElement(); if (!el) return;
      el.classList.add('qmaps-marker-vis');
      const ll = m.getLngLat();
      el.classList.toggle('qmaps-occluded', window.isMarkerOccludedByWhBuilding(glMap, ll.lng, ll.lat));
    };
    applyOcc(vehicleMarker);
    whMarkers.forEach(applyOcc);
    srMarkers.forEach(applyOcc);
  }

  // =======================================================================
  // 0. AUDIO BEEP RADAR & SINKRONISASI UI RADAR
  // =======================================================================
  function playRadarBeepSound(isTest = false) {
    if (radarDetectorMuted && !isTest) return;
    const nowMs = Date.now();
    if (!isTest && nowMs - lastRadarBeepAt < 6000) return;
    lastRadarBeepAt = nowMs;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!radarAudioCtx) radarAudioCtx = new AudioCtx();
      if (radarAudioCtx.state === 'suspended') radarAudioCtx.resume().catch(() => {});
      const t = radarAudioCtx.currentTime, osc = radarAudioCtx.createOscillator(), g = radarAudioCtx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(920, t); osc.frequency.exponentialRampToValueAtTime(1280, t + 0.08);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g); g.connect(radarAudioCtx.destination); osc.start(t); osc.stop(t + 0.26);
    } catch (_) {}
  }

  function syncRadarControlsUI() {
    const lbl = document.getElementById('radarRadiusBtnLabel');
    if (lbl) lbl.textContent = radarDetectionRadiusMeters >= 9999999 ? 'ALL' : `${radarDetectionRadiusMeters / 1000}KM`;
    document.getElementById('radarUnmuteIcon')?.classList.toggle('hidden', radarDetectorMuted);
    document.getElementById('radarMuteIcon')?.classList.toggle('hidden', !radarDetectorMuted);
  }

  // =======================================================================
  // 1. LOADER MAPLIBRE GL JS & HELPER GEOMETRI
  // =======================================================================
  function ensureMapLibreLoaded() {
    if (typeof window.maplibregl !== 'undefined' && typeof window.maplibregl.Map === 'function') return Promise.resolve(true);
    if (!document.getElementById('qmaps-maplibre-css')) {
      const l = document.createElement('link'); l.id = 'qmaps-maplibre-css'; l.rel = 'stylesheet'; l.href = MAPLIBRE_CSS; document.head.appendChild(l);
    }
    return new Promise((resolve) => {
      if (document.getElementById('qmaps-maplibre-js')) {
        const chk = setInterval(() => { if (typeof window.maplibregl !== 'undefined') { clearInterval(chk); resolve(true); } }, 60);
        setTimeout(() => { clearInterval(chk); resolve(typeof window.maplibregl !== 'undefined'); }, 6000);
        return;
      }
      const s = document.createElement('script'); s.id = 'qmaps-maplibre-js'; s.src = MAPLIBRE_JS;
      s.onload = () => resolve(true); s.onerror = () => resolve(false); document.head.appendChild(s);
    });
  }

  window.calcDistanceMeters = (lat1, lon1, lat2, lon2) => {
    if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return null;
    const R = 6371000, r = d => d * Math.PI / 180;
    const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  window.calcBearingDegrees = (lat1, lon1, lat2, lon2) => {
    const r = d => d * Math.PI / 180, dLon = r(lon2 - lon1);
    return (Math.atan2(Math.sin(dLon) * Math.cos(r(lat2)), Math.cos(r(lat1)) * Math.sin(r(lat2)) - Math.sin(r(lat1)) * Math.cos(r(lat2)) * Math.cos(dLon)) * 180 / Math.PI + 360) % 360;
  };

  window.formatDistanceText = m => (m === null || isNaN(m)) ? 'Koordinat belum diisi' : (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(2).replace('.', ',')} km`);
  window.formatTravelEstimate = m => {
    if (m === null || isNaN(m)) return 'Jarak tidak tersedia';
    const rm = Math.round(m * 1.25), mins = Math.max(1, Math.round((rm / 1000) / 40 * 60));
    return `${rm < 1000 ? `${rm} m` : `${(rm / 1000).toFixed(1).replace('.', ',')} km`} • ±${mins < 60 ? `${mins} mnt` : `${Math.floor(mins / 60)} jam ${mins % 60} mnt`}`;
  };

  function parseLatlongCust(rawVal) {
    const m = String(rawVal || '').trim().match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    return (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ? { lat, lng } : null;
  }

  const isUserVanUnit = () => { const u = (getAppState().currentUser?.unit || '').toUpperCase(); return u.includes('VAN') || u.includes('MOBIL') || u.includes('CAR'); };
  const isFieldStaffPosition = p => { const s = String(p || '').toUpperCase().replace(/\s+/g, '-').trim(); return s === 'SR' || s.startsWith('SR-') || s === 'DRIVER' || s === 'MD'; };

  // Warna jaket avatar 3D berdasarkan jabatan & status aktif
  function getAvatarJacketColor(sr, isMe, isAct) {
    if (isMe) return '#0284C7';                                // Biru langit: user aktif sendiri
    if (!isAct) return '#DC2626';                              // Merah: non-aktif hari ini
    if (!isFieldStaffPosition(sr.position)) return '#D97706';  // Oranye/emas: Spv / Manager aktif
    return '#059669';                                          // Hijau: SR / Driver / MD aktif
  }

  // =======================================================================
  // 2. HAPUS KOMPAS, FULLSCREEN & MENU SET DI BAWAH CUST
  // =======================================================================
  function hideCompassButton() {
    if (!document.getElementById('qmaps-hide-compass-style')) {
      const st = document.createElement('style');
      st.id = 'qmaps-hide-compass-style';
      st.textContent = `
        .maplibregl-ctrl-compass, .maplibregl-ctrl-geolocate, #mapCompassBtn, #btnMapCompass, #btnCenterGps, .qmaps-compass-btn {
          display: none !important; visibility: hidden !important; pointer-events: none !important;
        }
        .qmaps-css-fullscreen {
          position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important;
          max-width: 100vw !important; max-height: 100vh !important; z-index: 99999 !important; border-radius: 0 !important; margin: 0 !important;
        }
      `;
      document.head.appendChild(st);
    }

    document.querySelectorAll('.maplibregl-ctrl-compass, .maplibregl-ctrl-geolocate, #mapCompassBtn, #btnMapCompass, .qmaps-compass-btn').forEach(el => el.remove());

    const drawer = document.getElementById('mapLeftControlDrawer');
    if (drawer) {
      drawer.querySelectorAll('button').forEach(btn => {
        const meta = [btn.id || '', btn.className || '', btn.getAttribute('title') || '', btn.getAttribute('aria-label') || '', btn.getAttribute('onclick') || ''].join(' ').toLowerCase();
        if (meta.includes('compass') || meta.includes('kompas') || meta.includes('resetnorth') || meta.includes('reset-north') || meta.includes('heading') || meta.includes('north') || meta.includes('utara') || meta.includes('bearing')) {
          btn.remove();
        }
      });
    }
  }

  window.toggleMapFullscreen = async function () {
    const target = document.getElementById('mapContainerBox') || document.getElementById('gojekLiveMap');
    if (!target) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    const isCssFs = target.classList.contains('qmaps-css-fullscreen');
    try {
      if (fsEl) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else if (isCssFs) {
        target.classList.remove('qmaps-css-fullscreen');
      } else if (target.requestFullscreen) {
        await target.requestFullscreen();
      } else if (target.webkitRequestFullscreen) {
        target.webkitRequestFullscreen();
      } else {
        target.classList.add('qmaps-css-fullscreen');
      }
    } catch (_) {
      target.classList.toggle('qmaps-css-fullscreen');
    }
    setTimeout(() => { if (glMap) glMap.resize(); }, 180);
    setTimeout(() => { if (glMap) glMap.resize(); }, 420);
  };

  window.toggleFullscreenMap = window.toggleMapFullscreen;
  window.toggleGojekMapFullscreen = window.toggleMapFullscreen;

  function bindFullscreenButtonInDrawer() {
    const drawer = document.getElementById('mapLeftControlDrawer');
    if (!drawer) return;
    drawer.querySelectorAll('button').forEach(btn => {
      const meta = [btn.id || '', btn.getAttribute('title') || '', btn.getAttribute('aria-label') || '', btn.getAttribute('onclick') || ''].join(' ').toLowerCase();
      if (meta.includes('fullscreen') || meta.includes('full screen') || meta.includes('layar penuh')) {
        btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); window.toggleMapFullscreen(); };
      }
    });
  }

  document.addEventListener('fullscreenchange', () => { setTimeout(() => { if (glMap) glMap.resize(); }, 150); });

  window.toggleQmapsSetMenu = function (e) {
    e?.stopPropagation();
    const panel = document.getElementById('qmapsSetMenuPanel'); if (!panel) return;
    document.getElementById('mapLayerPickerBar')?.classList.add('hidden');
    document.getElementById('radarRadiusMenu')?.classList.add('hidden');
    panel.classList.toggle('hidden');
  };

  function refreshReplacementButtonsUI() {
    const bV = document.getElementById('qmapsBtnAllViewMode'), bI = document.getElementById('qmapsBtnToggleIcons');
    const bG = document.getElementById('qmapsBtnToggleGame'), b3 = document.getElementById('qmapsToggle3dBtn');
    if (bV) { const f = window.__QMAPS_VIEW_MODE__ === 'full'; bV.textContent = f ? 'ALL: 3D' : 'ALL: 2D'; bV.style.background = f ? '#0284C7' : '#475569'; }
    if (bI) { const o = window.__QMAPS_ICONS_ENABLED__; bI.textContent = o ? 'ICON: ON' : 'ICON: OFF'; bI.style.background = o ? '#059669' : '#7F1D1D'; }
    if (bG) { const o = window.__QMAPS_GAME_ENABLED__; bG.textContent = o ? 'GAME: ON' : 'GAME: OFF'; bG.style.background = o ? '#D97706' : '#7F1D1D'; }
    if (b3) { b3.textContent = is3dNavActive ? '3D ON' : '2D'; b3.style.background = is3dNavActive ? '#4F46E5' : 'rgba(15,23,42,0.72)'; }
  }

  window.setQmapsIconsEnabled = function (enabled) {
    window.__QMAPS_ICONS_ENABLED__ = Boolean(enabled);
    localStorage.setItem('qmaps_icons_enabled', window.__QMAPS_ICONS_ENABLED__ ? '1' : '0');
    if (!window.__QMAPS_ICONS_ENABLED__ && isWalkActive()) window.toggleWalkMode?.(false);
    if (glMap) {
      const vis = window.__QMAPS_ICONS_ENABLED__ ? 'visible' : 'none';
      ['qmaps-wh-3d-layer', 'qmaps-outlets-3d-layer', 'qmaps-outlets-kpp-plan'].forEach(id => { if (glMap.getLayer(id)) glMap.setLayoutProperty(id, 'visibility', vis); });
    }
    whMarkers.forEach(m => { const el = m.getElement(); if (el) el.style.display = window.__QMAPS_ICONS_ENABLED__ ? '' : 'none'; });
    const st = getAppState();
    if (st.lat !== null && st.lng !== null) window.updateVehicleOnMap(st.lat, st.lng, st.heading || 0, false);
    window.renderSrPointsOnMap();
    refreshReplacementButtonsUI();
    updateMarkersOcclusion();
  };

  window.setQmapsGameEnabled = function (enabled) {
    window.__QMAPS_GAME_ENABLED__ = Boolean(enabled);
    localStorage.setItem('qmaps_game_enabled', window.__QMAPS_GAME_ENABLED__ ? '1' : '0');
    if (typeof window.setQmapsGameModuleActive === 'function') window.setQmapsGameModuleActive(window.__QMAPS_GAME_ENABLED__);
    refreshReplacementButtonsUI();
  };

  window.toggleQmapsViewModeAllUsers = function () {
    const next = window.__QMAPS_VIEW_MODE__ === 'full' ? 'lite' : 'full';
    window.__QMAPS_VIEW_MODE__ = next; localStorage.setItem('qmaps_view_mode', next);
    window.setMap3DNavigationTilt(next === 'full');
    window.setQmapsIconsEnabled(next === 'full');
    window.setQmapsGameEnabled(next === 'full');
    refreshReplacementButtonsUI();
  };

  window.setMap3DNavigationTilt = function (enable) {
    is3dNavActive = Boolean(enable);
    refreshReplacementButtonsUI();
    if (glMap) {
      glMap.easeTo({ pitch: is3dNavActive ? 60 : 0, bearing: is3dNavActive ? (getAppState().heading || 0) : 0, zoom: is3dNavActive ? Math.max(glMap.getZoom(), 16.5) : glMap.getZoom(), duration: 600 });
    }
  };

  function ensureFloatingMapButtons() {
    hideCompassButton();
    bindFullscreenButtonInDrawer();

    document.getElementById('qmapsCompassReplacementBar')?.remove();
    const old3d = document.getElementById('qmapsToggle3dBtn');
    if (old3d && !old3d.closest('#qmapsSetMenuPanel')) old3d.remove();

    const mapBox = document.getElementById('mapContainerBox') || document.body;
    const drawer = document.getElementById('mapLeftControlDrawer');

    if (drawer && !document.getElementById('qmapsBtnSetMenu')) {
      const setBtn = document.createElement('button');
      setBtn.id = 'qmapsBtnSetMenu'; setBtn.type = 'button'; setBtn.title = 'Pengaturan Tampilan Peta (SET)';
      setBtn.style.cssText = 'width:34px;min-height:34px;margin:4px auto 0;border-radius:8px;border:1px solid rgba(255,255,255,0.28);background:#1E293B;color:#F8FAFC;font-size:8.5px;font-weight:900;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;box-shadow:0 4px 10px rgba(0,0,0,0.35);';
      setBtn.innerHTML = `<span style="font-size:12px;line-height:1;">⚙️</span><span style="line-height:1;">SET</span>`;
      setBtn.onclick = (e) => window.toggleQmapsSetMenu(e);

      const custBtn = drawer.querySelector('[onclick*="toggleOutletRosterSubDrawer"]');
      if (custBtn && custBtn.parentNode) custBtn.parentNode.insertBefore(setBtn, custBtn.nextSibling);
      else drawer.appendChild(setBtn);
    }

    if (!document.getElementById('qmapsSetMenuPanel')) {
      const panel = document.createElement('div');
      panel.id = 'qmapsSetMenuPanel'; panel.className = 'hidden';
      panel.style.cssText = 'position:absolute;left:56px;top:210px;z-index:60;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:10px;background:rgba(15,23,42,0.92);border:1px solid rgba(255,255,255,0.25);box-shadow:0 12px 28px rgba(0,0,0,0.45);backdrop-filter:blur(6px);min-width:110px;';
      panel.innerHTML = `
        <div style="font-size:8.5px;font-weight:900;color:#94A3B8;letter-spacing:0.6px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:3px;">MAP SET</div>
        <button id="qmapsBtnAllViewMode" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,0.3);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;">ALL: 3D</button>
        <button id="qmapsBtnToggleIcons" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,0.3);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;">ICON: ON</button>
        <button id="qmapsBtnToggleGame" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,0.3);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;">GAME: ON</button>
        <button id="qmapsToggle3dBtn" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,0.3);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;">3D ON</button>`;
      mapBox.appendChild(panel);
      panel.addEventListener('click', (e) => e.stopPropagation());
      document.getElementById('qmapsBtnAllViewMode').onclick = () => window.toggleQmapsViewModeAllUsers();
      document.getElementById('qmapsBtnToggleIcons').onclick = () => window.setQmapsIconsEnabled(!window.__QMAPS_ICONS_ENABLED__);
      document.getElementById('qmapsBtnToggleGame').onclick  = () => window.setQmapsGameEnabled(!window.__QMAPS_GAME_ENABLED__);
      document.getElementById('qmapsToggle3dBtn').onclick    = () => window.setMap3DNavigationTilt(!is3dNavActive);
    }

    if (window.__QMAPS_GAME_ENABLED__) window.ensureHeliQuickButton?.();
    refreshReplacementButtonsUI(); syncRadarControlsUI();
  }

  // =======================================================================
  // 3. LAYER GEOJSON PETA
  // =======================================================================
  function refresh3DBuildingsViewportOnly() {
    if (!glMap || typeof window.buildOutlets3DBuildingsGeoJson !== 'function') return;
    glMap.getSource('qmaps-outlets-3d-src')?.setData(window.buildOutlets3DBuildingsGeoJson(glMap, getAppState().outlets || [], currentOutletSubFilter));
  }

  function handleOutletClick(e) {
    const feat = e.features?.[0]; if (!feat) return;
    const st = getAppState(), p = feat.properties;
    const safeId = String(p.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const lat = Number(p.lat), lng = Number(p.lng);
    const distM = (st.lat !== null && st.lng !== null) ? window.calcDistanceMeters(st.lat, st.lng, lat, lng) : null;
    new window.maplibregl.Popup({ offset: 18 }).setLngLat([lng, lat]).setHTML(`
      <div style="font-family:sans-serif;min-width:180px;line-height:1.4;color:#0F172A;">
        <b>${p.id} • ${p.name}</b>${Number(p.isKpp) === 1 ? ' <span style="padding:1px 6px;border-radius:999px;background:#059669;color:#fff;font-size:9px;font-weight:900;">KPP</span>' : ''}<br>
        <span style="font-size:10px;color:#475569;">REG: <b>${p.reg}</b> • Status: ${p.status}</span>${distM !== null ? `<br><span style="color:#0369A1;font-weight:700;">📏 ${window.formatTravelEstimate(distM)}</span>` : ''}
        <div style="margin-top:8px;"><button type="button" onclick="window.goToSelectedOutlet('${safeId}')" style="width:100%;padding:6px 10px;border:none;border-radius:6px;background:#4F46E5;color:#fff;font-size:10.5px;font-weight:800;cursor:pointer;">🧭 Direct Rute (3D Live GPS)</button></div>
      </div>`).addTo(glMap);
    if (st.lat !== null && st.lng !== null) { st.selectedTargetOutletId = String(p.id); window.renderOutletsOnMap(); window.drawRouteToTargetOutlet(st.lat, st.lng); }
  }

  function ensureDataLayers() {
    if (!glMap) return;
    const st = getAppState(), iconVis = window.__QMAPS_ICONS_ENABLED__ ? 'visible' : 'none';
    window.ensureKppPlanBadgeImage?.(glMap);

    try {
      const layers = glMap.getStyle()?.layers || [];
      if (!layers.some(l => l.id === 'qmaps-3d-buildings') && glMap.getSource('openmaptiles')) {
        const labelId = layers.find(l => l.type === 'symbol' && l.layout?.['text-field'])?.id;
        glMap.addLayer({ id: 'qmaps-3d-buildings', source: 'openmaptiles', 'source-layer': 'building', type: 'fill-extrusion', minzoom: 14.5, paint: { 'fill-extrusion-color': '#CBD5E1', 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['coalesce', ['get', 'render_height'], 10]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.42 } }, labelId);
      }
    } catch (_) {}

    if (!glMap.getSource('qmaps-route-src')) glMap.addSource('qmaps-route-src', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    if (!glMap.getLayer('qmaps-route-outline')) glMap.addLayer({ id: 'qmaps-route-outline', type: 'line', source: 'qmaps-route-src', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#1E1B4B', 'line-width': 11, 'line-opacity': 0.78 } });
    if (!glMap.getLayer('qmaps-route-line')) glMap.addLayer({ id: 'qmaps-route-line', type: 'line', source: 'qmaps-route-src', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#06B6D4', 'line-width': 6.5, 'line-opacity': 0.98 } });

    window.renderHelipadsOnMap?.(glMap);

    if (window.buildWh3DBuildingsGeoJson) {
      if (!glMap.getSource('qmaps-wh-3d-src')) glMap.addSource('qmaps-wh-3d-src', { type: 'geojson', data: window.buildWh3DBuildingsGeoJson() });
      if (!glMap.getLayer('qmaps-wh-3d-layer')) glMap.addLayer({ id: 'qmaps-wh-3d-layer', type: 'fill-extrusion', source: 'qmaps-wh-3d-src', minzoom: 11.5, layout: { visibility: iconVis }, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 1.0 } });
      if (!glMap.getSource('qmaps-wh-pts-src')) glMap.addSource('qmaps-wh-pts-src', { type: 'geojson', data: window.buildWhPointsGeoJson() });
      if (!glMap.getLayer('qmaps-wh-nodes')) glMap.addLayer({ id: 'qmaps-wh-nodes', type: 'circle', source: 'qmaps-wh-pts-src', minzoom: 0, maxzoom: 13.0, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 4.5, 9, 6.5, 12, 8.5], 'circle-color': '#0284C7', 'circle-stroke-width': 2.2, 'circle-stroke-color': '#FFFFFF' } });
      if (!glMap.getLayer('qmaps-wh-labels')) glMap.addLayer({ id: 'qmaps-wh-labels', type: 'symbol', source: 'qmaps-wh-pts-src', minzoom: 6, layout: { 'text-field': ['get', 'label'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 8.5, 12, 11, 16, 12.5], 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-allow-overlap': true }, paint: { 'text-color': '#0C4A6E', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2.2 } });
    }

    if (window.buildOutletsPointGeoJson) {
      if (!glMap.getSource('qmaps-outlets-src')) glMap.addSource('qmaps-outlets-src', { type: 'geojson', data: window.buildOutletsPointGeoJson(st.outlets || [], currentOutletSubFilter) });
      if (!glMap.getLayer('qmaps-outlets-circles')) {
        glMap.addLayer({ id: 'qmaps-outlets-circles', type: 'circle', source: 'qmaps-outlets-src', minzoom: 0, maxzoom: 14.5, paint: { 'circle-radius': ['case', ['==', ['get', 'isTarget'], 1], 8.5, ['interpolate', ['linear'], ['zoom'], 4, 2.4, 8, 3.4, 11, 4.6, 14, 6.5]], 'circle-color': ['get', 'color'], 'circle-stroke-width': ['case', ['==', ['get', 'isTarget'], 1], 2.2, ['interpolate', ['linear'], ['zoom'], 4, 0.7, 10, 1.1, 14, 1.5]], 'circle-stroke-color': '#FFFFFF', 'circle-opacity': 0.96 } });
        glMap.on('click', 'qmaps-outlets-circles', handleOutletClick);
      }
      if (!glMap.getSource('qmaps-outlets-3d-src')) glMap.addSource('qmaps-outlets-3d-src', { type: 'geojson', data: window.buildOutlets3DBuildingsGeoJson(glMap, st.outlets || [], currentOutletSubFilter) });
      if (!glMap.getLayer('qmaps-outlets-3d-layer')) {
        glMap.addLayer({ id: 'qmaps-outlets-3d-layer', type: 'fill-extrusion', source: 'qmaps-outlets-3d-src', minzoom: 13.8, layout: { visibility: iconVis }, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.96 } });
        glMap.on('click', 'qmaps-outlets-3d-layer', handleOutletClick);
      }
      if (!glMap.getLayer('qmaps-outlets-kpp-plan')) {
        glMap.addLayer({ id: 'qmaps-outlets-kpp-plan', type: 'symbol', source: 'qmaps-outlets-src', minzoom: 14.5, filter: ['==', ['get', 'isKpp'], 1], layout: { visibility: iconVis, 'icon-image': 'kpp-plan-badge', 'icon-size': ['interpolate', ['linear'], ['zoom'], 14.5, 0.42, 17, 0.62, 19, 0.78], 'icon-offset': [0, -28], 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
        glMap.on('click', 'qmaps-outlets-kpp-plan', handleOutletClick);
      }
      if (!glMap.getLayer('qmaps-outlets-labels')) {
        glMap.addLayer({ id: 'qmaps-outlets-labels', type: 'symbol', source: 'qmaps-outlets-src', minzoom: 15.2, layout: { 'text-field': ['get', 'labelText'], 'text-size': ['interpolate', ['linear'], ['zoom'], 15.2, 9.5, 18, 11.5], 'text-line-height': 1.15, 'text-max-width': 12, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#0F172A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2.0 } });
        glMap.on('click', 'qmaps-outlets-labels', handleOutletClick);
      }
    }
  }

  // =======================================================================
  // 4. INISIALISASI PETA 3D MAPLIBRE GL JS
  // =======================================================================
  window.initGojekMap = async function () {
    if (glMap) { await ensureSubModulesLoaded(); ensureFloatingMapButtons(); applyZoomScaleCssVars(); updateMarkersOcclusion(); setTimeout(() => glMap.resize(), 150); return; }
    const mapEl = document.getElementById('gojekLiveMap'); if (!mapEl) return;
    const [ok] = await Promise.all([ensureMapLibreLoaded(), ensureSubModulesLoaded()]);
    if (!ok) { mapEl.innerHTML = '<div style="padding:20px;text-align:center;color:#B91C1C;font-weight:700;">Gagal memuat MapLibre GL JS 3D.</div>'; return; }

    const st = getAppState();
    window.ensureQmapsIconStyles?.(); window.ensureQmapsWalkStyles?.(); window.ensureQmapsGameStyles?.();

    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [{ lat: -3.410452, lng: 114.672050 }];
    mapEl.innerHTML = ''; mapEl.style.transform = 'none';

    glMap = new window.maplibregl.Map({
      container: 'gojekLiveMap',
      style: MAP_STYLES[activeStyleKey] || MAP_STYLES.default,
      center: [st.lng ?? whList[0].lng, st.lat ?? whList[0].lat],
      zoom: 16.5,
      pitch: is3dNavActive ? 60 : 0,
      bearing: st.heading || 0,
      maxPitch: 84,
      antialias: true
    });
    glMap.doubleClickZoom.disable();
    glMap.invalidateSize = () => glMap.resize();
    glMap.flyToOriginal = glMap.flyTo.bind(glMap);
    glMap.flyTo = (ll, z) => Array.isArray(ll) ? glMap.flyToOriginal({ center: [ll[1], ll[0]], zoom: z || glMap.getZoom(), pitch: is3dNavActive ? 60 : 0, duration: 750 }) : glMap.flyToOriginal(ll);
    window.gojekMap = glMap;

    glMap.on('click', () => { window.closeQmapsGhostMenu?.(); document.getElementById('qmapsSetMenuPanel')?.classList.add('hidden'); });
    glMap.on('zoom', () => { applyZoomScaleCssVars(); updateMarkersOcclusion(); });
    glMap.on('rotate', () => { updateMarkersOcclusion(); window.refreshWalkAvatarSprite?.(); });
    glMap.on('pitch', () => { updateMarkersOcclusion(); window.updateQmapsSkyDome?.(document.getElementById('mapContainerBox'), glMap.getPitch()); });
    glMap.on('move', updateMarkersOcclusion);
    glMap.on('dragstart', () => { if (!window.__QMAPS_HELI_STATE__?.active && !isWalkActive()) isFollowDeviceMode = false; });
    glMap.on('moveend', () => {
      applyZoomScaleCssVars(); updateMarkersOcclusion();
      if (moveEndDebounceTimer) clearTimeout(moveEndDebounceTimer);
      moveEndDebounceTimer = setTimeout(() => { if (glMap && glMap.getZoom() >= 13.8) refresh3DBuildingsViewportOnly(); }, 220);
    });

    glMap.on('load', async () => {
      await ensureSubModulesLoaded();
      ensureFloatingMapButtons(); syncRadarControlsUI(); applyZoomScaleCssVars(); ensureDataLayers();
      window.renderWarehouseMarkersOnMap(); window.renderSrPointsOnMap();
      if (st.lat !== null && st.lng !== null) window.updateVehicleOnMap(st.lat, st.lng, st.heading || 0, false);
      updateMarkersOcclusion();
      window.syncLiveMapCustomersFromCustDetail();
      window.startRealDeviceGpsTracking(false, true);
      if (window.__QMAPS_GAME_ENABLED__) { window.ensureHeliQuickButton?.(); window.renderHelicopterMarker?.(); window.startKeyMonsterScheduler?.(); }
      else window.setQmapsGameModuleActive?.(false);
    });

    glMap.on('style.load', () => {
      ensureFloatingMapButtons(); syncRadarControlsUI(); applyZoomScaleCssVars(); ensureDataLayers();
      window.renderOutletsOnMap(); window.renderWarehouseMarkersOnMap(); window.renderSrPointsOnMap(); updateMarkersOcclusion();
      if (window.__QMAPS_GAME_ENABLED__) { window.ensureHeliQuickButton?.(); window.renderHelicopterMarker?.(); }
    });

    ensureFloatingMapButtons();
  };

  // =======================================================================
  // 5. GPS TRACKER, VEHICLE, OUTLET, RUTE & PLAZA WH
  // =======================================================================
  window.startRealDeviceGpsTracking = function (recenter = false, silent = false) {
    if (!navigator.geolocation) return;
    const st = getAppState();
    const busy = () => Boolean(window.__QMAPS_HELI_STATE__?.active) || isWalkActive();
    if (recenter && !busy()) isFollowDeviceMode = true;
    if (realGpsWatchId !== null) {
      navigator.geolocation.getCurrentPosition((pos) => {
        gpsDeniedNotified = false; st.lat = pos.coords.latitude; st.lng = pos.coords.longitude;
        if (pos.coords.heading !== null && !isNaN(pos.coords.heading)) st.heading = pos.coords.heading;
        if (!isWalkActive()) window.updateVehicleOnMap(st.lat, st.lng, st.heading, !busy());
        window.renderSrPointsOnMap();
      }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
      return;
    }
    realGpsWatchId = navigator.geolocation.watchPosition((pos) => {
      gpsDeniedNotified = false;
      const { latitude, longitude, heading, speed } = pos.coords;
      const prev = lastGpsFix; let nextH = st.heading || 0;
      if (heading !== null && !isNaN(heading) && (speed === null || speed > 0.4)) nextH = heading;
      else if (prev && (window.calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0) >= 2) nextH = window.calcBearingDegrees(prev.lat, prev.lng, latitude, longitude);
      st.lat = latitude; st.lng = longitude; st.heading = nextH; lastGpsFix = { lat: latitude, lng: longitude };
      if (!isWalkActive()) window.updateVehicleOnMap(latitude, longitude, nextH, isFollowDeviceMode && !busy());
      if (prev && (window.calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0) >= 15) window.renderSrPointsOnMap();
      // Sinkron ke layer Three.js jika terpasang & ICON: ON
      if (window.__QMAPS_ICONS_ENABLED__ && window.robloxAvatarCtrl?.addOrUpdateAgent) {
        const myId = String(st.currentUser?.nik || 'USER-AKTIF').trim();
        const pkMe = typeof window.resolveSafeParkingCoord === 'function'
          ? window.resolveSafeParkingCoord(longitude, latitude, myId, 4)
          : { lng: longitude, lat: latitude };
        window.robloxAvatarCtrl.addOrUpdateAgent({
          id: myId,
          name: st.currentUser?.name || 'SAYA',
          jacketColor: '#0284C7',
          lngLat: [pkMe.lng, pkMe.lat],
          heading: nextH
        });
      }
    }, (err) => {
      if (err?.code === 1 && !silent && !gpsDeniedNotified && isLiveMapVisible()) { gpsDeniedNotified = true; if (typeof showToast === 'function') showToast('Izin lokasi diblokir browser.', 'warning'); }
    }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 });
  };
  window.startLiveGpsTracking = window.startRealDeviceGpsTracking;

  window.updateVehicleOnMap = function (lat, lng, headingDeg = null, centerMap = false) {
    if (!glMap || lat === null || lng === null) return;
    const st = getAppState();
    if (headingDeg !== null && !isNaN(headingDeg)) st.heading = headingDeg;
    const regText = st.currentUser?.region || 'REG';
    const parked = typeof window.resolveSafeParkingCoord === 'function' ? window.resolveSafeParkingCoord(lng, lat, st.currentUser?.nik || regText, 4) : { lng, lat };
    const show3d = window.__QMAPS_ICONS_ENABLED__ && typeof window.getGoRideMotor3DSvg === 'function';
    const pos = String(st.currentUser?.position || '').trim().toUpperCase();
    const isStandardSr = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    const svg = show3d ? (!isStandardSr ? window.getPoliceCar3DSvg(48, 56) : (isUserVanUnit() ? window.getGoCarVan3DSvg(50, 58) : window.getGoRideMotor3DSvg(40, 48))) : '';
    const html = show3d
      ? `<div class="qmaps-veh-node-dot" style="display:none;width:11px;height:11px;border-radius:999px;background:#EF4444;border:2px solid #fff;"></div><div class="qmaps-veh-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><div class="qmaps-veh-label" style="margin-bottom:2px;font-size:9px;font-weight:900;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap;">${st.currentUser?.name || regText}</div><div>${svg}</div></div>`
      : `<div style="width:12px;height:12px;border-radius:999px;background:#0284C7;border:2px solid #fff;"></div>`;

    if (!vehicleMarker) {
      vehicleEl = document.createElement('div');
      vehicleEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;';
      vehicleEl.innerHTML = html;
      vehicleEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!isWalkActive()) window.showQmapsGhostMenu?.(vehicleEl, [{ label: '🚪 Keluar Mobil', onClick: () => window.toggleWalkMode?.(true) }]);
        else window.showQmapsGhostMenu?.(vehicleEl, [{ label: '🚗 Jalan & Masuk Mobil', onClick: () => window.commandWalkBackToCar?.() }]);
      });
      vehicleMarker = new window.maplibregl.Marker({ element: vehicleEl, anchor: 'bottom' }).setLngLat([parked.lng, parked.lat]).addTo(glMap);
    } else {
      vehicleEl.innerHTML = html;
      vehicleMarker.setLngLat([parked.lng, parked.lat]);
    }

    if (centerMap && isFollowDeviceMode && !window.__QMAPS_HELI_STATE__?.active && !isWalkActive()) {
      glMap.easeTo({ center: [lng, lat], bearing: is3dNavActive ? (st.heading || 0) : 0, pitch: is3dNavActive ? 60 : 0, duration: 600 });
    }
    updateMarkersOcclusion();
  };

  window.renderOutletsOnMap = () => { if (!glMap) return; ensureDataLayers(); if (window.buildOutletsPointGeoJson) glMap.getSource('qmaps-outlets-src')?.setData(window.buildOutletsPointGeoJson(getAppState().outlets || [], currentOutletSubFilter)); refresh3DBuildingsViewportOnly(); };
  window.clearRouteLayers = () => glMap?.getSource('qmaps-route-src')?.setData({ type: 'FeatureCollection', features: [] });

  window.drawRouteToTargetOutlet = async function (userLat, userLng) {
    const st = getAppState();
    if (!glMap || !st.selectedTargetOutletId) { window.clearRouteLayers(); return; }
    const t = (st.outlets || []).find(o => String(o.id) === String(st.selectedTargetOutletId));
    if (!t || t.lat === null || t.lng === null || isFetchingRoute) return;
    isFetchingRoute = true;
    try {
      const d = await (await fetch(`https://router.project-osrm.org/route/v1/driving/${userLng},${userLat};${t.lng},${t.lat}?overview=full&geometries=geojson`)).json();
      if (d.code === 'Ok' && d.routes?.[0]) glMap.getSource('qmaps-route-src')?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[userLng, userLat], ...d.routes[0].geometry.coordinates, [t.lng, t.lat]] } }] });
    } catch (_) {} finally { isFetchingRoute = false; }
  };

  window.goToSelectedOutlet = function (id) {
    const st = getAppState(), t = (st.outlets || []).find(o => String(o.id) === String(id));
    if (!t || t.lat === null || t.lng === null) return;
    st.selectedTargetOutletId = String(t.id);
    if (window.__QMAPS_HELI_STATE__?.active) window.toggleHelicopterPilotMode?.(false);
    if (isWalkActive()) window.toggleWalkMode?.(false);
    isFollowDeviceMode = true; is3dNavActive = true; window.renderOutletsOnMap();
    if (st.lat !== null && st.lng !== null) {
      window.drawRouteToTargetOutlet(st.lat, st.lng); window.setMap3DNavigationTilt(true);
      glMap.easeTo({ center: [st.lng, st.lat], zoom: 17.5, pitch: 62, bearing: window.calcBearingDegrees(st.lat, st.lng, t.lat, t.lng), duration: 850 });
    }
  };
  window.focusOutletOnMap = window.goToSelectedOutlet;

  window.renderWarehouseMarkersOnMap = function () {
    window.ensureQmapsIconStyles?.(); whMarkers.forEach(m => m.remove()); whMarkers = [];
    if (!glMap || typeof window.getWhPlazaCrewSvg !== 'function') return;
    (window.QMAPS_WAREHOUSE_LOCATIONS || []).forEach(wh => {
      const el = document.createElement('div');
      el.style.display = window.__QMAPS_ICONS_ENABLED__ ? '' : 'none';
      el.innerHTML = `<div class="qmaps-wh-staff-detail qmaps-crew-scalable">${window.getWhPlazaCrewSvg()}</div>`;
      const crewLng = wh.faceEast ? wh.lng + 0.00030 : wh.lng;
      const crewLat = wh.faceEast ? wh.lat - 0.00011 : wh.lat - 0.000165;
      whMarkers.push(new window.maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([crewLng, crewLat]).addTo(glMap));
    });
    applyZoomScaleCssVars(); updateMarkersOcclusion();
  };

  // =======================================================================
  // 6. PEER SR, SINKRONISASI AVATAR 3D, RADAR & UI CONTROLS
  // =======================================================================
  const parseLL = u => {
    const la = Number(u?.lat ?? u?.latitude), ln = Number(u?.lng ?? u?.longitude);
    if (!isNaN(la) && !isNaN(ln) && (la !== 0 || ln !== 0)) return { lat: la, lng: ln };
    const m = String(u?.login_location || u?.loginLocation || '').match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
    return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
  };
  window.isUserActiveToday = u => { const d = String(u?.loginDate || '').trim(); if (!d || d === '-' || d.toLowerCase().includes('belum')) return false; const n = new Date(), dd = String(n.getDate()).padStart(2, '0'), mm = String(n.getMonth() + 1).padStart(2, '0'), yy = n.getFullYear(); return d.includes(`${dd}/${mm}/${yy}`) || d.includes(`${yy}-${mm}-${dd}`); };
  window.updateUserStatusListSummary = () => { const u = Array.isArray(getAppState().srPoints) ? getAppState().srPoints : [], a = u.filter(x => window.isUserActiveToday(x)).length; if (typeof setSafeText === 'function') { setSafeText('drawerUserActiveBadge', a); setSafeText('drawerUserNonActiveBadge', u.length - a); setSafeText('rosterCountAll', u.length); setSafeText('rosterCountAct', a); setSafeText('rosterCountNon', u.length - a); } };
  window.syncLiveActiveUsersFromServer = async () => { const st = getAppState(); if (!st.currentUser) return; try { const r = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`); if (!r.ok) return; const rows = (await r.json())?.users || []; if (!rows.length) return; st.srPoints = rows.map(u => { const c = parseLL(u); return { nik: String(u.nik || '').trim(), name: u.name_sr || u.name || u.region || '-', position: u.position || '', region: u.region || '-', wh: u.wh || '-', unit: u.unit || 'MOTOR', loginDate: String(u.login_date || '').trim() || '-', lat: c?.lat ?? null, lng: c?.lng ?? null }; }); window.updateUserStatusListSummary(); window.renderSrPointsOnMap(); } catch (_) {} };
  setInterval(() => { if (getAppState().currentUser && isLiveMapVisible()) window.syncLiveActiveUsersFromServer(); }, 25000);

  window.renderSrPointsOnMap = function () {
    srMarkers.forEach(m => m.remove()); srMarkers = [];
    if (!glMap) return;

    const st = getAppState(), myNik = String(st.currentUser?.nik || '').trim();
    const hasGps = st.lat !== null && st.lng !== null && !isNaN(st.lat) && !isNaN(st.lng);
    const useRad = hasGps && radarDetectionRadiusMeters < 9999999;
    const show3d = window.__QMAPS_ICONS_ENABLED__ && typeof window.getGoRideMotor3DSvg === 'function';
    const hasRoblox3D = Boolean(window.robloxAvatarCtrl?.addOrUpdateAgent);

    const nextNiks = new Set();
    const next3dIds = new Set();
    let beep = false, slot = 0;

    // 1. Pastikan user aktif sendiri selalu ter-sync ke avatar 3D
    if (hasRoblox3D && hasGps && window.__QMAPS_ICONS_ENABLED__) {
      const myId = myNik || 'USER-AKTIF';
      const pkMe = typeof window.resolveSafeParkingCoord === 'function'
        ? window.resolveSafeParkingCoord(st.lng, st.lat, myId, 4)
        : { lng: st.lng, lat: st.lat };
      next3dIds.add(myId);
      window.robloxAvatarCtrl.addOrUpdateAgent({
        id: myId,
        name: st.currentUser?.name || 'SAYA',
        jacketColor: '#0284C7',
        lngLat: [pkMe.lng, pkMe.lat],
        heading: st.heading || 0
      });
    }

    // 2. Sync semua user dari /api/org-structure
    (st.srPoints || []).forEach(sr => {
      const nk = String(sr.nik || '').trim();
      if (sr.lat === null || sr.lng === null || nk === myNik) return;

      const act = window.isUserActiveToday(sr);
      if ((currentRosterFilter === 'ACTIVE' && !act) || (currentRosterFilter === 'NON_ACTIVE' && act)) return;

      const dm = hasGps ? window.calcDistanceMeters(st.lat, st.lng, sr.lat, sr.lng) : null;
      if (useRad && dm !== null && dm > radarDetectionRadiusMeters) return;
      if (useRad && nk) { nextNiks.add(nk); if (!radarInRangeNiks.has(nk)) beep = true; }

      const pk = typeof window.resolveSafeParkingCoord === 'function'
        ? window.resolveSafeParkingCoord(sr.lng, sr.lat, nk || sr.name, slot++)
        : { lng: sr.lng, lat: sr.lat };

      // Kirim ke layer Roblox 3D jika aktif & ICON: ON
      if (hasRoblox3D && window.__QMAPS_ICONS_ENABLED__) {
        const agentId = nk || `SR-${sr.name}`;
        next3dIds.add(agentId);
        window.robloxAvatarCtrl.addOrUpdateAgent({
          id: agentId,
          name: `${sr.region} • ${sr.name}`,
          jacketColor: getAvatarJacketColor(sr, false, act),
          lngLat: [pk.lng, pk.lat]
        });
      }

      // Marker label nama (atau fallback SVG/dot saat layer 3D belum aktif / ICON: OFF)
      const dot = act ? '#10B981' : '#EF4444', el = document.createElement('div');
      if (hasRoblox3D && window.__QMAPS_ICONS_ENABLED__) {
        el.innerHTML = `<span class="qmaps-sr-label" style="font-size:8.5px;font-weight:900;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap;pointer-events:none;">${sr.region} • ${sr.name}</span>`;
      } else {
        el.innerHTML = show3d
          ? `<div class="qmaps-sr-node-dot" style="display:none;width:9px;height:9px;border-radius:999px;background:${dot};border:1.5px solid #fff;"></div><div class="qmaps-sr-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><span class="qmaps-sr-label" style="font-size:8.5px;font-weight:900;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap;">${sr.region} • ${sr.name}</span>${!isFieldStaffPosition(sr.position) ? window.getPoliceCar3DSvg(34, 40) : (act ? (String(sr.unit || '').toUpperCase().includes('VAN') ? window.getGoCarVan3DSvg(34, 40) : window.getGoRideMotor3DSvg(30, 36)) : (String(sr.unit || '').toUpperCase().includes('VAN') ? window.getRedVan3DSvg(32, 38) : window.getRedMotor3DSvg(28, 34)))}</div>`
          : `<div style="width:9px;height:9px;border-radius:999px;background:${dot};border:1.5px solid #fff;"></div>`;
      }

      const anchorOffset = hasRoblox3D && window.__QMAPS_ICONS_ENABLED__ ? [0, -34] : [0, 0];
      srMarkers.push(
        new window.maplibregl.Marker({ element: el, anchor: 'bottom', offset: anchorOffset })
          .setLngLat([pk.lng, pk.lat])
          .addTo(glMap)
      );
    });

    // 3. Hapus avatar 3D yang sudah keluar dari filter/radius radar atau saat ICON: OFF
    if (hasRoblox3D) {
      active3dAgentIds.forEach(oldId => {
        if (!next3dIds.has(oldId)) window.robloxAvatarCtrl.removeAgent(oldId);
      });
      active3dAgentIds.clear();
      next3dIds.forEach(id => active3dAgentIds.add(id));
    }

    radarInRangeNiks = nextNiks;
    if (beep && isLiveMapVisible() && !radarDetectorMuted) playRadarBeepSound(false);
    applyZoomScaleCssVars();
    updateMarkersOcclusion();
  };

  window.toggleMapLayerPicker = () => { document.getElementById('radarRadiusMenu')?.classList.add('hidden'); document.getElementById('qmapsSetMenuPanel')?.classList.add('hidden'); document.getElementById('mapLayerPickerBar')?.classList.toggle('hidden'); };
  window.selectMapBaseLayer = k => { if (!glMap) return; activeStyleKey = k === 'satellite' ? 'osm_raster' : (k === 'terrain' ? 'bright' : 'default'); glMap.setStyle(MAP_STYLES[activeStyleKey]); };
  window.toggleMapOverlayLayer = () => {}; window.renderCctvPointsOnMap = () => {};
  window.toggleRadarRadiusMenu = e => { e?.stopPropagation(); document.getElementById('mapLayerPickerBar')?.classList.add('hidden'); document.getElementById('qmapsSetMenuPanel')?.classList.add('hidden'); document.getElementById('radarRadiusMenu')?.classList.toggle('hidden'); };
  window.setRadarDetectionRadius = m => { radarDetectionRadiusMeters = Number(m) || 1000; localStorage.setItem('qmaps_radar_radius_m', String(radarDetectionRadiusMeters)); radarInRangeNiks.clear(); syncRadarControlsUI(); document.getElementById('radarRadiusMenu')?.classList.add('hidden'); window.renderSrPointsOnMap(); };
  window.toggleRadarDetectorMute = () => { radarDetectorMuted = !radarDetectorMuted; localStorage.setItem('qmaps_radar_muted', radarDetectorMuted ? '1' : '0'); syncRadarControlsUI(); if (!radarDetectorMuted) playRadarBeepSound(true); };
  window.toggleMapLeftDrawer = () => { isMapLeftDrawerHidden = !isMapLeftDrawerHidden; localStorage.setItem('qmaps_map_drawer_hidden', isMapLeftDrawerHidden ? '1' : '0'); const d = document.getElementById('mapLeftControlDrawer'); if (d) d.style.transform = isMapLeftDrawerHidden ? 'translateX(-44px)' : 'translateX(0px)'; };
  window.closeAllMapSubDrawers = () => ['userRosterSubDrawer', 'outletRosterSubDrawer', 'qmapsSetMenuPanel'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
  window.toggleUserRosterSubDrawer = e => { e?.stopPropagation(); const s = document.getElementById('userRosterSubDrawer'); if (!s) return; document.getElementById('outletRosterSubDrawer')?.classList.add('hidden'); document.getElementById('qmapsSetMenuPanel')?.classList.add('hidden'); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); };
  window.toggleOutletRosterSubDrawer = e => { e?.stopPropagation(); const s = document.getElementById('outletRosterSubDrawer'); if (!s) return; document.getElementById('userRosterSubDrawer')?.classList.add('hidden'); document.getElementById('qmapsSetMenuPanel')?.classList.add('hidden'); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); if (o) window.renderOutletSubDrawerList(); };
  window.setOutletSubDrawerFilter = m => { currentOutletSubFilter = m; window.renderOutletSubDrawerList(); window.renderOutletsOnMap(); };
  window.setUserRosterFilter = m => { currentRosterFilter = m; window.renderSrPointsOnMap(); };

  window.renderOutletSubDrawerList = function () {
    const c = document.getElementById('outletSubDrawerCardsContainer'); if (!c) return;
    const q = (document.getElementById('subDrawerOutletSearchInput')?.value || '').trim().toLowerCase();
    c.innerHTML = (getAppState().outlets || []).filter(o => { const k = String(o.kppStatus || '').trim().toUpperCase() === 'KPP'; return (currentOutletSubFilter !== 'KPP' || k) && (currentOutletSubFilter !== 'NON_KPP' || !k) && (!q || String(o.id || '').toLowerCase().includes(q) || String(o.name || '').toLowerCase().includes(q)); }).slice(0, 80).map(o => `<div onclick="goToSelectedOutlet('${String(o.id).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg bg-slate-950/40 hover:bg-slate-950/65 border border-white/15 cursor-pointer"><div class="text-[8.5px] text-amber-200 truncate">${o.id}</div><div class="text-[9px] text-white truncate">${o.name}</div><div class="text-[7.5px] text-sky-300 truncate">${o.reg} • ${o.category}</div></div>`).join('');
  };

  window.syncLiveMapCustomersFromCustDetail = async function () {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') return;
    try {
      const resp = await fetch(`/api/cust_detail?_t=${Date.now()}`, { cache: 'no-store' }); if (!resp.ok) return;
      const json = await resp.json(), rows = Array.isArray(json?.rows) ? json.rows : (Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []));
      if (!rows.length) return;
      const mapped = rows.map((r, i) => { let c = parseLatlongCust(r.latlong); if (!c && r.lat != null && r.lng != null) { const la = parseFloat(r.lat), ln = parseFloat(r.lng); if (Number.isFinite(la) && Number.isFinite(ln)) c = { lat: la, lng: ln }; } const id = String(r.customer || r.id || `CUST_${i + 1}`).trim(); return { id, customer: id, name: r.company || r.name || id, company: r.company || '', reg: String(r.region || r.reg || '').trim().toUpperCase(), category: r.ch || r.channel || '', kppStatus: r.kpp_status || r.kppStatus || '', status: r.kpp_status || r.kppStatus || '-', lat: c?.lat ?? null, lng: c?.lng ?? null }; });
      const st = getAppState(); st.outlets = mapped; if (typeof state !== 'undefined' && state) state.outlets = mapped;
      if (typeof setSafeText === 'function') { setSafeText('drawerOutletCountBadge', mapped.length); setSafeText('subDrawerOutletTotalLabel', `${mapped.length.toLocaleString('id-ID')} Outlet`); }
      window.renderOutletsOnMap(); window.renderOutletSubDrawerList();
    } catch (_) {}
  };
})();