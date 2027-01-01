// QMAPS MODULE: MOBILE USER INFO (COMPACT + IG VERIFIED + INSTANT MAP + 5-MIN AUTO SYNC)
(function () {
  window.__QMAPS_MOB_USER_INFO_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const K_USER = 'qmaps_logged_user', K_TOK = 'qmaps_session_token', SYNC_MS = 5 * 60 * 1000;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  let mapZ = 16, gpsWatchId = null, syncTimer = null, lastSyncAt = 0, lastSyncKey = '';

  const VER_SVG = `<svg class="mu-ig" viewBox="0 0 24 24" aria-label="Verified"><path fill="#0095f6" d="M12 2.2l2.3 1.7 2.8-.2 1.2 2.6 2.5 1.4-.4 2.8 1.4 2.5-1.9 2.1.1 2.9-2.8.8-1.5 2.4-2.7-.8-2.4 1.5-2.1-1.9-2.9.1-.8-2.8-2.4-1.5.8-2.7-1.5-2.4 1.9-2.1-.1-2.9 2.8-.8L7.3 2.7l2.7.8z"/><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m8.4 12.2 2.4 2.4 4.8-5"/></svg>`;

  const CSS = `
    @keyframes muSpin{to{transform:rotate(360deg)}}
    .mu-spin{animation:muSpin .75s linear infinite}
    .mu-w{display:flex;flex-direction:column;gap:6px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#f8fafc}
    .mu-w *{box-sizing:border-box;font-family:inherit!important}
    .mu-hero{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;padding:10px 8px 9px;border-radius:12px;background:rgba(15,28,50,.68);border:1px solid rgba(56,189,248,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
    .mu-hbtn{position:absolute;top:8px;padding:4px 10px;border-radius:99px;font-size:9px;font-weight:700;cursor:pointer;border:1px solid transparent;transition:transform .12s;white-space:nowrap}
    .mu-hbtn:active{transform:scale(.95)}
    .mu-hbtn.ph{left:8px;background:linear-gradient(135deg,rgba(14,165,233,.48),rgba(2,132,199,.7));border-color:rgba(125,211,252,.65);color:#fff}
    .mu-hbtn.so{right:8px;background:rgba(190,18,60,.42);border-color:rgba(251,113,133,.62);color:#ffe4e6}
    .mu-ava{width:54px;height:54px;border-radius:50%;padding:2px;background:linear-gradient(135deg,#38bdf8,#3b82f6);box-shadow:0 0 14px rgba(56,189,248,.42);margin-bottom:5px}
    .mu-ava img,.mu-ava-ph{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;border:1.8px solid #0b162c}
    .mu-ava-ph{background:#0f172a;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;color:#7dd3fc}
    .mu-nmrow{display:inline-flex;align-items:center;justify-content:center;gap:4px;max-width:100%}
    .mu-nm{font-size:12.5px;font-weight:800;color:#fff;letter-spacing:.04em;text-transform:uppercase;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .mu-ig{width:14px;height:14px;flex-shrink:0;filter:drop-shadow(0 0 5px rgba(0,149,246,.55))}
    .mu-pos{font-size:8.5px;font-weight:800;color:#fbbf24;letter-spacing:.07em;text-transform:uppercase;margin-top:1px}
    .mu-cnt{display:grid;grid-template-columns:1fr 1fr;gap:6px}
    .mu-crow{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:10px;background:rgba(15,28,50,.68);border:1px solid rgba(56,189,248,.18);font-size:9.2px;font-weight:700;color:#e2e8f0;text-decoration:none;min-width:0}
    .mu-crow span.tx{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .mu-cic{width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0}
    .mu-cic.wa{background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.45);color:#34d399}
    .mu-cic.em{background:rgba(56,189,248,.16);border:1px solid rgba(125,211,252,.45);color:#7dd3fc}
    .mu-cic svg{width:10.5px;height:10.5px;stroke:currentColor;fill:none;stroke-width:2.1}
    .mu-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}
    .mu-box{padding:5.5px 9px;border-radius:9px;background:rgba(15,28,50,.68);border:1px solid rgba(56,189,248,.18);min-width:0}
    .mu-k{display:block;font-size:7px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#7dd3fc;margin-bottom:1px}
    .mu-v{display:block;font-size:9.8px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mu-mapc{border-radius:11px;background:rgba(15,28,50,.68);border:1px solid rgba(56,189,248,.22);overflow:hidden}
    .mu-maphd{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 9px}
    .mu-maphd b{font-size:9.5px;color:#7dd3fc;font-weight:700}
    .mu-coord{font-size:8px;font-weight:700;color:#fbbf24;padding:2px 7px;border-radius:99px;background:rgba(2,6,23,.68);border:1px solid rgba(56,189,248,.3)}
    .mu-mapv{position:relative;height:clamp(150px,26vh,200px);background:#09111e;overflow:hidden;border-top:1px solid rgba(56,189,248,.16)}
    .mu-mapg{position:absolute;display:grid;grid-template-columns:repeat(3,256px);grid-template-rows:repeat(3,256px);width:768px;height:768px;pointer-events:none;filter:invert(92%) hue-rotate(185deg) brightness(86%) contrast(96%)}
    .mu-mapg img{width:256px;height:256px;display:block}
    .mu-pin{position:absolute;left:50%;top:50%;transform:translate(-50%,-88%);width:28px;height:34px;display:flex;align-items:flex-start;justify-content:center;pointer-events:none;z-index:4;filter:drop-shadow(0 3px 6px rgba(0,0,0,.7))}
    .mu-pin-bg{position:absolute;inset:0;width:28px;height:34px}
    .mu-pin-av{position:relative;margin-top:3.5px;width:18px;height:18px;border-radius:50%;overflow:hidden;background:#0f172a;border:1.5px solid #fff;display:flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:800;color:#7dd3fc}
    .mu-pin-av img{width:100%;height:100%;object-fit:cover;display:block}
    .mu-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:9.5px;color:#94a3b8;background:#09111e;z-index:3;text-align:center;padding:8px}
    .mu-zm{position:absolute;left:7px;top:7px;display:flex;flex-direction:column;border-radius:6px;overflow:hidden;border:1px solid rgba(148,163,184,.35);z-index:5}
    .mu-zm button{width:22px;height:22px;border:none;background:rgba(15,23,42,.88);color:#e2e8f0;font-size:13px;font-weight:700;cursor:pointer;line-height:1}
    .mu-zm button:first-child{border-bottom:1px solid rgba(148,163,184,.28)}
    .mu-rec{position:absolute;right:7px;bottom:7px;width:26px;height:26px;border-radius:6px;border:1px solid rgba(56,189,248,.48);background:rgba(15,23,42,.88);color:#7dd3fc;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:5}
    .mu-rec:disabled{opacity:.65;cursor:wait}
    .mu-rec svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2}
    .mu-foot{display:flex;align-items:center;justify-content:center;gap:6px;padding:2px 0 0;font-size:8.5px;font-weight:700;color:#93c5fd;letter-spacing:.03em}
    .mu-foot img{width:16px;height:16px;object-fit:contain}
  `;

  const getCoords = () => {
    const la = Number(window.state?.lat), ln = Number(window.state?.lng);
    const ok = Number.isFinite(la) && Number.isFinite(ln) && (la !== 0 || ln !== 0);
    return ok ? { lat: la, lng: ln, ok: true } : { lat: null, lng: null, ok: false };
  };

  const paintMap = box => {
    const v = box.querySelector('#muMapV'), g = box.querySelector('#muMapG'), ct = box.querySelector('#muCoord'), emp = box.querySelector('#muMapEmp');
    if (!v || !g) return;
    const { lat, lng, ok } = getCoords();
    if (!ok) { if (emp) emp.style.display = 'flex'; if (ct) ct.textContent = 'Mencari GPS...'; return; }
    if (emp) emp.style.display = 'none';
    const n = Math.pow(2, mapZ);
    const xf = ((lng + 180) / 360) * n, yf = ((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * n;
    const tx = Math.floor(xf), ty = Math.floor(yf), fx = xf - tx, fy = yf - ty, key = `${mapZ}/${tx}/${ty}`;
    if (g.dataset.key !== key) {
      g.dataset.key = key; let html = '';
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = ((tx + dx) % n + n) % n, cy = Math.max(0, Math.min(n - 1, ty + dy));
        html += `<img src="https://tile.openstreetmap.org/${mapZ}/${cx}/${cy}.png" alt="">`;
      }
      g.innerHTML = html;
    }
    g.style.left = `${(v.clientWidth || 300) / 2 - (256 + fx * 256)}px`;
    g.style.top = `${(v.clientHeight || 175) / 2 - (256 + fy * 256)}px`;
    if (ct) ct.textContent = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  };

  const syncLocationToOrgUser = async (lat, lng, u, force = false) => {
    const nik = String(u?.nik || window.state?.currentUser?.nik || '').trim();
    if (!nik || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    const now = Date.now(), key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    if (!force && (now - lastSyncAt < SYNC_MS) && key === lastSyncKey) return false;
    lastSyncAt = now; lastSyncKey = key;
    try {
      const updated = { ...(u || {}), lat, lng };
      localStorage.setItem(K_USER, JSON.stringify(updated));
      if (window.state?.currentUser) { window.state.currentUser.lat = lat; window.state.currentUser.lng = lng; }
    } catch {}
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem(K_TOK) || 'QMAPS_SYNC_2027'}` };
    const body = JSON.stringify({ nik, lat: String(lat), lng: String(lng), deviceId: window.state?.deviceId || '' });
    const targets = [
      { url: `${API_BASE}/api/users/${encodeURIComponent(nik)}/location`, method: 'POST' },
      { url: `${API_BASE}/api/users/${encodeURIComponent(nik)}`, method: 'PATCH' },
      { url: `${API_BASE}/api/users/location`, method: 'POST' }
    ];
    for (const t of targets) {
      try {
        const r = await fetch(t.url, { method: t.method, headers, body });
        if (r.ok) { window.syncLiveActiveUsersFromServer?.(); return true; }
      } catch {}
    }
    return false;
  };

  const trackLiveGps = (box, forceHigh = true, manualClick = false, user = null) => {
    window.startLiveGpsTracking?.(forceHigh);
    if (!navigator.geolocation) return;
    const recBtn = box.querySelector('#muRec'), recSvg = recBtn?.querySelector('svg'), ct = box.querySelector('#muCoord');
    if (manualClick) { if (recBtn) recBtn.disabled = true; recSvg?.classList.add('mu-spin'); if (ct) ct.textContent = 'Sync lokasi...'; }
    const doneUi = () => { if (recBtn) recBtn.disabled = false; recSvg?.classList.remove('mu-spin'); };
    const apply = async (pos, forceServer = false) => {
      if (!pos?.coords) return doneUi();
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      window.state = window.state || {};
      window.state.lat = lat; window.state.lng = lng; window.state.gpsLocked = true;
      paintMap(box);
      await syncLocationToOrgUser(lat, lng, user, forceServer);
      if (manualClick) doneUi();
    };
    const onErr = () => {
      const { ok } = getCoords(), emp = box.querySelector('#muMapEmp');
      if (!ok) { if (ct) ct.textContent = 'GPS belum aktif'; if (emp) emp.textContent = 'Aktifkan izin lokasi untuk melihat peta'; }
      if (manualClick) doneUi();
    };
    navigator.geolocation.getCurrentPosition(pos => apply(pos, manualClick || (Date.now() - lastSyncAt >= SYNC_MS)), onErr, { enableHighAccuracy: forceHigh, timeout: 10000, maximumAge: manualClick ? 0 : 30000 });
    if (gpsWatchId !== null) navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = navigator.geolocation.watchPosition(pos => apply(pos, false), onErr, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    if (syncTimer !== null) clearInterval(syncTimer);
    syncTimer = setInterval(() => {
      navigator.geolocation.getCurrentPosition(pos => apply(pos, true), () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    }, SYNC_MS);
  };

  window.renderMobileUserInfo = function (container, user) {
    if (!container) return;
    if (!document.getElementById('qmMobUserCss')) {
      const s = document.createElement('style'); s.id = 'qmMobUserCss'; s.textContent = CSS; document.head.appendChild(s);
    }
    const u = user || window.state?.currentUser || {};
    const nm = String(u.name || u.nik || '-'), pos = String(u.position || '-');
    const wa = String(u.whatsapp || u.phone || '-'), em = String(u.email || '-');
    const init = esc(nm.trim().charAt(0).toUpperCase() || '?');
    const ava = u.profileUrl ? `<img src="${esc(u.profileUrl)}" alt="${esc(nm)}">` : `<div class="mu-ava-ph">${init}</div>`;
    const pinAv = u.profileUrl ? `<img src="${esc(u.profileUrl)}" alt="">` : init;
    const waClean = wa.replace(/\D+/g, '').replace(/^0/, '62');
    const c = getCoords();

    container.innerHTML = `
      <div class="mu-w">
        <div class="mu-hero">
          <button type="button" class="mu-hbtn ph" id="muPhotoBtn">Ganti Foto</button>
          <button type="button" class="mu-hbtn so" id="muOutBtn">Sign-Out</button>
          <div class="mu-ava">${ava}</div>
          <div class="mu-nmrow"><span class="mu-nm">${esc(nm)}</span>${VER_SVG}</div>
          <div class="mu-pos">${esc(pos)}</div>
        </div>
        <div class="mu-cnt">
          <a class="mu-crow" href="${waClean ? `https://wa.me/${waClean}` : '#'}" target="_blank" rel="noopener">
            <span class="mu-cic wa"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></svg></span>
            <span class="tx">${esc(wa)}</span>
          </a>
          <a class="mu-crow" href="${em !== '-' ? `mailto:${esc(em)}` : '#'}">
            <span class="mu-cic em"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="m3 7 9 6 9-6"/></svg></span>
            <span class="tx">${esc(em)}</span>
          </a>
        </div>
        <div class="mu-grid">
          <div class="mu-box"><span class="mu-k">NIK / EMP NO.</span><span class="mu-v">${esc(u.nik || '-')}</span></div>
          <div class="mu-box"><span class="mu-k">REGION</span><span class="mu-v">${esc(u.region || '-')}</span></div>
          <div class="mu-box"><span class="mu-k">UNIT</span><span class="mu-v">${esc(String(u.unit || pos).toUpperCase())}</span></div>
          <div class="mu-box"><span class="mu-k">AMO</span><span class="mu-v">${esc(u.amo || u.region || '-')}</span></div>
          <div class="mu-box"><span class="mu-k">WAREHOUSE</span><span class="mu-v">${esc(u.wh || '-')}</span></div>
          <div class="mu-box"><span class="mu-k">LOGIN DATE</span><span class="mu-v">${esc(u.loginDate || '-')}</span></div>
        </div>
        <div class="mu-mapc">
          <div class="mu-maphd"><b>▸ My Location</b><span class="mu-coord" id="muCoord">${c.ok ? `${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}` : 'Mencari GPS...'}</span></div>
          <div class="mu-mapv" id="muMapV">
            <div class="mu-mapg" id="muMapG"></div>
            <div class="mu-empty" id="muMapEmp" style="display:${c.ok ? 'none' : 'flex'}">Mendeteksi lokasi GPS terkini...</div>
            <div class="mu-pin">
              <svg class="mu-pin-bg" viewBox="0 0 30 36"><path d="M15 0C6.7 0 0 6.7 0 15c0 10.5 15 21 15 21s15-10.5 15-21C30 6.7 23.3 0 15 0z" fill="#ea580c" stroke="#fff" stroke-width="1.6"/></svg>
              <span class="mu-pin-av">${pinAv}</span>
            </div>
            <div class="mu-zm"><button type="button" id="muZIn">+</button><button type="button" id="muZOut">−</button></div>
            <button type="button" class="mu-rec" id="muRec" title="Force Update Lokasi">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path stroke-linecap="round" d="M12 2v3m0 14v3M2 12h3m14 0h3"/><circle cx="12" cy="12" r="8"/></svg>
            </button>
          </div>
        </div>
        <div class="mu-foot"><img src="assets/ry-cube.png" alt="RY"><span>Enterprise Q-Maps Architecture</span></div>
      </div>
    `;

    container.querySelector('#muPhotoBtn')?.addEventListener('click', () => {
      if (typeof window.openProfileCameraModal === 'function') window.openProfileCameraModal();
      else window.loadExternalScriptOnce?.('js/profile-camera.js?v=20270102').then(() => window.openProfileCameraModal?.()).catch(() => {});
    });
    container.querySelector('#muOutBtn')?.addEventListener('click', () => {
      if (!confirm('Sign out dari akun ini?')) return;
      if (gpsWatchId !== null) navigator.geolocation?.clearWatch(gpsWatchId);
      if (syncTimer !== null) clearInterval(syncTimer);
      localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload();
    });
    container.querySelector('#muZIn')?.addEventListener('click', () => { mapZ = Math.min(18, mapZ + 1); paintMap(container); });
    container.querySelector('#muZOut')?.addEventListener('click', () => { mapZ = Math.max(10, mapZ - 1); paintMap(container); });
    container.querySelector('#muRec')?.addEventListener('click', () => { mapZ = 16; trackLiveGps(container, true, true, u); });
    requestAnimationFrame(() => {
      paintMap(container);
      if (c.ok) syncLocationToOrgUser(c.lat, c.lng, u, false);
      trackLiveGps(container, true, false, u);
    });
  };
})();
