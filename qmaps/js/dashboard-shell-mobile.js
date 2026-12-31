// QMAPS MOBILE SHELL - Lightweight + Centered Home + 3D Marble Slider
(function () {
  window.__QMAPS_MOBILE_SHELL_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const API_INPUT = `${API_BASE}/api/mobile/input`, API_STOCK = `${API_BASE}/api/dep_stock_status`, API_PROD = `${API_BASE}/api/product_detail`;
  const K_USER = 'qmaps_logged_user', K_TOK = 'qmaps_session_token', K_DRAFTS = 'qm_mob_drafts', K_STOCK = 'qm_mob_stock_cache';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const todayWita = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  const nowWita = () => new Date(Date.now() + 8 * 36e5).toISOString().replace('T', ' ').slice(0, 19);
  const authH = () => ({ 'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem(K_TOK) || 'QMAPS_SYNC_2027'}` });
  const toast = (m, t = 'success') => window.showToast?.(m, t);

  let isMounted = false, curUser = null, photoCall = '', photoKpp = '', stockCache = [], mapTimer = null;

  const CSS = `
  #mobShell{position:fixed;inset:0;display:flex;flex-direction:column;background:#eef3f8;color:#0f172a;font-family:'Courier New',Courier,monospace;z-index:50}
  #mobShell *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .ms-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(8px,env(safe-area-inset-top)) 12px 8px;background:linear-gradient(120deg,#0c2244,#173d74 55%,#2563eb);color:#fff;border-bottom:1px solid #4a7db8;flex-shrink:0}
  .ms-top b{color:#fcd34d}.ms-dot{width:8px;height:8px;border-radius:50%;background:#34d399;display:inline-block;flex-shrink:0}.ms-dot.off{background:#fb7185}
  .ms-sync{background:rgba(255,255,255,.16);border:1px solid rgba(191,219,254,.5);color:#fff;font-size:10px;font-weight:700;padding:4px 9px;border-radius:6px;cursor:pointer;font-family:inherit}
  .ms-main{flex:1;overflow-y:auto;padding:12px 12px 82px;max-width:560px;width:100%;margin:0 auto;display:flex;flex-direction:column}
  #msTab-home{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:14px;padding:6px 0}
  /* HOME HERO CARD (Q-MAPS THEME) */
  .ms-hero{width:100%;background:linear-gradient(145deg,#0c2244 0%,#173d74 52%,#2563eb 100%);color:#fff;border-radius:24px;padding:18px 16px 22px;position:relative;box-shadow:0 16px 32px rgba(12,34,68,.28),inset 0 1px 0 rgba(255,255,255,.28);border:1px solid rgba(147,197,253,.35)}
  .ms-hrow{display:flex;align-items:center;gap:11px}
  .ms-ava{width:52px;height:52px;border-radius:50%;overflow:hidden;border:2px solid rgba(252,211,77,.85);background:#0f2952;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;color:#fcd34d;flex-shrink:0;box-shadow:0 4px 12px rgba(0,0,0,.3)}
  .ms-ava img{width:100%;height:100%;object-fit:cover;display:block}
  .ms-hic{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.16);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:14px;flex-shrink:0}
  .ms-hpill{display:block;width:fit-content;margin:14px auto 12px;padding:4px 14px;border-radius:99px;background:rgba(255,255,255,.18);border:1px solid rgba(191,219,254,.35);font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#e0f2fe}
  .ms-pgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center}
  .ms-pitem small{display:block;font-size:8.5px;color:#bfdbfe;margin-bottom:3px;letter-spacing:.03em}
  .ms-pitem strong{font-size:19px;font-weight:700;color:#fff;line-height:1;font-variant-numeric:tabular-nums}
  .ms-hmeta{margin-top:14px;padding-top:10px;border-top:1px dashed rgba(191,219,254,.28);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:9.5px;color:#dbeafe}
  .ms-hmeta b{color:#fcd34d}
  .ms-notch{position:absolute;left:50%;bottom:-14px;transform:translateX(-50%);width:30px;height:30px;border-radius:50%;background:#173d74;border:3px solid #eef3f8;color:#fcd34d;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 4px 10px rgba(12,34,68,.3)}
  /* 3D ANALOG MARBLE SLIDER */
  .ms-mwrap{width:100%;max-width:300px;margin-top:10px;text-align:center}
  .ms-mtrack{position:relative;height:54px;border-radius:99px;background:linear-gradient(180deg,#0c2244 0%,#173d74 52%,#1d4b8a 100%);border:1.5px solid #60a5fa;box-shadow:inset 0 5px 12px rgba(2,8,23,.68),inset 0 -2px 5px rgba(147,197,253,.28),0 8px 18px rgba(12,34,68,.24);padding:5px;display:flex;align-items:center;justify-content:center;user-select:none;touch-action:none;cursor:pointer;overflow:hidden}
  .ms-mtrack.is-on{background:linear-gradient(180deg,#064e3b 0%,#059669 55%,#10b981 100%);border-color:#6ee7b7}
  .ms-mlbl{font-size:10px;font-weight:700;letter-spacing:.14em;color:#dbeafe;text-transform:uppercase;pointer-events:none;transition:opacity .2s}
  .ms-marble{position:absolute;left:5px;top:5px;width:42px;height:42px;border-radius:50%;cursor:grab;background:radial-gradient(circle at 32% 28%,#fff 0%,#e0f2fe 16%,#38bdf8 44%,#1d4b8a 78%,#071429 100%);box-shadow:0 6px 14px rgba(0,0,0,.48),inset -4px -5px 9px rgba(2,8,23,.55),inset 3px 3px 7px rgba(255,255,255,.85);transition:transform .26s cubic-bezier(.22,1,.36,1)}
  .ms-marble::after{content:"";position:absolute;top:7px;left:10px;width:13px;height:7px;border-radius:50%;background:rgba(255,255,255,.82);transform:rotate(-28deg);filter:blur(.6px)}
  .ms-marble.drag{transition:none;cursor:grabbing}
  .ms-mhint{font-size:9px;color:#64748b;margin-top:6px;letter-spacing:.06em}
  /* CARDS & FORMS */
  .ms-card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:11px;margin-bottom:9px;box-shadow:0 1px 2px rgba(15,23,42,.05)}
  .ms-card h3{font-size:11.5px;font-weight:700;color:#123568;margin:0 0 7px;text-transform:uppercase;border-bottom:1px dashed #cbd5e1;padding-bottom:4px}
  .ms-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:9px}
  .ms-lbl{display:block;font-size:10px;font-weight:700;color:#334155;margin:7px 0 2px}
  .ms-in{width:100%;padding:8px 9px;border:1px solid #94a3b8;border-radius:6px;font-size:12.5px;background:#fff;color:#0f172a;font-family:inherit}
  .ms-btn{width:100%;padding:9px;border:none;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;margin-top:8px;font-family:inherit}
  .ms-pri{background:#1d4b8a;color:#fff}.ms-ok{background:#059669;color:#fff}.ms-out{background:#f8fafc;color:#1e293b;border:1px solid #94a3b8}.ms-err{background:#dc2626;color:#fff}
  .ms-item{border:1px solid #e2e8f0;border-radius:6px;padding:8px;margin-bottom:6px;background:#f8fafc;font-size:11px}
  .ms-row{display:flex;justify-content:space-between;align-items:center;gap:6px}
  .ms-pill{font-size:9px;font-weight:700;padding:2px 6px;border-radius:4px}.p-ok{background:#dcfce7;color:#166534}.p-wait{background:#fef3c7;color:#92400e}
  .ms-thumb{width:100%;max-height:130px;object-fit:cover;border-radius:6px;margin-top:6px;border:1px solid #cbd5e1;display:none}
  .ms-map{width:100%;height:230px;border-radius:8px;overflow:hidden;border:1px solid #64748b;background:#070d18;position:relative}
  .ms-map img{width:100%;height:100%;object-fit:cover;display:block}.ms-pin{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#38bdf8;border:2px solid #fff;box-shadow:0 0 12px #38bdf8}
  /* FLOATING PILL NAV */
  .ms-nav-wrap{position:fixed;left:0;right:0;bottom:max(8px,env(safe-area-inset-bottom));z-index:60;padding:0 10px;pointer-events:none}
  .ms-nav{pointer-events:auto;max-width:520px;margin:0 auto;display:grid;grid-template-columns:repeat(6,1fr);background:linear-gradient(90deg,#0c2244,#173d74 50%,#2563eb);border:1px solid rgba(147,197,253,.4);border-radius:99px;padding:7px 6px;box-shadow:0 10px 26px rgba(12,34,68,.38)}
  .ms-nav button{background:none;border:none;color:rgba(255,255,255,.72);font-size:8px;font-weight:700;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;padding:2px 0;font-family:inherit;border-radius:12px}
  .ms-nav button.act{color:#fcd34d}.ms-nav svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2}
  .ms-hide{display:none!important}
  `;

  const HTML = `
  <div id="mobShell">
    <header class="ms-top">
      <div style="display:flex;align-items:center;gap:7px;min-width:0;font-size:10.5px">
        <span id="msNetDot" class="ms-dot"></span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Hi, <b id="msHdrName">-</b></span>
      </div>
      <button type="button" id="msSyncBtn" class="ms-sync">↻ Sync (<span id="msSyncCnt">0</span>)</button>
    </header>
    <main class="ms-main">
      <section id="msTab-home">
        <div class="ms-hero">
          <div class="ms-hrow">
            <div class="ms-ava" id="msHomeAva">?</div>
            <div style="flex:1;min-width:0">
              <div id="msHomeName" style="font-size:14px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">-</div>
              <div id="msHomePos" style="font-size:10px;color:#bfdbfe;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">-</div>
            </div>
            <button type="button" class="ms-hic" title="Sync Data" onclick="document.getElementById('msSyncBtn').click()">↻</button>
            <button type="button" class="ms-hic" title="User Info" onclick="switchMobileTab('user')">👤</button>
          </div>
          <span class="ms-hpill">Performance Overview</span>
          <div class="ms-pgrid">
            <div class="ms-pitem"><small>Pending</small><strong id="msPend">0</strong></div>
            <div class="ms-pitem"><small>Terkirim</small><strong id="msSent">0</strong></div>
            <div class="ms-pitem"><small>Callsheet</small><strong id="msCallCnt">0</strong></div>
            <div class="ms-pitem"><small>KPP</small><strong id="msKppCnt">0</strong></div>
          </div>
          <div class="ms-hmeta">
            <span>NIK: <b id="msHomeNik">-</b></span>
            <span>WH: <b id="msHomeWh">-</b></span>
            <span>REG: <b id="msHomeReg">-</b></span>
          </div>
          <button type="button" class="ms-notch" title="Buka Callsheet" onclick="switchMobileTab('callsheet')">^</button>
        </div>
        <div class="ms-mwrap">
          <div id="msMarbleTrack" class="ms-mtrack">
            <span id="msMarbleLabel" class="ms-mlbl">SLIDE TO SYNC ›</span>
            <div id="msMarbleKnob" class="ms-marble"></div>
          </div>
          <div id="msMarbleHint" class="ms-mhint">Geser kelereng 3D ke kanan untuk sinkronisasi</div>
        </div>
      </section>

      <section id="msTab-callsheet" class="ms-hide">
        <div class="ms-card"><h3>Input Callsheet / Kunjungan</h3>
          <label class="ms-lbl">Tipe</label><select id="msCallType" class="ms-in"><option value="VISIT">VISIT</option><option value="ORDER">ORDER</option><option value="STOCK">CEK STOK</option><option value="NOO">NOO</option></select>
          <label class="ms-lbl">Nama / Kode Outlet</label><input id="msCallOut" class="ms-in" placeholder="TK Berkah Jaya">
          <div class="ms-grid" style="margin:0"><div><label class="ms-lbl">Brand</label><input id="msCallBrand" list="msBrandList" class="ms-in" placeholder="Brand"><datalist id="msBrandList"></datalist></div><div><label class="ms-lbl">Qty (Pack)</label><input id="msCallQty" type="number" min="0" inputmode="numeric" class="ms-in" placeholder="0"></div></div>
          <label class="ms-lbl">Catatan</label><textarea id="msCallNote" rows="2" class="ms-in" placeholder="Opsional"></textarea>
          <label class="ms-lbl">Foto Kunjungan</label><input id="msCallPhoto" type="file" accept="image/*" capture="environment" class="ms-in"><img id="msCallPrev" class="ms-thumb" alt="">
          <button type="button" class="ms-btn ms-pri" id="msCallSave">Simpan &amp; Kirim Callsheet</button>
        </div>
        <div class="ms-card"><h3>Riwayat Input Terbaru</h3><div id="msHistList" style="font-size:11px;color:#64748b">Belum ada data.</div></div>
      </section>

      <section id="msTab-maps" class="ms-hide">
        <div class="ms-card"><h3>Posisi GPS Live</h3>
          <div class="ms-map"><img id="msMapImg" class="ms-hide" alt="Map"><div id="msMapEmpty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:11px">Menunggu sinyal GPS...</div><span class="ms-pin"></span></div>
          <div id="msGpsTxt" style="font-size:11px;margin-top:8px;color:#334155">Lat/Lng: -</div>
          <div class="ms-grid" style="margin-top:8px;margin-bottom:0">
            <button type="button" class="ms-btn ms-pri" style="margin:0" id="msGpsRefBtn">↻ Refresh GPS</button>
            <button type="button" class="ms-btn ms-out" style="margin:0" id="msGpsExtBtn">Buka G-Maps</button>
          </div>
        </div>
      </section>

      <section id="msTab-kpp" class="ms-hide">
        <div class="ms-card"><h3>KPP Inspection</h3>
          <label class="ms-lbl">ID / Nama Outlet KPP</label><input id="msKppOut" class="ms-in" placeholder="Contoh: KPP-001 / Toko Maju">
          <label class="ms-lbl">Status Kondisi</label><select id="msKppStat" class="ms-in"><option value="OK">OK / SESUAI</option><option value="FOLLOWUP">PERLU FOLLOW-UP</option><option value="ISSUE">BERMASALAH</option></select>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin:8px 0;font-size:11px">
            <label><input type="checkbox" id="msKppSign"> Signage</label>
            <label><input type="checkbox" id="msKppDisp"> Display</label>
            <label><input type="checkbox" id="msKppStk"> Stok Aman</label>
          </div>
          <label class="ms-lbl">Temuan / Catatan</label><textarea id="msKppNote" rows="2" class="ms-in" placeholder="Keterangan hasil inspeksi"></textarea>
          <label class="ms-lbl">Foto Inspeksi KPP</label><input id="msKppPhoto" type="file" accept="image/*" capture="environment" class="ms-in"><img id="msKppPrev" class="ms-thumb" alt="">
          <button type="button" class="ms-btn ms-ok" id="msKppSave">Simpan &amp; Kirim KPP</button>
        </div>
      </section>

      <section id="msTab-program" class="ms-hide">
        <div class="ms-card">
          <div class="ms-row" style="margin-bottom:7px"><h3 style="margin:0;border:none;padding:0">Program &amp; Stok (<span id="msWhLbl">-</span>)</h3><button type="button" id="msStkRefBtn" class="ms-out" style="font-size:10px;padding:3px 8px;border-radius:4px;cursor:pointer">↻ Refresh</button></div>
          <input id="msStkSearch" class="ms-in" type="search" placeholder="Cari brand..." style="margin-bottom:8px">
          <div id="msStkList" style="font-size:11px;color:#64748b">Belum dimuat.</div>
        </div>
      </section>

      <section id="msTab-user" class="ms-hide">
        <div class="ms-card"><h3>User Information</h3><div id="msUserDetail" style="font-size:11.5px;line-height:1.65;color:#1e293b">-</div></div>
        <div class="ms-card"><h3>Aksi</h3>
          <button type="button" class="ms-btn ms-out" onclick="location.href='index.html?desktop=1'">Buka Versi Desktop</button>
          <button type="button" class="ms-btn ms-err" id="msLogoutBtn">Keluar (Logout)</button>
        </div>
      </section>
    </main>
    <div class="ms-nav-wrap">
      <nav class="ms-nav">
        <button data-mt="home" class="act"><svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg><span>Home</span></button>
        <button data-mt="callsheet"><svg viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg><span>Callsheet</span></button>
        <button data-mt="maps"><svg viewBox="0 0 24 24"><path d="M12 21s-6-5.3-6-10a6 6 0 1112 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg><span>Maps</span></button>
        <button data-mt="kpp"><svg viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg><span>KPP</span></button>
        <button data-mt="program"><svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4-9-4zM3 12l9 4 9-4M3 17l9 4 9-4"/></svg><span>Program</span></button>
        <button data-mt="user"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0116 0"/></svg><span>User</span></button>
      </nav>
    </div>
  </div>`;

  const getDrafts = () => { try { return JSON.parse(localStorage.getItem(K_DRAFTS) || '[]'); } catch { return []; } };
  const setDrafts = a => {
    localStorage.setItem(K_DRAFTS, JSON.stringify(a));
    const p = a.filter(x => !x.synced).length;
    const kpp = a.filter(x => x.report_type === 'KPP').length;
    if ($('msPend')) $('msPend').textContent = p;
    if ($('msSent')) $('msSent').textContent = a.length - p;
    if ($('msSyncCnt')) $('msSyncCnt').textContent = p;
    if ($('msKppCnt')) $('msKppCnt').textContent = kpp;
    if ($('msCallCnt')) $('msCallCnt').textContent = a.length - kpp;
  };

  function bindMarbleSlider() {
    const trk = $('msMarbleTrack'), knob = $('msMarbleKnob'), lbl = $('msMarbleLabel'), hint = $('msMarbleHint');
    if (!trk || !knob) return;
    let dragging = false, startX = 0, curX = 0, maxX = 0;
    const reset = () => { knob.classList.remove('drag'); knob.style.transform = 'translateX(0px)'; lbl.style.opacity = '1'; trk.classList.remove('is-on'); lbl.textContent = 'SLIDE TO SYNC ›'; hint.textContent = 'Geser kelereng 3D ke kanan untuk sinkronisasi'; };
    const trigger = async () => {
      trk.classList.add('is-on'); lbl.textContent = 'SYNCING...'; lbl.style.opacity = '1';
      knob.style.transform = `translateX(${Math.max(120, trk.clientWidth - 54)}px)`;
      hint.textContent = 'Menyinkronkan data...';
      await syncAll();
      setTimeout(reset, 750);
    };
    knob.addEventListener('pointerdown', e => {
      dragging = true; startX = e.clientX; maxX = Math.max(1, trk.clientWidth - 54);
      knob.classList.add('drag'); knob.setPointerCapture?.(e.pointerId);
    });
    knob.addEventListener('pointermove', e => {
      if (!dragging) return;
      curX = Math.max(0, Math.min(maxX, e.clientX - startX));
      knob.style.transform = `translateX(${curX}px)`;
      lbl.style.opacity = String(Math.max(0.15, 1 - curX / maxX));
    });
    const end = () => {
      if (!dragging) return; dragging = false; knob.classList.remove('drag');
      if (curX >= maxX * 0.72) trigger(); else reset();
      curX = 0;
    };
    knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
    trk.addEventListener('click', e => { if (e.target !== knob) trigger(); });
  }

  function compressImg(inp, prevId, cb) {
    const f = inp.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = e => {
      const img = new Image();
      img.onload = () => {
        const m = 1024; let w = img.width, h = img.height;
        if (w > m || h > m) { const s = m / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
        const d = c.toDataURL('image/jpeg', 0.65); cb(d);
        const pv = $(prevId); if (pv) { pv.src = d; pv.style.display = 'block'; }
        toast(`Foto siap (~${Math.round(d.length * 0.75 / 1024)} KB)`, 'info');
      };
      img.src = e.target.result;
    };
    r.readAsDataURL(f);
  }

  async function syncOne(id) {
    const arr = getDrafts(), r = arr.find(x => x.local_id === id);
    if (!r || r.synced) return false;
    try {
      const res = await fetch(API_INPUT, { method:'POST', headers:authH(), body:JSON.stringify(r) });
      if (!res.ok) return false;
      r.synced = true; r.photo_base64 = ''; setDrafts(arr); renderHistory(); return true;
    } catch { return false; }
  }
  async function syncAll() {
    if (!navigator.onLine) return toast('Offline: draft aman tersimpan', 'warning');
    const p = getDrafts().filter(x => !x.synced);
    if (!p.length) return toast('Semua draft sudah terkirim', 'info');
    let ok = 0; for (const r of p) if (await syncOne(r.local_id)) ok++;
    toast(ok ? `${ok} data terkirim` : 'Gagal sync / endpoint belum siap', ok ? 'success' : 'error');
  }

  function renderHistory() {
    const el = $('msHistList'); if (!el) return;
    const a = getDrafts();
    el.innerHTML = a.length ? a.slice(0, 40).map(r =>
      `<div class="ms-item"><div class="ms-row"><b>${esc(r.outlet_name)}</b><span class="ms-pill ${r.synced ? 'p-ok' : 'p-wait'}">${r.synced ? 'Terkirim' : 'Pending'}</span></div>` +
      `<div style="color:#64748b;margin-top:2px">${esc(r.report_type)} • ${esc(r.brand || '-')} • ${r.qty_pack || 0} • ${esc(r.created_at)}</div>` +
      (r.note ? `<div style="margin-top:2px">${esc(r.note)}</div>` : '') + `</div>`
    ).join('') : 'Belum ada riwayat input.';
  }

  function updateMap() {
    const img = $('msMapImg'), emp = $('msMapEmpty'), txt = $('msGpsTxt'); if (!txt) return;
    const lat = Number(window.state?.lat), lng = Number(window.state?.lng);
    const ok = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
    if (!ok) { img?.classList.add('ms-hide'); emp?.classList.remove('ms-hide'); txt.textContent = 'Lat/Lng: Belum terdeteksi (pastikan GPS aktif)'; return; }
    txt.textContent = `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}`;
    const z = 16, n = Math.pow(2, z), x = Math.floor(((lng + 180) / 360) * n);
    const y = Math.floor(((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * n);
    const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    if (img.dataset.src !== url) { img.dataset.src = url; img.onload = () => { img.classList.remove('ms-hide'); emp?.classList.add('ms-hide'); }; img.onerror = () => { img.classList.add('ms-hide'); emp?.classList.remove('ms-hide'); }; img.src = url; }
  }

  async function loadStock(msg) {
    if (!navigator.onLine) return toast('Offline: memakai cache lokal', 'info');
    if ($('msStkList')) $('msStkList').textContent = 'Memuat data...';
    try {
      const wh = curUser?.wh, whQ = wh && wh !== '-' ? `&wh=${encodeURIComponent(wh)}` : '';
      const [pR, sR] = await Promise.all([fetch(`${API_PROD}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${API_STOCK}?limit=5000${whQ}&_t=${Date.now()}`, { cache:'no-store' })]);
      const pJ = await pR.json().catch(() => ({})), sJ = await sR.json().catch(() => ({})), pM = {};
      (Array.isArray(pJ) ? pJ : (pJ.rows || [])).forEach(p => { const c = String(p.prod_code || p['Prod. Code'] || '').trim().toUpperCase(); if (c) pM[c] = p.prod_name || p['Prod. Name'] || p.brand || c; });
      const agg = {};
      (sJ.rows || []).forEach(r => {
        const c = String(r['Prod. Code'] || r.prod_code || '').trim().toUpperCase(), b = pM[c] || r['Prod. Name'] || r.prod_name || c;
        const av = Number(r['Avail Qty.'] || r.avail_qty || 0), ppb = Number(r['Packs per Box'] || r.packs_per_box || 0);
        if (!agg[b]) agg[b] = { brand:b, pack:0, box:0 }; agg[b].pack += av; if (ppb > 0) agg[b].box += av / ppb;
      });
      stockCache = Object.values(agg).sort((a, b) => b.pack - a.pack);
      localStorage.setItem(K_STOCK, JSON.stringify(stockCache)); fillBrands(); renderStock();
      if (msg) toast(`Data diperbarui (${stockCache.length} brand)`);
    } catch (e) { if ($('msStkList')) $('msStkList').textContent = 'Gagal memuat: ' + e.message; }
  }
  const fillBrands = () => { if ($('msBrandList')) $('msBrandList').innerHTML = stockCache.map(x => `<option value="${esc(x.brand)}">`).join(''); };
  const renderStock = () => {
    const el = $('msStkList'); if (!el) return;
    const q = ($('msStkSearch')?.value || '').trim().toLowerCase();
    const l = stockCache.filter(x => !q || x.brand.toLowerCase().includes(q));
    el.innerHTML = l.length ? l.map(x => `<div class="ms-item"><div class="ms-row"><b>${esc(x.brand)}</b><span>${x.box.toFixed(2)} Box</span></div><div style="color:#64748b">Tersedia: ${Math.round(x.pack).toLocaleString('id-ID')} Pack</div></div>`).join('') : 'Tidak ada data.';
  };

  window.switchMobileTab = function (tab) {
    ['home','callsheet','maps','kpp','program','user'].forEach(k => $(`msTab-${k}`)?.classList.toggle('ms-hide', k !== tab));
    document.querySelectorAll('#mobShell .ms-nav button').forEach(b => b.classList.toggle('act', b.dataset.mt === tab));
    if (tab === 'callsheet') renderHistory();
    if (tab === 'maps') { window.startLiveGpsTracking?.(); updateMap(); }
    if (tab === 'program' && !stockCache.length && navigator.onLine) loadStock(false);
  };

  window.mountQmapsMobileShell = function (user) {
    curUser = user || window.state?.currentUser || {};
    if (!isMounted) {
      isMounted = true;
      const st = document.createElement('style'); st.id = 'qmapsMobShellCss'; st.textContent = CSS; document.head.appendChild(st);
      document.body.insertAdjacentHTML('beforeend', HTML);
      document.querySelectorAll('#mobShell .ms-nav button').forEach(b => b.addEventListener('click', () => window.switchMobileTab(b.dataset.mt)));
      bindMarbleSlider();
      $('msSyncBtn').onclick = syncAll;
      $('msCallPhoto').onchange = e => compressImg(e.target, 'msCallPrev', d => { photoCall = d; });
      $('msKppPhoto').onchange = e => compressImg(e.target, 'msKppPrev', d => { photoKpp = d; });
      $('msCallSave').onclick = async () => {
        const out = $('msCallOut').value.trim(); if (!out) return toast('Nama Outlet wajib diisi', 'warning');
        const rec = { local_id:'C'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:$('msCallType').value, outlet_name:out, brand:$('msCallBrand').value.trim(), qty_pack:Number($('msCallQty').value||0), note:$('msCallNote').value.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoCall, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msCallOut','msCallBrand','msCallQty','msCallNote','msCallPhoto'].forEach(i => $(i).value = ''); photoCall = ''; $('msCallPrev').style.display = 'none';
        toast('Callsheet tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory();
      };
      $('msKppSave').onclick = async () => {
        const out = $('msKppOut').value.trim(); if (!out) return toast('ID/Nama Outlet KPP wajib diisi', 'warning');
        const chk = [$('msKppSign').checked ? 'Signage:OK' : 'Signage:NO', $('msKppDisp').checked ? 'Display:OK' : 'Display:NO', $('msKppStk').checked ? 'Stok:OK' : 'Stok:NO'].join(', ');
        const rec = { local_id:'K'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:'KPP', outlet_name:out, brand:$('msKppStat').value, qty_pack:0, note:`[${chk}] ${$('msKppNote').value.trim()}`.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoKpp, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msKppOut','msKppNote','msKppPhoto'].forEach(i => $(i).value = ''); $('msKppSign').checked = $('msKppDisp').checked = $('msKppStk').checked = false; photoKpp = ''; $('msKppPrev').style.display = 'none';
        toast('KPP Inspection tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory();
      };
      $('msStkRefBtn').onclick = () => loadStock(true);
      $('msStkSearch').oninput = renderStock;
      $('msGpsRefBtn').onclick = () => { window.startLiveGpsTracking?.(true); updateMap(); toast('Memperbarui GPS...', 'info'); };
      $('msGpsExtBtn').onclick = () => { const la = window.state?.lat, ln = window.state?.lng; if (la == null || ln == null) return toast('GPS belum aktif', 'warning'); window.open(`https://maps.google.com/?q=${la},${ln}`, '_blank'); };
      $('msLogoutBtn').onclick = () => { if (!confirm('Keluar dari akun ini?')) return; localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload(); };
      const updNet = () => $('msNetDot')?.classList.toggle('off', !navigator.onLine);
      window.addEventListener('online', () => { updNet(); syncAll(); }); window.addEventListener('offline', updNet); updNet();
      if (!mapTimer) mapTimer = setInterval(() => { if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap(); }, 2500);
    }
    const nm = curUser.name || curUser.nik || '-', wh = curUser.wh || '-', reg = curUser.region || '-';
    $('msHdrName').textContent = nm; $('msWhLbl').textContent = wh;
    $('msHomeName').textContent = nm; $('msHomePos').textContent = curUser.position || 'FIELD USER';
    $('msHomeNik').textContent = curUser.nik || '-'; $('msHomeWh').textContent = wh; $('msHomeReg').textContent = reg;
    const ava = $('msHomeAva');
    ava.innerHTML = curUser.profileUrl ? `<img src="${esc(curUser.profileUrl)}" alt="">` : esc(String(nm).trim().charAt(0).toUpperCase() || '?');
    $('msUserDetail').innerHTML = `<b>NIK:</b> ${esc(curUser.nik || '-')}<br><b>Nama:</b> ${esc(nm)}<br><b>Jabatan:</b> ${esc(curUser.position || '-')}<br><b>Region:</b> ${esc(reg)}<br><b>Warehouse:</b> ${esc(wh)}<br><b>Device:</b> ${esc(window.state?.deviceId || '-')}`;
    try { stockCache = JSON.parse(localStorage.getItem(K_STOCK) || '[]'); } catch { stockCache = []; }
    setDrafts(getDrafts()); fillBrands(); renderStock(); renderHistory();
    window.switchMobileTab('home');
  };
})();