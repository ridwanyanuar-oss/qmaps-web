// =========================================================================
// QMAPS MODULE: 3D ICONS, ROBLOX ANIMATIONS, 4-DIR AVATAR & OCCLUSION
// File: qmaps/js/live-map-icon.js
// Berisi: Icon Kendaraan 3D, Pintu Mobil Terbuka, Avatar Pemain 4 Arah
//         (depan/belakang/kiri/kanan), Security/Staf Roblox-Style,
//         Gedung Kantor WH 3 Lantai + Area Parkir, Toko 3D Beratap + KPP,
//         dan Deteksi Occlusion agar mobil/security tidak tembus gedung
// =========================================================================
(function () {
  window.__QMAPS_ICONS_LOADED__ = true;

  window.QMAPS_WAREHOUSE_LOCATIONS = [
    { code: 'BJM', name: 'Banjarmasin_Wh', label: 'WH BANJARMASIN', lat: -3.410452, lng: 114.672451 },
    { code: 'BTL', name: 'Batulicin_Wh',   label: 'WH BATULICIN',   lat: -3.415696, lng: 115.977721 },
    { code: 'HLS', name: 'Hulu Sungai_Wh', label: 'WH HULU SUNGAI', lat: -2.569187, lng: 115.384557 }
  ];

  // Dimensi footprint gedung WH (dipakai bersama oleh GeoJSON & occlusion)
  const WH_HALF_W = 0.00016;
  const WH_HALF_H = 0.00012;

  // =======================================================================
  // 1. CSS ANIMASI SKALA ZOOM, KARAKTER ROBLOX & MODE IKUTI KURSOR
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
      .qmaps-marker-vis {
        transition: opacity 0.14s ease-out;
      }
      #gojekLiveMap.qmaps-zoom-far .qmaps-wh-staff-detail { display: none !important; }
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-veh-label,
      #gojekLiveMap.qmaps-zoom-very-far .qmaps-sr-label { display: none !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-node-dot { display: block !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-veh-svg-wrap { display: none !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-sr-node-dot { display: block !important; }
      #gojekLiveMap.qmaps-zoom-far .qmaps-sr-svg-wrap { display: none !important; }

      @keyframes qmapsSecurityPatrol {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-6px); }
        75% { transform: translateX(8px); }
      }
      @keyframes qmapsGuardWave {
        0%, 100% { transform: rotate(0deg); }
        50% { transform: rotate(-28deg); }
      }
      @keyframes qmapsStaffWalk {
        0%, 100% { transform: translateX(0); }
        50% { transform: translateX(10px); }
      }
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
      @keyframes qmapsLegSwingL {
        0%, 100% { transform: rotate(-24deg); }
        50% { transform: rotate(24deg); }
      }
      @keyframes qmapsLegSwingR {
        0%, 100% { transform: rotate(24deg); }
        50% { transform: rotate(-24deg); }
      }
      @keyframes qmapsFollowPulse {
        0%, 100% { transform: translate(-50%, -50%) scale(0.88); opacity: 0.9; }
        50% { transform: translate(-50%, -50%) scale(1.22); opacity: 0.28; }
      }
      .qmaps-car-door-left {
        transform-origin: 22px 46px;
        transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .qmaps-car-door-open .qmaps-car-door-left {
        transform: rotate(-58deg);
      }
      .qmaps-player-walking .qmaps-p-leg-l {
        animation: qmapsLegSwingL 0.38s ease-in-out infinite;
        transform-origin: 20px 33px;
      }
      .qmaps-player-walking .qmaps-p-leg-r {
        animation: qmapsLegSwingR 0.38s ease-in-out infinite;
        transform-origin: 28px 33px;
      }
      .qmaps-player-walking .qmaps-p-arm-l {
        animation: qmapsLegSwingR 0.38s ease-in-out infinite;
        transform-origin: 12px 20px;
      }
      .qmaps-player-walking .qmaps-p-arm-r {
        animation: qmapsLegSwingL 0.38s ease-in-out infinite;
        transform-origin: 36px 20px;
      }
      .qmaps-avatar-follow-ring {
        position: absolute;
        left: 50%;
        bottom: -2px;
        width: 34px;
        height: 12px;
        border-radius: 999px;
        border: 2.5px solid #38BDF8;
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.85);
        pointer-events: none;
        animation: qmapsFollowPulse 1.35s ease-in-out infinite;
      }
    `;
    document.head.appendChild(style);
  };

  // =======================================================================
  // 2. HITUNG ARAH TAMPILAN AVATAR (BACK / FRONT / LEFT / RIGHT) & SVG
  // =======================================================================
  window.getRelativeAvatarView = function (avatarHeadingDeg, cameraBearingDeg) {
    const rel = (((Number(avatarHeadingDeg) || 0) - (Number(cameraBearingDeg) || 0)) % 360 + 360) % 360;
    if (rel >= 315 || rel < 45)  return 'back';  // membelakangi kamera, menghadap gedung
    if (rel >= 45 && rel < 135)  return 'right'; // tampak samping kanan
    if (rel >= 135 && rel < 225) return 'front'; // menghadap kamera
    return 'left';                               // tampak samping kiri
  };

  window.getPlayerRobloxSvg = function (w = 34, h = 42, labelText = 'SAYA', viewDir = 'back', isFollowActive = false) {
    const ringHtml = isFollowActive ? '<div class="qmaps-avatar-follow-ring"></div>' : '';
    const borderCol = isFollowActive ? '#22D3EE' : '#38BDF8';
    const badgeHint = isFollowActive ? `${labelText} • IKUTI KURSOR` : `${labelText} (KLIK)`;

    let bodySvg = '';
    if (viewDir === 'back') {
      // Tampak BELAKANG (membelakangi kamera, menghadap ke gedung/arah depan)
      bodySvg = `
        <rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/>
        <rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/>
        <rect x="13" y="17" width="22" height="17" rx="2" fill="#0369A1" stroke="#0F172A" stroke-width="1.2"/>
        <!-- Ransel / detail punggung -->
        <rect x="17" y="19.5" width="14" height="11" rx="2" fill="#1E293B" stroke="#0F172A" stroke-width="0.9"/>
        <rect x="20" y="21.5" width="8" height="2" rx="0.8" fill="#38BDF8"/>
        <rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0284C7" stroke="#0F172A" stroke-width="1"/>
        <rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0284C7" stroke="#0F172A" stroke-width="1"/>
        <!-- Belakang Kepala & Rambut penuh -->
        <rect x="15.5" y="4" width="17" height="13.5" rx="2.5" fill="#FDE68A" stroke="#78350F" stroke-width="1.1"/>
        <rect x="15" y="3.8" width="18" height="10.8" rx="2.2" fill="#0F172A"/>
      `;
    } else if (viewDir === 'left' || viewDir === 'right') {
      const flip = viewDir === 'left' ? 'transform="translate(48,0) scale(-1,1)"' : '';
      // Tampak SAMPING (saat memutari gedung)
      bodySvg = `
        <g ${flip}>
          <rect class="qmaps-p-leg-l" x="19" y="33" width="7.2" height="17" rx="1.6" fill="#0F172A" stroke="#020617" stroke-width="1"/>
          <rect class="qmaps-p-leg-r" x="22" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#0F172A" stroke-width="1"/>
          <rect x="16" y="17" width="15" height="17" rx="2" fill="#0284C7" stroke="#0F172A" stroke-width="1.2"/>
          <!-- Ransel di sisi belakang -->
          <rect x="12.5" y="19.5" width="5" height="10.5" rx="1.4" fill="#1E293B" stroke="#0F172A" stroke-width="0.9"/>
          <rect class="qmaps-p-arm-r" x="20.5" y="18" width="6.2" height="14.5" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
          <!-- Kepala Samping -->
          <rect x="16.5" y="4" width="15" height="13.5" rx="2.5" fill="#FDE68A" stroke="#78350F" stroke-width="1.1"/>
          <path d="M16 4 H31.5 V9 H23 V12.5 H16 Z" fill="#0F172A"/>
          <circle cx="28" cy="11.2" r="1.2" fill="#0F172A"/>
        </g>
      `;
    } else {
      // Tampak DEPAN (menghadap kamera)
      bodySvg = `
        <rect class="qmaps-p-leg-l" x="15.5" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#0F172A" stroke-width="1"/>
        <rect class="qmaps-p-leg-r" x="25.3" y="33" width="7.2" height="17" rx="1.6" fill="#1E293B" stroke="#0F172A" stroke-width="1"/>
        <rect x="13" y="17" width="22" height="17" rx="2" fill="#0284C7" stroke="#0F172A" stroke-width="1.2"/>
        <rect x="21" y="17" width="6" height="17" fill="#38BDF8" opacity="0.45"/>
        <rect class="qmaps-p-arm-l" x="6.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
        <rect class="qmaps-p-arm-r" x="35.5" y="17.5" width="6" height="15" rx="1.6" fill="#0369A1" stroke="#0F172A" stroke-width="1"/>
        <rect x="15.5" y="4" width="17" height="13.5" rx="2.5" fill="#FDE68A" stroke="#78350F" stroke-width="1.1"/>
        <path d="M15 7 Q24 1 33 7 L33 9 L15 9 Z" fill="#0F172A"/>
        <circle cx="20.5" cy="11" r="1.2" fill="#0F172A"/>
        <circle cx="27.5" cy="11" r="1.2" fill="#0F172A"/>
        <path d="M21 14 Q24 16 27 14" fill="none" stroke="#78350F" stroke-width="1.1" stroke-linecap="round"/>
      `;
    }

    return `
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <div style="margin-bottom:2px;padding:1px 7px;border-radius:999px;background:rgba(15,23,42,0.9);color:${borderCol};font-size:8px;font-weight:900;border:1px solid ${borderCol};white-space:nowrap;">
          ${badgeHint}
        </div>
        ${ringHtml}
        <svg viewBox="0 0 48 56" width="${w}" height="${h}"
             style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 4px 4px rgba(2,6,23,0.45));"
             xmlns="http://www.w3.org/2000/svg">
          <ellipse cx="24" cy="52" rx="11" ry="3.5" fill="#020617" opacity="0.38"/>
          ${bodySvg}
        </svg>
      </div>
    `;
  };

  // =======================================================================
  // 3. DETEKSI OCCLUSION (MOBIL & SECURITY TIDAK TEMBUS PANDANG DI BALIK GEDUNG)
  // =======================================================================
  window.isMarkerOccludedByWhBuilding = function (glMap, mLng, mLat) {
    if (!glMap || glMap.getZoom() < 13.5 || glMap.getPitch() < 18) return false;
    const bearingRad = ((glMap.getBearing() || 0) * Math.PI) / 180;
    // Vektor arah pandang kamera di koordinat peta (timur = sin, utara = cos)
    const lookX = Math.sin(bearingRad);
    const lookY = Math.cos(bearingRad);

    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    for (let i = 0; i < whList.length; i++) {
      const wh = whList[i];
      // Jarak marker relatif terhadap pusat gedung WH
      const dx = mLng - wh.lng;
      const dy = mLat - wh.lat;
      // Lewati jika marker jauh dari area gedung WH
      if (Math.abs(dx) > 0.00075 || Math.abs(dy) > 0.00075) continue;

      // Dot product terhadap arah pandang kamera: > 0 berarti marker di sisi BELAKANG gedung
      const depthFromWh = dx * lookX + dy * lookY;
      if (depthFromWh <= 0.00004) continue;

      // Cek apakah garis proyeksi layar marker jatuh di dalam siluet 3D gedung WH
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
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      // Tambahkan tinggi siluet gedung 3 lantai di atas titik dasar layar
      const topShiftPx = Math.max(45, (glMap.getZoom() - 13) * 28);
      if (pt.x >= minX - 10 && pt.x <= maxX + 10 && pt.y >= minY - topShiftPx && pt.y <= maxY + 6) {
        return true;
      }
    }
    return false;
  };

  // =======================================================================
  // 4. SVG PINTU MOBIL, KRU ROBLOX & KENDARAAN 3D
  // =======================================================================
  window.getParkedCarWithDoorSvg = function (w = 50, h = 58, isDoorOpen = false, isPolice = true) {
    const bodyColor = isPolice ? '#1E293B' : '#F1F5F9';
    const roofColor = isPolice ? '#F8FAFC' : '#E2E8F0';
    const doorCls = isDoorOpen ? 'qmaps-car-door-open' : '';
    return `
      <svg class="${doorCls}" viewBox="0 0 110 120" width="${w}" height="${h}"
           style="width:${w}px;height:${h}px;display:block;overflow:visible;filter:drop-shadow(0 6px 6px rgba(2,6,23,0.45));"
           xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.34"/>
        <rect class="qmaps-car-door-left" x="15" y="46" width="9" height="28" rx="3"
              fill="${roofColor}" stroke="#0F172A" stroke-width="2"/>
        <path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z"
              fill="${roofColor}" stroke="#1E293B" stroke-width="2"/>
        ${isPolice ? `
          <rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/>
          <rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/>
          <rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/>
        ` : ''}
        <path d="M30 29 Q55 22 80 29 L82 48 Q55 44 28 48 Z" fill="#0284C7" stroke="#0F172A" stroke-width="1.4"/>
        <path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="${bodyColor}"/>
        <text x="55" y="75" text-anchor="middle" fill="${isPolice ? '#F8FAFC' : '#0369A1'}"
              font-family="system-ui,sans-serif" font-weight="900" font-size="8.5">${isPolice ? 'POLICE' : 'ESSE'}</text>
      </svg>
    `;
  };

  window.getWhPlazaCrewSvg = function () {
    return `
      <svg viewBox="0 0 84 48" width="76" height="44" style="width:76px;height:44px;display:block;overflow:visible;filter:drop-shadow(0 3px 3px rgba(2,6,23,0.4));" xmlns="http://www.w3.org/2000/svg">
        <g class="qmaps-staff-walk">
          <ellipse cx="16" cy="43" rx="5.5" ry="2" fill="#020617" opacity="0.32"/>
          <rect x="12.5" y="33" width="3.2" height="9" rx="0.6" fill="#334155"/>
          <rect x="16.3" y="33" width="3.2" height="9" rx="0.6" fill="#334155"/>
          <rect x="11" y="22.5" width="10" height="10.8" rx="1.1" fill="#0284C7" stroke="#0C4A6E" stroke-width="0.8"/>
          <rect x="12.4" y="14.5" width="7.2" height="7.2" rx="1.1" fill="#FDE68A" stroke="#78350F" stroke-width="0.7"/>
        </g>
        <rect x="60" y="21" width="17" height="23" rx="1.4" fill="#1E293B" stroke="#0F172A" stroke-width="1"/>
        <rect x="63" y="24" width="11" height="8.5" rx="0.7" fill="#FEF08A"/>
        <rect x="57" y="18.5" width="23" height="3.5" rx="0.7" fill="#0284C7"/>
        <g class="qmaps-security-patrol">
          <ellipse cx="40" cy="43.5" rx="7.2" ry="2.4" fill="#020617" opacity="0.38"/>
          <rect x="35" y="33" width="4.2" height="10" rx="0.7" fill="#0F172A"/>
          <rect x="40.8" y="33" width="4.2" height="10" rx="0.7" fill="#0F172A"/>
          <rect x="33.5" y="21" width="13" height="12.2" rx="1.3" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.9"/>
          <rect x="40.5" y="24.2" width="2.8" height="2.8" rx="0.5" fill="#FACC15"/>
          <rect x="33.5" y="31.2" width="13" height="2" fill="#0F172A"/>
          <rect x="29.4" y="21.5" width="3.8" height="9.4" rx="0.8" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.7"/>
          <rect x="46.8" y="21.5" width="3.8" height="9.4" rx="0.8" fill="#1E3A8A" stroke="#0F172A" stroke-width="0.7" class="qmaps-guard-arm"/>
          <rect x="35" y="11.5" width="10" height="9.2" rx="1.3" fill="#FDE68A" stroke="#78350F" stroke-width="0.8"/>
          <circle cx="38" cy="15.5" r="1" fill="#0F172A"/>
          <circle cx="42" cy="15.5" r="1" fill="#0F172A"/>
          <path d="M37.8 18.2 Q40 19.6 42.2 18.2" fill="none" stroke="#78350F" stroke-width="0.9" stroke-linecap="round"/>
          <rect x="33.5" y="8" width="13" height="4" rx="0.9" fill="#0F172A"/>
          <rect x="32.2" y="11" width="15.6" height="1.6" rx="0.6" fill="#1E3A8A"/>
          <circle cx="40" cy="9.9" r="1.1" fill="#FACC15"/>
        </g>
      </svg>
    `;
  };

  window.getGoCarVan3DSvg = function (w = 50, h = 58) {
    return `
      <svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 6px 6px rgba(2,6,23,0.42));" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.32"/>
        <rect x="21" y="72" width="13" height="22" rx="5" fill="#0F172A"/>
        <rect x="76" y="72" width="13" height="22" rx="5" fill="#0F172A"/>
        <path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F1F5F9" stroke="#64748B" stroke-width="2"/>
        <path d="M30 27 Q55 21 80 27 L82 48 Q55 44 28 48 Z" fill="#0284C7" stroke="#0F172A" stroke-width="1.5"/>
        <text x="55" y="60" text-anchor="middle" fill="#0369A1" font-family="system-ui,sans-serif" font-weight="900" font-size="9.5">ESSE</text>
        <rect x="23" y="62" width="16" height="8" rx="3.5" fill="#EF4444"/>
        <rect x="71" y="62" width="16" height="8" rx="3.5" fill="#EF4444"/>
      </svg>
    `;
  };

  window.getPoliceCar3DSvg = function (w = 48, h = 56) {
    return `
      <svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 6px 6px rgba(2,6,23,0.42));" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="55" cy="96" rx="34" ry="12" fill="#020617" opacity="0.34"/>
        <path d="M22 52 Q24 24 36 20 L74 20 Q86 24 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#F8FAFC" stroke="#1E293B" stroke-width="2"/>
        <rect x="33" y="13" width="44" height="9" rx="4" fill="#0F172A"/>
        <rect x="35" y="14.5" width="16" height="6" rx="2.5" fill="#EF4444"/>
        <rect x="59" y="14.5" width="16" height="6" rx="2.5" fill="#2563EB"/>
        <path d="M20 55 L90 55 L90 80 Q90 88 79 88 L31 88 Q20 88 20 80 Z" fill="#1E293B"/>
        <text x="55" y="76" text-anchor="middle" fill="#F8FAFC" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5">POLICE</text>
      </svg>
    `;
  };

  window.getGoRideMotor3DSvg = function (w = 40, h = 48) {
    return `
      <svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;filter:drop-shadow(0 6px 5px rgba(2,6,23,0.4));" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="46" cy="92" rx="20" ry="10" fill="#020617" opacity="0.32"/>
        <rect x="39" y="62" width="14" height="28" rx="6" fill="#0F172A"/>
        <path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#0284C7" stroke="#082F49" stroke-width="1.8"/>
        <circle cx="46" cy="34" r="15" fill="#38BDF8" stroke="#0C4A6E" stroke-width="2"/>
      </svg>
    `;
  };

  window.getRedMotor3DSvg = function (w = 32, h = 38) {
    return `
      <svg viewBox="0 0 92 110" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg">
        <circle cx="46" cy="34" r="15" fill="#EF4444" stroke="#7F1D1D" stroke-width="2"/>
        <path d="M30 58 Q46 46 62 58 L58 80 L34 80 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.8"/>
      </svg>
    `;
  };

  window.getRedVan3DSvg = function (w = 36, h = 42) {
    return `
      <svg viewBox="0 0 110 120" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;" xmlns="http://www.w3.org/2000/svg">
        <path d="M22 52 Q24 22 36 18 L74 18 Q86 22 88 52 L90 78 Q90 88 79 88 L31 88 Q20 88 20 78 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="2"/>
        <text x="55" y="72" text-anchor="middle" fill="#FEE2E2" font-family="system-ui,sans-serif" font-weight="900" font-size="14">OFF</text>
      </svg>
    `;
  };

  // =======================================================================
  // 5. GEOMETRI, BADGE KPP, PARKIR AMAN & ANTI-TUMPUK BANGUNAN 3D
  // =======================================================================
  window.qmapsRectPoly = function (lng, lat, halfW, halfH) {
    return [[
      [lng - halfW, lat - halfH],
      [lng + halfW, lat - halfH],
      [lng + halfW, lat + halfH],
      [lng - halfW, lat + halfH],
      [lng - halfW, lat - halfH]
    ]];
  };

  window.getFastSideOffsetCoord = function (lng, lat, seedStr = '', stepDeg = 0.00016) {
    let hash = 0;
    const s = String(seedStr || '');
    for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
    const angle = ((Math.abs(hash) % 4) * 90 + 45) * (Math.PI / 180);
    return { lng: lng + Math.cos(angle) * stepDeg, lat: lat + Math.sin(angle) * stepDeg };
  };

  window.resolveSafeParkingCoord = function (lng, lat, seedStr = '', slotIndex = -1) {
    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    for (let i = 0; i < whList.length; i++) {
      const wh = whList[i];
      if (Math.abs(lng - wh.lng) < 0.00026 && Math.abs(lat - wh.lat) < 0.00022) {
        let hash = 0;
        const s = String(seedStr || 'CAR');
        for (let k = 0; k < s.length; k++) hash = ((hash << 5) - hash) + s.charCodeAt(k);
        const idx = slotIndex >= 0 ? slotIndex : (Math.abs(hash) % 5);
        const offsets = [-0.00018, -0.00009, 0.00009, 0.00018, 0.0000];
        return {
          lng: wh.lng + offsets[idx % offsets.length],
          lat: wh.lat - 0.00027,
          isParked: true,
          whCode: wh.code
        };
      }
    }
    return { lng, lat, isParked: false, whCode: null };
  };

  window.resolveNonOverlappingCoord = function (lng, lat, seedStr, occupied) {
    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    const hpList = window.QMAPS_HELIPAD_LOCATIONS || [];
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
        const cLng = lng + Math.cos(rad) * r;
        const cLat = lat + Math.sin(rad) * r;
        if (isFree(cLng, cLat)) return { lng: cLng, lat: cLat };
      }
    }
    return cand;
  };

  window.ensureKppPlanBadgeImage = function (glMap) {
    if (!glMap || glMap.hasImage('kpp-plan-badge')) return;
    const canvas = document.createElement('canvas');
    canvas.width = 96; canvas.height = 42;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#064E3B'; ctx.fillRect(45, 30, 6, 12);
    ctx.fillStyle = '#059669'; ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(4, 3, 88, 28, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 18px system-ui,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('KPP', 48, 17.5);
    const imgData = ctx.getImageData(0, 0, 96, 42);
    glMap.addImage('kpp-plan-badge', { width: 96, height: 42, data: new Uint8Array(imgData.data.buffer) });
  };

  window.resolveOutletPalette = function (o) {
    const isKpp = String(o.kppStatus || '').trim().toUpperCase() === 'KPP';
    const isTarget = Boolean(window.state?.selectedTargetOutletId && String(window.state.selectedTargetOutletId) === String(o.id));
    if (isTarget) return { isKpp, isTarget: true,  dot: '#0284C7', wall: '#F0F9FF', roof1: '#0369A1', roof2: '#0284C7', roof3: '#38BDF8', wallH: 10 };
    if (isKpp || o.status === 'Sukses') return { isKpp, isTarget: false, dot: '#10B981', wall: '#F8FAFC', roof1: '#047857', roof2: '#059669', roof3: '#34D399', wallH: 8.5 };
    if (o.status === 'Pending') return { isKpp, isTarget: false, dot: '#F59E0B', wall: '#FFFBEB', roof1: '#B45309', roof2: '#D97706', roof3: '#FBBF24', wallH: 7.5 };
    return { isKpp, isTarget: false, dot: '#EF4444', wall: '#FFFFFF', roof1: '#991B1B', roof2: '#DC2626', roof3: '#F87171', wallH: 7 };
  };

  // =======================================================================
  // 6. GEOJSON GEDUNG 3D (WH 3 LANTAI + AREA PARKIR & OUTLET TOKO BERATAP)
  // =======================================================================
  window.buildWh3DBuildingsGeoJson = function () {
    const features = [];
    const rp = window.qmapsRectPoly;
    window.QMAPS_WAREHOUSE_LOCATIONS.forEach(wh => {
      const lng = wh.lng, lat = wh.lat;
      const props = { code: wh.code, name: wh.name, lat, lng };
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, 0.00024, 0.00019) }, properties: { ...props, color: '#E2E8F0', base: 0,    height: 0.7  } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat - 0.00027, 0.00025, 0.00009) }, properties: { ...props, color: '#475569', base: 0, height: 0.35 } });
      [-0.000135, -0.000045, 0.000045, 0.000135].forEach(dx => {
        features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng + dx, lat - 0.00027, 0.000005, 0.000075) }, properties: { ...props, color: '#FFFFFF', base: 0.35, height: 0.48 } });
      });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W, WH_HALF_H) }, properties: { ...props, color: '#F8FAFC', base: 0.7,  height: 8    } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W + 0.000005, WH_HALF_H + 0.000005) }, properties: { ...props, color: '#0284C7', base: 8,  height: 10.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W - 0.000005, WH_HALF_H - 0.000005) }, properties: { ...props, color: '#F1F5F9', base: 10.5, height: 18 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W, WH_HALF_H) }, properties: { ...props, color: '#38BDF8', base: 18,   height: 20.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W - 0.00001, WH_HALF_H - 0.00001) }, properties: { ...props, color: '#E2E8F0', base: 20.5, height: 28   } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, WH_HALF_W, WH_HALF_H) }, properties: { ...props, color: '#0F172A', base: 28,   height: 30.5 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(lng, lat, 0.00006, 0.00005) }, properties: { ...props, color: '#334155', base: 30.5, height: 35   } });
    });
    return { type: 'FeatureCollection', features };
  };

  window.buildWhPointsGeoJson = function () {
    return {
      type: 'FeatureCollection',
      features: window.QMAPS_WAREHOUSE_LOCATIONS.map(wh => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [wh.lng, wh.lat] },
        properties: { code: wh.code, name: wh.name, label: `${wh.code} • WH`, lat: wh.lat, lng: wh.lng }
      }))
    };
  };

  window.buildOutletsPointGeoJson = function (outlets, subFilter = 'ALL') {
    const features = [];
    const whList = window.QMAPS_WAREHOUSE_LOCATIONS || [];
    (outlets || []).forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      const pal = window.resolveOutletPalette(o);
      if (subFilter === 'KPP' && !pal.isKpp) return;
      if (subFilter === 'NON_KPP' && pal.isKpp) return;
      const rawLng = Number(o.lng), rawLat = Number(o.lat);
      let side = window.getFastSideOffsetCoord(rawLng, rawLat, o.id, 0.00014);

      for (const w of whList) {
        if (Math.hypot(side.lng - w.lng, side.lat - w.lat) < 0.00046) {
          side = { lng: w.lng - 0.00054, lat: w.lat + 0.00024 };
          break;
        }
      }

      const idStr = String(o.id || '').trim(), nameStr = String(o.name || o.company || '-').trim();
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [side.lng, side.lat] },
        properties: {
          id: idStr, name: nameStr,
          labelText: nameStr !== idStr ? `${idStr}\n${nameStr}` : idStr,
          reg: String(o.reg || '-'), status: String(o.status || '-'),
          color: pal.dot, isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0,
          lat: rawLat, lng: rawLng
        }
      });
    });
    return { type: 'FeatureCollection', features };
  };

  window.buildOutlets3DBuildingsGeoJson = function (glMap, outlets, subFilter = 'ALL') {
    const features = [];
    if (!glMap || glMap.getZoom() < 13.8) return { type: 'FeatureCollection', features };
    const bounds = glMap.getBounds();
    const padLng = Math.max(0.004, (bounds.getEast() - bounds.getWest()) * 0.18);
    const padLat = Math.max(0.004, (bounds.getNorth() - bounds.getSouth()) * 0.18);
    const minLng = bounds.getWest() - padLng, maxLng = bounds.getEast() + padLng;
    const minLat = bounds.getSouth() - padLat, maxLat = bounds.getNorth() + padLat;
    const occupied = [];
    const rp = window.qmapsRectPoly;

    for (let i = 0; i < (outlets || []).length; i++) {
      if (occupied.length >= 180) break;
      const o = outlets[i];
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) continue;
      const rawLng = Number(o.lng), rawLat = Number(o.lat);
      if (rawLng < minLng || rawLng > maxLng || rawLat < minLat || rawLat > maxLat) continue;
      const pal = window.resolveOutletPalette(o);
      if (subFilter === 'KPP' && !pal.isKpp) continue;
      if (subFilter === 'NON_KPP' && pal.isKpp) continue;

      const pos = window.resolveNonOverlappingCoord(rawLng, rawLat, o.id, occupied);
      occupied.push(pos);
      const baseH = pal.wallH;
      const baseProps = {
        id: String(o.id || '').trim(), name: String(o.name || o.company || '-').trim(),
        reg: String(o.reg || '-'), status: String(o.status || '-'),
        isKpp: pal.isKpp ? 1 : 0, isTarget: pal.isTarget ? 1 : 0,
        lat: rawLat, lng: rawLng
      };
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000042, 0.000034) }, properties: { ...baseProps, color: pal.wall,  base: 0,           height: baseH } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000054, 0.000044) }, properties: { ...baseProps, color: pal.roof1, base: baseH,       height: baseH + 1.4 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000036, 0.000028) }, properties: { ...baseProps, color: pal.roof2, base: baseH + 1.4, height: baseH + 3.0 } });
      features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rp(pos.lng, pos.lat, 0.000020, 0.000014) }, properties: { ...baseProps, color: pal.roof3, base: baseH + 3.0, height: baseH + 4.2 } });
    }
    return { type: 'FeatureCollection', features };
  };
})();