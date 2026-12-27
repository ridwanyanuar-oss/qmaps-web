// =========================================================================
// QMAPS MODULE: 3D ICONS, ROBLOX R6/R15 AVATAR, CONTROLLER & 3D BUILDINGS
// File: qmaps/js/live-map-icon.js
// Berisi: Icon Kendaraan 3D, Pintu Mobil, Avatar Roblox 4 Arah + Climb/Jump,
//         Controller Jalan 360° (Ikuti Kursor / WASD), Ghost Menu Transparan,
//         Security/Staf WH, Gedung 3D WH + Parkir, Toko 3D + Plang KPP,
//         Occlusion, Collision Gedung, dan Sky Overlay (Sunset/Malam)
// =========================================================================
(function () {
  window.__QMAPS_ICONS_LOADED__ = true;

  window.QMAPS_WAREHOUSE_LOCATIONS = [
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410452, lng: 114.672451 },
    { code: 'BTL', name: 'Batulicin_Wh',   label: 'WH BATULICIN',   lat: -3.415696, lng: 115.977721 },
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384557 }
  ];

  // Dimensi footprint gedung WH (dipakai bersama oleh GeoJSON, occlusion & collision)
  const WH_HALF_W = 0.00016;
  const WH_HALF_H = 0.00012;
  window.QMAPS_WH_HALF_W = WH_HALF_W;
  window.QMAPS_WH_HALF_H = WH_HALF_H;

  const getAppState = () => window.state || (typeof state !== 'undefined' ? state : {});

  // =======================================================================
  // 1. CSS ANIMASI SKALA ZOOM, ROBLOX WALK/JUMP/CLIMB & LANGIT DINAMIS
  // =======================================================================
  window.ensureQmapsIconStyles = function () {
    if (document.getElementById('qmaps-icon-style')) return;
    const style = document.createElement('style');
    style.id = 'qmaps-icon-style';
    style.textContent = `
      .qmaps-zoom-scalable {
        transform: scale(var(--qmaps-zoom-scale, 1));
        transform-origin: bottom center;
        will-change: transform;
        transition: transform 0.08s linear;
      }
      .qmaps-crew-scalable {
        transform: scale(var(--qmaps-crew-scale, 1));
        transform-origin: bottom center;
        will-change: transform;
        transition: transform 0.08s linear;
      }
      .qmaps-occluded {
        opacity: 0 !important;
        pointer-events: none !important;
      }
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

      .qmaps-car-door-left {
        transform-origin: 22px 46px;
        transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
      }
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

      .qmaps-ghost-menu {
        position: absolute;
        left: 50%;
        bottom: calc(100% + 6px);
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        background: transparent;
        border: none;
        padding: 0;
        z-index: 90;
        pointer-events: auto;
        white-space: nowrap;
      }
      .qmaps-ghost-btn {
        background: transparent;
        border: none;
        padding: 1px 4px;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 11px;
        font-weight: 900;
        color: #FFFFFF;
        text-shadow: 0 2px 6px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.95);
        cursor: pointer;
        letter-spacing: 0.4px;
        transition: transform 0.12s ease, color 0.12s ease;
      }
      .qmaps-ghost-btn:hover { color: #38BDF8; transform: scale(1.09); }

      #qmapsSkyDome {
        position: absolute;
        left: 0; right: 0; top: 0;
        height: 46%;
        pointer-events: none;
        z-index: 6;
        opacity: 0;
        transition: opacity 0.2s linear;
        overflow: hidden;
      }
      .qmaps-sky-cloud { animation: qmapsCloudDrift 14s ease-in-out infinite alternate; }
    `;
    document.head.appendChild(style);
  };

  // =======================================================================
  // 2. SKY DOME (SUNSET MATAHARI AWAN / LANGIT MALAM BERBINTANG)
  // =======================================================================
  window.updateQmapsSkyDome = function (mapContainer, pitchDeg) {
    if (!mapContainer) return;
    let dome = document.getElementById('qmapsSkyDome');
    const hour = new Date().getHours();
    const isNight = hour >= 19 || hour < 5;

    if (!dome) {
      dome = document.createElement('div');
      dome.id = 'qmapsSkyDome';
      dome.innerHTML = isNight
        ? `<svg viewBox="0 0 800 220" preserveAspectRatio="xMidYMin slice" style="width:100%;height:100%;display:block;">
            <defs><linearGradient id="qmNightSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#020617" stop-opacity="0.98"/><stop offset="58%" stop-color="#0F172A" stop-opacity="0.82"/><stop offset="100%" stop-color="#1E293B" stop-opacity="0"/></linearGradient></defs>
            <rect width="800" height="220" fill="url(#qmNightSky)"/>
            <circle cx="120" cy="36" r="1.6" fill="#fff" opacity="0.9"/><circle cx="240" cy="54" r="1.2" fill="#E0F2FE" opacity="0.85"/>
            <circle cx="380" cy="24" r="1.8" fill="#fff" opacity="0.95"/><circle cx="510" cy="48" r="1.4" fill="#FEF9C3" opacity="0.85"/>
            <circle cx="670" cy="30" r="1.6" fill="#fff" opacity="0.9"/><circle cx="610" cy="68" r="24" fill="#FEF9C3" opacity="0.92"/><circle cx="622" cy="62" r="20" fill="#0B132B"/>
          </svg>`
        : `<svg viewBox="0 0 800 220" preserveAspectRatio="xMidYMin slice" style="width:100%;height:100%;display:block;">
            <defs>
              <linearGradient id="qmSunsetSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E3A8A" stop-opacity="0.88"/><stop offset="42%" stop-color="#F97316" stop-opacity="0.72"/><stop offset="76%" stop-color="#FDE047" stop-opacity="0.45"/><stop offset="100%" stop-color="#FEF3C7" stop-opacity="0"/></linearGradient>
              <radialGradient id="qmSunGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="45%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#F97316" stop-opacity="0"/></radialGradient>
            </defs>
            <rect width="800" height="220" fill="url(#qmSunsetSky)"/>
            <circle cx="400" cy="112" r="64" fill="url(#qmSunGlow)"/><circle cx="400" cy="112" r="24" fill="#FEF9C3" opacity="0.95"/>
            <g class="qmaps-sky-cloud" opacity="0.78"><ellipse cx="190" cy="76" rx="58" ry="16" fill="#FED7AA"/><ellipse cx="228" cy="68" rx="34" ry="14" fill="#FFEDD5"/><ellipse cx="590" cy="84" rx="64" ry="18" fill="#FED7AA"/><ellipse cx="628" cy="76" rx="36" ry="14" fill="#FFF7ED"/></g>
          </svg>`;
      mapContainer.appendChild(dome);
    }

    const op = Math.max(0, Math.min(1, (pitchDeg - 66) / 14));
    dome.style.opacity = op.toFixed(2);
  };

  // =======================================================================
  // 3. HITUNG ARAH AVATAR (BACK / FRONT / LEFT / RIGHT) & SVG R6/R15
  // =======================================================================
  window.getRelativeAvatarView = function (avatarHeadingDeg, cameraBearingDeg) {
    const rel = (((Number(avatarHeadingDeg) || 0) - (Number(cameraBearingDeg) || 0)) % 360 + 360) % 360;
    if (rel >= 315 || rel < 45)  return 'back';
    if (rel >= 45 && rel < 135)  return 'right';
    if (rel >= 135 && rel < 225) return 'front';
    return 'left';
  };

  window.getPlayerRobloxSvg = function (w = 38, h = 48, labelText = 'SAYA', viewDir = 'back', opts = {}) {
    const { lookPitch = 0, jumpHeight = 0, isClimbing = false, isWalking = false, isFollowing = false } = opts;
    const headTiltDeg = Math.max(-24, Math.min(24, lookPitch * 0.65));
    const headYShift = lookPitch > 4 ? -1.4 : (lookPitch < -4 ? 1.2 : 0);
    const shadowScale = Math.max(0.42, 1 - jumpHeight * 0.025);
    const shadowOp = Math.max(0.14, 0.42 - jumpHeight * 0.012);
    const cls = [
      isWalking ? 'qmaps-player-walking' : '',
      jumpHeight > 1 ? 'qmaps-player-jumping' : '',
      isClimbing ? 'qmaps-player-climbing' : ''
    ].filter(Boolean).join(' ');

    const bodyTransform = `translate(0, ${(-jumpHeight).toFixed(1)})`;

    let bodyParts = '';
    if (viewDir === 'back') {
      bodyParts = `
        <rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#020617" stroke-width="1"/>
        <rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/>
        <g class="qmaps-p-torso">
          <rect x="13" y="17" width="22" height="17" rx="2" fill="url(#qmJacketWoven)" stroke="#0F172A" stroke-width="1.2"/>
          <rect x="17" y="19.5" width="14" height="11" rx="2" fill="#1E293B" stroke="#0F172A" stroke-width="0.9"/>
          <rect x="20" y="21.5" width="8" height="2.2" rx="0.8" fill="#38BDF8"/>
          <rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
          <rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
          <g transform="translate(0, ${headYShift}) rotate(${headTiltDeg * 0.25} 24 12)">
            <rect x="15.5" y="4" width="17" height="13.5" rx="2.6" fill="url(#qmPlasticHead)" stroke="#78350F" stroke-width="1"/>
            <rect x="15" y="3.5" width="18" height="11" rx="2.4" fill="#0F172A"/>
          </g>
        </g>
      `;
    } else if (viewDir === 'left' || viewDir === 'right') {
      const flip = viewDir === 'left' ? 'transform="translate(48,0) scale(-1,1)"' : '';
      bodyParts = `
        <g ${flip}>
          <rect class="qmaps-p-leg-l" x="19" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/>
          <rect class="qmaps-p-leg-r" x="22" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#020617" stroke-width="1"/>
          <g class="qmaps-p-torso">
            <rect x="16" y="17" width="15" height="17" rx="2" fill="url(#qmJacketWoven)" stroke="#0F172A" stroke-width="1.2"/>
            <rect x="12.5" y="19.5" width="5" height="10.5" rx="1.4" fill="#1E293B" stroke="#0F172A" stroke-width="0.9"/>
            <rect class="qmaps-p-arm-r" x="20.5" y="18" width="6.2" height="14.5" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
            <g transform="translate(0, ${headYShift}) rotate(${-headTiltDeg * 0.55} 24 12)">
              <rect x="16.5" y="4" width="15" height="13.5" rx="2.6" fill="url(#qmPlasticHead)" stroke="#78350F" stroke-width="1"/>
              <path d="M16 4 H31.5 V9 H23 V12.5 H16 Z" fill="#0F172A"/>
              <circle cx="28" cy="11.2" r="1.2" fill="#0F172A"/>
            </g>
          </g>
        </g>
      `;
    } else {
      bodyParts = `
        <rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#020617" stroke-width="1"/>
        <rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/>
        <g class="qmaps-p-torso">
          <rect x="13" y="17" width="22" height="17" rx="2" fill="url(#qmJacketWoven)" stroke="#0F172A" stroke-width="1.2"/>
          <rect x="21" y="17" width="6" height="17" fill="#38BDF8" opacity="0.38"/>
          <rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
          <rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
          <g transform="translate(0, ${headYShift})">
            <rect x="15.5" y="4" width="17" height="13.5" rx="2.6" fill="url(#qmPlasticHead)" stroke="#78350F" stroke-width="1"/>
            <path d="M15 7 Q24 1 33 7 L33 9 L15 9 Z" fill="#0F172A"/>
            <circle cx="20.5" cy="11" r="1.25" fill="#0F172A"/>
            <circle cx="27.5" cy="11" r="1.25" fill="#0F172A"/>
            <path d="M21 14 Q24 16 27 14" fill="none" stroke="#78350F" stroke-width="1.1" stroke-linecap="round"/>
          </g>
        </g>
      `;
    }

    return `
      <div class="${cls}" style="position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <div style="margin-bottom:1px;font-size:8.5px;font-weight:900;color:${isFollowing ? '#67E8F9' : '#FFFFFF'};text-shadow:0 1px 4px rgba(0,0,0,0.95);white-space:nowrap;">
          ${labelText}
        </div>
        <svg viewBox="0 0 48 56" width="${w}" height="${h}"
             style="width:${w}px;height:${h}px;display:block;overflow:visible;"
             xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="qmPlasticHead" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#FEF08A"/>
              <stop offset="55%" stop-color="#FDE047"/>
              <stop offset="100%" stop-color="#EAB308"/>
            </linearGradient>
            <pattern id="qmJacketWoven" width="4" height="4" patternUnits="userSpaceOnUse">
              <rect width="4" height="4" fill="#0284C7"/>
              <path d="M0 0 L4 4 M4 0 L0 4" stroke="#0369A1" stroke-width="0.6" opacity="0.65"/>
            </pattern>
          </defs>
          <ellipse cx="24" cy="52" rx="${(11 * shadowScale).toFixed(1)}" ry="${(3.6 * shadowScale).toFixed(1)}" fill="#020617" opacity="${shadowOp.toFixed(2)}"/>
          <g transform="${bodyTransform}">${bodyParts}</g>
        </svg>
      </div>
    `;
  };

  // =======================================================================
  // 4. COLLISION & OCCLUSION GEDUNG (TIDAK BISA DITEMBUS)
  // =======================================================================
  window.checkBuildingCollision = function (lng, lat) {
    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    for (let i = 0; i < whList.length; i++) {
      const wh = whList[i];
      if (Math.abs(lng - wh.lng) < WH_HALF_W + 0.000018 && Math.abs(lat - wh.lat) < WH_HALF_H + 0.000018) {
        return { hit: true, type: 'wh', height: 28 };
      }
    }
    return { hit: false, type: null, height: 0 };
  };

  window.isMarkerOccludedByWhBuilding = function (glMap, mLng, mLat) {
    if (!glMap || glMap.getZoom() < 13.5 || glMap.getPitch() < 18) return false;
    const bearingRad = ((glMap.getBearing() || 0) * Math.PI) / 180;
    const lookX = Math.sin(bearingRad), lookY = Math.cos(bearingRad);

    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    for (let i = 0; i < whList.length; i++) {
      const wh = whList[i];
      const dx = mLng - wh.lng, dy = mLat - wh.lat;
      if (Math.abs(dx) > 0.00075 || Math.abs(dy) > 0.00075) continue;
      if (dx * lookX + dy * lookY <= 0.00004) continue;

      const pt = glMap.project([mLng, mLat]);
      const corners = [
        [wh.lng - WH_HALF_W, wh.lat - WH_HALF_H],
        [wh.lng + WH_HALF_W, wh.lat - WH_HALF_H],
        [wh.lng + WH_HALF_W, wh.lat + WH_HALF_H],
        [wh.lng - WH_HALF_W, wh.lat + WH_HALF_H]
      ];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const c of corners) {
        const p = glMap.project(c);
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      }
      const topShiftPx = Math.max(45, (glMap.getZoom() - 13) * 28);
      if (pt.x >= minX - 10 && pt.x <= maxX + 10 && pt.y >= minY - topShiftPx && pt.y <= maxY + 6) return true;
    }
    return false;
  };

  // =======================================================================
  // 5. GHOST MENU TRANSPARAN & CONTROLLER AVATAR ROBLOX (PINDAH KE SINI)
  // =======================================================================
  let activeGhostMenuEl = null;

  const walkState = {
    active: false,
    returningToCar: false,
    followCursor: false,
    carLat: null, carLng: null,
    lat: null, lng: null,
    heading: 0,
    camBearing: 0,
    camPitch: 64,
    lookPitch: 0,
    jumpHeight: 0,
    jumpVel: 0,
    isClimbing: false,
    isWalking: false,
    targetLng: null, targetLat: null,
    lastPointerX: null, lastPointerY: null,
    lastSpriteKey: '',
    keys: {},
    rafId: null, lastTs: 0,
    playerMarker: null, playerEl: null,
    eventsBound: false
  };

  window.__isQmapsWalkActive = () => walkState.active;

  const shortestAngleDelta = (a, b) => ((b - a + 540) % 360) - 180;

  window.closeQmapsGhostMenu = function () {
    if (activeGhostMenuEl) {
      activeGhostMenuEl.remove();
      activeGhostMenuEl = null;
    }
  };

  window.showQmapsGhostMenu = function (anchorEl, items) {
    window.closeQmapsGhostMenu();
    if (!anchorEl) return;
    window.ensureQmapsWalkStyles();
    const menu = document.createElement('div');
    menu.className = 'qmaps-ghost-menu';
    items.forEach(it => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'qmaps-ghost-btn';
      b.textContent = it.label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        window.closeQmapsGhostMenu();
        it.onClick?.();
      });
      menu.appendChild(b);
    });
    anchorEl.style.position = 'relative';
    anchorEl.appendChild(menu);
    activeGhostMenuEl = menu;
  };

  window.setParkedVehicleDoorState = function (isOpen) {
    const ref = window.__getQmapsVehicleRef?.();
    if (!ref || !ref.el || !window.getParkedCarWithDoorSvg) return;
    const st = getAppState();
    const pos = String(st.currentUser?.position || '').trim().toUpperCase();
    const isStandardSr = pos === 'SR-WS' || pos === 'SR-RT' || pos === 'SR-MO';
    ref.el.innerHTML = `<div class="qmaps-veh-node-dot" style="display:none;width:11px;height:11px;border-radius:999px;background:#EF4444;border:2px solid #fff;"></div><div class="qmaps-veh-svg-wrap qmaps-zoom-scalable" style="display:flex;flex-direction:column;align-items:center;"><div class="qmaps-veh-label" style="margin-bottom:2px;font-size:9px;font-weight:900;color:#fff;text-shadow:0 1px 4px #000;white-space:nowrap;">${st.currentUser?.name || st.currentUser?.region || 'REG'}</div><div>${window.getParkedCarWithDoorSvg(50, 58, isOpen, !isStandardSr)}</div></div>`;
    window.__refreshQmapsOcclusion?.();
  };

  window.refreshWalkAvatarSprite = function (force = false) {
    const glMap = window.gojekMap;
    if (!walkState.playerEl || typeof window.getPlayerRobloxSvg !== 'function') return;
    const dir = window.getRelativeAvatarView(walkState.heading, glMap ? glMap.getBearing() : walkState.camBearing);
    const key = `${dir}_${walkState.isWalking ? 1 : 0}_${walkState.isClimbing ? 1 : 0}_${walkState.followCursor ? 1 : 0}_${Math.round(walkState.jumpHeight)}_${Math.round(walkState.lookPitch)}`;
    if (!force && walkState.lastSpriteKey === key) return;
    walkState.lastSpriteKey = key;
    const st = getAppState();
    const existingMenu = walkState.playerEl.querySelector('.qmaps-ghost-menu');
    walkState.playerEl.innerHTML = window.getPlayerRobloxSvg(38, 48, st.currentUser?.name || 'SAYA', dir, {
      lookPitch: walkState.lookPitch,
      jumpHeight: walkState.jumpHeight,
      isClimbing: walkState.isClimbing,
      isWalking: walkState.isWalking,
      isFollowing: walkState.followCursor
    });
    if (existingMenu) walkState.playerEl.appendChild(existingMenu);
  };

  window.triggerAvatarJump = function () {
    if (!walkState.active) return;
    if (walkState.jumpHeight <= 0.5) walkState.jumpVel = 52;
  };

  window.commandWalkBackToCar = function () {
    if (!walkState.active) return;
    const ref = window.__getQmapsVehicleRef?.();
    const carLL = ref?.marker ? ref.marker.getLngLat() : { lng: walkState.carLng, lat: walkState.carLat };
    walkState.returningToCar = true;
    walkState.followCursor = false;
    walkState.targetLng = carLL.lng - 0.000045;
    walkState.targetLat = carLL.lat;
    window.closeQmapsGhostMenu();
  };

  function bindWalkEvents() {
    const glMap = window.gojekMap;
    if (walkState.eventsBound || !glMap) return;
    walkState.eventsBound = true;
    const container = glMap.getCanvasContainer();

    container.addEventListener('dblclick', (e) => {
      if (!walkState.active) return;
      e.preventDefault();
      window.triggerAvatarJump();
    });

    container.addEventListener('pointermove', (e) => {
      if (!walkState.active || !window.gojekMap) return;
      if (walkState.lastPointerX === null) {
        walkState.lastPointerX = e.clientX;
        walkState.lastPointerY = e.clientY;
        return;
      }
      const dxPx = e.clientX - walkState.lastPointerX;
      const dyPx = e.clientY - walkState.lastPointerY;
      walkState.lastPointerX = e.clientX;
      walkState.lastPointerY = e.clientY;

      if (walkState.followCursor && !walkState.returningToCar) {
        const rect = container.getBoundingClientRect();
        const ll = window.gojekMap.unproject([e.clientX - rect.left, e.clientY - rect.top]);
        walkState.targetLng = ll.lng;
        walkState.targetLat = ll.lat;
        walkState.camBearing = (walkState.camBearing + dxPx * 0.14 + 360) % 360;
        walkState.camPitch = Math.max(46, Math.min(82, walkState.camPitch - dyPx * 0.18));
        walkState.lookPitch = Math.max(-22, Math.min(28, walkState.lookPitch - dyPx * 0.25));
      } else if (e.buttons === 1) {
        walkState.camBearing = (walkState.camBearing + dxPx * 0.14 + 360) % 360;
        walkState.camPitch = Math.max(46, Math.min(82, walkState.camPitch - dyPx * 0.18));
        walkState.lookPitch = Math.max(-22, Math.min(28, walkState.lookPitch - dyPx * 0.25));
      }
    });
  }

  function startWalkLoop() {
    if (walkState.rafId) return;
    walkState.lastTs = performance.now();

    const tick = (now) => {
      const glMap = window.gojekMap;
      if (!walkState.active || !glMap) { walkState.rafId = null; return; }
      const dt = Math.min(0.08, (now - walkState.lastTs) / 1000);
      walkState.lastTs = now;

      let moving = false;
      let nextLng = walkState.lng, nextLat = walkState.lat;

      if (walkState.jumpHeight > 0 || walkState.jumpVel > 0) {
        walkState.jumpHeight += walkState.jumpVel * dt;
        walkState.jumpVel -= 145 * dt;
        if (walkState.jumpHeight <= 0) { walkState.jumpHeight = 0; walkState.jumpVel = 0; }
      }

      if ((walkState.returningToCar || walkState.followCursor) && walkState.targetLng !== null && walkState.targetLat !== null) {
        const dx = walkState.targetLng - walkState.lng;
        const dy = walkState.targetLat - walkState.lat;
        const distDeg = Math.hypot(dx, dy);

        if (distDeg > 0.000018) {
          moving = true;
          const desiredH = typeof window.calcBearingDegrees === 'function'
            ? window.calcBearingDegrees(walkState.lat, walkState.lng, walkState.targetLat, walkState.targetLng)
            : (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
          walkState.heading = (walkState.heading + shortestAngleDelta(walkState.heading, desiredH) * Math.min(1, dt * 6.5) + 360) % 360;
          const speedDeg = walkState.returningToCar ? 0.00024 : 0.00018;
          const step = Math.min(distDeg, speedDeg * dt);
          nextLng = walkState.lng + (dx / distDeg) * step;
          nextLat = walkState.lat + (dy / distDeg) * step;
          walkState.camBearing = (walkState.camBearing + shortestAngleDelta(walkState.camBearing, walkState.heading) * Math.min(1, dt * 2.2) + 360) % 360;
        } else if (walkState.returningToCar) {
          window.toggleWalkMode(false);
          return;
        }
      }

      const k = walkState.keys;
      const fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
      const str = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      if (Math.hypot(fwd, str) > 0.1 && !walkState.returningToCar) {
        moving = true;
        const rad = (walkState.camBearing * Math.PI) / 180, spd = 0.00017 * dt;
        const dLng = (Math.sin(rad) * fwd + Math.cos(rad) * str) * spd;
        const dLat = (Math.cos(rad) * fwd - Math.sin(rad) * str) * spd;
        nextLng += dLng; nextLat += dLat;
        walkState.heading = (Math.atan2(dLng, dLat) * 180 / Math.PI + 360) % 360;
      }

      const col = window.checkBuildingCollision(nextLng, nextLat);
      if (col.hit) {
        walkState.isClimbing = true;
        walkState.jumpHeight = Math.min(18, walkState.jumpHeight + 28 * dt);
      } else {
        walkState.isClimbing = false;
        walkState.lng = nextLng;
        walkState.lat = nextLat;
      }

      walkState.isWalking = moving;
      if (walkState.playerMarker) walkState.playerMarker.setLngLat([walkState.lng, walkState.lat]);

      glMap.jumpTo({
        center: [walkState.lng, walkState.lat],
        bearing: walkState.camBearing,
        pitch: walkState.camPitch,
        zoom: 19.0
      });

      window.updateQmapsSkyDome(document.getElementById('mapContainerBox'), walkState.camPitch);
      window.refreshWalkAvatarSprite(false);
      window.__refreshQmapsOcclusion?.();

      walkState.rafId = requestAnimationFrame(tick);
    };
    walkState.rafId = requestAnimationFrame(tick);
  }

  window.toggleWalkMode = function (forceState) {
    const glMap = window.gojekMap;
    if (!glMap) return;
    window.ensureQmapsWalkStyles();
    bindWalkEvents();
    const st = getAppState();
    const next = typeof forceState === 'boolean' ? forceState : !walkState.active;

    if (next) {
      if (window.__QMAPS_HELI_STATE__?.active) window.toggleHelicopterPilotMode?.(false);
      const ref = window.__getQmapsVehicleRef?.();
      const carLL = ref?.marker ? ref.marker.getLngLat() : { lng: st.lng || 114.672451, lat: st.lat || -3.410722 };
      walkState.carLat = carLL.lat; walkState.carLng = carLL.lng;
      walkState.lat = carLL.lat; walkState.lng = carLL.lng - 0.000055;
      walkState.heading = glMap.getBearing() || 0;
      walkState.camBearing = walkState.heading;
      walkState.camPitch = 64;
      walkState.lookPitch = 0;
      walkState.jumpHeight = 0; walkState.jumpVel = 0;
      walkState.isClimbing = false; walkState.isWalking = false;
      walkState.returningToCar = false; walkState.followCursor = false;
      walkState.targetLng = null; walkState.targetLat = null;
      walkState.lastPointerX = null; walkState.lastPointerY = null;
      walkState.active = true;
      window.__setQmapsFollowDeviceMode?.(false);

      window.setParkedVehicleDoorState(true);

      if (!walkState.playerEl) {
        walkState.playerEl = document.createElement('div');
        walkState.playerEl.style.cssText = 'cursor:pointer;';
        walkState.playerEl.addEventListener('click', (e) => {
          e.stopPropagation();
          window.showQmapsGhostMenu(walkState.playerEl, [
            { label: walkState.followCursor ? '⏸ Berhenti Ikuti' : '🎯 Ikuti Kursor', onClick: () => { walkState.followCursor = !walkState.followCursor; if (!walkState.followCursor) { walkState.targetLng = null; walkState.targetLat = null; } window.refreshWalkAvatarSprite(true); } },
            { label: '🦘 Lompat', onClick: () => window.triggerAvatarJump() },
            { label: '🚗 Masuk Mobil', onClick: () => window.commandWalkBackToCar() }
          ]);
        });
        walkState.playerEl.addEventListener('dblclick', (e) => { e.stopPropagation(); window.triggerAvatarJump(); });
      }
      window.refreshWalkAvatarSprite(true);

      if (!walkState.playerMarker) {
        walkState.playerMarker = new window.maplibregl.Marker({ element: walkState.playerEl, anchor: 'bottom' }).setLngLat([walkState.lng, walkState.lat]).addTo(glMap);
      } else {
        walkState.playerMarker.setLngLat([walkState.lng, walkState.lat]);
      }
      startWalkLoop();
    } else {
      walkState.active = false;
      walkState.followCursor = false;
      walkState.returningToCar = false;
      walkState.targetLng = null; walkState.targetLat = null;
      walkState.isClimbing = false; walkState.isWalking = false;
      walkState.keys = {};
      window.closeQmapsGhostMenu();
      if (walkState.rafId) { cancelAnimationFrame(walkState.rafId); walkState.rafId = null; }
      if (walkState.playerMarker) { walkState.playerMarker.remove(); walkState.playerMarker = null; }
      window.setParkedVehicleDoorState(false);
      window.updateQmapsSkyDome(document.getElementById('mapContainerBox'), 0);
      window.__setQmapsFollowDeviceMode?.(true);
      glMap.easeTo({ center: [walkState.carLng || st.lng, walkState.carLat || st.lat], zoom: 17.5, pitch: 60, duration: 600 });
    }
  };

  window.addEventListener('keydown', (e) => {
    if (!walkState.active) return;
    walkState.keys[e.code] = true;
    if (e.code === 'Space') window.triggerAvatarJump();
  });
  window.addEventListener('keyup', (e) => { if (walkState.active) walkState.keys[e.code] = false; });

  // =======================================================================
  // 6. SVG PINTU MOBIL, KRU ROBLOX & KENDARAAN 3D
  // =======================================================================
  window.getParkedCarWithDoorSvg = function (w = 50, h = 58, isDoorOpen = false, isPolice = true) {
    const bodyColor = isPolice ? '#1E293B' : '#F1F5F9';
    const roofColor = isPolice ? '#F8FAFC' : '#E2E8F0';
    return `
      <svg class="${isDoorOpen ? 'qmaps-car-door-open' : ''}" viewBox="0 0 110 120" width="${w}" height="${h}"
           style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 6px 6px rgba(2,6,23,0.45));"
           xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.34"/>
        <rect class="qmaps-car-door-left" x="15" y="46" width="9" height="28" rx="3" fill="${roofColor}" stroke="#0F172A" stroke-width="2"/>
        <path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="${roofColor}" stroke="#1E293B" stroke-width="2"/>
        ${isPolice ? `<rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/><rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/><rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/>` : ''}
        <path d="M30 29 Q55 22 80 29 L82 48 Q55 44 28 48 Z" fill="#0284C7" stroke="#0F172A" stroke-width="1.4"/>
        <path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="${bodyColor}"/>
        <text x="55" y="75" text-anchor="middle" fill="${isPolice ? '#F8FAFC' : '#0369A1'}" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5">${isPolice ? 'POLICE' : 'ESSE'}</text>
      </svg>
    `;
  };

  window.getWhPlazaCrewSvg = function () {
    return `
      <svg viewBox="0 0 84 48" width="76" height="44" style="width:76px;height:44px;display:block;overflow:visible;filter:drop-shadow(0 3px 3px rgba(2,6,23,0.4));" xmlns="http://www.w3.org/2000/svg">
        <g class="qmaps-staff-walk"><ellipse cx="16" cy="43" rx="5.5" ry="2" fill="#020617" opacity="0.32"/><rect x="12.5" y="33" width="3.2" height="9" rx="0.6" fill="#334155"/><rect x="16.3" y="33" width="3.2" height="9" rx="0.6" fill="#334155"/><rect x="11" y="22.5" width="10" height="10.8" rx="1.1" fill="#0284C7" stroke="#0C4A6E" stroke-width="0.8"/><rect x="12.4" y="14.5" width="7.2" height="7.2" rx="1.1" fill="#FDE68A" stroke="#78350F" stroke-width="0.7"/></g>
        <rect x="60" y="21" width="17" height="23" rx="1.4" fill="#1E293B" stroke="#0F172A" stroke-width="1"/><rect x="63" y="24" width="11" height="8.5" rx="0.7" fill="#FEF08A"/><rect x="57" y="18.5" width="23" height="3.5" rx="0.7" fill="#0284C7"/>
        <g class="qmaps-security-patrol"><ellipse cx="40" cy="43.5" rx="7.2" ry="2.4" fill="#020617" opacity="0.38"/><rect x="35" y="33" width="4.2" height="10" rx="0.7" fill="#0F172A"/><rect x="40.8" y="33" width="4.2" height="10" rx="0.7" fill="#0F172A"/><rect x="33.5" y="21" width="13" height="12.2" rx="1.3" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.9"/><rect x="40.5" y="24.2" width="2.8" height="2.8" rx="0.5" fill="#FACC15"/><rect x="33.5" y="31.2" width="13" height="2" fill="#0F172A"/><rect x="29.4" y="21.5" width="3.8" height="9.4" rx="0.8" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.7"/><rect x="46.8" y="21.5" width="3.8" height="9.4" rx="0.8" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.7" class="qmaps-guard-arm"/><rect x="35" y="11.5" width="10" height="9.2" rx="1.3" fill="#FDE68A" stroke="#78350F" stroke-width="0.8"/><circle cx="38" cy="15.5" r="1" fill="#0F172A"/><circle cx="42" cy="15.5" r="1" fill="#0F172A"/><path d="M37.8 18.2 Q40 19.6 42.2 18.2" fill="none" stroke="#78350F" stroke-width="0.9" stroke-linecap="round"/><rect x="33.5" y="8" width="13" height="4" rx="0.9" fill="#0F172A"/><rect x="32.2" y="11" width="15.6" height="1.6" rx="0.6" fill="#1E3A8A"/><circle cx="40" cy="9.9" r="1.1" fill="#FACC15"/></g>
      </svg>
    `;
  };

  window.getGoCarVan3DSvg = (w = 50, h = 58) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 6px 6px rgba(2,6,23,0.42));" xmlns="http://www.w3.org/2000/svg"><ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.32"/><rect x="21" y="72" width="13" height="22" rx="5" fill="#0F172A"/><rect x="76" y="72" width="13" height="22" rx="5" fill="#0F172A"/><path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F1F5F9" stroke="#64748B" stroke-width="2"/><path d="M30 27 Q55 21 80 27 L82 48 Q55 44 28 48 Z" fill="#0284C7" stroke="#0F172A" stroke-width="1.5"/><text x="55" y="60" text-anchor="middle" fill="#0369A1" font-family="system-ui,sans-serif" font-weight="900" font-size="9.5">ESSE</text><rect x="23" y="62" width="16" height="8" rx="3.5" fill="#EF4444"/><rect x="71" y="62" width="16" height="8" rx="3.5" fill="#EF4444"/></svg>`;
  window.getPoliceCar3DSvg = (w = 48, h = 56) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 6px 6px rgba(2,6,23,0.42));" xmlns="http://www.w3.org/2000/svg"><ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.34"/><path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F8FAFC" stroke="#1E293B" stroke-width="2"/><rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/><rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/><rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/><path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="#1E293B"/><text x="55" y="76" text-anchor="middle" fill="#F8FAFC" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5">POLICE</text></svg>`;
  window.getGoRideMotor3DSvg = (w = 40, h = 48) => `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 6px 5px rgba(2,6,23,0.4));" xmlns="http://www.w3.org/2000/svg"><ellipse cx="46" cy="92" rx="20" ry="10" fill="#020617" opacity="0.32"/><rect x="39" y="62" width="14" height="28" rx="6" fill="#0F172A"/><path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#0284C7" stroke="#082F49" stroke-width="1.8"/><circle cx="46" cy="34" r="15" fill="#38BDF8" stroke="#0C4A6E" stroke-width="2"/></svg>`;
  window.getRedMotor3DSvg = (w = 32, h = 38) => `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><circle cx="46" cy="34" r="15" fill="#EF4444" stroke="#7F1D1D" stroke-width="2"/><path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.8"/></svg>`;
  window.getRedVan3DSvg = (w = 36, h = 42) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg"><path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="2"/><text x="55" y="72" text-anchor="middle" fill="#FEE2E2" font-family="system-ui,sans-serif" font-weight="900" font-size="14">OFF</text></svg>`;

  // =======================================================================
  // 7. GEOMETRI, BADGE KPP, PARKIR AMAN & GEOJSON GEDUNG 3D
  // =======================================================================
  window.qmapsRectPoly = (lng, lat, halfW, halfH) => [[[lng - halfW, lat - halfH], [lng + halfW, lat - halfH], [lng + halfW, lat + halfH], [lng - halfW, lat + halfH], [lng - halfW, lat - halfH]]];

  window.getFastSideOffsetCoord = function (lng, lat, seedStr = '', stepDeg = 0.00016) {
    let hash = 0; const s = String(seedStr || '');
    for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
    const angle = ((Math.abs(hash) % 4) * 90 + 45) * (Math.PI / 180);
    return { lng: lng + Math.cos(angle) * stepDeg, lat: lat + Math.sin(angle) * stepDeg };
  };

  window.resolveSafeParkingCoord = function (lng, lat, seedStr = '', slotIndex = -1) {
    for (const wh of (window.QMAPS_WAREHOUSE_LOCATIONS || [])) {
      if (Math.abs(lng - wh.lng) < 0.00026 && Math.abs(lat - wh.lat) < 0.00022) {
        let hash = 0; const s = String(seedStr || 'CAR');
        for (let k = 0; k < s.length; k++) hash = ((hash << 5) - hash) + s.charCodeAt(k);
        const idx = slotIndex >= 0 ? slotIndex : (Math.abs(hash) % 5);
        const offsets = [-0.00018, -0.00009, 0.00009, 0.00018, 0.0000];
        return { lng: wh.lng + offsets[idx % offsets.length], lat: wh.lat - 0.00027, isParked: true, whCode: wh.code };
      }
    }
    return { lng, lat, isParked: false, whCode: null };
  };

  window.resolveNonOverlappingCoord = function (lng, lat, seedStr, occupied) {
    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [], hpList = window.QMAPS_HELIPAD_LOCATIONS || [];
    const isFree = (cLng, cLat) => {
      for (const w of whList) if (Math.hypot(cLng - w.lng, cLat - w.lat) < 0.00050) return false;
      for (const h of hpList) if (Math.hypot(cLng - h.lng, cLat - h.lat) < 0.00042) return false;
      for (const o of occupied) if (Math.hypot(cLng - o.lng, cLat - o.lat) < 0.00018) return false;
      return true;
    };
    const cand = window.getFastSideOffsetCoord(lng, lat, seedStr, 0.00014);
    if (isFree(cand.lng, cand.lat)) return cand;
    const angles = [0, 60, 120, 180, 240, 300, 30, 90, 150, 210, 270, 330];
    for (const r of [0.00026, 0.00040, 0.00058]) {
      for (const deg of angles) {
        const rad = (deg * Math.PI) / 180;
        const cLng = lng + Math.cos(rad) * r, cLat = lat + Math.sin(rad) * r;
        if (isFree(cLng, cLat)) return { lng: cLng, lat: cLat };
      }
    }
    return cand;
  };

  window.ensureKppPlanBadgeImage = function (glMap) {
    if (!glMap || glMap.hasImage('kpp-plan-badge')) return;
    const canvas = document.createElement('canvas'); canvas.width = 96; canvas.height = 42;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#064E3B'; ctx.fillRect(45, 30, 6, 12);
    ctx.fillStyle = '#059669'; ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(4, 3, 88, 28, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('KPP', 48, 17.5);
    const imgData = ctx.getImageData(0, 0, 96, 42);
    glMap.addImage('kpp-plan-badge', { width: 96, height: 42, data: new Uint8Array(imgData.data.buffer) });
  };

  window.resolveOutletPalette = function (o) {
    const isKpp = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
    const isTarget = Boolean(window.state?.selectedTargetOutletId && String(window.state.selectedTargetOutletId) === String(o.id));
    if (isTarget) return { isKpp, isTarget: true, dot: '#0284C7', wall: '#F0F9FF', roof1: '#0369A1', roof2: '#0284C7', roof3: '#38BDF8', wallH: 10 };
    if (isKpp || o.status === 'Sukses') return { isKpp, isTarget: false, dot: '#10B981', wall: '#F8FAFC', roof1: '#047857', roof2: '#059669', roof3: '#34D399', wallH: 8.5 };
    if (o.status === 'Pending') return { isKpp, isTarget: false, dot: '#F59E0B', wall: '#FFFBEB', roof1: '#B45309', roof2: '#D97706', roof3: '#FBBF24', wallH: 7.5 };
    return { isKpp, isTarget: false, dot: '#EF4444', wall: '#FFFFFF', roof1: '#991B1B', roof2: '#DC2626', roof3: '#F87171', wallH: 7 };
  };

  window.buildWh3DBuildingsGeoJson = function () {
    const features = [], rp = window.qmapsRectPoly;
    window.QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const lng = wh.lng, lat = wh.lat, props = { code: wh.code, name: wh.name, lat, lng };
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, 0.00024, 0.00019) }, properties: { ...props, color: '#E2E8F0', base: 0, height: 0.7 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat - 0.00027, 0.00025, 0.00009) }, properties: { ...props, color: '#475569', base: 0, height: 0.35 } });
      [-0.000135, -0.000045, 0.000045, 0.000135].forEach(dx => features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng + dx, lat - 0.00027, 0.000005, 0.000075) }, properties: { ...props, color: '#FFFFFF', base: 0.35, height: 0.48 } }));
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W, WH_HALF_H) }, properties: { ...props, color: '#F8FAFC', base: 0.7, height: 8 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W + 0.000005, WH_HALF_H + 0.000005) }, properties: { ...props, color: '#0284C7', base: 8, height: 10.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W - 0.000005, WH_HALF_H - 0.000005) }, properties: { ...props, color: '#F1F5F9', base: 10.5, height: 18 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W, WH_HALF_H) }, properties: { ...props, color: '#38BDF8', base: 18, height: 20.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W - 0.00001, WH_HALF_H - 0.00001) }, properties: { ...props, color: '#E2E8F0', base: 20.5, height: 28 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W, WH_HALF_H) }, properties: { ...props, color: '#0F172A', base: 28, height: 30.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, 0.00006, 0.00005) }, properties: { ...props, color: '#334155', base: 30.5, height: 35 } });
    });
    return { type: 'FeatureCollection', features };
  };

  window.buildWhPointsGeoJson = () => ({
    type: 'FeatureCollection',
    features: window.QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [wh.lng, wh.lat] }, properties: { code: wh.code, name: wh.name, label: `${wh.code} • WH`, lat: wh.lat, lng: wh.lng } }))
  });

  window.buildOutletsPointGeoJson = function (outlets, subFilter = 'ALL') {
    const features = [], whList = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    (outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      const pal = window.resolveOutletPalette(o);
      if (subFilter === 'KPP' && !pal.isKpp) return;
      if (subFilter === 'NON_KPP' && pal.isKpp) return;
      const rawLng = Number(o.lng), rawLat = Number(o.lat);
      let side = window.getFastSideOffsetCoord(rawLng, rawLat, o.id, 0.00014);
      for (const w of whList) if (Math.hypot(side.lng - w.lng, side.lat - w.lat) < 0.00046) { side = { lng: w.lng - 0.00054, lat: w.lat + 0.00024 }; break; }
      const idStr = String(o.id || '').trim(), nameStr = String(o.name || o.company || '-').trim();
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [side.lng, side.lat] }, properties: { id: idStr, name: nameStr, labelText: nameStr !== idStr ? `${idStr}\n${nameStr}` : idStr, reg: String(o.reg || '-'), status: String(o.status || '-'), color: pal.dot, isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0, lat: rawLat, lng: rawLng } });
    });
    return { type: 'FeatureCollection', features };
  };

  window.buildOutlets3DBuildingsGeoJson = function (glMap, outlets, subFilter = 'ALL') {
    const features = [];
    if (!glMap || glMap.getZoom() < 13.8) return { type: 'FeatureCollection', features };
    const bounds = glMap.getBounds();
    const padLng = Math.max(0.004, (bounds.getEast() - bounds.getWest()) * 0.18), padLat = Math.max(0.004, (bounds.getNorth() - bounds.getSouth()) * 0.18);
    const minLng = bounds.getWest() - padLng, maxLng = bounds.getEast() + padLng, minLat = bounds.getSouth() - padLat, maxLat = bounds.getNorth() + padLat;
    const occupied = [], rp = window.qmapsRectPoly;
    for (let i = 0; i < (outlets || []).length; i++) {
      if (occupied.length >= 180) break;
      const o = outlets[i];
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) continue;
      const rawLng = Number(o.lng), rawLat = Number(o.lat);
      if (rawLng < minLng || rawLng > maxLng || rawLat < minLat || rawLat > maxLat) continue;
      const pal = window.resolveOutletPalette(o);
      if (subFilter === 'KPP' && !pal.isKpp) continue;
      if (subFilter === 'NON_KPP' && pal.isKpp) continue;
      const pos = window.resolveNonOverlappingCoord(rawLng, rawLat, o.id, occupied); occupied.push(pos);
      const baseH = pal.wallH;
      const bp = { id: String(o.id || '').trim(), name: String(o.name || o.company || '-').trim(), reg: String(o.reg || '-'), status: String(o.status || '-'), isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0, lat: rawLat, lng: rawLng };
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000042, 0.000034) }, properties: { ...bp, color: pal.wall, base: 0, height: baseH } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000054, 0.000044) }, properties: { ...bp, color: pal.roof1, base: baseH, height: baseH + 1.4 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000036, 0.000028) }, properties: { ...bp, color: pal.roof2, base: baseH + 1.4, height: baseH + 3.0 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000020, 0.000014) }, properties: { ...bp, color: pal.roof3, base: baseH + 3.0, height: baseH + 4.2 } });
    }
    return { type: 'FeatureCollection', features };
  };
})();