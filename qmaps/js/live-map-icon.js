// =========================================================================
// QMAPS MODULE: 3D ICONS, 3D VEHICLE, CUSTOM WH (BJM/BTL/HLS),
//               AUTO-AVOID ROAD/WATER & ASTEROID SIGNAL
// File: qmaps/js/live-map-icon.js
// =========================================================================
(function () {
  window.__QMAPS_ICONS_LOADED__ = true;
  window.QMAPS_WAREHOUSE_LOCATIONS = [
    // Digeser sedikit ke barat-daya agar gerbang & pagar bersih dari Jl. A. Yani
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410490, lng: 114.671990, faceEast: true,  floors: 3, hw: 0.00014, hh: 0.00012 },
    // Bersih dari Jl. Pelajau Indah (barat)
    { code: 'BTL', name: 'Batulicin_Wh',   label: 'WH BATULICIN',   lat: -3.415696, lng: 115.978340, faceEast: false, floors: 1, hw: 0.00022, hh: 0.00019 },
    // Gedung di barat, parkiran memanjang ke timur sampai tepi Jl. Surapati
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384220, faceEast: true,  floors: 2, hw: 0.00014, hh: 0.00013 }
  ];
  const WH_HALF_W = 0.00014, WH_HALF_H = 0.00012, LOT_WEST = 0.00020, LOT_EAST = 0.00036, LOT_NS = 0.00022;
  // BJM WH diputar 33° ke kiri (berlawanan jarum jam = -33°) agar sejajar Jl. A. Yani
  const BJM_ROT_DEG = -33;
  // BTL WH diputar 77° ke kanan (searah jarum jam)
  const BTL_ROT_DEG = 77;
  window.QMAPS_WH_HALF_W = WH_HALF_W; window.QMAPS_WH_HALF_H = WH_HALF_H;
  const getAppState = () => window.state || (typeof state !== 'undefined' ? state : {});

  window.ensureQmapsIconStyles = () => {
    if (document.getElementById('qmaps-icon-style')) return;
    const s = document.createElement('style'); s.id = 'qmaps-icon-style';
    s.textContent = `
      #mapContainerBox,#gojekLiveMap,#gojekLiveMap .maplibregl-canvas-container,#gojekLiveMap .maplibregl-canvas{overflow:hidden!important;max-width:100%!important;box-sizing:border-box!important}
      #gojekLiveMap{width:100%!important;height:100%!important}
      .qmaps-zoom-scalable{transform:scale(var(--qmaps-zoom-scale,1));transform-origin:center center;will-change:transform;transition:transform .08s linear}
      .qmaps-crew-scalable{transform:scale(var(--qmaps-crew-scale,1));transform-origin:bottom center;will-change:transform;transition:transform .08s linear}
      .qmaps-occluded{opacity:0!important;pointer-events:none!important}.qmaps-marker-vis{transition:opacity .14s ease-out}
      #gojekLiveMap.qmaps-zoom-far .qmaps-wh-staff-detail,#gojekLiveMap.qmaps-zoom-far .qmaps-veh-svg-wrap,#gojekLiveMap.qmaps-zoom-far .qmaps-sr-svg-wrap{display:none!important}
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-node-dot,#gojekLiveMap.qmaps-zoom-far .qmaps-sr-node-dot{display:block!important}
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-veh-label,#gojekLiveMap.qmaps-zoom-very-far .qmaps-sr-label{display:none!important}
      @keyframes qmapsSecurityPatrol{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(8px)}}
      @keyframes qmapsGuardWave{0%,100%{transform:rotate(0)}50%{transform:rotate(-28deg)}}
      @keyframes qmapsStaffWalk{0%,100%{transform:translateX(0)}50%{transform:translateX(10px)}}
      .qmaps-security-patrol{animation:qmapsSecurityPatrol 6.4s ease-in-out infinite}.qmaps-guard-arm{animation:qmapsGuardWave 2.2s ease-in-out infinite;transform-origin:22px 24px}.qmaps-staff-walk{animation:qmapsStaffWalk 5.2s ease-in-out infinite}`;
    document.head.appendChild(s);
  };

  window.ensureQmapsWalkStyles = () => {
    if (document.getElementById('qmaps-walk-style')) return;
    const s = document.createElement('style'); s.id = 'qmaps-walk-style';
    s.textContent = `
      @keyframes qmapsR6LegL{0%,49%{transform:rotate(-26deg)}50%,100%{transform:rotate(26deg)}}@keyframes qmapsR6LegR{0%,49%{transform:rotate(26deg)}50%,100%{transform:rotate(-26deg)}}
      @keyframes qmapsR6TorsoBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.8px)}}@keyframes qmapsR6ClimbL{0%,100%{transform:translateY(-3px) rotate(-135deg)}50%{transform:translateY(2px) rotate(-85deg)}}
      @keyframes qmapsR6ClimbR{0%,100%{transform:translateY(2px) rotate(-85deg)}50%{transform:translateY(-3px) rotate(-135deg)}}@keyframes qmapsCloudDrift{from{transform:translateX(-18px)}to{transform:translateX(18px)}}
      .qmaps-car-door-left{transform-origin:22px 46px;transition:transform .45s cubic-bezier(.22,1,.36,1)}.qmaps-car-door-open .qmaps-car-door-left{transform:rotate(-58deg)}
      .qmaps-player-walking .qmaps-p-torso{animation:qmapsR6TorsoBob .34s steps(2,end) infinite}.qmaps-player-walking .qmaps-p-leg-l{animation:qmapsR6LegL .34s linear infinite;transform-origin:20px 33px}
      .qmaps-player-walking .qmaps-p-leg-r{animation:qmapsR6LegR .34s linear infinite;transform-origin:28px 33px}.qmaps-player-walking .qmaps-p-arm-l{animation:qmapsR6LegR .34s linear infinite;transform-origin:12px 19px}
      .qmaps-player-walking .qmaps-p-arm-r{animation:qmapsR6LegL .34s linear infinite;transform-origin:36px 19px}.qmaps-player-jumping .qmaps-p-arm-l{transform:rotate(-140deg);transform-origin:12px 19px}
      .qmaps-player-jumping .qmaps-p-arm-r{transform:rotate(140deg);transform-origin:36px 19px}.qmaps-player-jumping .qmaps-p-leg-l{transform:rotate(-14deg);transform-origin:20px 33px}.qmaps-player-jumping .qmaps-p-leg-r{transform:rotate(18deg);transform-origin:28px 33px}
      .qmaps-player-climbing .qmaps-p-arm-l{animation:qmapsR6ClimbL .32s linear infinite;transform-origin:12px 19px}.qmaps-player-climbing .qmaps-p-arm-r{animation:qmapsR6ClimbR .32s linear infinite;transform-origin:36px 19px}
      .qmaps-player-climbing .qmaps-p-leg-l{animation:qmapsR6LegL .32s linear infinite;transform-origin:20px 33px}.qmaps-player-climbing .qmaps-p-leg-r{animation:qmapsR6LegR .32s linear infinite;transform-origin:28px 33px}
      .qmaps-ghost-menu{position:absolute;left:50%;bottom:calc(100% + 12px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px;z-index:999;pointer-events:auto;white-space:nowrap}
      .qmaps-ghost-btn{background:rgba(15,23,42,.92);border:1.5px solid #38BDF8;border-radius:999px;padding:5px 12px;font:900 11px system-ui,sans-serif;color:#fff;box-shadow:0 6px 16px rgba(0,0,0,.55);cursor:pointer;transition:.12s}.qmaps-ghost-btn:hover{background:#0284C7;transform:scale(1.06)}
      #qmapsSkyDome{position:absolute;left:0;right:0;top:0;height:28%;pointer-events:none;z-index:4;opacity:0;transition:opacity .18s linear;overflow:hidden;-webkit-mask-image:linear-gradient(to bottom,#000 55%,transparent 100%);mask-image:linear-gradient(to bottom,#000 55%,transparent 100%)}
      .qmaps-sky-cloud{animation:qmapsCloudDrift 14s ease-in-out infinite alternate}
      #qmapsWhInteriorOverlay{position:absolute;inset:0;z-index:80;overflow:hidden;background:radial-gradient(circle at 50% 45%,#1E293B,#0F172A 72%,#020617);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;font-family:system-ui,sans-serif;user-select:none}
      .qm-int-floor-btn{padding:5px 11px;border-radius:8px;border:1px solid rgba(255,255,255,.22);background:rgba(15,23,42,.85);color:#CBD5E1;font:800 10.5px system-ui;cursor:pointer}.qm-int-floor-btn.active{background:#0284C7;color:#fff;border-color:#7DD3FC}
      .qm-int-room{position:absolute;border:2px solid #475569;border-radius:6px;overflow:hidden}.qm-int-room-label{position:absolute;top:6px;left:8px;padding:2px 7px;border-radius:6px;background:rgba(15,23,42,.82);color:#F8FAFC;font:900 9px system-ui;z-index:2;pointer-events:none}
      .qm-int-stair{position:absolute;cursor:pointer;border-radius:6px;background:repeating-linear-gradient(0deg,#94A3B8 0 6px,#475569 6px 10px);border:2px solid #FACC15;display:flex;align-items:center;justify-content:center;text-align:center}
      .qm-int-door{position:absolute;bottom:-2px;left:50%;transform:translateX(-50%);width:120px;height:22px;background:#0284C7;border:2px solid #7DD3FC;border-radius:6px 6px 0 0;color:#fff;font:900 9px system-ui;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:5}`;
    document.head.appendChild(s);
  };

  window.updateQmapsSkyDome = (box, pitch) => {
    if (!box) return; let d = document.getElementById('qmapsSkyDome'), h = new Date().getHours(), night = h >= 19 || h < 5;
    if (!d) {
      d = document.createElement('div'); d.id = 'qmapsSkyDome';
      d.innerHTML = night
        ? `<svg viewBox="0 0 800 220" preserveAspectRatio="xMidYMin slice" style="width:100%;height:100%;display:block"><defs><linearGradient id="qmN" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#020617" stop-opacity=".98"/><stop offset="58%" stop-color="#0F172A" stop-opacity=".82"/><stop offset="100%" stop-color="#1E293B" stop-opacity="0"/></linearGradient></defs><rect width="800" height="220" fill="url(#qmN)"/><circle cx="120" cy="36" r="1.6" fill="#fff"/><circle cx="240" cy="54" r="1.2" fill="#E0F2FE"/><circle cx="380" cy="24" r="1.8" fill="#fff"/><circle cx="670" cy="30" r="1.6" fill="#fff"/><circle cx="610" cy="68" r="24" fill="#FEF9C3"/><circle cx="622" cy="62" r="20" fill="#0B132B"/></svg>`
        : `<svg viewBox="0 0 800 220" preserveAspectRatio="xMidYMin slice" style="width:100%;height:100%;display:block"><defs><linearGradient id="qmS" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E3A8A" stop-opacity=".88"/><stop offset="42%" stop-color="#F97316" stop-opacity=".72"/><stop offset="100%" stop-color="#FEF3C7" stop-opacity="0"/></linearGradient></defs><rect width="800" height="220" fill="url(#qmS)"/><circle cx="400" cy="112" r="26" fill="#FEF9C3" opacity=".95"/><g class="qmaps-sky-cloud" opacity=".78"><ellipse cx="190" cy="76" rx="58" ry="16" fill="#FED7AA"/><ellipse cx="590" cy="84" rx="64" ry="18" fill="#FED7AA"/></g></svg>`;
      box.appendChild(d);
    }
    d.style.opacity = Math.max(0, Math.min(1, (pitch - 62) / 14)).toFixed(2);
  };

  window.getRelativeAvatarView = (h, b) => { const r = (((Number(h) || 0) - (Number(b) || 0)) % 360 + 360) % 360; return (r >= 315 || r < 45) ? 'back' : (r < 135 ? 'right' : (r < 225 ? 'front' : 'left')); };

  window.getPlayerRobloxSvg = (w = 38, h = 48, lbl = 'SAYA', dir = 'back', o = {}) => {
    const jh = o.jumpHeight || 0, sc = Math.max(0.42, 1 - jh * 0.025), so = Math.max(0.14, 0.42 - jh * 0.012);
    const cls = [o.isWalking ? 'qmaps-player-walking' : '', jh > 1 ? 'qmaps-player-jumping' : '', o.isClimbing ? 'qmaps-player-climbing' : ''].filter(Boolean).join(' ');
    const body = dir === 'back'
      ? `<rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#020617"/><rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617"/><g class="qmaps-p-torso"><rect x="13" y="17" width="22" height="17" rx="2" fill="url(#qmJ)" stroke="#0F172A"/><rect x="17" y="19.5" width="14" height="11" rx="2" fill="#1E293B"/><rect x="20" y="21.5" width="8" height="2.2" rx=".8" fill="#38BDF8"/><rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A"/><rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A"/><rect x="15.5" y="4" width="17" height="13.5" rx="2.6" fill="url(#qmH)" stroke="#78350F"/><rect x="15" y="3.5" width="18" height="11" rx="2.4" fill="#0F172A"/></g>`
      : (dir === 'left' || dir === 'right')
        ? `<g ${dir === 'left' ? 'transform="translate(48,0) scale(-1,1)"' : ''}><rect class="qmaps-p-leg-l" x="19" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A"/><rect class="qmaps-p-leg-r" x="22" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B"/><g class="qmaps-p-torso"><rect x="16" y="17" width="15" height="17" rx="2" fill="url(#qmJ)" stroke="#0F172A"/><rect x="12.5" y="19.5" width="5" height="10.5" rx="1.4" fill="#1E293B"/><rect class="qmaps-p-arm-r" x="20.5" y="18" width="6.2" height="14.5" rx="1.6" fill="#0369A1"/><rect x="16.5" y="4" width="15" height="13.5" rx="2.6" fill="url(#qmH)" stroke="#78350F"/><path d="M16 4H31.5V9H23V12.5H16Z" fill="#0F172A"/><circle cx="28" cy="11.2" r="1.2" fill="#0F172A"/></g></g>`
        : `<rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B"/><rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A"/><g class="qmaps-p-torso"><rect x="13" y="17" width="22" height="17" rx="2" fill="url(#qmJ)" stroke="#0F172A"/><rect x="21" y="17" width="6" height="17" fill="#38BDF8" opacity=".38"/><rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1"/><rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1"/><rect x="15.5" y="4" width="17" height="13.5" rx="2.6" fill="url(#qmH)" stroke="#78350F"/><path d="M15 7Q24 1 33 7L33 9H15Z" fill="#0F172A"/><circle cx="20.5" cy="11" r="1.25" fill="#0F172A"/><circle cx="27.5" cy="11" r="1.25" fill="#0F172A"/><path d="M21 14Q24 16 27 14" fill="none" stroke="#78350F" stroke-width="1.1"/></g>`;
    return `<div class="${cls}" style="position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer"><div class="qmaps-veh-label" style="margin-bottom:1px;font:900 8.5px system-ui;color:${o.isFollowing ? '#67E8F9' : '#fff'};text-shadow:0 1px 4px rgba(0,0,0,.95);white-space:nowrap">${lbl}</div><svg viewBox="0 0 48 56" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible"><defs><linearGradient id="qmH" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#EAB308"/></linearGradient><pattern id="qmJ" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#0284C7"/><path d="M0 0L4 4M4 0L0 4" stroke="#0369A1" stroke-width=".6" opacity=".65"/></pattern></defs><ellipse cx="24" cy="52" rx="${(11 * sc).toFixed(1)}" ry="${(3.6 * sc).toFixed(1)}" fill="#020617" opacity="${so.toFixed(2)}"/><g transform="translate(0,${(-jh).toFixed(1)})">${body}</g></svg></div>`;
  };

  window.checkBuildingCollision = (lng, lat) => {
    for (const w of window.QMAPS_WAREHOUSE_LOCATIONS) {
      const hw = w.hw || WH_HALF_W, hh = w.hh || WH_HALF_H, fl = w.floors || 3;
      if (Math.abs(lng - w.lng) < hw + 0.000018 && Math.abs(lat - w.lat) < hh + 0.000018) return { hit: true, type: 'wh', code: w.code, height: fl * 9 };
    }
    return { hit: false, type: null, code: null, height: 0 };
  };
  const getNearestWhTo = (lng, lat, max = 0.00075) => { let b = null, m = Infinity; for (const w of window.QMAPS_WAREHOUSE_LOCATIONS) { const d = Math.hypot(lng - w.lng, lat - w.lat); if (d < m && d <= max) { m = d; b = w; } } return b; };

  window.isMarkerOccludedByWhBuilding = (glMap, mLng, mLat) => {
    if (!glMap || glMap.getZoom() < 13.5 || glMap.getPitch() < 22) return false;
    const rad = ((glMap.getBearing() || 0) * Math.PI) / 180, lx = Math.sin(rad), ly = Math.cos(rad);
    for (const wh of window.QMAPS_WAREHOUSE_LOCATIONS) {
      const hw = wh.hw || WH_HALF_W, hh = wh.hh || WH_HALF_H;
      if (wh.faceEast ? (mLng >= wh.lng + hw - 0.00001 && mLng <= wh.lng + 0.00050 && Math.abs(mLat - wh.lat) <= LOT_NS) : (Math.abs(mLng - wh.lng) <= 0.00038 && Math.abs(mLat - wh.lat) <= 0.00038)) continue;
      const dx = mLng - wh.lng, dy = mLat - wh.lat;
      if (Math.abs(dx) > 0.00085 || Math.abs(dy) > 0.00085 || dx * lx + dy * ly <= 0.00018) continue;
      const pt = glMap.project([mLng, mLat]), cs = [[wh.lng - hw, wh.lat - hh], [wh.lng + hw, wh.lat - hh], [wh.lng + hw, wh.lat + hh], [wh.lng - hw, wh.lat + hh]];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of cs) { const p = glMap.project(c); if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
      if (pt.x >= x0 && pt.x <= x1 && pt.y >= y0 - Math.max(24, (glMap.getZoom() - 13) * (wh.floors === 1 ? 8 : 16)) && pt.y <= y1) return true;
    }
    return false;
  };

  window.isMarkerAboveHorizon = (glMap, mLng, mLat) => {
    if (!glMap) return false; const z = glMap.getZoom(), pitch = glMap.getPitch();
    if (z >= 13.5) { const c = glMap.getCenter(), maxD = z >= 16 ? 0.012 : 0.035; if (Math.abs(mLat - c.lat) > maxD || Math.abs(mLng - c.lng) > maxD) return true; }
    if (pitch < 58) return false;
    return glMap.project([mLng, mLat]).y < (glMap.getContainer()?.clientHeight || 600) * (pitch >= 72 ? 0.36 : 0.28);
  };

  const intSt = { open: false, whCode: 'BJM', floor: 1, x: 390, y: 408, dir: 'back', isWalking: false, targetX: null, targetY: null, keys: {}, rafId: null, lastTs: 0, avatarEl: null };
  const getMaxFloors = (code) => window.QMAPS_WAREHOUSE_LOCATIONS.find(w => w.code === code)?.floors || 3;
  const floorHtml = (f, maxF) => f === 1
    ? `<div class="qm-int-room" style="left:16px;top:16px;width:460px;height:310px;background:#334155"><div class="qm-int-room-label">📦 GUDANG ROKOK</div>${[56,136,216].map((t,ri)=>`<div style="position:absolute;left:24px;top:${t}px;width:300px;height:44px;background:#78350F;border:2px solid #451A03;border-radius:4px;display:flex;align-items:center;gap:6px;padding:0 6px">${[0,1,2,3,4,5].map(ci=>`<div style="flex:1;height:32px;background:${(ri+ci)%2?'#B45309':'#D97706'};border:1px solid #FEF08A;border-radius:2px;display:flex;align-items:center;justify-content:center;font:900 6.5px system-ui;color:#FEF9C3">BOX</div>`).join('')}</div>`).join('')}<div style="position:absolute;right:34px;bottom:24px;width:54px;height:66px;background:#FACC15;border:2px solid #854D0E;border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;font:900 7px system-ui;color:#422006">🚜<span>FORKLIFT</span></div></div><div class="qm-int-room" style="right:16px;top:16px;width:230px;height:310px;background:#E2E8F0"><div class="qm-int-room-label">🗂️ ADMIN</div><div style="position:absolute;left:22px;top:62px;width:110px;height:48px;background:#CBD5E1;border:2px solid #475569;border-radius:4px;display:flex;align-items:center;justify-content:center;font:800 7.5px system-ui">🖨️ FAKTUR & ARSIP</div></div><div style="position:absolute;left:16px;right:${maxF>1?'126px':'16px'};bottom:14px;height:106px;background:#CBD5E1;border:2px solid #64748B;border-radius:6px"><div style="position:absolute;left:14px;top:10px;padding:2px 8px;border-radius:6px;background:rgba(15,23,42,.82);color:#fff;font:900 8.5px system-ui">🏢 LOBI (LT 1)</div><div class="qm-int-door" onclick="window.closeWhBuildingInterior()">🚪 KELUAR</div></div>${maxF>1?`<div class="qm-int-stair" onclick="window.switchWhFloor(2)" style="right:16px;bottom:14px;width:96px;height:106px"><div style="background:rgba(15,23,42,.9);color:#FDE047;padding:4px 7px;border-radius:6px;font:900 8.5px system-ui;border:1px solid #FACC15">⬆ NAIK<br>LT 2</div></div>`:''}`
    : f === 2
      ? `<div class="qm-int-room" style="left:16px;top:16px;width:390px;height:330px;background:#E0F2FE"><div class="qm-int-room-label">💼 RUANG SALES</div>${[[24,96],[190,96],[24,206],[190,206]].map(([l,t],i)=>`<div style="position:absolute;left:${l}px;top:${t}px;width:136px;height:66px;background:#fff;border:2px solid #0284C7;border-radius:6px;display:flex;align-items:center;justify-content:center;font:900 8px system-ui;color:#0369A1">SR-${i+1}</div>`).join('')}</div><div class="qm-int-room" style="right:16px;top:16px;width:402px;height:330px;background:#F1F5F9"><div class="qm-int-room-label">🤝 MEETING</div><div style="position:absolute;left:50%;top:116px;transform:translateX(-50%);width:236px;height:124px;background:#78350F;border:3px solid #451A03;border-radius:16px;display:flex;align-items:center;justify-content:center;color:#FDE68A;font:900 9px system-ui">MEJA MEETING</div></div><div class="qm-int-stair" onclick="window.switchWhFloor(1)" style="right:${maxF>=3?'124px':'16px'};bottom:14px;width:96px;height:86px"><div style="background:rgba(15,23,42,.9);color:#38BDF8;padding:4px 7px;border-radius:6px;font:900 8.5px system-ui;border:1px solid #38BDF8">⬇ LT 1</div></div>${maxF>=3?`<div class="qm-int-stair" onclick="window.switchWhFloor(3)" style="right:16px;bottom:14px;width:96px;height:86px"><div style="background:rgba(15,23,42,.9);color:#FDE047;padding:4px 7px;border-radius:6px;font:900 8.5px system-ui;border:1px solid #FACC15">⬆ LT 3</div></div>`:''}`
      : `<div class="qm-int-room" style="left:16px;top:16px;right:16px;height:330px;background:linear-gradient(135deg,#1E293B,#334155);border-color:#FACC15"><div class="qm-int-room-label" style="color:#FDE047">👑 AREA MANAGER — ${getAppState().currentUser?.name || 'AREA MANAGER'}</div><div style="position:absolute;left:50%;top:118px;transform:translateX(-50%);width:220px;height:82px;background:#78350F;border:2.5px solid #FACC15;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#FEF08A;font:900 8.5px system-ui">💻 MEJA EKSEKUTIF</div><div style="position:absolute;right:42px;top:128px;width:146px;height:112px;background:#020617;border:2px solid #38BDF8;border-radius:8px;padding:8px;color:#38BDF8;font:800 7.5px system-ui"><div>📡 WALL KPI</div><div>• WH: ${intSt.whCode}</div><div>• LT: 3/3</div></div></div><div class="qm-int-stair" onclick="window.switchWhFloor(2)" style="right:16px;bottom:14px;width:96px;height:86px"><div style="background:rgba(15,23,42,.9);color:#38BDF8;padding:4px 7px;border-radius:6px;font:900 8.5px system-ui;border:1px solid #38BDF8">⬇ LT 2</div></div>`;

  const renderIntStage = () => {
    const stg = document.getElementById('qmapsWhInteriorStage'); if (!stg) return;
    stg.innerHTML = floorHtml(intSt.floor, getMaxFloors(intSt.whCode));
    const av = document.createElement('div'); av.style.cssText = 'position:absolute;width:36px;height:46px;margin:-42px 0 0 -18px;z-index:20;pointer-events:none';
    av.innerHTML = window.getPlayerRobloxSvg(34, 42, getAppState().currentUser?.name || 'SAYA', intSt.dir, { isWalking: intSt.isWalking });
    av.style.left = `${intSt.x}px`; av.style.top = `${intSt.y}px`; stg.appendChild(av); intSt.avatarEl = av;
    document.querySelectorAll('.qm-int-floor-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.floor) === intSt.floor));
  };
  const startIntLoop = () => {
    if (intSt.rafId) return; intSt.lastTs = performance.now(); let ld = intSt.dir;
    const tick = (now) => {
      if (!intSt.open) { intSt.rafId = null; return; }
      const dt = Math.min(0.05, (now - intSt.lastTs) / 1000); intSt.lastTs = now; const k = intSt.keys;
      let vx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), vy = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0), mv = false;
      if (vx || vy) { intSt.targetX = intSt.targetY = null; const l = Math.hypot(vx, vy) || 1; intSt.x += vx / l * 175 * dt; intSt.y += vy / l * 175 * dt; mv = true; }
      else if (intSt.targetX !== null) { const dx = intSt.targetX - intSt.x, dy = intSt.targetY - intSt.y, d = Math.hypot(dx, dy); if (d > 6) { vx = dx / d; vy = dy / d; intSt.x += vx * Math.min(d, 175 * dt); intSt.y += vy * Math.min(d, 175 * dt); mv = true; } else intSt.targetX = intSt.targetY = null; }
      intSt.x = Math.max(32, Math.min(808, intSt.x)); intSt.y = Math.max(46, Math.min(436, intSt.y)); intSt.isWalking = mv;
      if (mv) intSt.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'front' : 'back');
      if (intSt.avatarEl) {
        if (ld !== intSt.dir) { ld = intSt.dir; intSt.avatarEl.innerHTML = window.getPlayerRobloxSvg(34, 42, getAppState().currentUser?.name || 'SAYA', intSt.dir, { isWalking: mv }); }
        intSt.avatarEl.firstElementChild?.classList.toggle('qmaps-player-walking', mv); intSt.avatarEl.style.left = `${intSt.x}px`; intSt.avatarEl.style.top = `${intSt.y}px`;
      }
      intSt.rafId = requestAnimationFrame(tick);
    };
    intSt.rafId = requestAnimationFrame(tick);
  };
  window.switchWhFloor = (f) => { const mx = getMaxFloors(intSt.whCode); intSt.floor = Math.max(1, Math.min(mx, Number(f) || 1)); intSt.targetX = intSt.targetY = null; intSt.x = 690; intSt.y = 395; renderIntStage(); };
  window.openWhBuildingInterior = (whCode = 'BJM') => {
    window.ensureQmapsWalkStyles(); window.closeQmapsGhostMenu();
    const maxF = getMaxFloors(whCode);
    Object.assign(intSt, { whCode, floor: 1, x: 390, y: 408, dir: 'back', targetX: null, targetY: null, keys: {}, open: true });
    const box = document.getElementById('mapContainerBox') || document.body;
    let ov = document.getElementById('qmapsWhInteriorOverlay'); if (!ov) { ov = document.createElement('div'); ov.id = 'qmapsWhInteriorOverlay'; box.appendChild(ov); }
    const wh = window.QMAPS_WAREHOUSE_LOCATIONS.find(w => w.code === whCode);
    const btns = Array.from({ length: maxF }, (_, i) => `<button class="qm-int-floor-btn" data-floor="${i+1}" onclick="window.switchWhFloor(${i+1})">LT ${i+1}</button>`).join('');
    ov.innerHTML = `<div style="width:100%;max-width:840px;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap"><div style="color:#F8FAFC;font:900 12px system-ui">🏢 ${wh ? wh.label : 'WH ' + whCode} — ${maxF} LANTAI</div><div style="display:flex;gap:6px">${btns}<button onclick="window.closeWhBuildingInterior()" style="padding:5px 11px;border-radius:8px;border:none;background:#DC2626;color:#fff;font:900 10.5px system-ui;cursor:pointer">🚪 Keluar</button></div></div><div style="width:100%;max-width:840px;overflow:auto;border-radius:12px;border:2px solid #38BDF8"><div id="qmapsWhInteriorStage" style="position:relative;width:840px;height:460px;background:#1E293B;cursor:pointer"></div></div>`;
    document.getElementById('qmapsWhInteriorStage').onclick = (e) => { if (e.target.closest('.qm-int-stair') || e.target.closest('.qm-int-door')) return; const r = e.currentTarget.getBoundingClientRect(); intSt.targetX = e.clientX - r.left; intSt.targetY = e.clientY - r.top; };
    renderIntStage(); startIntLoop();
  };
  window.closeWhBuildingInterior = () => { intSt.open = false; intSt.keys = {}; if (intSt.rafId) { cancelAnimationFrame(intSt.rafId); intSt.rafId = null; } document.getElementById('qmapsWhInteriorOverlay')?.remove(); intSt.avatarEl = null; };

  let activeGhostMenuEl = null;
  const ws = { active: false, returningToCar: false, carLat: null, carLng: null, lat: null, lng: null, heading: 0, camBearing: 0, camPitch: 62, camZoom: 19, jumpHeight: 0, jumpVel: 0, isGrounded: true, isClimbing: false, isWalking: false, targetLng: null, targetLat: null, isDraggingCam: false, lastPointerX: 0, lastPointerY: 0, lastViewDir: '', keys: {}, rafId: null, lastTs: 0, playerMarker: null, playerEl: null, avatarBodyWrap: null, shadowEl: null, eventsBound: false };
  window.__isQmapsWalkActive = () => ws.active;
  const sad = (a, b) => ((b - a + 540) % 360) - 180;
  window.closeQmapsGhostMenu = () => { activeGhostMenuEl?.remove(); activeGhostMenuEl = null; };
  window.showQmapsGhostMenu = (el, items) => {
    window.closeQmapsGhostMenu(); if (!el) return; window.ensureQmapsWalkStyles();
    const m = document.createElement('div'); m.className = 'qmaps-ghost-menu';
    items.forEach(it => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'qmaps-ghost-btn'; b.textContent = it.label;
      b.onclick = (e) => { e.stopPropagation(); window.closeQmapsGhostMenu(); it.onClick?.(); };
      m.appendChild(b);
    });
    el.appendChild(m); activeGhostMenuEl = m;
  };
  window.setParkedVehicleDoorState = () => { window.__refreshQmapsOcclusion?.(); };

  window.refreshWalkAvatarSprite = (force = false) => {
    const gl = window.gojekMap; if (!ws.playerEl) return;
    const dir = window.getRelativeAvatarView(ws.heading, gl ? gl.getBearing() : ws.camBearing);
    if (force || ws.lastViewDir !== dir) {
      ws.lastViewDir = dir; const em = ws.playerEl.querySelector('.qmaps-ghost-menu');
      ws.playerEl.innerHTML = `<div class="qmaps-veh-node-dot" style="display:none;width:10px;height:10px;border-radius:999px;background:#0284C7;border:2px solid #fff"></div><div class="qmaps-veh-svg-wrap qmaps-zoom-scalable">${window.getPlayerRobloxSvg(38, 48, getAppState().currentUser?.name || 'SAYA', dir)}</div>`;
      if (em) ws.playerEl.appendChild(em); ws.avatarBodyWrap = ws.playerEl.querySelector('svg > g'); ws.shadowEl = ws.playerEl.querySelector('svg > ellipse');
    }
    const r = ws.playerEl.querySelector('.qmaps-veh-svg-wrap > div');
    if (r) { r.classList.toggle('qmaps-player-walking', ws.isWalking); r.classList.toggle('qmaps-player-jumping', !ws.isGrounded && !ws.isClimbing); r.classList.toggle('qmaps-player-climbing', ws.isClimbing); }
    ws.avatarBodyWrap?.setAttribute('transform', `translate(0,${(-ws.jumpHeight).toFixed(1)})`);
    if (ws.shadowEl) { const s = Math.max(0.45, 1 - ws.jumpHeight * 0.022); ws.shadowEl.setAttribute('rx', (11 * s).toFixed(1)); ws.shadowEl.setAttribute('ry', (3.6 * s).toFixed(1)); ws.shadowEl.setAttribute('opacity', Math.max(0.14, 0.4 - ws.jumpHeight * 0.01).toFixed(2)); }
  };
  window.triggerAvatarJump = () => { if (ws.active && ws.isGrounded) { ws.isGrounded = false; ws.jumpVel = 58; } };
  window.commandWalkBackToCar = () => { if (!ws.active) return; const ref = window.__getQmapsVehicleRef?.(), ll = ref?.marker ? ref.marker.getLngLat() : { lng: ws.carLng, lat: ws.carLat }; ws.returningToCar = true; ws.targetLng = ll.lng + 0.000035; ws.targetLat = ll.lat; window.closeQmapsGhostMenu(); };

  function bindWalkEvents() {
    const gl = window.gojekMap; if (ws.eventsBound || !gl) return; ws.eventsBound = true; const c = gl.getCanvasContainer();
    c.addEventListener('contextmenu', e => { if (ws.active) e.preventDefault(); });
    c.addEventListener('pointerdown', e => { if (ws.active && !intSt.open && (e.button === 2 || e.button === 1)) { ws.isDraggingCam = true; ws.lastPointerX = e.clientX; ws.lastPointerY = e.clientY; c.setPointerCapture?.(e.pointerId); } });
    window.addEventListener('pointermove', e => { if (!ws.active || !ws.isDraggingCam || intSt.open) return; ws.camBearing = (ws.camBearing + (e.clientX - ws.lastPointerX) * 0.22 + 360) % 360; ws.camPitch = Math.max(38, Math.min(84, ws.camPitch - (e.clientY - ws.lastPointerY) * 0.22)); ws.lastPointerX = e.clientX; ws.lastPointerY = e.clientY; });
    window.addEventListener('pointerup', () => { ws.isDraggingCam = false; });
    c.addEventListener('wheel', e => { if (!ws.active || intSt.open) return; e.preventDefault(); e.stopPropagation(); ws.camZoom = Math.max(15.5, Math.min(21.5, ws.camZoom + (e.deltaY > 0 ? -0.35 : 0.35))); }, { passive: false });
    gl.on('click', e => { if (!ws.active || ws.returningToCar || intSt.open || e.originalEvent?.target?.closest?.('.qmaps-ghost-menu')) return; ws.targetLng = e.lngLat.lng; ws.targetLat = e.lngLat.lat; });
    c.addEventListener('dblclick', e => { if (ws.active && !intSt.open) { e.preventDefault(); window.triggerAvatarJump(); } });
  }
  function startWalkLoop() {
    if (ws.rafId) return; ws.lastTs = performance.now();
    const tick = (now) => {
      const gl = window.gojekMap; if (!ws.active || !gl) { ws.rafId = null; return; }
      if (intSt.open) { ws.rafId = requestAnimationFrame(tick); return; }
      const dt = Math.min(0.05, (now - ws.lastTs) / 1000); ws.lastTs = now; const k = ws.keys;
      const yaw = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0); if (yaw) ws.camBearing = (ws.camBearing + yaw * 95 * dt + 360) % 360;
      const pit = (k.KeyR ? 1 : 0) - (k.KeyF ? 1 : 0); if (pit) ws.camPitch = Math.max(38, Math.min(84, ws.camPitch + pit * 42 * dt));
      const fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), str = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      let mv = false, ml = 0, ma = 0, spd = 0.00019;
      if (fwd || str) { ws.returningToCar = false; ws.targetLng = ws.targetLat = null; mv = true; const l = Math.hypot(fwd, str) || 1, r = ws.camBearing * Math.PI / 180; ml = (Math.sin(r) * fwd / l + Math.cos(r) * str / l) * spd * dt; ma = (Math.cos(r) * fwd / l - Math.sin(r) * str / l) * spd * dt; }
      else if (ws.targetLng !== null) { const dx = ws.targetLng - ws.lng, dy = ws.targetLat - ws.lat, d = Math.hypot(dx, dy); if (d > 0.000016) { mv = true; const stp = Math.min(d, (ws.returningToCar ? 0.00024 : spd) * dt); ml = dx / d * stp; ma = dy / d * stp; } else { ws.targetLng = ws.targetLat = null; if (ws.returningToCar) { window.toggleWalkMode(false); return; } } }
      if (mv) { const dh = (Math.atan2(ml, ma) * 180 / Math.PI + 360) % 360; ws.heading = (ws.heading + sad(ws.heading, dh) * Math.min(1, dt * 12) + 360) % 360; }
      let hit = false; if (mv) { if (!window.checkBuildingCollision(ws.lng + ml, ws.lat).hit) ws.lng += ml; else hit = true; if (!window.checkBuildingCollision(ws.lng, ws.lat + ma).hit) ws.lat += ma; else hit = true; }
      if (hit && (k.Space || ws.jumpHeight > 0)) { ws.isClimbing = true; ws.isGrounded = false; ws.jumpVel = 0; ws.jumpHeight = Math.min(18, ws.jumpHeight + 30 * dt); }
      else { ws.isClimbing = false; if (!ws.isGrounded || ws.jumpHeight > 0 || ws.jumpVel > 0) { ws.jumpHeight += ws.jumpVel * dt; ws.jumpVel -= 165 * dt; if (ws.jumpHeight <= 0) { ws.jumpHeight = ws.jumpVel = 0; ws.isGrounded = true; } } }
      ws.isWalking = mv; ws.playerMarker?.setLngLat([ws.lng, ws.lat]);
      gl.jumpTo({ center: [ws.lng, ws.lat], bearing: ws.camBearing, pitch: ws.camPitch, zoom: ws.camZoom });
      window.updateQmapsSkyDome(document.getElementById('mapContainerBox'), ws.camPitch);
      window.refreshWalkAvatarSprite(false); window.__refreshQmapsOcclusion?.(); ws.rafId = requestAnimationFrame(tick);
    };
    ws.rafId = requestAnimationFrame(tick);
  }
  window.toggleWalkMode = (f) => {
    const gl = window.gojekMap; if (!gl) return; window.ensureQmapsWalkStyles(); bindWalkEvents();
    const st = getAppState(), nx = typeof f === 'boolean' ? f : !ws.active;
    if (nx) {
      if (window.__QMAPS_HELI_STATE__?.active) window.toggleHelicopterPilotMode?.(false);
      const ref = window.__getQmapsVehicleRef?.(), ll = ref?.marker ? ref.marker.getLngLat() : { lng: st.lng || 114.67227, lat: st.lat || -3.410490 };
      const east = Math.abs(ll.lat - -3.410490) < 0.0005 && Math.abs(ll.lng - 114.671990) < 0.0006;
      Object.assign(ws, { carLat: ll.lat, carLng: ll.lng, lat: ll.lat, lng: east ? ll.lng + 0.000045 : ll.lng - 0.000055, heading: gl.getBearing() || 0, camBearing: gl.getBearing() || 0, camPitch: 62, camZoom: Math.max(17.5, Math.min(20.5, gl.getZoom() || 19)), jumpHeight: 0, jumpVel: 0, isGrounded: true, isClimbing: false, isWalking: false, returningToCar: false, targetLng: null, targetLat: null, isDraggingCam: false, lastViewDir: '', active: true });
      window.__setQmapsFollowDeviceMode?.(false);
      if (!ws.playerEl) {
        ws.playerEl = document.createElement('div'); ws.playerEl.style.cssText = 'cursor:pointer';
        ws.playerEl.onclick = e => { e.stopPropagation(); const n = getNearestWhTo(ws.lng, ws.lat, 0.00075), items = []; if (n) items.push({ label: `🏢 Buka Pintu & Masuk ${n.code}`, onClick: () => window.openWhBuildingInterior(n.code) }); items.push({ label: '🦘 Lompat', onClick: () => window.triggerAvatarJump() }, { label: '🚗 Masuk Mobil', onClick: () => window.commandWalkBackToCar() }); window.showQmapsGhostMenu(ws.playerEl, items); };
        ws.playerEl.ondblclick = e => { e.stopPropagation(); window.triggerAvatarJump(); };
      }
      window.refreshWalkAvatarSprite(true);
      if (!ws.playerMarker) ws.playerMarker = new window.maplibregl.Marker({ element: ws.playerEl, anchor: 'bottom' }).setLngLat([ws.lng, ws.lat]).addTo(gl); else ws.playerMarker.setLngLat([ws.lng, ws.lat]);
      startWalkLoop();
    } else {
      window.closeWhBuildingInterior(); Object.assign(ws, { active: false, returningToCar: false, targetLng: null, targetLat: null, isClimbing: false, isWalking: false, isDraggingCam: false, isGrounded: true, jumpHeight: 0, jumpVel: 0, keys: {} });
      window.closeQmapsGhostMenu(); if (ws.rafId) { cancelAnimationFrame(ws.rafId); ws.rafId = null; } ws.playerMarker?.remove(); ws.playerMarker = null;
      window.updateQmapsSkyDome(document.getElementById('mapContainerBox'), 0); window.__setQmapsFollowDeviceMode?.(true);
      gl.easeTo({ center: [ws.carLng || st.lng, ws.carLat || st.lat], zoom: 17.5, pitch: 60, duration: 600 });
    }
  };
  window.addEventListener('keydown', e => { if (intSt.open) { if (/^Arrow/.test(e.code)) e.preventDefault(); intSt.keys[e.code] = true; return; } if (!ws.active) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); ws.keys[e.code] = true; if (e.code === 'Space') window.triggerAvatarJump(); });
  window.addEventListener('keyup', e => { if (intSt.open) intSt.keys[e.code] = false; if (ws.active) ws.keys[e.code] = false; });

  window.getPoliceCar3DSvg = (w = 48, h = 56) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible"><ellipse cx="55" cy="64" rx="28" ry="48" fill="#020617" opacity=".38"/><rect x="24" y="26" width="8" height="18" rx="3" fill="#020617"/><rect x="78" y="26" width="8" height="18" rx="3" fill="#020617"/><rect x="24" y="76" width="8" height="18" rx="3" fill="#020617"/><rect x="78" y="76" width="8" height="18" rx="3" fill="#020617"/><rect x="29" y="14" width="52" height="92" rx="14" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/><rect x="33" y="18" width="44" height="22" rx="9" fill="#F8FAFC"/><rect x="33" y="84" width="44" height="18" rx="8" fill="#F8FAFC"/><rect x="34" y="36" width="42" height="15" rx="4" fill="#0284C7"/><rect x="36" y="72" width="38" height="12" rx="4" fill="#0369A1"/><rect x="35" y="49" width="40" height="25" rx="5" fill="#F8FAFC"/><rect x="37" y="57" width="36" height="8" rx="3.5" fill="#0F172A"/><rect x="39" y="58.5" width="14" height="5" rx="2" fill="#EF4444"/><rect x="57" y="58.5" width="14" height="5" rx="2" fill="#2563EB"/><text x="55" y="96" text-anchor="middle" fill="#0F172A" font-family="system-ui" font-weight="900" font-size="8.5">POLICE</text></svg>`;
  window.getGoCarVan3DSvg = (w = 50, h = 58) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;overflow:visible"><ellipse cx="55" cy="64" rx="29" ry="49" fill="#020617" opacity=".35"/><rect x="28" y="13" width="54" height="94" rx="12" fill="#F1F5F9" stroke="#64748B" stroke-width="2.2"/><rect x="33" y="26" width="44" height="15" rx="4" fill="#0284C7"/><rect x="34" y="46" width="42" height="52" rx="6" fill="#fff"/><text x="55" y="76" text-anchor="middle" fill="#0369A1" font-family="system-ui" font-weight="900" font-size="11">ESSE</text></svg>`;
  window.getWhPlazaCrewSvg = () => `<svg viewBox="0 0 84 48" width="76" height="44" style="width:76px;height:44px;display:block;overflow:visible"><g class="qmaps-staff-walk"><ellipse cx="16" cy="43" rx="5.5" ry="2" fill="#020617" opacity=".32"/><rect x="12.5" y="33" width="3.2" height="9" fill="#334155"/><rect x="16.3" y="33" width="3.2" height="9" fill="#334155"/><rect x="11" y="22.5" width="10" height="10.8" rx="1.1" fill="#0284C7"/><rect x="12.4" y="14.5" width="7.2" height="7.2" rx="1.1" fill="#FDE68A"/></g><rect x="60" y="21" width="17" height="23" rx="1.4" fill="#1E293B"/><rect x="63" y="24" width="11" height="8.5" rx=".7" fill="#FEF08A"/><rect x="57" y="18.5" width="23" height="3.5" rx=".7" fill="#0284C7"/><g class="qmaps-security-patrol"><ellipse cx="40" cy="43.5" rx="7.2" ry="2.4" fill="#020617" opacity=".38"/><rect x="35" y="33" width="4.2" height="10" fill="#0F172A"/><rect x="40.8" y="33" width="4.2" height="10" fill="#0F172A"/><rect x="33.5" y="21" width="13" height="12.2" rx="1.3" fill="#1E3A8A"/><rect x="40.5" y="24.2" width="2.8" height="2.8" rx=".5" fill="#FACC15"/><rect x="29.4" y="21.5" width="3.8" height="9.4" fill="#1E3A8A"/><rect x="46.8" y="21.5" width="3.8" height="9.4" fill="#1E3A8A" class="qmaps-guard-arm"/><rect x="35" y="11.5" width="10" height="9.2" rx="1.3" fill="#FDE68A"/><rect x="33.5" y="8" width="13" height="4" rx=".9" fill="#0F172A"/><circle cx="40" cy="9.9" r="1.1" fill="#FACC15"/></g></svg>`;
  window.getGoRideMotor3DSvg = (w = 40, h = 48) => `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block"><ellipse cx="46" cy="92" rx="18" ry="8" fill="#020617" opacity=".3"/><path d="M30 58Q46 46 62 58L58 80H34Z" fill="#0284C7"/><circle cx="46" cy="34" r="15" fill="#38BDF8"/></svg>`;
  window.getRedMotor3DSvg = (w = 32, h = 38) => `<svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block"><circle cx="46" cy="34" r="15" fill="#EF4444"/><path d="M30 58Q46 46 62 58L58 80H34Z" fill="#DC2626"/></svg>`;
  window.getRedVan3DSvg = (w = 36, h = 42) => `<svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block"><rect x="28" y="14" width="54" height="92" rx="12" fill="#DC2626" stroke="#7F1D1D" stroke-width="2"/><text x="55" y="66" text-anchor="middle" fill="#FEE2E2" font-family="system-ui" font-weight="900" font-size="14">OFF</text></svg>`;

  window.qmapsRectPoly = (x, y, hw, hh) => [[[x - hw, y - hh], [x + hw, y - hh], [x + hw, y + hh], [x - hw, y + hh], [x - hw, y - hh]]];
  window.getFastSideOffsetCoord = (lng, lat, s = '', step = 0.00016) => { let h = 0; for (let i = 0; i < String(s).length; i++) h = ((h << 5) - h) + String(s).charCodeAt(i); const a = ((Math.abs(h) % 4) * 90 + 45) * Math.PI / 180; return { lng: lng + Math.cos(a) * step, lat: lat + Math.sin(a) * step }; };
  window.resolveSafeParkingCoord = (lng, lat, seed = '', slot = -1) => {
    for (const wh of window.QMAPS_WAREHOUSE_LOCATIONS) {
      const inLot = wh.faceEast
        ? (lng >= wh.lng - LOT_WEST && lng <= wh.lng + 0.00050 && Math.abs(lat - wh.lat) <= LOT_NS + 0.00010)
        : (Math.abs(lng - wh.lng) < 0.00032 && Math.abs(lat - wh.lat) < 0.00036);
      if (!inLot) continue; let h = 0; for (let k = 0; k < String(seed).length; k++) h = ((h << 5) - h) + String(seed).charCodeAt(k);
      const i = slot >= 0 ? slot : (Math.abs(h) % 5);
      if (wh.code === 'BJM') {
        const rad = (BJM_ROT_DEG * Math.PI) / 180;
        const dx = [0.000215, 0.000215, 0.000215, 0.000315, 0.000315][i];
        const dy = [-0.000140, -0.000050, 0.000040, -0.000140, -0.000050][i];
        return { lng: wh.lng + dx * Math.cos(rad) + dy * Math.sin(rad), lat: wh.lat - dx * Math.sin(rad) + dy * Math.cos(rad), isParked: true, whCode: 'BJM' };
      }
      if (wh.code === 'HLS') return { lng: wh.lng + [0.00020, 0.00026, 0.00032, 0.00038, 0.00043][i], lat: wh.lat - 0.00013, isParked: true, whCode: 'HLS' };
      const rad = (BTL_ROT_DEG * Math.PI) / 180, dx = [-0.00002, 0.00005, 0.00012, 0.00002, 0.00009][i], dy = -[0.00012, 0.00012, 0.00012, 0.00017, 0.00017][i];
      return { lng: wh.lng + dx * Math.cos(rad) + dy * Math.sin(rad), lat: wh.lat - dx * Math.sin(rad) + dy * Math.cos(rad), isParked: true, whCode: 'BTL' };
    }
    return { lng, lat, isParked: false, whCode: null };
  };

  window.ensureKppPlanBadgeImage = (gl) => {
    if (!gl || gl.hasImage('kpp-plan-badge')) return;
    const c = document.createElement('canvas'); c.width = 96; c.height = 42; const ctx = c.getContext('2d');
    ctx.fillStyle = '#064E3B'; ctx.fillRect(45, 30, 6, 12); ctx.fillStyle = '#059669'; ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(4, 3, 88, 28, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 18px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('KPP', 48, 17.5);
    gl.addImage('kpp-plan-badge', { width: 96, height: 42, data: new Uint8Array(ctx.getImageData(0, 0, 96, 42).data.buffer) });
  };
  window.resolveOutletPalette = (o) => {
    const k = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
    if (window.state?.selectedTargetOutletId && String(window.state.selectedTargetOutletId) === String(o.id)) return { isKpp: k, isTarget: true, dot: '#0284C7', wall: '#F0F9FF', roof1: '#0369A1', roof2: '#0284C7', roof3: '#38BDF8', wallH: 10 };
    if (k || o.status === 'Sukses') return { isKpp: k, isTarget: false, dot: '#10B981', wall: '#F8FAFC', roof1: '#047857', roof2: '#059669', roof3: '#34D399', wallH: 8.5 };
    if (o.status === 'Pending') return { isKpp: k, isTarget: false, dot: '#F59E0B', wall: '#FFFBEB', roof1: '#B45309', roof2: '#D97706', roof3: '#FBBF24', wallH: 7.5 };
    return { isKpp: k, isTarget: false, dot: '#EF4444', wall: '#fff', roof1: '#991B1B', roof2: '#DC2626', roof3: '#F87171', wallH: 7 };
  };

  function makeRotAdder(f, lng, lat, deg) {
    const rad = (deg * Math.PI) / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad);
    const rotPt = (x, y) => {
      const dx = x - lng, dy = y - lat;
      return [lng + dx * cosA + dy * sinA, lat - dx * sinA + dy * cosA];
    };
    return (x, y, hw, hh, color, base, height, props) => {
      const p1 = rotPt(x - hw, y - hh), p2 = rotPt(x + hw, y - hh), p3 = rotPt(x + hw, y + hh), p4 = rotPt(x - hw, y + hh);
      f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[p1, p2, p3, p4, p1]] }, properties: { ...props, color, base, height } });
    };
  }

  function addEastFenceWalls(add, lng, lat, lwWest, lwEast, lns, p, ft = 0.000010, gh = 0.000075, wallH = 3.2, capH = 4.0) {
    const mx = lng + (lwEast - lwWest) / 2, hw = (lwEast + lwWest) / 2, wH = (lns - gh) / 2;
    add(mx, lat + lns, hw, ft, '#CBD5E1', 0.45, wallH, p); add(mx, lat + lns, hw, ft, '#1E293B', wallH, capH, p);
    add(mx, lat - lns, hw, ft, '#CBD5E1', 0.45, wallH, p); add(mx, lat - lns, hw, ft, '#1E293B', wallH, capH, p);
    add(lng - lwWest, lat, ft, lns, '#CBD5E1', 0.45, wallH, p); add(lng - lwWest, lat, ft, lns, '#1E293B', wallH, capH, p);
    add(lng + lwEast, lat + gh + wH, ft, wH, '#CBD5E1', 0.45, wallH, p); add(lng + lwEast, lat + gh + wH, ft, wH, '#1E293B', wallH, capH, p);
    add(lng + lwEast, lat - gh - wH, ft, wH, '#CBD5E1', 0.45, wallH, p); add(lng + lwEast, lat - gh - wH, ft, wH, '#1E293B', wallH, capH, p);
    add(lng + lwEast, lat + gh, 0.000017, 0.000017, '#0F172A', 0.45, capH + 1.1, p);
    add(lng + lwEast, lat - gh, 0.000017, 0.000017, '#0F172A', 0.45, capH + 1.1, p);
  }

  window.buildWh3DBuildingsGeoJson = () => {
    const f = [], rp = window.qmapsRectPoly, add = (x, y, hw, hh, color, base, height, p) => f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(x, y, hw, hh) }, properties: { ...p, color, base, height } });
    window.QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const { lng, lat, code } = wh, p = { code, name: wh.name, lat, lng };
      if (code === 'BJM') {
        const addBjm = makeRotAdder(f, lng, lat, BJM_ROT_DEG);
        const mx = lng + (LOT_EAST - LOT_WEST) / 2, hw = (LOT_EAST + LOT_WEST) / 2;
        addBjm(mx, lat, hw, LOT_NS, '#E2E8F0', 0, 0.45, p);

        addBjm(lng + 0.000215, lat - 0.000050, 0.000048, 0.000140, '#475569', 0.45, 0.65, p);
        [-0.000150, -0.000083, -0.000016, 0.000051].forEach(dy => addBjm(lng + 0.000215, lat + dy, 0.000038, 0.000004, '#fff', 0.65, 0.78, p));
        addBjm(lng + 0.000315, lat - 0.000050, 0.000042, 0.000140, '#475569', 0.45, 0.65, p);
        [-0.000150, -0.000083, -0.000016, 0.000051].forEach(dy => addBjm(lng + 0.000315, lat + dy, 0.000034, 0.000004, '#fff', 0.65, 0.78, p));

        addEastFenceWalls(addBjm, lng, lat, LOT_WEST, LOT_EAST, LOT_NS, p, 0.000009, 0.000095, 2.8, 3.6);

        addBjm(lng + 0.000265, lat + 0.000158, 0.000048, 0.000032, '#1E293B', 0.45, 3.8, p);
        addBjm(lng + 0.000265, lat + 0.000158, 0.000054, 0.000038, '#0284C7', 3.8, 4.4, p);

        addBjm(lng, lat, WH_HALF_W, WH_HALF_H, '#F8FAFC', 0.65, 8, p);
        addBjm(lng + WH_HALF_W + 0.000006, lat, 0.000008, 0.000044, '#0284C7', 0.65, 5.8, p);
        addBjm(lng + WH_HALF_W + 0.000018, lat, 0.000018, 0.000052, '#0F172A', 5.8, 6.5, p);
        addBjm(lng, lat, WH_HALF_W + 0.000005, WH_HALF_H + 0.000005, '#0284C7', 8, 10.5, p);
        addBjm(lng, lat, WH_HALF_W - 0.000005, WH_HALF_H - 0.000005, '#F1F5F9', 10.5, 18, p);
        addBjm(lng, lat, WH_HALF_W, WH_HALF_H, '#38BDF8', 18, 20.5, p);
        addBjm(lng, lat, WH_HALF_W - 0.00001, WH_HALF_H - 0.00001, '#E2E8F0', 20.5, 28, p);
        addBjm(lng, lat, WH_HALF_W, WH_HALF_H, '#0F172A', 28, 30.5, p);
        addBjm(lng, lat, 0.000055, 0.000048, '#334155', 30.5, 35, p);
      } else if (code === 'BTL') {
        const addRot = makeRotAdder(f, lng, lat, BTL_ROT_DEG);

        const lwW = 0.00024, lwE = 0.00022, ln = 0.00021, ls = 0.00022, ft = 0.000009;
        const mx = lng + (lwE - lwW) / 2, hwLot = (lwE + lwW) / 2;
        const my = lat + (ln - ls) / 2, hhLot = (ln + ls) / 2;
        addRot(mx, my, hwLot, hhLot, '#E2E8F0', 0, 0.45, p);

        addRot(lng - 0.000188, lat + 0.000060, 0.000040, 0.000135, '#475569', 0.45, 0.65, p);
        [-0.000020, 0.000060, 0.000140].forEach(dy => addRot(lng - 0.000188, lat + dy, 0.000030, 0.000004, '#fff', 0.65, 0.78, p));

        addRot(lng - 0.000180, lat - 0.000145, 0.000048, 0.000062, '#22C55E', 0.45, 0.72, p);
        addRot(lng - 0.000180, lat - 0.000145, 0.000028, 0.000036, '#15803D', 0.72, 1.35, p);

        addRot(lng + 0.000050, lat - 0.000140, 0.000155, 0.000068, '#475569', 0.45, 0.65, p);
        [-0.000060, 0.000010, 0.000080, 0.000150].forEach(dx => addRot(lng + dx, lat - 0.000140, 0.000004, 0.000052, '#fff', 0.65, 0.78, p));

        const wallCol = '#6B3F26', capCol = '#3E2314', wallH = 2.6, capH = 3.2;
        addRot(mx, lat + ln, hwLot, ft, wallCol, 0.45, wallH, p); addRot(mx, lat + ln, hwLot, ft, capCol, wallH, capH, p);
        addRot(lng - lwW, my, ft, hhLot, wallCol, 0.45, wallH, p); addRot(lng - lwW, my, ft, hhLot, capCol, wallH, capH, p);
        addRot(lng + lwE, my, ft, hhLot, wallCol, 0.45, wallH, p); addRot(lng + lwE, my, ft, hhLot, capCol, wallH, capH, p);
        const gateX = lng + 0.000050, gHalf = 0.000065;
        const lEnd = gateX - gHalf, rStart = gateX + gHalf;
        const lMid = ((lng - lwW) + lEnd) / 2, lHalf = (lEnd - (lng - lwW)) / 2;
        const rMid = (rStart + (lng + lwE)) / 2, rHalf = ((lng + lwE) - rStart) / 2;
        addRot(lMid, lat - ls, lHalf, ft, wallCol, 0.45, wallH, p); addRot(lMid, lat - ls, lHalf, ft, capCol, wallH, capH, p);
        addRot(rMid, lat - ls, rHalf, ft, wallCol, 0.45, wallH, p); addRot(rMid, lat - ls, rHalf, ft, capCol, wallH, capH, p);
        addRot(lEnd, lat - ls, 0.000014, 0.000014, '#0F172A', 0.45, capH + 1.1, p);
        addRot(rStart, lat - ls, 0.000014, 0.000014, '#0F172A', 0.45, capH + 1.1, p);

        const offX = lng - 0.000090, offY = lat + 0.000060, offW = 0.000052, offH = 0.000130;
        addRot(offX, offY, offW, offH, '#F8FAFC', 0.65, 6.8, p);
        addRot(offX, offY, offW + 0.000006, offH + 0.000006, '#16A34A', 6.8, 7.7, p);
        addRot(offX, offY, offW, offH, '#0F172A', 7.7, 8.5, p);
        addRot(offX - offW - 0.000006, offY, 0.000008, 0.000038, '#0284C7', 0.65, 4.6, p);
        addRot(offX - offW - 0.000014, offY, 0.000012, 0.000044, '#0F172A', 4.6, 5.2, p);

        const gudX = lng + 0.000085, gudY = lat - 0.000005, gudW = 0.000118, gudH = 0.000058;
        addRot(gudX, gudY, gudW, gudH, '#F1F5F9', 0.65, 6.8, p);
        addRot(gudX, gudY, gudW + 0.000006, gudH + 0.000006, '#16A34A', 6.8, 7.7, p);
        addRot(gudX, gudY, gudW, gudH, '#0F172A', 7.7, 8.5, p);
        addRot(gudX, gudY - gudH - 0.000006, 0.000050, 0.000008, '#0284C7', 0.65, 4.8, p);
        addRot(gudX, gudY - gudH - 0.000014, 0.000058, 0.000012, '#0F172A', 4.8, 5.4, p);
      } else {
        const ft = 0.000010, wallH = 3.2, capH = 4.0;
        const bw = wh.hw, bh = wh.hh;
        const bMinX = lng - 0.00018, bMaxX = lng + 0.00017;
        const bMinY = lat - 0.00022, bMaxY = lat + 0.00018;
        const cMaxX = lng + 0.00048, cMaxY = lat - 0.00004;

        add((bMinX + bMaxX) / 2, (bMinY + bMaxY) / 2, (bMaxX - bMinX) / 2, (bMaxY - bMinY) / 2, '#E2E8F0', 0, 0.45, p);
        add((bMaxX + cMaxX) / 2, (bMinY + cMaxY) / 2, (cMaxX - bMaxX) / 2, (cMaxY - bMinY) / 2, '#E2E8F0', 0, 0.45, p);
        add((lng + 0.00015 + cMaxX) / 2, (bMinY + 0.000016 + cMaxY - 0.000016) / 2, (cMaxX - (lng + 0.00015)) / 2, (cMaxY - bMinY - 0.000032) / 2, '#475569', 0.45, 0.65, p);
        [0.00020, 0.00027, 0.00034, 0.00041].forEach(dx => add(lng + dx, (bMinY + cMaxY) / 2, 0.000004, 0.000052, '#fff', 0.65, 0.78, p));

        add(bMinX, (bMinY + bMaxY) / 2, ft, (bMaxY - bMinY) / 2, '#CBD5E1', 0.45, wallH, p);
        add(bMinX, (bMinY + bMaxY) / 2, ft, (bMaxY - bMinY) / 2, '#1E293B', wallH, capH, p);
        add((bMinX + bMaxX) / 2, bMaxY, (bMaxX - bMinX) / 2, ft, '#CBD5E1', 0.45, wallH, p);
        add((bMinX + bMaxX) / 2, bMaxY, (bMaxX - bMinX) / 2, ft, '#1E293B', wallH, capH, p);
        add(bMaxX, (cMaxY + bMaxY) / 2, ft, (bMaxY - cMaxY) / 2, '#CBD5E1', 0.45, wallH, p);
        add(bMaxX, (cMaxY + bMaxY) / 2, ft, (bMaxY - cMaxY) / 2, '#1E293B', wallH, capH, p);
        add((bMaxX + cMaxX) / 2, cMaxY, (cMaxX - bMaxX) / 2, ft, '#CBD5E1', 0.45, wallH, p);
        add((bMaxX + cMaxX) / 2, cMaxY, (cMaxX - bMaxX) / 2, ft, '#1E293B', wallH, capH, p);
        add((bMinX + cMaxX) / 2, bMinY, (cMaxX - bMinX) / 2, ft, '#CBD5E1', 0.45, wallH, p);
        add((bMinX + cMaxX) / 2, bMinY, (cMaxX - bMinX) / 2, ft, '#1E293B', wallH, capH, p);
        add(cMaxX, cMaxY, 0.000016, 0.000016, '#0F172A', 0.45, capH + 1.1, p);
        add(cMaxX, bMinY, 0.000016, 0.000016, '#0F172A', 0.45, capH + 1.1, p);

        add(lng + 0.000155, lat - 0.000190, 0.000024, 0.000020, '#1E293B', 0.45, 3.6, p);
        add(lng + 0.000155, lat - 0.000190, 0.000028, 0.000024, '#0284C7', 3.6, 4.1, p);

        add(lng, lat, bw, bh, '#F8FAFC', 0.65, 8.2, p);
        add(lng, lat - bh - 0.000006, 0.000046, 0.000008, '#EAB308', 0.65, 5.8, p);
        add(lng, lat - bh - 0.000018, 0.000056, 0.000016, '#0F172A', 5.8, 6.6, p);
        add(lng, lat, bw + 0.000006, bh + 0.000006, '#EAB308', 8.2, 10.6, p);
        add(lng, lat, bw - 0.000005, bh - 0.000005, '#F1F5F9', 10.6, 18.2, p);
        add(lng, lat, bw + 0.000006, bh + 0.000006, '#FACC15', 18.2, 20.6, p);
        add(lng, lat, bw, bh, '#0F172A', 20.6, 22.4, p);
        add(lng, lat, 0.000046, 0.000040, '#334155', 22.4, 25.5, p);
      }
    });
    return { type: 'FeatureCollection', features: f };
  };

  window.buildWhPointsGeoJson = () => ({ type: 'FeatureCollection', features: window.QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [wh.lng, wh.lat] }, properties: { code: wh.code, name: wh.name, label: `${wh.code} • WH`, lat: wh.lat, lng: wh.lng } })) });

  // =========================================================================
  // AUTO-AVOID JALAN (STREET) & SUNGAI (WATERWAY) UNTUK BANGUNAN OUTLET 3D
  // =========================================================================
  const safeOutletPosCache = (window.__QMAPS_SAFE_OUTLET_POS__ ||= new Map());
  let cachedRoadStyleKey = '';
  let cachedRoadLayerIds = [];

  function getAvoidLayerIds(gl) {
    if (!gl) return [];
    const style = gl.getStyle?.();
    if (!style || !Array.isArray(style.layers)) return [];
    const key = `${style.name || ''}:${style.layers.length}`;
    if (key === cachedRoadStyleKey && cachedRoadLayerIds.length) return cachedRoadLayerIds;

    cachedRoadStyleKey = key;
    cachedRoadLayerIds = style.layers
      .filter(l => {
        if (!l || l.type === 'symbol' || l.type === 'background') return false;
        const id = String(l.id || '');
        if (/^qmaps-/i.test(id)) return false;
        const srcLayer = String(l['source-layer'] || '');
        return (
          /^(transportation|waterway|water)$/i.test(srcLayer) ||
          /(road|street|highway|motorway|trunk|primary|secondary|tertiary|bridge|tunnel|path|track|service|waterway|river|canal|stream|water)/i.test(id)
        );
      })
      .map(l => l.id);
    return cachedRoadLayerIds;
  }

  function isPointOnRoadOrWater(gl, lng, lat, avoidLayers, padPx = 14) {
    if (!gl || !avoidLayers.length || gl.getZoom() < 14.2) return false;
    const c = gl.getContainer?.();
    const cw = c?.clientWidth || 0;
    const ch = c?.clientHeight || 0;
    const pt = gl.project([lng, lat]);
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
    if (pt.x < -padPx || pt.x > cw + padPx || pt.y < -padPx || pt.y > ch + padPx) return false;

    try {
      const hits = gl.queryRenderedFeatures(
        [[pt.x - padPx, pt.y - padPx], [pt.x + padPx, pt.y + padPx]],
        { layers: avoidLayers }
      );
      return hits && hits.length > 0;
    } catch (_) {
      return false;
    }
  }

  window.resolveNonOverlappingCoord = (lng, lat, seed, occ, gl = null, avoidLayers = null) => {
    const idKey = String(seed || '').trim();
    const whs = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    const hps = window.QMAPS_HELIPAD_LOCATIONS || [];
    const canCheckRoad = Boolean(gl && avoidLayers && avoidLayers.length && gl.getZoom() >= 14.2);

    const isFree = (x, y) =>
      whs.every(w => Math.hypot(x - w.lng, y - w.lat) >= 0.00062) &&
      hps.every(h => Math.hypot(x - h.lng, y - h.lat) >= 0.00042) &&
      occ.every(o => Math.hypot(x - o.lng, y - o.lat) >= 0.00018) &&
      (!canCheckRoad || !isPointOnRoadOrWater(gl, x, y, avoidLayers, 14));

    if (idKey && safeOutletPosCache.has(idKey)) {
      const cached = safeOutletPosCache.get(idKey);
      if (isFree(cached.lng, cached.lat)) return cached;
    }

    const first = window.getFastSideOffsetCoord(lng, lat, seed, 0.00016);
    if (isFree(first.lng, first.lat)) {
      if (canCheckRoad && idKey) safeOutletPosCache.set(idKey, first);
      return first;
    }

    const rings = [0.00022, 0.00032, 0.00044, 0.00058, 0.00074, 0.00092];
    for (const r of rings) {
      for (let d = 0; d < 360; d += 22.5) {
        const a = (d * Math.PI) / 180;
        const x = lng + Math.cos(a) * r;
        const y = lat + Math.sin(a) * r;
        if (isFree(x, y)) {
          const safePos = { lng: x, lat: y };
          if (canCheckRoad && idKey) safeOutletPosCache.set(idKey, safePos);
          return safePos;
        }
      }
    }

    return first;
  };

  window.buildOutletsPointGeoJson = (outlets, sub = 'ALL') => {
    const f = [];
    (outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      const pal = window.resolveOutletPalette(o);
      if ((sub === 'KPP' && !pal.isKpp) || (sub === 'NON_KPP' && pal.isKpp)) return;
      const id = String(o.id || '').trim();
      const rl = Number(o.lng), ra = Number(o.lat);

      let s = safeOutletPosCache.get(id) || window.getFastSideOffsetCoord(rl, ra, id, 0.00016);
      for (const w of window.QMAPS_WAREHOUSE_LOCATIONS) {
        if (Math.hypot(s.lng - w.lng, s.lat - w.lat) < 0.00062) {
          s = { lng: w.lng - 0.00068, lat: w.lat + 0.00026 };
          break;
        }
      }

      const nm = String(o.name || o.company || '-').trim();
      f.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
        properties: {
          id,
          name: nm,
          labelText: nm !== id ? `${id}\n${nm}` : id,
          reg: String(o.reg || '-'),
          status: String(o.status || '-'),
          photoUrl: String(o.photoUrl || '').trim(),
          color: pal.dot,
          isKpp: pal.isKpp ? 1 : 0,
          isTarget: pal.isTarget ? 1 : 0,
          lat: ra,
          lng: rl
        }
      });
    });
    return { type: 'FeatureCollection', features: f };
  };

  window.buildOutlets3DBuildingsGeoJson = (gl, outlets, sub = 'ALL') => {
    const f = [];
    if (!gl || gl.getZoom() < 13.8) return { type: 'FeatureCollection', features: f };
    const b = gl.getBounds();
    const px = Math.max(0.004, (b.getEast() - b.getWest()) * 0.18);
    const py = Math.max(0.004, (b.getNorth() - b.getSouth()) * 0.18);
    const avoidLayers = getAvoidLayerIds(gl);
    const occ = [], rp = window.qmapsRectPoly;

    for (let i = 0; i < (outlets || []).length && occ.length < 180; i++) {
      const o = outlets[i];
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) continue;
      const rl = Number(o.lng), ra = Number(o.lat);
      if (rl < b.getWest() - px || rl > b.getEast() + px || ra < b.getSouth() - py || ra > b.getNorth() + py) continue;
      const pal = window.resolveOutletPalette(o);
      if ((sub === 'KPP' && !pal.isKpp) || (sub === 'NON_KPP' && pal.isKpp)) continue;

      const id = String(o.id || '').trim();
      const pos = window.resolveNonOverlappingCoord(rl, ra, id, occ, gl, avoidLayers);
      occ.push(pos);

      const bp = {
        id,
        name: String(o.name || o.company || '-').trim(),
        reg: String(o.reg || '-'),
        status: String(o.status || '-'),
        photoUrl: String(o.photoUrl || '').trim(),
        isKpp: pal.isKpp ? 1 : 0,
        isTarget: pal.isTarget ? 1 : 0,
        lat: ra,
        lng: rl
      };
      const h = pal.wallH;
      f.push(
        { type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000042, 0.000034) }, properties: { ...bp, color: pal.wall, base: 0, height: h } },
        { type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000054, 0.000044) }, properties: { ...bp, color: pal.roof1, base: h, height: h + 1.4 } },
        { type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000036, 0.000028) }, properties: { ...bp, color: pal.roof2, base: h + 1.4, height: h + 3 } },
        { type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000020, 0.000014) }, properties: { ...bp, color: pal.roof3, base: h + 3, height: h + 4.2 } }
      );
    }
    return { type: 'FeatureCollection', features: f };
  };

  window.buildPlayerVehicle3DGeoJson = (lng, lat, headingDeg = 0, opts = {}) => {
    if (lng === null || lat === null || isNaN(lng) || isNaN(lat)) return { type: 'FeatureCollection', features: [] };
    const { isPolice = true, isVan = false, baseZ = 0.78 } = opts, M2D = 0.0000090, ang = ((Number(headingDeg) || 0) * Math.PI) / 180;
    const sA = Math.sin(ang), cA = Math.cos(ang), pt = (r, f) => [lng + (r * cA + f * sA) * M2D, lat + (-r * sA + f * cA) * M2D];
    const feats = [], add = (r0, f0, r1, f1, color, b, h) => { const p1 = pt(r0, f0), p2 = pt(r1, f0), p3 = pt(r1, f1), p4 = pt(r0, f1); feats.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[p1, p2, p3, p4, p1]] }, properties: { color, base: baseZ + b, height: baseZ + h } }); };
    const hw = isVan ? 1.65 : 1.50, hl = isVan ? 3.20 : 2.95, bc = isPolice ? '#1E293B' : '#F1F5F9', hc = isPolice ? '#F8FAFC' : '#FFFFFF';
    [[-hw - 0.12, 1.45], [hw - 0.30, 1.45], [-hw - 0.12, -1.95], [hw - 0.30, -1.95]].forEach(([rw, lf]) => add(rw, lf, rw + 0.42, lf + 0.95, '#020617', 0, 0.85));
    add(-hw, -hl, hw, hl, bc, 0.25, 1.35);
    add(-hw + 0.12, 0.95, hw - 0.12, hl - 0.1, hc, 1.35, 1.48);
    add(-hw + 0.12, -hl + 0.1, hw - 0.12, -1.15, hc, 1.35, 1.48);
    if (isVan) { add(-hw + 0.18, -hl + 0.25, hw - 0.18, 1.85, '#0284C7', 1.35, 2.35); add(-hw + 0.22, -hl + 0.30, hw - 0.22, 1.45, '#FFFFFF', 2.35, 2.60); }
    else { add(-hw + 0.20, -1.30, hw - 0.20, 1.15, '#0284C7', 1.35, 2.15); add(-hw + 0.25, -0.85, hw - 0.25, 0.55, '#F8FAFC', 2.15, 2.40); }
    add(-hw + 0.20, hl - 0.12, -hw + 0.85, hl + 0.04, '#FEF08A', 0.65, 1.05); add(hw - 0.85, hl - 0.12, hw - 0.20, hl + 0.04, '#FEF08A', 0.65, 1.05);
    add(-hw + 0.20, -hl - 0.04, -hw + 0.85, -hl + 0.12, '#EF4444', 0.65, 1.05); add(hw - 0.85, -hl - 0.04, hw - 0.20, -hl + 0.12, '#EF4444', 0.65, 1.05);
    if (isPolice) { add(-0.95, -0.25, -0.05, 0.18, '#EF4444', 2.40, 2.75); add(0.05, -0.25, 0.95, 0.18, '#2563EB', 2.40, 2.75); }
    return { type: 'FeatureCollection', features: feats };
  };

  // =========================================================================
  // ASTEROID SIGNAL ANTAR-WH (TANPA CARD / HUD — LANGSUNG DI ATAS TITIK WH)
  // =========================================================================
  const AST_CORRIDORS = [
    { from: 'BJM', to: 'HLS', color: '#06b6d4', arcHeight: 0.26 },
    { from: 'HLS', to: 'BJM', color: '#f59e0b', arcHeight: -0.22 },
    { from: 'BJM', to: 'BTL', color: '#38bdf8', arcHeight: -0.28 },
    { from: 'BTL', to: 'BJM', color: '#ec4899', arcHeight: 0.24 },
    { from: 'HLS', to: 'BTL', color: '#fbbf24', arcHeight: 0.28 },
    { from: 'BTL', to: 'HLS', color: '#f472b6', arcHeight: -0.24 }
  ];

  const astState = {
    canvas: null, ctx: null, rafId: null, lastTs: 0, time: 0, resizeObs: null,
    asteroids: [], ripples: [], sparks: []
  };

  function getBezierGeoPoint(fromWh, toWh, arcHeight, t) {
    const midLng = (fromWh.lng + toWh.lng) / 2, midLat = (fromWh.lat + toWh.lat) / 2;
    const dLng = toWh.lng - fromWh.lng, dLat = toWh.lat - fromWh.lat;
    const ctrlLng = midLng - dLat * arcHeight, ctrlLat = midLat + dLng * arcHeight;
    const u = 1 - t;
    return {
      lng: u * u * fromWh.lng + 2 * u * t * ctrlLng + t * t * toWh.lng,
      lat: u * u * fromWh.lat + 2 * u * t * ctrlLat + t * t * toWh.lat,
      ctrlLng, ctrlLat
    };
  }

  function isSafeScreenPt(pt, cw, ch) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
    const pad = Math.max(cw, ch) * 2.2;
    return pt.x > -pad && pt.x < cw + pad && pt.y > -pad && pt.y < ch + pad;
  }

  function spawnAst(link, initialProgress = 0) {
    astState.asteroids.push({ link, progress: initialProgress, speed: 0.30 + Math.random() * 0.14, size: 4.0, color: link.color });
  }

  window.stopWhAsteroidSignals = () => {
    if (astState.rafId) { cancelAnimationFrame(astState.rafId); astState.rafId = null; }
    if (astState.resizeObs) { astState.resizeObs.disconnect(); astState.resizeObs = null; }
    astState.canvas?.remove(); astState.canvas = astState.ctx = null;
  };

  window.initWhSignalArcs = (glMap) => {
    const gl = glMap || window.gojekMap; if (!gl) return;
    const container = gl.getContainer(); if (!container) return;

    let cvs = document.getElementById('qmapsWhAsteroidCanvas');
    if (!cvs) {
      cvs = document.createElement('canvas'); cvs.id = 'qmapsWhAsteroidCanvas';
      cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:12;';
      container.appendChild(cvs);
    }
    astState.canvas = cvs; astState.ctx = cvs.getContext('2d');

    const syncSize = () => {
      if (!astState.canvas || !astState.ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = container.clientWidth || 1, h = container.clientHeight || 1;
      astState.canvas.width = Math.floor(w * dpr); astState.canvas.height = Math.floor(h * dpr);
      astState.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    if (astState.resizeObs) astState.resizeObs.disconnect();
    if (typeof ResizeObserver !== 'undefined') { astState.resizeObs = new ResizeObserver(syncSize); astState.resizeObs.observe(container); }

    if (!astState.asteroids.length) AST_CORRIDORS.forEach((link, idx) => spawnAst(link, (idx * 0.21) % 0.85));
    if (astState.rafId) return;
    astState.lastTs = performance.now();

    const tick = (now) => {
      const map = window.gojekMap, ctx = astState.ctx, cvsEl = astState.canvas;
      if (!map || !ctx || !cvsEl) { astState.rafId = null; return; }
      const dt = Math.min(0.05, (now - astState.lastTs) / 1000); astState.lastTs = now; astState.time += dt;
      const cw = container.clientWidth || 1, ch = container.clientHeight || 1;
      ctx.clearRect(0, 0, cw, ch);
      if (document.hidden || !window.__QMAPS_ICONS_ENABLED__) { astState.rafId = requestAnimationFrame(tick); return; }

      const whs = window.QMAPS_WAREHOUSE_LOCATIONS || [], byCode = Object.fromEntries(whs.map(w => [w.code, w]));
      if (!byCode.BJM || !byCode.HLS || !byCode.BTL) { astState.rafId = requestAnimationFrame(tick); return; }

      const pulse = (Math.sin(astState.time * 3.8) + 1) * 0.5;
      [{ wh: byCode.BJM, color: '#06b6d4' }, { wh: byCode.HLS, color: '#f59e0b' }, { wh: byCode.BTL, color: '#ec4899' }].forEach(({ wh, color }) => {
        const pt = map.project([wh.lng, wh.lat]);
        if (!isSafeScreenPt(pt, cw, ch)) return;
        ctx.save(); ctx.beginPath(); ctx.arc(pt.x, pt.y, 7 + pulse * 11, 0, Math.PI * 2);
        ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.65 - pulse * 0.55; ctx.stroke(); ctx.restore();
      });

      AST_CORRIDORS.forEach(link => {
        const fromWh = byCode[link.from], toWh = byCode[link.to]; if (!fromWh || !toWh) return;
        const p0 = map.project([fromWh.lng, fromWh.lat]), p1 = map.project([toWh.lng, toWh.lat]);
        const midGeo = getBezierGeoPoint(fromWh, toWh, link.arcHeight, 0.5), cp = map.project([midGeo.ctrlLng, midGeo.ctrlLat]);
        if (!isSafeScreenPt(p0, cw, ch) || !isSafeScreenPt(p1, cw, ch) || !isSafeScreenPt(cp, cw, ch)) return;
        if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 12) return;
        ctx.save(); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.quadraticCurveTo(cp.x, cp.y, p1.x, p1.y);
        ctx.strokeStyle = link.color; ctx.globalAlpha = 0.28; ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 6]); ctx.lineDashOffset = -astState.time * 24; ctx.stroke(); ctx.restore();
      });

      if (astState.asteroids.length < AST_CORRIDORS.length * 1.4 && Math.random() < 0.06) {
        spawnAst(AST_CORRIDORS[Math.floor(Math.random() * AST_CORRIDORS.length)], 0);
      }

      for (let i = astState.asteroids.length - 1; i >= 0; i--) {
        const ast = astState.asteroids[i], fromWh = byCode[ast.link.from], toWh = byCode[ast.link.to];
        if (!fromWh || !toWh) { astState.asteroids.splice(i, 1); continue; }
        ast.progress += ast.speed * dt;
        if (ast.progress >= 1) {
          astState.ripples.push({ lng: toWh.lng, lat: toWh.lat, color: ast.color, radius: 4, alpha: 0.9 });
          const destPt = map.project([toWh.lng, toWh.lat]);
          if (isSafeScreenPt(destPt, cw, ch)) {
            for (let s = 0; s < 6; s++) {
              const ang = (Math.PI * 2 * s) / 6 + Math.random() * 0.4, spd = 22 + Math.random() * 38;
              astState.sparks.push({ x: destPt.x, y: destPt.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1, color: ast.color });
            }
          }
          astState.asteroids.splice(i, 1); continue;
        }
        const headGeo = getBezierGeoPoint(fromWh, toWh, ast.link.arcHeight, ast.progress), head = map.project([headGeo.lng, headGeo.lat]);
        if (!isSafeScreenPt(head, cw, ch)) continue;
        const trailSpan = 0.22, segments = 14;
        for (let s = segments; s >= 1; s--) {
          const ratio = s / segments, tSeg = Math.max(0, ast.progress - ratio * trailSpan);
          const geoPos = getBezierGeoPoint(fromWh, toWh, ast.link.arcHeight, tSeg), scr = map.project([geoPos.lng, geoPos.lat]);
          if (!isSafeScreenPt(scr, cw, ch)) continue;
          ctx.beginPath(); ctx.arc(scr.x, scr.y, ast.size * (1 - ratio * 0.78), 0, Math.PI * 2);
          ctx.fillStyle = ast.color; ctx.globalAlpha = (1 - ratio) * 0.7; ctx.fill();
        }
        ctx.save(); ctx.globalAlpha = 1;
        const grad = ctx.createRadialGradient(head.x, head.y, 0.5, head.x, head.y, ast.size * 3.2);
        grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, ast.color); grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(head.x, head.y, ast.size * 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(head.x, head.y, ast.size * 0.9, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.restore();
      }

      for (let i = astState.ripples.length - 1; i >= 0; i--) {
        const rip = astState.ripples[i]; rip.radius += 34 * dt; rip.alpha -= 1.3 * dt;
        if (rip.alpha <= 0) { astState.ripples.splice(i, 1); continue; }
        const scr = map.project([rip.lng, rip.lat]); if (!isSafeScreenPt(scr, cw, ch)) continue;
        ctx.save(); ctx.beginPath(); ctx.arc(scr.x, scr.y, rip.radius, 0, Math.PI * 2);
        ctx.strokeStyle = rip.color; ctx.lineWidth = 2.0; ctx.globalAlpha = Math.max(0, rip.alpha); ctx.stroke(); ctx.restore();
      }

      for (let i = astState.sparks.length - 1; i >= 0; i--) {
        const sp = astState.sparks[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= 2.4 * dt;
        if (sp.life <= 0) { astState.sparks.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = sp.life; ctx.fillStyle = sp.color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 1.9, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }

      astState.rafId = requestAnimationFrame(tick);
    };
    astState.rafId = requestAnimationFrame(tick);
  };
// =========================================================================
  // 2 SECURITY PER WH (LAMBAT REALISTIS, AMAN PAGAR & AUTO-OCCLUSION KAMERA)
  // =========================================================================
  window.getSingleSecurityGuardSvg = (isWaving = true) => `
    <svg viewBox="0 0 36 44" width="26" height="32" style="width:26px;height:32px;display:block;overflow:visible">
      <ellipse cx="18" cy="40.5" rx="7.2" ry="2.3" fill="#020617" opacity=".42"/>
      <rect x="13" y="30" width="4.2" height="10" fill="#0F172A"/>
      <rect x="18.8" y="30" width="4.2" height="10" fill="#0F172A"/>
      <rect x="11.5" y="18" width="13" height="12.2" rx="1.3" fill="#1E3A8A"/>
      <rect x="18.5" y="21.2" width="2.8" height="2.8" rx=".5" fill="#FACC15"/>
      <rect x="7.4" y="18.5" width="3.8" height="9.4" fill="#1E3A8A"/>
      <rect x="24.8" y="18.5" width="3.8" height="9.4" fill="#1E3A8A" ${isWaving ? 'class="qmaps-guard-arm"' : ''}/>
      <rect x="13" y="8.5" width="10" height="9.2" rx="1.3" fill="#FDE68A"/>
      <rect x="11.5" y="5" width="13" height="4" rx=".9" fill="#0F172A"/>
      <circle cx="18" cy="6.9" r="1.1" fill="#FACC15"/>
    </svg>`;

  const whSecState = {
    rafId: null,
    lastTs: 0,
    units: [],
    markers: []
  };

  function rotLocalToGeo(wh, deg, dx, dy) {
    const rad = (deg * Math.PI) / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad);
    return [
      wh.lng + dx * cosA + dy * sinA,
      wh.lat - dx * sinA + dy * cosA
    ];
  }

  function geoToLocal(wh, deg, lng, lat) {
    const rad = (-deg * Math.PI) / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad);
    const dx = lng - wh.lng, dy = lat - wh.lat;
    return [dx * cosA + dy * sinA, -dx * sinA + dy * cosA];
  }

  // Cek apakah posisi security terhalang dinding gedung atau pagar tinggi dari sudut kamera
  function isGuardOccludedFromCamera(gl, wh, cfg, lng, lat) {
    if (!gl || gl.getPitch() < 18) return false;
    const bearingRad = ((gl.getBearing() || 0) * Math.PI) / 180;
    // Vektor dari kamera menuju target (arah pandang)
    const lookX = Math.sin(bearingRad);
    const lookY = Math.cos(bearingRad);

    // Posisi relatif security terhadap pusat gedung WH
    const dx = lng - wh.lng;
    const dy = lat - wh.lat;
    const depth = dx * lookX + dy * lookY; // > 0 artinya di belakang pusat WH

    // 1. Sembunyikan jika berada di balik gedung utama WH
    const hw = (wh.hw || 0.00014) + 0.000015;
    const hh = (wh.hh || 0.00012) + 0.000015;
    const [lx, ly] = geoToLocal(wh, cfg.deg, lng, lat);
    const nearBackSide = depth > 0.00004;
    if (nearBackSide) {
      const pt = gl.project([lng, lat]);
      const cs = [
        rotLocalToGeo(wh, cfg.deg, -hw, -hh),
        rotLocalToGeo(wh, cfg.deg,  hw, -hh),
        rotLocalToGeo(wh, cfg.deg,  hw,  hh),
        rotLocalToGeo(wh, cfg.deg, -hw,  hh)
      ];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of cs) {
        const p = gl.project(c);
        if (p.x < x0) x0 = p.x;
        if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.y > y1) y1 = p.y;
      }
      const extraH = Math.max(18, (gl.getZoom() - 13) * (wh.floors === 1 ? 10 : 18));
      if (pt.x >= x0 - 4 && pt.x <= x1 + 4 && pt.y >= y0 - extraH && pt.y <= y1 + 4) {
        return true;
      }
    }

    // 2. Redupkan/sembunyikan jika security terlalu dekat sisi dalam pagar yang menghadap kamera
    if (cfg.fenceBounds && gl.getPitch() >= 38) {
      const fb = cfg.fenceBounds;
      const wallMargin = 0.000032;
      // Putar vektor kamera ke sistem koordinat lokal WH
      const rad = (-cfg.deg * Math.PI) / 180;
      const camLocX = -lookX * Math.cos(rad) - lookY * Math.sin(rad);
      const camLocY =  lookX * Math.sin(rad) - lookY * Math.cos(rad);
      if (camLocY < -0.35 && ly < fb.minY + wallMargin) return true; // tertutup pagar selatan
      if (camLocY >  0.35 && ly > fb.maxY - wallMargin) return true; // tertutup pagar utara
      if (camLocX < -0.35 && lx < fb.minX + wallMargin) return true; // tertutup pagar barat
      if (camLocX >  0.35 && lx > fb.maxX - wallMargin) return true; // tertutup pagar timur
    }

    return false;
  }

  function getWhSecurityConfig(wh) {
    if (wh.code === 'BJM') {
      return {
        deg: BJM_ROT_DEG,
        // Rute longgar di tengah halaman/parkiran (aman dari pagar & dinding)
        post: [0.000245, 0.000085],
        fenceBounds: { minX: -0.00020, maxX: 0.00036, minY: -0.00022, maxY: 0.00022 },
        route: [
          [0.000245,  0.000085],
          [0.000180,  0.000140],
          [0.000180, -0.000140],
          [0.000245, -0.000130],
          [0.000245,  0.000085]
        ]
      };
    }
    if (wh.code === 'BTL') {
      return {
        deg: BTL_ROT_DEG,
        post: [0.000050, -0.000145],
        fenceBounds: { minX: -0.00024, maxX: 0.00022, minY: -0.00022, maxY: 0.00021 },
        route: [
          [ 0.000050, -0.000145],
          [ 0.000150, -0.000145],
          [ 0.000150,  0.000115],
          [-0.000150,  0.000115],
          [-0.000150, -0.000145],
          [ 0.000050, -0.000145]
        ]
      };
    }
    // HLS: tetap di tengah koridor parkiran selatan & halaman timur (aman dari dinding/pagar)
    return {
      deg: 0,
      post: [0.000165, -0.000125],
      fenceBounds: { minX: -0.00018, maxX: 0.00048, minY: -0.00022, maxY: 0.00018 },
      route: [
        [0.000165, -0.000125],
        [0.000385, -0.000125],
        [0.000385, -0.000105],
        [0.000165, -0.000105],
        [0.000010, -0.000165],
        [-0.000115, -0.000165],
        [0.000010, -0.000165],
        [0.000165, -0.000125]
      ]
    };
  }

  window.stopWhSecurityPatrol = () => {
    if (whSecState.rafId) { cancelAnimationFrame(whSecState.rafId); whSecState.rafId = null; }
    whSecState.markers.forEach(m => m.remove());
    whSecState.markers = [];
    whSecState.units = [];
  };

  window.initWhSecurityPatrol = (glMap) => {
    const gl = glMap || window.gojekMap;
    window.stopWhSecurityPatrol();
    if (!gl || !window.getSingleSecurityGuardSvg) return;

    const whs = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    whs.forEach(wh => {
      const cfg = getWhSecurityConfig(wh);
      const postLL = rotLocalToGeo(wh, cfg.deg, cfg.post[0], cfg.post[1]);
      const routeLL = cfg.route.map(([dx, dy]) => rotLocalToGeo(wh, cfg.deg, dx, dy));

      // Hitung panjang tiap segmen agar kecepatan jalan selalu konsisten & realistis
      const segLengths = [];
      for (let i = 0; i < routeLL.length - 1; i++) {
        segLengths.push(Math.max(0.00001, Math.hypot(routeLL[i + 1][0] - routeLL[i][0], routeLL[i + 1][1] - routeLL[i][1])));
      }

      const makeMarker = (isGuardA) => {
        const el = document.createElement('div');
        el.style.cssText = 'transition:opacity 0.22s ease;pointer-events:none;';
        el.style.display = window.__QMAPS_ICONS_ENABLED__ ? '' : 'none';
        el.innerHTML = `<div class="qmaps-wh-staff-detail qmaps-crew-scalable">${window.getSingleSecurityGuardSvg(isGuardA)}</div>`;
        const mk = new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat(postLL)
          .addTo(gl);
        whSecState.markers.push(mk);
        return mk;
      };

      whSecState.units.push({
        wh,
        cfg,
        postLL,
        routeLL,
        segLengths,
        guardA: makeMarker(true),
        guardB: makeMarker(false),
        activePatrolIndex: 1,
        segIndex: 0,
        distOnSeg: 0,
        pauseTimer: 0,
        // Kecepatan jalan santai realistis (derajat/detik ≈ ±3.5 km/jam)
        walkSpeed: 0.000018
      });
    });

    whSecState.lastTs = performance.now();
    const tick = (now) => {
      const map = window.gojekMap;
      if (!map || !whSecState.units.length) { whSecState.rafId = null; return; }
      const dt = Math.min(0.05, (now - whSecState.lastTs) / 1000);
      whSecState.lastTs = now;

      const enabled = Boolean(window.__QMAPS_ICONS_ENABLED__) && !document.hidden;

      whSecState.units.forEach(u => {
        const elA = u.guardA.getElement();
        const elB = u.guardB.getElement();
        if (!enabled) {
          if (elA) elA.style.display = 'none';
          if (elB) elB.style.display = 'none';
          return;
        }
        if (elA) elA.style.display = '';
        if (elB) elB.style.display = '';

        // Jeda berhenti sebentar di tiap sudut/pos jaga agar tidak terkesan terburu-buru
        if (u.pauseTimer > 0) {
          u.pauseTimer -= dt;
        } else {
          const segLen = u.segLengths[u.segIndex];
          u.distOnSeg += u.walkSpeed * dt;
          if (u.distOnSeg >= segLen) {
            u.distOnSeg = 0;
            u.pauseTimer = 1.6; // berhenti 1,6 detik memantau area
            u.segIndex++;
            if (u.segIndex >= u.segLengths.length) {
              u.segIndex = 0;
              u.pauseTimer = 3.2; // jeda tukar peran jaga di depan pos
              u.activePatrolIndex = u.activePatrolIndex === 1 ? 0 : 1;
            }
          }
        }

        const segLen = u.segLengths[u.segIndex];
        const frac = Math.min(1, u.distOnSeg / segLen);
        const a = u.routeLL[u.segIndex];
        const b = u.routeLL[u.segIndex + 1];
        const curLng = a[0] + (b[0] - a[0]) * frac;
        const curLat = a[1] + (b[1] - a[1]) * frac;

        const patrolMk = u.activePatrolIndex === 0 ? u.guardA : u.guardB;
        const standMk  = u.activePatrolIndex === 0 ? u.guardB : u.guardA;

        patrolMk.setLngLat([curLng, curLat]);
        standMk.setLngLat(u.postLL);

        // Terapkan auto-occlusion agar tidak tampak terbang/tembus dinding dari sudut kamera
        const pEl = patrolMk.getElement();
        const sEl = standMk.getElement();
        if (pEl) pEl.style.opacity = isGuardOccludedFromCamera(map, u.wh, u.cfg, curLng, curLat) ? '0' : '1';
        if (sEl) sEl.style.opacity = isGuardOccludedFromCamera(map, u.wh, u.cfg, u.postLL[0], u.postLL[1]) ? '0' : '1';
      });

      whSecState.rafId = requestAnimationFrame(tick);
    };

    whSecState.rafId = requestAnimationFrame(tick);
  };
})();
