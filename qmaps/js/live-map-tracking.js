// =========================================================================
// QMAPS MODULE: CORE LIVE MAP (MAPLIBRE GL JS + GPS + CURSOR WALK 360°)
// File: qmaps/js/live-map-tracking.js
// Self-healing: Auto-load live-map-icon.js & live-map-game.js bila belum ada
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
      sources: {
        osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '&copy; OpenStreetMap' }
      },
      layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm' }]
    }
  };

  let glMap = null;
  let vehicleMarker = null;
  let vehicleEl = null;
  let srMarkers = [];
  let whMarkers = [];
  let realGpsWatchId = null;
  let lastGpsFix = null;
  let gpsDeniedNotified = false;
  let is3dNavActive = true;
  let isFollowDeviceMode = true;
  let isFetchingRoute = false;
  let moveEndDebounceTimer = null;
  let currentOutletSubFilter = 'ALL';
  let currentRosterFilter = 'ALL';

  let radarDetectorMuted = localStorage.getItem('qmaps_radar_muted') === '1';
  let radarDetectionRadiusMeters = Number(localStorage.getItem('qmaps_radar_radius_m') || 1000);
  let radarAudioCtx = null;
  let radarInRangeNiks = new Set();
  let lastRadarBeepAt = 0;

  let isMapLeftDrawerHidden = localStorage.getItem('qmaps_map_drawer_hidden') === '1';
  let activeStyleKey = 'default';

  window.__QMAPS_ICONS_ENABLED__ = localStorage.getItem('qmaps_icons_enabled') !== '0';
  window.__QMAPS_GAME_ENABLED__  = localStorage.getItem('qmaps_game_enabled') !== '0';
  window.__QMAPS_VIEW_MODE__     = localStorage.getItem('qmaps_view_mode') || 'full';
  if (window.__QMAPS_VIEW_MODE__ === 'lite') is3dNavActive = false;

  window.__setQmapsFollowDeviceMode = (val) => { isFollowDeviceMode = Boolean(val); };

  function getAppState() {
    if (!window.state) {
      if (typeof state !== 'undefined' && state) {
        window.state = state;
      } else {
        window.state = { lat: null, lng: null, heading: 0, outlets: [], srPoints: [], currentUser: null, selectedTargetOutletId: null };
      }
    }
    return window.state;
  }

  function loadScriptOnce(fileName, loadedFlag) {
    if (window[loadedFlag]) return Promise.resolve(true);
    return new Promise((resolve) => {
      const id = `qmaps-auto-${fileName.replace(/[^a-z0-9]/gi, '_')}`;
      const existing = document.getElementById(id);
      if (existing) {
        const chk = setInterval(() => {
          if (window[loadedFlag]) { clearInterval(chk); resolve(true); }
        }, 50);
        setTimeout(() => { clearInterval(chk); resolve(Boolean(window[loadedFlag])); }, 4000);
        return;
      }
      const s = document.createElement('script');
      s.id = id;
      s.src = `${BASE_JS_DIR}${fileName}?v=202612271441`;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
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
    const rect = el.getBoundingClientRect();
    return rect.width > 50 && rect.height > 50;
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

  // Sembunyikan mobil, security, dan marker SR jika berada di balik gedung WH
  function updateMarkersOcclusion() {
    if (!glMap || typeof window.isMarkerOccludedByWhBuilding !== 'function') return;

    const applyOcc = (marker) => {
      if (!marker) return;
      const el = marker.getElement();
      if (!el) return;
      el.classList.add('qmaps-marker-vis');
      const ll = marker.getLngLat();
      const hidden = window.isMarkerOccludedByWhBuilding(glMap, ll.lng, ll.lat);
      el.classList.toggle('qmaps-occluded', hidden);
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

      const t = radarAudioCtx.currentTime;
      const osc = radarAudioCtx.createOscillator();
      const gain = radarAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, t);
      osc.frequency.exponentialRampToValueAtTime(1280, t + 0.08);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(radarAudioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    } catch (_) {}
  }

  function syncRadarControlsUI() {
    const lbl = document.getElementById('radarRadiusBtnLabel');
    if (lbl) {
      lbl.textContent = radarDetectionRadiusMeters >= 9999999 ? 'ALL' : `${radarDetectionRadiusMeters / 1000}KM`;
    }
    document.getElementById('radarUnmuteIcon')?.classList.toggle('hidden', radarDetectorMuted);
    document.getElementById('radarMuteIcon')?.classList.toggle('hidden', !radarDetectorMuted);
  }

  // =======================================================================
  // 1. LOADER MAPLIBRE GL JS
  // =======================================================================
  function ensureMapLibreLoaded() {
    if (typeof window.maplibregl !== 'undefined' && typeof window.maplibregl.Map === 'function') return Promise.resolve(true);
    if (!document.getElementById('qmaps-maplibre-css')) {
      const link = document.createElement('link');
      link.id = 'qmaps-maplibre-css'; link.rel = 'stylesheet'; link.href = MAPLIBRE_CSS;
      document.head.appendChild(link);
    }
    return new Promise((resolve) => {
      if (document.getElementById('qmaps-maplibre-js')) {
        const chk = setInterval(() => { if (typeof window.maplibregl !== 'undefined') { clearInterval(chk); resolve(true); } }, 60);
        setTimeout(() => { clearInterval(chk); resolve(typeof window.maplibregl !== 'undefined'); }, 6000);
        return;
      }
      const s = document.createElement('script');
      s.id = 'qmaps-maplibre-js'; s.src = MAPLIBRE_JS;
      s.onload = () => resolve(true); s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  // =======================================================================
  // 2. HELPER GEOMETRI, JARAK & BEARING
  // =======================================================================
  window.calcDistanceMeters = function (lat1, lon1, lat2, lon2) {
    if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return null;
    const R = 6371000, toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  window.calcBearingDegrees = function (lat1, lon1, lat2, lon2) {
    const toRad = d => (d * Math.PI) / 180, toDeg = r => (r * 180) / Math.PI;
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  };

  window.formatDistanceText = function (m) {
    if (m === null || isNaN(m)) return 'Koordinat belum diisi';
    return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(2).replace('.', ',')} km`;
  };

  window.formatTravelEstimate = function (m) {
    if (m === null || isNaN(m)) return 'Jarak tidak tersedia';
    const roadM = Math.round(m * 1.25);
    const dStr = roadM < 1000 ? `${roadM} m` : `${(roadM / 1000).toFixed(1).replace('.', ',')} km`;
    const mins = Math.max(1, Math.round((roadM / 1000) / 40 * 60));
    return `${dStr} • ±${mins < 60 ? `${mins} mnt` : `${Math.floor(mins / 60)} jam ${mins % 60} mnt`}`;
  };

  function parseLatlongCust(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || s === '-') return null;
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }

  function isUserVanUnit() {
    const unitStr = getAppState().currentUser?.unit ? getAppState().currentUser.unit.toUpperCase() : 'MOTOR';
    return unitStr.includes('VAN') || unitStr.includes('MOBIL') || unitStr.includes('CAR');
  }

  function isFieldStaffPosition(posRaw) {
    const p = String(posRaw || '').toUpperCase().replace(/\s+/g, '-').trim();
    return p === 'SR' || p.startsWith('SR-') || p === 'DRIVER' || p === 'MD';
  }

  // =======================================================================
  // 3. TOMBOL PENGGANTI KOMPAS & 3D/2D
  // =======================================================================
  function hideCompassButton() {
    if (!document.getElementById('qmaps-hide-compass-style')) {
      const st = document.createElement('style');
      st.id = 'qmaps-hide-compass-style';
      st.textContent = `
        .maplibregl-ctrl-compass,
        .maplibregl-ctrl-geolocate,
        #mapCompassBtn,
        #btnMapCompass,
        #btnCenterGps,
        .qmaps-compass-btn {
          display: none !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }
      `;
      document.head.appendChild(st);
    }
    document.querySelectorAll('.maplibregl-ctrl-compass, .maplibregl-ctrl-geolocate, #mapCompassBtn, #btnMapCompass, .qmaps-compass-btn')
      .forEach(el => el.remove());
  }

  function refreshReplacementButtonsUI() {
    const bView = document.getElementById('qmapsBtnAllViewMode');
    const bIcon = document.getElementById('qmapsBtnToggleIcons');
    const bGame = document.getElementById('qmapsBtnToggleGame');
    if (bView) {
      const isFull = window.__QMAPS_VIEW_MODE__ === 'full';
      bView.textContent = isFull ? 'ALL: 3D' : 'ALL: 2D';
      bView.style.background = isFull ? '#0284C7' : '#475569';
    }
    if (bIcon) {
      const on = window.__QMAPS_ICONS_ENABLED__;
      bIcon.textContent = on ? 'ICON: ON' : 'ICON: OFF';
      bIcon.style.background = on ? '#059669' : '#7F1D1D';
    }
    if (bGame) {
      const on = window.__QMAPS_GAME_ENABLED__;
      bGame.textContent = on ? 'GAME: ON' : 'GAME: OFF';
      bGame.style.background = on ? '#D97706' : '#7F1D1D';
    }
  }

  window.setQmapsIconsEnabled = function (enabled) {
    window.__QMAPS_ICONS_ENABLED__ = Boolean(enabled);
    localStorage.setItem('qmaps_icons_enabled', window.__QMAPS_ICONS_ENABLED__ ? '1' : '0');

    if (glMap) {
      const vis = window.__QMAPS_ICONS_ENABLED__ ? 'visible' : 'none';
      ['qmaps-wh-3d-layer', 'qmaps-outlets-3d-layer', 'qmaps-outlets-kpp-plan'].forEach(id => {
        if (glMap.getLayer(id)) glMap.setLayoutProperty(id, 'visibility', vis);
      });
    }
    whMarkers.forEach(m => {
      const el = m.getElement();
      if (el) el.style.display = window.__QMAPS_ICONS_ENABLED__ ? '' : 'none';
    });
    const st = getAppState();
    if (st.lat !== null && st.lng !== null) {
      window.updateVehicleOnMap(st.lat, st.lng, st.heading || 0, false);
    }
    window.renderSrPointsOnMap();
    refreshReplacementButtonsUI();
    updateMarkersOcclusion();
  };

  window.setQmapsGameEnabled = function (enabled) {
    window.__QMAPS_GAME_ENABLED__ = Boolean(enabled);
    localStorage.setItem('qmaps_game_enabled', window.__QMAPS_GAME_ENABLED__ ? '1' : '0');

    if (typeof window.setQmapsGameModuleActive === 'function') {
      window.setQmapsGameModuleActive(window.__QMAPS_GAME_ENABLED__);
    } else if (glMap) {
      const vis = window.__QMAPS_GAME_ENABLED__ ? 'visible' : 'none';
      ['qmaps-helipads-3d-layer', 'qmaps-helipads-symbol'].forEach(id => {
        if (glMap.getLayer(id)) glMap.setLayoutProperty(id, 'visibility', vis);
      });
    }
    refreshReplacementButtonsUI();
  };

  window.toggleQmapsViewModeAllUsers = function () {
    const next = window.__QMAPS_VIEW_MODE__ === 'full' ? 'lite' : 'full';
    window.__QMAPS_VIEW_MODE__ = next;
    localStorage.setItem('qmaps_view_mode', next);
    if (next === 'lite') {
      window.setMap3DNavigationTilt(false);
      window.setQmapsIconsEnabled(false);
      window.setQmapsGameEnabled(false);
    } else {
      window.setMap3DNavigationTilt(true);
      window.setQmapsIconsEnabled(true);
      window.setQmapsGameEnabled(true);
    }
    refreshReplacementButtonsUI();
  };

  window.setMap3DNavigationTilt = function (enable) {
    is3dNavActive = Boolean(enable);
    const btn = document.getElementById('qmapsToggle3dBtn');
    if (btn) {
      btn.textContent = is3dNavActive ? '3D ON' : '2D';
      btn.style.background = is3dNavActive ? '#4F46E5' : 'rgba(15,23,42,0.72)';
    }
    if (glMap) {
      glMap.easeTo({
        pitch: is3dNavActive ? 60 : 0,
        bearing: is3dNavActive ? (getAppState().heading || 0) : 0,
        zoom: is3dNavActive ? Math.max(glMap.getZoom(), 16.5) : glMap.getZoom(),
        duration: 600
      });
    }
  };

  function ensureFloatingMapButtons() {
    hideCompassButton();
    const mapBox = document.getElementById('mapContainerBox');
    if (!mapBox) return;

    if (!document.getElementById('qmapsCompassReplacementBar')) {
      const bar = document.createElement('div');
      bar.id = 'qmapsCompassReplacementBar';
      bar.style.cssText = 'position:absolute;right:12px;bottom:144px;z-index:46;display:flex;flex-direction:column;gap:5px;';
      bar.innerHTML = `
        <button id="qmapsBtnAllViewMode" type="button" style="height:28px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.35);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.32);">ALL: 3D</button>
        <button id="qmapsBtnToggleIcons" type="button" style="height:28px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.35);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.32);">ICON: ON</button>
        <button id="qmapsBtnToggleGame" type="button" style="height:28px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.35);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.32);">GAME: ON</button>
      `;
      mapBox.appendChild(bar);
      document.getElementById('qmapsBtnAllViewMode').onclick = () => window.toggleQmapsViewModeAllUsers();
      document.getElementById('qmapsBtnToggleIcons').onclick = () => window.setQmapsIconsEnabled(!window.__QMAPS_ICONS_ENABLED__);
      document.getElementById('qmapsBtnToggleGame').onclick  = () => window.setQmapsGameEnabled(!window.__QMAPS_GAME_ENABLED__);
    }

    if (!document.getElementById('qmapsToggle3dBtn')) {
      const btn = document.createElement('button');
      btn.id = 'qmapsToggle3dBtn';
      btn.type = 'button';
      btn.textContent = is3dNavActive ? '3D ON' : '2D';
      btn.style.cssText = `position:absolute;right:12px;bottom:64px;z-index:45;height:32px;padding:0 11px;border-radius:8px;background:${is3dNavActive ? '#4F46E5' : 'rgba(15,23,42,0.72)'};border:1px solid rgba(255,255,255,0.35);color:#fff;font-size:10px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.32);`;
      btn.onclick = () => window.setMap3DNavigationTilt(!is3dNavActive);
      mapBox.appendChild(btn);
    }

    if (window.__QMAPS_GAME_ENABLED__) window.ensureHeliQuickButton?.();
    window.ensureWalkToggleButton?.();
    refreshReplacementButtonsUI();
    syncRadarControlsUI();
  }

  // =======================================================================
  // 4. LAYER GEOJSON PETA (GEDUNG 3D, HELIPAD, OUTLET + COVERAGE DOTS)
  // =======================================================================
  function refresh3DBuildingsViewportOnly() {
    if (!glMap || typeof window.buildOutlets3DBuildingsGeoJson !== 'function') return;
    glMap.getSource('qmaps-outlets-3d-src')?.setData(
      window.buildOutlets3DBuildingsGeoJson(glMap, getAppState().outlets || [], currentOutletSubFilter)
    );
  }

  function handleOutletClick(e) {
    const feat = e.features && e.features[0];
    if (!feat) return;
    const st = getAppState();
    const p = feat.properties;
    const safeId = String(p.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const lat = Number(p.lat), lng = Number(p.lng);
    const distMeters = (st.lat !== null && st.lng !== null) ? window.calcDistanceMeters(st.lat, st.lng, lat, lng) : null;
    const distInfo = distMeters !== null ? `<br><span style="color:#0369A1;font-weight:700;">📏 ${window.formatTravelEstimate(distMeters)}</span>` : '';
    const kppTag = Number(p.isKpp) === 1 ? `<span style="display:inline-block;margin-left:4px;padding:1px 6px;border-radius:999px;background:#059669;color:#fff;font-size:9px;font-weight:900;">KPP</span>` : '';

    new window.maplibregl.Popup({ offset: 18 }).setLngLat([lng, lat]).setHTML(`
      <div style="font-family:sans-serif;min-width:180px;line-height:1.4;color:#0F172A;">
        <b>${p.id} • ${p.name}</b>${kppTag}<br>
        <span style="font-size:10px;color:#475569;">REG: <b>${p.reg}</b> • Status: ${p.status}</span>${distInfo}
        <div style="margin-top:8px;">
          <button type="button" onclick="window.goToSelectedOutlet('${safeId}')" style="width:100%;padding:6px 10px;border:none;border-radius:6px;background:#4F46E5;color:#fff;font-size:10.5px;font-weight:800;cursor:pointer;">🧭 Direct Rute (3D Live GPS)</button>
        </div>
      </div>`).addTo(glMap);

    if (st.lat !== null && st.lng !== null) {
      st.selectedTargetOutletId = String(p.id);
      window.renderOutletsOnMap();
      window.drawRouteToTargetOutlet(st.lat, st.lng);
    }
  }

  function ensureDataLayers() {
    if (!glMap) return;
    const st = getAppState();
    window.ensureKppPlanBadgeImage?.(glMap);
    const iconVis = window.__QMAPS_ICONS_ENABLED__ ? 'visible' : 'none';

    try {
      const styleLayers = (glMap.getStyle() && glMap.getStyle().layers) || [];
      if (!styleLayers.some(l => l.id === 'qmaps-3d-buildings') && glMap.getSource('openmaptiles')) {
        const labelId = styleLayers.find(l => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
        glMap.addLayer({
          id: 'qmaps-3d-buildings', source: 'openmaptiles', 'source-layer': 'building', type: 'fill-extrusion', minzoom: 14.5,
          paint: {
            'fill-extrusion-color': '#CBD5E1',
            'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['coalesce', ['get', 'render_height'], 10]],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.42
          }
        }, labelId);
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
        glMap.addLayer({
          id: 'qmaps-outlets-circles', type: 'circle', source: 'qmaps-outlets-src', minzoom: 0, maxzoom: 14.5,
          paint: {
            'circle-radius': ['case', ['==', ['get', 'isTarget'], 1], 8.5, ['interpolate', ['linear'], ['zoom'], 4, 2.4, 8, 3.4, 11, 4.6, 14, 6.5]],
            'circle-color': ['get', 'color'],
            'circle-stroke-width': ['case', ['==', ['get', 'isTarget'], 1], 2.2, ['interpolate', ['linear'], ['zoom'], 4, 0.7, 10, 1.1, 14, 1.5]],
            'circle-stroke-color': '#FFFFFF',
            'circle-opacity': 0.96
          }
        });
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
  // 5. INISIALISASI PETA 3D MAPLIBRE GL JS
  // =======================================================================
  window.initGojekMap = async function () {
    if (glMap) {
      await ensureSubModulesLoaded();
      ensureFloatingMapButtons();
      applyZoomScaleCssVars();
      updateMarkersOcclusion();
      setTimeout(() => glMap.resize(), 150);
      return;
    }
    const mapEl = document.getElementById('gojekLiveMap');
    if (!mapEl) return;

    const [ok] = await Promise.all([ensureMapLibreLoaded(), ensureSubModulesLoaded()]);
    if (!ok) {
      mapEl.innerHTML = '<div style="padding:20px;text-align:center;color:#B91C1C;font-weight:700;">Gagal memuat MapLibre GL JS 3D.</div>';
      return;
    }

    const st = getAppState();
    window.ensureQmapsIconStyles?.();
    window.ensureQmapsWalkStyles?.();
    window.ensureQmapsGameStyles?.();

    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [{ lat: -3.410452, lng: 114.672451 }];
    const startLat = st.lat ?? whList[0].lat;
    const startLng = st.lng ?? whList[0].lng;
    mapEl.innerHTML = ''; mapEl.style.transform = 'none';

    glMap = new window.maplibregl.Map({
      container: 'gojekLiveMap',
      style: MAP_STYLES[activeStyleKey] || MAP_STYLES.default,
      center: [startLng, startLat],
      zoom: 16.5,
      pitch: is3dNavActive ? 60 : 0,
      bearing: st.heading || 0,
      maxPitch: 75,
      antialias: true
    });
    glMap.invalidateSize = () => glMap.resize();
    glMap.flyToOriginal = glMap.flyTo.bind(glMap);
    glMap.flyTo = function (latLngOrOpts, zoomOpt) {
      if (Array.isArray(latLngOrOpts)) {
        return glMap.flyToOriginal({ center: [latLngOrOpts[1], latLngOrOpts[0]], zoom: zoomOpt || glMap.getZoom(), pitch: is3dNavActive ? 60 : 0, duration: 750 });
      }
      return glMap.flyToOriginal(latLngOrOpts);
    };
    window.gojekMap = glMap;

    // Update skala & sembunyikan objek di balik gedung setiap kali kamera bergerak/berputar
    glMap.on('zoom', () => { applyZoomScaleCssVars(); updateMarkersOcclusion(); });
    glMap.on('rotate', () => { updateMarkersOcclusion(); refreshWalkAvatarSprite(); });
    glMap.on('pitch', updateMarkersOcclusion);
    glMap.on('move', updateMarkersOcclusion);
    glMap.on('dragstart', () => { if (!window.__QMAPS_HELI_STATE__?.active && !walkState.active) isFollowDeviceMode = false; });
    glMap.on('moveend', () => {
      applyZoomScaleCssVars();
      updateMarkersOcclusion();
      if (moveEndDebounceTimer) clearTimeout(moveEndDebounceTimer);
      moveEndDebounceTimer = setTimeout(() => { if (glMap && glMap.getZoom() >= 13.8) refresh3DBuildingsViewportOnly(); }, 220);
    });

    glMap.on('load', async () => {
      await ensureSubModulesLoaded();
      hideCompassButton();
      syncRadarControlsUI();
      applyZoomScaleCssVars();
      ensureDataLayers();
      window.renderWarehouseMarkersOnMap();
      window.renderSrPointsOnMap();
      if (st.lat !== null && st.lng !== null) {
        window.updateVehicleOnMap(st.lat, st.lng, st.heading || 0, false);
      }
      updateMarkersOcclusion();
      window.syncLiveMapCustomersFromCustDetail();
      window.startRealDeviceGpsTracking(false, true);

      if (window.__QMAPS_GAME_ENABLED__) {
        window.ensureHeliQuickButton?.();
        window.renderHelicopterMarker?.();
        window.startKeyMonsterScheduler?.();
      } else {
        window.setQmapsGameModuleActive?.(false);
      }
      window.ensureWalkToggleButton?.();
    });

    glMap.on('style.load', () => {
      hideCompassButton();
      syncRadarControlsUI();
      applyZoomScaleCssVars();
      ensureDataLayers();
      window.renderOutletsOnMap();
      window.renderWarehouseMarkersOnMap();
      updateMarkersOcclusion();
      if (window.__QMAPS_GAME_ENABLED__) {
        window.ensureHeliQuickButton?.();
        window.renderHelicopterMarker?.();
      }
    });

    ensureFloatingMapButtons();
  };

  // =======================================================================
  // 6. REAL GPS TRACKER PERANGKAT (TANPA SPAM TOAST)
  // =======================================================================
  window.startRealDeviceGpsTracking = function (recenter = false, silent = false) {
    if (!navigator.geolocation) return;
    const st = getAppState();
    const busyMode = () => Boolean(window.__QMAPS_HELI_STATE__?.active) || walkState.active;
    if (recenter && !busyMode()) isFollowDeviceMode = true;

    if (realGpsWatchId !== null) {
      navigator.geolocation.getCurrentPosition((pos) => {
        gpsDeniedNotified = false;
        st.lat = pos.coords.latitude; st.lng = pos.coords.longitude;
        if (pos.coords.heading !== null && !isNaN(pos.coords.heading)) st.heading = pos.coords.heading;
        window.updateVehicleOnMap(st.lat, st.lng, st.heading, !busyMode());
        window.renderSrPointsOnMap();
      }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
      return;
    }

    realGpsWatchId = navigator.geolocation.watchPosition((pos) => {
      gpsDeniedNotified = false;
      const { latitude, longitude, heading, speed } = pos.coords;
      const prev = lastGpsFix;
      let nextH = st.heading || 0;
      if (heading !== null && !isNaN(heading) && (speed === null || speed > 0.4)) nextH = heading;
      else if (prev && (window.calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0) >= 2) {
        nextH = window.calcBearingDegrees(prev.lat, prev.lng, latitude, longitude);
      }
      st.lat = latitude; st.lng = longitude; st.heading = nextH;
      lastGpsFix = { lat: latitude, lng: longitude };
      if (!walkState.active) {
        window.updateVehicleOnMap(latitude, longitude, nextH, isFollowDeviceMode && !busyMode());
      }
      if (prev && (window.calcDistanceMeters(prev.lat, prev.lng, latitude, longitude) || 0) >= 15) {
        window.renderSrPointsOnMap();
      }
    }, (err) => {
      if (err && err.code === 1 && !silent && !gpsDeniedNotified && isLiveMapVisible()) {
        gpsDeniedNotified = true;
        if (typeof showToast === 'function') showToast('Izin lokasi diblokir browser. Izinkan Lokasi di pengaturan situs.', 'warning');
      }
    }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 });
  };
  window.startLiveGpsTracking = window.startRealDeviceGpsTracking;

  // =======================================================================
  // 7. VEHICLE (AUTO PARKIR LUAR GEDUNG), OUTLET, RUTE & PLAZA SECURITY WH
  // =======================================================================
  function buildVehiclePopupHtml() {
    const st = getAppState();
    const u = st.currentUser || {};
    const coord = (st.lat !== null && st.lng !== null) ? `${st.lat.toFixed(5)}, ${st.lng.toFixed(5)}` : 'Menunggu GPS';
    return `<div style="font-family:sans-serif;min-width:165px;line-height:1.35;color:#0F172A;"><b>${u.name || 'User Aktif'}</b> (${u.region || '-'})<br><span style="font-size:10px;color:#475569;">${u.position || '-'} • ${(u.unit || 'MOTOR').toUpperCase()}</span><br><span style="font-size:9.5px;font-family:monospace;color:#059669;">📍 ${coord}</span></div>`;
  }

  window.updateVehicleOnMap = function (lat, lng, headingDeg = null, centerMap = false) {
    if (!glMap || lat === null || lng === null) return;
    const st = getAppState();
    if (headingDeg !== null && !isNaN(headingDeg)) st.heading = headingDeg;
    const regText = st.currentUser?.region || 'REG';

    const parked = typeof window.resolveSafeParkingCoord === 'function'
      ? window.resolveSafeParkingCoord(lng, lat, st.currentUser?.nik || regText, 4)
      : { lng, lat, isParked: false };

    const show3dIcon = window.__QMAPS_ICONS_ENABLED__ && typeof window.getGoRideMotor3DSvg === 'function';
    const pos = String(st.currentUser?.position || '').trim().toUpperCase();
    const isStandardSr = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    const svg = show3dIcon
      ? (!isStandardSr ? window.getPoliceCar3DSvg(48, 56) : (isUserVanUnit() ? window.getGoCarVan3DSvg(50, 58) : window.getGoRideMotor3DSvg(40, 48)))
      : '';

    const html = show3dIcon
      ? `<div class="qmaps-veh-node-dot" style="display:none;width:11px;height:11px;border-radius:999px;background:#EF4444;border:2px solid #fff;box-shadow:0 0 6px rgba(239,68,68,0.85);"></div><div class="qmaps-veh-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><div class="qmaps-veh-label" style="margin-bottom:2px;padding:1.5px 8px;border-radius:999px;background:rgba(15,23,42,0.82);color:#fff;font-size:9px;font-weight:800;border:1px solid #38BDF8;white-space:nowrap;">${st.currentUser?.name || regText}</div><div>${svg}</div></div>`
      : `<div style="display:flex;flex-direction:column;align-items:center;"><div style="margin-bottom:2px;padding:1px 6px;border-radius:999px;background:rgba(15,23,42,0.82);color:#fff;font-size:8.5px;font-weight:800;white-space:nowrap;">${regText}</div><div style="width:12px;height:12px;border-radius:999px;background:#0284C7;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div></div>`;

    if (!vehicleMarker) {
      vehicleEl = document.createElement('div');
      vehicleEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;';
      vehicleEl.innerHTML = html;
      vehicleMarker = new window.maplibregl.Marker({ element: vehicleEl, anchor: 'bottom' }).setLngLat([parked.lng, parked.lat]).setPopup(new window.maplibregl.Popup({ offset: 26 }).setHTML(buildVehiclePopupHtml())).addTo(glMap);
    } else {
      vehicleEl.innerHTML = html;
      vehicleMarker.setLngLat([parked.lng, parked.lat]);
    }

    if (centerMap && isFollowDeviceMode && !window.__QMAPS_HELI_STATE__?.active && !walkState.active) {
      glMap.easeTo({ center: [lng, lat], bearing: is3dNavActive ? (st.heading || 0) : 0, pitch: is3dNavActive ? 60 : 0, duration: 600 });
    }
    updateMarkersOcclusion();
  };

  window.renderOutletsOnMap = function () {
    if (!glMap) return;
    ensureDataLayers();
    if (window.buildOutletsPointGeoJson) {
      glMap.getSource('qmaps-outlets-src')?.setData(window.buildOutletsPointGeoJson(getAppState().outlets || [], currentOutletSubFilter));
    }
    refresh3DBuildingsViewportOnly();
  };

  window.clearRouteLayers = function () {
    glMap?.getSource('qmaps-route-src')?.setData({ type: 'FeatureCollection', features: [] });
  };

  window.drawRouteToTargetOutlet = async function (userLat, userLng) {
    const st = getAppState();
    if (!glMap || !st.selectedTargetOutletId) { window.clearRouteLayers(); return; }
    const target = (st.outlets || []).find(o => String(o.id) === String(st.selectedTargetOutletId));
    if (!target || target.lat === null || target.lng === null || isFetchingRoute) return;
    isFetchingRoute = true;
    try {
      const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${userLng},${userLat};${target.lng},${target.lat}?overview=full&geometries=geojson`);
      const data = await res.json();
      if (data.code === 'Ok' && data.routes?.[0]) {
        const coords = data.routes[0].geometry.coordinates;
        glMap.getSource('qmaps-route-src')?.setData({
          type: 'FeatureCollection',
          features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[userLng, userLat], ...coords, [target.lng, target.lat]] } }]
        });
      }
    } catch (_) {} finally { isFetchingRoute = false; }
  };

  window.goToSelectedOutlet = function (outletId) {
    const st = getAppState();
    const target = (st.outlets || []).find(o => String(o.id) === String(outletId));
    if (!target || target.lat === null || target.lng === null) return;
    st.selectedTargetOutletId = String(target.id);
    if (window.__QMAPS_HELI_STATE__?.active) window.toggleHelicopterPilotMode?.(false);
    if (walkState.active) window.toggleWalkMode(false);
    isFollowDeviceMode = true; is3dNavActive = true;
    window.renderOutletsOnMap();
    if (st.lat !== null && st.lng !== null) {
      window.drawRouteToTargetOutlet(st.lat, st.lng);
      window.setMap3DNavigationTilt(true);
      glMap.easeTo({
        center: [st.lng, st.lat], zoom: 17.5, pitch: 62,
        bearing: window.calcBearingDegrees(st.lat, st.lng, target.lat, target.lng), duration: 850
      });
    }
  };
  window.focusOutletOnMap = window.goToSelectedOutlet;

  window.renderWarehouseMarkersOnMap = function () {
    window.ensureQmapsIconStyles?.();
    whMarkers.forEach(m => m.remove()); whMarkers = [];
    if (!glMap || typeof window.getWhPlazaCrewSvg !== 'function') return;
    (window.QMAPS_WAREHOUSE_LOCATIONS || []).forEach(wh => {
      const el = document.createElement('div');
      el.style.display = window.__QMAPS_ICONS_ENABLED__ ? '' : 'none';
      el.innerHTML = `<div class="qmaps-wh-staff-detail qmaps-crew-scalable">${window.getWhPlazaCrewSvg()}</div>`;
      const m = new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([wh.lng, wh.lat - 0.000165])
        .setPopup(new window.maplibregl.Popup({ offset: 28 }).setHTML(`<b>🏢 ${wh.name}</b><br><span style="font-size:10px;color:#475569;">Kantor 3 Lantai 3D • Security & Parkir Luar Aktif</span>`))
        .addTo(glMap);
      whMarkers.push(m);
    });
    applyZoomScaleCssVars();
    updateMarkersOcclusion();
  };

  // =======================================================================
  // 8. PEER SR, AUTO PARKIR, FILTER RADIUS RADAR & BEEP DETEKTOR
  // =======================================================================
  function parseLatLngFlexible(u) {
    const la = Number(u?.lat ?? u?.latitude), ln = Number(u?.lng ?? u?.longitude);
    if (!isNaN(la) && !isNaN(ln) && (la !== 0 || ln !== 0)) return { lat: la, lng: ln };
    const m = String(u?.login_location || u?.loginLocation || '').match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
    return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
  }

  window.isUserActiveToday = function (u) {
    const d = String(u?.loginDate || '').trim();
    if (!d || d === '-' || d.toLowerCase().includes('belum')) return false;
    const now = new Date(), dd = String(now.getDate()).padStart(2, '0'), mm = String(now.getMonth() + 1).padStart(2, '0'), yyyy = now.getFullYear();
    return d.includes(`${dd}/${mm}/${yyyy}`) || d.includes(`${yyyy}-${mm}-${dd}`);
  };

  window.updateUserStatusListSummary = function () {
    const users = Array.isArray(getAppState().srPoints) ? getAppState().srPoints : [];
    const act = users.filter(u => window.isUserActiveToday(u)).length;
    if (typeof setSafeText === 'function') {
      setSafeText('drawerUserActiveBadge', act); setSafeText('drawerUserNonActiveBadge', users.length - act);
      setSafeText('rosterCountAll', users.length); setSafeText('rosterCountAct', act); setSafeText('rosterCountNon', users.length - act);
    }
  };

  window.syncLiveActiveUsersFromServer = async function () {
    const st = getAppState();
    if (!st.currentUser) return;
    try {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) return;
      const rows = (await resp.json())?.users || [];
      if (!rows.length) return;
      st.srPoints = rows.map(u => {
        const c = parseLatLngFlexible(u);
        return { nik: String(u.nik || '').trim(), name: u.name_sr || u.name || u.region || '-', position: u.position || '', region: u.region || '-', wh: u.wh || '-', unit: u.unit || 'MOTOR', loginDate: String(u.login_date || '').trim() || '-', lat: c?.lat ?? null, lng: c?.lng ?? null };
      });
      window.updateUserStatusListSummary();
      window.renderSrPointsOnMap();
    } catch (_) {}
  };
  setInterval(() => { if (getAppState().currentUser && isLiveMapVisible()) window.syncLiveActiveUsersFromServer(); }, 25000);

  window.renderSrPointsOnMap = function () {
    srMarkers.forEach(m => m.remove()); srMarkers = [];
    if (!glMap) return;

    const st = getAppState();
    const myNik = String(st.currentUser?.nik || '').trim();
    const myLat = st.lat, myLng = st.lng;
    const hasMyGps = myLat !== null && myLng !== null && !isNaN(myLat) && !isNaN(myLng);
    const useRadiusFilter = hasMyGps && radarDetectionRadiusMeters < 9999999;
    const show3dIcon = window.__QMAPS_ICONS_ENABLED__ && typeof window.getGoRideMotor3DSvg === 'function';

    const nextInRangeNiks = new Set();
    let newSrDetected = false;
    let parkSlotCounter = 0;

    (st.srPoints || []).forEach(sr => {
      const nikKey = String(sr.nik || '').trim();
      if (sr.lat === null || sr.lng === null || nikKey === myNik) return;

      const isAct = window.isUserActiveToday(sr);
      if (currentRosterFilter === 'ACTIVE' && !isAct) return;
      if (currentRosterFilter === 'NON_ACTIVE' && isAct) return;

      const distMeters = hasMyGps ? window.calcDistanceMeters(myLat, myLng, sr.lat, sr.lng) : null;
      if (useRadiusFilter && distMeters !== null && distMeters > radarDetectionRadiusMeters) return;

      if (useRadiusFilter && nikKey) {
        nextInRangeNiks.add(nikKey);
        if (!radarInRangeNiks.has(nikKey)) newSrDetected = true;
      }

      const parked = typeof window.resolveSafeParkingCoord === 'function'
        ? window.resolveSafeParkingCoord(sr.lng, sr.lat, nikKey || sr.name, parkSlotCounter++)
        : { lng: sr.lng, lat: sr.lat, isParked: false };

      const distText = distMeters !== null ? `<br><span style="color:#0369A1;font-weight:700;">📡 ${window.formatDistanceText(distMeters)}</span>` : '';
      const dotColor = isAct ? '#10B981' : '#EF4444';
      const popupHtml = `<div style="font-family:sans-serif;font-size:11px;line-height:1.35;color:#0F172A;"><b>${sr.name}</b> (${sr.region})<br><span style="color:#475569;">${sr.position || '-'} • WH: ${sr.wh || '-'}</span>${distText}</div>`;

      const el = document.createElement('div');
      if (show3dIcon) {
        const isVan = String(sr.unit || '').toUpperCase().includes('VAN');
        const svg = !isFieldStaffPosition(sr.position)
          ? window.getPoliceCar3DSvg(34, 40)
          : (isAct ? (isVan ? window.getGoCarVan3DSvg(34, 40) : window.getGoRideMotor3DSvg(30, 36)) : (isVan ? window.getRedVan3DSvg(32, 38) : window.getRedMotor3DSvg(28, 34)));
        el.innerHTML = `<div class="qmaps-sr-node-dot" style="display:none;width:9px;height:9px;border-radius:999px;background:${dotColor};border:1.5px solid #fff;box-shadow:0 0 4px rgba(0,0,0,0.4);"></div><div class="qmaps-sr-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><span class="qmaps-sr-label" style="padding:1px 6px;border-radius:999px;background:rgba(15,23,42,0.78);color:#fff;font-size:8.5px;font-weight:800;white-space:nowrap;">${sr.region} • ${sr.name}</span>${svg}</div>`;
      } else {
        el.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;"><span style="padding:1px 5px;border-radius:999px;background:rgba(15,23,42,0.8);color:#fff;font-size:7.5px;font-weight:700;white-space:nowrap;">${sr.region}</span><div style="width:9px;height:9px;border-radius:999px;background:${dotColor};border:1.5px solid #fff;"></div></div>`;
      }

      const marker = new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([parked.lng, parked.lat])
        .setPopup(new window.maplibregl.Popup({ offset: 18 }).setHTML(popupHtml))
        .addTo(glMap);
      srMarkers.push(marker);
    });

    radarInRangeNiks = nextInRangeNiks;
    if (newSrDetected && isLiveMapVisible() && !radarDetectorMuted) {
      playRadarBeepSound(false);
    }
    applyZoomScaleCssVars();
    updateMarkersOcclusion();
  };

  // =======================================================================
  // 9. UI CONTROLS & DATA CUSTOMER DARI /api/cust_detail
  // =======================================================================
  window.toggleMapLayerPicker = () => { document.getElementById('radarRadiusMenu')?.classList.add('hidden'); document.getElementById('mapLayerPickerBar')?.classList.toggle('hidden'); };
  window.selectMapBaseLayer = (k) => { if (!glMap) return; activeStyleKey = k === 'satellite' ? 'osm_raster' : (k === 'terrain' ? 'bright' : 'default'); glMap.setStyle(MAP_STYLES[activeStyleKey]); };
  window.toggleMapOverlayLayer = () => {};
  window.renderCctvPointsOnMap = () => {};
  window.toggleRadarRadiusMenu = (e) => { e?.stopPropagation(); document.getElementById('mapLayerPickerBar')?.classList.add('hidden'); document.getElementById('radarRadiusMenu')?.classList.toggle('hidden'); };

  window.setRadarDetectionRadius = (m) => {
    radarDetectionRadiusMeters = Number(m) || 1000;
    localStorage.setItem('qmaps_radar_radius_m', String(radarDetectionRadiusMeters));
    radarInRangeNiks.clear();
    syncRadarControlsUI();
    document.getElementById('radarRadiusMenu')?.classList.add('hidden');
    window.renderSrPointsOnMap();
  };

  window.toggleRadarDetectorMute = () => {
    radarDetectorMuted = !radarDetectorMuted;
    localStorage.setItem('qmaps_radar_muted', radarDetectorMuted ? '1' : '0');
    syncRadarControlsUI();
    if (!radarDetectorMuted) playRadarBeepSound(true);
  };

  window.toggleMapLeftDrawer = () => { isMapLeftDrawerHidden = !isMapLeftDrawerHidden; localStorage.setItem('qmaps_map_drawer_hidden', isMapLeftDrawerHidden ? '1' : '0'); const d = document.getElementById('mapLeftControlDrawer'); if (d) d.style.transform = isMapLeftDrawerHidden ? 'translateX(-44px)' : 'translateX(0px)'; };
  window.closeAllMapSubDrawers = () => ['userRosterSubDrawer', 'outletRosterSubDrawer'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
  window.toggleUserRosterSubDrawer = (e) => { e?.stopPropagation(); const s = document.getElementById('userRosterSubDrawer'); if (!s) return; document.getElementById('outletRosterSubDrawer')?.classList.add('hidden'); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); };
  window.toggleOutletRosterSubDrawer = (e) => { e?.stopPropagation(); const s = document.getElementById('outletRosterSubDrawer'); if (!s) return; document.getElementById('userRosterSubDrawer')?.classList.add('hidden'); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); if (o) window.renderOutletSubDrawerList(); };
  window.setOutletSubDrawerFilter = (m) => { currentOutletSubFilter = m; window.renderOutletSubDrawerList(); window.renderOutletsOnMap(); };
  window.setUserRosterFilter = (m) => { currentRosterFilter = m; window.renderSrPointsOnMap(); };

  window.renderOutletSubDrawerList = function () {
    const c = document.getElementById('outletSubDrawerCardsContainer'); if (!c) return;
    const q = (document.getElementById('subDrawerOutletSearchInput')?.value || '').trim().toLowerCase();
    const list = (getAppState().outlets || []).filter(o => {
      const k = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
      if (currentOutletSubFilter === 'KPP' && !k) return false;
      if (currentOutletSubFilter === 'NON_KPP' && k) return false;
      return !q || String(o.id || '').toLowerCase().includes(q) || String(o.name || '').toLowerCase().includes(q);
    }).slice(0, 80);
    c.innerHTML = list.map(o => `<div onclick="goToSelectedOutlet('${String(o.id).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg bg-slate-950/40 hover:bg-slate-950/65 border border-white/15 cursor-pointer"><div class="text-[8.5px] text-amber-200 truncate">${o.id}</div><div class="text-[9px] text-white truncate">${o.name}</div><div class="text-[7.5px] text-sky-300 truncate">${o.reg} • ${o.category}</div></div>`).join('');
  };

  window.syncLiveMapCustomersFromCustDetail = async function () {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') return;
    try {
      const resp = await fetch(`/api/cust_detail?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const json = await resp.json();
      const rows = Array.isArray(json?.rows) ? json.rows : (Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []));
      if (!rows.length) return;
      const mapped = rows.map((r, i) => {
        let c = parseLatlongCust(r.latlong);
        if (!c && r.lat != null && r.lng != null) { const la = parseFloat(r.lat), ln = parseFloat(r.lng); if (Number.isFinite(la) && Number.isFinite(ln)) c = { lat: la, lng: ln }; }
        const id = String(r.customer || r.id || `CUST_${i + 1}`).trim();
        return { id, customer: id, name: r.company || r.name || id, company: r.company || '', reg: String(r.region || r.reg || '').trim().toUpperCase(), category: r.ch || r.channel || '', kppStatus: r.kpp_status || r.kppStatus || '', status: r.kpp_status || r.kppStatus || '-', lat: c?.lat ?? null, lng: c?.lng ?? null };
      });
      const st = getAppState();
      st.outlets = mapped;
      if (typeof state !== 'undefined' && state) state.outlets = mapped;
      if (typeof setSafeText === 'function') { setSafeText('drawerOutletCountBadge', mapped.length); setSafeText('subDrawerOutletTotalLabel', `${mapped.length.toLocaleString('id-ID')} Outlet`); }
      window.renderOutletsOnMap(); window.renderOutletSubDrawerList();
    } catch (_) {}
  };

  // =======================================================================
  // 10. MODE KELUAR MOBIL & AVATAR IKUTI KURSOR 360° (TANPA ANALOG TERPISAH)
  // =======================================================================
  const walkState = {
    active: false,
    followCursor: false,
    carDoorOpen: false,
    carLat: null,
    carLng: null,
    lat: null,
    lng: null,
    heading: 0,         // arah hadap avatar (0 = utara)
    camBearing: 0,      // arah kamera 360°
    lastViewDir: '',
    targetLng: null,
    targetLat: null,
    camYawDelta: 0,
    keys: {},
    rafId: null,
    lastTs: 0,
    playerMarker: null,
    playerEl: null,
    pointerBound: false
  };

  function shortestAngleDelta(fromDeg, toDeg) {
    return ((toDeg - fromDeg + 540) % 360) - 180;
  }

  function refreshWalkAvatarSprite(force = false) {
    if (!walkState.playerEl || typeof window.getPlayerRobloxSvg !== 'function') return;
    const viewDir = typeof window.getRelativeAvatarView === 'function'
      ? window.getRelativeAvatarView(walkState.heading, glMap ? glMap.getBearing() : walkState.camBearing)
      : 'back';
    const key = `${viewDir}_${walkState.followCursor ? 1 : 0}`;
    if (!force && walkState.lastViewDir === key) return;
    walkState.lastViewDir = key;
    const st = getAppState();
    walkState.playerEl.innerHTML = window.getPlayerRobloxSvg(36, 44, st.currentUser?.name || 'SAYA', viewDir, walkState.followCursor);
  }

  function setParkedVehicleDoorState(isOpen) {
    walkState.carDoorOpen = Boolean(isOpen);
    if (!vehicleEl || !window.getParkedCarWithDoorSvg) return;
    const st = getAppState();
    const pos = String(st.currentUser?.position || '').trim().toUpperCase();
    const isStandardSr = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    const svg = window.getParkedCarWithDoorSvg(50, 58, isOpen, !isStandardSr);
    const label = st.currentUser?.name || st.currentUser?.region || 'REG';
    vehicleEl.innerHTML = `
      <div class="qmaps-veh-node-dot" style="display:none;width:11px;height:11px;border-radius:999px;background:#EF4444;border:2px solid #fff;"></div>
      <div class="qmaps-veh-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;">
        <div class="qmaps-veh-label" style="margin-bottom:2px;padding:1.5px 8px;border-radius:999px;background:rgba(15,23,42,0.82);color:#fff;font-size:9px;font-weight:800;border:1px solid #38BDF8;white-space:nowrap;">${label}</div>
        <div>${svg}</div>
      </div>
    `;
    updateMarkersOcclusion();
  }

  function buildWalkHud() {
    if (document.getElementById('qmapsWalkHud')) return;
    const mapBox = document.getElementById('mapContainerBox') || document.body;
    const hud = document.createElement('div');
    hud.id = 'qmapsWalkHud';
    hud.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:56;display:none;';
    hud.innerHTML = `
      <div style="position:absolute;top:12px;left:50%;transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:rgba(15,23,42,0.9);border:1.5px solid #38BDF8;color:#fff;font-size:10px;font-weight:800;box-shadow:0 6px 16px rgba(0,0,0,0.45);">
        <span id="qmapsWalkStatusLabel">🚶 Klik Avatar untuk Ikuti Kursor 360°</span>
        <button type="button" onclick="window.toggleWalkMode(false)"
          style="padding:3px 9px;border-radius:6px;border:none;background:#0284C7;color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;">
          🚗 MASUK MOBIL
        </button>
      </div>
      <div style="position:absolute;right:14px;bottom:280px;pointer-events:auto;display:flex;gap:6px;">
        <button id="qmapsCamRotL" type="button" title="Putar Kamera Kiri" style="width:36px;height:34px;border-radius:10px;border:1.5px solid #38BDF8;background:rgba(15,23,42,0.86);color:#fff;font-size:14px;font-weight:900;cursor:pointer;">↺</button>
        <button id="qmapsCamRotR" type="button" title="Putar Kamera Kanan" style="width:36px;height:34px;border-radius:10px;border:1.5px solid #38BDF8;background:rgba(15,23,42,0.86);color:#fff;font-size:14px;font-weight:900;cursor:pointer;">↻</button>
      </div>
    `;
    mapBox.appendChild(hud);

    const rotL = document.getElementById('qmapsCamRotL');
    const rotR = document.getElementById('qmapsCamRotR');
    rotL.addEventListener('pointerdown', () => { walkState.camYawDelta = -1; });
    rotL.addEventListener('pointerup',   () => { walkState.camYawDelta = 0; });
    rotL.addEventListener('pointerleave',() => { walkState.camYawDelta = 0; });
    rotR.addEventListener('pointerdown', () => { walkState.camYawDelta = 1; });
    rotR.addEventListener('pointerup',   () => { walkState.camYawDelta = 0; });
    rotR.addEventListener('pointerleave',() => { walkState.camYawDelta = 0; });
  }

  function updateWalkStatusLabel() {
    const lbl = document.getElementById('qmapsWalkStatusLabel');
    if (!lbl) return;
    lbl.textContent = walkState.followCursor
      ? '🎯 Mengikuti Kursor 360° (Klik Avatar untuk Berhenti)'
      : '🚶 Klik Avatar untuk Ikuti Kursor 360°';
  }

  function bindPointerFollowEvents() {
    if (walkState.pointerBound || !glMap) return;
    walkState.pointerBound = true;
    const canvasContainer = glMap.getCanvasContainer();
    canvasContainer.addEventListener('pointermove', (e) => {
      if (!walkState.active || !walkState.followCursor || !glMap) return;
      const rect = canvasContainer.getBoundingClientRect();
      const ll = glMap.unproject([e.clientX - rect.left, e.clientY - rect.top]);
      walkState.targetLng = ll.lng;
      walkState.targetLat = ll.lat;
    });
  }

  function startWalkLoop() {
    if (walkState.rafId) return;
    walkState.lastTs = performance.now();

    const tick = (now) => {
      if (!walkState.active || !glMap) { walkState.rafId = null; return; }
      const dt = Math.min(0.08, (now - walkState.lastTs) / 1000);
      walkState.lastTs = now;

      let moving = false;

      // 1. Mode Ikuti Kursor Langsung dari Logika Avatar
      if (walkState.followCursor && walkState.targetLng !== null && walkState.targetLat !== null) {
        const dx = walkState.targetLng - walkState.lng;
        const dy = walkState.targetLat - walkState.lat;
        const distDeg = Math.hypot(dx, dy);

        if (distDeg > 0.000025) {
          moving = true;
          const desiredHeading = window.calcBearingDegrees(walkState.lat, walkState.lng, walkState.targetLat, walkState.targetLng);
          const diffH = shortestAngleDelta(walkState.heading, desiredHeading);
          walkState.heading = (walkState.heading + diffH * Math.min(1, dt * 8) + 360) % 360;

          // Gerak halus menuju kursor
          const step = Math.min(distDeg, 0.00022 * dt);
          walkState.lng += (dx / distDeg) * step;
          walkState.lat += (dy / distDeg) * step;

          // Kamera 360° otomatis mengikuti arah hadap avatar
          const diffCam = shortestAngleDelta(walkState.camBearing, walkState.heading);
          walkState.camBearing = (walkState.camBearing + diffCam * Math.min(1, dt * 3.8) + 360) % 360;
        }
      }

      // 2. Dukungan opsional WASD / Panah & tombol putar ↺/↻
      const k = walkState.keys;
      const fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
      const str = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      const yaw = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0) + walkState.camYawDelta;

      if (Math.abs(yaw) > 0.05) {
        walkState.camBearing = (walkState.camBearing + yaw * 110 * dt + 360) % 360;
      }

      if (Math.hypot(fwd, str) > 0.1) {
        moving = true;
        const rad = (walkState.camBearing * Math.PI) / 180;
        const speedDeg = 0.00018 * dt;
        const dLng = (Math.sin(rad) * fwd + Math.cos(rad) * str) * speedDeg;
        const dLat = (Math.cos(rad) * fwd - Math.sin(rad) * str) * speedDeg;
        walkState.lng += dLng;
        walkState.lat += dLat;
        walkState.heading = (Math.atan2(dLng, dLat) * 180 / Math.PI + 360) % 360;
      }

      if (walkState.playerEl) walkState.playerEl.classList.toggle('qmaps-player-walking', moving);
      if (walkState.playerMarker) walkState.playerMarker.setLngLat([walkState.lng, walkState.lat]);

      glMap.jumpTo({
        center: [walkState.lng, walkState.lat],
        bearing: walkState.camBearing,
        pitch: 66,
        zoom: 19.0
      });

      refreshWalkAvatarSprite(false);
      updateMarkersOcclusion();

      walkState.rafId = requestAnimationFrame(tick);
    };
    walkState.rafId = requestAnimationFrame(tick);
  }

  window.toggleWalkMode = function (forceState) {
    if (!glMap) return;
    window.ensureQmapsWalkStyles?.();
    buildWalkHud();
    bindPointerFollowEvents();
    const st = getAppState();
    const next = typeof forceState === 'boolean' ? forceState : !walkState.active;

    if (next) {
      if (window.__QMAPS_HELI_STATE__?.active) window.toggleHelicopterPilotMode?.(false);
      const carLL = vehicleMarker ? vehicleMarker.getLngLat() : { lng: st.lng || 114.672451, lat: st.lat || -3.410722 };
      walkState.carLat = carLL.lat;
      walkState.carLng = carLL.lng;
      walkState.lat = carLL.lat;
      walkState.lng = carLL.lng - 0.000055;
      walkState.heading = glMap.getBearing() || 0;
      walkState.camBearing = walkState.heading;
      walkState.targetLng = null;
      walkState.targetLat = null;
      walkState.followCursor = false;
      walkState.active = true;
      isFollowDeviceMode = false;

      setParkedVehicleDoorState(true);

      if (!walkState.playerEl) {
        walkState.playerEl = document.createElement('div');
        walkState.playerEl.title = 'Klik avatar untuk mengaktifkan/mematikan Ikuti Kursor 360°';
        walkState.playerEl.addEventListener('click', (e) => {
          e.stopPropagation();
          walkState.followCursor = !walkState.followCursor;
          if (!walkState.followCursor) {
            walkState.targetLng = null;
            walkState.targetLat = null;
          }
          refreshWalkAvatarSprite(true);
          updateWalkStatusLabel();
        });
      }
      refreshWalkAvatarSprite(true);

      if (!walkState.playerMarker) {
        walkState.playerMarker = new window.maplibregl.Marker({ element: walkState.playerEl, anchor: 'bottom' })
          .setLngLat([walkState.lng, walkState.lat])
          .addTo(glMap);
      } else {
        walkState.playerMarker.setLngLat([walkState.lng, walkState.lat]);
      }

      document.getElementById('qmapsWalkHud').style.display = 'block';
      updateWalkStatusLabel();
      const btn = document.getElementById('qmapsBtnWalkToggle');
      if (btn) { btn.textContent = '🚗 MASUK'; btn.style.background = '#0284C7'; }

      startWalkLoop();
      if (typeof showToast === 'function') showToast('🚪 Pintu terbuka! Klik avatar Anda agar berjalan mengikuti kursor 360°.', 'success');
    } else {
      walkState.active = false;
      walkState.followCursor = false;
      walkState.targetLng = null;
      walkState.targetLat = null;
      walkState.keys = {};
      if (walkState.rafId) { cancelAnimationFrame(walkState.rafId); walkState.rafId = null; }
      if (walkState.playerMarker) { walkState.playerMarker.remove(); walkState.playerMarker = null; }
      setParkedVehicleDoorState(false);

      document.getElementById('qmapsWalkHud').style.display = 'none';
      const btn = document.getElementById('qmapsBtnWalkToggle');
      if (btn) { btn.textContent = '🚪 KELUAR'; btn.style.background = '#0F766E'; }

      isFollowDeviceMode = true;
      glMap.easeTo({ center: [walkState.carLng || st.lng, walkState.carLat || st.lat], zoom: 17.5, pitch: 60, duration: 600 });
    }
  };

  window.addEventListener('keydown', (e) => { if (walkState.active) walkState.keys[e.code] = true; });
  window.addEventListener('keyup',   (e) => { if (walkState.active) walkState.keys[e.code] = false; });

  window.ensureWalkToggleButton = function () {
    const mapBox = document.getElementById('mapContainerBox');
    if (!mapBox || document.getElementById('qmapsBtnWalkToggle')) return;
    const btn = document.createElement('button');
    btn.id = 'qmapsBtnWalkToggle';
    btn.type = 'button';
    btn.textContent = '🚪 KELUAR';
    btn.title = 'Keluar dari Mobil & Jalan Kaki 360°';
    btn.style.cssText = 'position:absolute;right:12px;bottom:244px;z-index:46;height:28px;padding:0 10px;border-radius:8px;background:#0F766E;border:1px solid rgba(255,255,255,0.35);color:#fff;font-size:9.5px;font-weight:900;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.32);';
    btn.onclick = () => window.toggleWalkMode();
    mapBox.appendChild(btn);
  };
})();