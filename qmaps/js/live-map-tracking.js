// =========================================================================
// QMAPS MODULE: CORE LIVE MAP (MAPLIBRE GL JS + 3D VEHICLE + PHOTO PIN + 3D POPUP)
// File: qmaps/js/live-map-tracking.js
// =========================================================================
(function () {
  window.__QMAPS_LIVE_MAP_LOADED__ = true;
  const MAPLIBRE_CSS = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', MAPLIBRE_JS = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';
  const BASE_JS_DIR = (() => { const s = document.currentScript?.src || ''; if (s) return s.replace(/[^/]*$/, ''); const sc = document.querySelectorAll('script[src*="live-map-tracking"]'); return sc.length ? sc[sc.length - 1].src.replace(/[^/]*$/, '') : 'qmaps/js/'; })();
  const MAP_STYLES = { default: 'https://tiles.openfreemap.org/styles/liberty', positron: 'https://tiles.openfreemap.org/styles/positron', bright: 'https://tiles.openfreemap.org/styles/bright', osm_raster: { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '&copy; OSM' } }, layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm' }] } };

  let glMap = null, vehicleMarker = null, vehicleEl = null, srMarkers = [], whMarkers = [], outletPhotoMarkers = [], activeOutletPopup = null;
  let realGpsWatchId = null, lastGpsFix = null, gpsDeniedNotified = false, is3dNavActive = true, isFollowDeviceMode = true, isUserManualBearing = false;
  let isFetchingRoute = false, moveEndDebounceTimer = null, currentOutletSubFilter = 'ALL', currentRosterFilter = 'ALL';
  let radarDetectorMuted = localStorage.getItem('qmaps_radar_muted') === '1', radarDetectionRadiusMeters = Number(localStorage.getItem('qmaps_radar_radius_m') || 1000);
  let radarAudioCtx = null, radarInRangeNiks = new Set(), lastRadarBeepAt = 0, isMapLeftDrawerHidden = localStorage.getItem('qmaps_map_drawer_hidden') === '1', activeStyleKey = 'default';
  const active3dAgentIds = new Set(), camOrbitKeys = {}; let camOrbitRafId = null, camOrbitLastTs = 0;

  window.__QMAPS_ICONS_ENABLED__ = localStorage.getItem('qmaps_icons_enabled') !== '0';
  window.__QMAPS_GAME_ENABLED__  = localStorage.getItem('qmaps_game_enabled') !== '0';
  window.__QMAPS_VIEW_MODE__     = localStorage.getItem('qmaps_view_mode') || 'full';
  if (window.__QMAPS_VIEW_MODE__ === 'lite') is3dNavActive = false;

  window.__setQmapsFollowDeviceMode = v => { isFollowDeviceMode = Boolean(v); if (v) isUserManualBearing = false; };
  window.__getQmapsVehicleRef = () => ({ marker: vehicleMarker, el: vehicleEl });
  window.__refreshQmapsOcclusion = () => updateMarkersOcclusion();

  const isWalkActive = () => Boolean(window.__isQmapsWalkActive?.());
  const getAppState = () => (window.state ||= (typeof state !== 'undefined' && state) ? state : { lat: null, lng: null, heading: 0, outlets: [], srPoints: [], currentUser: null, selectedTargetOutletId: null });
  const isLiveMapVisible = () => { const el = document.getElementById('gojekLiveMap'); if (!el || document.hidden) return false; const r = el.getBoundingClientRect(); return r.width > 50 && r.height > 50; };

  function closeActiveOutletPopup() {
    if (activeOutletPopup) {
      activeOutletPopup.remove();
      activeOutletPopup = null;
    }
  }

  function normalizeCustomerPhotoUrl(raw) {
    let url = String(raw || '').trim();
    if (!url || url === '-' || /^null|undefined$/i.test(url)) return '';
    const attrMatch = url.match(/(?:src|href)\s*=\s*["']([^"']+)["']/i);
    if (attrMatch) url = attrMatch[1].trim();
    const gDrive = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([a-zA-Z0-9_-]{15,})/i);
    if (gDrive) return `https://drive.google.com/thumbnail?id=${gDrive[1]}&sz=w300`;
    if (!/^https?:\/\//i.test(url) && !url.startsWith('data:image/')) {
      if (url.startsWith('//')) return 'https:' + url;
      return url.startsWith('/') ? url : '/' + url;
    }
    return url;
  }

  function extractCustomerPhotoFromRow(x) {
    if (!x || typeof x !== 'object') return '';
    const raw =
      x.profile || x.Profile || x.PROFILE ||
      x.profile_url || x.profile_photo || x.link_photo || x.link_foto ||
      x.photo_url || x.photo || x.foto || x.image_url || x.image || x.url_foto || x.store_photo || '';
    return normalizeCustomerPhotoUrl(raw);
  }

  function ensureOutletPhotoPinStyle() {
    if (document.getElementById('qmaps-outlet-photo-pin-style')) return;
    const s = document.createElement('style');
    s.id = 'qmaps-outlet-photo-pin-style';
    s.textContent = `
      .qmaps-photo-pin{position:relative;width:38px;height:48px;cursor:pointer;transform-origin:bottom center;transition:transform .16s ease,filter .16s ease;filter:drop-shadow(0 5px 8px rgba(15,23,42,.52))}
      .qmaps-photo-pin:hover{transform:scale(1.16) translateY(-2px);z-index:999!important}
      .qmaps-photo-pin-body{position:relative;width:38px;height:38px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--pin-color,#DC2626);border:2px solid rgba(255,255,255,.92);display:flex;align-items:center;justify-content:center;box-sizing:border-box}
      .qmaps-photo-pin-ring{width:29px;height:29px;border-radius:50%;transform:rotate(45deg);overflow:hidden;background:#FFFFFF;border:2px solid #FFFFFF;box-shadow:inset 0 0 2px rgba(0,0,0,.2);display:flex;align-items:center;justify-content:center}
      .qmaps-photo-pin-ring img{width:100%;height:100%;object-fit:cover;display:block}
      .qmaps-photo-pin-kpp{position:absolute;top:-6px;left:50%;transform:translateX(-50%);padding:0 5px;border-radius:999px;background:#059669;border:1px solid #FDE047;color:#FFFFFF;font:900 7px/12px system-ui,sans-serif;letter-spacing:.2px;pointer-events:none;box-shadow:0 2px 4px rgba(0,0,0,.45)}`;
    document.head.appendChild(s);
  }

  function clearOutletPhotoPins() {
    outletPhotoMarkers.forEach(m => m.remove());
    outletPhotoMarkers = [];
  }

  function renderOutletPhotoPinsOnMap() {
    clearOutletPhotoPins();
    if (!glMap || !window.__QMAPS_ICONS_ENABLED__ || glMap.getZoom() < 14.8) return;
    ensureOutletPhotoPinStyle();

    const st = getAppState(), b = glMap.getBounds(), outlets = st.outlets || [];
    let count = 0;

    for (let i = 0; i < outlets.length && count < 60; i++) {
      const o = outlets[i];
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng) || !o.photoUrl) continue;
      const isKpp = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
      if ((currentOutletSubFilter === 'KPP' && !isKpp) || (currentOutletSubFilter === 'NON_KPP' && isKpp)) continue;

      const rl = Number(o.lng), ra = Number(o.lat);
      if (rl < b.getWest() || rl > b.getEast() || ra < b.getSouth() || ra > b.getNorth()) continue;

      const pos = window.getFastSideOffsetCoord ? window.getFastSideOffsetCoord(rl, ra, o.id, 0.00014) : { lng: rl, lat: ra };
      const isTarget = st.selectedTargetOutletId && String(st.selectedTargetOutletId) === String(o.id);
      const pinColor = isTarget ? '#0284C7' : (isKpp ? '#059669' : '#DC2626');

      const el = document.createElement('div');
      el.className = 'qmaps-photo-pin';
      el.style.setProperty('--pin-color', pinColor);
      el.title = `${o.id} • ${o.name}`;
      el.innerHTML = `<div class="qmaps-photo-pin-body"><div class="qmaps-photo-pin-ring"><img src="${o.photoUrl.replace(/"/g, '&quot;')}" alt="${String(o.name || o.id).replace(/"/g, '&quot;')}" loading="lazy" referrerpolicy="no-referrer" /></div></div>${isKpp ? `<span class="qmaps-photo-pin-kpp">KPP</span>` : ''}`;
      const img = el.querySelector('img');
      if (img) img.onerror = () => { el.remove(); };

      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        handleOutletClick({ features: [{ properties: { id: o.id, name: o.name, reg: o.reg || '-', status: o.status || '-', photoUrl: o.photoUrl, isKpp: isKpp ? 1 : 0, lat: ra, lng: rl } }] });
      });

      outletPhotoMarkers.push(new window.maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -10] }).setLngLat([pos.lng, pos.lat]).addTo(glMap));
      count++;
    }
  }

  function openVehicleGhostMenu() {
    if (!vehicleEl) return;
    vehicleEl.classList.remove('qmaps-occluded');
    window.showQmapsGhostMenu?.(
      vehicleEl,
      !isWalkActive()
        ? [{ label: '🚪 Keluar Mobil', onClick: () => window.toggleWalkMode?.(true) }]
        : [{ label: '🚗 Jalan & Masuk Mobil', onClick: () => window.commandWalkBackToCar?.() }]
    );
  }

  function loadScriptOnce(fileName, flag) {
    if (window[flag]) return Promise.resolve(true);
    return new Promise(res => {
      const id = `qmaps-auto-${fileName.replace(/[^a-z0-9]/gi, '_')}`;
      if (document.getElementById(id)) { const t = setInterval(() => { if (window[flag]) { clearInterval(t); res(true); } }, 50); setTimeout(() => { clearInterval(t); res(Boolean(window[flag])); }, 4000); return; }
      const s = document.createElement('script'); s.id = id; s.src = `${BASE_JS_DIR}${fileName}?v=202612271937`; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s);
    });
  }
  const ensureSubModulesLoaded = async () => { await loadScriptOnce('live-map-icon.js', '__QMAPS_ICONS_LOADED__'); await loadScriptOnce('live-map-game.js', '__QMAPS_GAME_LOADED__'); };

  function applyZoomScaleCssVars() {
    const el = document.getElementById('gojekLiveMap'); if (!el || !glMap) return;
    const z = glMap.getZoom(), vs = Math.max(0.18, Math.min(1.05, Math.pow(1.45, z - 18.2)));
    el.style.setProperty('--qmaps-zoom-scale', vs.toFixed(3));
    el.style.setProperty('--qmaps-crew-scale', Math.max(0.24, Math.min(1.15, Math.pow(1.40, z - 18))).toFixed(3));
    el.style.setProperty('--qmaps-km-scale', Math.max(0.55, Math.min(1.05, vs * 1.15)).toFixed(3));
    el.classList.toggle('qmaps-zoom-far', z < 13); el.classList.toggle('qmaps-zoom-very-far', z < 10);
  }
  function updateMarkersOcclusion() {
    if (!glMap) return;
    if (vehicleMarker?.getElement()) vehicleMarker.getElement().classList.remove('qmaps-occluded');
    const apply = m => {
      if (!m) return; const el = m.getElement(); if (!el) return;
      el.classList.add('qmaps-marker-vis'); const ll = m.getLngLat();
      const occ = (window.isMarkerOccludedByWhBuilding?.(glMap, ll.lng, ll.lat)) || (window.isMarkerAboveHorizon?.(glMap, ll.lng, ll.lat));
      el.classList.toggle('qmaps-occluded', Boolean(occ));
    };
    whMarkers.forEach(apply); srMarkers.forEach(apply);
  }

  function startGlobalOrbitLoop() {
    if (camOrbitRafId) return; camOrbitLastTs = performance.now();
    const tick = now => {
      if (!glMap || isWalkActive() || document.getElementById('qmapsWhInteriorOverlay')) { camOrbitRafId = null; return; }
      const yaw = (camOrbitKeys.KeyE ? 1 : 0) - (camOrbitKeys.KeyQ ? 1 : 0), pit = (camOrbitKeys.KeyR ? 1 : 0) - (camOrbitKeys.KeyF ? 1 : 0);
      if (!yaw && !pit) { camOrbitRafId = null; return; }
      const dt = Math.min(0.05, (now - camOrbitLastTs) / 1000); camOrbitLastTs = now; isUserManualBearing = true;
      const nb = yaw ? (glMap.getBearing() + yaw * 95 * dt + 360) % 360 : glMap.getBearing(), np = pit ? Math.max(0, Math.min(84, glMap.getPitch() + pit * 48 * dt)) : glMap.getPitch();
      glMap.jumpTo({ bearing: nb, pitch: np }); window.updateQmapsSkyDome?.(document.getElementById('mapContainerBox'), np); updateMarkersOcclusion();
      camOrbitRafId = requestAnimationFrame(tick);
    };
    camOrbitRafId = requestAnimationFrame(tick);
  }
  window.addEventListener('keydown', e => { if (/^(input|textarea|select)$/i.test(e.target?.tagName || '') || e.target?.isContentEditable || isWalkActive() || document.getElementById('qmapsWhInteriorOverlay') || !glMap) return; if (['KeyQ', 'KeyE', 'KeyR', 'KeyF'].includes(e.code)) { camOrbitKeys[e.code] = true; startGlobalOrbitLoop(); } });
  window.addEventListener('keyup', e => { if (['KeyQ', 'KeyE', 'KeyR', 'KeyF'].includes(e.code)) camOrbitKeys[e.code] = false; });

  function playRadarBeepSound(isTest = false) {
    if (radarDetectorMuted && !isTest) return; const now = Date.now(); if (!isTest && now - lastRadarBeepAt < 6000) return; lastRadarBeepAt = now;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; radarAudioCtx ||= new AC(); if (radarAudioCtx.state === 'suspended') radarAudioCtx.resume().catch(() => {}); const t = radarAudioCtx.currentTime, o = radarAudioCtx.createOscillator(), g = radarAudioCtx.createGain(); o.frequency.setValueAtTime(920, t); o.frequency.exponentialRampToValueAtTime(1280, t + 0.08); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24); o.connect(g); g.connect(radarAudioCtx.destination); o.start(t); o.stop(t + 0.26); } catch (_) {}
  }
  const syncRadarControlsUI = () => { const l = document.getElementById('radarRadiusBtnLabel'); if (l) l.textContent = radarDetectionRadiusMeters >= 9999999 ? 'ALL' : `${radarDetectionRadiusMeters / 1000}KM`; document.getElementById('radarUnmuteIcon')?.classList.toggle('hidden', radarDetectorMuted); document.getElementById('radarMuteIcon')?.classList.toggle('hidden', !radarDetectorMuted); };
  function ensureMapLibreLoaded() {
    if (window.maplibregl?.Map) return Promise.resolve(true);
    if (!document.getElementById('qmaps-maplibre-css')) { const l = document.createElement('link'); l.id = 'qmaps-maplibre-css'; l.rel = 'stylesheet'; l.href = MAPLIBRE_CSS; document.head.appendChild(l); }
    return new Promise(res => { if (document.getElementById('qmaps-maplibre-js')) { const t = setInterval(() => { if (window.maplibregl) { clearInterval(t); res(true); } }, 60); setTimeout(() => { clearInterval(t); res(Boolean(window.maplibregl)); }, 6000); return; } const s = document.createElement('script'); s.id = 'qmaps-maplibre-js'; s.src = MAPLIBRE_JS; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); });
  }

  window.calcDistanceMeters = (a, b, c, d) => { if (a === null || b === null || c === null || d === null) return null; const r = x => x * Math.PI / 180, k = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(k), Math.sqrt(1 - k))); };
  window.calcBearingDegrees = (a, b, c, d) => { const r = x => x * Math.PI / 180, dl = r(d - b); return (Math.atan2(Math.sin(dl) * Math.cos(r(c)), Math.cos(r(a)) * Math.sin(r(c)) - Math.sin(r(a)) * Math.cos(r(c)) * Math.cos(dl)) * 180 / Math.PI + 360) % 360; };
  window.formatDistanceText = m => (m === null || isNaN(m)) ? 'Koordinat belum diisi' : (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(2).replace('.', ',')} km`);
  window.formatTravelEstimate = m => { if (m === null || isNaN(m)) return 'Jarak tidak tersedia'; const rm = Math.round(m * 1.25), mn = Math.max(1, Math.round(rm / 1000 / 40 * 60)); return `${rm < 1000 ? `${rm} m` : `${(rm / 1000).toFixed(1).replace('.', ',')} km`} • ±${mn < 60 ? `${mn} mnt` : `${Math.floor(mn / 60)} jam ${mn % 60} mnt`}`; };
  const parseLatlongCust = v => { const m = String(v || '').trim().match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/); if (!m) return null; const la = parseFloat(m[1]), ln = parseFloat(m[2]); return (Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) ? { lat: la, lng: ln } : null; };
  const isUserVanUnit = () => /VAN|MOBIL|CAR/i.test(getAppState().currentUser?.unit || '');
  const isFieldStaffPosition = p => { const s = String(p || '').toUpperCase().replace(/\s+/g, '-').trim(); return s === 'SR' || s.startsWith('SR-') || s === 'DRIVER' || s === 'MD'; };
  const getAvatarJacketColor = (sr, me, act) => me ? '#0284C7' : (!act ? '#DC2626' : (!isFieldStaffPosition(sr.position) ? '#D97706' : '#059669'));

  function hideCompassButton() {
    if (!document.getElementById('qmaps-hide-compass-style')) {
      const st = document.createElement('style'); st.id = 'qmaps-hide-compass-style';
      st.textContent = `#mapContainerBox,#gojekLiveMap,#gojekLiveMap .maplibregl-canvas-container,#gojekLiveMap .maplibregl-canvas{overflow:hidden!important;max-width:100%!important;box-sizing:border-box!important}.maplibregl-ctrl-compass,.maplibregl-ctrl-geolocate,#mapCompassBtn,#btnMapCompass,#btnCenterGps,.qmaps-compass-btn{display:none!important;visibility:hidden!important;pointer-events:none!important}.qmaps-css-fullscreen{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:99999!important;border-radius:0!important;margin:0!important;overflow:hidden!important}`;
      document.head.appendChild(st);
    }
    document.querySelectorAll('.maplibregl-ctrl-compass,.maplibregl-ctrl-geolocate,#mapCompassBtn,#btnMapCompass,.qmaps-compass-btn').forEach(e => e.remove());
    document.getElementById('mapLeftControlDrawer')?.querySelectorAll('button').forEach(b => { if (/compass|kompas|resetnorth|reset-north|heading|north|utara|bearing/i.test([b.id, b.className, b.title, b.getAttribute('aria-label'), b.getAttribute('onclick')].join(' '))) b.remove(); });
  }
  window.toggleMapFullscreen = async () => {
    const t = document.getElementById('mapContainerBox') || document.getElementById('gojekLiveMap'); if (!t) return;
    try { if (document.fullscreenElement || document.webkitFullscreenElement) await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.()); else if (t.classList.contains('qmaps-css-fullscreen')) t.classList.remove('qmaps-css-fullscreen'); else if (t.requestFullscreen) await t.requestFullscreen(); else if (t.webkitRequestFullscreen) t.webkitRequestFullscreen(); else t.classList.add('qmaps-css-fullscreen'); } catch (_) { t.classList.toggle('qmaps-css-fullscreen'); }
    setTimeout(() => glMap?.resize(), 180); setTimeout(() => glMap?.resize(), 420);
  };
  window.toggleFullscreenMap = window.toggleGojekMapFullscreen = window.toggleMapFullscreen;
  const bindFullscreenButtonInDrawer = () => document.getElementById('mapLeftControlDrawer')?.querySelectorAll('button').forEach(b => { if (/fullscreen|full screen|layar penuh/i.test([b.id, b.title, b.getAttribute('aria-label'), b.getAttribute('onclick')].join(' '))) b.onclick = e => { e.preventDefault(); e.stopPropagation(); window.toggleMapFullscreen(); }; });
  window.addEventListener('resize', () => { if (glMap) setTimeout(() => glMap.resize(), 100); });
  document.addEventListener('fullscreenchange', () => setTimeout(() => glMap?.resize(), 150));

  window.hideQmapsSetMenu = () => { const p = document.getElementById('qmapsSetMenuPanel'); if (p) { p.classList.add('hidden'); p.style.display = 'none'; } };
  window.toggleQmapsSetMenu = e => { e?.stopPropagation(); const p = document.getElementById('qmapsSetMenuPanel'); if (!p) return; document.getElementById('mapLayerPickerBar')?.classList.add('hidden'); document.getElementById('radarRadiusMenu')?.classList.add('hidden'); const sh = p.style.display === 'none' || p.classList.contains('hidden'); p.classList.toggle('hidden', !sh); p.style.display = sh ? 'flex' : 'none'; };
  const refreshReplacementButtonsUI = () => {
    const v = document.getElementById('qmapsBtnAllViewMode'), i = document.getElementById('qmapsBtnToggleIcons'), g = document.getElementById('qmapsBtnToggleGame'), d = document.getElementById('qmapsToggle3dBtn');
    if (v) { const f = window.__QMAPS_VIEW_MODE__ === 'full'; v.textContent = f ? 'ALL: 3D' : 'ALL: 2D'; v.style.background = f ? '#0284C7' : '#475569'; }
    if (i) { const o = window.__QMAPS_ICONS_ENABLED__; i.textContent = o ? 'ICON: ON' : 'ICON: OFF'; i.style.background = o ? '#059669' : '#7F1D1D'; }
    if (g) { const o = window.__QMAPS_GAME_ENABLED__; g.textContent = o ? 'GAME: ON' : 'GAME: OFF'; g.style.background = o ? '#D97706' : '#7F1D1D'; }
    if (d) { d.textContent = is3dNavActive ? '3D ON' : '2D'; d.style.background = is3dNavActive ? '#4F46E5' : 'rgba(15,23,42,.72)'; }
  };
  window.setQmapsIconsEnabled = e => {
    window.__QMAPS_ICONS_ENABLED__ = Boolean(e); localStorage.setItem('qmaps_icons_enabled', e ? '1' : '0');
    if (!e && isWalkActive()) window.toggleWalkMode?.(false);
    if (glMap) ['qmaps-wh-3d-layer', 'qmaps-outlets-3d-layer', 'qmaps-outlets-kpp-plan', 'qmaps-player-veh-3d-layer'].forEach(id => { if (glMap.getLayer(id)) glMap.setLayoutProperty(id, 'visibility', e ? 'visible' : 'none'); });
    whMarkers.forEach(m => { if (m.getElement()) m.getElement().style.display = e ? '' : 'none'; });
    const st = getAppState(); if (st.lat !== null && st.lng !== null) window.updateVehicleOnMap(st.lat, st.lng, st.heading || 0, false);
    if (e) renderOutletPhotoPinsOnMap(); else { clearOutletPhotoPins(); closeActiveOutletPopup(); }
    window.renderSrPointsOnMap(); refreshReplacementButtonsUI(); updateMarkersOcclusion();
  };
  window.setQmapsGameEnabled = e => { window.__QMAPS_GAME_ENABLED__ = Boolean(e); localStorage.setItem('qmaps_game_enabled', e ? '1' : '0'); window.setQmapsGameModuleActive?.(window.__QMAPS_GAME_ENABLED__); refreshReplacementButtonsUI(); };
  window.toggleQmapsViewModeAllUsers = () => { const n = window.__QMAPS_VIEW_MODE__ === 'full' ? 'lite' : 'full'; window.__QMAPS_VIEW_MODE__ = n; localStorage.setItem('qmaps_view_mode', n); window.setMap3DNavigationTilt(n === 'full'); window.setQmapsIconsEnabled(n === 'full'); window.setQmapsGameEnabled(n === 'full'); refreshReplacementButtonsUI(); };
  window.setMap3DNavigationTilt = e => { is3dNavActive = Boolean(e); isUserManualBearing = false; refreshReplacementButtonsUI(); glMap?.easeTo({ pitch: is3dNavActive ? 60 : 0, bearing: is3dNavActive ? (getAppState().heading || 0) : 0, zoom: is3dNavActive ? Math.max(glMap.getZoom(), 16.5) : glMap.getZoom(), duration: 600 }); };

  function ensureFloatingMapButtons() {
    hideCompassButton(); bindFullscreenButtonInDrawer(); document.getElementById('qmapsCompassReplacementBar')?.remove();
    const o3 = document.getElementById('qmapsToggle3dBtn'); if (o3 && !o3.closest('#qmapsSetMenuPanel')) o3.remove();
    const box = document.getElementById('mapContainerBox') || document.body, dr = document.getElementById('mapLeftControlDrawer');
    if (dr && !document.getElementById('qmapsBtnSetMenu')) {
      const b = document.createElement('button'); b.id = 'qmapsBtnSetMenu'; b.type = 'button'; b.title = 'SET';
      b.style.cssText = 'width:34px;min-height:34px;margin:4px auto 0;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:#1E293B;color:#F8FAFC;font:900 8.5px system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer';
      b.innerHTML = `<span style="font-size:12px;line-height:1">⚙️</span><span style="line-height:1">SET</span>`; b.onclick = e => window.toggleQmapsSetMenu(e);
      const cust = dr.querySelector('[onclick*="toggleOutletRosterSubDrawer"]'); if (cust?.parentNode) cust.parentNode.insertBefore(b, cust.nextSibling); else dr.appendChild(b);
    }
    if (!document.getElementById('qmapsSetMenuPanel')) {
      const p = document.createElement('div'); p.id = 'qmapsSetMenuPanel'; p.className = 'hidden';
      p.style.cssText = 'position:absolute;left:56px;top:210px;z-index:60;display:none;flex-direction:column;gap:6px;padding:8px;border-radius:10px;background:rgba(15,23,42,.92);border:1px solid rgba(255,255,255,.25);min-width:110px';
      p.innerHTML = `<div style="font:900 8.5px system-ui;color:#94A3B8;text-align:center;border-bottom:1px solid rgba(255,255,255,.12);padding-bottom:3px">MAP SET</div><button id="qmapsBtnAllViewMode" style="height:28px;border-radius:7px;border:1px solid rgba(255,255,255,.3);color:#fff;font:900 9.5px system-ui;cursor:pointer">ALL: 3D</button><button id="qmapsBtnToggleIcons" style="height:28px;border-radius:7px;border:1px solid rgba(255,255,255,.3);color:#fff;font:900 9.5px system-ui;cursor:pointer">ICON: ON</button><button id="qmapsBtnToggleGame" style="height:28px;border-radius:7px;border:1px solid rgba(255,255,255,.3);color:#fff;font:900 9.5px system-ui;cursor:pointer">GAME: ON</button><button id="qmapsToggle3dBtn" style="height:28px;border-radius:7px;border:1px solid rgba(255,255,255,.3);color:#fff;font:900 9.5px system-ui;cursor:pointer">3D ON</button>`;
      box.appendChild(p); p.onclick = e => e.stopPropagation();
      document.getElementById('qmapsBtnAllViewMode').onclick = () => window.toggleQmapsViewModeAllUsers();
      document.getElementById('qmapsBtnToggleIcons').onclick = () => window.setQmapsIconsEnabled(!window.__QMAPS_ICONS_ENABLED__);
      document.getElementById('qmapsBtnToggleGame').onclick  = () => window.setQmapsGameEnabled(!window.__QMAPS_GAME_ENABLED__);
      document.getElementById('qmapsToggle3dBtn').onclick    = () => window.setMap3DNavigationTilt(!is3dNavActive);
    }
    if (window.__QMAPS_GAME_ENABLED__) window.ensureHeliQuickButton?.(); refreshReplacementButtonsUI(); syncRadarControlsUI();
  }

  function ensureOutlet3dPopupStyle() {
    if (document.getElementById('qmaps-outlet-3d-popup-style')) return;
    const s = document.createElement('style'); s.id = 'qmaps-outlet-3d-popup-style';
    s.textContent = `
      .qmaps-outlet-popup .maplibregl-popup-content{background:transparent!important;padding:0!important;box-shadow:none!important;border:none!important}
      .qmaps-outlet-popup .maplibregl-popup-tip{border-top-color:rgba(15,23,42,.92)!important}
      .qmaps-popup-3d-stage{perspective:720px}
      @keyframes qmapsPopup3dRise{0%{opacity:0;transform:translateY(18px) rotateX(28deg) scale(.86)}65%{opacity:1;transform:translateY(-3px) rotateX(-4deg) scale(1.02)}100%{opacity:1;transform:translateY(0) rotateX(6deg) scale(1)}}
      .qmaps-popup-3d-card{width:224px;border-radius:14px;overflow:hidden;background:linear-gradient(160deg,rgba(30,41,59,.96),rgba(15,23,42,.96));border:1.5px solid rgba(125,211,252,.55);box-shadow:0 20px 38px rgba(2,6,23,.65),0 0 18px rgba(56,189,248,.22);transform-style:preserve-3d;animation:qmapsPopup3dRise .34s cubic-bezier(.22,1,.36,1) forwards;font-family:system-ui,-apple-system,sans-serif;color:#F8FAFC}
      .qmaps-popup-3d-photo{position:relative;width:100%;height:118px;background:linear-gradient(135deg,#0F172A,#1E3A8A);overflow:hidden}
      .qmaps-popup-3d-photo img{width:100%;height:100%;object-fit:cover;display:block}
      .qmaps-popup-3d-close{position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(15,23,42,.75);color:#fff;font-size:11px;font-weight:900;cursor:pointer;line-height:1}`;
    document.head.appendChild(s);
  }

  const refresh3DBuildingsViewportOnly = () => { if (glMap && window.buildOutlets3DBuildingsGeoJson) glMap.getSource('qmaps-outlets-3d-src')?.setData(window.buildOutlets3DBuildingsGeoJson(glMap, getAppState().outlets || [], currentOutletSubFilter)); };

  function handleOutletClick(e) {
    const f = e.features?.[0]; if (!f) return; ensureOutlet3dPopupStyle();
    // Tutup pop-up sebelumnya agar hanya 1 kartu foto yang terbuka
    closeActiveOutletPopup();

    const st = getAppState(), p = f.properties, raw = (st.outlets || []).find(o => String(o.id) === String(p.id)) || {};
    const photoUrl = normalizeCustomerPhotoUrl(p.photoUrl || raw.photoUrl || '');
    const safe = String(p.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const la = Number(p.lat), ln = Number(p.lng), dm = (st.lat !== null && st.lng !== null) ? window.calcDistanceMeters(st.lat, st.lng, la, ln) : null;
    const isKpp = Number(p.isKpp) === 1;
    const fbSvg = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" fill="#0F172A"/><rect x="82" y="42" width="76" height="52" rx="4" fill="#334155"/><path d="M74 44 L166 44 L156 26 L84 26 Z" fill="#0284C7"/><rect x="108" y="64" width="24" height="30" rx="2" fill="#0F172A"/><text x="120" y="109" text-anchor="middle" fill="#94A3B8" font-family="system-ui" font-weight="700" font-size="9">FOTO TOKO BELUM TERSEDIA</text></svg>`)}`;
    const html = `<div class="qmaps-popup-3d-stage"><div class="qmaps-popup-3d-card"><div class="qmaps-popup-3d-photo"><img src="${(photoUrl || fbSvg).replace(/"/g, '&quot;')}" alt="${String(p.name || p.id).replace(/"/g, '&quot;')}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${fbSvg}';" />${isKpp ? `<span style="position:absolute;top:7px;left:7px;padding:2px 7px;border-radius:999px;background:#059669;border:1px solid #FDE047;color:#fff;font-size:8.5px;font-weight:900">KPP</span>` : ''}<button type="button" class="qmaps-popup-3d-close" onclick="this.closest('.maplibregl-popup')?.remove()">✕</button></div><div style="padding:9px 11px 10px"><div style="font-size:9px;font-weight:800;color:#7DD3FC">${p.id}</div><div style="font-size:12px;font-weight:900;color:#fff;line-height:1.25;margin-top:1px">${p.name}</div><div style="font-size:9.5px;color:#CBD5E1;margin-top:3px">REG: <b style="color:#FDE047">${p.reg}</b> • ${p.status}</div>${dm !== null ? `<div style="font-size:9.5px;color:#38BDF8;font-weight:800;margin-top:3px">📏 ${window.formatTravelEstimate(dm)}</div>` : ''}<button type="button" onclick="window.goToSelectedOutlet('${safe}')" style="margin-top:8px;width:100%;padding:7px 10px;border:none;border-radius:8px;background:linear-gradient(90deg,#0284C7,#4F46E5);color:#fff;font-size:10.5px;font-weight:900;cursor:pointer">🧭 Direct Rute</button></div></div></div>`;

    activeOutletPopup = new window.maplibregl.Popup({
      offset: 36,
      closeButton: false,
      closeOnClick: false,
      className: 'qmaps-outlet-popup',
      maxWidth: '240px'
    })
      .setLngLat([ln, la])
      .setHTML(html)
      .addTo(glMap);
    activeOutletPopup.on('close', () => { activeOutletPopup = null; });

    if (st.lat !== null && st.lng !== null) { st.selectedTargetOutletId = String(p.id); window.renderOutletsOnMap(); window.drawRouteToTargetOutlet(st.lat, st.lng); }
  }

  function ensureDataLayers() {
    if (!glMap) return; const st = getAppState(), vis = window.__QMAPS_ICONS_ENABLED__ ? 'visible' : 'none'; window.ensureKppPlanBadgeImage?.(glMap);
    try { const ls = glMap.getStyle()?.layers || []; if (!ls.some(l => l.id === 'qmaps-3d-buildings') && glMap.getSource('openmaptiles')) { const lid = ls.find(l => l.type === 'symbol' && l.layout?.['text-field'])?.id; glMap.addLayer({ id: 'qmaps-3d-buildings', source: 'openmaptiles', 'source-layer': 'building', type: 'fill-extrusion', minzoom: 14.5, paint: { 'fill-extrusion-color': '#CBD5E1', 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['coalesce', ['to-number', ['get', 'render_height']], 10]], 'fill-extrusion-base': ['coalesce', ['to-number', ['get', 'render_min_height']], 0], 'fill-extrusion-opacity': 0.42 } }, lid); } } catch (_) {}
    if (!glMap.getSource('qmaps-route-src')) glMap.addSource('qmaps-route-src', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    if (!glMap.getLayer('qmaps-route-outline')) glMap.addLayer({ id: 'qmaps-route-outline', type: 'line', source: 'qmaps-route-src', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#1E1B4B', 'line-width': 11, 'line-opacity': 0.78 } });
    if (!glMap.getLayer('qmaps-route-line')) glMap.addLayer({ id: 'qmaps-route-line', type: 'line', source: 'qmaps-route-src', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#06B6D4', 'line-width': 6.5, 'line-opacity': 0.98 } });
    window.renderHelipadsOnMap?.(glMap);
    if (window.buildWh3DBuildingsGeoJson) {
      if (!glMap.getSource('qmaps-wh-3d-src')) glMap.addSource('qmaps-wh-3d-src', { type: 'geojson', data: window.buildWh3DBuildingsGeoJson() });
      if (!glMap.getLayer('qmaps-wh-3d-layer')) glMap.addLayer({ id: 'qmaps-wh-3d-layer', type: 'fill-extrusion', source: 'qmaps-wh-3d-src', minzoom: 11.5, layout: { visibility: vis }, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 1 } });
      if (!glMap.getSource('qmaps-wh-pts-src')) glMap.addSource('qmaps-wh-pts-src', { type: 'geojson', data: window.buildWhPointsGeoJson() });
      if (!glMap.getLayer('qmaps-wh-nodes')) glMap.addLayer({ id: 'qmaps-wh-nodes', type: 'circle', source: 'qmaps-wh-pts-src', minzoom: 0, maxzoom: 13, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 4.5, 9, 6.5, 12, 8.5], 'circle-color': '#0284C7', 'circle-stroke-width': 2.2, 'circle-stroke-color': '#fff' } });
      if (!glMap.getLayer('qmaps-wh-labels')) glMap.addLayer({ id: 'qmaps-wh-labels', type: 'symbol', source: 'qmaps-wh-pts-src', minzoom: 6, layout: { 'text-font': ['Noto Sans Regular'], 'text-field': ['get', 'label'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 8.5, 12, 11, 16, 12.5], 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-allow-overlap': true }, paint: { 'text-color': '#0C4A6E', 'text-halo-color': '#fff', 'text-halo-width': 2.2 } });
    }
    // 1 Benang penghubung lengkung native GeoJSON (selalu terkunci di titik WH, anti-bug)
    if (window.buildWhLinksGeoJson) {
      if (!glMap.getSource('qmaps-wh-links-src')) glMap.addSource('qmaps-wh-links-src', { type: 'geojson', data: window.buildWhLinksGeoJson() });
      else glMap.getSource('qmaps-wh-links-src').setData(window.buildWhLinksGeoJson());
      if (!glMap.getLayer('qmaps-wh-links-layer')) {
        glMap.addLayer({
          id: 'qmaps-wh-links-layer',
          type: 'line',
          source: 'qmaps-wh-links-src',
          minzoom: 0,
          maxzoom: 24,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#0284C7',
            'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.4, 14, 2.0, 18, 2.4],
            'line-opacity': 0.85
          }
        });
      }
    }
    if (window.buildOutletsPointGeoJson) {
      if (!glMap.getSource('qmaps-outlets-src')) glMap.addSource('qmaps-outlets-src', { type: 'geojson', data: window.buildOutletsPointGeoJson(st.outlets || [], currentOutletSubFilter) });
      if (!glMap.getLayer('qmaps-outlets-circles')) { glMap.addLayer({ id: 'qmaps-outlets-circles', type: 'circle', source: 'qmaps-outlets-src', minzoom: 0, maxzoom: 15, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['==', ['get', 'isTarget'], 1], 7, 2.8], 8, ['case', ['==', ['get', 'isTarget'], 1], 8, 3.8], 11, ['case', ['==', ['get', 'isTarget'], 1], 9, 5.2], 14, ['case', ['==', ['get', 'isTarget'], 1], 10, 6.8]], 'circle-color': ['get', 'color'], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['==', ['get', 'isTarget'], 1], 2.2, 0.8], 10, ['case', ['==', ['get', 'isTarget'], 1], 2.4, 1.2], 14, ['case', ['==', ['get', 'isTarget'], 1], 2.6, 1.6]], 'circle-stroke-color': '#fff', 'circle-opacity': 0.95 } }); glMap.on('click', 'qmaps-outlets-circles', handleOutletClick); }
      if (!glMap.getSource('qmaps-outlets-3d-src')) glMap.addSource('qmaps-outlets-3d-src', { type: 'geojson', data: window.buildOutlets3DBuildingsGeoJson(glMap, st.outlets || [], currentOutletSubFilter) });
      if (!glMap.getLayer('qmaps-outlets-3d-layer')) { glMap.addLayer({ id: 'qmaps-outlets-3d-layer', type: 'fill-extrusion', source: 'qmaps-outlets-3d-src', minzoom: 13.8, layout: { visibility: vis }, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 0.96 } }); glMap.on('click', 'qmaps-outlets-3d-layer', handleOutletClick); }
      if (!glMap.getLayer('qmaps-outlets-kpp-plan')) { glMap.addLayer({ id: 'qmaps-outlets-kpp-plan', type: 'symbol', source: 'qmaps-outlets-src', minzoom: 14.5, filter: ['==', ['get', 'isKpp'], 1], layout: { visibility: vis, 'icon-image': 'kpp-plan-badge', 'icon-size': ['interpolate', ['linear'], ['zoom'], 14.5, 0.42, 17, 0.62, 19, 0.78], 'icon-offset': [0, -34], 'icon-allow-overlap': true, 'icon-ignore-placement': true } }); glMap.on('click', 'qmaps-outlets-kpp-plan', handleOutletClick); }
      if (!glMap.getLayer('qmaps-outlets-labels')) { glMap.addLayer({ id: 'qmaps-outlets-labels', type: 'symbol', source: 'qmaps-outlets-src', minzoom: 15.2, layout: { 'text-font': ['Noto Sans Regular'], 'text-field': ['get', 'labelText'], 'text-size': ['interpolate', ['linear'], ['zoom'], 15.2, 9.5, 18, 11.5], 'text-line-height': 1.12, 'text-max-width': 12, 'text-anchor': 'bottom', 'text-offset': ['case', ['==', ['get', 'isKpp'], 1], ['literal', [0, -4.1]], ['literal', [0, -2.5]]], 'text-allow-overlap': false, 'text-optional': true }, paint: { 'text-color': '#0F172A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2.4 } }); glMap.on('click', 'qmaps-outlets-labels', handleOutletClick); }
    }
    if (!glMap.getSource('qmaps-player-veh-3d-src')) glMap.addSource('qmaps-player-veh-3d-src', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    if (!glMap.getLayer('qmaps-player-veh-3d-layer')) glMap.addLayer({ id: 'qmaps-player-veh-3d-layer', type: 'fill-extrusion', source: 'qmaps-player-veh-3d-src', minzoom: 13.0, layout: { visibility: vis }, paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': 1 } });

    if (!glMap.__qmapsVeh3dHoverBound) {
      glMap.__qmapsVeh3dHoverBound = true;
      glMap.on('mouseenter', 'qmaps-player-veh-3d-layer', () => { glMap.getCanvas().style.cursor = 'pointer'; });
      glMap.on('mouseleave', 'qmaps-player-veh-3d-layer', () => { glMap.getCanvas().style.cursor = ''; });
    }
  }

  window.initGojekMap = async () => {
    if (glMap) { await ensureSubModulesLoaded(); ensureFloatingMapButtons(); applyZoomScaleCssVars(); updateMarkersOcclusion(); window.initWhSignalArcs?.(glMap); renderOutletPhotoPinsOnMap(); setTimeout(() => glMap.resize(), 150); return; }
    const el = document.getElementById('gojekLiveMap'); if (!el) return;
    const [ok] = await Promise.all([ensureMapLibreLoaded(), ensureSubModulesLoaded()]);
    if (!ok) { el.innerHTML = '<div style="padding:20px;text-align:center;color:#B91C1C;font-weight:700">Gagal memuat MapLibre GL JS 3D.</div>'; return; }
    const st = getAppState(); window.ensureQmapsIconStyles?.(); window.ensureQmapsWalkStyles?.(); window.ensureQmapsGameStyles?.();
    const wh = window.QMAPS_WAREHOUSE_LOCATIONS || [{ lat: -3.410452, lng: 114.67205 }]; el.innerHTML = ''; el.style.transform = 'none';
    glMap = new window.maplibregl.Map({ container: 'gojekLiveMap', style: MAP_STYLES[activeStyleKey] || MAP_STYLES.default, center: [st.lng ?? wh[0].lng, st.lat ?? wh[0].lat], zoom: 16.5, pitch: is3dNavActive ? 60 : 0, bearing: st.heading || 0, maxPitch: 84, dragRotate: true, touchPitch: true, pitchWithRotate: true, antialias: true });
    glMap.doubleClickZoom.disable(); glMap.dragRotate?.enable(); glMap.touchZoomRotate?.enableRotation(); glMap.touchPitch?.enable();
    glMap.invalidateSize = () => glMap.resize(); glMap.flyToOriginal = glMap.flyTo.bind(glMap);
    glMap.flyTo = (ll, z) => Array.isArray(ll) ? glMap.flyToOriginal({ center: [ll[1], ll[0]], zoom: z || glMap.getZoom(), pitch: is3dNavActive ? 60 : 0, duration: 750 }) : glMap.flyToOriginal(ll);
    window.gojekMap = glMap; el.addEventListener('contextmenu', e => e.preventDefault());

    glMap.on('click', (e) => {
      if (glMap.getLayer('qmaps-player-veh-3d-layer')) {
        const pad = 10;
        const hits = glMap.queryRenderedFeatures(
          [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]],
          { layers: ['qmaps-player-veh-3d-layer'] }
        );
        if (hits && hits.length > 0) { openVehicleGhostMenu(); return; }
      }
      closeActiveOutletPopup();
      window.closeQmapsGhostMenu?.();
      window.hideQmapsSetMenu?.();
    });
    glMap.on('zoom', () => { applyZoomScaleCssVars(); updateMarkersOcclusion(); });
    glMap.on('rotate', () => { updateMarkersOcclusion(); window.refreshWalkAvatarSprite?.(); });
    glMap.on('pitch', () => { updateMarkersOcclusion(); window.updateQmapsSkyDome?.(document.getElementById('mapContainerBox'), glMap.getPitch()); });
    glMap.on('move', updateMarkersOcclusion);
    glMap.on('rotatestart', e => { if (e.originalEvent) isUserManualBearing = true; });
    glMap.on('pitchstart', e => { if (e.originalEvent) isUserManualBearing = true; });
    glMap.on('dragstart', () => { if (!window.__QMAPS_HELI_STATE__?.active && !isWalkActive()) isFollowDeviceMode = false; });
    glMap.on('moveend', () => {
      applyZoomScaleCssVars();
      updateMarkersOcclusion();
      clearTimeout(moveEndDebounceTimer);
      moveEndDebounceTimer = setTimeout(() => {
        if (glMap && glMap.getZoom() >= 13.8) refresh3DBuildingsViewportOnly();
        renderOutletPhotoPinsOnMap();
      }, 220);
    });
    glMap.on('load', async () => { await ensureSubModulesLoaded(); ensureFloatingMapButtons(); syncRadarControlsUI(); applyZoomScaleCssVars(); ensureDataLayers(); window.renderWarehouseMarkersOnMap(); window.initWhSignalArcs?.(glMap); window.renderSrPointsOnMap(); if (st.lat !== null && st.lng !== null) window.updateVehicleOnMap(st.lat, st.lng, st.heading || 0, false); updateMarkersOcclusion(); window.syncLiveMapCustomersFromCustDetail(); window.startRealDeviceGpsTracking(false, true); if (window.__QMAPS_GAME_ENABLED__) { window.ensureHeliQuickButton?.(); window.renderHelicopterMarker?.(); window.startKeyMonsterScheduler?.(); } else window.setQmapsGameModuleActive?.(false); setTimeout(() => glMap.resize(), 120); });
    glMap.on('style.load', () => { ensureFloatingMapButtons(); syncRadarControlsUI(); applyZoomScaleCssVars(); ensureDataLayers(); window.renderOutletsOnMap(); window.renderWarehouseMarkersOnMap(); window.initWhSignalArcs?.(glMap); window.renderSrPointsOnMap(); if (st.lat !== null && st.lng !== null) window.updateVehicleOnMap(st.lat, st.lng, st.heading || 0, false); updateMarkersOcclusion(); if (window.__QMAPS_GAME_ENABLED__) { window.ensureHeliQuickButton?.(); window.renderHelicopterMarker?.(); } });
    ensureFloatingMapButtons();
  };

  window.startRealDeviceGpsTracking = (rec = false, sil = false) => {
    if (!navigator.geolocation) return; const st = getAppState(), busy = () => Boolean(window.__QMAPS_HELI_STATE__?.active) || isWalkActive();
    if (rec && !busy()) { isFollowDeviceMode = true; isUserManualBearing = false; }
    if (realGpsWatchId !== null) { navigator.geolocation.getCurrentPosition(p => { gpsDeniedNotified = false; st.lat = p.coords.latitude; st.lng = p.coords.longitude; if (p.coords.heading !== null && !isNaN(p.coords.heading)) st.heading = p.coords.heading; if (!isWalkActive()) window.updateVehicleOnMap(st.lat, st.lng, st.heading, !busy()); window.renderSrPointsOnMap(); }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }); return; }
    realGpsWatchId = navigator.geolocation.watchPosition(p => {
      gpsDeniedNotified = false; const { latitude: la, longitude: ln, heading: h, speed: s } = p.coords, prev = lastGpsFix; let nh = st.heading || 0;
      if (h !== null && !isNaN(h) && (s === null || s > 0.4)) nh = h; else if (prev && (window.calcDistanceMeters(prev.lat, prev.lng, la, ln) || 0) >= 2) nh = window.calcBearingDegrees(prev.lat, prev.lng, la, ln);
      st.lat = la; st.lng = ln; st.heading = nh; lastGpsFix = { lat: la, lng: ln };
      if (!isWalkActive()) window.updateVehicleOnMap(la, ln, nh, isFollowDeviceMode && !busy());
      if (prev && (window.calcDistanceMeters(prev.lat, prev.lng, la, ln) || 0) >= 15) window.renderSrPointsOnMap();
      if (window.__QMAPS_ICONS_ENABLED__ && window.robloxAvatarCtrl?.addOrUpdateAgent) { const id = String(st.currentUser?.nik || 'USER-AKTIF').trim(), pk = window.resolveSafeParkingCoord ? window.resolveSafeParkingCoord(ln, la, id, 4) : { lng: ln, lat: la }; window.robloxAvatarCtrl.addOrUpdateAgent({ id, name: st.currentUser?.name || 'SAYA', jacketColor: '#0284C7', lngLat: [pk.lng, pk.lat], heading: nh }); }
    }, err => { if (err?.code === 1 && !sil && !gpsDeniedNotified && isLiveMapVisible()) { gpsDeniedNotified = true; if (typeof showToast === 'function') showToast('Izin lokasi diblokir browser.', 'warning'); } }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 });
  };
  window.startLiveGpsTracking = window.startRealDeviceGpsTracking;

  window.updateVehicleOnMap = (lat, lng, hd = null, ctr = false) => {
    if (!glMap || lat === null || lng === null) return; const st = getAppState(); if (hd !== null && !isNaN(hd)) st.heading = hd;
    const reg = st.currentUser?.region || 'REG', pk = window.resolveSafeParkingCoord ? window.resolveSafeParkingCoord(lng, lat, st.currentUser?.nik || reg, 4) : { lng, lat };
    const pos = String(st.currentUser?.position || '').trim().toUpperCase(), std = ['SR-WS', 'SR-RT', 'SR-MO'].includes(pos);
    const carRot = (pk.isParked && (pk.whCode === 'BJM' || pk.whCode === 'HLS')) ? 90 : (st.heading || 0);
    const show3d = window.__QMAPS_ICONS_ENABLED__ && typeof window.buildPlayerVehicle3DGeoJson === 'function';
    if (show3d) {
      if (!glMap.getSource('qmaps-player-veh-3d-src')) ensureDataLayers();
      glMap.getSource('qmaps-player-veh-3d-src')?.setData(window.buildPlayerVehicle3DGeoJson(pk.lng, pk.lat, carRot, { isPolice: !std, isVan: isUserVanUnit(), baseZ: pk.isParked ? 0.78 : 0 }));
    } else {
      glMap.getSource('qmaps-player-veh-3d-src')?.setData({ type: 'FeatureCollection', features: [] });
    }
    const html = show3d
      ? `<div class="qmaps-veh-node-dot" style="display:none;width:11px;height:11px;border-radius:999px;background:#0284C7;border:2px solid #fff"></div><div class="qmaps-veh-svg-wrap" style="display:flex;flex-direction:column;align-items:center;padding-top:16px"><div class="qmaps-veh-label" style="font:900 9px system-ui;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap;transform:translateY(-28px)">${st.currentUser?.name || reg}</div></div>`
      : `<div style="width:12px;height:12px;border-radius:999px;background:#0284C7;border:2px solid #fff"></div>`;
    if (!vehicleMarker) {
      vehicleEl = document.createElement('div'); vehicleEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;min-width:34px;min-height:34px'; vehicleEl.innerHTML = html;
      vehicleEl.onclick = e => { e.stopPropagation(); openVehicleGhostMenu(); };
      vehicleMarker = new window.maplibregl.Marker({ element: vehicleEl, anchor: 'bottom' }).setLngLat([pk.lng, pk.lat]).addTo(glMap);
    } else { vehicleEl.innerHTML = html; vehicleMarker.setLngLat([pk.lng, pk.lat]); }
    if (ctr && isFollowDeviceMode && !window.__QMAPS_HELI_STATE__?.active && !isWalkActive()) { const opts = { center: [lng, lat], duration: 600 }; if (!isUserManualBearing) { opts.bearing = is3dNavActive ? (st.heading || 0) : 0; opts.pitch = is3dNavActive ? 60 : 0; } glMap.easeTo(opts); }
    updateMarkersOcclusion();
  };

  window.renderOutletsOnMap = () => {
    if (!glMap) return;
    ensureDataLayers();
    window.buildOutletsPointGeoJson && glMap.getSource('qmaps-outlets-src')?.setData(window.buildOutletsPointGeoJson(getAppState().outlets || [], currentOutletSubFilter));
    refresh3DBuildingsViewportOnly();
    renderOutletPhotoPinsOnMap();
  };
  window.clearRouteLayers = () => glMap?.getSource('qmaps-route-src')?.setData({ type: 'FeatureCollection', features: [] });
  window.drawRouteToTargetOutlet = async (ula, uln) => { const st = getAppState(); if (!glMap || !st.selectedTargetOutletId) { window.clearRouteLayers(); return; } const t = (st.outlets || []).find(o => String(o.id) === String(st.selectedTargetOutletId)); if (!t || t.lat === null || t.lng === null || isFetchingRoute) return; isFetchingRoute = true; try { const d = await (await fetch(`https://router.project-osrm.org/route/v1/driving/${uln},${ula};${t.lng},${t.lat}?overview=full&geometries=geojson`)).json(); if (d.code === 'Ok' && d.routes?.[0]) glMap.getSource('qmaps-route-src')?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[uln, ula], ...d.routes[0].geometry.coordinates, [t.lng, t.lat]] } }] }); } catch (_) {} finally { isFetchingRoute = false; } };
  window.goToSelectedOutlet = id => { const st = getAppState(), t = (st.outlets || []).find(o => String(o.id) === String(id)); if (!t || t.lat === null || t.lng === null) return; st.selectedTargetOutletId = String(t.id); if (window.__QMAPS_HELI_STATE__?.active) window.toggleHelicopterPilotMode?.(false); if (isWalkActive()) window.toggleWalkMode?.(false); isFollowDeviceMode = is3dNavActive = true; isUserManualBearing = false; window.renderOutletsOnMap(); if (st.lat !== null && st.lng !== null) { window.drawRouteToTargetOutlet(st.lat, st.lng); window.setMap3DNavigationTilt(true); glMap.easeTo({ center: [st.lng, st.lat], zoom: 17.5, pitch: 62, bearing: window.calcBearingDegrees(st.lat, st.lng, t.lat, t.lng), duration: 850 }); } };
  window.focusOutletOnMap = window.goToSelectedOutlet;
  window.renderWarehouseMarkersOnMap = () => {
    window.ensureQmapsIconStyles?.(); whMarkers.forEach(m => m.remove()); whMarkers = []; if (!glMap || !window.getWhPlazaCrewSvg) return;
    window.QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const el = document.createElement('div'); el.style.display = window.__QMAPS_ICONS_ENABLED__ ? '' : 'none';
      el.innerHTML = `<div class="qmaps-wh-staff-detail qmaps-crew-scalable">${window.getWhPlazaCrewSvg()}</div>`;
      const cx = wh.faceEast ? wh.lng + 0.0003 : (wh.code === 'BTL' ? wh.lng + 0.00005 : wh.lng);
      const cy = wh.faceEast ? wh.lat - 0.00011 : (wh.code === 'BTL' ? wh.lat - 0.00024 : wh.lat - 0.000165);
      whMarkers.push(new window.maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([cx, cy]).addTo(glMap));
    });
    applyZoomScaleCssVars(); updateMarkersOcclusion();
  };

  const parseLL = u => { const la = Number(u?.lat ?? u?.latitude), ln = Number(u?.lng ?? u?.longitude); if (!isNaN(la) && !isNaN(ln) && (la || ln)) return { lat: la, lng: ln }; const m = String(u?.login_location || u?.loginLocation || '').match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/); return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null; };
  window.isUserActiveToday = u => { const d = String(u?.loginDate || '').trim(); if (!d || d === '-' || /belum/i.test(d)) return false; const n = new Date(), dd = String(n.getDate()).padStart(2, '0'), mm = String(n.getMonth() + 1).padStart(2, '0'), yy = n.getFullYear(); return d.includes(`${dd}/${mm}/${yy}`) || d.includes(`${yy}-${mm}-${dd}`); };
  window.updateUserStatusListSummary = () => { const u = Array.isArray(getAppState().srPoints) ? getAppState().srPoints : [], a = u.filter(window.isUserActiveToday).length; if (typeof setSafeText === 'function') { setSafeText('drawerUserActiveBadge', a); setSafeText('drawerUserNonActiveBadge', u.length - a); setSafeText('rosterCountAll', u.length); setSafeText('rosterCountAct', a); setSafeText('rosterCountNon', u.length - a); } };
  window.syncLiveActiveUsersFromServer = async () => { const st = getAppState(); if (!st.currentUser) return; try { const r = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`); if (!r.ok) return; const rows = (await r.json())?.users || []; if (!rows.length) return; st.srPoints = rows.map(u => { const c = parseLL(u); return { nik: String(u.nik || '').trim(), name: u.name_sr || u.name || u.region || '-', position: u.position || '', region: u.region || '-', wh: u.wh || '-', unit: u.unit || 'MOTOR', loginDate: String(u.login_date || '').trim() || '-', lat: c?.lat ?? null, lng: c?.lng ?? null }; }); window.updateUserStatusListSummary(); window.renderSrPointsOnMap(); } catch (_) {} };
  setInterval(() => { if (getAppState().currentUser && isLiveMapVisible()) window.syncLiveActiveUsersFromServer(); }, 25000);

  window.renderSrPointsOnMap = () => {
    srMarkers.forEach(m => m.remove()); srMarkers = []; if (!glMap) return;
    const st = getAppState(), myNik = String(st.currentUser?.nik || '').trim(), hasGps = st.lat !== null && st.lng !== null && !isNaN(st.lat) && !isNaN(st.lng);
    const useRad = hasGps && radarDetectionRadiusMeters < 9999999, show3d = window.__QMAPS_ICONS_ENABLED__ && window.getGoRideMotor3DSvg, hasR3D = Boolean(window.robloxAvatarCtrl?.addOrUpdateAgent), nextNiks = new Set(), next3d = new Set(); let beep = false, slot = 0;
    if (hasR3D && hasGps && window.__QMAPS_ICONS_ENABLED__) { const myId = myNik || 'USER-AKTIF', pk = window.resolveSafeParkingCoord ? window.resolveSafeParkingCoord(st.lng, st.lat, myId, 4) : { lng: st.lng, lat: st.lat }; next3d.add(myId); window.robloxAvatarCtrl.addOrUpdateAgent({ id: myId, name: st.currentUser?.name || 'SAYA', jacketColor: '#0284C7', lngLat: [pk.lng, pk.lat], heading: st.heading || 0 }); }
    (st.srPoints || []).forEach(sr => {
      const nk = String(sr.nik || '').trim(); if (sr.lat === null || sr.lng === null || nk === myNik) return;
      const act = window.isUserActiveToday(sr); if ((currentRosterFilter === 'ACTIVE' && !act) || (currentRosterFilter === 'NON_ACTIVE' && act)) return;
      const dm = hasGps ? window.calcDistanceMeters(st.lat, st.lng, sr.lat, sr.lng) : null; if (useRad && dm !== null && dm > radarDetectionRadiusMeters) return;
      if (useRad && nk) { nextNiks.add(nk); if (!radarInRangeNiks.has(nk)) beep = true; }
      const pk = window.resolveSafeParkingCoord ? window.resolveSafeParkingCoord(sr.lng, sr.lat, nk || sr.name, slot++) : { lng: sr.lng, lat: sr.lat };
      if (hasR3D && window.__QMAPS_ICONS_ENABLED__) { const aid = nk || `SR-${sr.name}`; next3d.add(aid); window.robloxAvatarCtrl.addOrUpdateAgent({ id: aid, name: `${sr.region} • ${sr.name}`, jacketColor: getAvatarJacketColor(sr, false, act), lngLat: [pk.lng, pk.lat] }); }
      const dot = act ? '#10B981' : '#EF4444', el = document.createElement('div');
      el.innerHTML = (hasR3D && window.__QMAPS_ICONS_ENABLED__) ? `<span class="qmaps-sr-label" style="font:900 8.5px system-ui;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap;pointer-events:none">${sr.region} • ${sr.name}</span>` : (show3d ? `<div class="qmaps-sr-node-dot" style="display:none;width:9px;height:9px;border-radius:999px;background:${dot};border:1.5px solid #fff"></div><div class="qmaps-sr-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center"><span class="qmaps-sr-label" style="font:900 8.5px system-ui;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap">${sr.region} • ${sr.name}</span>${!isFieldStaffPosition(sr.position) ? window.getPoliceCar3DSvg(34, 40) : (act ? (/VAN/i.test(sr.unit || '') ? window.getGoCarVan3DSvg(34, 40) : window.getGoRideMotor3DSvg(30, 36)) : (/VAN/i.test(sr.unit || '') ? window.getRedVan3DSvg(32, 38) : window.getRedMotor3DSvg(28, 34)))}</div>` : `<div style="width:9px;height:9px;border-radius:999px;background:${dot};border:1.5px solid #fff"></div>`);
      srMarkers.push(new window.maplibregl.Marker({ element: el, anchor: 'bottom', offset: (hasR3D && window.__QMAPS_ICONS_ENABLED__) ? [0, -34] : [0, 0] }).setLngLat([pk.lng, pk.lat]).addTo(glMap));
    });
    if (hasR3D) { active3dAgentIds.forEach(o => { if (!next3d.has(o)) window.robloxAvatarCtrl.removeAgent(o); }); active3dAgentIds.clear(); next3d.forEach(i => active3dAgentIds.add(i)); }
    radarInRangeNiks = nextNiks; if (beep && isLiveMapVisible() && !radarDetectorMuted) playRadarBeepSound(false); applyZoomScaleCssVars(); updateMarkersOcclusion();
  };

  window.toggleMapLayerPicker = () => { document.getElementById('radarRadiusMenu')?.classList.add('hidden'); window.hideQmapsSetMenu(); document.getElementById('mapLayerPickerBar')?.classList.toggle('hidden'); };
  window.selectMapBaseLayer = k => { if (!glMap) return; activeStyleKey = k === 'satellite' ? 'osm_raster' : (k === 'terrain' ? 'bright' : 'default'); glMap.setStyle(MAP_STYLES[activeStyleKey]); };
  window.toggleMapOverlayLayer = window.renderCctvPointsOnMap = () => {};
  window.toggleRadarRadiusMenu = e => { e?.stopPropagation(); document.getElementById('mapLayerPickerBar')?.classList.add('hidden'); window.hideQmapsSetMenu(); document.getElementById('radarRadiusMenu')?.classList.toggle('hidden'); };
  window.setRadarDetectionRadius = m => { radarDetectionRadiusMeters = Number(m) || 1000; localStorage.setItem('qmaps_radar_radius_m', String(radarDetectionRadiusMeters)); radarInRangeNiks.clear(); syncRadarControlsUI(); document.getElementById('radarRadiusMenu')?.classList.add('hidden'); window.renderSrPointsOnMap(); };
  window.toggleRadarDetectorMute = () => { radarDetectorMuted = !radarDetectorMuted; localStorage.setItem('qmaps_radar_muted', radarDetectorMuted ? '1' : '0'); syncRadarControlsUI(); if (!radarDetectorMuted) playRadarBeepSound(true); };
  window.toggleMapLeftDrawer = () => { isMapLeftDrawerHidden = !isMapLeftDrawerHidden; localStorage.setItem('qmaps_map_drawer_hidden', isMapLeftDrawerHidden ? '1' : '0'); const d = document.getElementById('mapLeftControlDrawer'); if (d) d.style.transform = isMapLeftDrawerHidden ? 'translateX(-44px)' : 'translateX(0px)'; if (isMapLeftDrawerHidden) window.hideQmapsSetMenu(); };
  window.closeAllMapSubDrawers = () => { ['userRosterSubDrawer', 'outletRosterSubDrawer'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } }); window.hideQmapsSetMenu(); };
  window.toggleUserRosterSubDrawer = e => { e?.stopPropagation(); const s = document.getElementById('userRosterSubDrawer'); if (!s) return; document.getElementById('outletRosterSubDrawer')?.classList.add('hidden'); window.hideQmapsSetMenu(); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); };
  window.toggleOutletRosterSubDrawer = e => { e?.stopPropagation(); const s = document.getElementById('outletRosterSubDrawer'); if (!s) return; document.getElementById('userRosterSubDrawer')?.classList.add('hidden'); window.hideQmapsSetMenu(); const o = s.classList.contains('hidden'); s.classList.toggle('hidden', !o); s.classList.toggle('flex', o); if (o) window.renderOutletSubDrawerList(); };
  window.setOutletSubDrawerFilter = m => { currentOutletSubFilter = m; window.renderOutletSubDrawerList(); window.renderOutletsOnMap(); };
  window.setUserRosterFilter = m => { currentRosterFilter = m; window.renderSrPointsOnMap(); };
  window.renderOutletSubDrawerList = () => { const c = document.getElementById('outletSubDrawerCardsContainer'); if (!c) return; const q = (document.getElementById('subDrawerOutletSearchInput')?.value || '').trim().toLowerCase(); c.innerHTML = (getAppState().outlets || []).filter(o => { const k = String(o.kppStatus || '').trim().toUpperCase() === 'KPP'; return (currentOutletSubFilter !== 'KPP' || k) && (currentOutletSubFilter !== 'NON_KPP' || !k) && (!q || String(o.id || '').toLowerCase().includes(q) || String(o.name || '').toLowerCase().includes(q)); }).slice(0, 80).map(o => `<div onclick="goToSelectedOutlet('${String(o.id).replace(/'/g, "\\'")}')" class="px-2 py-1.5 rounded-lg bg-slate-950/40 hover:bg-slate-950/65 border border-white/15 cursor-pointer"><div class="text-[8.5px] text-amber-200 truncate">${o.id}</div><div class="text-[9px] text-white truncate">${o.name}</div><div class="text-[7.5px] text-sky-300 truncate">${o.reg} • ${o.category}</div></div>`).join(''); };
  window.syncLiveMapCustomersFromCustDetail = async () => {
    if (window.__QMAPS_ACTIVE_GIS_CONTEXT__ === 'reroute') return;
    try {
      const r = await fetch(`/api/cust_detail?_t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) return;
      const j = await r.json(), rows = Array.isArray(j?.rows) ? j.rows : (Array.isArray(j?.data) ? j.data : (Array.isArray(j) ? j : [])); if (!rows.length) return;
      const mapped = rows.map((x, i) => {
        let c = parseLatlongCust(x.latlong);
        if (!c && x.lat != null && x.lng != null) { const la = parseFloat(x.lat), ln = parseFloat(x.lng); if (Number.isFinite(la) && Number.isFinite(ln)) c = { lat: la, lng: ln }; }
        const id = String(x.customer || x.id || `CUST_${i + 1}`).trim();
        const photoUrl = extractCustomerPhotoFromRow(x);
        return { id, customer: id, name: x.company || x.name || id, company: x.company || '', reg: String(x.region || x.reg || '').trim().toUpperCase(), category: x.ch || x.channel || '', kppStatus: x.kpp_status || x.kppStatus || '', status: x.kpp_status || x.kppStatus || '-', photoUrl, lat: c?.lat ?? null, lng: c?.lng ?? null };
      });
      const st = getAppState(); st.outlets = mapped; if (typeof state !== 'undefined' && state) state.outlets = mapped;
      if (typeof setSafeText === 'function') { setSafeText('drawerOutletCountBadge', mapped.length); setSafeText('subDrawerOutletTotalLabel', `${mapped.length.toLocaleString('id-ID')} Outlet`); }
      window.renderOutletsOnMap(); window.renderOutletSubDrawerList();
    } catch (_) {}
  };
})();
