// =========================================================================
// QMAPS MODULE: DASHBOARD SHELL & CORE WORKSPACE (LAZY-LOADED AFTER LOGIN)
// File: qmaps/js/dashboard-shell.js
// =========================================================================
(function () {
  window.__QMAPS_DASHBOARD_SHELL_LOADED__ = true;

  // =========================================================================
  // 0. GLOBAL AUDIO ENGINE: HOLO-CLICK.MP3 + PERCIKAN LISTRIK (SAMA SEPERTI LOGIN)
  // =========================================================================
  const HOLO_SOUND_URL = 'assets/holo-click.mp3';
  let holoBaseAudio = null;
  let portalSparkCanvas = null;
  let portalSparkCtx = null;
  let portalSparks = [];
  let portalSparkRafId = null;

  function initPortalHoloAudio() {
    if (!holoBaseAudio) {
      holoBaseAudio = new Audio(HOLO_SOUND_URL);
      holoBaseAudio.preload = 'auto';
      holoBaseAudio.volume = 0.18;
    }
    return holoBaseAudio;
  }

  function ensurePortalSparkCanvas() {
    if (portalSparkCanvas && document.body.contains(portalSparkCanvas)) return;
    let existing = document.getElementById('holoClickSparkCanvas');
    if (existing) {
      portalSparkCanvas = existing;
      portalSparkCanvas.style.zIndex = '99999';
    } else {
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
    if (!window.__QMAPS_PORTAL_SPARK_RESIZE_BOUND__) {
      window.__QMAPS_PORTAL_SPARK_RESIZE_BOUND__ = true;
      window.addEventListener('resize', resize);
    }
  }

  function spawnPortalElectricSparks(x, y, intensity = 'click') {
    if (document.hidden) return;
    ensurePortalSparkCanvas();
    const isClick = intensity === 'click';
    const branchCount = isClick ? 6 : 3;
    const maxLen = isClick ? 30 : 18;
    const minLen = isClick ? 12 : 7;

    for (let i = 0; i < branchCount; i++) {
      const baseAngle = Math.random() * Math.PI * 2;
      const totalLen = minLen + Math.random() * (maxLen - minLen);
      const segments = isClick ? 4 : 3;
      const points = [{ x, y }];

      for (let s = 1; s <= segments; s++) {
        const t = s / segments;
        const jitter = (Math.random() - 0.5) * (isClick ? 8 : 5);
        const perpAngle = baseAngle + Math.PI / 2;
        points.push({
          x: x + Math.cos(baseAngle) * totalLen * t + Math.cos(perpAngle) * jitter,
          y: y + Math.sin(baseAngle) * totalLen * t + Math.sin(perpAngle) * jitter
        });
      }

      portalSparks.push({
        points,
        life: 1.0,
        decay: isClick ? 0.08 : 0.11,
        width: isClick ? (0.9 + Math.random() * 0.7) : (0.6 + Math.random() * 0.45),
        color: Math.random() > 0.35 ? '#7dd3fc' : '#e0f2fe'
      });
    }

    if (!portalSparkRafId) {
      portalSparkRafId = requestAnimationFrame(renderPortalSparks);
    }
  }

  function renderPortalSparks() {
    if (!portalSparkCtx || !portalSparkCanvas) {
      portalSparkRafId = null;
      return;
    }

    portalSparkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (document.hidden) {
      portalSparks = [];
      portalSparkRafId = null;
      return;
    }

    for (let i = portalSparks.length - 1; i >= 0; i--) {
      const sp = portalSparks[i];
      sp.life -= sp.decay;
      if (sp.life <= 0) {
        portalSparks.splice(i, 1);
        continue;
      }

      portalSparkCtx.save();
      portalSparkCtx.globalAlpha = Math.max(0, sp.life);
      portalSparkCtx.strokeStyle = sp.color;
      portalSparkCtx.lineWidth = sp.width;
      portalSparkCtx.lineCap = 'round';
      portalSparkCtx.lineJoin = 'round';
      portalSparkCtx.shadowColor = '#38bdf8';
      portalSparkCtx.shadowBlur = 7;

      portalSparkCtx.beginPath();
      sp.points.forEach((pt, idx) => {
        if (idx === 0) portalSparkCtx.moveTo(pt.x, pt.y);
        else portalSparkCtx.lineTo(pt.x, pt.y);
      });
      portalSparkCtx.stroke();

      const origin = sp.points[0];
      portalSparkCtx.fillStyle = '#ffffff';
      portalSparkCtx.beginPath();
      portalSparkCtx.arc(origin.x, origin.y, 1.3 * sp.life, 0, Math.PI * 2);
      portalSparkCtx.fill();
      portalSparkCtx.restore();
    }

    if (portalSparks.length > 0) {
      portalSparkRafId = requestAnimationFrame(renderPortalSparks);
    } else {
      portalSparkRafId = null;
    }
  }

  window.playPortalWakeupSound = function (force = false, x = null, y = null, intensity = 'click') {
    const now = Date.now();
    const lastTs = window.__QMAPS_LAST_WAKEUP_TS__ || 0;
    if (!force && now - lastTs < 80) return;
    window.__QMAPS_LAST_WAKEUP_TS__ = now;

    try {
      const src = initPortalHoloAudio();
      const sfx = src.cloneNode();
      sfx.volume = intensity === 'click' ? 0.18 : 0.08;
      const p = sfx.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}

    let sx = x;
    let sy = y;
    if (sx === null || sy === null) {
      const active = document.activeElement;
      if (active && active !== document.body && active.getBoundingClientRect) {
        const rect = active.getBoundingClientRect();
        sx = rect.left + rect.width / 2;
        sy = rect.top + rect.height / 2;
      } else {
        sx = window.innerWidth / 2;
        sy = window.innerHeight / 2;
      }
    }
    spawnPortalElectricSparks(sx, sy, intensity);
  };

  window.playOrgWakeupSound = window.playPortalWakeupSound;

  function bindGlobalMenuClickSound() {
    if (window.__QMAPS_PORTAL_MENU_AUDIO_BOUND__) return;
    window.__QMAPS_PORTAL_MENU_AUDIO_BOUND__ = true;

    document.addEventListener('pointerdown', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      const clickable = target.closest(
        'button, a, [role="button"], .gnis-tree-node, .gnis-tree-group-bar, .gnis-vertical-strip, [data-sidebar-leaf], [data-tab], [onclick]'
      );
      if (!clickable || clickable.disabled) return;

      if (clickable.closest('#appShell, #orgEditModal, #specNodeConfigModal, #srsvModal')) {
        window.playPortalWakeupSound(false, e.clientX, e.clientY, 'click');
      }
    }, true);
  }

  function bindTabVisibilityGuard() {
    if (window.__QMAPS_VISIBILITY_GUARD_BOUND__) return;
    window.__QMAPS_VISIBILITY_GUARD_BOUND__ = true;

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        window.stopOrgTeamAutoplay?.(false, false);
        window.QmapsFaceFX?.stopHeartbeatAudio?.();
      }
    });
  }

  function releaseStuckBootOverlay() {
    const knownBootIds = ['qmapsBootOverlay', 'qmapsInitialBootLoader', 'bootLoaderOverlay', 'cinematicBootOverlay'];
    knownBootIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        setTimeout(() => el.remove(), 450);
      }
    });

    document.querySelectorAll('body > div').forEach(div => {
      if (div.id === 'qmapsPermGate' || div.id === 'appShell' || div.id === 'loginScreen' || div.id === 'dashboardMountRoot') return;
      const txt = (div.textContent || '').toUpperCase();
      if (txt.includes('WELCOME TO THE Q-MAPS SYSTEM')) {
        div.style.opacity = '0';
        div.style.pointerEvents = 'none';
        setTimeout(() => div.remove(), 450);
      }
    });
  }

  const DASHBOARD_HTML = `
  <div id="appShell" class="hidden w-full min-h-screen md:h-screen md:max-h-screen bg-[#DCE3EB] text-slate-800 flex flex-col overflow-x-hidden md:overflow-hidden relative font-sans">
    <!-- 1. Top Dark System Header -->
    <div class="gnis-topbar relative text-white px-3 py-1.5 flex items-center justify-between text-[11px] border-b border-slate-700 z-[1300]">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="relative flex h-2 w-2 shrink-0" title="Status Online User">
          <span id="appOnlinePing" class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span id="appOnlineCircle" class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_6px_#10b981] animate-pulse transition-colors"></span>
        </span>
        <span class="text-[9px] leading-none text-slate-200 truncate">Welcome!! <strong id="headerUserName" class="text-amber-300 uppercase">-</strong></span>
        <span id="headerUserBadge" class="inline-block px-1 py-0.5 rounded bg-slate-700 text-sky-300 font-bold text-[9px] leading-none shrink-0">-</span>
      </div>

      <div class="flex items-center gap-2.5 shrink-0">
        <div class="relative" id="refreshDropdownWrap">
          <button id="syncBtn" type="button" title="Pilih Mode Sync" class="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 border border-white/25 font-bold text-[10px] flex items-center gap-1 transition cursor-pointer">
            <svg id="syncIcon" class="w-3 h-3 text-white transition-transform duration-500" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span class="hidden xs:inline sm:inline">Sync</span>
            <span class="text-[8px] opacity-80">▾</span>
          </button>
          <div id="refreshOptionMenu" class="hidden absolute right-0 mt-1 w-44 rounded-xs bg-white text-slate-800 shadow-xl border border-slate-300 z-[1200] overflow-hidden text-[10.5px]">
            <button type="button" id="optRefreshOnlyBtn" class="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center gap-2 font-bold text-[#2B547E] border-b border-slate-200 cursor-pointer">
              <span>🔄</span>
              <div>
                <div>Refresh Only</div>
                <div class="text-[8.5px] font-normal text-slate-500">Sync GPS &amp; data terbaru</div>
              </div>
            </button>
            <button type="button" id="optHardResetBtn" class="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-center gap-2 font-bold text-rose-600 cursor-pointer">
              <span>⚡</span>
              <div>
                <div>Hard Reset</div>
                <div class="text-[8.5px] font-normal text-slate-500">Hapus cache &amp; muat ulang</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. Blue Module Navigation Bar -->
    <header class="gnis-menubar text-white px-2.5 py-1.5 shadow z-40">
      <div class="flex items-center justify-between gap-2 overflow-x-auto">
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="px-3 py-0.5 rounded-full bg-[#24415E] border border-sky-300/40 text-[11px] font-extrabold tracking-wide shadow-inner">
            Sales-Portal
          </span>
          <button type="button" data-tab="utama" class="nav-tab-top hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-amber-200 hover:bg-white/10 transition items-center gap-1 cursor-pointer">
            <span>›</span><span>Live Map MNT.</span>
          </button>
          <button type="button" onclick="openCustomerDatabase()" class="hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-white/90 hover:bg-white/10 transition items-center gap-1 cursor-pointer">
            <span>›</span><span>Customer Data MNT.</span>
          </button>
          <button type="button" onclick="openSalesmanSalesDetailView()" class="hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-white/90 hover:bg-white/10 transition items-center gap-1 cursor-pointer">
            <span>›</span><span>Report MNT.</span>
          </button>
          <button type="button" data-tab="profile" class="nav-tab-top hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-white/90 hover:bg-white/10 transition items-center gap-1 cursor-pointer">
            <span>›</span><span>Setting My Environment</span>
          </button>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 text-[9px] text-sky-100">
          <span id="headerLastOnline">online: -</span>
        </div>
      </div>
    </header>

    <!-- 3. Main ERP Workspace -->
    <div class="flex-1 flex w-full overflow-hidden relative">
      <!-- Strip Vertikal Kiri -->
      <div class="hidden lg:flex w-6 shrink-0 bg-[#4A5568] text-white flex-col items-center pt-2 gap-2 text-[9.5px] font-bold select-none border-r border-slate-500 z-30">
        <button id="sideStripSelectBtn" type="button" onclick="switchLeftSidebarMode('select'); if(window.toggleLeftTreeSidebar) window.toggleLeftTreeSidebar(true);" class="gnis-vertical-strip py-2.5 px-0.5 bg-[#527CA3] text-white rounded-xs cursor-pointer transition">
          Select menu
        </button>
        <button id="sideStripMyMenuBtn" type="button" onclick="switchLeftSidebarMode('mymenu'); if(window.toggleLeftTreeSidebar) window.toggleLeftTreeSidebar(true);" class="gnis-vertical-strip py-2.5 px-0.5 text-slate-300 hover:text-white rounded-xs cursor-pointer transition">
          My menu
        </button>
        <button id="sideStripDatabaseBtn" type="button" onclick="switchLeftSidebarMode('database'); if(window.toggleLeftTreeSidebar) window.toggleLeftTreeSidebar(true);" class="gnis-vertical-strip py-2.5 px-0.5 text-slate-300 hover:text-white rounded-xs cursor-pointer transition">
          Database
        </button>
      </div>

      <!-- Tombol Tipis Hide / Show Swap Menu -->
      <div class="hidden md:block relative w-0 h-full z-[45] select-none">
        <button id="toggleLeftTreeSidebarHandle" type="button" onclick="toggleLeftTreeSidebar()" title="Hide & Show Menu Submenu"
          class="absolute left-0 top-1/2 -translate-y-1/2 w-3.5 h-16 bg-slate-800/80 hover:bg-[#2B547E] backdrop-blur-md border border-l-0 border-white/35 rounded-r-xl shadow-md flex items-center justify-center text-amber-300 cursor-pointer transition-colors">
          <svg id="leftTreeSidebarChevronIcon" class="w-3 h-3 transition-transform duration-300" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
      </div>

      <!-- Left Tree Menu Sidebar -->
      <aside id="leftTreeMenuSidebar" class="hidden md:flex md:w-56 shrink-0 bg-[#F4F6F9] border-r border-slate-300 flex-col justify-between select-none transition-all duration-300 ease-out overflow-hidden">
        <div class="w-56 shrink-0">
          <div class="p-2 bg-[#E3E9F0] border-b border-slate-300 flex items-center gap-1">
            <input type="text" placeholder="Cari menu / outlet..." onfocus="openCustomerDatabase()" class="w-full px-2 py-1 text-[11px] bg-white border border-slate-300 rounded-xs focus:outline-none" />
            <button type="button" onclick="openCustomerDatabase()" class="px-2 py-1 bg-[#4A729A] text-white text-[10px] font-bold rounded-xs shrink-0 cursor-pointer">Search</button>
          </div>

          <div class="px-2.5 py-1.5 bg-[#D5DFEA] border-b border-slate-300 flex items-center justify-between gap-1">
            <span id="leftSidebarHeaderTitle" class="text-[11px] font-extrabold text-slate-800 truncate">Sales(TSM)</span>
            <div id="selectMenuTreeToolbar" class="flex items-center gap-1 shrink-0">
              <button type="button" onclick="toggleAllSidebarTrees(true)" title="Expand All Menu" class="w-5 h-5 bg-white hover:bg-slate-100 border border-slate-400 rounded-xs text-[10px] font-extrabold text-slate-700 flex items-center justify-center cursor-pointer">+</button>
              <button type="button" onclick="toggleAllSidebarTrees(false)" title="Collapse All Menu" class="w-5 h-5 bg-white hover:bg-slate-100 border border-slate-400 rounded-xs text-[10px] font-extrabold text-slate-700 flex items-center justify-center cursor-pointer">−</button>
            </div>
          </div>

          <!-- PANEL 1: SELECT MENU -->
          <div id="leftSidebarSelectPanel" class="py-1.5 pl-2.5 pr-1 text-[11px] text-slate-800 bg-white min-h-[340px] select-none overflow-y-auto max-h-[calc(100vh-195px)]">
            <ul class="gnis-tree-root">
              <li>
                <div onclick="toggleSidebarMenuGroup('rootPortalSubtree', 'rootPortalToggleIcon')" class="gnis-tree-node font-bold text-slate-800 -ml-[14px] pl-0">
                  <span id="rootPortalToggleIcon" class="gnis-pm-icon">−</span>
                  <span class="text-xs leading-none">🖥️</span>
                  <span class="truncate">Sales-Portal MNT.</span>
                </div>

                <ul id="rootPortalSubtree" class="gnis-tree-sub space-y-1">
                  <li>
                    <div onclick="toggleSidebarMenuGroup('fieldOperationSubmenu', 'fieldOperationToggleIcon', this)" class="gnis-tree-group-bar">
                      <span id="fieldOperationToggleIcon" class="gnis-pm-icon">+</span>
                      <span class="truncate">Field Operation MNT.</span>
                    </div>
                    <ul id="fieldOperationSubmenu" class="gnis-tree-leaf-list hidden">
                      <li>
                        <button type="button" data-sidebar-leaf="utama" onclick="selectSidebarLeaf(this); switchTab('utama'); if(window.playEarthToUserZoomIntro) window.playEarthToUserZoomIntro(true);" class="gnis-tree-node is-active w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Live Map Tracking</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <li>
                    <div onclick="toggleSidebarMenuGroup('masterDataSubmenu', 'masterDataToggleIcon', this)" class="gnis-tree-group-bar">
                      <span id="masterDataToggleIcon" class="gnis-pm-icon">+</span>
                      <span class="truncate">Customer Data MNT.</span>
                    </div>
                    <ul id="masterDataSubmenu" class="gnis-tree-leaf-list hidden">
                      <li>
                        <button type="button" data-sidebar-leaf="database" onclick="selectSidebarLeaf(this); openCustomerDatabase()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Cust Detail Inquiry</span>
                        </button>
                      </li>
                      <li id="menu-operational-plan">
                        <button type="button" id="qmapsSubMenuOperationalPlanBtn" data-sidebar-leaf="operational-plan" onclick="selectSidebarLeaf(this); openOperationalPlan()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Operational Plan</span>
                        </button>
                      </li>
                      <li id="menu-reroute-project">
                        <button type="button" id="qmapsSubMenuRerouteProjectBtn" data-sidebar-leaf="reroute-project" onclick="selectSidebarLeaf(this); openRerouteProject()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Reroute Project</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <li id="qmapsMenuDepSalesWrap">
                    <div onclick="toggleSidebarMenuGroup('qmapsDepSalesSubList', 'qmapsDepSalesIcon', this)" class="gnis-tree-group-bar">
                      <span id="qmapsDepSalesIcon" class="gnis-pm-icon">+</span>
                      <span class="truncate">Dep. Sales MNT.</span>
                    </div>
                    <ul id="qmapsDepSalesSubList" class="gnis-tree-leaf-list hidden">
                      <li>
                        <button type="button" id="qmapsSubMenuDepStockBtn" data-sidebar-leaf="dep-stock" onclick="selectSidebarLeaf(this); openDepStockStatusView();" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Dep. Stock Status</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" id="qmapsSubMenuProductMntBtn" data-sidebar-leaf="product-mnt" onclick="selectSidebarLeaf(this); openProductMntView();" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Product MNT</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <li>
                    <div onclick="toggleSidebarMenuGroup('reportMntSubmenu', 'reportMntToggleIcon', this)" class="gnis-tree-group-bar">
                      <span id="reportMntToggleIcon" class="gnis-pm-icon">+</span>
                      <span class="truncate">Report MNT.</span>
                    </div>
                    <ul id="reportMntSubmenu" class="gnis-tree-leaf-list hidden">
                      <li>
                        <button type="button" data-sidebar-leaf="cmecreport" onclick="selectSidebarLeaf(this); openCmEcReportView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">CM EC Report</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" data-sidebar-leaf="salesreport" onclick="selectSidebarLeaf(this); openSalesmanSalesDetailView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Sales Detail View</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" data-sidebar-leaf="distdetail" onclick="selectSidebarLeaf(this); if(window.openDistributionDetailView) openDistributionDetailView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Distribution Detail View</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" data-sidebar-leaf="summarydb" onclick="selectSidebarLeaf(this); openSummaryReportDbView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Summary Report (DB)</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <li>
                    <div onclick="toggleSidebarMenuGroup('masterDataProgramSubmenu', 'masterDataProgramToggleIcon', this)" class="gnis-tree-group-bar">
                      <span id="masterDataProgramToggleIcon" class="gnis-pm-icon">+</span>
                      <span class="truncate">Master Program MNT.</span>
                    </div>
                    <ul id="masterDataProgramSubmenu" class="gnis-tree-leaf-list hidden">
                      <li>
                        <button type="button" id="qmapsSubMenuStockReservationBtn" data-sidebar-leaf="stock-reservation" onclick="selectSidebarLeaf(this); openStockReservationView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Stock Reservation</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" id="qmapsSubMenuDepStockWeeklyBtn" data-sidebar-leaf="dep-stock-weekly" onclick="selectSidebarLeaf(this); openDepStockWeeklyView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Dep. Stock Weekly</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" id="qmapsSubMenuDepStockDailyBtn" data-sidebar-leaf="dep-stock-daily" onclick="selectSidebarLeaf(this); openDepStockDailyView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Dep. Stock Daily</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" data-sidebar-leaf="salesdetail" onclick="selectSidebarLeaf(this); openSalesDetailView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Program Detail View</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <li>
                    <div onclick="toggleSidebarMenuGroup('controlMonitoringSubmenu', 'controlMonitoringToggleIcon', this)" class="gnis-tree-group-bar">
                      <span id="controlMonitoringToggleIcon" class="gnis-pm-icon">+</span>
                      <span class="truncate">Control Monitoring.</span>
                    </div>
                    <ul id="controlMonitoringSubmenu" class="gnis-tree-leaf-list hidden">
                      <li id="sidebarCctvBardiItem">
                        <button type="button" data-sidebar-leaf="cctv-bardi" onclick="selectSidebarLeaf(this); openWarehouseCctvSession();" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">📹</span>
                          <span class="truncate">Live Mess CCTV</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" data-sidebar-leaf="workforcesim" onclick="selectSidebarLeaf(this); openWorkforceSimView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">🎮</span>
                          <span class="truncate">Workforce Live Sim</span>
                        </button>
                      </li>
                    </ul>
                  </li>
                </ul>
              </li>

              <li class="mt-1">
                <div onclick="toggleSidebarMenuGroup('systemManagerSubmenu', 'systemManagerToggleIcon', this)" class="gnis-tree-group-bar is-expanded">
                  <span id="systemManagerToggleIcon" class="gnis-pm-icon">−</span>
                  <span class="truncate">System Manager</span>
                </div>
                <ul id="systemManagerSubmenu" class="gnis-tree-leaf-list">
                  <li>
                    <button type="button" data-sidebar-leaf="org-table" onclick="selectSidebarLeaf(this); openOrgChartModule()" class="gnis-tree-node w-full text-left">
                      <span class="gnis-doc-icon">≡</span>
                      <span class="truncate">Organization Structure</span>
                    </button>
                  </li>
                  <li>
                    <button type="button" data-sidebar-leaf="user-mgmt" onclick="selectSidebarLeaf(this); openUserManagementModule()" class="gnis-tree-node w-full text-left">
                      <span class="gnis-doc-icon">≡</span>
                      <span class="truncate">User Management</span>
                    </button>
                  </li>
                  <li>
                    <button type="button" data-sidebar-leaf="profile" onclick="selectSidebarLeaf(this); switchTab('profile')" class="gnis-tree-node w-full text-left">
                      <span class="gnis-doc-icon">≡</span>
                      <span class="truncate">Setting My Environment</span>
                    </button>
                  </li>
                  <li id="sidebarQmapsStudioItem" class="hidden">
                    <button type="button" data-sidebar-leaf="qmaps-studio" onclick="selectSidebarLeaf(this); openQmapsStudioModule()" class="gnis-tree-node w-full text-left">
                      <span class="gnis-doc-icon">▤</span>
                      <span class="truncate">Studio Editor</span>
                    </button>
                  </li>
                </ul>
              </li>
            </ul>
          </div>

          <!-- PANEL 2: MY MENU -->
          <div id="leftSidebarMyMenuPanel" class="hidden py-1.5 pl-2.5 pr-1 text-[11px] text-slate-800 bg-white min-h-[340px] select-none">
            <ul class="gnis-tree-root">
              <li>
                <div onclick="toggleSidebarMenuGroup('myMenuLinksList', 'myMenuToggleIcon')" class="gnis-tree-node font-bold text-slate-800 -ml-[14px] pl-0">
                  <span id="myMenuToggleIcon" class="gnis-pm-icon">−</span>
                  <span class="text-xs leading-none">📁</span>
                  <span class="truncate">Monitoring Links</span>
                </div>
                <div id="myMenuLinksList" class="gnis-tree-leaf-list pt-0.5">
                  <p class="text-[10px] text-slate-400 py-1 px-2">Memuat daftar link...</p>
                </div>
              </li>
            </ul>
          </div>

          <!-- PANEL 3: DATABASE -->
          <div id="leftSidebarDatabasePanel" class="hidden py-1.5 pl-2.5 pr-1 text-[11px] text-slate-800 bg-white min-h-[340px] select-none">
            <ul class="gnis-tree-root">
              <li>
                <div onclick="toggleSidebarMenuGroup('databaseMenuLinksList', 'dbMenuToggleIcon')" class="gnis-tree-node font-bold text-slate-800 -ml-[14px] pl-0">
                  <span id="dbMenuToggleIcon" class="gnis-pm-icon">−</span>
                  <span class="text-xs leading-none">🗄️</span>
                  <span class="truncate">Database MNT.</span>
                </div>
                <div id="databaseMenuLinksList" class="gnis-tree-leaf-list pt-0.5">
                  <p class="text-[10px] text-slate-400 py-1 px-2">Siap ditambahkan menu...</p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div class="gnis-menubar w-56 shrink-0 mt-auto p-2.5 border-t border-white/20 text-[10px] text-white space-y-0.5 shadow-inner">
          <p class="font-extrabold text-amber-200 truncate" id="dashboardWelcomeName">User Session</p>
          <p id="dashboardRegionPill" class="text-sky-100 truncate">TSPM Enterprise</p>
        </div>
      </aside>

      <!-- Right Main Workspace -->
      <div class="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <main class="flex-1 flex flex-col min-w-0 min-h-0 bg-white overflow-y-auto pb-20 md:pb-0">
          <!-- Sub-Tab Bar -->
          <div class="gnis-tab-bar px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-amber-500 font-bold">★</span>
              <span id="gnisBreadcrumbTitle" class="font-bold text-slate-700 truncate">[RMUM20101A] Sales-Portal &gt; Live Map &amp; Field Operation</span>
            </div>
            <div class="hidden items-center gap-1.5 shrink-0">
              <span id="workStatusBadge" class="px-2 py-0.5 rounded-xs bg-emerald-600 text-white text-[9.5px] font-extrabold">SEDANG BEKERJA</span>
              <button id="endWorkBtn" type="button" class="px-2.5 py-0.5 rounded-xs bg-[#E06666] hover:bg-rose-600 text-white font-bold text-[10px] shadow-xs transition">End Shift</button>
            </div>
          </div>

          <!-- TAB 1: LIVE MAP -->
          <section id="tab-utama" class="flex-1 flex flex-col w-full min-w-0 min-h-0 p-2.5 sm:p-3 gap-2">
            <div class="w-full border border-slate-300 rounded-xs bg-[#F8FAFC] px-2.5 py-1.5 shrink-0 flex items-center justify-between gap-2">
              <div class="gnis-section-title min-w-0">
                <span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px] shrink-0">▸</span>
                <span class="truncate">ST.Info &amp; Field Telemetry (<span id="cardRegCode" class="text-blue-700 font-extrabold">-</span>)</span>
              </div>
              <div class="flex items-center gap-2 text-[10px] shrink-0">
                <span class="font-mono font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-xs" id="liveStopwatch">00 : 00 : 00</span>
                <button id="startResumeBtn" type="button" disabled class="hidden">TELAH DIMULAI</button>
              </div>
            </div>

            <div id="mapContainerBox" class="relative w-full flex-1 min-h-[420px] bg-[#E8ECEF] border border-slate-400 shadow-inner overflow-hidden">
              <div id="real3dEarthContainer" class="hidden absolute inset-0 z-20 bg-[#020617] pointer-events-none transition-opacity duration-700"></div>
              <div id="gojekLiveMap" class="w-full h-full z-10"></div>

              <!-- SWIPE MENU DRAWER KIRI -->
              <div id="mapLeftControlDrawer" class="absolute left-0 top-0 bottom-0 h-full z-40 flex items-center transition-transform duration-300 ease-out" style="transform: translateX(0px);">
                <div class="relative z-30 h-full w-11 bg-slate-950/35 backdrop-blur-lg border-r border-white/25 shadow-[4px_0_24px_rgba(0,0,0,0.22)] py-3 px-1.5 flex flex-col items-center justify-between shrink-0">
                  <div class="flex flex-col items-center gap-2">
                    <button id="toggleFullscreenMapBtn" type="button" title="Layar Penuh Peta" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 backdrop-blur-md border border-white/20 hover:border-amber-400/70 text-white shadow-sm flex items-center justify-center transition cursor-pointer">
                      <svg id="expandMapIcon" class="w-4 h-4 drop-shadow" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4" /></svg>
                      <svg id="compressMapIcon" class="w-4 h-4 hidden text-amber-300 drop-shadow" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>
                    </button>
                    <button id="simDriveBtn" type="button" title="Kompas / Tes Gerak GPS" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 backdrop-blur-md border border-white/20 hover:border-amber-400/70 shadow-sm flex items-center justify-center transition cursor-pointer">
                      <svg id="simDriveCompass" class="w-5 h-5 transition-transform duration-500 drop-shadow" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="9.5" stroke="#E2E8F0" stroke-width="1.8" stroke-opacity="0.85" />
                        <polygon points="12,3.5 15,12 12,10.2 9,12" fill="#EF4444" />
                        <polygon points="12,20.5 15,12 12,13.8 9,12" fill="#38BDF8" />
                        <circle cx="12" cy="12" r="1.4" fill="#FFFFFF" />
                      </svg>
                    </button>
                    <div class="w-5 h-px bg-white/25 my-0.5"></div>
                    <div class="relative flex items-center" id="radarRadiusPickerWrap">
                      <button id="toggleRadarRadiusBtn" type="button" onclick="toggleRadarRadiusMenu(event)" title="Atur Radius Deteksi Radar (KM)" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 backdrop-blur-md border border-white/20 hover:border-rose-400/80 text-rose-300 font-extrabold text-[8.5px] leading-tight shadow-sm flex flex-col items-center justify-center transition cursor-pointer select-none">
                        <svg class="w-3 h-3 mb-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9" stroke-dasharray="4 2" /><circle cx="12" cy="12" r="3" fill="currentColor" /></svg>
                        <span id="radarRadiusBtnLabel">1KM</span>
                      </button>
                      <div id="radarRadiusMenu" class="hidden absolute left-11 top-1/2 -translate-y-1/2 z-50 rounded-xl bg-slate-950/65 backdrop-blur-xl p-1.5 shadow-2xl border border-white/25 flex flex-wrap sm:flex-nowrap items-center gap-1 max-w-[230px] sm:max-w-none select-none">
                        <button type="button" data-radius-m="500" onclick="setRadarDetectionRadius(500)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 transition cursor-pointer whitespace-nowrap">0.5 KM</button>
                        <button type="button" data-radius-m="1000" onclick="setRadarDetectionRadius(1000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold bg-rose-600 text-white transition cursor-pointer whitespace-nowrap">1 KM</button>
                        <button type="button" data-radius-m="3000" onclick="setRadarDetectionRadius(3000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 transition cursor-pointer whitespace-nowrap">3 KM</button>
                        <button type="button" data-radius-m="5000" onclick="setRadarDetectionRadius(5000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 transition cursor-pointer whitespace-nowrap">5 KM</button>
                        <button type="button" data-radius-m="10000" onclick="setRadarDetectionRadius(10000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 transition cursor-pointer whitespace-nowrap">10 KM</button>
                        <button type="button" data-radius-m="50000" onclick="setRadarDetectionRadius(50000)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 transition cursor-pointer whitespace-nowrap">50 KM</button>
                        <button type="button" data-radius-m="9999999" onclick="setRadarDetectionRadius(9999999)" class="radar-rad-opt px-2 py-1 rounded-lg text-[9.5px] font-extrabold text-slate-200 hover:bg-rose-500/30 transition cursor-pointer whitespace-nowrap">ALL</button>
                      </div>
                    </div>
                    <button id="toggleRadarMuteBtn" type="button" onclick="toggleRadarDetectorMute()" title="Mute / Unmute Suara Radar Detector" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 backdrop-blur-md border border-white/20 text-emerald-300 shadow-sm flex items-center justify-center transition cursor-pointer">
                      <svg id="radarUnmuteIcon" class="w-4 h-4 drop-shadow" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.25" /><path stroke-linecap="round" stroke-linejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" /></svg>
                      <svg id="radarMuteIcon" class="w-4 h-4 hidden text-rose-400 drop-shadow" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><line x1="23" y1="9" x2="17" y2="15" stroke-linecap="round" /><line x1="17" y1="9" x2="23" y2="15" stroke-linecap="round" /></svg>
                    </button>
                    <button id="toggleUserRosterDrawerBtn" type="button" onclick="toggleUserRosterSubDrawer(event)" title="Daftar User Active & Non-Active" class="relative w-8 h-9 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 backdrop-blur-md border border-white/20 hover:border-sky-400/80 shadow-sm flex flex-col items-center justify-center transition cursor-pointer select-none px-0.5 py-0.5">
                      <div class="flex items-center justify-center gap-0.5 leading-none">
                        <svg class="w-3 h-3 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="7" r="4" /><path d="M5.5 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2" /></svg>
                        <svg class="w-3 h-3 text-rose-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="7" r="4" /><path d="M5.5 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2" /></svg>
                      </div>
                      <div class="grid grid-cols-2 gap-0.5 w-full mt-0.5">
                        <span id="drawerUserActiveBadge" class="h-3.5 rounded-[3px] bg-emerald-950/85 border border-emerald-400/60 text-emerald-300 text-[7.5px] font-black leading-none flex items-center justify-center tabular-nums">0</span>
                        <span id="drawerUserNonActiveBadge" class="h-3.5 rounded-[3px] bg-rose-950/85 border border-rose-400/60 text-rose-300 text-[7.5px] font-black leading-none flex items-center justify-center tabular-nums">0</span>
                      </div>
                    </button>
                    <button id="toggleOutletRosterDrawerBtn" type="button" onclick="toggleOutletRosterSubDrawer(event)" title="Daftar Outlet Callsheet" class="relative w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 backdrop-blur-md border border-white/20 hover:border-amber-400/80 text-amber-300 shadow-sm flex flex-col items-center justify-center transition cursor-pointer select-none">
                      <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
                      <span id="drawerOutletCountBadge" class="text-[7px] font-black text-amber-200 leading-none mt-0.5">0</span>
                    </button>
                    <div id="gisMenuWrap" class="relative flex items-center">
                      <button type="button" id="gisToggleBtn" onclick="if(typeof closeAllMapSubDrawers==='function')closeAllMapSubDrawers();openQgisLayerStylingPanel();" title="Buka GIS Layer Styling & Spatial Selection" style="background: linear-gradient(160deg, rgba(15, 23, 42, 0.72), rgba(2, 6, 23, 0.85)); backdrop-filter: blur(12px);" class="group relative w-8 h-9 rounded-lg border border-amber-400/45 hover:border-amber-300 shadow-[0_4px_12px_rgba(0,0,0,0.35)] text-amber-300 flex flex-col items-center justify-center transition-all duration-200 cursor-pointer select-none">
                        <span class="absolute top-0.5 right-1 text-[6px] leading-none text-amber-200/80">▸</span>
                        <svg class="w-3.5 h-3.5 text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5,5 17,4 20,14 11,19 4,13" stroke-linejoin="round" fill="rgba(251,191,36,0.12)" /><circle cx="5" cy="5" r="1.5" fill="#FDE047" /><circle cx="17" cy="4" r="1.5" fill="#FDE047" /><circle cx="20" cy="14" r="1.5" fill="#FDE047" /><circle cx="4" cy="13" r="1.5" fill="#FDE047" /><path d="M12 12l6 2.5-2.6 1.1-1.1 2.6L12 12z" fill="#38BDF8" stroke="#E0F2FE" stroke-width="1" stroke-linejoin="round" /></svg>
                        <span id="qgisActiveToolLabel" class="text-[6.5px] font-black tracking-wider uppercase leading-none mt-0.5 text-amber-200">GIS</span>
                      </button>
                    </div>
                  </div>

                  <div class="flex flex-col items-center gap-2">
                    <div class="flex flex-col rounded-lg overflow-hidden border border-white/20 bg-slate-900/45 backdrop-blur-md shadow-sm w-8">
                      <button id="customZoomInBtn" type="button" title="Perbesar Peta (+)" class="w-8 h-7 flex items-center justify-center text-amber-300 hover:bg-slate-900/75 font-extrabold text-base border-b border-white/15 transition cursor-pointer">+</button>
                      <button id="customZoomOutBtn" type="button" title="Perkecil Peta (-)" class="w-8 h-7 flex items-center justify-center text-amber-300 hover:bg-slate-900/75 font-extrabold text-base transition cursor-pointer">−</button>
                    </div>
                    <div class="relative flex items-center">
                      <button id="toggleMapLayerBtn" type="button" onclick="toggleMapLayerPicker()" title="Pilih Jenis & Layer Peta" class="w-8 h-8 rounded-lg bg-slate-900/45 hover:bg-slate-900/75 backdrop-blur-md border border-white/20 hover:border-amber-400/70 text-white shadow-sm flex items-center justify-center transition cursor-pointer">
                        <svg class="w-4 h-4 drop-shadow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 12 12 17 22 12" /><polyline points="2 17 12 22 22 17" /></svg>
                      </button>
                      <div id="mapLayerPickerBar" class="hidden absolute left-11 bottom-0 z-50 flex items-center gap-1 select-none max-w-[calc(100vw-88px)] overflow-x-auto pb-0.5">
                        <button type="button" data-map-layer="satellite" onclick="selectMapBaseLayer('satellite')" class="map-layer-card shrink-0 w-[36px] h-[38px] rounded-lg bg-white p-0.5 shadow-md border border-transparent hover:border-blue-400 transition cursor-pointer flex flex-col">
                          <div class="relative w-full h-full rounded-[5px] overflow-hidden bg-[#1e2e24] flex items-end justify-center"><span class="text-[6px] font-bold text-white pb-0.5">Satellite</span></div>
                        </button>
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

                <!-- SUB-SWIPE PANEL 1: USER ROSTER -->
                <div id="userRosterSubDrawer" class="hidden h-full w-[154px] sm:w-[172px] bg-slate-950/35 backdrop-blur-md border-r border-amber-400/35 shadow-[8px_0_32px_rgba(0,0,0,0.45)] flex-col overflow-hidden select-none">
                  <div class="px-1.5 py-1.5 border-b border-white/15 bg-gradient-to-r from-sky-950/60 via-slate-900/50 to-amber-950/40 flex items-center justify-between gap-1 shrink-0">
                    <div class="min-w-0">
                      <div class="text-[8.5px] font-normal tracking-wide text-amber-300 truncate">Field Unit Roster</div>
                      <div id="subDrawerUserSummary" class="text-[7.5px] font-normal text-slate-300 mt-0.5 truncate"><span class="text-emerald-400">● 0 Active</span> • <span class="text-rose-400">● 0 Non</span></div>
                    </div>
                    <button type="button" onclick="closeAllMapSubDrawers()" class="w-4 h-4 rounded bg-white/15 hover:bg-rose-500/80 text-white text-[9px] flex items-center justify-center cursor-pointer transition shrink-0">✕</button>
                  </div>
                  <div class="relative h-32 w-full shrink-0 border-b border-white/15 bg-[radial-gradient(ellipse_at_center,_rgba(56,189,248,0.24)_0%,_rgba(15,23,42,0.5)_65%,_rgba(2,6,23,0.85)_100%)] flex flex-col justify-between p-1.5 overflow-hidden">
                    <div class="relative z-10 flex-1 flex items-center justify-around gap-1">
                      <div class="flex flex-col items-center justify-center shrink-0">
                        <div id="mlShowcaseAvatarBox" class="relative w-11 h-11 rounded-xl p-0.5 bg-gradient-to-tr from-amber-400 via-sky-400 to-emerald-400">
                          <div class="w-full h-full rounded-[10px] bg-slate-900 overflow-hidden flex items-center justify-center text-xs text-amber-300">?</div>
                        </div>
                        <span id="mlShowcaseStatusPill" class="mt-1 px-1.5 py-0.5 rounded-full text-[6.5px] uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">ACTIVE</span>
                      </div>
                      <div class="relative w-24 h-20 flex items-center justify-center">
                        <div id="mlShowcaseVehicleStage" class="relative z-10 w-full h-full flex items-center justify-center"></div>
                      </div>
                    </div>
                    <div class="relative z-10 text-center pt-1 border-t border-white/10">
                      <div id="mlShowcaseUnitName" class="text-[8.5px] text-white truncate">Pilih Unit Field</div>
                      <div id="mlShowcaseUnitSub" class="text-[7.5px] text-sky-300 truncate">3D Holographic Preview</div>
                    </div>
                  </div>
                  <div class="px-1.5 py-1 border-b border-white/15 grid grid-cols-3 gap-0.5 text-[7px] font-semibold shrink-0 bg-slate-950/25">
                    <button type="button" data-roster-filter="ALL" onclick="setUserRosterFilter('ALL')" class="roster-filter-btn py-1 rounded bg-amber-500 text-slate-950 cursor-pointer truncate">ALL (<span id="rosterCountAll">0</span>)</button>
                    <button type="button" data-roster-filter="ACTIVE" onclick="setUserRosterFilter('ACTIVE')" class="roster-filter-btn py-1 rounded bg-slate-950/35 text-emerald-300 cursor-pointer truncate">ON (<span id="rosterCountAct">0</span>)</button>
                    <button type="button" data-roster-filter="NON" onclick="setUserRosterFilter('NON')" class="roster-filter-btn py-1 rounded bg-slate-950/35 text-rose-300 cursor-pointer truncate">OFF (<span id="rosterCountNon">0</span>)</button>
                  </div>
                  <div id="userRosterCardsContainer" class="flex-1 overflow-y-auto p-2 space-y-1.5"></div>
                </div>

                <!-- SUB-SWIPE PANEL 2: OUTLET ROSTER -->
                <div id="outletRosterSubDrawer" class="hidden h-full w-[154px] sm:w-[172px] bg-slate-950/30 backdrop-blur-md border-r border-amber-400/35 shadow-[8px_0_32px_rgba(0,0,0,0.45)] flex-col overflow-hidden select-none">
                  <div class="p-1.5 border-b border-white/15 bg-slate-950/45 shrink-0 space-y-1">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-[8.5px] text-amber-300 truncate">Register :</span>
                      <div class="flex items-center gap-1 shrink-0">
                        <span id="subDrawerOutletTotalLabel" class="text-[8.5px] text-sky-300">0 Outlet</span>
                        <button type="button" onclick="closeAllMapSubDrawers()" class="w-4 h-4 rounded bg-white/15 hover:bg-rose-500/80 text-white text-[9px] flex items-center justify-center cursor-pointer">✕</button>
                      </div>
                    </div>
                    <div class="relative">
                      <input id="subDrawerOutletSearchInput" type="text" oninput="renderOutletSubDrawerList()" placeholder="Cari ID, nama outlet, atau REG..." class="w-full pl-2 pr-5 py-1 rounded-lg bg-slate-950/35 border border-white/25 text-[9px] font-semibold text-white placeholder:text-slate-300 focus:outline-none focus:border-amber-400" />
                    </div>
                  </div>
                  <div class="px-1.5 py-1 border-b border-white/15 grid grid-cols-3 gap-1 text-[7.5px] font-semibold shrink-0 bg-slate-950/25">
                    <button type="button" data-outlet-subfilter="ALL" onclick="setOutletSubDrawerFilter('ALL')" class="outlet-subfilter-btn py-1 rounded bg-amber-500 text-slate-950 cursor-pointer">ALL</button>
                    <button type="button" data-outlet-subfilter="KPP" onclick="setOutletSubDrawerFilter('KPP')" class="outlet-subfilter-btn py-1 rounded bg-slate-950/35 text-emerald-300 cursor-pointer">KPP</button>
                    <button type="button" data-outlet-subfilter="NON_KPP" onclick="setOutletSubDrawerFilter('NON_KPP')" class="outlet-subfilter-btn py-1 rounded bg-slate-950/35 text-slate-200 cursor-pointer">NON KPP</button>
                  </div>
                  <div id="outletSubDrawerCardsContainer" class="flex-1 overflow-y-auto p-2 space-y-1.5"></div>
                </div>

                <button id="toggleMapDrawerHandle" type="button" onclick="toggleMapLeftDrawer()" title="Hide & Show Menu Kontrol" class="w-5 h-16 bg-slate-950/35 hover:bg-slate-950/65 backdrop-blur-lg border border-l-0 border-white/25 rounded-r-xl shadow-md flex items-center justify-center text-amber-300 cursor-pointer select-none shrink-0">
                  <svg id="mapDrawerChevronIcon" class="w-3.5 h-3.5 transition-transform duration-300" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg>
                </button>
              </div>

              <button id="locateGpsBtn" type="button" title="Fokus ke Lokasi Saya" style="top: auto; bottom: 18px; right: 12px; background: rgba(15, 23, 42, 0.45); backdrop-filter: blur(10px);" class="absolute right-3 bottom-4 z-40 w-9 h-9 rounded-lg bg-slate-950/55 hover:bg-slate-900/75 shadow-lg border border-white/30 text-sky-300 flex items-center justify-center transition cursor-pointer">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.5" fill="currentColor" /><path stroke-linecap="round" stroke-linejoin="round" d="M12 2v3m0 14v3M2 12h3m14 0h3" /><circle cx="12" cy="12" r="8" stroke-opacity="0.65" /></svg>
              </button>
            </div>
          </section>

          <!-- TAB: SETTING MY ENVIRONMENT -->
          <section id="tab-profile" class="hidden p-2.5 sm:p-3 space-y-4">
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <div class="gnis-section-title">
                  <span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span>
                  <span>ST.Info</span>
                </div>
                <button id="logoutBtn" type="button" class="inline-flex items-center justify-center h-5 px-2.5 rounded-xs bg-[#E06666] hover:bg-rose-600 text-white font-extrabold text-[10px] tracking-wide shadow-xs transition cursor-pointer">
                  <span>SIGN-OUT SYSTEM</span>
                </button>
              </div>
              <div class="border border-slate-300 bg-[#F8FAFC] p-3 flex flex-col sm:flex-row gap-3 items-start">
                <div class="flex flex-col items-center gap-1.5 shrink-0 mx-auto sm:mx-0">
                  <div id="profileAvatarWrapper" class="w-24 h-28 border border-slate-300 bg-[#E2E8F0] flex items-center justify-center text-blue-600 overflow-hidden"></div>
                  <button id="openProfileCameraTabBtn" type="button" class="w-full py-1 px-2 bg-white border border-slate-300 hover:bg-slate-100 text-[10px] font-bold text-slate-700 rounded-xs cursor-pointer">📷 Ganti Foto</button>
                </div>
                <div class="flex-1 w-full grid grid-cols-2 lg:grid-cols-6">
                  <div class="gnis-label-cell">Employee No.</div><div class="gnis-value-cell bg-sky-100/80 text-blue-900" id="profNik">-</div>
                  <div class="gnis-label-cell">Name</div><div class="gnis-value-cell" id="profFullName">-</div>
                  <div class="gnis-label-cell">Position</div><div class="gnis-value-cell" id="profPosition">-</div>
                  <div class="gnis-label-cell">User/Region</div><div class="gnis-value-cell text-blue-700" id="profRegion">-</div>
                  <div class="gnis-label-cell">Unit</div><div class="gnis-value-cell" id="profUnit">-</div>
                  <div class="gnis-label-cell">Amo</div><div class="gnis-value-cell" id="profAmo">-</div>
                  <div class="gnis-label-cell">Warehouse</div><div class="gnis-value-cell" id="profWh">-</div>
                  <div class="gnis-label-cell">Phone Number</div><div class="gnis-value-cell text-slate-800" id="profPhone">-</div>
                  <div class="gnis-label-cell">Login Date</div><div class="gnis-value-cell text-emerald-700" id="profLoginDate">-</div>
                  <div class="gnis-label-cell">Gps.</div><div class="gnis-value-cell font-mono text-[9.5px] lg:col-span-5" id="profLoginLocation">-</div>
                </div>
              </div>
            </div>
            <div>
              <div class="gnis-section-title mb-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span><span>Personal Information &amp; Verification</span></div>
              <div class="grid grid-cols-1 md:grid-cols-4 border border-slate-300">
                <div class="gnis-label-cell">Status Foto Profil</div><div class="gnis-value-cell"><span id="profileStatusPill" class="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">Foto Profil Belum Dilengkapi</span></div>
                <div class="gnis-label-cell">Url Profile</div><div class="gnis-value-cell font-mono text-[9.5px] break-all" id="profProfileUrlText">Belum terisi</div>
              </div>
            </div>
            <div class="pt-1">
              <div class="flex items-center justify-between mb-1.5">
                <div class="gnis-section-title">
                  <span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span>
                  <span>My Location</span>
                </div>
                <span id="profLocationCoordBadge" class="font-mono text-[10px] font-bold text-slate-600">-</span>
              </div>
              <div class="border border-slate-300 bg-white overflow-hidden shadow-xs">
                <iframe
                  id="profLocationMapFrame"
                  title="Lokasi Saya"
                  class="w-full h-[320px] border-0"
                  loading="lazy"
                  referrerpolicy="no-referrer-when-downgrade"
                  src="https://maps.google.com/maps?q=-3.410452,114.672451&z=16&output=embed">
                </iframe>
              </div>
            </div>
          </section>

          <!-- TAB ORG CHART & USER MGMT -->
          <section id="tab-org-chart" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-white">
            <div id="orgChartSection" class="flex-1 flex flex-col bg-white min-h-0">
              <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex items-center justify-between gap-2 mb-1.5 shrink-0">
                <span class="text-[11px] font-extrabold text-[#2B547E]">▶ Organization Structure &amp; Reporting Line</span>
                <div class="flex items-center gap-1.5">
                  <button id="btnOrgExpandAll" type="button" onclick="toggleAllOrgNodes(true)" class="px-2.5 py-0.5 bg-[#3A5F85] text-white text-[10px] font-bold rounded-xs cursor-pointer">Expand All</button>
                  <button id="btnOrgCollapseAll" type="button" onclick="toggleAllOrgNodes(false)" class="px-2.5 py-0.5 bg-white text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Collapse</button>
                  <button id="btnOrgFullscreen" type="button" onclick="toggleOrgFullscreen()" class="px-2.5 py-0.5 bg-slate-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">⛶ Full Screen</button>
                  <button type="button" onclick="closeOrgChartModule(); switchTab('utama')" class="px-2.5 py-0.5 bg-[#D96B6B] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
                </div>
              </div>
              <div id="orgTreeScrollBox" class="org-tree-scroll flex-1 h-full"><div id="orgScaleWrapper" class="org-scale-wrapper"><div id="orgChartRootContainer" class="org-tree"></div></div></div>
            </div>
          </section>

          <section id="tab-org-table" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]">
            <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
              <span class="text-[11px] font-extrabold text-[#2B547E]">🔐 User Management &amp; Access Control.</span>
              <div class="flex items-center gap-1.5">
                <button type="button" id="orgTblInquiryBtn" onclick="runOrgTableInquiry(true)" class="px-2.5 py-1 bg-[#4A5568] text-white text-[10px] font-bold rounded-xs cursor-pointer">Inquiry</button>
                <button type="button" onclick="exportOrgTableExcel()" class="px-2.5 py-1 bg-white border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button>
                <button type="button" onclick="saveOrgAccessPermissions()" class="px-2.5 py-1 bg-[#2B547E] text-white text-[10px] font-bold rounded-xs cursor-pointer">💾 Save Access</button>
                <button type="button" onclick="closeOrgTableModule(); switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
              </div>
            </div>
            <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-2 text-[10.5px] shrink-0">
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">AMO</label><select id="orgTblFilterAmo" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">REGION</label><select id="orgTblFilterRegion" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">LEADER</label><select id="orgTblFilterLeader" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">IN-OUT</label><select id="orgTblFilterInOut" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">WH</label><select id="orgTblFilterWh" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">CHANNEL</label><select id="orgTblFilterChanel" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">SR-NAME</label><select id="orgTblFilterName" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">UNIT</label><select id="orgTblFilterUnit" onchange="filterOrgTableRows()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
            </div>
            <div class="flex items-center justify-between px-1 text-[10.5px] shrink-0">
              <span id="orgTblShowingLabel" class="font-semibold text-slate-600">(0 / 0 rows loaded)</span>
              <button type="button" onclick="openOrgAddModal()" class="px-2.5 py-1 bg-[#4A5568] text-white text-[10px] font-bold rounded-xs cursor-pointer">+ Add User</button>
            </div>
            <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden">
              <div class="w-full h-full overflow-x-scroll overflow-y-scroll">
                <table id="orgTblGrid" class="w-full table-fixed border-collapse text-[10.5px] whitespace-nowrap">
                  <thead id="orgTblHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"></thead>
                  <tbody id="orgTblBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
                </table>
              </div>
            </div>
          </section>
        </main>

        <!-- Bottom Status Bar -->
        <div id="bottomStatusBar" class="gnis-menubar shrink-0 z-30 border-t border-white/20 px-3 py-1 text-[10px] text-white flex flex-wrap items-center justify-between gap-2 select-none shadow-inner">
          <span class="text-white/95">💬 <strong id="unitTypePill" class="text-amber-200">TSPM</strong> • Status Retrieved</span>
          <div class="flex items-center gap-2.5">
            <button type="button" id="quickThemeSwitchBtn" onclick="toggleQuickDarkLight()" class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/15 border border-white/30 text-white font-bold text-[9.5px] cursor-pointer">
              <span id="quickThemeIcon">☀️</span><span id="quickThemeLabel">Light</span>
              <span class="relative inline-flex items-center w-6 h-3 rounded-full bg-black/30" id="quickThemeTrack"><span id="quickThemeThumb" class="inline-block w-2.5 h-2.5 rounded-full bg-white transform translate-x-0.5"></span></span>
            </button>
            <div class="flex items-center gap-1 border-l border-white/25 pl-2.5">
              <button type="button" data-color-dot="blue" onclick="setAppThemeColor('blue')" class="w-3.5 h-3.5 rounded-full bg-[#3A5F85] ring-1 ring-white cursor-pointer"></button>
              <button type="button" data-color-dot="emerald" onclick="setAppThemeColor('emerald')" class="w-3.5 h-3.5 rounded-full bg-[#047857] border border-white/50 cursor-pointer"></button>
              <button type="button" data-color-dot="indigo" onclick="setAppThemeColor('indigo')" class="w-3.5 h-3.5 rounded-full bg-[#4338CA] border border-white/50 cursor-pointer"></button>
              <button type="button" data-color-dot="amber" onclick="setAppThemeColor('amber')" class="w-3.5 h-3.5 rounded-full bg-[#B45309] border border-white/50 cursor-pointer"></button>
              <button type="button" data-color-dot="rose" onclick="setAppThemeColor('rose')" class="w-3.5 h-3.5 rounded-full bg-[#BE123C] border border-white/50 cursor-pointer"></button>
            </div>
            <div class="hidden sm:flex items-center gap-1 border-l border-white/25 pl-2.5">
              <button type="button" onclick="stepAppScreenScale(-5)" class="w-4 h-4 rounded-xs bg-white/15 border border-white/30 text-white font-extrabold text-[9.5px] flex items-center justify-center cursor-pointer">-</button>
              <span id="screenScaleLabel" onclick="setAppScreenScale(100)" class="font-mono font-bold text-[9.5px] px-1 cursor-pointer">100%</span>
              <button type="button" onclick="stepAppScreenScale(5)" class="w-4 h-4 rounded-xs bg-white/15 border border-white/30 text-white font-extrabold text-[9.5px] flex items-center justify-center cursor-pointer">+</button>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span id="liveDateTime" class="font-mono text-sky-100"></span>
            <button type="button" id="appFullscreenBtn" onclick="toggleAppFullScreen()" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs bg-white/15 hover:bg-white/25 text-white border border-white/30 font-bold text-[9.5px] cursor-pointer">
              <span id="appFsLabel">Full Screen</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom Mobile 4-Tab Navigation Bar -->
    <nav class="md:hidden fixed bottom-0 left-0 right-0 w-full bg-[#3A5F85] text-white border-t border-slate-400 px-1 py-1.5 grid grid-cols-4 z-40 shadow-lg">
      <button type="button" data-tab="utama" class="nav-tab flex flex-col items-center justify-center gap-0.5 py-0.5 text-amber-300"><span class="text-[9px] font-extrabold">MAP</span></button>
      <button type="button" onclick="openCustomerDatabase()" class="flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">CUSTOMER</span></button>
      <button type="button" onclick="openSalesmanSalesDetailView()" class="flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">REPORT</span></button>
      <button type="button" data-tab="profile" class="nav-tab flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">ENV / USER</span></button>
    </nav>
  </div>
  `;

  // =========================================================================
  // LIGHTWEIGHT HOOKS & MENU CONFIG (STUDIO EDITOR ACCESS KHUSUS NIK 20210005)
  // =========================================================================
  const SPEC_ALLOWED_NIK = '20210005';
  const SPEC_STORAGE_KEY = 'qmaps_auto_flow_graph_v2';
  const SPEC_MENU_CONFIG_KEY = 'qmaps_live_menu_config_v1';
  let specHooksInstalled = false;

  function isCurrentUserAllowedForStudio() {
    const nik = String((window.state && window.state.currentUser && window.state.currentUser.nik) || '').trim();
    if (nik) return nik === SPEC_ALLOWED_NIK;
    try {
      const saved = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null');
      return String((saved && saved.nik) || '').trim() === SPEC_ALLOWED_NIK;
    } catch (_) {
      return false;
    }
  }

  function recordLightweightFlow(nodeId, title, sub, type, edgeFrom, edgeLabel) {
    try {
      const raw = localStorage.getItem(SPEC_STORAGE_KEY);
      const store = raw ? JSON.parse(raw) : { nodes: {}, edges: {}, hits: {} };
      if (!store.nodes) store.nodes = {};
      if (!store.edges) store.edges = {};
      if (!store.hits) store.hits = {};
      store.nodes[nodeId] = { id: nodeId, title, sub, type, updatedAt: Date.now() };
      store.hits[nodeId] = (store.hits[nodeId] || 0) + 1;
      if (edgeFrom && edgeFrom !== nodeId) {
        store.edges[`${edgeFrom}__${nodeId}`] = { from: edgeFrom, to: nodeId, label: edgeLabel || '' };
      }
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(store));
    } catch (_) {}
  }

  function installLightweightFlowHooks() {
    if (specHooksInstalled) return;
    specHooksInstalled = true;

    if (typeof window.loadExternalScriptOnce === 'function' && !window.loadExternalScriptOnce.__qmapsHooked) {
      const origLoad = window.loadExternalScriptOnce;
      const wrappedLoad = function (src) {
        try {
          const clean = String(src || '').split('?')[0].split('/').pop();
          if (clean && clean.endsWith('.js')) {
            const f = clean.toLowerCase();
            const nid = f === 'boot-cinematic.js' ? 'boot_cine' : f === 'dashboard-shell.js' ? 'dash_shell' : 'js_' + f.replace(/[^a-zA-Z0-9_]/g, '_');
            const ntype = f.includes('boot') || f.includes('index') ? 'entry'
              : f.includes('face') || f.includes('auth') || f.includes('perm') || f.includes('intel') ? 'auth'
              : f.includes('dashboard-shell') || f.includes('gps-tracker') || f.includes('assistant') ? 'core'
              : 'module';
            const from = ntype === 'module' ? 'dash_shell' : ntype === 'auth' ? 'nik_check' : 'index_html';
            recordLightweightFlow(nid, clean, 'Lazy-loaded JS module', ntype, from, 'load');
          }
        } catch (_) {}
        return origLoad.apply(this, arguments);
      };
      wrappedLoad.__qmapsHooked = true;
      window.loadExternalScriptOnce = wrappedLoad;
    }

    if (typeof window.fetch === 'function' && !window.fetch.__qmapsHooked) {
      const origFetch = window.fetch;
      const wrappedFetch = function (input, init) {
        try {
          const url = typeof input === 'string' ? input : (input && input.url) || '';
          const method = (init && init.method ? init.method : 'GET').toUpperCase();
          const u = new URL(url, window.location.href);
          let meta = null;
          if (u.pathname.startsWith('/api/')) {
            const cleanPath = u.pathname.replace(/\/+$/, '');
            meta = { id: `api_${cleanPath.replace(/[^a-zA-Z0-9]/g, '_')}`, title: cleanPath, sub: `${method} • ${u.hostname}` };
          }
          if (meta) {
            const caller = document.getElementById('appShell')?.classList.contains('hidden') ? 'auth_flow' : 'dash_shell';
            recordLightweightFlow(meta.id, meta.title, meta.sub, 'backend', caller, method);
          }
        } catch (_) {}
        return origFetch.apply(this, arguments);
      };
      wrappedFetch.__qmapsHooked = true;
      window.fetch = wrappedFetch;
    }
  }

  window.syncSystemArchMenuVisibility = function () {
    const allowed = isCurrentUserAllowedForStudio();
    const studioLi = document.getElementById('sidebarQmapsStudioItem');
    if (studioLi) studioLi.classList.toggle('hidden', !allowed);
  };

  window.applyQmapsLiveMenuConfig = function () {
    let cfg = {};
    try { cfg = JSON.parse(localStorage.getItem(SPEC_MENU_CONFIG_KEY) || '{}') || {}; } catch (_) {}

    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const leafKey = btn.getAttribute('data-sidebar-leaf') || '';
      if (!leafKey || leafKey === 'qmaps-studio') return;

      const li = btn.closest('li') || btn;
      const itemCfg = cfg[`menu_${leafKey.replace(/[^a-zA-Z0-9_]/g, '_')}`];
      const textSpan = btn.querySelector('span:last-child');

      if (textSpan && !textSpan.dataset.origLabel) {
        textSpan.dataset.origLabel = textSpan.textContent.trim();
      }

      if (itemCfg) {
        li.classList.toggle('hidden', itemCfg.enabled === false);
        if (textSpan) {
          textSpan.textContent = (itemCfg.customLabel && itemCfg.customLabel.trim())
            ? itemCfg.customLabel.trim()
            : (textSpan.dataset.origLabel || textSpan.textContent);
        }
      } else {
        li.classList.remove('hidden');
        if (textSpan && textSpan.dataset.origLabel) {
          textSpan.textContent = textSpan.dataset.origLabel;
        }
      }
    });
  };

  // =========================================================================
  // HIDE / SHOW SWAP MENU SUBMENU SIDEBAR KIRI
  // =========================================================================
  let isLeftTreeSidebarOpen = true;

  window.toggleLeftTreeSidebar = function (forceShow) {
    window.playPortalWakeupSound();

    const sidebar = document.getElementById('leftTreeMenuSidebar');
    const chevron = document.getElementById('leftTreeSidebarChevronIcon');
    const handle = document.getElementById('toggleLeftTreeSidebarHandle');
    if (!sidebar) return;

    isLeftTreeSidebarOpen = typeof forceShow === 'boolean' ? forceShow : !isLeftTreeSidebarOpen;

    if (isLeftTreeSidebarOpen) {
      sidebar.classList.remove('md:w-0', 'border-r-0', 'opacity-0', 'pointer-events-none');
      sidebar.classList.add('md:w-56', 'border-r');
      if (chevron) chevron.style.transform = 'rotate(0deg)';
      if (handle) handle.title = 'Sembunyikan Menu Submenu';
    } else {
      sidebar.classList.remove('md:w-56', 'border-r');
      sidebar.classList.add('md:w-0', 'border-r-0', 'opacity-0', 'pointer-events-none');
      if (chevron) chevron.style.transform = 'rotate(180deg)';
      if (handle) handle.title = 'Tampilkan Menu Submenu';
    }

    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      if (typeof window.fitCurrentSlideToFrame === 'function') {
        window.fitCurrentSlideToFrame();
      }
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : window.gojekMap;
      if (mapRef && typeof mapRef.invalidateSize === 'function') {
        mapRef.invalidateSize();
      }
    }, 310);
  };

  // =========================================================================
  // PENUTUP SEMUA WORKSPACE SECTION (ANTI-TUMPANG TINDIH ANTAR MENU)
  // =========================================================================
  window.hideAllWorkspaceSections = function () {
    if (typeof window.closeCctvViewerModule === 'function') {
      window.closeCctvViewerModule();
    }
    if (typeof window.stopWorkforceSim === 'function') {
      window.stopWorkforceSim();
    }
    if (typeof window.resetSalesDetailViewState === 'function') {
      window.resetSalesDetailViewState();
    }
    if (typeof window.closeDepStockAssistantOverlay === 'function') {
      window.closeDepStockAssistantOverlay();
    }
    document.querySelectorAll('#appShell main > section').forEach(sec => {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    });
  };

  // =========================================================================
  // LAZY-LOADERS UNTUK MODUL TERPISAH
  // =========================================================================
  const studioShellLoader = async function () {
    if (!isCurrentUserAllowedForStudio()) {
      if (typeof showToast === 'function') showToast('Akses Q-MAPS Studio khusus NIK 20210005.', 'warning');
      return;
    }
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/qmaps-studio.js?v=202612270616');
    if (window.openQmapsStudioModule !== studioShellLoader && typeof window.openQmapsStudioModule === 'function') {
      window.openQmapsStudioModule();
    }
  };
  window.openQmapsStudioModule = studioShellLoader;

  window.openCustomerDatabase = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/cust-detail-inquiry.js?v=202612270616');
    if (typeof window.mountCustDetailInquiryView === 'function') {
      await window.mountCustDetailInquiryView();
    }
  };

  const operationalPlanShellLoader = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/operational-plan.js?v=202612270616');
    if (window.openOperationalPlan !== operationalPlanShellLoader && typeof window.openOperationalPlan === 'function') {
      window.openOperationalPlan();
    }
  };
  window.openOperationalPlan = operationalPlanShellLoader;

  const rerouteProjectShellLoader = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/reroute-project.js?v=202612270616');
    if (window.openRerouteProject !== rerouteProjectShellLoader && typeof window.openRerouteProject === 'function') {
      window.openRerouteProject();
    }
  };
  window.openRerouteProject = rerouteProjectShellLoader;

  window.openDepStockStatusView = async function () {
    window.hideAllWorkspaceSections();
    const subBtn = document.getElementById('qmapsSubMenuDepStockBtn');
    if (subBtn) subBtn.classList.add('bg-sky-100', 'text-[#0284C7]');
    await window.loadExternalScriptOnce('js/dep-stock-view.js?v=202612270616');
    if (typeof window.__mountDepStockStatusImpl === 'function') {
      await window.__mountDepStockStatusImpl();
    }
  };

  window.openProductMntView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/product-mnt-view.js?v=202612270616');
    if (typeof window.mountProductMntView === 'function') {
      await window.mountProductMntView();
    }
  };

  window.openStockReservationView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/stock-reservation-view.js?v=202612270616');
    if (typeof window.mountStockReservationView === 'function') {
      await window.mountStockReservationView();
    }
  };

  window.openDepStockWeeklyView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/dep-stock-weekly-view.js?v=202612270616');
    if (typeof window.mountDepStockWeeklyView === 'function') {
      await window.mountDepStockWeeklyView();
    }
  };

  window.openDepStockDailyView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/dep-stock-daily-view.js?v=202612270616');
    if (typeof window.mountDepStockDailyView === 'function') {
      await window.mountDepStockDailyView();
    }
  };

  window.openSalesDetailView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/program-detail-view.js?v=202612270616');
    if (typeof window.mountProgramDetailView === 'function') {
      await window.mountProgramDetailView();
    }
  };

  window.openSalesmanSalesDetailView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/sales-detail-view.js?v=202612270616');
    if (typeof window.openSalesmanSalesDetailView === 'function') {
      await window.openSalesmanSalesDetailView();
    }
  };

  window.openCmEcReportView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/cm-ec-report-view.js?v=202612270616');
    if (typeof window.mountCmEcReportView === 'function') {
      await window.mountCmEcReportView();
    }
  };

  window.openSummaryReportDbView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/summary-report-db.js?v=202612270616');
    if (typeof window.mountSummaryReportDbView === 'function') {
      await window.mountSummaryReportDbView();
    }
  };

  window.openWarehouseCctvSession = async function (forcedWh = '') {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/live-mess-cctv.js?v=202612270616');
    if (typeof window.openWarehouseCctvSession === 'function') {
      window.openWarehouseCctvSession(forcedWh);
    }
  };

  window.openWorkforceSimView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/workforce-sim-view.js?v=202612270616');
    if (typeof window.mountWorkforceSimView === 'function') {
      window.mountWorkforceSimView();
    }
  };

  window.openMyMenuItem = async function (name, rawUrl) {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/live-mess-cctv.js?v=202612270616');
    if (typeof window.openMyMenuItem === 'function') {
      window.openMyMenuItem(name, rawUrl);
    }
  };

  // =========================================================================
  // HELPER SIDEBAR, PROFILE MAP & TAB NAVIGATION
  // =========================================================================
  window.toggleAllSidebarTrees = function (expand) {
    window.playPortalWakeupSound();
    const panel = document.getElementById('leftSidebarSelectPanel');
    if (!panel) return;

    const rootSub = document.getElementById('rootPortalSubtree');
    const rootIcon = document.getElementById('rootPortalToggleIcon');
    if (rootSub) rootSub.classList.toggle('hidden', !expand);
    if (rootIcon) rootIcon.textContent = expand ? '−' : '+';

    panel.querySelectorAll('#rootPortalSubtree > li, .gnis-tree-root > li').forEach(li => {
      if (li.querySelector('#rootPortalSubtree')) return;
      const headerBar = li.querySelector(':scope > div');
      const subList = li.querySelector(':scope > ul');
      const iconEl = headerBar ? headerBar.querySelector('.gnis-pm-icon') : null;
      if (subList) subList.classList.toggle('hidden', !expand);
      if (headerBar && headerBar.classList.contains('gnis-tree-group-bar')) {
        headerBar.classList.toggle('is-expanded', expand);
      }
      if (iconEl) iconEl.textContent = expand ? '−' : '+';
    });
  };

  window.updateProfileLocationMap = function (latLngStr) {
    const fallbackCoord = (typeof state !== 'undefined' && state.lat != null && state.lng != null)
      ? `${state.lat}, ${state.lng}`
      : (localStorage.getItem('qmaps_last_gps') || '-3.410452, 114.672451');

    const raw = String(
      latLngStr ||
      document.getElementById('profLoginLocation')?.textContent ||
      fallbackCoord
    ).trim();

    const match = raw.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (!match) return;

    const coordText = `${match[1]}, ${match[2]}`;
    const badge = document.getElementById('profLocationCoordBadge');
    if (badge) badge.textContent = coordText;

    const frame = document.getElementById('profLocationMapFrame');
    if (frame) {
      const targetSrc = `https://maps.google.com/maps?q=${encodeURIComponent(match[1] + ',' + match[2])}&z=16&output=embed`;
      if (frame.getAttribute('src') !== targetSrc) {
        frame.setAttribute('src', targetSrc);
      }
    }
  };

  window.switchTab = function (tabName) {
    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-hidden');
      mainEl.classList.add('overflow-y-auto');
    }

    window.hideAllWorkspaceSections();

    ['utama', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (!el) return;
      const isActive = t === tabName;
      el.classList.toggle('hidden', !isActive);
      if (t === 'utama') {
        el.classList.toggle('flex', isActive);
      }
    });

    document.querySelectorAll('.nav-tab, .nav-tab-top').forEach(b => {
      const active = b.dataset.tab === tabName;
      b.classList.toggle('text-amber-300', active);
      b.classList.toggle('text-white/75', !active);
    });

    const titles = {
      utama: '[RMUM20101A] Sales-Portal > Live Map & Field Operation',
      profile: '[RMUM20104A] My Environment Information > Setting My Environment'
    };
    if (typeof setSafeText === 'function') {
      setSafeText('gnisBreadcrumbTitle', titles[tabName] || titles.utama);
    }

    if (tabName === 'utama') {
      if (typeof updateCustomerCounters === 'function') updateCustomerCounters();
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : window.gojekMap;
      if (mapRef) {
        setTimeout(() => {
          mapRef.invalidateSize();
          if (typeof renderOutletsOnMap === 'function') renderOutletsOnMap(false);
          if (typeof renderSrPointsOnMap === 'function') renderSrPointsOnMap();
        }, 120);
      }
    } else if (tabName === 'profile') {
      if (typeof loadAndRenderOrgChart === 'function') loadAndRenderOrgChart();
      setTimeout(() => {
        if (typeof window.updateProfileLocationMap === 'function') window.updateProfileLocationMap();
      }, 150);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  let isMounted = false;

  window.mountQmapsDashboardShell = function () {
    if (isMounted) return;
    isMounted = true;

    initPortalHoloAudio();
    ensurePortalSparkCanvas();
    bindGlobalMenuClickSound();
    bindTabVisibilityGuard();

    const mountRoot = document.getElementById('dashboardMountRoot') || document.body;
    mountRoot.insertAdjacentHTML('beforeend', DASHBOARD_HTML);

    installLightweightFlowHooks();
    window.syncSystemArchMenuVisibility();
    window.applyQmapsLiveMenuConfig();

    setTimeout(releaseStuckBootOverlay, 350);
    setTimeout(releaseStuckBootOverlay, 2400);

    document.querySelectorAll('.nav-tab, .nav-tab-top').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('openProfileCameraTabBtn')?.addEventListener('click', () => {
      if (typeof openProfileCameraModal === 'function') openProfileCameraModal();
    });

    const syncBtnEl = document.getElementById('syncBtn');
    const refreshMenuEl = document.getElementById('refreshOptionMenu');
    syncBtnEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      refreshMenuEl?.classList.toggle('hidden');
    });
    document.getElementById('optRefreshOnlyBtn')?.addEventListener('click', () => {
      refreshMenuEl?.classList.add('hidden');
      if (typeof manualSyncAll === 'function') manualSyncAll();
    });
    document.getElementById('optHardResetBtn')?.addEventListener('click', () => {
      refreshMenuEl?.classList.add('hidden');
      if (typeof hardReloadApp === 'function') hardReloadApp();
    });

    document.getElementById('locateGpsBtn')?.addEventListener('click', () => {
      state.selectedTargetOutletId = null;
      state.hasAutoZoomedToNearest = false;
      if (typeof startLiveGpsTracking === 'function') startLiveGpsTracking(true);
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : window.gojekMap;
      if (state.lat !== null && state.lng !== null && mapRef) {
        mapRef.flyTo([state.lat, state.lng], 19, { animate: true, duration: 0.8 });
      }
      if (typeof showToast === 'function') showToast('Memperbarui titik GPS real-time Anda...', 'info');
    });

    document.getElementById('customZoomInBtn')?.addEventListener('click', () => {
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : window.gojekMap;
      if (mapRef) mapRef.zoomIn();
    });
    document.getElementById('customZoomOutBtn')?.addEventListener('click', () => {
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : window.gojekMap;
      if (mapRef) mapRef.zoomOut();
    });

    document.getElementById('toggleFullscreenMapBtn')?.addEventListener('click', () => {
      const mapBox = document.getElementById('mapContainerBox');
      if (!mapBox) return;
      const isFs = mapBox.classList.toggle('fixed');
      mapBox.classList.toggle('inset-0', isFs);
      mapBox.classList.toggle('z-[9990]', isFs);
      mapBox.classList.toggle('w-screen', isFs);
      mapBox.classList.toggle('h-screen', isFs);
      const mapRef = (typeof gojekMap !== 'undefined' && gojekMap) ? gojekMap : window.gojekMap;
      if (mapRef) setTimeout(() => mapRef.invalidateSize(), 120);
    });

    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      localStorage.removeItem('qmaps_logged_user');
      localStorage.removeItem('qmaps_session_token');
      state.currentUser = null;
      document.getElementById('appShell')?.classList.add('hidden');
      document.getElementById('loginScreen')?.classList.remove('hidden');
      if (typeof showToast === 'function') showToast('Anda telah keluar dari sesi.', 'info');
    });

    if (typeof setAppThemeMode === 'function') setAppThemeMode(localStorage.getItem('qmaps_theme_mode') || 'light');
    if (typeof setAppThemeColor === 'function') setAppThemeColor(localStorage.getItem('qmaps_theme_color') || 'blue');
    if (typeof setAppScreenScale === 'function') setAppScreenScale(localStorage.getItem('qmaps_screen_scale') || '100');

    setTimeout(() => {
      if (typeof window.loadExternalScriptOnce === 'function') {
        window.loadExternalScriptOnce('js/qmaps-portal-assistant.js?v=202612270616');
      }
    }, 4000);
  };
})();