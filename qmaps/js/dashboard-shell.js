// =========================================================================
// QMAPS MODULE: DASHBOARD SHELL & CORE WORKSPACE (LAZY-LOADED AFTER LOGIN)
// =========================================================================
(function () {
  window.__QMAPS_DASHBOARD_SHELL_LOADED__ = true;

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
          <button type="button" data-tab="utama" class="nav-tab-top hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-amber-200 hover:bg-white/10 transition items-center gap-1">
            <span>›</span><span>Live Map MNT.</span>
          </button>
          <button type="button" data-tab="customer" class="nav-tab-top hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-white/90 hover:bg-white/10 transition items-center gap-1">
            <span>›</span><span>Customer Inquiry</span>
          </button>
          <button type="button" onclick="openSalesmanSalesDetailView()" class="hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-white/90 hover:bg-white/10 transition items-center gap-1 cursor-pointer">
            <span>›</span><span>Report MNT.</span>
          </button>
          <button type="button" data-tab="profile" class="nav-tab-top hidden md:flex px-2.5 py-0.5 rounded text-[11px] font-bold text-white/90 hover:bg-white/10 transition items-center gap-1">
            <span>›</span><span>Setting My Environment</span>
          </button>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 text-[9px] text-sky-100">
          <span id="headerLastOnline">online: -</span>
        </div>
      </div>
    </header>

    <!-- 3. Main ERP Workspace -->
    <div class="flex-1 flex w-full overflow-hidden">
      <!-- Strip Vertikal Kiri -->
      <div class="hidden lg:flex w-6 shrink-0 bg-[#4A5568] text-white flex-col items-center pt-2 gap-2 text-[9.5px] font-bold select-none border-r border-slate-500">
        <button id="sideStripSelectBtn" type="button" onclick="switchLeftSidebarMode('select')" class="gnis-vertical-strip py-2.5 px-0.5 bg-[#527CA3] text-white rounded-xs cursor-pointer transition">
          Select menu
        </button>
        <button id="sideStripMyMenuBtn" type="button" onclick="switchLeftSidebarMode('mymenu')" class="gnis-vertical-strip py-2.5 px-0.5 text-slate-300 hover:text-white rounded-xs cursor-pointer transition">
          My menu
        </button>
        <button id="sideStripDatabaseBtn" type="button" onclick="switchLeftSidebarMode('database')" class="gnis-vertical-strip py-2.5 px-0.5 text-slate-300 hover:text-white rounded-xs cursor-pointer transition">
          Database
        </button>
      </div>

      <!-- Left Tree Menu Sidebar -->
      <aside class="hidden md:flex md:w-56 shrink-0 bg-[#F4F6F9] border-r border-slate-300 flex-col justify-between select-none">
        <div>
          <div class="p-2 bg-[#E3E9F0] border-b border-slate-300 flex items-center gap-1">
            <input type="text" placeholder="Cari menu / outlet..." onfocus="switchTab('customer')" class="w-full px-2 py-1 text-[11px] bg-white border border-slate-300 rounded-xs focus:outline-none" />
            <button type="button" onclick="switchTab('customer')" class="px-2 py-1 bg-[#4A729A] text-white text-[10px] font-bold rounded-xs shrink-0">Search</button>
          </div>

          <div class="px-2.5 py-1.5 bg-[#D5DFEA] border-b border-slate-300 flex items-center justify-between gap-1">
            <span id="leftSidebarHeaderTitle" class="text-[11px] font-extrabold text-slate-800 truncate">Sales(TSM)</span>
            <div id="selectMenuTreeToolbar" class="flex items-center gap-1 shrink-0">
              <button type="button" onclick="toggleAllSidebarTrees(true)" title="Expand All Menu" class="w-5 h-5 bg-white hover:bg-slate-100 border border-slate-400 rounded-xs text-[10px] font-extrabold text-slate-700 flex items-center justify-center cursor-pointer">+</button>
              <button type="button" onclick="toggleAllSidebarTrees(false)" title="Collapse All Menu" class="w-5 h-5 bg-white hover:bg-slate-100 border border-slate-400 rounded-xs text-[10px] font-extrabold text-slate-700 flex items-center justify-center cursor-pointer">−</button>
            </div>
          </div>

          <!-- PANEL 1: SELECT MENU -->
          <div id="leftSidebarSelectPanel" class="py-1.5 px-1 text-[11px] text-slate-800 bg-white min-h-[340px] select-none overflow-y-auto max-h-[calc(100vh-195px)]">
            <ul class="gnis-tree-root">
              <li>
                <div onclick="toggleSidebarMenuGroup('rootPortalSubtree', 'rootPortalToggleIcon')" class="gnis-tree-node font-bold text-slate-800 -ml-[14px] pl-0">
                  <span id="rootPortalToggleIcon" class="gnis-pm-icon">−</span>
                  <span class="text-xs leading-none">🖥️</span>
                  <span class="truncate">Sales-Portal MNT.</span>
                </div>

                <ul id="rootPortalSubtree" class="gnis-tree-sub">
                  <!-- Field Operation MNT. -->
                  <li>
                    <div onclick="toggleSidebarMenuGroup('fieldOperationSubmenu', 'fieldOperationToggleIcon')" class="gnis-tree-node font-semibold">
                      <span id="fieldOperationToggleIcon" class="gnis-pm-icon">−</span>
                      <span class="truncate">Field Operation MNT.</span>
                    </div>
                    <ul id="fieldOperationSubmenu" class="gnis-tree-leaf-list">
                      <li>
                        <button type="button" data-sidebar-leaf="utama" onclick="selectSidebarLeaf(this); switchTab('utama'); if(window.playEarthToUserZoomIntro) window.playEarthToUserZoomIntro(true);" class="gnis-tree-node is-active w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Live Map Tracking</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" data-sidebar-leaf="customer" onclick="selectSidebarLeaf(this); switchTab('customer')" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Salesman Callsheet</span>
                        </button>
                      </li>
                      <li>
                        <button type="button" data-sidebar-leaf="laporan" onclick="selectSidebarLeaf(this); switchTab('laporan')" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Daily Visit Report</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <!-- Customer Data MNT. -->
                  <li>
                    <div onclick="toggleSidebarMenuGroup('masterDataSubmenu', 'masterDataToggleIcon')" class="gnis-tree-node font-semibold">
                      <span id="masterDataToggleIcon" class="gnis-pm-icon">−</span>
                      <span class="truncate">Customer Data MNT.</span>
                    </div>
                    <ul id="masterDataSubmenu" class="gnis-tree-leaf-list">
                      <li>
                        <button type="button" data-sidebar-leaf="database" onclick="selectSidebarLeaf(this); openCustomerDatabase()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Cust Detail Inquiry</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <!-- Master Program MNT. -->
                  <li>
                    <div onclick="toggleSidebarMenuGroup('masterDataProgramSubmenu', 'masterDataProgramToggleIcon')" class="gnis-tree-node font-semibold">
                      <span id="masterDataProgramToggleIcon" class="gnis-pm-icon">−</span>
                      <span class="truncate">Master Program MNT.</span>
                    </div>
                    <ul id="masterDataProgramSubmenu" class="gnis-tree-leaf-list">
                      <li>
                        <button type="button" data-sidebar-leaf="salesdetail" onclick="selectSidebarLeaf(this); openSalesDetailView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Program Detail View</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <!-- Report MNT. (MENU BARU) -->
                  <li>
                    <div onclick="toggleSidebarMenuGroup('reportMntSubmenu', 'reportMntToggleIcon')" class="gnis-tree-node font-semibold">
                      <span id="reportMntToggleIcon" class="gnis-pm-icon">−</span>
                      <span class="truncate">Report MNT.</span>
                    </div>
                    <ul id="reportMntSubmenu" class="gnis-tree-leaf-list">
                      <li>
                        <button type="button" data-sidebar-leaf="salesreport" onclick="selectSidebarLeaf(this); openSalesmanSalesDetailView()" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">≡</span>
                          <span class="truncate">Salesman Sales Detail View</span>
                        </button>
                      </li>
                    </ul>
                  </li>

                  <!-- Control Monitoring. -->
                  <li>
                    <div onclick="toggleSidebarMenuGroup('controlMonitoringSubmenu', 'controlMonitoringToggleIcon')" class="gnis-tree-node font-semibold">
                      <span id="controlMonitoringToggleIcon" class="gnis-pm-icon">−</span>
                      <span class="truncate">Control Monitoring.</span>
                    </div>
                    <ul id="controlMonitoringSubmenu" class="gnis-tree-leaf-list">
                      <li id="sidebarCctvBardiItem">
                        <button type="button" data-sidebar-leaf="cctv-bardi" onclick="selectSidebarLeaf(this); openWarehouseCctvSession();" class="gnis-tree-node w-full text-left">
                          <span class="gnis-doc-icon">📹</span>
                          <span class="truncate">Live Mess CCTV</span>
                        </button>
                      </li>
                    </ul>
                  </li>
                </ul>
              </li>

              <!-- System Manager -->
              <li>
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
                </ul>
              </li>
            </ul>
          </div>

          <!-- PANEL 2: MY MENU -->
          <div id="leftSidebarMyMenuPanel" class="hidden py-1.5 px-1 text-[11px] text-slate-800 bg-white min-h-[340px] select-none">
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
          <div id="leftSidebarDatabasePanel" class="hidden py-1.5 px-1 text-[11px] text-slate-800 bg-white min-h-[340px] select-none">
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

        <div class="gnis-menubar mt-auto p-2.5 border-t border-white/20 text-[10px] text-white space-y-0.5 shrink-0 shadow-inner">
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

          <!-- TAB 2: CUSTOMER CALLSHEET -->
          <section id="tab-customer" class="hidden p-2.5 sm:p-3 space-y-3">
            <div class="border border-slate-300 bg-[#F8FAFC] p-3 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="gnis-section-title">
                    <span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span>
                    <span>Salesman Callsheet Inquiry</span>
                  </div>
                  <p id="callsheetFilterSubtitle" class="text-[10px] font-semibold text-slate-500 mt-0.5 truncate">Filter Callsheet • Kolom G (REG): -</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button id="refreshCallsheetBtn" type="button" class="px-2.5 py-1 rounded-xs bg-white border border-slate-300 hover:bg-slate-100 text-[10.5px] font-bold text-slate-700">Refresh</button>
                  <button id="toggleSearchBtn" type="button" class="px-2.5 py-1 rounded-xs bg-[#4A729A] text-white text-[10.5px] font-bold">Search</button>
                </div>
              </div>
              <div id="searchBarWrap" class="hidden">
                <input id="outletSearchInput" type="text" placeholder="Ketik kode, region, atau nama outlet..." class="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-xs focus:outline-none focus:border-blue-500" />
              </div>
              <div class="grid grid-cols-4 gap-1.5">
                <button type="button" data-filter="Sukses" class="filter-pill bg-emerald-50 border border-emerald-300 rounded-xs py-1 px-2 flex items-center justify-between"><span class="text-[9px] font-extrabold text-emerald-700">SUKSES</span><span id="countSuksesPill" class="text-[10px] font-extrabold text-emerald-700">0</span></button>
                <button type="button" data-filter="Pending" class="filter-pill bg-amber-50 border border-amber-300 rounded-xs py-1 px-2 flex items-center justify-between"><span class="text-[9px] font-extrabold text-amber-700">PENDING</span><span id="countPendingPill" class="text-[10px] font-extrabold text-amber-700">0</span></button>
                <button type="button" data-filter="Belum" class="filter-pill bg-rose-50 border border-rose-300 rounded-xs py-1 px-2 flex items-center justify-between"><span class="text-[9px] font-extrabold text-rose-700">BELUM</span><span id="countBelumPill" class="text-[10px] font-extrabold text-rose-700">0</span></button>
                <button type="button" data-filter="ALL" class="filter-pill ring-1 ring-blue-600 bg-blue-50 border border-blue-300 rounded-xs py-1 px-2 flex items-center justify-between"><span class="text-[9px] font-extrabold text-blue-700">TOTAL</span><span id="countTotalPill" class="text-[10px] font-extrabold text-blue-700">0</span></button>
              </div>
              <div class="bg-white border border-slate-300 px-2.5 py-1.5 flex items-center justify-between">
                <span class="text-[10.5px] font-bold text-slate-700">Simulasi Dekat Outlet (Radius &lt; 50m)</span>
                <label class="relative inline-flex items-center cursor-pointer">
                  <input id="nearRadiusToggle" type="checkbox" class="sr-only peer" />
                  <div class="w-8 h-4 bg-slate-300 rounded-full peer peer-checked:after:translate-x-4 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>
            <div id="outletListContainer" class="space-y-2"></div>
          </section>

          <!-- TAB 3: DAILY VISIT REPORT -->
          <section id="tab-laporan" class="hidden p-2.5 sm:p-3 space-y-3">
            <div class="border border-slate-300 bg-[#F8FAFC] p-3 space-y-2.5">
              <div class="flex items-center justify-between">
                <div class="gnis-section-title">
                  <span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span>
                  <span>Daily Activity &amp; Visit Report (<span id="reportDateLabel">Hari Ini</span>)</span>
                </div>
                <span id="dailyPerfPercent" class="text-xs font-extrabold text-blue-700">0%</span>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-6">
                <div class="gnis-label-cell">Check-In Time</div><div class="gnis-value-cell font-mono text-emerald-700" id="reportCheckInTime">--:--:--</div>
                <div class="gnis-label-cell">Check-Out Time</div><div class="gnis-value-cell font-mono text-rose-600" id="reportCheckOutTime">--:--</div>
                <div class="gnis-label-cell">Work Duration</div><div class="gnis-value-cell text-blue-700" id="reportDurationPill">0 Jam 0 Mnt</div>
                <div class="gnis-label-cell">Target REG</div><div class="gnis-value-cell" id="statTotalVisit">0</div>
                <div class="gnis-label-cell">Visit Sukses</div><div class="gnis-value-cell text-emerald-700" id="statSuksesVisit">0</div>
                <div class="gnis-label-cell">Visit Pending</div><div class="gnis-value-cell text-amber-600" id="statPendingVisit">0</div>
              </div>
              <div class="w-full h-2 bg-slate-200 rounded-xs overflow-hidden"><div id="dailyPerfBar" class="h-full bg-[#3A5F85] transition-all duration-500" style="width: 0%;"></div></div>
            </div>
            <div class="border border-slate-300 bg-white p-3 space-y-2">
              <div class="gnis-section-title"><span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span><span>Detail Kunjungan Hari Ini</span></div>
              <div id="todayVisitList" class="text-xs text-slate-500">Belum ada kunjungan hari ini.</div>
            </div>
          </section>

          <!-- TAB 4: SETTING MY ENVIRONMENT -->
          <section id="tab-profile" class="hidden p-2.5 sm:p-3 space-y-4">
            <div>
              <div class="gnis-section-title mb-1.5"><span class="w-3.5 h-3.5 rounded-xs bg-[#3A5F85] text-white inline-flex items-center justify-center text-[9px]">▸</span><span>ST.Info</span></div>
              <div class="border border-slate-300 bg-[#F8FAFC] p-3 flex flex-col sm:flex-row gap-3 items-start">
                <div class="flex flex-col items-center gap-1.5 shrink-0 mx-auto sm:mx-0">
                  <div id="profileAvatarWrapper" class="w-24 h-28 border border-slate-300 bg-[#E2E8F0] flex items-center justify-center text-blue-600 overflow-hidden"></div>
                  <button id="openProfileCameraTabBtn" type="button" class="w-full py-1 px-2 bg-white border border-slate-300 hover:bg-slate-100 text-[10px] font-bold text-slate-700 rounded-xs">📷 Ganti Foto</button>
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
              <button id="logoutBtn" type="button" class="w-full sm:w-auto px-6 py-2.5 rounded-xs bg-[#E06666] hover:bg-rose-600 text-white font-extrabold text-xs tracking-wider flex items-center justify-center gap-2 shadow transition">
                <span>SIGN-OUT SYSTEM</span>
              </button>
            </div>
          </section>

          <!-- TAB 5: MY MENU VIEWER (CCTV / LINKS) -->
          <section id="tab-mymenu-viewer" class="hidden flex-1 flex-col min-h-0 h-full overflow-hidden p-2 gap-1.5">
            <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1 flex items-center justify-between gap-2 shrink-0">
              <span class="text-xs font-extrabold text-[#2B547E] truncate" id="myMenuViewerTitle">📄 Document Viewer</span>
              <button type="button" onclick="resetAllMenuModules(); switchTab('utama')" class="px-2.5 py-0.5 bg-slate-600 hover:bg-slate-700 text-white text-[10px] font-bold rounded-xs transition">✕ Tutup Viewer</button>
            </div>
            <div class="flex-1 min-h-[520px] h-[calc(100vh-118px)] w-full bg-slate-950 border border-slate-300 rounded-xs overflow-hidden relative shadow-xs">
              <div id="cctvScannerOverlay" aria-hidden="true">
                <span class="ir-bracket tl"></span><span class="ir-bracket tr"></span><span class="ir-bracket bl"></span><span class="ir-bracket br"></span>
                <div class="ir-scan-beam"></div>
                <div class="ir-status-title">WAITING FOR CONNECTION...</div>
                <div class="ir-status-sub">INFRARED OPTICS &amp; X-RAY STREAM INITIALIZING</div>
              </div>
              <iframe id="myMenuViewerFrame" src="about:blank" allow="autoplay; fullscreen" class="w-full h-full border-0 block overflow-hidden" allowfullscreen></iframe>
            </div>
          </section>

          <!-- TAB 6: CUSTOMER DATABASE -->
          <section id="tab-database" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]">
            <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span class="text-[11px] font-extrabold text-[#2B547E]">🗄️ Customer Detail Inquiry.</span>
              <div class="flex items-center gap-1.5">
                <button type="button" id="dbInquiryBtn" onclick="runCustomerDatabaseInquiry()" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer"><span id="dbInquiryLabel">Inquiry</span></button>
                <button type="button" onclick="exportCustomerDatabaseCsv()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button>
                <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
              </div>
            </div>
            <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-1.5 text-[10.5px] shrink-0">
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">AMO</label><select id="dbFilterAmo" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">REG</label><select id="dbFilterRegion" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CUSTOMER</label><input type="text" id="dbFilterCustId" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs" /></div>
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">KPP STATUS</label><select id="dbFilterKpp" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">WH</label><select id="dbFilterWh" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CHANNEL</label><select id="dbFilterChannel" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">COMPANY</label><input type="text" id="dbFilterName" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs" /></div>
              <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">OUTLET STATUS</label><select id="dbFilterStatus" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
              <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Sales Customer MNT.</span><span id="dbShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span></div>
              <button type="button" id="dbAddInquiryBtn" disabled onclick="loadMoreCustomerDatabase()" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed">Additional Inquiry</button>
            </div>
            <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
              <div id="dbLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 flex flex-col items-center justify-center gap-2"><span class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Database...</span><span id="dbLoadingRowCounter" class="text-[10px]">0 / 0</span><span id="dbLoadingPercentText" class="text-[10px]">0%</span><div id="dbLoadingProgressBar" class="h-1.5 w-40 bg-blue-600"></div></div>
              <div id="dbScrollContainer" onscroll="renderCustomerDatabaseTable()" class="w-full h-full overflow-x-scroll overflow-y-scroll">
                <table id="customerDatabaseTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
                  <thead id="customerDatabaseTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"></thead>
                  <tbody id="customerDatabaseTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- TAB 7: PROGRAM DETAIL VIEW -->
          <section id="tab-salesdetail" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]">
            <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span class="text-[11px] font-extrabold text-[#2B547E]">📊 Salesman Program Detail View</span>
              <div class="flex items-center gap-1.5">
                <button type="button" id="sdInquiryBtn" onclick="runSalesDetailInquiry(false)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer"><span id="sdInquiryLabel">Inquiry</span></button>
                <button type="button" onclick="exportSalesDetailCsv()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button>
                <button type="button" id="sdPdfDownloadBtn" onclick="exportSalesDetailPdfZip()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Pdf</button>
                <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
              </div>
            </div>
            <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">AMO</label><select id="sdFilterAmo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">REGION</label><select id="sdFilterRegion" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label><input type="text" id="sdFilterCustId" onkeyup="if(event.key==='Enter') runSalesDetailInquiry(false)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs" /></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">PROGRAM</label><select id="sdFilterProgram" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="sdFilterDateFrom" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">WH</label><select id="sdFilterWh" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">SALESMAN</label><input type="text" id="sdFilterSalesMan" onkeyup="if(event.key==='Enter') runSalesDetailInquiry(false)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs" /></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label><input type="text" id="sdFilterCustName" onkeyup="if(event.key==='Enter') runSalesDetailInquiry(false)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs" /></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">LOYALTY</label><select id="sdFilterReward" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
              <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="sdFilterDateTo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
              <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Salesman Program Detail</span><span id="sdShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span></div>
              <button type="button" id="sdAddInquiryBtn" disabled onclick="runSalesDetailInquiry(true)" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed">Additional Inquiry (+5,000)</button>
            </div>
            <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
              <div id="sdLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 flex flex-col items-center justify-center gap-2"><span class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Program Detail...</span><span id="sdLoadingRowCounter" class="text-[10px]">0 / 5.000</span><span id="sdLoadingPercentText" class="text-[10px]">0%</span><div id="sdLoadingProgressBar" class="h-1.5 w-40 bg-blue-600"></div></div>
              <div id="sdScrollContainer" onscroll="renderSalesDetailTable()" class="w-full h-full overflow-x-scroll overflow-y-scroll">
                <table id="salesDetailTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
                  <thead id="salesDetailTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"></thead>
                  <tbody id="salesDetailTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- TAB ORG CHART & USER MGMT -->
          <section id="tab-org-chart" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-white">
            <div id="orgChartSection" class="flex-1 flex flex-col bg-white min-h-0">
              <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex items-center justify-between gap-2 mb-1.5 shrink-0">
                <span class="text-[11px] font-extrabold text-[#2B547E]">▶ Organization Structure &amp; Reporting Line</span>
                <div class="flex items-center gap-1.5">
                  <button id="btnOrgExpandAll" type="button" onclick="toggleAllOrgNodes(true)" class="px-2.5 py-0.5 bg-[#3A5F85] text-white text-[10px] font-bold rounded-xs">Expand All</button>
                  <button id="btnOrgCollapseAll" type="button" onclick="toggleAllOrgNodes(false)" class="px-2.5 py-0.5 bg-white text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs">Collapse</button>
                  <button id="btnOrgFullscreen" type="button" onclick="toggleOrgFullscreen()" class="px-2.5 py-0.5 bg-slate-700 text-white text-[10px] font-bold rounded-xs">⛶ Full Screen</button>
                  <button type="button" onclick="closeOrgChartModule(); switchTab('utama')" class="px-2.5 py-0.5 bg-[#D96B6B] text-white text-[10px] font-bold rounded-xs">Close</button>
                </div>
              </div>
              <div id="orgTreeScrollBox" class="org-tree-scroll flex-1 h-full"><div id="orgScaleWrapper" class="org-scale-wrapper"><div id="orgChartRootContainer" class="org-tree"></div></div></div>
            </div>
          </section>

          <section id="tab-org-table" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]">
            <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
              <span class="text-[11px] font-extrabold text-[#2B547E]">🔐 User Management &amp; Access Control.</span>
              <div class="flex items-center gap-1.5">
                <button type="button" id="orgTblInquiryBtn" onclick="runOrgTableInquiry(true)" class="px-2.5 py-1 bg-[#4A5568] text-white text-[10px] font-bold rounded-xs">Inquiry</button>
                <button type="button" onclick="exportOrgTableExcel()" class="px-2.5 py-1 bg-white border border-slate-300 text-[10px] font-bold rounded-xs">Excel</button>
                <button type="button" onclick="saveOrgAccessPermissions()" class="px-2.5 py-1 bg-[#2B547E] text-white text-[10px] font-bold rounded-xs">💾 Save Access</button>
                <button type="button" onclick="closeOrgTableModule(); switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] text-white text-[10px] font-bold rounded-xs">Close</button>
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
              <button type="button" onclick="openOrgAddModal()" class="px-2.5 py-1 bg-[#4A5568] text-white text-[10px] font-bold rounded-xs">+ Add User</button>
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
      <button type="button" data-tab="customer" class="nav-tab flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">CUSTOMER</span></button>
      <button type="button" onclick="openSalesmanSalesDetailView()" class="flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">REPORT</span></button>
      <button type="button" data-tab="profile" class="nav-tab flex flex-col items-center justify-center gap-0.5 py-0.5 text-white/75"><span class="text-[9px] font-bold">ENV / USER</span></button>
    </nav>
  </div>
  `;

  let isMounted = false;

  window.mountQmapsDashboardShell = function () {
    if (isMounted) return;
    isMounted = true;

    const mountRoot = document.getElementById('dashboardMountRoot') || document.body;
    mountRoot.insertAdjacentHTML('beforeend', DASHBOARD_HTML);

    // Bind event listener elemen-elemen dashboard yang baru di-inject
    document.querySelectorAll('.nav-tab, .nav-tab-top').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll('.filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        state.activeFilter = pill.dataset.filter;
        document.querySelectorAll('.filter-pill').forEach(p => {
          p.classList.toggle('ring-2', p.dataset.filter === state.activeFilter);
          p.classList.toggle('ring-blue-500', p.dataset.filter === state.activeFilter);
        });
        if (typeof renderOutlets === 'function') renderOutlets();
      });
    });

    document.getElementById('toggleSearchBtn')?.addEventListener('click', () => {
      document.getElementById('searchBarWrap')?.classList.toggle('hidden');
    });
    document.getElementById('outletSearchInput')?.addEventListener('input', e => {
      state.searchQuery = e.target.value;
      if (typeof renderOutlets === 'function') renderOutlets();
    });
    document.getElementById('nearRadiusToggle')?.addEventListener('change', e => {
      state.nearRadiusMode = e.target.checked;
      if (typeof renderOutlets === 'function') renderOutlets();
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
      if (state.lat !== null && state.lng !== null && window.gojekMap) {
        window.gojekMap.flyTo([state.lat, state.lng], 19, { animate: true, duration: 0.8 });
      }
      showToast('Memperbarui titik GPS real-time Anda...', 'info');
    });

    document.getElementById('customZoomInBtn')?.addEventListener('click', () => {
      if (window.gojekMap) window.gojekMap.zoomIn();
    });
    document.getElementById('customZoomOutBtn')?.addEventListener('click', () => {
      if (window.gojekMap) window.gojekMap.zoomOut();
    });

    document.getElementById('toggleFullscreenMapBtn')?.addEventListener('click', () => {
      const mapBox = document.getElementById('mapContainerBox');
      if (!mapBox) return;
      const isFs = mapBox.classList.toggle('fixed');
      mapBox.classList.toggle('inset-0', isFs);
      mapBox.classList.toggle('z-[9990]', isFs);
      mapBox.classList.toggle('w-screen', isFs);
      mapBox.classList.toggle('h-screen', isFs);
      if (window.gojekMap) setTimeout(() => window.gojekMap.invalidateSize(), 120);
    });

    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      localStorage.removeItem('qmaps_logged_user');
      state.currentUser = null;
      document.getElementById('appShell')?.classList.add('hidden');
      document.getElementById('loginScreen')?.classList.remove('hidden');
      showToast('Anda telah keluar dari sesi.', 'info');
    });

    setAppThemeMode(localStorage.getItem('qmaps_theme_mode') || 'light');
    setAppThemeColor(localStorage.getItem('qmaps_theme_color') || 'blue');
    setAppScreenScale(localStorage.getItem('qmaps_screen_scale') || '100');
  };
})();
