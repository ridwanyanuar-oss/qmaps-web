// QMAPS MOBILE SHELL - Elegant Glass Theme + Top-Flush User Rect + Draggable Windows Ball-Glass Menu
(function () {
  window.__QMAPS_MOBILE_SHELL_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const API_INPUT = `${API_BASE}/api/mobile/input`, API_STOCK = `${API_BASE}/api/dep_stock_status`, API_PROD = `${API_BASE}/api/product_detail`;
  const K_USER = 'qmaps_logged_user', K_TOK = 'qmaps_session_token', K_DRAFTS = 'qm_mob_drafts', K_STOCK = 'qm_mob_stock_cache', K_POS = 'qm_mob_fab_pos';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const todayWita = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  const nowWita = () => new Date(Date.now() + 8 * 36e5).toISOString().replace('T', ' ').slice(0, 19);
  const authH = () => ({ 'Content-Type':'application/json', Authorization:`Bearer ${localStorage.getItem(K_TOK) || 'QMAPS_SYNC_2027'}` });
  const toast = (m, t = 'success') => window.showToast?.(m, t);

  const MENU = [
    { id:'home', label:'HOME', tint:'rgba(56,189,248,.28)', d:'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z' },
    { id:'callsheet', label:'CALL', tint:'rgba(99,102,241,.28)', d:'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2' },
    { id:'maps', label:'MAPS', tint:'rgba(45,212,191,.26)', d:'M12 21s-6-5.3-6-10a6 6 0 1112 0c0 4.7-6 10-6 10z M12 11a2 2 0 100-4 2 2 0 000 4z' },
    { id:'kpp', label:'KPP', tint:'rgba(52,211,153,.26)', d:'M9 11l3 3L22 4 M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11' },
    { id:'program', label:'PROG', tint:'rgba(129,140,248,.28)', d:'M3 7l9-4 9 4-9 4-9-4z M3 12l9 4 9-4 M3 17l9 4 9-4' },
    { id:'user', label:'USER', tint:'rgba(148,163,184,.28)', d:'M12 12a4 4 0 100-8 4 4 0 000 8z M4 20a8 8 0 0116 0' }
  ];
  let isMounted = false, curUser = null, photoCall = '', photoKpp = '', stockCache = [], mapTimer = null;
  let activeTasks = 0, fetchHooked = false, curTab = 'home', menuOpen = false, notifOpen = false;
  let notifications = [
    { t:'Sistem Q-MAPS Mobile aktif & siap digunakan.', time:'Baru saja' },
    { t:'Sinkronisasi otomatis berjalan saat terhubung internet.', time:'Hari ini' }
  ];

  const CSS = `
  @keyframes msSpin{to{transform:rotate(360deg)}}
  .ms-spin{animation:msSpin .8s linear infinite}
  #mobShell{position:fixed;inset:0;display:flex;flex-direction:column;background:radial-gradient(ellipse at 50% 0%,#132a4f 0%,#0b172c 48%,#050b16 100%);color:#e2e8f0;font-family:'Courier New',Courier,monospace;z-index:50;overflow:hidden}
  #mobShell *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  /* TOP BAR RECT (MENYATU DENGAN USER INFO DI HOME, TANPA TERPOTONG) */
  .ms-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(8px,env(safe-area-inset-top)) 12px 8px;background:linear-gradient(135deg,#071427 0%,#102a50 55%,#1b4178 100%);border-bottom:1px solid rgba(148,197,255,.18);flex-shrink:0;z-index:30;width:100%}
  .ms-top.in-home{border-bottom:none;background:transparent;padding-bottom:4px}
  .ms-status{display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:700;letter-spacing:.08em;color:#e0f2fe;white-space:nowrap}
  .ms-dot{width:8px;height:8px;border-radius:50%;background:#34d399;box-shadow:0 0 8px #34d399;flex-shrink:0}.ms-dot.off{background:#fb7185;box-shadow:0 0 8px #fb7185}
  .ms-sync{position:relative;display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:99px;background:rgba(255,255,255,.1);border:1px solid rgba(186,230,253,.32);color:#f0f9ff;font-size:10px;font-weight:700;cursor:pointer;font-family:inherit;flex-shrink:0;backdrop-filter:blur(8px)}
  .ms-sync svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2.4}
  .ms-sync.busy{border-color:#f59e0b}
  .ms-sbadge{display:none;position:absolute;top:-5px;left:-5px;min-width:14px;height:14px;padding:0 3px;border-radius:99px;background:#f59e0b;color:#fff;font-size:8px;font-weight:900;align-items:center;justify-content:center;border:1px solid #081529}
  .ms-sbadge.on{display:inline-flex}
  /* MAIN */
  .ms-main{flex:1;overflow-y:auto;overflow-x:hidden;padding:0 0 96px;width:100%;max-width:560px;margin:0 auto}
  /* SATU-SATUNYA RECT MELENGKUNG: USER INFO HOME MENEMPEL KE ATAS */
  .ms-hero{position:relative;background:linear-gradient(155deg,#08172e 0%,#12315f 52%,#1d4b8a 100%);border-bottom:1px solid rgba(147,197,253,.3);border-radius:0 0 26px 26px;padding:0 14px 16px;box-shadow:0 14px 32px rgba(2,8,23,.52),inset 0 -1px 0 rgba(255,255,255,.18)}
  .ms-hero-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(8px,env(safe-area-inset-top)) 0 10px}
  .ms-prof-row{display:flex;align-items:center;gap:12px}
  .ms-ava{width:58px;height:66px;border-radius:12px;overflow:hidden;border:1.5px solid rgba(186,230,253,.55);background:#071326;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px;color:#7dd3fc;flex-shrink:0;box-shadow:0 6px 14px rgba(0,0,0,.35)}
  .ms-ava img{width:100%;height:100%;object-fit:cover;display:block}
  .ms-pname{font-size:14px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ms-ppos{font-size:10px;color:#bae6fd;margin-top:2px}
  .ms-act-pill{display:inline-flex;align-items:center;gap:4px;font-size:8px;font-weight:700;padding:2px 7px;border-radius:99px;background:rgba(16,185,129,.18);color:#6ee7b7;border:1px solid rgba(52,211,153,.4);letter-spacing:.08em}
  .ms-pver{display:inline-flex;align-items:center;gap:4px;margin-top:5px;font-size:8.5px;color:#6ee7b7}
  .ms-bell{position:relative;width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.1);border:1px solid rgba(186,230,253,.3);color:#fde68a;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:13px;flex-shrink:0}
  .ms-bell-dot{position:absolute;top:0;right:0;width:7px;height:7px;border-radius:50%;background:#fb7185;border:1px solid #0b1b36}
  .ms-pmeta{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px;padding-top:9px;border-top:1px dashed rgba(186,230,253,.22);font-size:9px}
  .ms-pmeta small{display:block;color:#93c5fd;font-size:7.5px;margin-bottom:1px}.ms-pmeta b{color:#f8fafc}
  .ms-notif-pop{display:none;position:absolute;top:46px;right:12px;width:236px;max-width:85vw;background:rgba(11,26,52,.94);backdrop-filter:blur(12px);border:1px solid rgba(125,211,252,.4);border-radius:14px;padding:8px;z-index:45;box-shadow:0 12px 28px rgba(0,0,0,.55)}
  .ms-notif-pop.open{display:block}
  .ms-notif-it{font-size:9.5px;padding:6px;border-bottom:1px solid rgba(148,163,184,.18);color:#e2e8f0}.ms-notif-it:last-child{border-bottom:none}
  .ms-notif-it small{display:block;color:#7dd3fc;font-size:8px;margin-top:2px}
  /* SEAMLESS SECTIONS (TANPA RECT BOX, MENYATU DENGAN BACKGROUND) */
  .ms-flat{padding:14px 14px 6px}
  .ms-flat-h{display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:700;color:#e0f2fe;letter-spacing:.08em;margin-bottom:12px;padding-bottom:6px;border-bottom:1px solid rgba(148,197,255,.16);text-transform:uppercase}
  .ms-donut-row{display:flex;align-items:center;gap:14px}
  .ms-leg{flex:1;display:flex;flex-direction:column;gap:8px;font-size:9.5px;color:#cbd5e1}
  .ms-leg-i{display:flex;align-items:center;justify-content:space-between;gap:6px}.ms-leg-i b{color:#f8fafc}
  .ms-sw{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:6px}
  .ms-rings{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:14px;text-align:center}
  .ms-ring small{display:block;font-size:8px;color:#93c5fd;margin-top:2px;letter-spacing:.06em}
  .ms-bars{margin-top:12px;display:flex;flex-direction:column;gap:8px}
  .ms-bar-row{font-size:9px}.ms-bar-row .ms-row{margin-bottom:3px;color:#cbd5e1}
  .ms-bar-trk{height:5px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}
  .ms-bar-fill{height:100%;border-radius:99px}
  /* SUB-TAB CONTROLS (SEAMLESS) */
  .ms-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
  .ms-lbl{display:block;font-size:9.5px;font-weight:700;color:#93c5fd;margin:8px 0 3px}
  .ms-in{width:100%;padding:8px 10px;border:1px solid rgba(148,197,255,.25);border-radius:8px;font-size:12px;background:rgba(255,255,255,.05);color:#fff;font-family:inherit;outline:none}
  .ms-in:focus{border-color:#38bdf8;background:rgba(56,189,248,.08)}
  .ms-btn{width:100%;padding:9px;border:none;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;margin-top:10px;font-family:inherit}
  .ms-pri{background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff}.ms-ok{background:linear-gradient(135deg,#059669,#10b981);color:#fff}
  .ms-out{background:rgba(255,255,255,.07);color:#e2e8f0;border:1px solid rgba(148,197,255,.28)}.ms-err{background:linear-gradient(135deg,#be123c,#e11d48);color:#fff}
  .ms-item{padding:9px 0;border-bottom:1px solid rgba(148,163,184,.16);font-size:10.5px}
  .ms-row{display:flex;justify-content:space-between;align-items:center;gap:6px}
  .ms-pill{font-size:8.5px;font-weight:700;padding:2px 6px;border-radius:99px}.p-ok{background:rgba(16,185,129,.18);color:#6ee7b7}.p-wait{background:rgba(245,158,11,.18);color:#fcd34d}
  .ms-thumb{width:100%;max-height:130px;object-fit:cover;border-radius:8px;margin-top:6px;display:none}
  .ms-map{width:100%;height:240px;border-radius:12px;overflow:hidden;background:#050b16;position:relative;border:1px solid rgba(148,197,255,.22)}
  .ms-map img{width:100%;height:100%;object-fit:cover;display:block}.ms-pin{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#38bdf8;border:2px solid #fff;box-shadow:0 0 12px #38bdf8}
  /* DRAGGABLE WINDOWS BALL-GLASS FLOATING MENU */
  .ms-fab-wrap{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);width:42px;height:42px;z-index:80;touch-action:none}
  .ms-fab-wrap.moved{transform:none}
  .ms-rad-ring{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;transition:opacity .22s ease,transform .26s cubic-bezier(.22,1,.36,1)}
  .ms-rad-ring.closed{opacity:0;transform:scale(.35)}
  .ms-ball{position:absolute;left:-21px;top:-21px;width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.45);color:#f0f9ff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font-size:6px;font-weight:700;cursor:pointer;pointer-events:auto;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:inset 0 6px 10px rgba(255,255,255,.32),inset 0 -6px 10px rgba(2,8,23,.48),0 8px 18px rgba(0,0,0,.42);transition:transform .24s cubic-bezier(.22,1,.36,1),border-color .2s,box-shadow .2s;font-family:inherit;padding:0;overflow:hidden}
  .ms-ball::before{content:"";position:absolute;top:4px;left:8px;width:16px;height:8px;border-radius:50%;background:radial-gradient(ellipse,rgba(255,255,255,.78),rgba(255,255,255,0) 75%);transform:rotate(-24deg);pointer-events:none}
  .ms-ball svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2.1;position:relative;z-index:1}
  .ms-ball span{position:relative;z-index:1;letter-spacing:.03em}
  .ms-ball.act{border:1.5px solid #bae6fd;box-shadow:inset 0 8px 12px rgba(255,255,255,.48),inset 0 -6px 10px rgba(2,8,23,.42),0 0 18px rgba(56,189,248,.6),0 8px 18px rgba(0,0,0,.5)}
  .ms-win-btn{position:relative;width:42px;height:42px;border-radius:50%;border:1px solid rgba(186,230,253,.55);background:radial-gradient(circle at 30% 25%,rgba(125,211,252,.45),rgba(15,40,80,.78) 62%,rgba(5,12,26,.92));backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#e0f2fe;display:flex;align-items:center;justify-content:center;cursor:grab;box-shadow:inset 0 5px 10px rgba(255,255,255,.35),inset 0 -5px 10px rgba(2,8,23,.6),0 6px 18px rgba(0,0,0,.55);z-index:82;touch-action:none;user-select:none}
  .ms-win-btn::before{content:"";position:absolute;top:4px;left:9px;width:15px;height:7px;border-radius:50%;background:rgba(255,255,255,.55);transform:rotate(-24deg);filter:blur(.4px);pointer-events:none}
  .ms-win-btn:active{cursor:grabbing;transform:scale(.94)}
  .ms-win-btn svg{width:17px;height:17px;fill:currentColor;position:relative;z-index:1;transition:transform .2s}
  .ms-win-btn.open{border-color:#7dd3fc;box-shadow:inset 0 5px 10px rgba(255,255,255,.45),0 0 16px rgba(56,189,248,.5),0 6px 18px rgba(0,0,0,.55)}
  .ms-hide{display:none!important}
  `;

  const syncBtnHtml = (id, iconId, badgeId) =>
    `<button type="button" id="${id}" class="ms-sync" title="Sync In-Place"><svg id="${iconId}" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg><span id="${badgeId}" class="ms-sbadge"></span><span>Sync</span></button>`;

  const HTML = `
  <div id="mobShell">
    <header id="msSubTop" class="ms-top ms-hide">
      <div class="ms-status"><span id="msSubDot" class="ms-dot"></span><span id="msSubTitle">-</span></div>
      ${syncBtnHtml('msSyncBtn2','msSyncIcon2','msSyncBadge2')}
    </header>
    <main class="ms-main">
      <section id="msTab-home">
        <div class="ms-hero">
          <div class="ms-hero-bar">
            <div class="ms-status"><span id="msNetDot" class="ms-dot"></span><span id="msNetTxt">ONLINE</span></div>
            <div style="display:flex;align-items:center;gap:6px">
              ${syncBtnHtml('msSyncBtn','msSyncIcon','msSyncBadge')}
              <button type="button" id="msBellBtn" class="ms-bell" aria-label="Notifikasi">🔔<span id="msBellDot" class="ms-bell-dot"></span></button>
            </div>
          </div>
          <div id="msNotifPop" class="ms-notif-pop"></div>
          <div class="ms-prof-row">
            <div class="ms-ava" id="msHomeAva">?</div>
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px"><span class="ms-act-pill">ACTIVE</span></div>
              <div id="msHomeName" class="ms-pname">-</div>
              <div id="msHomePos" class="ms-ppos">-</div>
              <div class="ms-pver">✓ Verified Profile</div>
            </div>
          </div>
          <div class="ms-pmeta">
            <div><small>NIK</small><b id="msHomeNik">-</b></div>
            <div><small>WH</small><b id="msHomeWh">-</b></div>
            <div><small>REG</small><b id="msHomeReg">-</b></div>
          </div>
        </div>

        <div class="ms-flat">
          <div class="ms-flat-h"><span>Performance Overview</span><span id="msPerfScope" style="color:#7dd3fc;font-size:8.5px">SCOPE: -</span></div>
          <div class="ms-donut-row" id="msDonutBox"></div>
          <div class="ms-rings" id="msRingsBox"></div>
          <div id="msWaveBox" style="margin-top:12px"></div>
          <div id="msBarBox" style="margin-top:10px"></div>
          <div class="ms-bars" id="msProgBars"></div>
        </div>
      </section>

      <section id="msTab-callsheet" class="ms-hide"><div class="ms-flat">
        <div class="ms-flat-h"><span>Input Callsheet</span></div>
        <label class="ms-lbl">Tipe</label><select id="msCallType" class="ms-in"><option value="VISIT">VISIT</option><option value="ORDER">ORDER</option><option value="STOCK">CEK STOK</option><option value="NOO">NOO</option></select>
        <label class="ms-lbl">Nama / Kode Outlet</label><input id="msCallOut" class="ms-in" placeholder="TK Berkah Jaya">
        <div class="ms-grid"><div><label class="ms-lbl">Brand</label><input id="msCallBrand" list="msBrandList" class="ms-in" placeholder="Brand"><datalist id="msBrandList"></datalist></div><div><label class="ms-lbl">Qty (Pack)</label><input id="msCallQty" type="number" min="0" inputmode="numeric" class="ms-in" placeholder="0"></div></div>
        <label class="ms-lbl">Catatan</label><textarea id="msCallNote" rows="2" class="ms-in" placeholder="Opsional"></textarea>
        <label class="ms-lbl">Foto Kunjungan</label><input id="msCallPhoto" type="file" accept="image/*" capture="environment" class="ms-in"><img id="msCallPrev" class="ms-thumb" alt="">
        <button type="button" class="ms-btn ms-pri" id="msCallSave">Simpan &amp; Kirim Callsheet</button>
        <div class="ms-flat-h" style="margin-top:18px"><span>Riwayat Input Terbaru</span></div>
        <div id="msHistList" style="font-size:10.5px;color:#94a3b8">Belum ada data.</div>
      </div></section>

      <section id="msTab-maps" class="ms-hide"><div class="ms-flat">
        <div class="ms-flat-h"><span>Posisi GPS Live</span></div>
        <div class="ms-map"><img id="msMapImg" class="ms-hide" alt="Map"><div id="msMapEmpty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:10.5px">Menunggu sinyal GPS...</div><span class="ms-pin"></span></div>
        <div id="msGpsTxt" style="font-size:10.5px;margin-top:10px;color:#cbd5e1">Lat/Lng: -</div>
        <div class="ms-grid" style="margin-top:8px"><button type="button" class="ms-btn ms-pri" style="margin:0" id="msGpsRefBtn">↻ Refresh GPS</button><button type="button" class="ms-btn ms-out" style="margin:0" id="msGpsExtBtn">Buka G-Maps</button></div>
      </div></section>

      <section id="msTab-kpp" class="ms-hide"><div class="ms-flat">
        <div class="ms-flat-h"><span>KPP Inspection</span></div>
        <label class="ms-lbl">ID / Nama Outlet KPP</label><input id="msKppOut" class="ms-in" placeholder="Contoh: KPP-001 / Toko Maju">
        <label class="ms-lbl">Status Kondisi</label><select id="msKppStat" class="ms-in"><option value="OK">OK / SESUAI</option><option value="FOLLOWUP">PERLU FOLLOW-UP</option><option value="ISSUE">BERMASALAH</option></select>
        <div style="display:flex;flex-wrap:wrap;gap:12px;margin:10px 0;font-size:10.5px;color:#cbd5e1">
          <label><input type="checkbox" id="msKppSign"> Signage</label>
          <label><input type="checkbox" id="msKppDisp"> Display</label>
          <label><input type="checkbox" id="msKppStk"> Stok Aman</label>
        </div>
        <label class="ms-lbl">Temuan / Catatan</label><textarea id="msKppNote" rows="2" class="ms-in" placeholder="Keterangan hasil inspeksi"></textarea>
        <label class="ms-lbl">Foto Inspeksi KPP</label><input id="msKppPhoto" type="file" accept="image/*" capture="environment" class="ms-in"><img id="msKppPrev" class="ms-thumb" alt="">
        <button type="button" class="ms-btn ms-ok" id="msKppSave">Simpan &amp; Kirim KPP</button>
      </div></section>

      <section id="msTab-program" class="ms-hide"><div class="ms-flat">
        <div class="ms-flat-h"><span>Program &amp; Stok (<span id="msWhLbl">-</span>)</span><button type="button" id="msStkRefBtn" class="ms-out" style="font-size:9px;padding:3px 8px;border-radius:99px;cursor:pointer">↻ Refresh</button></div>
        <input id="msStkSearch" class="ms-in" type="search" placeholder="Cari brand..." style="margin-bottom:8px">
        <div id="msStkList" style="font-size:10.5px;color:#94a3b8">Belum dimuat.</div>
      </div></section>

      <section id="msTab-user" class="ms-hide"><div class="ms-flat">
        <div class="ms-flat-h"><span>User Information</span></div>
        <div id="msUserDetail" style="font-size:11px;line-height:1.8;color:#e2e8f0;margin-bottom:14px">-</div>
        <button type="button" class="ms-btn ms-out" onclick="location.href='index.html?desktop=1'">Buka Versi Desktop</button>
        <button type="button" class="ms-btn ms-err" id="msLogoutBtn">Keluar (Logout)</button>
      </div></section>
    </main>

    <div id="msFabWrap" class="ms-fab-wrap">
      <div id="msRadRing" class="ms-rad-ring closed"></div>
      <button type="button" id="msWinBtn" class="ms-win-btn" aria-label="Quick Menu">
        <svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="1.4"/><rect x="13" y="3" width="8" height="8" rx="1.4"/><rect x="3" y="13" width="8" height="8" rx="1.4"/><rect x="13" y="13" width="8" height="8" rx="1.4"/></svg>
      </button>
    </div>
  </div>`;

  function updateSyncTask(delta = 0) {
    activeTasks = Math.max(0, activeTasks + delta);
    const busy = activeTasks > 0, txt = busy ? (activeTasks > 99 ? '99+' : String(activeTasks)) : '';
    ['msSyncIcon','msSyncIcon2'].forEach(id => $(id)?.classList.toggle('ms-spin', busy));
    ['msSyncBtn','msSyncBtn2'].forEach(id => $(id)?.classList.toggle('busy', busy));
    ['msSyncBadge','msSyncBadge2'].forEach(id => { const b = $(id); if (b) { b.textContent = txt; b.classList.toggle('on', busy); } });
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
      renderPerf();
      toast('Data berhasil disinkronisasi langsung!', 'success');
    } catch (e) { toast('Sinkronisasi gagal: ' + (e?.message || e), 'warning'); }
    finally { setTimeout(() => updateSyncTask(-1), 250); }
  }

  // Draggable Windows FAB + Ball Glass radial menu
  function layoutRadialMenu() {
    const ring = $('msRadRing'), wrap = $('msFabWrap'); if (!ring || !wrap) return;
    const rc = wrap.getBoundingClientRect();
    const cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
    const openDown = cy < 110;
    const span = openDown ? 160 : -160;
    const start = openDown ? 10 : -170;
    const items = [...ring.querySelectorAll('.ms-ball')];
    items.forEach((el, i) => {
      const ang = (start + (span / (items.length - 1)) * i) * Math.PI / 180;
      const act = el.dataset.mt === curTab;
      const rad = act ? 82 : 72;
      const tx = Math.cos(ang) * rad, ty = Math.sin(ang) * rad;
      el.classList.toggle('act', act);
      el.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${act ? 1.2 : 0.92})`;
    });
  }
  function buildRadialMenu() {
    const ring = $('msRadRing'); if (!ring) return;
    ring.innerHTML = MENU.map(m =>
      `<button type="button" class="ms-ball" data-mt="${m.id}" style="background:radial-gradient(circle at 30% 25%,rgba(255,255,255,.32),${m.tint} 52%,rgba(7,19,38,.78))"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${m.d}"/></svg><span>${m.label}</span></button>`
    ).join('');
    ring.querySelectorAll('.ms-ball').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); window.switchMobileTab(b.dataset.mt);
    }));
    layoutRadialMenu();
  }
  function bindDraggableFab() {
    const wrap = $('msFabWrap'), btn = $('msWinBtn'); if (!wrap || !btn) return;
    try {
      const saved = JSON.parse(localStorage.getItem(K_POS) || 'null');
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        wrap.classList.add('moved');
        wrap.style.left = Math.max(8, Math.min(innerWidth - 50, saved.x)) + 'px';
        wrap.style.top = Math.max(48, Math.min(innerHeight - 50, saved.y)) + 'px';
        wrap.style.bottom = 'auto';
      }
    } catch {}
    let down = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    btn.addEventListener('pointerdown', e => {
      const r = wrap.getBoundingClientRect();
      down = true; moved = false; sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      btn.setPointerCapture?.(e.pointerId);
    });
    btn.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
      if (!moved) return;
      const nx = Math.max(8, Math.min(innerWidth - 50, ox + dx));
      const ny = Math.max(48, Math.min(innerHeight - 50, oy + dy));
      wrap.classList.add('moved'); wrap.style.left = nx + 'px'; wrap.style.top = ny + 'px'; wrap.style.bottom = 'auto';
      if (menuOpen) layoutRadialMenu();
    });
    const end = () => {
      if (!down) return; down = false;
      if (moved) {
        const r = wrap.getBoundingClientRect();
        localStorage.setItem(K_POS, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) }));
        layoutRadialMenu();
      } else {
        menuOpen = !menuOpen;
        $('msRadRing').classList.toggle('closed', !menuOpen);
        btn.classList.toggle('open', menuOpen);
        if (menuOpen) layoutRadialMenu();
      }
    };
    btn.addEventListener('pointerup', end); btn.addEventListener('pointercancel', end);
  }

  function renderNotifs() {
    const pop = $('msNotifPop'); if (!pop) return;
    pop.innerHTML = `<div style="font-size:9px;font-weight:700;color:#7dd3fc;margin-bottom:4px">NOTIFIKASI MASUK</div>` +
      notifications.map(n => `<div class="ms-notif-it">${esc(n.t)}<small>${esc(n.time)}</small></div>`).join('');
  }

  const getDrafts = () => { try { return JSON.parse(localStorage.getItem(K_DRAFTS) || '[]'); } catch { return []; } };
  const setDrafts = a => localStorage.setItem(K_DRAFTS, JSON.stringify(a));

  function renderPerf() {
    const wh = curUser?.wh || '-';
    if ($('msPerfScope')) $('msPerfScope').textContent = `SCOPE: ${wh}`;
    const d = getDrafts(), tot = d.length, sent = d.filter(x => x.synced).length, pend = tot - sent;
    const kpp = d.filter(x => x.report_type === 'KPP').length, call = tot - kpp;
    const totalBox = stockCache.reduce((s, x) => s + (Number(x.box) || 0), 0);
    const syncPct = tot ? Math.round((sent / tot) * 100) : 100;
    const callPct = Math.min(100, tot ? Math.round((call / Math.max(tot, 10)) * 100) : 25);
    const kppPct = Math.min(100, kpp ? Math.round((kpp / Math.max(tot, 5)) * 100) : 50);
    const stkPct = Math.min(100, stockCache.length ? 75 : 0);

    const r = 42, c = 2 * Math.PI * r, seg1 = c * (syncPct / 100), seg2 = c - seg1;
    $('msDonutBox').innerHTML =
      `<svg width="106" height="106" viewBox="0 0 110 110" style="flex-shrink:0">
        <defs><linearGradient id="msDG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs>
        <circle cx="55" cy="55" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="10"/>
        <circle cx="55" cy="55" r="${r}" fill="none" stroke="url(#msDG)" stroke-width="10" stroke-dasharray="${seg1.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 55 55)" stroke-linecap="round"/>
        <circle cx="55" cy="55" r="${r}" fill="none" stroke="#2dd4bf" stroke-width="10" stroke-dasharray="${Math.max(4, seg2).toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="${(-seg1).toFixed(1)}" transform="rotate(-90 55 55)"/>
        <text x="55" y="52" text-anchor="middle" fill="#f8fafc" font-size="16" font-weight="700">${totalBox.toFixed(0)}</text>
        <text x="55" y="66" text-anchor="middle" fill="#7dd3fc" font-size="7.5">TOTAL BOX</text>
      </svg>
      <div class="ms-leg">
        <div class="ms-leg-i"><span><i class="ms-sw" style="background:#38bdf8"></i>Terkirim</span><b>${sent}</b></div>
        <div class="ms-leg-i"><span><i class="ms-sw" style="background:#2dd4bf"></i>Pending</span><b>${pend}</b></div>
        <div class="ms-leg-i"><span><i class="ms-sw" style="background:#818cf8"></i>Callsheet</span><b>${call}</b></div>
        <div class="ms-leg-i"><span><i class="ms-sw" style="background:#fbbf24"></i>KPP Audit</span><b>${kpp}</b></div>
      </div>`;

    const ring = (lbl, pct, col) => {
      const rr = 19, cc = 2 * Math.PI * rr, off = cc * (1 - pct / 100);
      return `<div class="ms-ring"><svg width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="${rr}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="4.5"/><circle cx="24" cy="24" r="${rr}" fill="none" stroke="${col}" stroke-width="4.5" stroke-dasharray="${cc.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" stroke-linecap="round" transform="rotate(-90 24 24)"/><text x="24" y="27" text-anchor="middle" fill="#f8fafc" font-size="9.5" font-weight="700">${pct}%</text></svg><small>${lbl}</small></div>`;
    };
    $('msRingsBox').innerHTML = ring('SYNC', syncPct, '#38bdf8') + ring('CALL', callPct, '#818cf8') + ring('KPP', kppPct, '#2dd4bf') + ring('STOK', stkPct, '#fbbf24');

    $('msWaveBox').innerHTML =
      `<svg viewBox="0 0 300 60" style="width:100%;height:56px;display:block">
        <defs><linearGradient id="msG1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".35"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></linearGradient>
        <linearGradient id="msG2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#818cf8" stop-opacity=".32"/><stop offset="100%" stop-color="#818cf8" stop-opacity="0"/></linearGradient></defs>
        <path d="M0 42 C35 18,65 50,100 28 C135 8,165 44,205 20 C240 4,270 34,300 16 L300 60 L0 60 Z" fill="url(#msG2)"/>
        <path d="M0 42 C35 18,65 50,100 28 C135 8,165 44,205 20 C240 4,270 34,300 16" fill="none" stroke="#818cf8" stroke-width="1.8"/>
        <path d="M0 48 C40 32,80 54,120 32 C160 16,195 48,235 26 C265 16,285 36,300 24 L300 60 L0 60 Z" fill="url(#msG1)"/>
        <path d="M0 48 C40 32,80 54,120 32 C160 16,195 48,235 26 C265 16,285 36,300 24" fill="none" stroke="#38bdf8" stroke-width="1.8"/>
      </svg>`;

    const bars = [[42,65],[70,50],[55,82],[88,60],[62,74],[48,58]].map(([a, b], i) =>
      `<g transform="translate(${14 + i * 47},0)"><rect x="0" y="${44 - a * 0.4}" width="10" height="${a * 0.4}" rx="3" fill="#38bdf8"/><rect x="13" y="${44 - b * 0.4}" width="10" height="${b * 0.4}" rx="3" fill="#818cf8"/></g>`
    ).join('');
    $('msBarBox').innerHTML = `<svg viewBox="0 0 300 48" style="width:100%;height:46px;display:block">${bars}</svg>`;

    const pb = (l, p, c) => `<div class="ms-bar-row"><div class="ms-row"><span>${l}</span><b>${p}%</b></div><div class="ms-bar-trk"><div class="ms-bar-fill" style="width:${p}%;background:${c}"></div></div></div>`;
    $('msProgBars').innerHTML = pb('Sync Completion', syncPct, 'linear-gradient(90deg,#0284c7,#38bdf8)') + pb('Callsheet Progress', callPct, 'linear-gradient(90deg,#4f46e5,#818cf8)') + pb('KPP Coverage', kppPct, 'linear-gradient(90deg,#0d9488,#2dd4bf)');
  }

  function compressImg(inp, prevId, cb) {
    const f = inp.files?.[0]; if (!f) return; const r = new FileReader();
    r.onload = e => { const img = new Image(); img.onload = () => { const m = 1024; let w = img.width, h = img.height; if (w > m || h > m) { const s = m / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); } const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); const d = c.toDataURL('image/jpeg', 0.65); cb(d); const pv = $(prevId); if (pv) { pv.src = d; pv.style.display = 'block'; } toast(`Foto siap (~${Math.round(d.length * 0.75 / 1024)} KB)`, 'info'); }; img.src = e.target.result; };
    r.readAsDataURL(f);
  }
  async function syncOne(id) {
    const arr = getDrafts(), r = arr.find(x => x.local_id === id); if (!r || r.synced) return false;
    try { const res = await fetch(API_INPUT, { method:'POST', headers:authH(), body:JSON.stringify(r) }); if (!res.ok) return false; r.synced = true; r.photo_base64 = ''; setDrafts(arr); renderHistory(); renderPerf(); return true; } catch { return false; }
  }
  async function syncAll(quiet = false) {
    if (!navigator.onLine) { if (!quiet) toast('Offline: draft aman tersimpan', 'warning'); return; }
    const p = getDrafts().filter(x => !x.synced); if (!p.length) { if (!quiet) toast('Semua draft sudah terkirim', 'info'); return; }
    let ok = 0; for (const r of p) if (await syncOne(r.local_id)) ok++;
    if (!quiet || ok > 0) toast(ok ? `${ok} data terkirim` : 'Gagal sync / endpoint belum siap', ok ? 'success' : 'error');
  }
  function renderHistory() {
    const el = $('msHistList'); if (!el) return; const a = getDrafts();
    el.innerHTML = a.length ? a.slice(0, 40).map(r => `<div class="ms-item"><div class="ms-row"><b>${esc(r.outlet_name)}</b><span class="ms-pill ${r.synced ? 'p-ok' : 'p-wait'}">${r.synced ? 'Terkirim' : 'Pending'}</span></div><div style="color:#94a3b8;margin-top:2px">${esc(r.report_type)} • ${esc(r.brand || '-')} • ${r.qty_pack || 0} • ${esc(r.created_at)}</div>${r.note ? `<div style="margin-top:2px">${esc(r.note)}</div>` : ''}</div>`).join('') : 'Belum ada riwayat input.';
  }
  function updateMap() {
    const img = $('msMapImg'), emp = $('msMapEmpty'), txt = $('msGpsTxt'); if (!txt) return;
    const lat = Number(window.state?.lat), lng = Number(window.state?.lng);
    const ok = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
    if (!ok) { img?.classList.add('ms-hide'); emp?.classList.remove('ms-hide'); txt.textContent = 'Lat/Lng: Belum terdeteksi'; return; }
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
      localStorage.setItem(K_STOCK, JSON.stringify(stockCache)); fillBrands(); renderStock(); renderPerf();
      if (msg) toast(`Data diperbarui (${stockCache.length} brand)`);
    } catch (e) { if ($('msStkList')) $('msStkList').textContent = 'Gagal memuat: ' + e.message; }
  }
  const fillBrands = () => { if ($('msBrandList')) $('msBrandList').innerHTML = stockCache.map(x => `<option value="${esc(x.brand)}">`).join(''); };
  const renderStock = () => {
    const el = $('msStkList'); if (!el) return;
    const q = ($('msStkSearch')?.value || '').trim().toLowerCase();
    const l = stockCache.filter(x => !q || x.brand.toLowerCase().includes(q));
    el.innerHTML = l.length ? l.map(x => `<div class="ms-item"><div class="ms-row"><b>${esc(x.brand)}</b><span style="color:#7dd3fc">${x.box.toFixed(2)} Box</span></div><div style="color:#94a3b8">Tersedia: ${Math.round(x.pack).toLocaleString('id-ID')} Pack</div></div>`).join('') : 'Tidak ada data.';
  };

  const TITLES = { callsheet:'CALLSHEET', maps:'LIVE MAPS', kpp:'KPP INSPECTION', program:'PROGRAM & STOK', user:'USER INFO' };
  window.switchMobileTab = function (tab) {
    curTab = tab;
    const isHome = tab === 'home';
    $('msSubTop')?.classList.toggle('ms-hide', isHome);
    if (!isHome && $('msSubTitle')) $('msSubTitle').textContent = TITLES[tab] || tab.toUpperCase();
    ['home','callsheet','maps','kpp','program','user'].forEach(k => $(`msTab-${k}`)?.classList.toggle('ms-hide', k !== tab));
    layoutRadialMenu();
    if (isHome) renderPerf();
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
      installFetchHook(); buildRadialMenu(); bindDraggableFab(); renderNotifs();
      $('msBellBtn').onclick = () => {
        notifOpen = !notifOpen; $('msNotifPop').classList.toggle('open', notifOpen); $('msBellDot').style.display = 'none';
      };
      $('msSyncBtn').onclick = executeInPlaceSync; $('msSyncBtn2').onclick = executeInPlaceSync;
      $('msCallPhoto').onchange = e => compressImg(e.target, 'msCallPrev', d => { photoCall = d; });
      $('msKppPhoto').onchange = e => compressImg(e.target, 'msKppPrev', d => { photoKpp = d; });
      $('msCallSave').onclick = async () => {
        const out = $('msCallOut').value.trim(); if (!out) return toast('Nama Outlet wajib diisi', 'warning');
        const rec = { local_id:'C'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:$('msCallType').value, outlet_name:out, brand:$('msCallBrand').value.trim(), qty_pack:Number($('msCallQty').value||0), note:$('msCallNote').value.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoCall, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msCallOut','msCallBrand','msCallQty','msCallNote','msCallPhoto'].forEach(i => $(i).value = ''); photoCall = ''; $('msCallPrev').style.display = 'none';
        toast('Callsheet tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerf();
      };
      $('msKppSave').onclick = async () => {
        const out = $('msKppOut').value.trim(); if (!out) return toast('ID/Nama Outlet KPP wajib diisi', 'warning');
        const chk = [$('msKppSign').checked ? 'Signage:OK' : 'Signage:NO', $('msKppDisp').checked ? 'Display:OK' : 'Display:NO', $('msKppStk').checked ? 'Stok:OK' : 'Stok:NO'].join(', ');
        const rec = { local_id:'K'+Date.now(), sales_date:todayWita(), created_at:nowWita(), employee_id:curUser.nik||'', employee_name:curUser.name||'', region:curUser.region||'', wh:curUser.wh||'', report_type:'KPP', outlet_name:out, brand:$('msKppStat').value, qty_pack:0, note:`[${chk}] ${$('msKppNote').value.trim()}`.trim(), lat:window.state?.lat??'', lng:window.state?.lng??'', photo_base64:photoKpp, synced:false };
        const a = getDrafts(); a.unshift(rec); setDrafts(a);
        ['msKppOut','msKppNote','msKppPhoto'].forEach(i => $(i).value = ''); $('msKppSign').checked = $('msKppDisp').checked = $('msKppStk').checked = false; photoKpp = ''; $('msKppPrev').style.display = 'none';
        toast('KPP Inspection tersimpan'); if (navigator.onLine) await syncOne(rec.local_id); renderHistory(); renderPerf();
      };
      $('msStkRefBtn').onclick = () => loadStock(true); $('msStkSearch').oninput = renderStock;
      $('msGpsRefBtn').onclick = () => { window.startLiveGpsTracking?.(true); updateMap(); toast('Memperbarui GPS...', 'info'); };
      $('msGpsExtBtn').onclick = () => { const la = window.state?.lat, ln = window.state?.lng; if (la == null || ln == null) return toast('GPS belum aktif', 'warning'); window.open(`https://maps.google.com/?q=${la},${ln}`, '_blank'); };
      $('msLogoutBtn').onclick = () => { if (!confirm('Keluar dari akun ini?')) return; localStorage.removeItem(K_USER); localStorage.removeItem(K_TOK); location.reload(); };
      const updNet = () => { const on = navigator.onLine; $('msNetDot')?.classList.toggle('off', !on); $('msSubDot')?.classList.toggle('off', !on); if ($('msNetTxt')) $('msNetTxt').textContent = on ? 'ONLINE' : 'OFFLINE'; };
      window.addEventListener('online', () => { updNet(); executeInPlaceSync(); }); window.addEventListener('offline', updNet); updNet();
      if (!mapTimer) mapTimer = setInterval(() => { if (!$('msTab-maps')?.classList.contains('ms-hide')) updateMap(); }, 2500);
    }
    const nm = curUser.name || curUser.nik || '-', wh = curUser.wh || '-', reg = curUser.region || '-';
    $('msWhLbl').textContent = wh;
    $('msHomeName').textContent = nm; $('msHomePos').textContent = curUser.position || 'FIELD USER';
    $('msHomeNik').textContent = curUser.nik || '-'; $('msHomeWh').textContent = wh; $('msHomeReg').textContent = reg;
    $('msHomeAva').innerHTML = curUser.profileUrl ? `<img src="${esc(curUser.profileUrl)}" alt="">` : esc(String(nm).trim().charAt(0).toUpperCase() || '?');
    $('msUserDetail').innerHTML = `<b>NIK:</b> ${esc(curUser.nik || '-')}<br><b>Nama:</b> ${esc(nm)}<br><b>Jabatan:</b> ${esc(curUser.position || '-')}<br><b>Region:</b> ${esc(reg)}<br><b>Warehouse:</b> ${esc(wh)}<br><b>Device:</b> ${esc(window.state?.deviceId || '-')}`;
    try { stockCache = JSON.parse(localStorage.getItem(K_STOCK) || '[]'); } catch { stockCache = []; }
    fillBrands(); renderStock(); renderHistory(); renderPerf();
    window.switchMobileTab('home');
  };
})();