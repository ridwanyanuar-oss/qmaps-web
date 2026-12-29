// =========================================================================
// QMAPS MODULE: DASHBOARD SHELL & CORE WORKSPACE (SAP UI/UX THEME)
// File: qmaps/js/dashboard-shell.js
// =========================================================================
(function () {
  window.__QMAPS_DASHBOARD_SHELL_LOADED__ = true;

  // 0. AUDIO ENGINE (HOLO-CLICK.MP3) + ELECTRIC SPARK CANVAS
  const HOLO_SOUND_URL = 'assets/holo-click.mp3';
  let holoBaseAudio = null, portalSparkCanvas = null, portalSparkCtx = null, portalSparks = [], portalSparkRafId = null;

  const initPortalHoloAudio = () => {
    if (!holoBaseAudio) { holoBaseAudio = new Audio(HOLO_SOUND_URL); holoBaseAudio.preload = 'auto'; holoBaseAudio.volume = 0.18; }
    return holoBaseAudio;
  };
  function ensurePortalSparkCanvas() {
    if (portalSparkCanvas && document.body.contains(portalSparkCanvas)) return;
    let ex = document.getElementById('holoClickSparkCanvas');
    if (ex) { portalSparkCanvas = ex; portalSparkCanvas.style.zIndex = '99999'; }
    else {
      portalSparkCanvas = document.createElement('canvas');
      portalSparkCanvas.id = 'holoClickSparkCanvas';
      portalSparkCanvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999;';
      document.body.appendChild(portalSparkCanvas);
    }
    portalSparkCtx = portalSparkCanvas.getContext('2d');
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      portalSparkCanvas.width = Math.floor(window.innerWidth * dpr);
      portalSparkCanvas.height = Math.floor(window.innerHeight * dpr);
      portalSparkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    if (!window.__QMAPS_PORTAL_SPARK_RESIZE_BOUND__) { window.__QMAPS_PORTAL_SPARK_RESIZE_BOUND__ = true; window.addEventListener('resize', resize); }
  }
  function spawnPortalElectricSparks(x, y, intensity = 'click') {
    if (document.hidden) return;
    ensurePortalSparkCanvas();
    const isClick = intensity === 'click', branches = isClick ? 6 : 3, maxL = isClick ? 30 : 18, minL = isClick ? 12 : 7;
    for (let i = 0; i < branches; i++) {
      const ang = Math.random() * Math.PI * 2, len = minL + Math.random() * (maxL - minL), segs = isClick ? 4 : 3, pts = [{ x, y }];
      for (let s = 1; s <= segs; s++) {
        const t = s / segs, jit = (Math.random() - 0.5) * (isClick ? 8 : 5), perp = ang + Math.PI / 2;
        pts.push({ x: x + Math.cos(ang) * len * t + Math.cos(perp) * jit, y: y + Math.sin(ang) * len * t + Math.sin(perp) * jit });
      }
      portalSparks.push({ points: pts, life: 1, decay: isClick ? 0.08 : 0.11, width: isClick ? (0.9 + Math.random() * 0.7) : (0.6 + Math.random() * 0.45), color: Math.random() > 0.35 ? '#7dd3fc' : '#e0f2fe' });
    }
    if (!portalSparkRafId) portalSparkRafId = requestAnimationFrame(renderPortalSparks);
  }
  function renderPortalSparks() {
    if (!portalSparkCtx || !portalSparkCanvas) { portalSparkRafId = null; return; }
    portalSparkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (document.hidden) { portalSparks = []; portalSparkRafId = null; return; }
    for (let i = portalSparks.length - 1; i >= 0; i--) {
      const sp = portalSparks[i]; sp.life -= sp.decay;
      if (sp.life <= 0) { portalSparks.splice(i, 1); continue; }
      portalSparkCtx.save();
      portalSparkCtx.globalAlpha = Math.max(0, sp.life);
      portalSparkCtx.strokeStyle = sp.color; portalSparkCtx.lineWidth = sp.width;
      portalSparkCtx.lineCap = 'round'; portalSparkCtx.lineJoin = 'round';
      portalSparkCtx.shadowColor = '#38bdf8'; portalSparkCtx.shadowBlur = 7;
      portalSparkCtx.beginPath();
      sp.points.forEach((pt, idx) => idx === 0 ? portalSparkCtx.moveTo(pt.x, pt.y) : portalSparkCtx.lineTo(pt.x, pt.y));
      portalSparkCtx.stroke();
      portalSparkCtx.fillStyle = '#fff'; portalSparkCtx.beginPath();
      portalSparkCtx.arc(sp.points[0].x, sp.points[0].y, 1.3 * sp.life, 0, Math.PI * 2); portalSparkCtx.fill();
      portalSparkCtx.restore();
    }
    portalSparkRafId = portalSparks.length ? requestAnimationFrame(renderPortalSparks) : null;
  }
  window.playPortalWakeupSound = function (force = false, x = null, y = null, intensity = 'click') {
    const now = Date.now();
    if (!force && now - (window.__QMAPS_LAST_WAKEUP_TS__ || 0) < 80) return;
    window.__QMAPS_LAST_WAKEUP_TS__ = now;
    try { const sfx = initPortalHoloAudio().cloneNode(); sfx.volume = intensity === 'click' ? 0.18 : 0.08; sfx.play?.().catch(() => {}); } catch (_) {}
    if (x === null || y === null) {
      const a = document.activeElement;
      if (a && a !== document.body && a.getBoundingClientRect) { const r = a.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      else { x = window.innerWidth / 2; y = window.innerHeight / 2; }
    }
    spawnPortalElectricSparks(x, y, intensity);
  };
  window.playOrgWakeupSound = window.playPortalWakeupSound;

  function bindGlobalMenuClickSound() {
    if (window.__QMAPS_PORTAL_MENU_AUDIO_BOUND__) return;
    window.__QMAPS_PORTAL_MENU_AUDIO_BOUND__ = true;
    document.addEventListener('pointerdown', (e) => {
      const t = e.target; if (!t?.closest) return;
      const el = t.closest('button,a,[role="button"],.gnis-tree-node,.gnis-tree-group-bar,.gnis-vertical-strip,[data-sidebar-leaf],[data-tab],[onclick]');
      if (!el || el.disabled) return;
      if (el.closest('#appShell,#orgEditModal,#specNodeConfigModal,#srsvModal')) window.playPortalWakeupSound(false, e.clientX, e.clientY, 'click');
    }, true);
  }
  function bindTabVisibilityGuard() {
    if (window.__QMAPS_VISIBILITY_GUARD_BOUND__) return;
    window.__QMAPS_VISIBILITY_GUARD_BOUND__ = true;
    document.addEventListener('visibilitychange', () => { if (document.hidden) { window.stopOrgTeamAutoplay?.(false, false); window.QmapsFaceFX?.stopHeartbeatAudio?.(); } });
  }
  function releaseStuckBootOverlay() {
    ['qmapsBootOverlay','qmapsInitialBootLoader','bootLoaderOverlay','cinematicBootOverlay'].forEach(id => {
      const el = document.getElementById(id); if (el) { el.style.opacity = '0'; el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), 450); }
    });
    document.querySelectorAll('body > div').forEach(div => {
      if (['qmapsPermGate','appShell','loginScreen','dashboardMountRoot'].includes(div.id)) return;
      if ((div.textContent || '').toUpperCase().includes('WELCOME TO THE Q-MAPS SYSTEM')) {
        div.style.opacity = '0'; div.style.pointerEvents = 'none'; setTimeout(() => div.remove(), 450);
      }
    });
  }

  // SAP CLASSIC ENTERPRISE STYLES
  const SAP_STYLE_CSS = `
    #appShell.sap-shell{background:#dfe7f1;color:#1b2b44;font-family:Tahoma,"Segoe UI",Arial,sans-serif;}
    #appShell .sap-topbar{background:linear-gradient(180deg,#f9fbfe 0%,#e9eff7 55%,#d8e1ed 100%);border-bottom:1px solid #aebccf;color:#1c3557;box-shadow:inset 0 1px 0 #fff;}
    #appShell .sap-ribbon{background:linear-gradient(180deg,#f3f6fb 0%,#e1e9f4 52%,#ced9e8 100%);border-bottom:1px solid #9eb1c8;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(15,23,42,.08);}
    #appShell .sap-tile-btn{background:linear-gradient(180deg,#ffffff 0%,#edf2f8 65%,#dbe4f0 100%);border:1px solid #a9b9cd;color:#1e3a5f;box-shadow:inset 0 1px 0 #fff,0 1px 1px rgba(15,23,42,.06);border-radius:3px;transition:all .15s;}
    #appShell .sap-tile-btn:hover{background:linear-gradient(180deg,#fff9e6 0%,#ffeeb8 100%);border-color:#c99a2e;color:#1a2d47;}
    #appShell .sap-tile-btn.is-active,#appShell .sap-brand-pill{background:linear-gradient(180deg,#2d64ab 0%,#1d4b8a 55%,#123568 100%);border:1px solid #0e2a54;color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.35);}
    #appShell .sap-strip{background:linear-gradient(180deg,#2a5c9e 0%,#173d74 52%,#0f2952 100%);border-right:1px solid #0c2244;}
    #appShell .sap-strip .gnis-vertical-strip{color:#dbeafe;border:1px solid transparent;border-radius:2px;}
    #appShell .sap-strip .gnis-vertical-strip:hover{background:rgba(255,255,255,.14);color:#fff;}
    #appShell .sap-strip .gnis-vertical-strip.is-strip-active,#appShell .sap-strip .bg-\\[\\#527CA3\\]{background:linear-gradient(180deg,#e9f1fb 0%,#cddcf0 100%)!important;color:#123462!important;border-color:#7d9abf;box-shadow:inset 0 1px 0 #fff;}
    #appShell .sap-sidebar{background:linear-gradient(180deg,#1d5091 0%,#153c73 48%,#0d274d 100%);border-right:1px solid #8ea3bd;color:#eaf2fc;}
    #appShell .sap-sidebar-search{background:linear-gradient(180deg,#255ba1 0%,#1a4680 100%);border-bottom:1px solid rgba(255,255,255,.18);}
    #appShell .sap-sidebar-head{background:linear-gradient(180deg,#133564 0%,#0f2a50 100%);border-bottom:1px solid rgba(255,255,255,.16);color:#f8fafc;}
    #appShell .sap-tree-wrap{background:transparent!important;color:#eaf2fc!important;}
    #appShell .sap-tree-wrap .gnis-tree-node{color:#dbeafe!important;border-radius:2px;padding:3px 6px;border:1px solid transparent;}
    #appShell .sap-tree-wrap .gnis-tree-node:hover{background:rgba(255,255,255,.14)!important;color:#fff!important;}
    #appShell .sap-tree-wrap .gnis-tree-node.is-active{background:linear-gradient(180deg,#ffffff 0%,#e5eef9 100%)!important;color:#10305e!important;border-color:#88a4c7!important;font-weight:700;box-shadow:inset 0 1px 0 #fff;}
    #appShell .sap-tree-wrap .gnis-tree-group-bar{background:rgba(255,255,255,.08)!important;color:#f1f6fd!important;border:1px solid rgba(255,255,255,.12);border-radius:2px;padding:3px 5px;margin-bottom:2px;font-weight:700;}
    #appShell .sap-tree-wrap .gnis-tree-group-bar:hover,#appShell .sap-tree-wrap .gnis-tree-group-bar.is-expanded{background:rgba(255,255,255,.16)!important;color:#fff!important;}
    #appShell .sap-tree-wrap .gnis-pm-icon{background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);color:#fff;width:13px;height:13px;line-height:11px;display:inline-flex;align-items:center;justify-content:center;border-radius:2px;font-size:10px;margin-right:3px;}
    #appShell .sap-tab-bar{background:linear-gradient(180deg,#eef3f9 0%,#dce6f2 55%,#c9d6e7 100%);border-bottom:1px solid #96abC4;color:#16345d;box-shadow:inset 0 1px 0 #fff;}
    #appShell .sap-statusbar{background:linear-gradient(180deg,#f5f8fc 0%,#e2eaf4 55%,#cdd8e6 100%);border-top:1px solid #9cb0c7;color:#1d3a62;box-shadow:inset 0 1px 0 #fff;}
    #appShell .sap-btn{background:linear-gradient(180deg,#fffdf4 0%,#f7f9fc 60%,#dce5f0 100%);border:1px solid #8ea3be;color:#1b365d;box-shadow:inset 0 1px 0 #fff;}
    #appShell .sap-btn:hover{background:linear-gradient(180deg,#fff6d6 0%,#ffe7a3 100%);border-color:#c6982a;}
    #appShell .sap-mobile-nav{background:linear-gradient(180deg,#215393 0%,#102b54 100%);border-top:1px solid #7f9cc2;}
    #appShell main{background:#eef3f8;}
  `;

  function injectSapThemeStyle() {
    if (document.getElementById('qmapsSapThemeStyle')) return;
    const s = document.createElement('style');
    s.id = 'qmapsSapThemeStyle';
    s.textContent = SAP_STYLE_CSS;
    document.head.appendChild(s);
  }

  const DASHBOARD_HTML = `
  <div id="appShell" class="sap-shell hidden w-full min-h-screen md:h-screen md:max-h-screen bg-[#dfe7f1] text-slate-800 flex flex-col overflow-x-hidden md:overflow-hidden relative font-sans">
    <!-- 1. SAP Top System Menu Strip -->
    <div class="gnis-topbar sap-topbar relative px-3 py-1 flex items-center justify-between text-[10.5px] z-[1300]">
      <div class="flex items-center gap-2 min-w-0">
        <span class="relative flex h-2 w-2 shrink-0" title="Status Online User">
          <span id="appOnlinePing" class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-70"></span>
          <span id="appOnlineCircle" class="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
        </span>
        <span class="leading-none text-[#1c3557] truncate">Welcome, <strong id="headerUserName" class="text-[#0e2f5c] uppercase">-</strong></span>
        <span id="headerUserBadge" class="inline-block px-1.5 py-0.5 rounded-xs bg-white/80 border border-[#9eb1c8] text-[#1c4b86] font-bold text-[9px] leading-none shrink-0">-</span>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span id="headerLastOnline" class="hidden sm:inline text-[9.5px] text-[#35537a] font-medium">online: -</span>
        <div class="relative" id="refreshDropdownWrap">
          <button id="syncBtn" type="button" title="Pilih Mode Sync" class="sap-btn px-2 py-0.5 rounded-xs font-bold text-[10px] flex items-center gap-1 cursor-pointer">
            <svg id="syncIcon" class="w-3 h-3 text-[#1d4b8a] transition-transform duration-500" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
            <span class="hidden sm:inline">Sync</span><span class="text-[8px] opacity-80">▾</span>
          </button>
          <div id="refreshOptionMenu" class="hidden absolute right-0 mt-1 w-44 rounded-xs bg-white text-slate-800 shadow-xl border border-[#8ea3be] z-[1200] overflow-hidden text-[10.5px]">
            <button type="button" id="optRefreshOnlyBtn" class="w-full px-3 py-2 text-left hover:bg-[#eaf1fa] flex items-center gap-2 font-bold text-[#1d4b8a] border-b border-slate-200 cursor-pointer"><span>🔄</span><div><div>Refresh Only</div><div class="text-[8.5px] font-normal text-slate-500">Sync GPS &amp; data terbaru</div></div></button>
            <button type="button" id="optHardResetBtn" class="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-center gap-2 font-bold text-rose-600 cursor-pointer"><span>⚡</span><div><div>Hard Reset</div><div class="text-[8.5px] font-normal text-slate-500">Hapus cache &amp; muat ulang</div></div></button>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. SAP Module Icon Ribbon -->
    <header class="gnis-menubar sap-ribbon px-2.5 py-1.5 z-40">
      <div class="flex items-center justify-between gap-2 overflow-x-auto">
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="sap-brand-pill px-3 py-1 rounded-xs text-[11px] font-extrabold tracking-wide flex items-center gap-1.5"><span>▣</span><span>Sales-Portal</span></span>
          <button type="button" data-tab="utama" class="nav-tab-top sap-tile-btn hidden md:flex px-2.5 py-1 text-[10.5px] font-bold items-center gap-1.5 cursor-pointer"><span>🗺️</span><span>Live Map MNT.</span></button>
          <button type="button" onclick="openCustomerDatabase()" class="sap-tile-btn hidden md:flex px-2.5 py-1 text-[10.5px] font-bold items-center gap-1.5 cursor-pointer"><span>👥</span><span>Customer Data MNT.</span></button>
          <button type="button" onclick="openSalesmanSalesDetailView()" class="sap-tile-btn hidden md:flex px-2.5 py-1 text-[10.5px] font-bold items-center gap-1.5 cursor-pointer"><span>📊</span><span>Report MNT.</span></button>
          <button type="button" data-tab="profile" class="nav-tab-top sap-tile-btn hidden md:flex px-2.5 py-1 text-[10.5px] font-bold items-center gap-1.5 cursor-pointer"><span>⚙️</span><span>Environment</span></button>
        </div>
        <div class="hidden sm:flex items-center gap-1.5 shrink-0 text-[10px] font-bold text-[#1d4375]">
          <span class="px-2 py-0.5 rounded-xs bg-white/75 border border-[#a9b9cd]">SAP-Style Workspace</span>
        </div>
      </div>
    </header>

    <!-- 3. Main ERP Workspace -->
    <div class="flex-1 flex w-full overflow-hidden relative">
      <!-- Vertical Strip Kiri -->
      <div class="sap-strip hidden lg:flex w-6 shrink-0 flex-col items-center pt-2 gap-1.5 text-[9.5px] font-bold select-none z-30">
        <button id="sideStripSelectBtn" type="button" onclick="switchLeftSidebarMode('select'); window.toggleLeftTreeSidebar?.(true);" class="gnis-vertical-strip py-2.5 px-0.5 bg-[#527CA3] text-white rounded-xs cursor-pointer transition">Select menu</button>
        <button id="sideStripMyMenuBtn" type="button" onclick="switchLeftSidebarMode('mymenu'); window.toggleLeftTreeSidebar?.(true);" class="gnis-vertical-strip py-2.5 px-0.5 text-slate-200 rounded-xs cursor-pointer transition">My menu</button>
        <button id="sideStripDatabaseBtn" type="button" onclick="switchLeftSidebarMode('database'); window.toggleLeftTreeSidebar?.(true);" class="gnis-vertical-strip py-2.5 px-0.5 text-slate-200 rounded-xs cursor-pointer transition">Database</button>
      </div>

      <!-- Handle Hide/Show Sidebar -->
      <div class="hidden md:block relative w-0 h-full z-[45] select-none">
        <button id="toggleLeftTreeSidebarHandle" type="button" onclick="toggleLeftTreeSidebar()" title="Hide & Show Menu Submenu" class="absolute left-0 top-1/2 -translate-y-1/2 w-3.5 h-16 bg-[#173d74]/90 hover:bg-[#2d64ab] border border-l-0 border-white/40 rounded-r-md shadow-md flex items-center justify-center text-amber-200 cursor-pointer transition-colors">
          <svg id="leftTreeSidebarChevronIcon" class="w-3 h-3 transition-transform duration-300" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg>
        </button>
      </div>

      <!-- Left SAP Blue Navigation Sidebar -->
      <aside id="leftTreeMenuSidebar" class="sap-sidebar hidden md:flex md:w-56 shrink-0 flex-col justify-between select-none transition-all duration-300 ease-out overflow-hidden">
        <div class="w-56 shrink-0 flex flex-col min-h-0 flex-1">
          <div class="sap-sidebar-search p-2 flex items-center gap-1 shrink-0">
            <input type="text" placeholder="Cari menu / outlet..." onfocus="openCustomerDatabase()" class="w-full px-2 py-1 text-[10.5px] bg-white text-slate-800 border border-[#7c98ba] rounded-xs focus:outline-none" />
            <button type="button" onclick="openCustomerDatabase()" class="sap-btn px-2 py-1 text-[10px] font-bold rounded-xs shrink-0 cursor-pointer">Find</button>
          </div>
          <div class="sap-sidebar-head px-2.5 py-1.5 flex items-center justify-between gap-1 shrink-0">
            <span id="leftSidebarHeaderTitle" class="text-[11px] font-extrabold truncate">Sales(TSM)</span>
            <div id="selectMenuTreeToolbar" class="flex items-center gap-1 shrink-0">
              <button type="button" onclick="toggleAllSidebarTrees(true)" title="Expand All Menu" class="w-5 h-5 bg-white/15 hover:bg-white/25 border border-white/35 rounded-xs text-[10px] font-extrabold text-white flex items-center justify-center cursor-pointer">+</button>
              <button type="button" onclick="toggleAllSidebarTrees(false)" title="Collapse All Menu" class="w-5 h-5 bg-white/15 hover:bg-white/25 border border-white/35 rounded-xs text-[10px] font-extrabold text-white flex items-center justify-center cursor-pointer">−</button>
            </div>
          </div>

          <!-- PANEL 1: SELECT MENU -->
          <div id="leftSidebarSelectPanel" class="sap-tree-wrap py-1.5 pl-2.5 pr-1.5 text-[11px] flex-1 overflow-y-auto select-none">
            <ul class="gnis-tree-root">
              <li>
                <div onclick="toggleSidebarMenuGroup('rootPortalSubtree','rootPortalToggleIcon')" class="gnis-tree-node font-bold -ml-[14px] pl-0">
                  <span id="rootPortalToggleIcon" class="gnis-pm-icon">−</span><span class="text-xs leading-none">🖥️</span><span class="truncate">Sales-Portal MNT.</span>
                </div>
                <ul id="rootPortalSubtree" class="gnis-tree-sub space-y-0.5 mt-0.5">
                  <li>
                    <div onclick="toggleSidebarMenuGroup('fieldOperationSubmenu','fieldOperationToggleIcon',this)" class="gnis-tree-group-bar"><span id="fieldOperationToggleIcon" class="gnis-pm-icon">+</span><span class="truncate">Field Operation MNT.</span></div>
                    <ul id="fieldOperationSubmenu" class="gnis-tree-leaf-list hidden">
                      <li><button type="button" data-sidebar-leaf="utama" onclick="selectSidebarLeaf(this); switchTab('utama'); window.playEarthToUserZoomIntro?.(true);" class="gnis-tree-node is-active w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Live Map Tracking</span></button></li>
                    </ul>
                  </li>
                  <li>
                    <div onclick="toggleSidebarMenuGroup('masterDataSubmenu','masterDataToggleIcon',this)" class="gnis-tree-group-bar"><span id="masterDataToggleIcon" class="gnis-pm-icon">+</span><span class="truncate">Customer Data MNT.</span></div>
                    <ul id="masterDataSubmenu" class="gnis-tree-leaf-list hidden">
                      <li><button type="button" data-sidebar-leaf="database" onclick="selectSidebarLeaf(this); openCustomerDatabase()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Cust Detail Inquiry</span></button></li>
                      <li id="menu-operational-plan"><button type="button" id="qmapsSubMenuOperationalPlanBtn" data-sidebar-leaf="operational-plan" onclick="selectSidebarLeaf(this); openOperationalPlan()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Operational Plan</span></button></li>
                      <li id="menu-reroute-project"><button type="button" id="qmapsSubMenuRerouteProjectBtn" data-sidebar-leaf="reroute-project" onclick="selectSidebarLeaf(this); openRerouteProject()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Reroute Project</span></button></li>
                    </ul>
                  </li>
                  <li id="qmapsMenuDepSalesWrap">
                    <div onclick="toggleSidebarMenuGroup('qmapsDepSalesSubList','qmapsDepSalesIcon',this)" class="gnis-tree-group-bar"><span id="qmapsDepSalesIcon" class="gnis-pm-icon">+</span><span class="truncate">Dep. Sales MNT.</span></div>
                    <ul id="qmapsDepSalesSubList" class="gnis-tree-leaf-list hidden">
                      <li><button type="button" id="qmapsSubMenuDepStockBtn" data-sidebar-leaf="dep-stock" onclick="selectSidebarLeaf(this); openDepStockStatusView();" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Dep. Stock Status</span></button></li>
                      <li><button type="button" id="qmapsSubMenuProductMntBtn" data-sidebar-leaf="product-mnt" onclick="selectSidebarLeaf(this); openProductMntView();" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Product MNT</span></button></li>
                    </ul>
                  </li>
                  <li>
                    <div onclick="toggleSidebarMenuGroup('reportMntSubmenu','reportMntToggleIcon',this)" class="gnis-tree-group-bar"><span id="reportMntToggleIcon" class="gnis-pm-icon">+</span><span class="truncate">Report MNT.</span></div>
                    <ul id="reportMntSubmenu" class="gnis-tree-leaf-list hidden">
                      <li><button type="button" data-sidebar-leaf="cmecreport" onclick="selectSidebarLeaf(this); openCmEcReportView()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">CM EC Report</span></button></li>
                      <li><button type="button" data-sidebar-leaf="salesreport" onclick="selectSidebarLeaf(this); openSalesmanSalesDetailView()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Sales Detail View</span></button></li>
                      <li><button type="button" data-sidebar-leaf="distdetail" onclick="selectSidebarLeaf(this); window.openDistributionDetailView?.()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Distribution Detail View</span></button></li>
                      <li><button type="button" data-sidebar-leaf="summarydb" onclick="selectSidebarLeaf(this); openSummaryReportDbView()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Summary Report (DB)</span></button></li>
                    </ul>
                  </li>
                  <li>
                    <div onclick="toggleSidebarMenuGroup('masterDataProgramSubmenu','masterDataProgramToggleIcon',this)" class="gnis-tree-group-bar"><span id="masterDataProgramToggleIcon" class="gnis-pm-icon">+</span><span class="truncate">Master Program MNT.</span></div>
                    <ul id="masterDataProgramSubmenu" class="gnis-tree-leaf-list hidden">
                      <li><button type="button" id="qmapsSubMenuStockReservationBtn" data-sidebar-leaf="stock-reservation" onclick="selectSidebarLeaf(this); openStockReservationView()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Stock Reservation</span></button></li>
                      <li><button type="button" id="qmapsSubMenuDepStockWeeklyBtn" data-sidebar-leaf="dep-stock-weekly" onclick="selectSidebarLeaf(this); openDepStockWeeklyView()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Dep. Stock Weekly</span></button></li>
                      <li><button type="button" id="qmapsSubMenuDepStockDailyBtn" data-sidebar-leaf="dep-stock-daily" onclick="selectSidebarLeaf(this); openDepStockDailyView()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Dep. Stock Daily</span></button></li>
                      <li><button type="button" data-sidebar-leaf="salesdetail" onclick="selectSidebarLeaf(this); openSalesDetailView()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Program Detail View</span></button></li>
                    </ul>
                  </li>
                  <li>
                    <div onclick="toggleSidebarMenuGroup('controlMonitoringSubmenu','controlMonitoringToggleIcon',this)" class="gnis-tree-group-bar"><span id="controlMonitoringToggleIcon" class="gnis-pm-icon">+</span><span class="truncate">Control Monitoring.</span></div>
                    <ul id="controlMonitoringSubmenu" class="gnis-tree-leaf-list hidden">
                      <li id="sidebarCctvBardiItem"><button type="button" data-sidebar-leaf="cctv-bardi" onclick="selectSidebarLeaf(this); openWarehouseCctvSession();" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">📹</span><span class="truncate">Live Mess CCTV</span></button></li>
                    </ul>
                  </li>
                </ul>
              </li>
              <li class="mt-1">
                <div onclick="toggleSidebarMenuGroup('systemManagerSubmenu','systemManagerToggleIcon',this)" class="gnis-tree-group-bar is-expanded"><span id="systemManagerToggleIcon" class="gnis-pm-icon">−</span><span class="truncate">System Manager</span></div>
                <ul id="systemManagerSubmenu" class="gnis-tree-leaf-list">
                  <li><button type="button" data-sidebar-leaf="org-table" onclick="selectSidebarLeaf(this); openOrgChartModule()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Organization Structure</span></button></li>
                  <li><button type="button" data-sidebar-leaf="user-mgmt" onclick="selectSidebarLeaf(this); openUserManagementModule()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">User Management</span></button></li>
                  <li><button type="button" data-sidebar-leaf="profile" onclick="selectSidebarLeaf(this); switchTab('profile')" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">≡</span><span class="truncate">Setting My Environment</span></button></li>
                  <li id="sidebarQmapsStudioItem" class="hidden"><button type="button" data-sidebar-leaf="qmaps-studio" onclick="selectSidebarLeaf(this); openQmapsStudioModule()" class="gnis-tree-node w-full text-left"><span class="gnis-doc-icon">▤</span><span class="truncate">Studio Editor</span></button></li>
                </ul>
              </li>
            </ul>
          </div>

          <!-- PANEL 2: MY MENU -->
          <div id="leftSidebarMyMenuPanel" class="sap-tree-wrap hidden py-1.5 pl-2.5 pr-1.5 text-[11px] flex-1 overflow-y-auto select-none">
            <ul class="gnis-tree-root"><li><div onclick="toggleSidebarMenuGroup('myMenuLinksList','myMenuToggleIcon')" class="gnis-tree-node font-bold -ml-[14px] pl-0"><span id="myMenuToggleIcon" class="gnis-pm-icon">−</span><span class="text-xs leading-none">📁</span><span class="truncate">Monitoring Links</span></div><div id="myMenuLinksList" class="gnis-tree-leaf-list pt-0.5"><p class="text-[10px] text-sky-200/80 py-1 px-2">Memuat daftar link...</p></div></li></ul>
          </div>

          <!-- PANEL 3: DATABASE -->
          <div id="leftSidebarDatabasePanel" class="sap-tree-wrap hidden py-1.5 pl-2.5 pr-1.5 text-[11px] flex-1 overflow-y-auto select-none">
            <ul class="gnis-tree-root"><li><div onclick="toggleSidebarMenuGroup('databaseMenuLinksList','dbMenuToggleIcon')" class="gnis-tree-node font-bold -ml-[14px] pl-0"><span id="dbMenuToggleIcon" class="gnis-pm-icon">−</span><span class="text-xs leading-none">🗄️</span><span class="truncate">Database MNT.</span></div><div id="databaseMenuLinksList" class="gnis-tree-leaf-list pt-0.5"><p class="text-[10px] text-sky-200/80 py-1 px-2">Siap ditambahkan menu...</p></div></li></ul>
          </div>
        </div>

        <div class="w-56 shrink-0 mt-auto p-2 bg-[#0b2144]/90 border-t border-white/15 text-[10px] text-sky-100 space-y-0.5">
          <p class="font-extrabold text-amber-200 truncate" id="dashboardWelcomeName">User Session</p>
          <p id="dashboardRegionPill" class="text-sky-200/90 truncate">TSPM Enterprise</p>
        </div>
      </aside>

      <!-- Right Main Workspace -->
      <div class="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <main class="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden pb-20 md:pb-0">
          <!-- SAP Title / Breadcrumb Bar -->
          <div class="gnis-tab-bar sap-tab-bar px-3 py-1 flex items-center justify-between gap-2 text-[11px] shrink-0">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-[#c58a1b] font-bold">★</span>
              <span id="gnisBreadcrumbTitle" class="font-extrabold italic text-[#13325b] truncate">[RMUM20101A] Sales-Portal &gt; Live Map &amp; Field Operation</span>
            </div>
            <div class="hidden items-center gap-1.5 shrink-0">
              <span id="workStatusBadge" class="px-2 py-0.5 rounded-xs bg-emerald-600 text-white text-[9.5px] font-extrabold">SEDANG BEKERJA</span>
              <button id="endWorkBtn" type="button" class="px-2.5 py-0.5 rounded-xs bg-[#E06666] hover:bg-rose-600 text-white font-bold text-[10px] shadow-xs transition">End Shift</button>
            </div>
          </div>

          <!-- TAB 1: LIVE MAP -->
          <section id="tab-utama" class="flex-1 flex flex-col w-full min-w-0 min-h-0 p-0 gap-0 overflow-hidden">
            <div class="hidden w-full border border-slate-300 rounded-xs bg-[#F8FAFC] px-2.5 py-1.5 shrink-0 items-center justify-between gap-2">
              <div class="gnis-section-title min-w-0"><span class="w-3.5 h-3.5 rounded-xs bg-[#1d4b8a] text-white inline-flex items-center justify-center text-[9px] shrink-0">▸</span><span class="truncate">ST.Info &amp; Field Telemetry (<span id="cardRegCode" class="text-blue-700 font-extrabold">-</span>)</span></div>
              <div class="flex items-center gap-2 text-[10px] shrink-0"><span class="font-mono font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-xs" id="liveStopwatch">00 : 00 : 00</span><button id="startResumeBtn" type="button" disabled class="hidden">TELAH DIMULAI</button></div>
            </div>
            <div id="mapContainerBox" class="relative w-full h-full flex-1 min-h-0 bg-[#E8ECEF] overflow-hidden">
              <div id="real3dEarthContainer" class="hidden absolute inset-0 z-20 bg-[#020617] pointer-events-none transition-opacity duration-700"></div>
              <div id="gojekLiveMap" class="w-full h-full z-10 overflow-hidden"></div>

              <!-- Map Control Drawer Kiri -->
              <div id="mapLeftControlDrawer" class="absolute left-0 top-0 bottom-0 h-full z-40 flex items-center transition-transform duration-300 ease-out" style="transform:translateX(0px);">
                <div class="relative z-30 h-full w-11 bg-slate-950/35 backdrop-blur-lg border-r border-white/25 shadow-[4px_0_24px_rgba(0,0,0,0.22)] py-3 px-1.5 flex flex-col items-center justify-between shrink-0">
                  <div class="flex flex-col items-center gap-2">
                    <button id="toggleFullscreenMapBtn" type="button" title="Layar Penuh Peta" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 border border-white/20 hover:border-amber-400/70 text-white shadow-sm flex items-center justify-center transition cursor-pointer"><svg id="expandMapIcon" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4" /></svg><svg id="compressMapIcon" class="w-4 h-4 hidden text-amber-300" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg></button>
                    <button id="simDriveBtn" type="button" title="Kompas / Tes Gerak GPS" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 border border-white/20 hover:border-amber-400/70 shadow-sm flex items-center justify-center transition cursor-pointer"><svg id="simDriveCompass" class="w-5 h-5 transition-transform duration-500" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.5" stroke="#E2E8F0" stroke-width="1.8" stroke-opacity="0.85" /><polygon points="12,3.5 15,12 12,10.2 9,12" fill="#EF4444" /><polygon points="12,20.5 15,12 12,13.8 9,12" fill="#38BDF8" /><circle cx="12" cy="12" r="1.4" fill="#FFF" /></svg></button>
                    <div class="w-5 h-px bg-white/25 my-0.5"></div>
                    <div class="relative flex items-center" id="radarRadiusPickerWrap">
                      <button id="toggleRadarRadiusBtn" type="button" onclick="toggleRadarRadiusMenu(event)" title="Atur Radius Deteksi Radar (KM)" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 border border-white/20 hover:border-rose-400/80 text-rose-300 font-extrabold text-[8.5px] leading-tight shadow-sm flex flex-col items-center justify-center transition cursor-pointer"><svg class="w-3 h-3 mb-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9" stroke-dasharray="4 2" /><circle cx="12" cy="12" r="3" fill="currentColor" /></svg><span id="radarRadiusBtnLabel">1KM</span></button>
                      <div id="radarRadiusMenu" class="hidden absolute left-11 top-1/2 -translate-y-1/2 z-50 rounded-xl bg-slate-950/65 backdrop-blur-xl p-1.5 shadow-2xl border border-white/25 flex flex-wrap sm:flex-nowrap items-center gap-1 max-w-[230px] sm:max-w-none">
                        <button type="button" data-radius-m="500" onclick="setRadarDetectionRadius(500)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap">0.5 KM</button>
                        <button type="button" data-radius-m="1000" onclick="setRadarDetectionRadius(1000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold bg-rose-600 text-white cursor-pointer whitespace-nowrap">1 KM</button>
                        <button type="button" data-radius-m="3000" onclick="setRadarDetectionRadius(3000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap">3 KM</button>
                        <button type="button" data-radius-m="5000" onclick="setRadarDetectionRadius(5000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap">5 KM</button>
                        <button type="button" data-radius-m="10000" onclick="setRadarDetectionRadius(10000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap">10 KM</button>
                        <button type="button" data-radius-m="50000" onclick="setRadarDetectionRadius(50000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap">50 KM</button>
                        <button type="button" data-radius-m="9999999" onclick="setRadarDetectionRadius(9999999)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap">ALL</button>
                      </div>
                    </div>
                    <button id="toggleRadarMuteBtn" type="button" onclick="toggleRadarDetectorMute()" title="Mute / Unmute Suara Radar Detector" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 border border-white/20 text-emerald-300 shadow-sm flex items-center justify-center transition cursor-pointer"><svg id="radarUnmuteIcon" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.25" /><path stroke-linecap="round" stroke-linejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" /></svg><svg id="radarMuteIcon" class="w-4 h-4 hidden text-rose-400" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><line x1="23" y1="9" x2="17" y2="15" stroke-linecap="round" /><line x1="17" y1="9" x2="23" y2="15" stroke-linecap="round" /></svg></button>
                    <button id="toggleUserRosterDrawerBtn" type="button" onclick="toggleUserRosterSubDrawer(event)" title="Daftar User Active & Non-Active" class="relative w-8 h-9 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 border border-white/20 hover:border-sky-400/80 shadow-sm flex flex-col items-center justify-center cursor-pointer px-0.5 py-0.5">
                      <div class="flex items-center gap-0.5 leading-none"><svg class="w-3 h-3 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="7" r="4" /><path d="M5.5 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2" /></svg><svg class="w-3 h-3 text-rose-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="7" r="4" /><path d="M5.5 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2" /></svg></div>
                      <div class="grid grid-cols-2 gap-0.5 w-full mt-0.5"><span id="drawerUserActiveBadge" class="h-3.5 rounded-[3px] bg-emerald-950/85 border border-emerald-400/60 text-emerald-300 text-[7.5px] font-black leading-none flex items-center justify-center tabular-nums">0</span><span id="drawerUserNonActiveBadge" class="h-3.5 rounded-[3px] bg-rose-950/85 border border-rose-400/60 text-rose-300 text-[7.5px] font-black leading-none flex items-center justify-center tabular-nums">0</span></div>
                    </button>
                    <button id="toggleOutletRosterDrawerBtn" type="button" onclick="toggleOutletRosterSubDrawer(event)" title="Daftar Outlet Callsheet" class="relative w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 border border-white/20 hover:border-amber-400/80 text-amber-300 shadow-sm flex flex-col items-center justify-center cursor-pointer"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg><span id="drawerOutletCountBadge" class="text-[7px] font-black text-amber-200 leading-none mt-0.5">0</span></button>
                  </div>
                  <div class="flex flex-col items-center gap-2">
                    <div class="flex flex-col rounded-lg overflow-hidden border border-white/20 bg-slate-900/45 shadow-sm w-8">
                      <button id="customZoomInBtn" type="button" title="Perbesar Peta (+)" class="w-8 h-7 flex items-center justify-center text-amber-300 hover:bg-slate-900/75 font-extrabold text-base border-b border-white/15 cursor-pointer">+</button>
                      <button id="customZoomOutBtn" type="button" title="Perkecil Peta (-)" class="w-8 h-7 flex items-center justify-center text-amber-300 hover:bg-slate-900/75 font-extrabold text-base cursor-pointer">−</button>
                    </div>
                    <div class="relative flex items-center">
                      <button id="toggleMapLayerBtn" type="button" onclick="toggleMapLayerPicker()" title="Pilih Jenis & Layer Peta" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 border border-white/20 hover:border-amber-400/70 text-white shadow-sm flex items-center justify-center cursor-pointer"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 12 12 17 22 12" /><polyline points="2 17 12 22 22 17" /></svg></button>
                      <div id="mapLayerPickerBar" class="hidden absolute left-11 bottom-0 z-50 flex items-center gap-1 max-w-[calc(100vw-88px)] overflow-x-auto pb-0.5">
                        <button type="button" data-map-layer="satellite" onclick="selectMapBaseLayer('satellite')" class="map-layer-card shrink-0 w-[36px] h-[38px] rounded-lg bg-white p-0.5 shadow-md border border-transparent hover:border-blue-400 cursor-pointer flex flex-col"><div class="relative w-full h-full rounded-[5px] overflow-hidden bg-[#1e2e24] flex items-end justify-center"><span class="text-[6px] font-bold text-white pb-0.5">Satellite</span></div></button>
                        <div class="shrink-0 h-[38px] rounded-xl bg-white px-1.5 py-1 shadow-md border border-slate-200 flex items-center gap-1.5">
                          <button type="button" data-map-layer="terrain" onclick="selectMapBaseLayer('terrain')" class="map-layer-card px-1 text-[6.5px] font-semibold text-slate-600 cursor-pointer">Terrain</button>
                          <button type="button" data-map-overlay="traffic" onclick="toggleMapOverlayLayer('traffic')" class="map-overlay-card px-1 text-[6.5px] font-semibold text-slate-600 cursor-pointer">Traffic</button>
                          <button type="button" data-map-layer="transit" onclick="selectMapBaseLayer('transit')" class="map-layer-card px-1 text-[6.5px] font-semibold text-slate-600 cursor-pointer">Transit</button>
                          <button type="button" data-map-layer="biking" onclick="selectMapBaseLayer('biking')" class="map-layer-card px-1 text-[6.5px] font-semibold text-slate-600 cursor-pointer">Biking</button>
                          <button type="button" data-map-layer="default" onclick="selectMapBaseLayer('default')" class="map-layer-card px-1 text-[6.5px] font-bold text-blue-700 cursor-pointer">Maps</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- SUB-DRAWER 1: USER ROSTER -->
                <div id="userRosterSubDrawer" class="hidden h-full w-[154px] sm:w-[172px] bg-slate-950/35 backdrop-blur-md border-r border-amber-400/35 shadow-[8px_0_32px_rgba(0,0,0,0.45)] flex-col overflow-hidden">
                  <div class="px-1.5 py-1.5 border-b border-white/15 bg-gradient-to-r from-sky-950/60 via-slate-900/50 to-amber-950/40 flex items-center justify-between gap-1 shrink-0">
                    <div class="min-w-0"><div class="text-[8.5px] text-amber-300 truncate">Field Unit Roster</div><div id="subDrawerUserSummary" class="text-[7.5px] text-slate-300 mt-0.5 truncate"><span class="text-emerald-400">● 0 Active</span> • <span class="text-rose-400">● 0 Non</span></div></div>
                    <button type="button" onclick="closeAllMapSubDrawers()" class="w-4 h-4 rounded bg-white/15 hover:bg-rose-500/80 text-white text-[9px] flex items-center justify-center cursor-pointer shrink-0">✕</button>
                  </div>
                  <div class="relative h-32 w-full shrink-0 border-b border-white/15 bg-[radial-gradient(ellipse_at_center,_rgba(56,189,248,0.24)_0%,_rgba(15,23,42,0.5)_65%,_rgba(2,6,23,0.85)_100%)] flex flex-col justify-between p-1.5 overflow-hidden">
                    <div class="relative z-10 flex-1 flex items-center justify-around gap-1">
                      <div class="flex flex-col items-center justify-center shrink-0"><div id="mlShowcaseAvatarBox" class="relative w-11 h-11 rounded-xl p-0.5 bg-gradient-to-tr from-amber-400 via-sky-400 to-emerald-400"><div class="w-full h-full rounded-[10px] bg-slate-900 overflow-hidden flex items-center justify-center text-xs text-amber-300">?</div></div><span id="mlShowcaseStatusPill" class="mt-1 px-1.5 py-0.5 rounded-full text-[6.5px] uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">ACTIVE</span></div>
                      <div class="relative w-24 h-20 flex items-center justify-center"><div id="mlShowcaseVehicleStage" class="relative z-10 w-full h-full flex items-center justify-center"></div></div>
                    </div>
                    <div class="relative z-10 text-center pt-1 border-t border-white/10"><div id="mlShowcaseUnitName" class="text-[8.5px] text-white truncate">Pilih Unit Field</div><div id="mlShowcaseUnitSub" class="text-[7.5px] text-sky-300 truncate">3D Holographic Preview</div></div>
                  </div>
                  <div class="px-1.5 py-1 border-b border-white/15 grid grid-cols-3 gap-0.5 text-[7px] font-semibold shrink-0 bg-slate-950/25">
                    <button type="button" data-roster-filter="ALL" onclick="setUserRosterFilter('ALL')" class="roster-filter-btn py-1 rounded bg-amber-500 text-slate-950 cursor-pointer truncate">ALL (<span id="rosterCountAll">0</span>)</button>
                    <button type="button" data-roster-filter="ACTIVE" onclick="setUserRosterFilter('ACTIVE')" class="roster-filter-btn py-1 rounded bg-slate-950/35 text-emerald-300 cursor-pointer truncate">ON (<span id="rosterCountAct">0</span>)</button>
                    <button type="button" data-roster-filter="NON" onclick="setUserRosterFilter('NON')" class="roster-filter-btn py-1 rounded bg-slate-950/35 text-rose-300 cursor-pointer truncate">OFF (<span id="rosterCountNon">0</span>)</button>
                  </div>
                  <div id="userRosterCardsContainer" class="flex-1 overflow-y-auto p-2 space-y-1.5"></div>
                </div>

                <!-- SUB-DRAWER 2: OUTLET ROSTER -->
                <div id="outletRosterSubDrawer" class="hidden h-full w-[154px] sm:w-[172px] bg-slate-950/30 backdrop-blur-md border-r border-amber-400/35 shadow-[8px_0_32px_rgba(0,0,0,0.45)] flex-col overflow-hidden">
                  <div class="p-1.5 border-b border-white/15 bg-slate-950/45 shrink-0 space-y-1">
                    <div class="flex items-center justify-between gap-1"><span class="text-[8.5px] text-amber-300 truncate">Register :</span><div class="flex items-center gap-1 shrink-0"><span id="subDrawerOutletTotalLabel" class="text-[8.5px] text-sky-300">0 Outlet</span><button type="button" onclick="closeAllMapSubDrawers()" class="w-4 h-4 rounded bg-white/15 hover:bg-rose-500/80 text-white text-[9px] flex items-center justify-center cursor-pointer">✕</button></div></div>
                    <input id="subDrawerOutletSearchInput" type="text" oninput="renderOutletSubDrawerList()" placeholder="Cari ID, nama outlet, atau REG..." class="w-full pl-2 pr-2 py-1 rounded-lg bg-slate-950/35 border border-white/25 text-[9px] font-semibold text-white placeholder:text-slate-300 focus:outline-none focus:border-amber-400" />
                  </div>
                  <div class="px-1.5 py-1 border-b border-white/15 grid grid-cols-3 gap-1 text-[7.5px] font-semibold shrink-0 bg-slate-950/25">
                    <button type="button" data-outlet-subfilter="ALL" onclick="setOutletSubDrawerFilter('ALL')" class="outlet-subfilter-btn py-1 rounded bg-amber-500 text-slate-950 cursor-pointer">ALL</button>
                    <button type="button" data-outlet-subfilter="KPP" onclick="setOutletSubDrawerFilter('KPP')" class="outlet-subfilter-btn py-1 rounded bg-slate-950/35 text-emerald-300 cursor-pointer">KPP</button>
                    <button type="button" data-outlet-subfilter="NON_KPP" onclick="setOutletSubDrawerFilter('NON_KPP')" class="outlet-subfilter-btn py-1 rounded bg-slate-950/35 text-slate-200 cursor-pointer">NON KPP</button>
                  </div>
                  <div id="outletSubDrawerCardsContainer" class="flex-1 overflow-y-auto p-2 space-y-1.5"></div>
                </div>

                <button id="toggleMapDrawerHandle" type="button" onclick="toggleMapLeftDrawer()" title="Hide & Show Menu Kontrol" class="w-5 h-16 bg-slate-950/35 hover:bg-slate-950/65 backdrop-blur-lg border border-l-0 border-white/25 rounded-r-xl shadow-md flex items-center justify-center text-amber-300 cursor-pointer shrink-0"><svg id="mapDrawerChevronIcon" class="w-3.5 h-3.5 transition-transform duration-300" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg></button>
              </div>
              <button id="locateGpsBtn" type="button" title="Fokus ke Lokasi Saya" style="top:auto;bottom:18px;right:12px;background:rgba(15,23,42,.45);backdrop-filter:blur(10px);" class="absolute right-3 bottom-4 z-40 w-9 h-9 rounded-lg border border-white/30 text-sky-300 flex items-center justify-center shadow-lg cursor-pointer"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.5" fill="currentColor" /><path stroke-linecap="round" stroke-linejoin="round" d="M12 2v3m0 14v3M2 12h3m14 0h3" /><circle cx="12" cy="12" r="8" stroke-opacity="0.65" /></svg></button>
            </div>
          </section>

          <!-- TAB: SETTING MY ENVIRONMENT -->
          <section id="tab-profile" class="hidden p-2.5 sm:p-3 space-y-3 bg-[#eef3f8]">
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <div class="gnis-section-title"><span class="w-3.5 h-3.5 rounded-xs bg-[#1d4b8a] text-white inline-flex items-center justify-center text-[9px]">▸</span><span class="text-[#16345d]">ST.Info</span></div>
                <button id="logoutBtn" type="button" class="h-5 px-2.5 rounded-xs bg-[#d65a5a] hover:bg-rose-700 text-white font-extrabold text-[10px] tracking-wide shadow-xs cursor-pointer">SIGN-OUT SYSTEM</button>
              </div>
              <div class="border border-[#a5b7cd] bg-white p-3 flex flex-col sm:flex-row gap-3 items-start rounded-xs shadow-xs">
                <div class="flex flex-col items-center gap-1.5 shrink-0 mx-auto sm:mx-0">
                  <div id="profileAvatarWrapper" class="w-24 h-28 border border-[#9eb1c8] bg-[#e6edf6] flex items-center justify-center text-blue-600 overflow-hidden"></div>
                  <button id="openProfileCameraTabBtn" type="button" class="sap-btn w-full py-1 px-2 text-[10px] font-bold rounded-xs cursor-pointer">📷 Ganti Foto</button>
                </div>
                <div class="flex-1 w-full grid grid-cols-2 lg:grid-cols-6 border border-[#c3d0e0]">
                  <div class="gnis-label-cell">Employee No.</div><div class="gnis-value-cell bg-[#e5eef9] text-[#10305e]" id="profNik">-</div>
                  <div class="gnis-label-cell">Name</div><div class="gnis-value-cell" id="profFullName">-</div>
                  <div class="gnis-label-cell">Position</div><div class="gnis-value-cell" id="profPosition">-</div>
                  <div class="gnis-label-cell">User/Region</div><div class="gnis-value-cell text-[#1d4b8a]" id="profRegion">-</div>
                  <div class="gnis-label-cell">Unit</div><div class="gnis-value-cell" id="profUnit">-</div>
                  <div class="gnis-label-cell">Amo</div><div class="gnis-value-cell" id="profAmo">-</div>
                  <div class="gnis-label-cell">Warehouse</div><div class="gnis-value-cell" id="profWh">-</div>
                  <div class="gnis-label-cell">Phone Number</div><div class="gnis-value-cell" id="profPhone">-</div>
                  <div class="gnis-label-cell">Login Date</div><div class="gnis-value-cell text-emerald-700" id="profLoginDate">-</div>
                  <div class="gnis-label-cell">Gps.</div><div class="gnis-value-cell font-mono text-[9.5px] lg:col-span-5" id="profLoginLocation">-</div>
                </div>
              </div>
            </div>
            <div>
              <div class="gnis-section-title mb-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-[#1d4b8a] text-white inline-flex items-center justify-center text-[9px]">▸</span><span class="text-[#16345d]">Personal Information &amp; Verification</span></div>
              <div class="grid grid-cols-1 md:grid-cols-4 border border-[#a5b7cd] bg-white rounded-xs overflow-hidden">
                <div class="gnis-label-cell">Status Foto Profil</div><div class="gnis-value-cell"><span id="profileStatusPill" class="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">Foto Profil Belum Dilengkapi</span></div>
                <div class="gnis-label-cell">Url Profile</div><div class="gnis-value-cell font-mono text-[9.5px] break-all" id="profProfileUrlText">Belum terisi</div>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1.5"><div class="gnis-section-title"><span class="w-3.5 h-3.5 rounded-xs bg-[#1d4b8a] text-white inline-flex items-center justify-center text-[9px]">▸</span><span class="text-[#16345d]">My Location</span></div><span id="profLocationCoordBadge" class="font-mono text-[10px] font-bold text-[#35537a]">-</span></div>
              <div class="border border-[#a5b7cd] bg-white overflow-hidden rounded-xs shadow-xs"><iframe id="profLocationMapFrame" title="Lokasi Saya" class="w-full h-[320px] border-0" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=-3.410452,114.672451&z=16&output=embed"></iframe></div>
            </div>
          </section>

          <!-- TAB ORG CHART & USER MGMT -->
          <section id="tab-org-chart" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#eef3f8]">
            <div id="orgChartSection" class="flex-1 flex flex-col bg-white border border-[#a5b7cd] rounded-xs min-h-0 overflow-hidden">
              <div class="bg-[#dce6f2] border-b border-[#a5b7cd] px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
                <span class="text-[11px] font-extrabold text-[#16345d]">▸ Organization Structure &amp; Reporting Line</span>
                <div class="flex items-center gap-1.5">
                  <button id="btnOrgExpandAll" type="button" onclick="toggleAllOrgNodes(true)" class="px-2.5 py-0.5 bg-[#1d4b8a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Expand All</button>
                  <button id="btnOrgCollapseAll" type="button" onclick="toggleAllOrgNodes(false)" class="sap-btn px-2.5 py-0.5 text-[10px] font-bold rounded-xs cursor-pointer">Collapse</button>
                  <button id="btnOrgFullscreen" type="button" onclick="toggleOrgFullscreen()" class="px-2.5 py-0.5 bg-slate-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">⛶ Full Screen</button>
                  <button type="button" onclick="closeOrgChartModule(); switchTab('utama')" class="px-2.5 py-0.5 bg-[#d65a5a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
                </div>
              </div>
              <div id="orgTreeScrollBox" class="org-tree-scroll flex-1 h-full"><div id="orgScaleWrapper" class="org-scale-wrapper"><div id="orgChartRootContainer" class="org-tree"></div></div></div>
            </div>
          </section>

          <section id="tab-org-table" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#eef3f8]">
            <div class="bg-[#dce6f2] border border-[#a5b7cd] rounded-xs px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
              <span class="text-[11px] font-extrabold text-[#16345d]">🔐 User Management &amp; Access Control.</span>
              <div class="flex items-center gap-1.5">
                <button type="button" id="orgTblInquiryBtn" onclick="runOrgTableInquiry(true)" class="px-2.5 py-1 bg-[#1d4b8a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Inquiry</button>
                <button type="button" onclick="exportOrgTableExcel()" class="sap-btn px-2.5 py-1 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button>
                <button type="button" onclick="saveOrgAccessPermissions()" class="px-2.5 py-1 bg-[#143d75] text-white text-[10px] font-bold rounded-xs cursor-pointer">💾 Save Access</button>
                <button type="button" onclick="closeOrgTableModule(); switchTab('utama')" class="px-2.5 py-1 bg-[#d65a5a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
              </div>
            </div>
            <div class="bg-[#f4f7fb] border border-[#a5b7cd] rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-2 text-[10.5px] shrink-0">
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">AMO</label><select id="orgTblFilterAmo" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-[#9eb1c8] rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">REGION</label><select id="orgTblFilterRegion" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">LEADER</label><select id="orgTblFilterLeader" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">IN-OUT</label><select id="orgTblFilterInOut" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">WH</label><select id="orgTblFilterWh" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-[#9eb1c8] rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">CHANNEL</label><select id="orgTblFilterChanel" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">SR-NAME</label><select id="orgTblFilterName" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-[#1c3557]">UNIT</label><select id="orgTblFilterUnit" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
            </div>
            <div class="flex items-center justify-between px-1 text-[10.5px] shrink-0">
              <span id="orgTblShowingLabel" class="font-semibold text-[#35537a]">(0 / 0 rows loaded)</span>
              <button type="button" onclick="openOrgAddModal()" class="sap-btn px-2.5 py-0.5 text-[10px] font-bold rounded-xs cursor-pointer">+ Add User</button>
            </div>
            <div class="relative w-full flex-1 min-h-[260px] bg-white border border-[#9eb1c8] rounded-xs overflow-hidden">
              <div class="w-full h-full overflow-x-scroll overflow-y-scroll">
                <table id="orgTblGrid" class="w-full table-fixed border-collapse text-[10.5px] whitespace-nowrap"><thead id="orgTblHead" class="sticky top-0 z-10 bg-[#dce6f2] text-[#16345d] font-extrabold border-b border-[#9eb1c8]"></thead><tbody id="orgTblBody" class="divide-y divide-slate-200 text-slate-700"></tbody></table>
              </div>
            </div>
          </section>
        </main>

        <!-- SAP Bottom Status Bar -->
        <div id="bottomStatusBar" class="gnis-menubar sap-statusbar shrink-0 z-30 px-3 py-1 text-[10px] flex flex-wrap items-center justify-between gap-2 select-none">
          <span>💬 <strong id="unitTypePill" class="text-[#0e2f5c]">TSPM</strong> • Status Retrieved</span>
          <div class="flex items-center gap-2.5">
            <button type="button" id="quickThemeSwitchBtn" onclick="toggleQuickDarkLight()" class="sap-btn inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-bold text-[9.5px] cursor-pointer">
              <span id="quickThemeIcon">☀️</span><span id="quickThemeLabel">Light</span>
              <span class="relative inline-flex items-center w-6 h-3 rounded-full bg-slate-400/40" id="quickThemeTrack"><span id="quickThemeThumb" class="inline-block w-2.5 h-2.5 rounded-full bg-white transform translate-x-0.5"></span></span>
            </button>
            <div class="flex items-center gap-1 border-l border-[#9cb0c7] pl-2.5">
              <button type="button" data-color-dot="blue" onclick="setAppThemeColor('blue')" class="w-3.5 h-3.5 rounded-full bg-[#1d4b8a] ring-1 ring-[#0f2952] cursor-pointer"></button>
              <button type="button" data-color-dot="emerald" onclick="setAppThemeColor('emerald')" class="w-3.5 h-3.5 rounded-full bg-[#047857] border border-white/80 cursor-pointer"></button>
              <button type="button" data-color-dot="indigo" onclick="setAppThemeColor('indigo')" class="w-3.5 h-3.5 rounded-full bg-[#4338CA] border border-white/80 cursor-pointer"></button>
              <button type="button" data-color-dot="amber" onclick="setAppThemeColor('amber')" class="w-3.5 h-3.5 rounded-full bg-[#B45309] border border-white/80 cursor-pointer"></button>
              <button type="button" data-color-dot="rose" onclick="setAppThemeColor('rose')" class="w-3.5 h-3.5 rounded-full bg-[#BE123C] border border-white/80 cursor-pointer"></button>
            </div>
            <div class="hidden sm:flex items-center gap-1 border-l border-[#9cb0c7] pl-2.5">
              <button type="button" onclick="stepAppScreenScale(-5)" class="sap-btn w-4 h-4 rounded-xs font-extrabold text-[9.5px] flex items-center justify-center cursor-pointer">-</button>
              <span id="screenScaleLabel" onclick="setAppScreenScale(100)" class="font-mono font-bold text-[9.5px] px-1 cursor-pointer">100%</span>
              <button type="button" onclick="stepAppScreenScale(5)" class="sap-btn w-4 h-4 rounded-xs font-extrabold text-[9.5px] flex items-center justify-center cursor-pointer">+</button>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span id="liveDateTime" class="font-mono text-[#1c3557] font-semibold"></span>
            <button type="button" id="appFullscreenBtn" onclick="toggleAppFullScreen()" class="sap-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-xs font-bold text-[9.5px] cursor-pointer"><span id="appFsLabel">Full Screen</span></button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom Mobile 4-Tab Navigation Bar -->
    <nav class="sap-mobile-nav md:hidden fixed bottom-0 left-0 right-0 w-full text-white px-1 py-1.5 grid grid-cols-4 z-40 shadow-lg">
      <button type="button" data-tab="utama" class="nav-tab flex flex-col items-center justify-center gap-0.5 py-0.5 text-amber-300"><span class="text-[9px] font-extrabold">MAP</span></button>
      <button type="button" onclick="openCustomerDatabase()" class="flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">CUSTOMER</span></button>
      <button type="button" onclick="openSalesmanSalesDetailView()" class="flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">REPORT</span></button>
      <button type="button" data-tab="profile" class="nav-tab flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">ENV / USER</span></button>
    </nav>
  </div>`;

  // STUDIO HOOKS & MENU CONFIG (KHUSUS NIK 20210005)
  const SPEC_ALLOWED_NIK = '20210005', SPEC_STORAGE_KEY = 'qmaps_auto_flow_graph_v2', SPEC_MENU_CONFIG_KEY = 'qmaps_live_menu_config_v1';
  let specHooksInstalled = false, isLeftTreeSidebarOpen = true, isMounted = false;

  function isCurrentUserAllowedForStudio() {
    const nik = String(window.state?.currentUser?.nik || '').trim();
    if (nik) return nik === SPEC_ALLOWED_NIK;
    try { return String(JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null')?.nik || '').trim() === SPEC_ALLOWED_NIK; } catch (_) { return false; }
  }
  function recordLightweightFlow(nodeId, title, sub, type, edgeFrom, edgeLabel) {
    try {
      const store = JSON.parse(localStorage.getItem(SPEC_STORAGE_KEY) || '{}');
      store.nodes = store.nodes || {}; store.edges = store.edges || {}; store.hits = store.hits || {};
      store.nodes[nodeId] = { id: nodeId, title, sub, type, updatedAt: Date.now() };
      store.hits[nodeId] = (store.hits[nodeId] || 0) + 1;
      if (edgeFrom && edgeFrom !== nodeId) store.edges[`${edgeFrom}__${nodeId}`] = { from: edgeFrom, to: nodeId, label: edgeLabel || '' };
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(store));
    } catch (_) {}
  }
  function installLightweightFlowHooks() {
    if (specHooksInstalled) return; specHooksInstalled = true;
    if (typeof window.loadExternalScriptOnce === 'function' && !window.loadExternalScriptOnce.__qmapsHooked) {
      const orig = window.loadExternalScriptOnce;
      const wrap = function (src) {
        try {
          const clean = String(src || '').split('?')[0].split('/').pop();
          if (clean.endsWith('.js')) {
            const f = clean.toLowerCase();
            const nid = f === 'boot-cinematic.js' ? 'boot_cine' : f === 'dashboard-shell.js' ? 'dash_shell' : 'js_' + f.replace(/[^a-zA-Z0-9_]/g, '_');
            const ntype = f.includes('boot') || f.includes('index') ? 'entry' : (f.includes('face') || f.includes('auth') || f.includes('perm')) ? 'auth' : (f.includes('dashboard-shell') || f.includes('gps-tracker')) ? 'core' : 'module';
            recordLightweightFlow(nid, clean, 'Lazy-loaded JS module', ntype, ntype === 'module' ? 'dash_shell' : ntype === 'auth' ? 'nik_check' : 'index_html', 'load');
          }
        } catch (_) {}
        return orig.apply(this, arguments);
      };
      wrap.__qmapsHooked = true; window.loadExternalScriptOnce = wrap;
    }
    if (typeof window.fetch === 'function' && !window.fetch.__qmapsHooked) {
      const orig = window.fetch;
      const wrap = function (input, init) {
        try {
          const u = new URL(typeof input === 'string' ? input : (input?.url || ''), window.location.href);
          if (u.pathname.startsWith('/api/')) {
            const cp = u.pathname.replace(/\/+$/, ''), mt = (init?.method || 'GET').toUpperCase();
            recordLightweightFlow(`api_${cp.replace(/[^a-zA-Z0-9]/g, '_')}`, cp, `${mt} • ${u.hostname}`, 'backend', document.getElementById('appShell')?.classList.contains('hidden') ? 'auth_flow' : 'dash_shell', mt);
          }
        } catch (_) {}
        return orig.apply(this, arguments);
      };
      wrap.__qmapsHooked = true; window.fetch = wrap;
    }
  }
  window.syncSystemArchMenuVisibility = () => document.getElementById('sidebarQmapsStudioItem')?.classList.toggle('hidden', !isCurrentUserAllowedForStudio());
  window.applyQmapsLiveMenuConfig = () => {
    let cfg = {}; try { cfg = JSON.parse(localStorage.getItem(SPEC_MENU_CONFIG_KEY) || '{}') || {}; } catch (_) {}
    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const lk = btn.getAttribute('data-sidebar-leaf') || ''; if (!lk || lk === 'qmaps-studio') return;
      const li = btn.closest('li') || btn, ic = cfg[`menu_${lk.replace(/[^a-zA-Z0-9_]/g, '_')}`], ts = btn.querySelector('span:last-child');
      if (ts && !ts.dataset.origLabel) ts.dataset.origLabel = ts.textContent.trim();
      if (ic) { li.classList.toggle('hidden', ic.enabled === false); if (ts) ts.textContent = ic.customLabel?.trim() || ts.dataset.origLabel || ts.textContent; }
      else { li.classList.remove('hidden'); if (ts?.dataset.origLabel) ts.textContent = ts.dataset.origLabel; }
    });
  };

  window.toggleLeftTreeSidebar = function (forceShow) {
    window.playPortalWakeupSound();
    const sb = document.getElementById('leftTreeMenuSidebar'), ch = document.getElementById('leftTreeSidebarChevronIcon'), hd = document.getElementById('toggleLeftTreeSidebarHandle');
    if (!sb) return;
    isLeftTreeSidebarOpen = typeof forceShow === 'boolean' ? forceShow : !isLeftTreeSidebarOpen;
    sb.classList.toggle('md:w-56', isLeftTreeSidebarOpen); sb.classList.toggle('border-r', isLeftTreeSidebarOpen);
    sb.classList.toggle('md:w-0', !isLeftTreeSidebarOpen); sb.classList.toggle('border-r-0', !isLeftTreeSidebarOpen);
    sb.classList.toggle('opacity-0', !isLeftTreeSidebarOpen); sb.classList.toggle('pointer-events-none', !isLeftTreeSidebarOpen);
    if (ch) ch.style.transform = isLeftTreeSidebarOpen ? 'rotate(0deg)' : 'rotate(180deg)';
    if (hd) hd.title = isLeftTreeSidebarOpen ? 'Sembunyikan Menu Submenu' : 'Tampilkan Menu Submenu';
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      window.fitCurrentSlideToFrame?.();
      ((typeof gojekMap !== 'undefined' && gojekMap) || window.gojekMap)?.invalidateSize?.();
    }, 310);
  };

  window.hideAllWorkspaceSections = () => {
    window.closeCctvViewerModule?.();
    window.resetSalesDetailViewState?.();
    window.closeDepStockAssistantOverlay?.();
    document.querySelectorAll('#appShell main > section').forEach(s => { s.classList.add('hidden'); s.classList.remove('flex'); });
  };

  // LAZY-LOADERS MODUL
  const makeLoader = (src, fnName, pre) => async function () {
    if (pre && pre() === false) return;
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce(`${src}?v=202612290938`);
    if (typeof window[fnName] === 'function') await window[fnName]();
  };
  const studioShellLoader = async () => {
    if (!isCurrentUserAllowedForStudio()) return window.showToast?.('Akses Q-MAPS Studio khusus NIK 20210005.', 'warning');
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/qmaps-studio.js?v=202612290938');
    if (window.openQmapsStudioModule !== studioShellLoader) window.openQmapsStudioModule?.();
  };
  const operationalPlanShellLoader = async () => {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/operational-plan.js?v=202612290938');
    if (window.openOperationalPlan !== operationalPlanShellLoader) window.openOperationalPlan?.();
  };
  const rerouteProjectShellLoader = async () => {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/reroute-project.js?v=202612290938');
    if (window.openRerouteProject !== rerouteProjectShellLoader) window.openRerouteProject?.();
  };
  window.openQmapsStudioModule = studioShellLoader;
  window.openOperationalPlan = operationalPlanShellLoader;
  window.openRerouteProject = rerouteProjectShellLoader;
  window.openCustomerDatabase = makeLoader('js/cust-detail-inquiry.js', 'mountCustDetailInquiryView');
  window.openDepStockStatusView = makeLoader('js/dep-stock-view.js', '__mountDepStockStatusImpl', () => document.getElementById('qmapsSubMenuDepStockBtn')?.classList.add('is-active'));
  window.openProductMntView = makeLoader('js/product-mnt-view.js', 'mountProductMntView');
  window.openStockReservationView = makeLoader('js/stock-reservation-view.js', 'mountStockReservationView');
  window.openDepStockWeeklyView = makeLoader('js/dep-stock-weekly-view.js', 'mountDepStockWeeklyView');
  window.openDepStockDailyView = makeLoader('js/dep-stock-daily-view.js', 'mountDepStockDailyView');
  window.openSalesDetailView = makeLoader('js/program-detail-view.js', 'mountProgramDetailView');
  window.openSalesmanSalesDetailView = makeLoader('js/sales-detail-view.js', 'openSalesmanSalesDetailView');
  window.openCmEcReportView = makeLoader('js/cm-ec-report-view.js', 'mountCmEcReportView');
  window.openSummaryReportDbView = makeLoader('js/summary-report-db.js', 'mountSummaryReportDbView');
  window.openWarehouseCctvSession = async (forcedWh = '') => { window.hideAllWorkspaceSections(); await window.loadExternalScriptOnce('js/live-mess-cctv.js?v=202612290938'); window.openWarehouseCctvSession?.(forcedWh); };
  window.openMyMenuItem = async (name, rawUrl) => { window.hideAllWorkspaceSections(); await window.loadExternalScriptOnce('js/live-mess-cctv.js?v=202612290938'); window.openMyMenuItem?.(name, rawUrl); };

  // SIDEBAR, PROFILE MAP & TAB NAVIGATION
  window.toggleAllSidebarTrees = function (expand) {
    window.playPortalWakeupSound();
    const panel = document.getElementById('leftSidebarSelectPanel'); if (!panel) return;
    document.getElementById('rootPortalSubtree')?.classList.toggle('hidden', !expand);
    const ri = document.getElementById('rootPortalToggleIcon'); if (ri) ri.textContent = expand ? '−' : '+';
    panel.querySelectorAll('#rootPortalSubtree > li, .gnis-tree-root > li').forEach(li => {
      if (li.querySelector('#rootPortalSubtree')) return;
      const hb = li.querySelector(':scope > div'), sub = li.querySelector(':scope > ul'), ic = hb?.querySelector('.gnis-pm-icon');
      sub?.classList.toggle('hidden', !expand);
      if (hb?.classList.contains('gnis-tree-group-bar')) hb.classList.toggle('is-expanded', expand);
      if (ic) ic.textContent = expand ? '−' : '+';
    });
  };
  window.updateProfileLocationMap = function (latLngStr) {
    const fb = (typeof state !== 'undefined' && state.lat != null && state.lng != null) ? `${state.lat}, ${state.lng}` : (localStorage.getItem('qmaps_last_gps') || '-3.410452, 114.672451');
    const m = String(latLngStr || document.getElementById('profLoginLocation')?.textContent || fb).trim().match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return;
    const badge = document.getElementById('profLocationCoordBadge'); if (badge) badge.textContent = `${m[1]}, ${m[2]}`;
    const fr = document.getElementById('profLocationMapFrame'), src = `https://maps.google.com/maps?q=${encodeURIComponent(m[1] + ',' + m[2])}&z=16&output=embed`;
    if (fr && fr.getAttribute('src') !== src) fr.setAttribute('src', src);
  };
  window.switchTab = function (tabName) {
    const mainEl = document.querySelector('#appShell main');
    if (mainEl) { mainEl.classList.toggle('overflow-hidden', tabName === 'utama'); mainEl.classList.toggle('overflow-y-auto', tabName !== 'utama'); }
    window.hideAllWorkspaceSections();
    ['utama','profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`); if (!el) return;
      el.classList.toggle('hidden', t !== tabName);
      if (t === 'utama') el.classList.toggle('flex', t === tabName);
    });
    document.querySelectorAll('.nav-tab, .nav-tab-top').forEach(b => {
      const active = b.dataset.tab === tabName;
      b.classList.toggle('is-active', active);
      b.classList.toggle('text-amber-300', active && b.classList.contains('nav-tab'));
      b.classList.toggle('text-white/75', !active && b.classList.contains('nav-tab'));
    });
    const titles = { utama: '[RMUM20101A] Sales-Portal > Live Map & Field Operation', profile: '[RMUM20104A] My Environment Information > Setting My Environment' };
    window.setSafeText?.('gnisBreadcrumbTitle', titles[tabName] || titles.utama);
    if (tabName === 'utama') {
      window.updateCustomerCounters?.();
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) || window.gojekMap;
      if (mapRef) setTimeout(() => { mapRef.invalidateSize(); window.renderOutletsOnMap?.(false); window.renderSrPointsOnMap?.(); }, 120);
    } else if (tabName === 'profile') {
      window.loadAndRenderOrgChart?.();
      setTimeout(() => window.updateProfileLocationMap?.(), 150);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // MOUNT SHELL
  window.mountQmapsDashboardShell = function () {
    if (isMounted) return; isMounted = true;
    injectSapThemeStyle(); initPortalHoloAudio(); ensurePortalSparkCanvas(); bindGlobalMenuClickSound(); bindTabVisibilityGuard();
    (document.getElementById('dashboardMountRoot') || document.body).insertAdjacentHTML('beforeend', DASHBOARD_HTML);
    installLightweightFlowHooks(); window.syncSystemArchMenuVisibility(); window.applyQmapsLiveMenuConfig();
    setTimeout(releaseStuckBootOverlay, 350); setTimeout(releaseStuckBootOverlay, 2400);

    document.querySelectorAll('.nav-tab, .nav-tab-top').forEach(btn => btn.addEventListener('click', () => window.switchTab(btn.dataset.tab)));
    document.getElementById('openProfileCameraTabBtn')?.addEventListener('click', () => window.openProfileCameraModal?.());
    const syncBtn = document.getElementById('syncBtn'), menu = document.getElementById('refreshOptionMenu');
    syncBtn?.addEventListener('click', e => { e.stopPropagation(); menu?.classList.toggle('hidden'); });
    document.getElementById('optRefreshOnlyBtn')?.addEventListener('click', () => { menu?.classList.add('hidden'); window.manualSyncAll?.(); });
    document.getElementById('optHardResetBtn')?.addEventListener('click', () => { menu?.classList.add('hidden'); window.hardReloadApp?.(); });
    document.getElementById('locateGpsBtn')?.addEventListener('click', () => {
      state.selectedTargetOutletId = null; state.hasAutoZoomedToNearest = false; window.startLiveGpsTracking?.(true);
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) || window.gojekMap;
      if (state.lat !== null && state.lng !== null && mapRef) mapRef.flyTo([state.lat, state.lng], 19, { animate: true, duration: 0.8 });
      window.showToast?.('Memperbarui titik GPS real-time Anda...', 'info');
    });
    document.getElementById('customZoomInBtn')?.addEventListener('click', () => ((typeof gojekMap !== 'undefined' && gojekMap) || window.gojekMap)?.zoomIn());
    document.getElementById('customZoomOutBtn')?.addEventListener('click', () => ((typeof gojekMap !== 'undefined' && gojekMap) || window.gojekMap)?.zoomOut());
    document.getElementById('toggleFullscreenMapBtn')?.addEventListener('click', () => {
      const box = document.getElementById('mapContainerBox'); if (!box) return;
      const fs = box.classList.toggle('fixed');
      ['inset-0','z-[9990]','w-screen','h-screen'].forEach(c => box.classList.toggle(c, fs));
      setTimeout(() => ((typeof gojekMap !== 'undefined' && gojekMap) || window.gojekMap)?.invalidateSize?.(), 120);
    });
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      localStorage.removeItem('qmaps_logged_user'); localStorage.removeItem('qmaps_session_token'); state.currentUser = null;
      document.getElementById('appShell')?.classList.add('hidden');
      document.getElementById('loginScreen')?.classList.remove('hidden');
      window.showToast?.('Anda telah keluar dari sesi.', 'info');
    });
    window.setAppThemeMode?.(localStorage.getItem('qmaps_theme_mode') || 'light');
    window.setAppThemeColor?.(localStorage.getItem('qmaps_theme_color') || 'blue');
    window.setAppScreenScale?.(localStorage.getItem('qmaps_screen_scale') || '100');
  };
})();