// =========================================================================
// QMAPS MODULE: DASHBOARD SHELL & CORE WORKSPACE (LAZY-LOADED AFTER LOGIN)
// File: qmaps/js/dashboard-shell.js
// =========================================================================
(function () {
  window.__QMAPS_DASHBOARD_SHELL_LOADED__ = true;

  // =========================================================================
  // 0. GLOBAL AUDIO ENGINE: WAKEUP.MP3 PADA SETIAP MENU & TOMBOL YANG DIKLIK
  // =========================================================================
  function ensurePortalWakeupAudioEl() {
    let el = document.getElementById('srWakeupSfx');
    if (!el) {
      document.body.insertAdjacentHTML('beforeend', `
        <audio id="srWakeupSfx" preload="auto">
          <source src="wakeup.mp3" type="audio/mpeg">
          <source src="/wakeup.mp3" type="audio/mpeg">
          <source src="qmaps/wakeup.mp3" type="audio/mpeg">
          <source src="wakeup.wav" type="audio/wav">
          <source src="wakeup.ogg" type="audio/ogg">
        </audio>
      `);
      el = document.getElementById('srWakeupSfx');
    }
    return el;
  }

  function playPortalWakeupSynthFallback() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const notes = [
        { freq: 523.25, start: 0.00, dur: 0.24, peak: 0.13 },
        { freq: 659.25, start: 0.07, dur: 0.26, peak: 0.14 },
        { freq: 783.99, start: 0.14, dur: 0.30, peak: 0.15 },
        { freq: 1046.50, start: 0.21, dur: 0.52, peak: 0.18 }
      ];
      notes.forEach(n => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    } catch (_) {}
  }

  window.playPortalWakeupSound = function (force = false) {
    const now = Date.now();
    const lastTs = window.__QMAPS_LAST_WAKEUP_TS__ || 0;
    if (!force && now - lastTs < 110) return;
    window.__QMAPS_LAST_WAKEUP_TS__ = now;

    const audioEl = ensurePortalWakeupAudioEl();
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.volume = 0.85;
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => playPortalWakeupSynthFallback());
        }
        return;
      } catch (_) {}
    }
    playPortalWakeupSynthFallback();
  };

  if (typeof window.playOrgWakeupSound !== 'function') {
    window.playOrgWakeupSound = window.playPortalWakeupSound;
  }

  function bindGlobalMenuClickSound() {
    if (window.__QMAPS_PORTAL_MENU_AUDIO_BOUND__) return;
    window.__QMAPS_PORTAL_MENU_AUDIO_BOUND__ = true;

    document.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      const clickable = target.closest(
        'button, a, [role="button"], .gnis-tree-node, .gnis-tree-group-bar, .gnis-vertical-strip, [data-sidebar-leaf], [data-tab], [onclick]'
      );
      if (!clickable || clickable.disabled) return;

      if (clickable.closest('#appShell, #orgEditModal, #specNodeConfigModal')) {
        window.playPortalWakeupSound();
      }
    }, true);
  }

  // Pengaman anti-stag: pastikan layar boot loader otomatis menutup setelah dashboard siap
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
                  <li id="sidebarSystemArchItem" class="hidden">
                    <button type="button" data-sidebar-leaf="system-arch" onclick="selectSidebarLeaf(this); openSystemArchitectureModule()" class="gnis-tree-node w-full text-left">
                      <span class="gnis-doc-icon">◈</span>
                      <span class="truncate">System Architecture</span>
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
              <div class="gnis-section-title mb-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span><span>ST.Info</span></div>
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
            <div class="pt-2">
              <button id="logoutBtn" type="button" class="w-full sm:w-auto px-6 py-2.5 rounded-xs bg-[#E06666] hover:bg-rose-600 text-white font-extrabold text-xs tracking-wider flex items-center justify-center gap-2 shadow transition cursor-pointer">
                <span>SIGN-OUT SYSTEM</span>
              </button>
            </div>
          </section>

          <!-- TAB: SYSTEM ARCHITECTURE (KHUSUS NIK 20210005) -->
          <section id="tab-system-arch" class="hidden flex-1 flex-col min-w-0 min-h-0 p-2.5 sm:p-3 gap-2 bg-[#F1F5F9]">
            <div class="border border-slate-300 bg-white rounded-xs overflow-hidden flex-1 flex flex-col min-h-[600px]">
              <!-- Header + Kontrol Zoom -->
              <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#F8FAFC] border-b border-slate-300 shrink-0">
                <div class="flex items-center gap-2 text-[12px] font-extrabold text-[#1E3A5F]">
                  <span class="w-4 h-4 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[10px]">◈</span>
                  <span>System Architecture &amp; Live Flow Graph</span>
                  <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9.5px] font-bold">NIK 20210005 ONLY</span>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <div class="inline-flex items-center border border-slate-300 rounded-xs overflow-hidden bg-white">
                    <button type="button" onclick="window.stepQmapsSpecZoom(-0.15)" class="px-2 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer">−</button>
                    <span id="specZoomLabel" class="px-2 py-1 text-[10px] font-mono font-bold text-slate-700 border-x border-slate-200">100%</span>
                    <button type="button" onclick="window.stepQmapsSpecZoom(0.15)" class="px-2 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer">+</button>
                  </div>
                  <div class="inline-flex border border-slate-300 rounded-xs overflow-hidden">
                    <button type="button" id="specBtnList" onclick="window.toggleQmapsSpecMode('list')" class="px-2.5 py-1 text-[10.5px] font-bold bg-white text-slate-600 hover:bg-slate-50 cursor-pointer">☰ Audit List</button>
                    <button type="button" id="specBtnGraph" onclick="window.toggleQmapsSpecMode('graph')" class="px-2.5 py-1 text-[10.5px] font-bold bg-sky-100 text-sky-800 border-l border-slate-300 cursor-pointer">◈ Graph view</button>
                  </div>
                  <button type="button" onclick="window.resetQmapsSpecGraph()" class="px-2.5 py-1 text-[10.5px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xs cursor-pointer">↺ Reset &amp; Rescan</button>
                </div>
              </div>

              <!-- Legend Status Beban & Kebutuhan -->
              <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-white border-b border-slate-200 text-[10.5px] text-slate-600 shrink-0">
                <div class="flex flex-wrap items-center gap-3">
                  <span class="font-bold text-slate-700">Beban:</span>
                  <span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-300 font-bold text-[9.5px]">BERAT</span>
                  <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[9.5px]">SEDANG</span>
                  <span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-300 font-bold text-[9.5px]">RINGAN</span>
                  <span class="text-slate-300">|</span>
                  <span class="font-bold text-slate-700">Status:</span>
                  <span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-300 font-bold text-[9.5px]">PERLU</span>
                  <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300 font-bold text-[9.5px]">OPSIONAL</span>
                  <span class="px-1.5 py-0.5 rounded bg-rose-600 text-white font-bold text-[9.5px]">CEK / HAPUS</span>
                  <span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-400 font-bold text-[9.5px]">OFF</span>
                </div>
                <span id="specSummaryStats" class="text-[10px] font-mono font-bold text-slate-600">Klik node menu untuk ON/OFF • Geser untuk atur posisi</span>
              </div>

              <!-- Canvas Graph View (Scrollable 1:1 Skala Besar) -->
              <div id="qmapsSpecGraphWrap" class="relative flex-1 w-full bg-[#f8fafc] overflow-auto">
                <svg id="qmapsSpecSvg" width="1680" height="900" class="block select-none">
                  <defs>
                    <marker id="specArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
                    </marker>
                    <marker id="specArrowActive" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7" />
                    </marker>
                  </defs>
                  <g id="qmapsSpecStageHeaders"></g>
                  <g id="qmapsSpecEdges"></g>
                  <g id="qmapsSpecNodes"></g>
                </svg>
              </div>

              <!-- Audit List View -->
              <div id="qmapsSpecListWrap" class="hidden flex-1 p-3 bg-white overflow-auto">
                <table class="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr class="bg-slate-100 text-[#1E3A5F] text-left">
                      <th class="px-2.5 py-2 border border-slate-300">Komponen / File</th>
                      <th class="px-2.5 py-2 border border-slate-300">Kategori</th>
                      <th class="px-2.5 py-2 border border-slate-300">Beban</th>
                      <th class="px-2.5 py-2 border border-slate-300">Rekomendasi</th>
                      <th class="px-2.5 py-2 border border-slate-300">Relasi Keluar</th>
                    </tr>
                  </thead>
                  <tbody id="qmapsSpecListBody"></tbody>
                </table>
              </div>

              <!-- LIVE CONFIG MODAL (MUNCUL SAAT NODE DIKLIK) -->
              <div id="specNodeConfigModal" class="hidden fixed inset-0 z-[1500] bg-slate-950/45 flex items-center justify-center p-4">
                <div class="w-full max-w-[360px] bg-white border border-slate-300 rounded-md shadow-2xl overflow-hidden text-slate-800 font-sans">
                  <div class="px-3.5 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between">
                    <div class="min-w-0">
                      <div id="cfgNodeTitle" class="text-[12px] font-extrabold truncate">Node Config</div>
                      <div id="cfgNodeSub" class="text-[9.5px] text-sky-200 truncate">-</div>
                    </div>
                    <button type="button" onclick="window.closeSpecNodeConfig()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-xs font-bold cursor-pointer">✕</button>
                  </div>

                  <div class="p-3.5 space-y-3 text-[11px]">
                    <div class="flex items-center justify-between bg-slate-50 border border-slate-200 rounded p-2">
                      <span class="font-bold text-slate-600">Status Beban / Audit</span>
                      <div class="flex items-center gap-1.5">
                        <span id="cfgNodeWeight" class="px-1.5 py-0.5 rounded text-[9.5px] font-extrabold">-</span>
                        <span id="cfgNodeAuditStatus" class="px-1.5 py-0.5 rounded text-[9.5px] font-extrabold">-</span>
                      </div>
                    </div>

                    <div id="cfgMenuControlArea" class="space-y-3">
                      <div class="flex items-center justify-between border border-slate-200 rounded p-2.5">
                        <div>
                          <div class="font-extrabold text-slate-800">Tampilkan Menu di Sidebar</div>
                          <div class="text-[9.5px] text-slate-500">Matikan (OFF) untuk menyembunyikan menu</div>
                        </div>
                        <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input id="cfgMenuEnabledToggle" type="checkbox" class="sr-only peer" />
                          <div class="w-10 h-5 bg-rose-400 peer-checked:bg-emerald-500 rounded-full relative transition">
                            <span class="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition peer-checked:translate-x-5"></span>
                          </div>
                        </label>
                      </div>

                      <div>
                        <label class="block font-bold text-slate-700 mb-1">Custom Label Menu (Opsional)</label>
                        <input id="cfgMenuCustomLabel" type="text" placeholder="Biarkan kosong untuk nama asli" class="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px] focus:outline-none focus:border-sky-500" />
                      </div>
                    </div>

                    <div id="cfgNonMenuNotice" class="hidden p-2.5 rounded bg-amber-50 border border-amber-200 text-[10.5px] text-amber-800">
                      Node ini adalah komponen sistem/API (bukan leaf menu sidebar). Gunakan tombol ON/OFF pada node bertipe <strong>Menu / Module</strong>.
                    </div>

                    <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                      <button type="button" onclick="window.closeSpecNodeConfig()" class="px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10.5px] cursor-pointer">Batal</button>
                      <button type="button" id="cfgSaveBtn" onclick="window.saveSpecNodeConfig()" class="px-4 py-1.5 rounded bg-[#2B547E] hover:bg-[#1E3A5F] text-white font-extrabold text-[10.5px] cursor-pointer">💾 Simpan Config</button>
                    </div>
                  </div>
                </div>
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
  // SYSTEM ARCHITECTURE & AUDIT GRAPH + LIVE MENU CONFIG (KHUSUS NIK 20210005)
  // =========================================================================
  const SPEC_ALLOWED_NIK = '20210005';
  const SPEC_STORAGE_KEY = 'qmaps_auto_flow_graph_v2';
  const SPEC_MENU_CONFIG_KEY = 'qmaps_live_menu_config_v1';
  const SPEC_MENU_CONFIG_API_URL = window.QMAPS_MENU_CONFIG_API_URL || '';

  const SPEC_TYPE_META = {
    entry:   { color: '#0ea5e9', label: 'Entry / Boot',    col: 0, header: '1. ENTRY & BOOT' },
    auth:    { color: '#f59e0b', label: 'Auth & Security', col: 1, header: '2. AUTH & BIOMETRIC' },
    backend: { color: '#10b981', label: 'Backend / Data',  col: 2, header: '3. BACKEND & DATA' },
    core:    { color: '#6366f1', label: 'Core Shell',      col: 3, header: '4. CORE SHELL' },
    module:  { color: '#475569', label: 'Menu / Module',   col: 4, header: '5. MENU & MODULES' }
  };

  let specNodes = [];
  let specEdges = [];
  let specDragging = null;
  let specDragMoved = false;
  let specActiveNodeId = null;
  let specEditingNode = null;
  let specZoom = 1;
  let specListenersBound = false;
  let specHooksInstalled = false;

  function loadLiveMenuConfig() {
    try {
      const raw = localStorage.getItem(SPEC_MENU_CONFIG_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (_) {}
    return {};
  }

  function saveLiveMenuConfigLocal(cfg) {
    try {
      localStorage.setItem(SPEC_MENU_CONFIG_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  async function syncLiveMenuConfigToApi(cfg) {
    if (!SPEC_MENU_CONFIG_API_URL) return { synced: false };
    try {
      const resp = await fetch(SPEC_MENU_CONFIG_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_menu_config',
          updatedBy: (window.state && window.state.currentUser && window.state.currentUser.nik) || '',
          updatedAt: new Date().toISOString(),
          config: cfg
        })
      });
      return { synced: resp.ok };
    } catch (_) {
      return { synced: false };
    }
  }

  window.applyQmapsLiveMenuConfig = function () {
    const cfg = loadLiveMenuConfig();
    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const leafKey = btn.getAttribute('data-sidebar-leaf') || '';
      if (!leafKey || leafKey === 'system-arch') return;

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

  window.openSpecNodeConfig = function (node) {
    if (!node) return;
    specEditingNode = node;

    const modal = document.getElementById('specNodeConfigModal');
    const titleEl = document.getElementById('cfgNodeTitle');
    const subEl = document.getElementById('cfgNodeSub');
    const weightEl = document.getElementById('cfgNodeWeight');
    const statusEl = document.getElementById('cfgNodeAuditStatus');
    const menuArea = document.getElementById('cfgMenuControlArea');
    const nonMenu = document.getElementById('cfgNonMenuNotice');
    const saveBtn = document.getElementById('cfgSaveBtn');
    const toggle = document.getElementById('cfgMenuEnabledToggle');
    const labelInput = document.getElementById('cfgMenuCustomLabel');

    const a = node.audit || evaluateNodeAudit(node);
    const isMenuNode = String(node.id || '').startsWith('menu_');
    const cfg = loadLiveMenuConfig();
    const cur = cfg[node.id] || { enabled: true, customLabel: '' };

    if (titleEl) titleEl.textContent = node.title || node.id;
    if (subEl) subEl.textContent = node.sub || node.type;
    if (weightEl) { weightEl.textContent = a.weight; weightEl.style.background = a.wBg; weightEl.style.color = a.wColor; }
    if (statusEl) {
      const isOff = isMenuNode && cur.enabled === false;
      statusEl.textContent = isOff ? 'OFF' : a.status;
      statusEl.style.background = isOff ? '#ffe4e6' : a.sBg;
      statusEl.style.color = isOff ? '#be123c' : a.sColor;
    }

    if (menuArea) menuArea.classList.toggle('hidden', !isMenuNode);
    if (nonMenu) nonMenu.classList.toggle('hidden', isMenuNode);
    if (saveBtn) saveBtn.classList.toggle('hidden', !isMenuNode);

    if (isMenuNode) {
      if (toggle) toggle.checked = cur.enabled !== false;
      if (labelInput) labelInput.value = cur.customLabel || '';
    }

    modal?.classList.remove('hidden');
  };

  window.closeSpecNodeConfig = function () {
    specEditingNode = null;
    document.getElementById('specNodeConfigModal')?.classList.add('hidden');
  };

  window.saveSpecNodeConfig = async function () {
    if (!specEditingNode) return;
    const toggle = document.getElementById('cfgMenuEnabledToggle');
    const labelInput = document.getElementById('cfgMenuCustomLabel');
    const cfg = loadLiveMenuConfig();

    cfg[specEditingNode.id] = {
      enabled: Boolean(toggle?.checked),
      customLabel: (labelInput?.value || '').trim(),
      updatedAt: Date.now()
    };

    saveLiveMenuConfigLocal(cfg);
    window.applyQmapsLiveMenuConfig();

    const apiRes = await syncLiveMenuConfigToApi(cfg);
    if (typeof showToast === 'function') {
      showToast(
        apiRes.synced
          ? `Menu "${specEditingNode.title}" disimpan ke Local & API.`
          : `Menu "${specEditingNode.title}" disimpan ke localStorage.`,
        'success'
      );
    }

    window.closeSpecNodeConfig();
    rebuildAndRenderSpecGraph();
  };

  function isCurrentUserAllowedForArch() {
    const nik = String((window.state && window.state.currentUser && window.state.currentUser.nik) || '').trim();
    if (nik) return nik === SPEC_ALLOWED_NIK;
    try {
      const saved = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null');
      return String((saved && saved.nik) || '').trim() === SPEC_ALLOWED_NIK;
    } catch (_) {
      return false;
    }
  }

  window.syncSystemArchMenuVisibility = function () {
    const li = document.getElementById('sidebarSystemArchItem');
    if (li) li.classList.toggle('hidden', !isCurrentUserAllowedForArch());
  };

  window.openSystemArchitectureModule = function () {
    if (!isCurrentUserAllowedForArch()) {
      if (typeof showToast === 'function') showToast('Akses System Architecture khusus NIK 20210005.', 'warning');
      return;
    }
    window.hideAllWorkspaceSections();
    const sec = document.getElementById('tab-system-arch');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }
    if (typeof setSafeText === 'function') {
      setSafeText('gnisBreadcrumbTitle', '[SYS-ARCH] System Manager > System Architecture & Audit Graph');
    }
    bindQmapsSpecGraphListeners();
    scanLiveQmapsSystemFlow();
    rebuildAndRenderSpecGraph();
  };

  window.stepQmapsSpecZoom = function (delta) {
    specZoom = Math.min(1.8, Math.max(0.55, Number((specZoom + delta).toFixed(2))));
    const lbl = document.getElementById('specZoomLabel');
    if (lbl) lbl.textContent = `${Math.round(specZoom * 100)}%`;
    applySpecSvgScale();
  };

  function applySpecSvgScale() {
    const svg = document.getElementById('qmapsSpecSvg');
    if (!svg) return;
    const vb = (svg.getAttribute('viewBox') || '0 0 1680 900').split(/\s+/).map(Number);
    svg.setAttribute('width', Math.round((vb[2] || 1680) * specZoom));
    svg.setAttribute('height', Math.round((vb[3] || 900) * specZoom));
  }

  function loadCapturedFlowStore() {
    try {
      const raw = localStorage.getItem(SPEC_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return { nodes: {}, edges: {}, hits: {} };
  }

  function saveCapturedFlowStore(store) {
    try { localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
  }

  function registerFlowNode(id, title, sub, type) {
    const store = loadCapturedFlowStore();
    const prev = store.nodes[id];
    store.nodes[id] = {
      id,
      title: title || (prev && prev.title) || id,
      sub: sub || (prev && prev.sub) || '',
      type: type || (prev && prev.type) || 'module',
      updatedAt: Date.now()
    };
    store.hits[id] = (store.hits[id] || 0) + 1;
    saveCapturedFlowStore(store);
  }

  function registerFlowEdge(from, to, label = '') {
    if (!from || !to || from === to) return;
    const store = loadCapturedFlowStore();
    const key = `${from}__${to}`;
    store.edges[key] = { from, to, label: label || (store.edges[key] && store.edges[key].label) || '' };
    saveCapturedFlowStore(store);
  }

  function canonicalScriptNodeId(fileName) {
    const f = String(fileName || '').toLowerCase();
    if (f === 'boot-cinematic.js') return 'boot_cine';
    if (f === 'dashboard-shell.js') return 'dash_shell';
    return 'js_' + f.replace(/[^a-zA-Z0-9_]/g, '_');
  }

  function classifyScriptType(fileName) {
    const f = fileName.toLowerCase();
    if (f.includes('boot') || f.includes('index')) return 'entry';
    if (f.includes('face') || f.includes('auth') || f.includes('perm')) return 'auth';
    if (f.includes('dashboard-shell') || f.includes('gps-tracker') || f.includes('assistant')) return 'core';
    return 'module';
  }

  function evaluateNodeAudit(node) {
    const key = `${node.id} ${node.title}`.toLowerCase();

    let sizeKb = null;
    try {
      const entries = performance.getEntriesByType('resource') || [];
      const match = entries.find(e => e.name && node.title && e.name.toLowerCase().includes(node.title.toLowerCase()));
      if (match && match.transferSize > 0) sizeKb = Math.round(match.transferSize / 1024);
    } catch (_) {}

    const isUnknownHash = /^js_v[a-f0-9]{16,}/i.test(node.id) || /^[a-f0-9]{16,}$/i.test(node.title);
    if (isUnknownHash) {
      return { weight: 'RINGAN', wColor: '#059669', wBg: '#d1fae5', status: 'CEK / HAPUS', sColor: '#ffffff', sBg: '#e11d48', note: 'Script eksternal/acak' };
    }
    if (key.includes('sheet') && node.title === 'GSheet: Sheet') {
      return { weight: 'RINGAN', wColor: '#059669', wBg: '#d1fae5', status: 'CEK / HAPUS', sColor: '#ffffff', sBg: '#e11d48', note: 'Parameter sheet generic' };
    }
    if (key.includes('face-auth') || key.includes('live-map') || key.includes('workforce') || key.includes('cctv') || key.includes('spatial-gis')) {
      return { weight: sizeKb ? `BERAT (${sizeKb}KB)` : 'BERAT', wColor: '#be123c', wBg: '#ffe4e6', status: key.includes('workforce') || key.includes('cctv') ? 'OPSIONAL' : 'PERLU', sColor: key.includes('workforce') || key.includes('cctv') ? '#334155' : '#0369a1', sBg: key.includes('workforce') || key.includes('cctv') ? '#e2e8f0' : '#e0f2fe', note: 'Kamera/Peta/Video' };
    }
    if (key.includes('boot-cinematic') || key.includes('org-system') || key.includes('assistant') || key.includes('customers') || key.includes('distribution')) {
      return { weight: sizeKb ? `SEDANG (${sizeKb}KB)` : 'SEDANG', wColor: '#92400e', wBg: '#fef3c7', status: key.includes('assistant') ? 'OPSIONAL' : 'PERLU', sColor: key.includes('assistant') ? '#334155' : '#0369a1', sBg: key.includes('assistant') ? '#e2e8f0' : '#e0f2fe', note: 'Animasi/Data besar' };
    }
    if (node.type === 'module' && key.includes('menu_')) {
      return { weight: 'RINGAN', wColor: '#059669', wBg: '#d1fae5', status: 'PERLU', sColor: '#0369a1', sBg: '#e0f2fe', note: 'Menu aktif' };
    }
    return { weight: sizeKb ? `RINGAN (${sizeKb}KB)` : 'RINGAN', wColor: '#059669', wBg: '#d1fae5', status: 'PERLU', sColor: '#0369a1', sBg: '#e0f2fe', note: 'Inti sistem' };
  }

  function normalizeApiEndpoint(urlStr) {
    try {
      const u = new URL(urlStr, window.location.href);
      if (u.hostname.includes('docs.google.com') && u.pathname.includes('/spreadsheets/')) {
        const sheet = u.searchParams.get('sheet');
        if (!sheet) return null;
        return { id: `api_sheet_${sheet}`, title: `GSheet: ${sheet}`, sub: 'Google Visualization JSON', type: 'backend' };
      }
      if (u.hostname.includes('script.google.com')) {
        return { id: 'api_gas', title: 'Apps Script API', sub: u.hostname, type: 'backend' };
      }
      if (u.pathname.startsWith('/api/')) {
        const cleanPath = u.pathname.replace(/\/+$/, '');
        return { id: `api_${cleanPath.replace(/[^a-zA-Z0-9]/g, '_')}`, title: cleanPath, sub: u.hostname, type: 'backend' };
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  function installQmapsFlowHooks() {
    if (specHooksInstalled) return;
    specHooksInstalled = true;

    if (typeof window.loadExternalScriptOnce === 'function' && !window.loadExternalScriptOnce.__qmapsHooked) {
      const origLoad = window.loadExternalScriptOnce;
      const wrappedLoad = function (src) {
        try {
          const clean = String(src || '').split('?')[0].split('/').pop();
          if (clean && clean.endsWith('.js')) {
            const nid = canonicalScriptNodeId(clean);
            const ntype = classifyScriptType(clean);
            registerFlowNode(nid, clean, 'Lazy-loaded JS module', ntype);
            if (ntype === 'module') registerFlowEdge('dash_shell', nid, 'load');
            else if (ntype === 'auth') registerFlowEdge('nik_check', nid, 'load');
            else if (ntype === 'core' && nid !== 'dash_shell') registerFlowEdge('index_html', nid, 'init');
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
          const meta = normalizeApiEndpoint(url);
          if (meta) {
            registerFlowNode(meta.id, meta.title, `${method} • ${meta.sub}`, 'backend');
            const caller = document.getElementById('appShell')?.classList.contains('hidden') ? 'auth_flow' : 'dash_shell';
            registerFlowEdge(caller, meta.id, method);
          }
        } catch (_) {}
        return origFetch.apply(this, arguments);
      };
      wrappedFetch.__qmapsHooked = true;
      window.fetch = wrappedFetch;
    }
  }

  function scanLiveQmapsSystemFlow() {
    registerFlowNode('index_html', 'index.html', 'Entry & Auto-Fullscreen', 'entry');
    if (document.getElementById('qmapsPermGate') || typeof window.startQmapsInitialBootLoader === 'function') {
      registerFlowNode('boot_cine', 'boot-cinematic.js', 'Intro • Audio • Verify Bar', 'entry');
      registerFlowEdge('index_html', 'boot_cine', 'boot');
    }
    if (document.getElementById('loginForm')) {
      registerFlowNode('nik_check', 'NIK Validation', 'Input • Status • Voice Error', 'auth');
      registerFlowNode('auth_flow', 'Biometric Auth', 'Face Match / Enrollment', 'auth');
      registerFlowEdge('index_html', 'nik_check', 'login');
      registerFlowEdge('nik_check', 'auth_flow', 'valid');
      registerFlowEdge('auth_flow', 'dash_shell', 'granted');
    }
    if (document.getElementById('appShell')) {
      registerFlowNode('dash_shell', 'dashboard-shell.js', 'Sidebar • Tabs • Audio UI', 'core');
      registerFlowEdge('index_html', 'dash_shell', 'mount');
    }

    const qKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('qmaps_') && !k.startsWith('qmaps_auto_flow_graph')) qKeys.push(k);
    }
    if (qKeys.length > 0) {
      registerFlowNode('local_store', 'localStorage', `${qKeys.length} keys aktif`, 'backend');
      registerFlowEdge('local_store', 'dash_shell', 'restore');
    }

    document.querySelectorAll('script[src]').forEach(s => {
      const src = s.getAttribute('src') || '';
      if (!src.includes('js/')) return;
      const clean = src.split('?')[0].split('/').pop();
      const nid = canonicalScriptNodeId(clean);
      const ntype = classifyScriptType(clean);
      registerFlowNode(nid, clean, 'Active DOM script', ntype);
      if (ntype === 'module') registerFlowEdge('dash_shell', nid, 'script');
    });

    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const leafKey = btn.getAttribute('data-sidebar-leaf') || '';
      if (!leafKey || leafKey === 'system-arch') return;
      const textSpan = btn.querySelector('span:last-child');
      const label = ((textSpan && textSpan.dataset.origLabel) || btn.innerText || btn.textContent || leafKey).replace(/[≡📹🎮◈]/g, '').trim();
      const onclick = btn.getAttribute('onclick') || '';
      const fnMatch = onclick.match(/([a-zA-Z0-9_]+)\s*\(/);
      const fnName = fnMatch ? fnMatch[1] : 'menuAction';
      const nid = `menu_${leafKey.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      registerFlowNode(nid, label, `${fnName}()`, 'module');
      registerFlowEdge('dash_shell', nid, 'menu');
    });
  }

  function buildAutoLayoutGraph() {
    const store = loadCapturedFlowStore();
    const allNodes = Object.values(store.nodes);
    const cols = [[], [], [], [], []];

    allNodes.forEach(n => {
      const meta = SPEC_TYPE_META[n.type] || SPEC_TYPE_META.module;
      cols[meta.col].push(n);
    });

    const colX = [170, 500, 830, 1160, 1490];
    const rowGap = 112;
    const maxItems = Math.max(1, ...cols.map(c => c.length));
    const totalHeight = Math.max(760, 130 + maxItems * rowGap);
    const totalWidth = 1680;

    const layoutNodes = [];
    cols.forEach((group, ci) => {
      const count = group.length;
      const usableH = totalHeight - 130;
      const startY = count > 1 ? 105 + ((usableH - rowGap * (count - 1)) / 2) : totalHeight / 2;
      group.forEach((n, idx) => {
        layoutNodes.push({
          ...n,
          x: colX[ci],
          y: Math.round(startY + idx * rowGap),
          audit: evaluateNodeAudit(n)
        });
      });
    });

    const validIds = new Set(layoutNodes.map(n => n.id));
    const layoutEdges = Object.values(store.edges).filter(e => validIds.has(e.from) && validIds.has(e.to));

    return { nodes: layoutNodes, edges: layoutEdges, totalWidth, totalHeight };
  }

  function rebuildAndRenderSpecGraph() {
    const built = buildAutoLayoutGraph();
    specNodes = built.nodes;
    specEdges = built.edges;
    const svg = document.getElementById('qmapsSpecSvg');
    if (svg) {
      svg.setAttribute('viewBox', `0 0 ${built.totalWidth} ${built.totalHeight}`);
      applySpecSvgScale();
    }
    renderQmapsSpecGraph(built.totalWidth, built.totalHeight);
  }

  function getSpecNode(id) {
    return specNodes.find(n => n.id === id);
  }

  function renderQmapsSpecGraph(totalWidth = 1680, totalHeight = 900) {
    const headersG = document.getElementById('qmapsSpecStageHeaders');
    const edgesG = document.getElementById('qmapsSpecEdges');
    const nodesG = document.getElementById('qmapsSpecNodes');
    const svg = document.getElementById('qmapsSpecSvg');
    if (!edgesG || !nodesG || !svg) return;

    if (headersG) {
      const colX = [170, 500, 830, 1160, 1490];
      const divX = [335, 665, 995, 1325];
      headersG.innerHTML =
        Object.values(SPEC_TYPE_META).map((m, i) =>
          `<text x="${colX[i]}" y="38" text-anchor="middle" font-size="13" font-weight="800" fill="${m.color}" letter-spacing="1.2">${m.header}</text>`
        ).join('') +
        divX.map(x =>
          `<line x1="${x}" y1="52" x2="${x}" y2="${totalHeight - 20}" stroke="#cbd5e1" stroke-dasharray="5 5" />`
        ).join('');
    }

    edgesG.innerHTML = '';
    nodesG.innerHTML = '';

    const hw = 134;
    const hh = 43;
    const menuCfg = loadLiveMenuConfig();

    specEdges.forEach(e => {
      const a = getSpecNode(e.from);
      const b = getSpecNode(e.to);
      if (!a || !b) return;

      const isActive = specActiveNodeId && (e.from === specActiveNodeId || e.to === specActiveNodeId);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const useHorizontal = Math.abs(dx) >= Math.abs(dy);

      const x1 = useHorizontal ? a.x + Math.sign(dx) * hw : a.x;
      const y1 = useHorizontal ? a.y : a.y + Math.sign(dy) * hh;
      const x2 = useHorizontal ? b.x - Math.sign(dx) * (hw + 6) : b.x;
      const y2 = useHorizontal ? b.y : b.y - Math.sign(dy) * (hh + 6);

      const cx1 = useHorizontal ? x1 + (x2 - x1) * 0.45 : x1;
      const cy1 = useHorizontal ? y1 : y1 + (y2 - y1) * 0.45;
      const cx2 = useHorizontal ? x2 - (x2 - x1) * 0.45 : x2;
      const cy2 = useHorizontal ? y2 : y2 - (y2 - y1) * 0.45;

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', isActive ? '#0284c7' : '#94a3b8');
      path.setAttribute('stroke-width', isActive ? '2.8' : '1.4');
      path.setAttribute('opacity', specActiveNodeId && !isActive ? '0.14' : '0.88');
      path.setAttribute('marker-end', isActive ? 'url(#specArrowActive)' : 'url(#specArrow)');
      edgesG.appendChild(path);
    });

    let heavyCount = 0;
    let checkCount = 0;
    let offCount = 0;

    specNodes.forEach(n => {
      const meta = SPEC_TYPE_META[n.type] || SPEC_TYPE_META.module;
      const a = n.audit || evaluateNodeAudit(n);
      const itemCfg = menuCfg[n.id];
      const isMenuOff = itemCfg && itemCfg.enabled === false;
      const displayTitle = (itemCfg && itemCfg.customLabel && itemCfg.customLabel.trim()) ? itemCfg.customLabel.trim() : (n.title || '');

      if (a.weight.startsWith('BERAT')) heavyCount++;
      if (a.status === 'CEK / HAPUS') checkCount++;
      if (isMenuOff) offCount++;

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', `translate(${n.x},${n.y})`);
      g.style.cursor = 'grab';

      const connected = !specActiveNodeId || n.id === specActiveNodeId || specEdges.some(e =>
        (e.from === specActiveNodeId && e.to === n.id) || (e.to === specActiveNodeId && e.from === n.id)
      );
      g.setAttribute('opacity', isMenuOff ? (connected ? '0.6' : '0.22') : (connected ? '1' : '0.26'));

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', -hw); rect.setAttribute('y', -hh);
      rect.setAttribute('width', hw * 2); rect.setAttribute('height', hh * 2);
      rect.setAttribute('rx', 8);
      rect.setAttribute('fill', isMenuOff ? '#fff1f2' : '#ffffff');
      rect.setAttribute('stroke', specActiveNodeId === n.id ? '#0f172a' : (isMenuOff ? '#e11d48' : meta.color));
      rect.setAttribute('stroke-width', specActiveNodeId === n.id ? '2.8' : '1.8');
      if (isMenuOff) rect.setAttribute('stroke-dasharray', '6 4');
      g.appendChild(rect);

      const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bar.setAttribute('x', -hw); bar.setAttribute('y', -hh);
      bar.setAttribute('width', 8); bar.setAttribute('height', hh * 2);
      bar.setAttribute('rx', 4);
      bar.setAttribute('fill', isMenuOff ? '#e11d48' : meta.color);
      g.appendChild(bar);

      const t1 = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t1.setAttribute('x', -hw + 18); t1.setAttribute('y', -16);
      t1.setAttribute('font-size', '13.5'); t1.setAttribute('font-weight', '800');
      t1.setAttribute('fill', isMenuOff ? '#9f1239' : '#0f172a');
      t1.textContent = displayTitle.length > 26 ? displayTitle.slice(0, 25) + '…' : displayTitle;
      g.appendChild(t1);

      const t2 = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t2.setAttribute('x', -hw + 18); t2.setAttribute('y', 3);
      t2.setAttribute('font-size', '10.5'); t2.setAttribute('fill', '#475569');
      t2.textContent = (n.sub || '').length > 32 ? n.sub.slice(0, 31) + '…' : n.sub;
      g.appendChild(t2);

      const wb = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      wb.setAttribute('x', -hw + 18); wb.setAttribute('y', 14);
      wb.setAttribute('width', 96); wb.setAttribute('height', 19);
      wb.setAttribute('rx', 4); wb.setAttribute('fill', a.wBg);
      g.appendChild(wb);

      const wt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      wt.setAttribute('x', -hw + 66); wt.setAttribute('y', 27);
      wt.setAttribute('text-anchor', 'middle');
      wt.setAttribute('font-size', '9.5'); wt.setAttribute('font-weight', '800');
      wt.setAttribute('fill', a.wColor);
      wt.textContent = a.weight;
      g.appendChild(wt);

      const sb = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      sb.setAttribute('x', -hw + 122); sb.setAttribute('y', 14);
      sb.setAttribute('width', 102); sb.setAttribute('height', 19);
      sb.setAttribute('rx', 4); sb.setAttribute('fill', isMenuOff ? '#e11d48' : a.sBg);
      g.appendChild(sb);

      const st = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      st.setAttribute('x', -hw + 173); st.setAttribute('y', 27);
      st.setAttribute('text-anchor', 'middle');
      st.setAttribute('font-size', '9.5'); st.setAttribute('font-weight', '800');
      st.setAttribute('fill', isMenuOff ? '#ffffff' : a.sColor);
      st.textContent = isMenuOff ? 'OFF' : a.status;
      g.appendChild(st);

      g.addEventListener('pointerenter', () => { if (!specDragging) { specActiveNodeId = n.id; renderQmapsSpecGraph(totalWidth, totalHeight); } });
      g.addEventListener('pointerleave', () => { if (!specDragging) { specActiveNodeId = null; renderQmapsSpecGraph(totalWidth, totalHeight); } });
      g.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        const ctm = svg.getScreenCTM();
        if (!ctm) return;
        const pt = svg.createSVGPoint();
        pt.x = ev.clientX; pt.y = ev.clientY;
        const loc = pt.matrixTransform(ctm.inverse());
        specDragMoved = false;
        specDragging = { node: n, ox: loc.x - n.x, oy: loc.y - n.y, startX: ev.clientX, startY: ev.clientY };
        specActiveNodeId = n.id;
        g.style.cursor = 'grabbing';
      });

      nodesG.appendChild(g);
    });

    const statsEl = document.getElementById('specSummaryStats');
    if (statsEl) {
      statsEl.textContent = `${specNodes.length} komponen • ${heavyCount} berat • ${checkCount} cek/hapus • ${offCount} off`;
    }

    const tbody = document.getElementById('qmapsSpecListBody');
    if (tbody) {
      tbody.innerHTML = specNodes.map(n => {
        const meta = SPEC_TYPE_META[n.type] || SPEC_TYPE_META.module;
        const a = n.audit || evaluateNodeAudit(n);
        const itemCfg = menuCfg[n.id];
        const isMenuOff = itemCfg && itemCfg.enabled === false;
        const displayTitle = (itemCfg && itemCfg.customLabel && itemCfg.customLabel.trim()) ? itemCfg.customLabel.trim() : n.title;
        const out = specEdges
          .filter(e => e.from === n.id)
          .map(e => (getSpecNode(e.to) || { title: e.to }).title)
          .join(', ') || '—';
        const statusBg = isMenuOff ? '#e11d48' : a.sBg;
        const statusColor = isMenuOff ? '#ffffff' : a.sColor;
        const statusText = isMenuOff ? 'OFF' : a.status;
        return `<tr class="hover:bg-sky-50 cursor-pointer" onclick="window.openSpecNodeConfig(window.__qmapsGetSpecNode && window.__qmapsGetSpecNode('${n.id}'))">
          <td class="px-2.5 py-2 border border-slate-200 font-bold text-slate-800">${displayTitle}<div class="text-[10px] font-normal text-slate-500">${n.sub}</div></td>
          <td class="px-2.5 py-2 border border-slate-200"><span style="background:${meta.color};" class="inline-block px-2 py-0.5 rounded text-white text-[10px] font-bold uppercase">${meta.label}</span></td>
          <td class="px-2.5 py-2 border border-slate-200"><span style="background:${a.wBg};color:${a.wColor};" class="inline-block px-2 py-0.5 rounded text-[10px] font-extrabold">${a.weight}</span></td>
          <td class="px-2.5 py-2 border border-slate-200"><span style="background:${statusBg};color:${statusColor};" class="inline-block px-2 py-0.5 rounded text-[10px] font-extrabold">${statusText}</span></td>
          <td class="px-2.5 py-2 border border-slate-200 text-slate-600">${out}</td>
        </tr>`;
      }).join('');
    }
  }

  window.__qmapsGetSpecNode = getSpecNode;

  function bindQmapsSpecGraphListeners() {
    if (specListenersBound) return;
    specListenersBound = true;

    installQmapsFlowHooks();
    scanLiveQmapsSystemFlow();
    rebuildAndRenderSpecGraph();

    window.addEventListener('pointermove', (ev) => {
      if (!specDragging) return;
      if (Math.hypot(ev.clientX - specDragging.startX, ev.clientY - specDragging.startY) > 5) {
        specDragMoved = true;
      }
      const svg = document.getElementById('qmapsSpecSvg');
      if (!svg) return;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const pt = svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      const loc = pt.matrixTransform(ctm.inverse());
      specDragging.node.x = Math.max(145, Math.min(1535, loc.x - specDragging.ox));
      specDragging.node.y = Math.max(85, loc.y - specDragging.oy);
      const vb = (svg.getAttribute('viewBox') || '0 0 1680 900').split(/\s+/).map(Number);
      renderQmapsSpecGraph(vb[2] || 1680, vb[3] || 900);
    });

    window.addEventListener('pointerup', () => {
      if (specDragging) {
        const clickedNode = !specDragMoved ? specDragging.node : null;
        specDragging = null;
        specActiveNodeId = null;
        const svg = document.getElementById('qmapsSpecSvg');
        const vb = (svg?.getAttribute('viewBox') || '0 0 1680 900').split(/\s+/).map(Number);
        renderQmapsSpecGraph(vb[2] || 1680, vb[3] || 900);
        if (clickedNode) window.openSpecNodeConfig(clickedNode);
      }
    });
  }

  window.resetQmapsSpecGraph = function () {
    localStorage.removeItem('qmaps_auto_flow_graph_v1');
    localStorage.removeItem(SPEC_STORAGE_KEY);
    scanLiveQmapsSystemFlow();
    rebuildAndRenderSpecGraph();
  };

  window.toggleQmapsSpecMode = function (mode) {
    const gw = document.getElementById('qmapsSpecGraphWrap');
    const lw = document.getElementById('qmapsSpecListWrap');
    const bg = document.getElementById('specBtnGraph');
    const bl = document.getElementById('specBtnList');
    if (!gw || !lw) return;
    const isGraph = mode === 'graph';
    gw.classList.toggle('hidden', !isGraph);
    lw.classList.toggle('hidden', isGraph);
    if (bg) {
      bg.className = isGraph
        ? 'px-2.5 py-1 text-[10.5px] font-bold bg-sky-100 text-sky-800 border-l border-slate-300 cursor-pointer'
        : 'px-2.5 py-1 text-[10.5px] font-bold bg-white text-slate-600 hover:bg-slate-50 border-l border-slate-300 cursor-pointer';
    }
    if (bl) {
      bl.className = isGraph
        ? 'px-2.5 py-1 text-[10.5px] font-bold bg-white text-slate-600 hover:bg-slate-50 cursor-pointer'
        : 'px-2.5 py-1 text-[10.5px] font-bold bg-sky-100 text-sky-800 cursor-pointer';
    }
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
  // LAZY-LOADERS UNTUK MODUL TERPISAH (LAPORAN, STOK, CCTV & WORKFORCE SIM)
  // =========================================================================
  window.openCustomerDatabase = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/cust-detail-inquiry.js?v=202612201012');
    if (typeof window.mountCustDetailInquiryView === 'function') {
      await window.mountCustDetailInquiryView();
    }
  };

  window.openDepStockStatusView = async function () {
    window.hideAllWorkspaceSections();
    const subBtn = document.getElementById('qmapsSubMenuDepStockBtn');
    if (subBtn) subBtn.classList.add('bg-sky-100', 'text-[#0284C7]');
    await window.loadExternalScriptOnce('js/dep-stock-view.js?v=202612201012');
    if (typeof window.__mountDepStockStatusImpl === 'function') {
      await window.__mountDepStockStatusImpl();
    }
  };

  window.openSalesDetailView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/program-detail-view.js?v=202612201012');
    if (typeof window.mountProgramDetailView === 'function') {
      await window.mountProgramDetailView();
    }
  };

  window.openSalesmanSalesDetailView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/sales-detail-view.js?v=202612201012');
    if (typeof window.openSalesmanSalesDetailView === 'function') {
      await window.openSalesmanSalesDetailView();
    }
  };

  window.openCmEcReportView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/cm-ec-report-view.js?v=202612201012');
    if (typeof window.mountCmEcReportView === 'function') {
      await window.mountCmEcReportView();
    }
  };

  window.openSummaryReportDbView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/summary-report-db.js?v=202612201012');
    if (typeof window.mountSummaryReportDbView === 'function') {
      await window.mountSummaryReportDbView();
    }
  };

  window.openWarehouseCctvSession = async function (forcedWh = '') {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/live-mess-cctv.js?v=202612201012');
    if (typeof window.openWarehouseCctvSession === 'function') {
      window.openWarehouseCctvSession(forcedWh);
    }
  };

  window.openWorkforceSimView = async function () {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/workforce-sim-view.js?v=202612201012');
    if (typeof window.mountWorkforceSimView === 'function') {
      await window.mountWorkforceSimView();
    }
  };

  window.openMyMenuItem = async function (name, rawUrl) {
    window.hideAllWorkspaceSections();
    await window.loadExternalScriptOnce('js/live-mess-cctv.js?v=202612201012');
    if (typeof window.openMyMenuItem === 'function') {
      window.openMyMenuItem(name, rawUrl);
    }
  };

  // =========================================================================
  // HELPER SIDEBAR & TAB NAVIGATION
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
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  let isMounted = false;

  window.mountQmapsDashboardShell = function () {
    if (isMounted) return;
    isMounted = true;

    ensurePortalWakeupAudioEl();
    bindGlobalMenuClickSound();

    const mountRoot = document.getElementById('dashboardMountRoot') || document.body;
    mountRoot.insertAdjacentHTML('beforeend', DASHBOARD_HTML);

    // Pasang auto-discovery hooks, sinkronisasi akses NIK 20210005 & terapkan config menu
    bindQmapsSpecGraphListeners();
    window.syncSystemArchMenuVisibility();
    window.applyQmapsLiveMenuConfig();

    // Lepaskan lapisan boot loader setelah dashboard selesai dipasang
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
      state.currentUser = null;
      document.getElementById('appShell')?.classList.add('hidden');
      document.getElementById('loginScreen')?.classList.remove('hidden');
      if (typeof showToast === 'function') showToast('Anda telah keluar dari sesi.', 'info');
    });

    if (typeof setAppThemeMode === 'function') setAppThemeMode(localStorage.getItem('qmaps_theme_mode') || 'light');
    if (typeof setAppThemeColor === 'function') setAppThemeColor(localStorage.getItem('qmaps_theme_color') || 'blue');
    if (typeof setAppScreenScale === 'function') setAppScreenScale(localStorage.getItem('qmaps_screen_scale') || '100');

    // Aktifkan Generative AI Command Assistant di Portal Q-MAPS
    if (typeof window.loadExternalScriptOnce === 'function') {
      window.loadExternalScriptOnce('js/qmaps-portal-assistant.js?v=202612201012');
    }
  };
})();
