// QMAPS MOBILE SHELL - Realistic 3D Hero + Web Performance + 3D Analog Home Joystick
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

  const MENU_TABS = ['callsheet', 'maps', 'kpp', 'program', 'user'];
  const TAB_TITLES = { callsheet:'CALLSHEET', maps:'LIVE MAPS', kpp:'KPP INSPECTION', program:'PROGRAM & STOK', user:'USER INFO' };
  let isMounted = false, curUser = null, photoCall = '', photoKpp = '', stockCache = [], mapTimer = null;
  let activeTasks = 0, fetchHooked = false, curTab = 'home';

  const CSS = `
  @keyframes msSpin{to{transform:rotate(360deg)}}
  .ms-spin{animation:msSpin .8s linear infinite}
  #mobShell{position:fixed;inset:0;display:flex;flex-direction:column;background:radial-gradient(circle at 50% 0%,#e2ecf7 0%,#eef3f8 55%,#dde7f3 100%);color:#0f172a;font-family:'Courier New',Courier,monospace;z-index:50;overflow:hidden}
  #mobShell *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  /* SUB-TAB TOP BAR (NO HARD REFRESH ICON) */
  .ms-top{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:max(6px,env(safe-area-inset-top)) 10px 6px;background:linear-gradient(120deg,#081933,#133564 52%,#1d4b8a);color:#fff;border-bottom:1px solid #4a7db8;box-shadow:0 4px 12px rgba(8,25,51,.28);flex-shrink:0}
  .ms-top.ms-hide{display:none!important}
  .ms-dot{width:8px;height:8px;border-radius:50%;background:#34d399;box-shadow:0 0 8px #34d399;display:inline-block;flex-shrink:0}.ms-dot.off{background:#fb7185;box-shadow:0 0 8px #fb7185}
  .ms-sync{position:relative;display:inline-flex;align-items:center;gap:4px;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.08));border:1px solid rgba(191,219,254,.55);color:#fff;font-size:9.5px;font-weight:700;padding:4px 9px;border-radius:8px;cursor:pointer;font-family:inherit;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 2px 6px rgba(0,0,0,.22)}
  .ms-sync.busy{border-color:#fcd34d;box-shadow:0 0 0 1px rgba(252,211,77,.6)}
  .ms-sync svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2.5}
  .ms-badge{display:none;position:absolute;top:-6px;left:-6px;min-width:15px;height:15px;padding:0 3px;border-radius:99px;background:#f59e0b;color:#fff;font-size:8px;font-weight:900;align-items:center;justify-content:center;border:1px solid #fff}
  .ms-badge.on{display:inline-flex}
  /* MAIN */
  .ms-main{flex:1;overflow-y:auto;padding:10px 12px 136px;max-width:560px;width:100%;margin:0 auto;display:flex;flex-direction:column}
  .ms-main.is-home{padding:0 0 136px;max-width:100%}
  /* HOME TOP-FLUSH REALISTIC 3D USER INFO RECT HEADER */
  .ms-hero-top{position:relative;width:100%;overflow:hidden;background:linear-gradient(160deg,#081830 0%,#123261 48%,#1d4e99 100%);color:#fff;border-radius:0 0 24px 24px;padding:max(4px,env(safe-area-inset-top)) 14px 13px;border-bottom:2px solid #60a5fa;box-shadow:0 6px 0 #071326,0 14px 26px rgba(7,19,38,.42),inset 0 2px 0 rgba(255,255,255,.32),inset 0 -4px 10px rgba(2,8,23,.55)}
  .ms-hero-top::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,.03) 34%,transparent 52%)}
  .ms-ht-bar{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
  .ms-ht-body{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px}
  .ms-ht-info{min-width:0;flex:1}
  .ms-ht-name{font-size:15.5px;font-weight:700;color:#fff;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 2px 4px rgba(0,0,0,.45)}
  .ms-ht-pos{font-size:9.5px;color:#bfdbfe;margin-top:2px;letter-spacing:.05em}
  .ms-ht-nik{font-size:19px;font-weight:700;color:#fcd34d;margin-top:5px;line-height:1;font-variant-numeric:tabular-nums;text-shadow:0 2px 6px rgba(251,191,36,.3)}
  .ms-ht-sub{display:flex;flex-wrap:wrap;gap:6px;font-size:9px;color:#dbeafe;margin-top:5px}
  .ms-ht-ava{width:60px;height:60px;border-radius:16px;overflow:hidden;border:2px solid #fcd34d;background:linear-gradient(145deg,#1d4b8a,#071429);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px;color:#fcd34d;flex-shrink:0;cursor:pointer;box-shadow:0 6px 14px rgba(0,0,0,.45),0 2px 0 #78350f,inset 0 2px 4px rgba(255,255,255,.35)}
  .ms-ht-ava img{width:100%;height:100%;object-fit:cover;display:block}
  /* HOME PERFORMANCE (WEB PARITY) */
  .ms-home-body{width:100%;max-width:560px;margin:0 auto;padding:12px 12px 0;display:flex;flex-direction:column;gap:10px}
  .ms-perf-card{background:linear-gradient(180deg,#0f2952 0%,#0b1d3a 100%);color:#e2e8f0;border:1px solid #3b6ea5;border-radius:16px;padding:12px;box-shadow:0 4px 0 #071326,0 10px 22px rgba(12,34,68,.28),inset 0 1px 0 rgba(191,219,254,.28)}
  .ms-perf-hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-bottom:8px;border-bottom:1px solid rgba(148,163,184,.25)}
  .ms-perf-title{font-size:10.5px;font-weight:700;color:#fff;letter-spacing:.02em;line-height:1.25}
  .ms-scope-row{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
  .ms-scope-pill{font-size:8.5px;font-weight:700;padding:2px 7px;border-radius:6px;border:1px solid rgba(125,211,252,.4);background:rgba(14,165,233,.16);color:#bae6fd;letter-spacing:.05em}
  .ms-scope-pill.ok{border-color:rgba(52,211,153,.5);background:rgba(16,185,129,.18);color:#6ee7b7}
  .ms-perf-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
  .ms-kpi{background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.04));border:1px solid rgba(147,197,253,.24);border-radius:12px;padding:9px 10px;box-shadow:inset 0 1px 0 rgba(255,255,255,.14)}
  .ms-kpi small{display:block;font-size:8.5px;color:#93c5fd;font-weight:700;text-transform:uppercase;letter-spacing:.06em}
  .ms-kpi strong{display:block;font-size:18px;color:#fff;margin-top:3px;font-variant-numeric:tabular-nums;line-height:1.1}
  .ms-kpi span{display:block;font-size:8.5px;color:#fcd34d;margin-top:2px;font-weight:700}
  .ms-exec{margin-top:10px;background:rgba(2,8,23,.48);border:1px solid rgba(56,189,248,.28);border-radius:12px;padding:9px 10px}
  .ms-exec-t{font-size:8.5px;font-weight:700;color:#7dd3fc;letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px}
  .ms-exec-b{font-size:10px;color:#e2e8f0;line-height:1.45}
  .ms-mini-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}
  .ms-mstat{background:rgba(255,255,255,.07);border:1px solid rgba(191,219,254,.2);border-radius:10px;padding:6px 4px;text-align:center}
  .ms-mstat small{display:block;font-size:7.5px;color:#bfdbfe}
  .ms-mstat strong{font-size:14px;color:#fff;font-variant-numeric:tabular-nums}
  /* CARDS & FORMS */
  .ms-card{background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:11px;margin-bottom:9px;box-shadow:0 3px 0 #cbd5e1,0 6px 14px rgba(15,23,42,.08)}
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
  /* REALISTIC 3D SLIDING MENU + 3D ANALOG HOME JOYSTICK */
  .ms-dock{position:fixed;left:0;right:0;bottom:0;z-index:60;display:flex;flex-direction:column;align-items:center;gap:9px;padding:8px 0 max(10px,env(safe-area-inset-bottom));pointer-events:none;background:linear-gradient(180deg,transparent 0%,rgba(226,236,247,.94) 55%,#dce7f3 100%)}
  .ms-slide-wrap{pointer-events:auto;width:100%;max-width:520px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;scroll-snap-type:x mandatory;padding:4px 16px 6px;display:flex;gap:10px}
  .ms-slide-wrap::-webkit-scrollbar{display:none}
  .ms-chip{scroll-snap-align:center;flex:0 0 auto;position:relative;overflow:hidden;display:inline-flex;align-items:center;gap:6px;padding:8px 15px;border-radius:99px;border:1px solid #60a5fa;background:linear-gradient(180deg,#1e4f96 0%,#123261 58%,#0b2042 100%);color:#e0f2fe;font-size:10px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;box-shadow:0 4px 0 #071326,0 8px 16px rgba(7,19,38,.36),inset 0 2px 0 rgba(255,255,255,.36),inset 0 -2px 5px rgba(2,8,23,.5);transition:transform .12s,box-shadow .12s,border-color .12s}
  .ms-chip::before{content:"";position:absolute;left:10%;right:10%;top:2px;height:40%;border-radius:99px;background:linear-gradient(180deg,rgba(255,255,255,.28),transparent);pointer-events:none}
  .ms-chip svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45))}
  .ms-chip.act{background:linear-gradient(180deg,#3b82f6 0%,#1d4b8a 58%,#102e5c 100%);border-color:#fcd34d;color:#fcd34d;box-shadow:0 4px 0 #071326,0 0 16px rgba(252,211,77,.35),0 10px 18px rgba(7,19,38,.4),inset 0 2px 0 rgba(255,255,255,.5)}
  .ms-chip:active{transform:translateY(3px);box-shadow:0 1px 0 #071326,0 3px 8px rgba(7,19,38,.3),inset 0 2px 5px rgba(2,8,23,.55)}
  .ms-joy-base{pointer-events:auto;position:relative;width:72px;height:72px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 42%,#1e3a5f 0%,#0b1d3a 62%,#040b18 100%);border:2px solid #93c5fd;box-shadow:0 8px 20px rgba(7,19,38,.52),inset 0 6px 14px rgba(0,0,0,.78),inset 0 -2px 6px rgba(147,197,253,.35);touch-action:none}
  .ms-home3d{position:relative;width:54px;height:54px;border-radius:50%;border:2px solid #bfdbfe;cursor:grab;display:flex;align-items:center;justify-content:center;color:#fff;touch-action:none;user-select:none;background:radial-gradient(circle at 30% 22%,#93c5fd 0%,#3b82f6 24%,#1d4b8a 58%,#0b1e3d 86%,#050e1f 100%);box-shadow:0 8px 16px rgba(2,8,23,.68),0 3px 0 #061224,inset 0 4px 8px rgba(255,255,255,.68),inset 0 -7px 14px rgba(2,8,23,.72);transition:transform .22s cubic-bezier(.22,1.4,.36,1),border-color .15s,box-shadow .15s}
  .ms-home3d.drag{transition:none;cursor:grabbing}
  .ms-home3d::before{content:"";position:absolute;top:6px;left:11px;width:21px;height:10px;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.1));transform:rotate(-24deg);filter:blur(.5px);pointer-events:none}
  .ms-home3d svg{width:23px;height:23px;stroke:currentColor;fill:none;stroke-width:2.3;position:relative;z-index:1;filter:drop-shadow(0 2px 3px rgba(0,0,0,.55))}
  .ms-home3d.act{border-color:#fcd34d;color:#fcd34d;box-shadow:0 8px 16px rgba(2,8,23,.68),0 0 16px rgba(252,211,77,.42),0 3px 0 #061224,inset 0 4px 8px rgba(255,255,255,.68),inset 0 -7px 14px rgba(2,8,23,.72)}
  .ms-hide{display:none!important}
  `;

  const HTML = `
  <div id="mobShell">
    <header id="msSubTop" class="ms-top ms-hide">
      <div style="display:flex;align-items:center;gap:7px;min-width:0;font-size:10.5px">
        <span id="msSubNetDot" class="ms-dot"></span>
        <b id="msSubTitle" style="color:#fcd34d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">-</b>
      </div>
      <button type="button" id="msSyncBtn2" class="ms-sync" title="Sync In-Place">↻ <span>Sync (<span class="msSyncCnt">0</span>)</span></button>
    </header>
    <main id="msMain" class="ms-main is-home">
      <section id="msTab-home">
        <div class="ms-hero-top">
          <div class="ms-ht-bar">
            <span style="display:inline-flex;align-items:center;gap:6px;font-size:9.5px;font-weight:700;color:#dbeafe"><span id="msNetDot" class="ms-dot"></span><span id="msNetTxt">ONLINE</span></span>
            <button type="button" id="msSyncBtn" class="ms-sync" title="Sync In-Place">
              <svg id="msSyncIcon" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              <span id="msSyncBadge" class="ms-badge">0</span>
              <span>Sync (<span class="msSyncCnt">0</span>)</span>
            </button>
          </div>
          <div class="ms-ht-body">
            <div class="ms-ht-info">
              <div id="msHomeName" class="ms-ht-name">-</div>
              <div id="msHomePos" class="ms-ht-pos">-</div>
              <div id="msHomeNik" class="ms-ht-nik">-</div>
              <div class="ms-ht-sub"><span>WH: <b id="msHomeWh">-</b></span><span>•</span><span>REG: <b id="msHomeReg">-</b></span></div>
            </div>
            <div class="ms-ht-ava" id="msHomeAva" onclick="switchMobileTab('user')">?</div>
          </div>
        </div>
        <div class="ms-home-body">
          <div class="ms-perf-card">
            <div class="ms-perf-hdr">
              <span class="ms-perf-title">Performance Overview — Volume &amp; CM (MTD vs L3M)</span>
            </div>
            <div class="ms-scope-row">
              <span class="ms-scope-pill" id="msPerfScope">SCOPE: -</span>
              <span class="ms-scope-pill ok" id="msPerfStatus">READY</span>
            </div>
            <div class="ms-perf-grid">
              <div class="ms-kpi"><small>Volume (MTD)</small><strong id="msKpiVol">--</strong><span id="msKpiVolSub">vs L3M --</span></div>
              <div class="ms-kpi"><small>CM (MTD)</small><strong id="msKpiCm">--</strong><span id="msKpiCmSub">vs L3M --</span></div>
              <div class="ms-kpi"><small>DPlan Coverage</small><strong id="msKpiDplan">--</strong><span>Target MTD</span></div>
              <div class="ms-kpi"><small>Warehouse Stock</small><strong id="msKpiStk">--</strong><span id="msKpiStkSub">Brand Ready</span></div>
            </div>
            <div class="ms-exec">
              <div class="ms-exec-t">EXECUTIVE SUMMARY (MTD • VOLUME &amp; CM VS L3M • DPLAN COVERAGE)</div>
              <div id="msExecSummary" class="ms-exec-b">Memuat ringkasan performa...</div>
            </div>
            <div class="ms-mini-stats">
              <div class="ms-mstat"><small>Pending</small><strong id="msPend">0</strong></div>
              <div class="ms-mstat"><small>Terkirim</small><strong id="msSent">0</strong></div>
              <div class="ms-mstat"><small>Callsheet</small><strong id="msCallCnt">0</strong></div>
              <div class="ms-mstat"><small>KPP</small><strong id="msKppCnt">0</strong></div>
            </div>
          </div>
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

    <div class="ms-dock">
      <div id="msSlideMenu" class="ms-slide-wrap">
        <button type="button" class="ms-chip" data-mt="callsheet"><svg viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>Callsheet</button>
        <button type="button" class="ms-chip" data-mt="maps"><svg viewBox="0 0 24 24"><path d="M12 21s-6-5.3-6-10a6 6 0 1112 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>Maps</button>
        <button type="button" class="ms-chip" data-mt="kpp"><svg viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>KPP Inspection</button>
        <button type="button" class="ms-chip" data-mt="program"><svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4-9-4zM3 12l9 4 9-4M3 17l9 4 9-4"/></svg>Program</button>
        <button type="button" class="ms-chip" data-mt="user"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0116 0"/></svg>User Info</button>
      </div>
      <div class="ms-joy-base" title="Tap untuk Home • Geser kiri/kanan untuk pindah menu">
        <button type="button" id="msHome3dBtn" class="ms-home3d act" aria-label="Home Analog Joystick">
          <svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>
        </button>
      </div>
    </div>
  </div>`;

  // Sync task indicator & fetch hook (parity with web dashboard-shell.js)
  function updateSyncTask(delta = 0) {
    activeTasks = Math.max(0, activeTasks + delta);
    const busy = activeTasks > 0;
    $('msSyncIcon')?.classList.toggle('ms-spin', busy);
    $('msSyncBtn')?.classList.toggle('busy', busy);
    const b = $('msSyncBadge');
    if (b) { b.textContent = activeTasks > 99 ? '99+' : String(activeTasks); b.classList.toggle('on', busy); }
  }
  window.__qmapsSyncTaskDelta = updateSyncTask;

  function installFetchHook() {
    if (fetchHooked || typeof window.fetch !== 'function' || window.fetch.__qmapsMobHooked) return;
    fetchHooked = true;
    const orig = window.fetch;
    const wrap = function () {
      updateSyncTask(1);
      const p = orig.apply(this, arguments);
      if (p && typeof p.finally === 'function') return p.finally(() => updateSyncTask(-1));
      updateSyncTask(-1); return p;
    };
    wrap.__qmapsMobHooked = true; window.fetch = wrap;
  }

  async function clearBrowserCaches() {
    if ('caches' in window) { try { await Promise.all((await caches.keys()).map(k => caches.delete(k))); } catch {} }
  }

  async function executeInPlaceSync() {
    updateSyncTask(1);
    try {
      await clearBrowserCaches();
      const tasks = [];
      if (navigator.onLine) { tasks.push(syncAll(true)); tasks.push(loadStock(false)); }
      window.startLiveGpsTracking?.(true);
      if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap();
      if (typeof window.manualSyncAll === 'function') tasks.push(Promise.resolve(window.manualSyncAll()));
      await Promise.allSettled(tasks);
      renderPerfSummary();
      toast('Data berhasil disinkronisasi langsung!', 'success');
    } catch (e) { toast('Sinkronisasi gagal: ' + (e?.message || e), 'warning'); }
    finally { setTimeout(() => updateSyncTask(-1), 250); }
  }

  // Analog 3D Home joystick: drag kiri/kanan untuk geser menu & pindah tab, tap untuk Home
  function bindHomeAnalogJoystick() {
    const knob = $('msHome3dBtn'), slide = $('msSlideMenu');
    if (!knob) return;
    let down = false, moved = false, sx = 0, sy = 0, dx = 0, lastStep = 0;
    knob.addEventListener('pointerdown', e => {
      down = true; moved = false; sx = e.clientX; sy = e.clientY; dx = 0;
      knob.classList.add('drag'); knob.setPointerCapture?.(e.pointerId);
    });
    knob.addEventListener('pointermove', e => {
      if (!down) return;
      dx = Math.max(-28, Math.min(28, e.clientX - sx));
      const dy = Math.max(-10, Math.min(10, e.clientY - sy));
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      knob.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx * 0.45}deg)`;
      if (slide && Math.abs(dx) > 5) slide.scrollLeft += dx * 0.45;
      const now = Date.now();
      if (Math.abs(dx) >= 20 && now - lastStep > 320) {
        lastStep = now;
        const dir = dx > 0 ? 1 : -1;
        const idx = MENU_TABS.indexOf(curTab);
        const next = idx === -1 ? (dir > 0 ? 0 : MENU_TABS.length - 1) : (idx + dir + MENU_TABS.length) % MENU_TABS.length;
        window.switchMobileTab(MENU_TABS[next]);
      }
    });
    const release = () => {
      if (!down) return; down = false;
      knob.classList.remove('drag'); knob.style.transform = '';
      if (!moved) window.switchMobileTab('home');
      dx = 0;
    };
    knob.addEventListener('pointerup', release); knob.addEventListener('pointercancel', release);
  }

  const getDrafts = () => { try { return JSON.parse(localStorage.getItem(K_DRAFTS) || '[]'); } catch { return []; } };
  const setDrafts = a => {
    localStorage.setItem(K_DRAFTS, JSON.stringify(a));
    const p = a.filter(x => !x.synced).length, kpp = a.filter(x => x.report_type === 'KPP').length;
    if ($('msPend')) $('msPend').textContent = p;
    if ($('msSent')) $('msSent').textContent = a.length - p;
    if ($('msKppCnt')) $('msKppCnt').textContent = kpp;
    if ($('msCallCnt')) $('msCallCnt').textContent = a.length - kpp;
    document.querySelectorAll('.msSyncCnt').forEach(el => { el.textContent = p; });
  };

  function renderPerfSummary() {
    const wh = curUser?.wh || '-', reg = curUser?.region || '-';
    const d = getDrafts(), p = d.filter(x => !x.synced).length, sent = d.length - p;
    const totalBox = stockCache.reduce((s, x) => s + (Number(x.box) || 0), 0);
    if ($('msPerfScope')) $('msPerfScope').textContent = `SCOPE: ${wh}`;
    if ($('msPerfStatus')) $('msPerfStatus').textContent = navigator.onLine ? 'ONLINE' : 'OFFLINE';
    if ($('msKpiStk')) $('msKpiStk').textContent = stockCache.length ? `${totalBox.toFixed(1)} Box` : '--';
    if ($('msKpiStkSub')) $('msKpiStkSub').textContent = `${stockCache.length} Brand Aktif`;
    if (typeof window.mobilePerfData === 'object' && window.mobilePerfData) {
      const m = window.mobilePerfData;
      if ($('msKpiVol')) $('msKpiVol').textContent = m.vol ?? '--';
      if ($('msKpiVolSub')) $('msKpiVolSub').textContent = m.volSub ?? 'vs L3M --';
      if ($('msKpiCm')) $('msKpiCm').textContent = m.cm ?? '--';
      if ($('msKpiCmSub')) $('msKpiCmSub').textContent = m.cmSub ?? 'vs L3M --';
      if ($('msKpiDplan')) $('msKpiDplan').textContent = m.dplan ?? '--';
      if ($('msExecSummary') && m.summary) $('msExecSummary').textContent = m.summary;
    } else if ($('msExecSummary')) {
      $('msExecSummary').textContent = `Area ${wh} (${reg}) • ${sent} laporan terkirim, ${p} draft pending. ${stockCache.length ? `${stockCache.length} brand stok termuat (${totalBox.toFixed(1)} Box).` : 'Tekan Sync untuk memperbarui data stok.'}`;
    }
  }

  function compressImg(inp, prevId, cb) {
    const f = inp.files?.[0]; if (!f) return; const r = new FileReader();
    r.onload = e => { const img = new Image(); img.onload = () => { const m = 1024; let w = img.width, h = img.height; if (w > m || h > m) { const s = m / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); } const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); const d = c.toDataURL('image/jpeg', 0.65); cb(d); const pv = $(prevId); if (pv) { pv.src = d; pv.style.display = 'block'; } toast(`Foto siap (~${Math.round(d.length * 0.75 / 1024)} KB)`, 'info'); }; img.src = e.target.result; };
    r.readAsDataURL(f);
  }

  async function syncOne(id) {
    const arr = getDrafts(), r = arr.find(x => x.local_id === id); if (!r || r.synced) return false;
    try { const res = await fetch(API_INPUT, { method:'POST', headers:authH(), body:JSON.stringify(r) }); if (!res.ok) return false; r.synced = true; r.photo_base64 = ''; setDrafts(arr); renderHistory(); renderPerfSummary(); return true; } catch { return false; }
  }
  async function syncAll(quiet = false) {
    if (!navigator.onLine) { if (!quiet) toast('Offline: draft aman tersimpan', 'warning'); return; }
    const p = getDrafts().filter(x => !x.synced); if (!p.length) { if (!quiet) toast('Semua draft sudah terkirim', 'info'); return; }
    let ok = 0; for (const r of p) if (await syncOne(r.local_id)) ok++;
    if (!quiet || ok > 0) toast(ok ? `${ok} data terkirim` : 'Gagal sync / endpoint belum siap', ok ? 'success' : 'error');
  }

  function renderHistory() {
    const el = $('msHistList'); if (!el) return; const a = getDrafts();
    el.innerHTML = a.length ? a.slice(0, 40).map(r => `<div class="ms-item"><div class="ms-row"><b>${esc(r.outlet_name)}</b><span class="ms-pill ${r.synced ? 'p-ok' : 'p-wait'}">${r.synced ? 'Terkirim' : 'Pending'}</span></div><div style="color:#64748b;margin-top:2px">${esc(r.report_type)} • ${esc(r.brand || '-')} • ${r.qty_pack || 0} • ${esc(r.created_at)}</div>${r.note ? `<div style="margin-top:2px">${esc(r.note)}</div>` : ''}</div>`).join('') : 'Belum ada riwayat input.';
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
    if (!navigator.onLine) { if (msg) toast('Offline: memakai cache lokal', 'info'); return; }
    if ($('msStkList')) $('msStkList').textContent = 'Memuat data...';
    try {
      const wh = curUser?.wh, whQ = wh && wh !== '-' ? `&wh=${encodeURIComponent(wh)}` : '';
      const [pR, sR] = await Promise.all([fetch(`${API_PROD}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${API_STOCK}?limit=5000${whQ}&_t=${Date.now()}`, { cache:'no-store' })]);
      const pJ = await pR.json().catch(() => ({})), sJ = await sR.json().catch(() => ({})), pM = {};
      (Array.isArray(pJ) ? pJ : (pJ.rows || [])).forEach(p => { const c = String(p.prod_code || p['Prod. Code'] || '').trim().toUpperCase(); if (c) pM[c] = p.prod_name || p['Prod. Name'] || p.brand || c; });
      const agg = {};
      (sJ.rows || []).forEach(r => { const c = String(r['Prod. Code'] || r.prod_code || '').trim().toUpperCase(), b = pM[c] || r['Prod. Name'] || r.prod_name || c, av = Number(r['Avail Qty.'] || r.avail_qty || 0), ppb = Number(r['Packs per Box'] || r.packs_per_box || 0); if (!agg[b]) agg[b] = { brand:b, pack:0, box:0 }; agg[b].pack += av; if (ppb > 0) agg[b].box += av / ppb; });
      stockCache = Object.values(agg).sort((a, b) => b.pack - a.pack);
      localStorage.setItem(K_STOCK, JSON.stringify(stockCache)); fillBrands(); renderStock(); renderPerfSummary();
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
    curTab = tab;
    const isHome = tab === 'home';
    $('msSubTop')?.classList.toggle('ms-hide', isHome);
    $('msMain')?.classList.toggle('is-home', isHome);
    if (!isHome && $('msSubTitle')) $('msSubTitle').textContent = TAB_TITLES[tab] || tab.toUpperCase();
    ['home','callsheet','maps','kpp','program','user'].forEach(k => $(`msTab-${k}`)?.classList.toggle('ms-hide', k !== tab));
    $('msHome3dBtn')?.classList.toggle('act', isHome);
    document.querySelectorAll('#msSlideMenu .ms-chip').forEach(b => {
      const act = b.dataset.mt === tab; b.classList.toggle('act', act);
      if (act) b.scrollIntoView({ behavior:'smooth', inline:'center', block:'nearest' });
    });
    if (isHome) renderPerfSummary();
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
      installFetchHook();
      document.querySelectorAll('#msSlideMenu .ms-chip').forEach(b => b.addEventListener('click', () => window.switchMobileTab(b.dataset.mt)));
      bindHomeAnalogJoystick();
      $('msSyncBtn').onclick = executeInPlaceSync; $('msSyncBtn2').onclick = executeInPlaceSync;
      $('msCallPhoto').onchange = e => compressImg(e.target, 'msCallPrev', d => { photoCall = d; });
      $('msKppPhoto').onchange = e => compressImg(e.target, 'msKppPrev', d => { photoKpp = d; });
      $('msCallSave').onclick = async () => {
        const out = $('msCallOut').value.trim(); if (!out) return toast('Nama Outlet wajib diisi', 'warning');
        const rec = { local_id:'C'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:$('msCallType').value, outlet_name:out, brand:$('msCallBrand').value.trim(), qty_pack:Number($('msCallQty').value||0), note:$('msCallNote').value.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoCall, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msCallOut','msCallBrand','msCallQty','msCallNote','msCallPhoto'].forEach(i => $(i).value = ''); photoCall = ''; $('msCallPrev').style.display = 'none';
        toast('Callsheet tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerfSummary();
      };
      $('msKppSave').onclick = async () => {
        const out = $('msKppOut').value.trim(); if (!out) return toast('ID/Nama Outlet KPP wajib diisi', 'warning');
        const chk = [$('msKppSign').checked ? 'Signage:OK' : 'Signage:NO', $('msKppDisp').checked ? 'Display:OK' : 'Display:NO', $('msKppStk').checked ? 'Stok:OK' : 'Stok:NO'].join(', ');
        const rec = { local_id:'K'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:'KPP', outlet_name:out, brand:$('msKppStat').value, qty_pack:0, note:`[${chk}] ${$('msKppNote').value.trim()}`.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoKpp, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msKppOut','msKppNote','msKppPhoto'].forEach(i => $(i).value = ''); $('msKppSign').checked = $('msKppDisp').checked = $('msKppStk').checked = false; photoKpp = ''; $('msKppPrev').style.display = 'none';
        toast('KPP Inspection tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerfSummary();
      };
      $('msStkRefBtn').onclick = () => loadStock(true); $('msStkSearch').oninput = renderStock;
      $('msGpsRefBtn').onclick = () => { window.startLiveGpsTracking?.(true); updateMap(); toast('Memperbarui GPS...', 'info'); };
      $('msGpsExtBtn').onclick = () => { const la = window.state?.lat, ln = window.state?.lng; if (la == null || ln == null) return toast('GPS belum aktif', 'warning'); window.open(`https://maps.google.com/?q=${la},${ln}`, '_blank'); };
      $('msLogoutBtn').onclick = () => { if (!confirm('Keluar dari akun ini?')) return; localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload(); };
      const updNet = () => {
        const on = navigator.onLine;
        $('msNetDot')?.classList.toggle('off', !on); $('msSubNetDot')?.classList.toggle('off', !on);
        if ($('msNetTxt')) $('msNetTxt').textContent = on ? 'ONLINE' : 'OFFLINE';
        if ($('msPerfStatus')) $('msPerfStatus').textContent = on ? 'ONLINE' : 'OFFLINE';
      };
      window.addEventListener('online', () => { updNet(); executeInPlaceSync(); }); window.addEventListener('offline', updNet); updNet();
      if (!mapTimer) mapTimer = setInterval(() => { if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap(); }, 2500);
    }
    const nm = curUser.name || curUser.nik || '-', wh = curUser.wh || '-', reg = curUser.region || '-';
    $('msWhLbl').textContent = wh;
    $('msHomeName').textContent = nm; $('msHomePos').textContent = curUser.position || 'FIELD USER';
    $('msHomeNik').textContent = curUser.nik || '-'; $('msHomeWh').textContent = wh; $('msHomeReg').textContent = reg;
    const ava = $('msHomeAva');
    ava.innerHTML = curUser.profileUrl ? `<img src="${esc(curUser.profileUrl)}" alt="">` : esc(String(nm).trim().charAt(0).toUpperCase() || '?');
    $('msUserDetail').innerHTML = `<b>NIK:</b> ${esc(curUser.nik || '-')}<br><b>Nama:</b> ${esc(nm)}<br><b>Jabatan:</b> ${esc(curUser.position || '-')}<br><b>Region:</b> ${esc(reg)}<br><b>Warehouse:</b> ${esc(wh)}<br><b>Device:</b> ${esc(window.state?.deviceId || '-')}`;
    try { stockCache = JSON.parse(localStorage.getItem(K_STOCK) || '[]'); } catch { stockCache = []; }
    setDrafts(getDrafts()); fillBrands(); renderStock(); renderHistory(); renderPerfSummary();
    window.switchMobileTab('home');
  };
})();