// =========================================================================
// QMAPS MODULE: 3D ICONS, ROBLOX AVATAR, CONTROLLER & 3-FLOOR WH INTERIOR
// File: qmaps/js/live-map-icon.js
// =========================================================================
(function () {
  window.__QMAPS_ICONS_LOADED__ = true;

  window.QMAPS_WAREHOUSE_LOCATIONS = [
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410452, lng: 114.672050, faceEast: true },
    { code: 'BTL', name: 'Batulicin_Wh',   label: 'WH BATULICIN',   lat: -3.415696, lng: 115.977721, faceEast: false },
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384557, faceEast: false }
  ];

  const WH_HALF_W = 0.00014, WH_HALF_H = 0.00012;
  const LOT_WEST = 0.00020, LOT_EAST = 0.00034, LOT_NS = 0.00022;
  window.QMAPS_WH_HALF_W = WH_HALF_W;
  window.QMAPS_WH_HALF_H = WH_HALF_H;

  const getAppState = () => window.state || (typeof state !== 'undefined' ? state : {});

  // 1. CSS ANTI-SCROLLBAR, SKALA ZOOM, ROBLOX RIG, SKY DOME & INTERIOR
  window.ensureQmapsIconStyles = function () {
    if (document.getElementById('qmaps-icon-style')) return;
    const style = document.createElement('style');
    style.id = 'qmaps-icon-style';
    style.textContent = `
      #mapContainerBox, #gojekLiveMap,
      #gojekLiveMap .maplibregl-canvas-container,
      #gojekLiveMap .maplibregl-canvas {
        overflow: hidden !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      #gojekLiveMap { width: 100% !important; height: 100% !important; }
      .qmaps-zoom-scalable { transform: scale(var(--qmaps-zoom-scale, 1)); transform-origin: bottom center; will-change: transform; transition: transform 0.08s linear; }
      .qmaps-crew-scalable { transform: scale(var(--qmaps-crew-scale, 1)); transform-origin: bottom center; will-change: transform; transition: transform 0.08s linear; }
      .qmaps-occluded { opacity: 0 !important; pointer-events: none !important; }
      .qmaps-marker-vis { transition: opacity 0.14s ease-out; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-wh-staff-detail { display: none !important; }
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-veh-label,
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-sr-label { display: none !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-node-dot { display: block !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-svg-wrap { display: none !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-sr-node-dot { display: block !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-sr-svg-wrap { display: none !important; }
      @keyframes qmapsSecurityPatrol { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-6px); } 75% { transform: translateX(8px); } }
      @keyframes qmapsGuardWave { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-28deg); } }
      @keyframes qmapsStaffWalk { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(10px); } }
      .qmaps-security-patrol { animation: qmapsSecurityPatrol 6.4s ease-in-out infinite; }
      .qmaps-guard-arm { animation: qmapsGuardWave 2.2s ease-in-out infinite; transform-origin: 22px 24px; }
      .qmaps-staff-walk { animation: qmapsStaffWalk 5.2s ease-in-out infinite; }
    `;
    document.head.appendChild(style);
  };

  window.ensureQmapsWalkStyles = function () {
    if (document.getElementById('qmaps-walk-style')) return;
    const style = document.createElement('style');
    style.id = 'qmaps-walk-style';
    style.textContent = `
      @keyframes qmapsR6LegL { 0%, 49% { transform: rotate(-26deg); } 50%, 100% { transform: rotate(26deg); } }
      @keyframes qmapsR6LegR { 0%, 49% { transform: rotate(26deg); } 50%, 100% { transform: rotate(-26deg); } }
      @keyframes qmapsR6TorsoBob { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-1.8px); } }
      @keyframes qmapsR6ClimbL { 0%, 100% { transform: translateY(-3px) rotate(-135deg); } 50% { transform: translateY(2px) rotate(-85deg); } }
      @keyframes qmapsR6ClimbR { 0%, 100% { transform: translateY(2px) rotate(-85deg); } 50% { transform: translateY(-3px) rotate(-135deg); } }
      @keyframes qmapsCloudDrift { from { transform: translateX(-18px); } to { transform: translateX(18px); } }
      .qmaps-car-door-left { transform-origin: 22px 46px; transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
      .qmaps-car-door-open .qmaps-car-door-left { transform: rotate(-58deg); }
      .qmaps-player-walking .qmaps-p-torso { animation: qmapsR6TorsoBob 0.34s steps(2, end) infinite; }
      .qmaps-player-walking .qmaps-p-leg-l { animation: qmapsR6LegL 0.34s linear infinite; transform-origin: 20px 33px; }
      .qmaps-player-walking .qmaps-p-leg-r { animation: qmapsR6LegR 0.34s linear infinite; transform-origin: 28px 33px; }
      .qmaps-player-walking .qmaps-p-arm-l { animation: qmapsR6LegR 0.34s linear infinite; transform-origin: 12px 19px; }
      .qmaps-player-walking .qmaps-p-arm-r { animation: qmapsR6LegL 0.34s linear infinite; transform-origin: 36px 19px; }
      .qmaps-player-jumping .qmaps-p-arm-l { transform: rotate(-140deg); transform-origin: 12px 19px; }
      .qmaps-player-jumping .qmaps-p-arm-r { transform: rotate(140deg); transform-origin: 36px 19px; }
      .qmaps-player-jumping .qmaps-p-leg-l { transform: rotate(-14deg); transform-origin: 20px 33px; }
      .qmaps-player-jumping .qmaps-p-leg-r { transform: rotate(18deg); transform-origin: 28px 33px; }
      .qmaps-player-climbing .qmaps-p-arm-l { animation: qmapsR6ClimbL 0.32s linear infinite; transform-origin: 12px 19px; }
      .qmaps-player-climbing .qmaps-p-arm-r { animation: qmapsR6ClimbR 0.32s linear infinite; transform-origin: 36px 19px; }
      .qmaps-player-climbing .qmaps-p-leg-l { animation: qmapsR6LegL 0.32s linear infinite; transform-origin: 20px 33px; }
      .qmaps-player-climbing .qmaps-p-leg-r { animation: qmapsR6LegR 0.32s linear infinite; transform-origin: 28px 33px; }
      .qmaps-ghost-menu { position: absolute; left: 50%; bottom: calc(100% + 6px); transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 3px; background: transparent; border: none; padding: 0; z-index: 90; pointer-events: auto; white-space: nowrap; }
      .qmaps-ghost-btn { background: transparent; border: none; padding: 1px 4px; font-family: system-ui, -apple-system, sans-serif; font-size: 11px; font-weight: 900; color: #FFFFFF; text-shadow: 0 2px 6px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.95); cursor: pointer; letter-spacing: 0.4px; transition: transform 0.12s ease, color 0.12s ease; }
      .qmaps-ghost-btn:hover { color: #38BDF8; transform: scale(1.09); }
      #qmapsSkyDome {
        position: absolute; left: 0; right: 0; top: 0; height: 28%;
        pointer-events: none; z-index: 4; opacity: 0; transition: opacity 0.18s linear; overflow: hidden;
        -webkit-mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
        mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
      }
      .qmaps-sky-cloud { animation: qmapsCloudDrift 14s ease-in-out infinite alternate; }
      #qmapsWhInteriorOverlay { position: absolute; inset: 0; z-index: 80; overflow: hidden; background: radial-gradient(circle at 50% 45%, #1E293B 0%, #0F172A 72%, #020617 100%); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 12px; font-family: system-ui, -apple-system, sans-serif; user-select: none; }
      .qm-int-floor-btn { padding: 5px 11px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.22); background: rgba(15,23,42,0.85); color: #CBD5E1; font-size: 10.5px; font-weight: 800; cursor: pointer; transition: all 0.15s ease; }
      .qm-int-floor-btn.active { background: #0284C7; color: #FFFFFF; border-color: #7DD3FC; box-shadow: 0 0 12px rgba(56,189,248,0.45); }
      .qm-int-room { position: absolute; border: 2px solid #475569; border-radius: 6px; overflow: hidden; box-shadow: inset 0 0 24px rgba(0,0,0,0.22); }
      .qm-int-room-label { position: absolute; top: 6px; left: 8px; padding: 2px 7px; border-radius: 6px; background: rgba(15,23,42,0.82); color: #F8FAFC; font-size: 9px; font-weight: 900; letter-spacing: 0.4px; border: 1px solid rgba(255,255,255,0.2); z-index: 2; pointer-events: none; }
      .qm-int-stair { position: absolute; cursor: pointer; border-radius: 6px; background: repeating-linear-gradient(0deg, #94A3B8 0px, #94A3B8 6px, #475569 6px, #475569 10px); border: 2px solid #FACC15; box-shadow: 0 4px 12px rgba(0,0,0,0.45); display: flex; align-items: center; justify-content: center; text-align: center; transition: transform 0.15s ease; }
      .qm-int-stair:hover { transform: scale(1.04); }
      .qm-int-door { position: absolute; bottom: -2px; left: 50%; transform: translateX(-50%); width: 120px; height: 22px; background: #0284C7; border: 2px solid #7DD3FC; border-radius: 6px 6px 0 0; color: #fff; font-size: 9px; font-weight: 900; display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5; }
    `;
    document.head.appendChild(style);
  };

  // 2. SKY DOME (SUNSET / MALAM)
  window.updateQmapsSkyDome = function (mapContainer, pitchDeg) {
    if (!mapContainer) return;
    let dome = document.getElementById('qmapsSkyDome');
    const hour = new Date().getHours();
    const isNight = hour >= 19 || hour < 5;
    if (!dome) {
      dome = document.createElement('div');
      dome.id = 'qmapsSkyDome';
      dome.innerHTML = isNight
        ? `<svg viewBox="0 0 800 220" preserveAspectRatio="xMidYMin slice" style="width:100%;height:100%;display:block;"><defs><linearGradient id="qmNightSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#020617" stop-opacity="0.98"/><stop offset="58%" stop-color="#0F172A" stop-opacity="0.82"/><stop offset="100%" stop-color="#1E293B" stop-opacity="0"/></linearGradient></defs><rect width="800" height="220" fill="url(#qmNightSky)"/><circle cx="120" cy="36" r="1.6" fill="#fff" opacity="0.9"/><circle cx="240" cy="54" r="1.2" fill="#E0F2FE" opacity="0.85"/><circle cx="380" cy="24" r="1.8" fill="#fff" opacity="0.95"/><circle cx="510" cy="48" r="1.4" fill="#FEF9C3" opacity="0.85"/><circle cx="670" cy="30" r="1.6" fill="#fff" opacity="0.9"/><circle cx="610" cy="68" r="24" fill="#FEF9C3" opacity="0.92"/><circle cx="622" cy="62" r="20" fill="#0B132B"/></svg>`
        : `<svg viewBox="0 0 800 220" preserveAspectRatio="xMidYMin slice" style="width:100%;height:100%;display:block;"><defs><linearGradient id="qmSunsetSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E3A8A" stop-opacity="0.88"/><stop offset="42%" stop-color="#F97316" stop-opacity="0.72"/><stop offset="76%" stop-color="#FDE047" stop-opacity="0.45"/><stop offset="100%" stop-color="#FEF3C7" stop-opacity="0"/></linearGradient><radialGradient id="qmSunGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="45%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#F97316" stop-opacity="0"/></radialGradient></defs><rect width="800" height="220" fill="url(#qmSunsetSky)"/><circle cx="400" cy="112" r="64" fill="url(#qmSunGlow)"/><circle cx="400" cy="112" r="24" fill="#FEF9C3" opacity="0.95"/><g class="qmaps-sky-cloud" opacity="0.78"><ellipse cx="190" cy="76" rx="58" ry="16" fill="#FED7AA"/><ellipse cx="228" cy="68" rx="34" ry="14" fill="#FFEDD5"/><ellipse cx="590" cy="84" rx="64" ry="18" fill="#FED7AA"/><ellipse cx="628" cy="76" rx="36" ry="14" fill="#FFF7ED"/></g></svg>`;
      mapContainer.appendChild(dome);
    }
    dome.style.opacity = Math.max(0, Math.min(1, (pitchDeg - 62) / 14)).toFixed(2);
  };

  // 3. AVATAR ROBLOX R6 4 ARAH
  window.getRelativeAvatarView = (h, b) => {
    const rel = (((Number(h) || 0) - (Number(b) || 0)) % 360 + 360) % 360;
    return (rel >= 315 || rel < 45) ? 'back' : (rel < 135 ? 'right' : (rel < 225 ? 'front' : 'left'));
  };

  window.getPlayerRobloxSvg = function (w = 38, h = 48, labelText = 'SAYA', viewDir = 'back', opts = {}) {
    const { jumpHeight = 0, isClimbing = false, isWalking = false, isFollowing = false } = opts;
    const sc = Math.max(0.42, 1 - jumpHeight * 0.025), so = Math.max(0.14, 0.42 - jumpHeight * 0.012);
    const cls = [isWalking ? 'qmaps-player-walking' : '', jumpHeight > 1 ? 'qmaps-player-jumping' : '', isClimbing ? 'qmaps-player-climbing' : ''].filter(Boolean).join(' ');
    let p = '';
    if (viewDir === 'back') {
      p = `<rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#020617" stroke-width="1"/><rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/><g class="qmaps-p-torso"><rect x="13" y="17" width="22" height="17" rx="2" fill="url(#qmJacketWoven)" stroke="#0F172A" stroke-width="1.2"/><rect x="17" y="19.5" width="14" height="11" rx="2" fill="#1E293B" stroke="#0F172A" stroke-width="0.9"/><rect x="20" y="21.5" width="8" height="2.2" rx="0.8" fill="#38BDF8"/><rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/><rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/><rect x="15.5" y="4" width="17" height="13.5" rx="2.6" fill="url(#qmPlasticHead)" stroke="#78350F" stroke-width="1"/><rect x="15" y="3.5" width="18" height="11" rx="2.4" fill="#0F172A"/></g>`;
    } else if (viewDir === 'left' || viewDir === 'right') {
      const fl = viewDir === 'left' ? 'transform="translate(48,0) scale(-1,1)"' : '';
      p = `<g ${fl}><rect class="qmaps-p-leg-l" x="19" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/><rect class="qmaps-p-leg-r" x="22" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#020617" stroke-width="1"/><g class="qmaps-p-torso"><rect x="16" y="17" width="15" height="17" rx="2" fill="url(#qmJacketWoven)" stroke="#0F172A" stroke-width="1.2"/><rect x="12.5" y="19.5" width="5" height="10.5" rx="1.4" fill="#1E293B" stroke="#0F172A" stroke-width="0.9"/><rect class="qmaps-p-arm-r" x="20.5" y="18" width="6.2" height="14.5" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/><rect x="16.5" y="4" width="15" height="13.5" rx="2.6" fill="url(#qmPlasticHead)" stroke="#78350F" stroke-width="1"/><path d="M16 4 H31.5 V9 H23 V12.5 H16 Z" fill="#0F172A"/><circle cx="28" cy="11.2" r="1.2" fill="#0F172A"/></g></g>`;
    } else {
      p = `<rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#020617" stroke-width="1"/><rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/><g class="qmaps-p-torso"><rect x="13" y="17" width="22" height="17" rx="2" fill="url(#qmJacketWoven)" stroke="#0F172A" stroke-width="1.2"/><rect x="21" y="17" width="6" height="17" fill="#38BDF8" opacity="0.38"/><rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/><rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/><rect x="15.5" y="4" width="17" height="13.5" rx="2.6" fill="url(#qmPlasticHead)" stroke="#78350F" stroke-width="1"/><path d="M15 7 Q24 1 33 7 L33 9 L15 9 Z" fill="#0F172A"/><circle cx="20.5" cy="11" r="1.25" fill="#0F172A"/><circle cx="27.5" cy="11" r="1.25" fill="#0F172A"/><path d="M21 14 Q24 16 27 14" fill="none" stroke="#78350F" stroke-width="1.1" stroke-linecap="round"/></g>`;
    }
    return `<div class="${cls}" style="position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer;"><div class="qmaps-veh-label" style="margin-bottom:1px;font-size:8.5px;font-weight:900;color:${isFollowing ? '#67E8F9' : '#FFFFFF'};text-shadow:0 1px 4px rgba(0,0,0,0.95);white-space:nowrap;">${labelText}</div><svg viewBox="0 0 48 56" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="qmPlasticHead" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF08A"/><stop offset="55%" stop-color="#FDE047"/><stop offset="100%" stop-color="#EAB308"/></linearGradient><pattern id="qmJacketWoven" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#0284C7"/><path d="M0 0 L4 4 M4 0 L0 4" stroke="#0369A1" stroke-width="0.6" opacity="0.65"/></pattern></defs><ellipse cx="24" cy="52" rx="${(11 * sc).toFixed(1)}" ry="${(3.6 * sc).toFixed(1)}" fill="#020617" opacity="${so.toFixed(2)}"/><g transform="translate(0, ${(-jumpHeight).toFixed(1)})">${p}</g></svg></div>`;
  };

  // 4. COLLISION, OCCLUSION (FIX PARKIRAN) & HORIZON CULLING
  window.checkBuildingCollision = (lng, lat) => {
    for (const wh of (window.QMAPS_WAREHOUSE_LOCATIONS || [])) {
      if (Math.abs(lng - wh.lng) < WH_HALF_W + 0.000018 && Math.abs(lat - wh.lat) < WH_HALF_H + 0.000018) return { hit: true, type: 'wh', code: wh.code, height: 28 };
    }
    return { hit: false, type: null, code: null, height: 0 };
  };

  const getNearestWhTo = (lng, lat, maxDist = 0.00065) => {
    let best = null, minD = Infinity;
    for (const wh of (window.QMAPS_WAREHOUSE_LOCATIONS || [])) {
      const d = Math.hypot(lng - wh.lng, lat - wh.lat);
      if (d < minD && d <= maxDist) { minD = d; best = wh; }
    }
    return best;
  };

  window.isMarkerOccludedByWhBuilding = function (glMap, mLng, mLat) {
    if (!glMap || glMap.getZoom() < 13.5 || glMap.getPitch() < 22) return false;
    const rad = ((glMap.getBearing() || 0) * Math.PI) / 180;
    const lx = Math.sin(rad), ly = Math.cos(rad);

    for (const wh of (window.QMAPS_WAREHOUSE_LOCATIONS || [])) {
      // JANGAN sembunyikan mobil/avatar yang berada di area parkir halaman WH
      if (wh.faceEast) {
        const inEastParking =
          mLng >= wh.lng + WH_HALF_W - 0.00001 &&
          mLng <= wh.lng + LOT_EAST + 0.00004 &&
          Math.abs(mLat - wh.lat) <= LOT_NS;
        if (inEastParking) continue;
      } else {
        const inSouthParking =
          Math.abs(mLng - wh.lng) <= 0.00028 &&
          mLat <= wh.lat - WH_HALF_H + 0.00001 &&
          mLat >= wh.lat - 0.00038;
        if (inSouthParking) continue;
      }

      const dx = mLng - wh.lng, dy = mLat - wh.lat;
      // Hanya cek jika marker benar-benar cukup jauh di belakang pusat gedung
      if (Math.abs(dx) > 0.00075 || Math.abs(dy) > 0.00075) continue;
      if (dx * lx + dy * ly <= 0.00016) continue;

      const pt = glMap.project([mLng, mLat]);
      const cs = [
        [wh.lng - WH_HALF_W, wh.lat - WH_HALF_H],
        [wh.lng + WH_HALF_W, wh.lat - WH_HALF_H],
        [wh.lng + WH_HALF_W, wh.lat + WH_HALF_H],
        [wh.lng - WH_HALF_W, wh.lat + WH_HALF_H]
      ];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of cs) {
        const p = glMap.project(c);
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      }

      const topShift = Math.max(30, (glMap.getZoom() - 13) * 18);
      if (pt.x >= x0 && pt.x <= x1 && pt.y >= y0 - topShift && pt.y <= y1) return true;
    }
    return false;
  };

  window.isMarkerAboveHorizon = function (glMap, mLng, mLat) {
    if (!glMap || glMap.getPitch() < 64) return false;
    const dome = document.getElementById('qmapsSkyDome');
    if (!dome || parseFloat(dome.style.opacity || '0') < 0.2) return false;
    return glMap.project([mLng, mLat]).y < (glMap.getContainer()?.clientHeight || 600) * 0.24;
  };

  // 5. INTERIOR GEDUNG WH 3 LANTAI
  const interiorState = { open: false, whCode: 'BJM', floor: 1, x: 390, y: 408, dir: 'back', isWalking: false, targetX: null, targetY: null, keys: {}, rafId: null, lastTs: 0, avatarEl: null };

  function getFloorSceneHtml(floor) {
    if (floor === 1) return `
      <div class="qm-int-room" style="left:16px;top:16px;width:460px;height:310px;background:#334155;"><div class="qm-int-room-label">📦 GUDANG ROKOK</div>
        ${[56,136,216].map((t,ri)=>`<div style="position:absolute;left:24px;top:${t}px;width:300px;height:44px;background:#78350F;border:2px solid #451A03;border-radius:4px;display:flex;align-items:center;gap:6px;padding:0 6px;">${[0,1,2,3,4,5].map(ci=>`<div style="flex:1;height:32px;background:${(ri+ci)%2?'#B45309':'#D97706'};border:1px solid #FEF08A;border-radius:2px;display:flex;align-items:center;justify-content:center;font-size:6.5px;font-weight:900;color:#FEF9C3;">BOX</div>`).join('')}</div>`).join('')}
        <div style="position:absolute;right:34px;bottom:24px;width:54px;height:66px;background:#FACC15;border:2px solid #854D0E;border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:7px;font-weight:900;color:#422006;"><span>🚜</span><span>FORKLIFT</span></div>
        <div style="position:absolute;right:26px;top:60px;width:74px;height:42px;background:#94A3B8;border:2px solid #1E293B;border-radius:4px;font-size:7px;font-weight:800;color:#0F172A;display:flex;align-items:center;justify-content:center;text-align:center;">CHECKER<br>STOK</div></div>
      <div class="qm-int-room" style="right:16px;top:16px;width:230px;height:310px;background:#E2E8F0;"><div class="qm-int-room-label">🗂️ RUANG ADMIN</div>
        <div style="position:absolute;left:22px;top:62px;width:110px;height:48px;background:#CBD5E1;border:2px solid #475569;border-radius:4px;display:flex;align-items:center;justify-content:space-around;"><div style="width:26px;height:18px;background:#0F172A;border:2px solid #38BDF8;border-radius:2px;"></div><div style="width:26px;height:18px;background:#0F172A;border:2px solid #38BDF8;border-radius:2px;"></div></div>
        <div style="position:absolute;left:22px;top:148px;width:110px;height:48px;background:#CBD5E1;border:2px solid #475569;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:7.5px;font-weight:800;color:#1E293B;">🖨️ PRINTER &amp; FAKTUR</div>
        <div style="position:absolute;right:14px;top:60px;width:46px;height:170px;background:#475569;border:2px solid #1E293B;border-radius:4px;display:flex;flex-direction:column;justify-content:space-around;align-items:center;color:#E2E8F0;font-size:7px;font-weight:900;"><span>ARSIP</span><span>DOC</span><span>INV</span></div></div>
      <div style="position:absolute;left:16px;right:126px;bottom:14px;height:106px;background:repeating-conic-gradient(#CBD5E1 0% 25%,#E2E8F0 0% 50%) 50% / 28px 28px;border:2px solid #64748B;border-radius:6px;">
        <div style="position:absolute;left:14px;top:10px;padding:2px 8px;border-radius:6px;background:rgba(15,23,42,0.82);color:#fff;font-size:8.5px;font-weight:900;">🏢 LOBI (LT 1)</div>
        <div style="position:absolute;left:24px;bottom:20px;width:110px;height:36px;background:#0F172A;border:2px solid #38BDF8;border-radius:6px;color:#38BDF8;font-size:8px;font-weight:900;display:flex;align-items:center;justify-content:center;">RESEPSIONIS</div>
        <div class="qm-int-door" onclick="window.closeWhBuildingInterior()">🚪 KELUAR KE PARKIRAN</div></div>
      <div class="qm-int-stair" onclick="window.switchWhFloor(2)" style="right:16px;bottom:14px;width:96px;height:106px;"><div style="background:rgba(15,23,42,0.9);color:#FDE047;padding:4px 7px;border-radius:6px;font-size:8.5px;font-weight:900;border:1px solid #FACC15;">⬆ NAIK<br>LANTAI 2</div></div>`;
    if (floor === 2) return `
      <div class="qm-int-room" style="left:16px;top:16px;width:390px;height:330px;background:#E0F2FE;"><div class="qm-int-room-label">💼 RUANG SALES</div>
        <div style="position:absolute;left:18px;top:38px;width:190px;height:34px;background:#0F172A;border:2px solid #0284C7;border-radius:4px;color:#38BDF8;font-size:8px;font-weight:900;display:flex;align-items:center;justify-content:center;">📊 TARGET &amp; SALES</div>
        ${[[24,96],[190,96],[24,206],[190,206]].map(([l,t],i)=>`<div style="position:absolute;left:${l}px;top:${t}px;width:136px;height:66px;background:#fff;border:2px solid #0284C7;border-radius:6px;display:flex;align-items:center;justify-content:space-around;"><div style="width:30px;height:20px;background:#0F172A;border:2px solid #38BDF8;border-radius:2px;"></div><span style="font-size:7.5px;font-weight:900;color:#0369A1;">SR-${i+1}</span><div style="width:30px;height:20px;background:#0F172A;border:2px solid #38BDF8;border-radius:2px;"></div></div>`).join('')}</div>
      <div class="qm-int-room" style="right:16px;top:16px;width:402px;height:330px;background:#F1F5F9;"><div class="qm-int-room-label">🤝 RUANG MEETING</div>
        <div style="position:absolute;left:50%;top:38px;transform:translateX(-50%);width:220px;height:26px;background:#0F172A;border:2px solid #64748B;border-radius:4px;color:#FDE047;font-size:8px;font-weight:900;display:flex;align-items:center;justify-content:center;">📽️ PRESENTASI &amp; KPI</div>
        <div style="position:absolute;left:50%;top:116px;transform:translateX(-50%);width:236px;height:124px;background:#78350F;border:3px solid #451A03;border-radius:16px;display:flex;align-items:center;justify-content:center;color:#FDE68A;font-size:9px;font-weight:900;">MEJA MEETING</div>
        ${[96,150,204,258].map(x=>`<div style="position:absolute;left:${x}px;top:92px;width:24px;height:18px;background:#1E293B;border-radius:5px;"></div><div style="position:absolute;left:${x}px;top:248px;width:24px;height:18px;background:#1E293B;border-radius:5px;"></div>`).join('')}</div>
      <div style="position:absolute;left:16px;right:232px;bottom:14px;height:86px;background:#CBD5E1;border:2px solid #64748B;border-radius:6px;display:flex;align-items:center;padding-left:16px;color:#0F172A;font-size:9.5px;font-weight:900;">KORIDOR LANTAI 2</div>
      <div class="qm-int-stair" onclick="window.switchWhFloor(1)" style="right:124px;bottom:14px;width:96px;height:86px;"><div style="background:rgba(15,23,42,0.9);color:#38BDF8;padding:4px 7px;border-radius:6px;font-size:8.5px;font-weight:900;border:1px solid #38BDF8;">⬇ TURUN<br>LANTAI 1</div></div>
      <div class="qm-int-stair" onclick="window.switchWhFloor(3)" style="right:16px;bottom:14px;width:96px;height:86px;"><div style="background:rgba(15,23,42,0.9);color:#FDE047;padding:4px 7px;border-radius:6px;font-size:8.5px;font-weight:900;border:1px solid #FACC15;">⬆ NAIK<br>LANTAI 3</div></div>`;
    const u = getAppState().currentUser?.name || 'AREA MANAGER';
    return `<div class="qm-int-room" style="left:16px;top:16px;right:16px;height:330px;background:linear-gradient(135deg,#1E293B 0%,#334155 55%,#1E293B 100%);border-color:#FACC15;"><div class="qm-int-room-label" style="border-color:#FACC15;color:#FDE047;">👑 RUANGAN AREA MANAGER — ${u}</div>
      <div style="position:absolute;left:18px;right:18px;top:36px;height:28px;background:linear-gradient(90deg,#0284C7,#38BDF8,#F97316);border:2px solid #7DD3FC;border-radius:4px;opacity:0.85;display:flex;align-items:center;justify-content:center;color:#fff;font-size:8px;font-weight:900;letter-spacing:1.2px;">JENDELA PANORAMA</div>
      <div style="position:absolute;left:50%;top:118px;transform:translateX(-50%);width:220px;height:82px;background:linear-gradient(180deg,#78350F,#451A03);border:2.5px solid #FACC15;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#FEF08A;font-size:8.5px;font-weight:900;"><span>💻 MEJA EKSEKUTIF</span><span style="font-size:7px;color:#FDE68A;">${u}</span></div>
      <div style="position:absolute;left:42px;top:156px;width:128px;height:44px;background:#0F172A;border:2px solid #64748B;border-radius:8px;color:#CBD5E1;font-size:7.5px;font-weight:800;display:flex;align-items:center;justify-content:center;">SOFA TAMU</div>
      <div style="position:absolute;right:42px;top:128px;width:146px;height:112px;background:#020617;border:2px solid #38BDF8;border-radius:8px;padding:8px;color:#38BDF8;font-size:7.5px;font-weight:800;line-height:1.5;"><div style="color:#FDE047;border-bottom:1px solid #1E293B;padding-bottom:3px;margin-bottom:4px;">📡 WALL KPI</div><div>• WH: ${interiorState.whCode}</div><div>• Lantai: 3/3</div></div></div>
      <div style="position:absolute;left:16px;right:126px;bottom:14px;height:86px;background:#1E293B;border:2px solid #64748B;border-radius:6px;display:flex;align-items:center;padding-left:16px;color:#FDE047;font-size:9.5px;font-weight:900;">👑 LANTAI 3 (EXECUTIVE SUITE)</div>
      <div class="qm-int-stair" onclick="window.switchWhFloor(2)" style="right:16px;bottom:14px;width:96px;height:86px;"><div style="background:rgba(15,23,42,0.9);color:#38BDF8;padding:4px 7px;border-radius:6px;font-size:8.5px;font-weight:900;border:1px solid #38BDF8;">⬇ TURUN<br>LANTAI 2</div></div>`;
  }

  const updateInteriorAvatarPos = () => { if (interiorState.avatarEl) { interiorState.avatarEl.style.left = `${interiorState.x}px`; interiorState.avatarEl.style.top = `${interiorState.y}px`; } };

  function renderInteriorStage() {
    const stage = document.getElementById('qmapsWhInteriorStage'); if (!stage) return;
    stage.innerHTML = getFloorSceneHtml(interiorState.floor);
    const av = document.createElement('div');
    av.id = 'qmapsInteriorAvatar';
    av.style.cssText = 'position:absolute;width:36px;height:46px;margin-left:-18px;margin-top:-42px;z-index:20;pointer-events:none;';
    av.innerHTML = window.getPlayerRobloxSvg(34, 42, getAppState().currentUser?.name || 'SAYA', interiorState.dir, { isWalking: interiorState.isWalking });
    stage.appendChild(av); interiorState.avatarEl = av; updateInteriorAvatarPos();
    document.querySelectorAll('.qm-int-floor-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.floor) === interiorState.floor));
  }

  function startInteriorLoop() {
    if (interiorState.rafId) return;
    interiorState.lastTs = performance.now(); let lastDir = interiorState.dir;
    const tick = (now) => {
      if (!interiorState.open) { interiorState.rafId = null; return; }
      const dt = Math.min(0.05, (now - interiorState.lastTs) / 1000); interiorState.lastTs = now;
      const k = interiorState.keys;
      let vx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      let vy = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
      let mv = false;
      if (vx || vy) { interiorState.targetX = interiorState.targetY = null; const l = Math.hypot(vx, vy) || 1; interiorState.x += (vx / l) * 175 * dt; interiorState.y += (vy / l) * 175 * dt; mv = true; }
      else if (interiorState.targetX !== null) { const dx = interiorState.targetX - interiorState.x, dy = interiorState.targetY - interiorState.y, d = Math.hypot(dx, dy); if (d > 6) { vx = dx / d; vy = dy / d; interiorState.x += vx * Math.min(d, 175 * dt); interiorState.y += vy * Math.min(d, 175 * dt); mv = true; } else interiorState.targetX = interiorState.targetY = null; }
      interiorState.x = Math.max(32, Math.min(808, interiorState.x)); interiorState.y = Math.max(46, Math.min(436, interiorState.y)); interiorState.isWalking = mv;
      if (mv) interiorState.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'front' : 'back');
      if (interiorState.avatarEl) {
        if (lastDir !== interiorState.dir) { lastDir = interiorState.dir; interiorState.avatarEl.innerHTML = window.getPlayerRobloxSvg(34, 42, getAppState().currentUser?.name || 'SAYA', interiorState.dir, { isWalking: mv }); }
        interiorState.avatarEl.firstElementChild?.classList.toggle('qmaps-player-walking', mv); updateInteriorAvatarPos();
      }
      interiorState.rafId = requestAnimationFrame(tick);
    };
    interiorState.rafId = requestAnimationFrame(tick);
  }

  window.switchWhFloor = (f) => { interiorState.floor = Math.max(1, Math.min(3, Number(f) || 1)); interiorState.targetX = interiorState.targetY = null; interiorState.x = 690; interiorState.y = 395; renderInteriorStage(); };

  window.openWhBuildingInterior = function (whCode = 'BJM') {
    window.ensureQmapsWalkStyles(); window.closeQmapsGhostMenu();
    Object.assign(interiorState, { whCode, floor: 1, x: 390, y: 408, dir: 'back', targetX: null, targetY: null, keys: {}, open: true });
    const box = document.getElementById('mapContainerBox') || document.body;
    let ov = document.getElementById('qmapsWhInteriorOverlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'qmapsWhInteriorOverlay'; box.appendChild(ov); }
    const wh = window.QMAPS_WAREHOUSE_LOCATIONS.find(w => w.code === whCode);
    ov.innerHTML = `<div style="width:100%;max-width:840px;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;"><div style="color:#F8FAFC;font-size:12px;font-weight:900;">🏢 ${wh ? wh.label : `WH ${whCode}`} — 3 LANTAI</div><div style="display:flex;gap:6px;"><button type="button" class="qm-int-floor-btn" data-floor="1" onclick="window.switchWhFloor(1)">LT 1</button><button type="button" class="qm-int-floor-btn" data-floor="2" onclick="window.switchWhFloor(2)">LT 2</button><button type="button" class="qm-int-floor-btn" data-floor="3" onclick="window.switchWhFloor(3)">LT 3</button><button type="button" onclick="window.closeWhBuildingInterior()" style="padding:5px 11px;border-radius:8px;border:none;background:#DC2626;color:#fff;font-size:10.5px;font-weight:900;cursor:pointer;">🚪 Keluar</button></div></div><div style="width:100%;max-width:840px;overflow:auto;border-radius:12px;border:2px solid #38BDF8;"><div id="qmapsWhInteriorStage" style="position:relative;width:840px;height:460px;background:#1E293B;cursor:pointer;"></div></div>`;
    const stg = document.getElementById('qmapsWhInteriorStage');
    stg.addEventListener('click', (e) => { if (e.target.closest('.qm-int-stair') || e.target.closest('.qm-int-door')) return; const r = stg.getBoundingClientRect(); interiorState.targetX = e.clientX - r.left; interiorState.targetY = e.clientY - r.top; });
    renderInteriorStage(); startInteriorLoop();
  };

  window.closeWhBuildingInterior = () => { interiorState.open = false; interiorState.keys = {}; if (interiorState.rafId) { cancelAnimationFrame(interiorState.rafId); interiorState.rafId = null; } document.getElementById('qmapsWhInteriorOverlay')?.remove(); interiorState.avatarEl = null; };

  // 6. GHOST MENU & WALK CONTROLLER (SMOOTH, SCROLL ZOOM, R/F SKY)
  let activeGhostMenuEl = null;
  const walkState = { active: false, returningToCar: false, carLat: null, carLng: null, lat: null, lng: null, heading: 0, camBearing: 0, camPitch: 62, camZoom: 19.0, jumpHeight: 0, jumpVel: 0, isGrounded: true, isClimbing: false, isWalking: false, targetLng: null, targetLat: null, isDraggingCam: false, lastPointerX: 0, lastPointerY: 0, lastViewDir: '', keys: {}, rafId: null, lastTs: 0, playerMarker: null, playerEl: null, avatarBodyWrap: null, shadowEl: null, eventsBound: false };

  window.__isQmapsWalkActive = () => walkState.active;
  const shortestAngleDelta = (a, b) => ((b - a + 540) % 360) - 180;
  window.closeQmapsGhostMenu = () => { if (activeGhostMenuEl) { activeGhostMenuEl.remove(); activeGhostMenuEl = null; } };

  window.showQmapsGhostMenu = (anchorEl, items) => {
    window.closeQmapsGhostMenu(); if (!anchorEl) return; window.ensureQmapsWalkStyles();
    const m = document.createElement('div'); m.className = 'qmaps-ghost-menu';
    items.forEach(it => { const b = document.createElement('button'); b.type = 'button'; b.className = 'qmaps-ghost-btn'; b.textContent = it.label; b.onclick = (e) => { e.stopPropagation(); window.closeQmapsGhostMenu(); it.onClick?.(); }; m.appendChild(b); });
    anchorEl.style.position = 'relative'; anchorEl.appendChild(m); activeGhostMenuEl = m;
  };

  window.setParkedVehicleDoorState = (isOpen) => {
    const ref = window.__getQmapsVehicleRef?.(); if (!ref?.el || !window.getParkedCarWithDoorSvg) return;
    const st = getAppState(), pos = String(st.currentUser?.position || '').trim().toUpperCase(), std = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    ref.el.innerHTML = `<div class="qmaps-veh-node-dot" style="display:none;width:11px;height:11px;border-radius:999px;background:#EF4444;border:2px solid #fff;"></div><div class="qmaps-veh-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><div class="qmaps-veh-label" style="margin-bottom:2px;font-size:9px;font-weight:900;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap;">${st.currentUser?.name || st.currentUser?.region || 'REG'}</div><div>${window.getParkedCarWithDoorSvg(50, 58, isOpen, !std)}</div></div>`;
    window.__refreshQmapsOcclusion?.();
  };

  window.refreshWalkAvatarSprite = (force = false) => {
    const glMap = window.gojekMap; if (!walkState.playerEl || !window.getPlayerRobloxSvg) return;
    const dir = window.getRelativeAvatarView(walkState.heading, glMap ? glMap.getBearing() : walkState.camBearing);
    if (force || walkState.lastViewDir !== dir) {
      walkState.lastViewDir = dir; const st = getAppState(), em = walkState.playerEl.querySelector('.qmaps-ghost-menu');
      walkState.playerEl.innerHTML = `<div class="qmaps-veh-node-dot" style="display:none;width:10px;height:10px;border-radius:999px;background:#0284C7;border:2px solid #fff;"></div><div class="qmaps-veh-svg-wrap qmaps-zoom-scalable">${window.getPlayerRobloxSvg(38, 48, st.currentUser?.name || 'SAYA', dir)}</div>`;
      if (em) walkState.playerEl.appendChild(em);
      walkState.avatarBodyWrap = walkState.playerEl.querySelector('svg > g');
      walkState.shadowEl = walkState.playerEl.querySelector('svg > ellipse');
    }
    const r = walkState.playerEl.querySelector('.qmaps-veh-svg-wrap > div');
    if (r) { r.classList.toggle('qmaps-player-walking', walkState.isWalking); r.classList.toggle('qmaps-player-jumping', !walkState.isGrounded && !walkState.isClimbing); r.classList.toggle('qmaps-player-climbing', walkState.isClimbing); }
    if (walkState.avatarBodyWrap) walkState.avatarBodyWrap.setAttribute('transform', `translate(0, ${(-walkState.jumpHeight).toFixed(1)})`);
    if (walkState.shadowEl) { const s = Math.max(0.45, 1 - walkState.jumpHeight * 0.022); walkState.shadowEl.setAttribute('rx', (11 * s).toFixed(1)); walkState.shadowEl.setAttribute('ry', (3.6 * s).toFixed(1)); walkState.shadowEl.setAttribute('opacity', Math.max(0.14, 0.40 - walkState.jumpHeight * 0.01).toFixed(2)); }
  };

  window.triggerAvatarJump = () => { if (walkState.active && walkState.isGrounded) { walkState.isGrounded = false; walkState.jumpVel = 58; } };
  window.commandWalkBackToCar = () => { if (!walkState.active) return; const ref = window.__getQmapsVehicleRef?.(), ll = ref?.marker ? ref.marker.getLngLat() : { lng: walkState.carLng, lat: walkState.carLat }; walkState.returningToCar = true; walkState.targetLng = ll.lng + 0.000035; walkState.targetLat = ll.lat; window.closeQmapsGhostMenu(); };

  function bindWalkEvents() {
    const glMap = window.gojekMap; if (walkState.eventsBound || !glMap) return; walkState.eventsBound = true;
    const c = glMap.getCanvasContainer();
    c.addEventListener('contextmenu', e => { if (walkState.active) e.preventDefault(); });
    c.addEventListener('pointerdown', e => { if (walkState.active && !interiorState.open && (e.button === 2 || e.button === 1)) { walkState.isDraggingCam = true; walkState.lastPointerX = e.clientX; walkState.lastPointerY = e.clientY; c.setPointerCapture?.(e.pointerId); } });
    window.addEventListener('pointermove', e => { if (!walkState.active || !walkState.isDraggingCam || interiorState.open) return; walkState.camBearing = (walkState.camBearing + (e.clientX - walkState.lastPointerX) * 0.22 + 360) % 360; walkState.camPitch = Math.max(38, Math.min(84, walkState.camPitch - (e.clientY - walkState.lastPointerY) * 0.22)); walkState.lastPointerX = e.clientX; walkState.lastPointerY = e.clientY; });
    window.addEventListener('pointerup', () => { walkState.isDraggingCam = false; });
    c.addEventListener('wheel', e => { if (!walkState.active || interiorState.open) return; e.preventDefault(); e.stopPropagation(); walkState.camZoom = Math.max(15.5, Math.min(21.5, walkState.camZoom + (e.deltaY > 0 ? -0.35 : 0.35))); }, { passive: false });
    glMap.on('click', e => { if (!walkState.active || walkState.returningToCar || interiorState.open || e.originalEvent?.target?.closest?.('.qmaps-ghost-menu')) return; walkState.targetLng = e.lngLat.lng; walkState.targetLat = e.lngLat.lat; });
    c.addEventListener('dblclick', e => { if (walkState.active && !interiorState.open) { e.preventDefault(); window.triggerAvatarJump(); } });
  }

  function startWalkLoop() {
    if (walkState.rafId) return; walkState.lastTs = performance.now();
    const tick = (now) => {
      const glMap = window.gojekMap; if (!walkState.active || !glMap) { walkState.rafId = null; return; }
      if (interiorState.open) { walkState.rafId = requestAnimationFrame(tick); return; }
      const dt = Math.min(0.05, (now - walkState.lastTs) / 1000); walkState.lastTs = now;
      const k = walkState.keys;
      const yaw = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0); if (yaw) walkState.camBearing = (walkState.camBearing + yaw * 95 * dt + 360) % 360;
      const pit = (k.KeyR ? 1 : 0) - (k.KeyF ? 1 : 0); if (pit) walkState.camPitch = Math.max(38, Math.min(84, walkState.camPitch + pit * 42 * dt));
      const fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), str = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      let mv = false, mLng = 0, mLat = 0, spd = 0.00019;
      if (fwd || str) {
        walkState.returningToCar = false; walkState.targetLng = walkState.targetLat = null; mv = true;
        const l = Math.hypot(fwd, str) || 1, nf = fwd / l, ns = str / l, r = (walkState.camBearing * Math.PI) / 180;
        mLng = (Math.sin(r) * nf + Math.cos(r) * ns) * spd * dt; mLat = (Math.cos(r) * nf - Math.sin(r) * ns) * spd * dt;
      } else if (walkState.targetLng !== null) {
        const dx = walkState.targetLng - walkState.lng, dy = walkState.targetLat - walkState.lat, d = Math.hypot(dx, dy);
        if (d > 0.000016) { mv = true; const stp = Math.min(d, (walkState.returningToCar ? 0.00024 : spd) * dt); mLng = (dx / d) * stp; mLat = (dy / d) * stp; }
        else { walkState.targetLng = walkState.targetLat = null; if (walkState.returningToCar) { window.toggleWalkMode(false); return; } }
      }
      if (mv) { const dh = (Math.atan2(mLng, mLat) * 180 / Math.PI + 360) % 360; walkState.heading = (walkState.heading + shortestAngleDelta(walkState.heading, dh) * Math.min(1, dt * 12) + 360) % 360; }
      let hit = false;
      if (mv) { if (!window.checkBuildingCollision(walkState.lng + mLng, walkState.lat).hit) walkState.lng += mLng; else hit = true; if (!window.checkBuildingCollision(walkState.lng, walkState.lat + mLat).hit) walkState.lat += mLat; else hit = true; }
      if (hit && (k.Space || walkState.jumpHeight > 0)) { walkState.isClimbing = true; walkState.isGrounded = false; walkState.jumpVel = 0; walkState.jumpHeight = Math.min(18, walkState.jumpHeight + 30 * dt); }
      else { walkState.isClimbing = false; if (!walkState.isGrounded || walkState.jumpHeight > 0 || walkState.jumpVel > 0) { walkState.jumpHeight += walkState.jumpVel * dt; walkState.jumpVel -= 165 * dt; if (walkState.jumpHeight <= 0) { walkState.jumpHeight = walkState.jumpVel = 0; walkState.isGrounded = true; } } }
      walkState.isWalking = mv;
      walkState.playerMarker?.setLngLat([walkState.lng, walkState.lat]);
      glMap.jumpTo({ center: [walkState.lng, walkState.lat], bearing: walkState.camBearing, pitch: walkState.camPitch, zoom: walkState.camZoom });
      window.updateQmapsSkyDome(document.getElementById('mapContainerBox'), walkState.camPitch);
      window.refreshWalkAvatarSprite(false); window.__refreshQmapsOcclusion?.();
      walkState.rafId = requestAnimationFrame(tick);
    };
    walkState.rafId = requestAnimationFrame(tick);
  }

  window.toggleWalkMode = (forceState) => {
    const glMap = window.gojekMap; if (!glMap) return; window.ensureQmapsWalkStyles(); bindWalkEvents();
    const st = getAppState(), next = typeof forceState === 'boolean' ? forceState : !walkState.active;
    if (next) {
      if (window.__QMAPS_HELI_STATE__?.active) window.toggleHelicopterPilotMode?.(false);
      const ref = window.__getQmapsVehicleRef?.(), ll = ref?.marker ? ref.marker.getLngLat() : { lng: st.lng || 114.672270, lat: st.lat || -3.410452 };
      const isBjmEast = Math.abs(ll.lat - (-3.410452)) < 0.0005 && Math.abs(ll.lng - 114.672050) < 0.0006;
      const spawnLng = isBjmEast ? ll.lng + 0.000045 : ll.lng - 0.000055;
      Object.assign(walkState, { carLat: ll.lat, carLng: ll.lng, lat: ll.lat, lng: spawnLng, heading: glMap.getBearing() || 0, camBearing: glMap.getBearing() || 0, camPitch: 62, camZoom: Math.max(17.5, Math.min(20.5, glMap.getZoom() || 19.0)), jumpHeight: 0, jumpVel: 0, isGrounded: true, isClimbing: false, isWalking: false, returningToCar: false, targetLng: null, targetLat: null, isDraggingCam: false, lastViewDir: '', active: true });
      window.__setQmapsFollowDeviceMode?.(false); window.setParkedVehicleDoorState(true);
      if (!walkState.playerEl) {
        walkState.playerEl = document.createElement('div'); walkState.playerEl.style.cssText = 'cursor:pointer;';
        walkState.playerEl.addEventListener('click', e => { e.stopPropagation(); const n = getNearestWhTo(walkState.lng, walkState.lat, 0.00065), items = []; if (n) items.push({ label: `🏢 Buka Pintu & Masuk ${n.code}`, onClick: () => window.openWhBuildingInterior(n.code) }); items.push({ label: '🦘 Lompat', onClick: () => window.triggerAvatarJump() }, { label: '🚗 Masuk Mobil', onClick: () => window.commandWalkBackToCar() }); window.showQmapsGhostMenu(walkState.playerEl, items); });
        walkState.playerEl.addEventListener('dblclick', e => { e.stopPropagation(); window.triggerAvatarJump(); });
      }
      window.refreshWalkAvatarSprite(true);
      if (!walkState.playerMarker) walkState.playerMarker = new window.maplibregl.Marker({ element: walkState.playerEl, anchor: 'bottom' }).setLngLat([walkState.lng, walkState.lat]).addTo(glMap);
      else walkState.playerMarker.setLngLat([walkState.lng, walkState.lat]);
      startWalkLoop();
    } else {
      window.closeWhBuildingInterior(); Object.assign(walkState, { active: false, returningToCar: false, targetLng: null, targetLat: null, isClimbing: false, isWalking: false, isDraggingCam: false, isGrounded: true, jumpHeight: 0, jumpVel: 0, keys: {} });
      window.closeQmapsGhostMenu(); if (walkState.rafId) { cancelAnimationFrame(walkState.rafId); walkState.rafId = null; }
      if (walkState.playerMarker) { walkState.playerMarker.remove(); walkState.playerMarker = null; }
      window.setParkedVehicleDoorState(false); window.updateQmapsSkyDome(document.getElementById('mapContainerBox'), 0); window.__setQmapsFollowDeviceMode?.(true);
      glMap.easeTo({ center: [walkState.carLng || st.lng, walkState.carLat || st.lat], zoom: 17.5, pitch: 60, duration: 600 });
    }
  };

  window.addEventListener('keydown', e => { if (interiorState.open) { if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault(); interiorState.keys[e.code] = true; return; } if (!walkState.active) return; if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault(); walkState.keys[e.code] = true; if (e.code === 'Space') window.triggerAvatarJump(); });
  window.addEventListener('keyup', e => { if (interiorState.open) interiorState.keys[e.code] = false; if (walkState.active) walkState.keys[e.code] = false; });

  // 7. SVG KENDARAAN & KRU
  window.getParkedCarWithDoorSvg = (w = 50, h = 58, o = false, p = true) => `<svg class="${o ? 'qmaps-car-door-open' : ''}" viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible;" xmlns="http://www.w3.org/2000/svg"><ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.34"/><rect class="qmaps-car-door-left" x="15" y="46" width="9" height="28" rx="3" fill="${p?'#F8FAFC':'#E2E8F0'}" stroke="#0F172A" stroke-width="2"/><path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="${p?'#F8FAFC':'#E2E8F0'}" stroke="#1E293B" stroke-width="2"/>${p?'<rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/><rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/><rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/>':''}<path d="M30 29 Q55 22 80 29 L82 48 Q55 44 28 48 Z" fill="#0284C7" stroke="#0F172A" stroke-width="1.4"/><path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="${p?'#1E293B':'#F1F5F9'}"/><text x="55" y="75" text-anchor="middle" fill="${p?'#F8FAFC':'#0369A1'}" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5">${p?'POLICE':'ESSE'}</text></svg>`;
  window.getWhPlazaCrewSvg = () => `<svg viewBox="0 0 84 48" width="76" height="44" style="width:76px;height:44px;display:block;overflow:visible;" xmlns="http://www.w3.org/2000/svg"><g class="qmaps-staff-walk"><ellipse cx="16" cy="43" rx="5.5" ry="2" fill="#020617" opacity="0.32"/><rect x="12.5" y="33" width="3.2" height="9" rx="0.6" fill="#334155"/><rect x="16.3" y="33" width="3.2" height="9" rx="0.6" fill="#334155"/><rect x="11" y="22.5" width="10" height="10.8" rx="1.1" fill="#0284C7"/><rect x="12.4" y="14.5" width="7.2" height="7.2" rx="1.1" fill="#FDE68A"/></g><rect x="60" y="21" width="17" height="23" rx="1.4" fill="#1E293B"/><rect x="63" y="24" width="11" height="8.5" rx="0.7" fill="#FEF08A"/><rect x="57" y="18.5" width="23" height="3.5" rx="0.7" fill="#0284C7"/><g class="qmaps-security-patrol"><ellipse cx="40" cy="43.5" rx="7.2" ry="2.4" fill="#020617" opacity="0.38"/><rect x="35" y="33" width="4.2" height="10" rx="0.7" fill="#0F172A"/><rect x="40.8" y="33" width="4.2" height="10" rx="0.7" fill="#0F172A"/><rect x="33.5" y="21" width="13" height="12.2" rx="1.3" fill="#1E3A8A"/><rect x="40.5" y="24.2" width="2.8" height="2.8" rx="0.5" fill="#FACC15"/><rect x="29.4" y="21.5" width="3.8" height="9.4" rx="0.8" fill="#1E3A8A"/><rect x="46.8" y="21.5" width="3.8" height="9.4" rx="0.8" fill="#1E3A8A" class="qmaps-guard-arm"/><rect x="35" y="11.5" width="10" height="9.2" rx="1.3" fill="#FDE68A"/><rect x="33.5" y="8" width="13" height="4" rx="0.9" fill="#0F172A"/><circle cx="40" cy="9.9" r="1.1" fill="#FACC15"/></g></svg>`;
  window.getGoCarVan3DSvg = (w = 50, h = 58) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F1F5F9" stroke="#64748B" stroke-width="2"/><path d="M30 27 Q55 21 80 27 L82 48 Q55 44 28 48 Z" fill="#0284C7"/><text x="55" y="60" text-anchor="middle" fill="#0369A1" font-family="system-ui,sans-serif" font-weight="900" font-size="9.5">ESSE</text></svg>`;
  window.getPoliceCar3DSvg = (w = 48, h = 56) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F8FAFC" stroke="#1E293B" stroke-width="2"/><rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/><rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/><rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/><path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="#1E293B"/><text x="55" y="76" text-anchor="middle" fill="#F8FAFC" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5">POLICE</text></svg>`;
  window.getGoRideMotor3DSvg = (w = 40, h = 48) => `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#0284C7"/><circle cx="46" cy="34" r="15" fill="#38BDF8"/></svg>`;
  window.getRedMotor3DSvg = (w = 32, h = 38) => `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><circle cx="46" cy="34" r="15" fill="#EF4444"/><path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#DC2626"/></svg>`;
  window.getRedVan3DSvg = (w = 36, h = 42) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#DC2626"/><text x="55" y="72" text-anchor="middle" fill="#FEE2E2" font-family="system-ui,sans-serif" font-weight="900" font-size="14">OFF</text></svg>`;

  // 8. GEOMETRI, PARKIR AMAN & GEDUNG 3D + PAGAR KELILING
  window.qmapsRectPoly = (lng, lat, hw, hh) => [[[lng - hw, lat - hh], [lng + hw, lat - hh], [lng + hw, lat + hh], [lng - hw, lat + hh], [lng - hw, lat - hh]]];
  window.getFastSideOffsetCoord = (lng, lat, s = '', step = 0.00016) => { let h = 0; for (let i = 0; i < String(s).length; i++) h = ((h << 5) - h) + String(s).charCodeAt(i); const a = ((Math.abs(h) % 4) * 90 + 45) * Math.PI / 180; return { lng: lng + Math.cos(a) * step, lat: lat + Math.sin(a) * step }; };

  window.resolveSafeParkingCoord = (lng, lat, seed = '', slot = -1) => {
    for (const wh of (window.QMAPS_WAREHOUSE_LOCATIONS || [])) {
      const inLot = wh.faceEast ? (lng >= wh.lng - LOT_WEST && lng <= wh.lng + LOT_EAST + 0.00020 && Math.abs(lat - wh.lat) <= LOT_NS + 0.00010) : (Math.abs(lng - wh.lng) < 0.00028 && Math.abs(lat - wh.lat) < 0.00026);
      if (!inLot) continue;
      let h = 0; for (let k = 0; k < String(seed).length; k++) h = ((h << 5) - h) + String(seed).charCodeAt(k);
      const idx = slot >= 0 ? slot : (Math.abs(h) % 5);
      return wh.faceEast ? { lng: wh.lng + 0.00022, lat: wh.lat + [-0.00014,-0.00007,0,0.00007,0.00014][idx], isParked: true, whCode: wh.code } : { lng: wh.lng + [-0.00016,-0.00008,0.00008,0.00016,0][idx], lat: wh.lat - 0.00025, isParked: true, whCode: wh.code };
    }
    return { lng, lat, isParked: false, whCode: null };
  };

  window.resolveNonOverlappingCoord = (lng, lat, seed, occ) => {
    const whs = window.QMAPS_WAREHOUSE_LOCATIONS || [], hps = window.QMAPS_HELIPAD_LOCATIONS || [];
    const free = (x, y) => whs.every(w => Math.hypot(x - w.lng, y - w.lat) >= 0.00050) && hps.every(h => Math.hypot(x - h.lng, y - h.lat) >= 0.00042) && occ.every(o => Math.hypot(x - o.lng, y - o.lat) >= 0.00018);
    const c = window.getFastSideOffsetCoord(lng, lat, seed, 0.00014); if (free(c.lng, c.lat)) return c;
    for (const r of [0.00026, 0.00040, 0.00058]) for (let d = 0; d < 360; d += 30) { const a = d * Math.PI / 180, x = lng + Math.cos(a) * r, y = lat + Math.sin(a) * r; if (free(x, y)) return { lng: x, lat: y }; }
    return c;
  };

  window.ensureKppPlanBadgeImage = (glMap) => {
    if (!glMap || glMap.hasImage('kpp-plan-badge')) return;
    const c = document.createElement('canvas'); c.width = 96; c.height = 42; const ctx = c.getContext('2d');
    ctx.fillStyle = '#064E3B'; ctx.fillRect(45, 30, 6, 12); ctx.fillStyle = '#059669'; ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(4, 3, 88, 28, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('KPP', 48, 17.5);
    glMap.addImage('kpp-plan-badge', { width: 96, height: 42, data: new Uint8Array(ctx.getImageData(0, 0, 96, 42).data.buffer) });
  };

  window.resolveOutletPalette = (o) => {
    const k = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
    if (window.state?.selectedTargetOutletId && String(window.state.selectedTargetOutletId) === String(o.id)) return { isKpp: k, isTarget: true, dot: '#0284C7', wall: '#F0F9FF', roof1: '#0369A1', roof2: '#0284C7', roof3: '#38BDF8', wallH: 10 };
    if (k || o.status === 'Sukses') return { isKpp: k, isTarget: false, dot: '#10B981', wall: '#F8FAFC', roof1: '#047857', roof2: '#059669', roof3: '#34D399', wallH: 8.5 };
    if (o.status === 'Pending') return { isKpp: k, isTarget: false, dot: '#F59E0B', wall: '#FFFBEB', roof1: '#B45309', roof2: '#D97706', roof3: '#FBBF24', wallH: 7.5 };
    return { isKpp: k, isTarget: false, dot: '#EF4444', wall: '#FFFFFF', roof1: '#991B1B', roof2: '#DC2626', roof3: '#F87171', wallH: 7 };
  };

  window.buildWh3DBuildingsGeoJson = () => {
    const f = [], rp = window.qmapsRectPoly, add = (x, y, hw, hh, color, base, height, p) => f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(x, y, hw, hh) }, properties: { ...p, color, base, height } });
    window.QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const { lng, lat } = wh, p = { code: wh.code, name: wh.name, lat, lng };
      if (wh.faceEast) {
        const mx = lng + (LOT_EAST - LOT_WEST) / 2, hw = (LOT_EAST + LOT_WEST) / 2, ft = 0.000009, gh = 0.000075, wH = (LOT_NS - gh) / 2;
        add(mx, lat, hw, LOT_NS, '#E2E8F0', 0, 0.45, p);
        add(lng + 0.00023, lat, 0.000095, LOT_NS - 0.000015, '#475569', 0.45, 0.65, p);
        [-0.000175,-0.000105,-0.000035,0.000035,0.000105,0.000175].forEach(dy => add(lng + 0.00023, lat + dy, 0.000078, 0.000004, '#FFFFFF', 0.65, 0.78, p));
        add(mx, lat + LOT_NS, hw, ft, '#CBD5E1', 0.45, 2.8, p); add(mx, lat + LOT_NS, hw, ft, '#1E293B', 2.8, 3.6, p);
        add(mx, lat - LOT_NS, hw, ft, '#CBD5E1', 0.45, 2.8, p); add(mx, lat - LOT_NS, hw, ft, '#1E293B', 2.8, 3.6, p);
        add(lng - LOT_WEST, lat, ft, LOT_NS, '#CBD5E1', 0.45, 2.8, p); add(lng - LOT_WEST, lat, ft, LOT_NS, '#1E293B', 2.8, 3.6, p);
        add(lng + LOT_EAST, lat + gh + wH, ft, wH, '#CBD5E1', 0.45, 2.8, p); add(lng + LOT_EAST, lat + gh + wH, ft, wH, '#1E293B', 2.8, 3.6, p);
        add(lng + LOT_EAST, lat - gh - wH, ft, wH, '#CBD5E1', 0.45, 2.8, p); add(lng + LOT_EAST, lat - gh - wH, ft, wH, '#1E293B', 2.8, 3.6, p);
        add(lng + LOT_EAST, lat + gh, 0.000018, 0.000018, '#0F172A', 0.45, 4.8, p); add(lng + LOT_EAST, lat - gh, 0.000018, 0.000018, '#0F172A', 0.45, 4.8, p);
        add(lng, lat, WH_HALF_W, WH_HALF_H, '#F8FAFC', 0.65, 8, p); add(lng + WH_HALF_W + 0.000006, lat, 0.000008, 0.000042, '#0284C7', 0.65, 5.8, p); add(lng + WH_HALF_W + 0.000018, lat, 0.000018, 0.000050, '#0F172A', 5.8, 6.5, p);
      } else {
        add(lng, lat, 0.00024, 0.00019, '#E2E8F0', 0, 0.7, p); add(lng, lat - 0.00027, 0.00025, 0.00009, '#475569', 0, 0.35, p);
        [-0.000135,-0.000045,0.000045,0.000135].forEach(dx => add(lng + dx, lat - 0.00027, 0.000005, 0.000075, '#FFFFFF', 0.35, 0.48, p));
        add(lng, lat, WH_HALF_W, WH_HALF_H, '#F8FAFC', 0.7, 8, p); add(lng, lat - WH_HALF_H - 0.000006, 0.000038, 0.000008, '#0284C7', 0.7, 5.8, p); add(lng, lat - WH_HALF_H - 0.000014, 0.000046, 0.000014, '#0F172A', 5.8, 6.5, p);
      }
      add(lng, lat, WH_HALF_W + 0.000005, WH_HALF_H + 0.000005, '#0284C7', 8, 10.5, p); add(lng, lat, WH_HALF_W - 0.000005, WH_HALF_H - 0.000005, '#F1F5F9', 10.5, 18, p);
      add(lng, lat, WH_HALF_W, WH_HALF_H, '#38BDF8', 18, 20.5, p); add(lng, lat, WH_HALF_W - 0.00001, WH_HALF_H - 0.00001, '#E2E8F0', 20.5, 28, p);
      add(lng, lat, WH_HALF_W, WH_HALF_H, '#0F172A', 28, 30.5, p); add(lng, lat, 0.000055, 0.000048, '#334155', 30.5, 35, p);
    });
    return { type: 'FeatureCollection', features: f };
  };

  window.buildWhPointsGeoJson = () => ({ type: 'FeatureCollection', features: window.QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [wh.lng, wh.lat] }, properties: { code: wh.code, name: wh.name, label: `${wh.code} • WH`, lat: wh.lat, lng: wh.lng } })) });

  window.buildOutletsPointGeoJson = (outlets, sub = 'ALL') => {
    const f = [], whs = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    (outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      const pal = window.resolveOutletPalette(o); if ((sub === 'KPP' && !pal.isKpp) || (sub === 'NON_KPP' && pal.isKpp)) return;
      const rl = Number(o.lng), ra = Number(o.lat); let s = window.getFastSideOffsetCoord(rl, ra, o.id, 0.00014);
      for (const w of whs) if (Math.hypot(s.lng - w.lng, s.lat - w.lat) < 0.00046) { s = { lng: w.lng - 0.00054, lat: w.lat + 0.00024 }; break; }
      const id = String(o.id || '').trim(), nm = String(o.name || o.company || '-').trim();
      f.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [s.lng, s.lat] }, properties: { id, name: nm, labelText: nm !== id ? `${id}\n${nm}` : id, reg: String(o.reg || '-'), status: String(o.status || '-'), color: pal.dot, isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0, lat: ra, lng: rl } });
    });
    return { type: 'FeatureCollection', features: f };
  };

  window.buildOutlets3DBuildingsGeoJson = (glMap, outlets, sub = 'ALL') => {
    const f = []; if (!glMap || glMap.getZoom() < 13.8) return { type: 'FeatureCollection', features: f };
    const b = glMap.getBounds(), px = Math.max(0.004, (b.getEast() - b.getWest()) * 0.18), py = Math.max(0.004, (b.getNorth() - b.getSouth()) * 0.18);
    const occ = [], rp = window.qmapsRectPoly;
    for (let i = 0; i < (outlets || []).length && occ.length < 180; i++) {
      const o = outlets[i]; if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) continue;
      const rl = Number(o.lng), ra = Number(o.lat); if (rl < b.getWest() - px || rl > b.getEast() + px || ra < b.getSouth() - py || ra > b.getNorth() + py) continue;
      const pal = window.resolveOutletPalette(o); if ((sub === 'KPP' && !pal.isKpp) || (sub === 'NON_KPP' && pal.isKpp)) continue;
      const pos = window.resolveNonOverlappingCoord(rl, ra, o.id, occ); occ.push(pos);
      const bp = { id: String(o.id || '').trim(), name: String(o.name || o.company || '-').trim(), reg: String(o.reg || '-'), status: String(o.status || '-'), isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0, lat: ra, lng: rl }, h = pal.wallH;
      f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000042, 0.000034) }, properties: { ...bp, color: pal.wall, base: 0, height: h } });
      f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000054, 0.000044) }, properties: { ...bp, color: pal.roof1, base: h, height: h + 1.4 } });
      f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000036, 0.000028) }, properties: { ...bp, color: pal.roof2, base: h + 1.4, height: h + 3.0 } });
      f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000020, 0.000014) }, properties: { ...bp, color: pal.roof3, base: h + 3.0, height: h + 4.2 } });
    }
    return { type: 'FeatureCollection', features: f };
  };
})();
