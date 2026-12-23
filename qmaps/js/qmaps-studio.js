// =========================================================================
// QMAPS STUDIO — FULL APPSHEET-STYLE EDITOR (KHUSUS NIK 20210005)
// File: qmaps/js/qmaps-studio.js
// =========================================================================
(function () {
  window.__QMAPS_STUDIO_LOADED__ = true;

  const ALLOWED_NIK = '20210005';
  const STATE_KEY = 'qmaps_studio_state_v2';
  const MENU_CFG_KEY = 'qmaps_live_menu_config_v1';

  const DEFAULT_STATE = {
    app: {
      name: 'qmaps-portal',
      version: 'v2027.001',
      description: 'Q-MAPS Portal 2027 Field Operation & Coverage System',
      logo: 'qmapsportal.png',
      deployed: true
    },
    warnings: [
      { id: 'w1', text: 'Table slice Search Callsheet has changed its list of columns', detail: 'Periksa kembali pemetaan kolom pada slice Cust/Callsheet di tab Data > Slices.' },
      { id: 'w2', text: 'Module js/qmaps-studio.js menggunakan localStorage sementara', detail: 'Hubungkan ke endpoint Cloudflare D1 API bila siap produksi.' }
    ],
    tables: [
      {
        id: 'tbl_cust', name: 'Cust', source: 'Cloudflare D1', qualifier: 'customers', datasource: 'D1',
        access: { read: true, add: true, update: true, delete: false },
        columns: [
          { name: 'id', type: 'Text', key: true, label: false, required: true },
          { name: 'outlet_name', type: 'Text', key: false, label: true, required: true },
          { name: 'region', type: 'Enum', key: false, label: false, required: true },
          { name: 'latlng', type: 'LatLong', key: false, label: false, required: false }
        ]
      },
      {
        id: 'tbl_users', name: 'Users', source: 'Cloudflare D1', qualifier: 'users', datasource: 'D1',
        access: { read: true, add: true, update: true, delete: false },
        columns: [
          { name: 'nik', type: 'Text', key: true, label: false, required: true },
          { name: 'name', type: 'Text', key: false, label: true, required: true },
          { name: 'position', type: 'Enum', key: false, label: false, required: true },
          { name: 'face_descriptor', type: 'Text', key: false, label: false, required: false }
        ]
      },
      {
        id: 'tbl_visits', name: 'Visits', source: 'Cloudflare D1', qualifier: 'visits', datasource: 'D1',
        access: { read: true, add: true, update: false, delete: false },
        columns: [
          { name: 'visit_id', type: 'Text', key: true, label: false, required: true },
          { name: 'outlet_id', type: 'Ref', key: false, label: false, required: true },
          { name: 'photo_url', type: 'Image', key: false, label: false, required: true },
          { name: 'created_at', type: 'Date', key: false, label: true, required: true }
        ]
      }
    ],
    quickTables: [
      { name: 'link', source: 'routing' },
      { name: 'Produk', source: 'Callsheet' },
      { name: 'home', source: 'routing' },
      { name: 'spin', source: 'routing' }
    ],
    slices: [
      { id: 'slc_kpp', name: 'Cust_KPP', sourceTable: 'Cust', filter: '[channel] = "KPP"' },
      { id: 'slc_active', name: 'Users_Active', sourceTable: 'Users', filter: '[status] = "ACTIVE"' }
    ],
    views: [
      { id: 'vw_home', name: 'Home', data: 'Cust', type: 'dashboard', position: 'middle', interactive: true, showInPreview: true },
      { id: 'vw_map', name: 'Coverage Maps', data: 'Cust', type: 'map', position: 'first', interactive: false, showInPreview: true },
      { id: 'vw_cust', name: 'Cust_Detail', data: 'Cust', type: 'detail', position: 'ref', interactive: false, showInPreview: true },
      { id: 'vw_form', name: 'Cust_Form', data: 'Cust', type: 'form', position: 'ref', interactive: false, showInPreview: true }
    ],
    actions: [
      { id: 'act_go_loc', name: 'GO TO LOCATION', table: 'Cust', type: 'External: go to a website', target: 'CONCATENATE("https://www.google.com/maps/dir/", [latlng])', position: 'Inline', column: 'latlng', launchExternal: false },
      { id: 'act_call', name: 'Call Phone (Whatsapp)', table: 'Users', type: 'External: go to a website', target: 'CONCATENATE("https://wa.me/", [whatsapp])', position: 'Prominent', column: 'whatsapp', launchExternal: true },
      { id: 'act_sync', name: 'Sync Data D1', table: 'Cust', type: 'App: sync app data', target: 'SYNC()', position: 'Primary', column: 'id', launchExternal: false }
    ],
    bots: [
      { id: 'bot_1', name: 'Daily Visit Summary', event: 'Schedule (Daily 18:00)', process: 'Generate Report', status: 'ON' }
    ],
    security: {
      requireSignIn: true,
      dataIsPublic: false,
      authorizedInsecure: false,
      filterExpr: '[region] = USERREGION()'
    },
    intelligence: {
      smartAssistant: false,
      models: []
    },
    chatApp: {
      enabled: false,
      botName: 'Q-MAPS Assistant Bot'
    }
  };

  const PREVIEW_SIZES = {
    mobile: { w: 360, h: 680 },
    tablet: { w: 768, h: 1024 },
    laptop: { w: 1280, h: 720 }
  };

  let st = loadState();
  let history = [JSON.stringify(st)];
  let histIdx = 0;
  let dirty = false;

  let nav = 'info';             // home | info | data | ux | behavior | automation | chat | security | intelligence | manage
  let subTab = 'dashboard';     // sub-tab dinamis per nav
  let specMode = 'graph';       // list | graph
  let selectedTableId = st.tables[0]?.id || null;
  let selectedViewId = st.views[0]?.id || null;
  let selectedActionId = st.actions[0]?.id || null;
  let tableSearch = '';
  let previewDev = 'mobile';
  let previewRotated = false;
  let previewFs = false;
  let previewEditToggle = false;
  let injected = false;

  const SUB_TABS = {
    home: [],
    info: [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'properties', label: 'Properties' },
      { id: 'errors', label: 'Errors' },
      { id: 'spec', label: 'Spec' }
    ],
    data: [
      { id: 'tables', label: 'Tables' },
      { id: 'columns', label: 'Columns' },
      { id: 'slices', label: 'Slices' },
      { id: 'options', label: 'Options' }
    ],
    ux: [
      { id: 'views', label: 'Views' },
      { id: 'menu', label: 'Sidebar Menu' },
      { id: 'brand', label: 'Brand' },
      { id: 'format', label: 'Format Rules' }
    ],
    behavior: [
      { id: 'actions', label: 'Actions' },
      { id: 'offline', label: 'Offline/Sync' }
    ],
    automation: [
      { id: 'bots', label: 'Bots' },
      { id: 'events', label: 'Events' },
      { id: 'processes', label: 'Processes' },
      { id: 'tasks', label: 'Tasks' }
    ],
    chat: [{ id: 'setup', label: 'Setup' }],
    security: [
      { id: 'signin', label: 'Require Sign-In' },
      { id: 'filters', label: 'Security Filters' },
      { id: 'domain', label: 'Domain Authentication' },
      { id: 'options', label: 'Options' }
    ],
    intelligence: [
      { id: 'assistant', label: 'Smart Assistant' },
      { id: 'models', label: 'Predictive Models' },
      { id: 'ocr', label: 'OCR Models (Beta)' }
    ],
    manage: [
      { id: 'deploy', label: 'Deploy' },
      { id: 'versions', label: 'Versions' },
      { id: 'backup', label: 'Export / Reset' }
    ]
  };

  function isAllowed() {
    const nik = String((window.state && window.state.currentUser && window.state.currentUser.nik) || '').trim();
    if (nik) return nik === ALLOWED_NIK;
    try {
      const u = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null');
      return String((u && u.nik) || '').trim() === ALLOWED_NIK;
    } catch (_) { return false; }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.app && Array.isArray(parsed.tables)) return parsed;
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function pushChange() {
    const snap = JSON.stringify(st);
    history = history.slice(0, histIdx + 1);
    history.push(snap);
    if (history.length > 30) history.shift();
    histIdx = history.length - 1;
    dirty = true;
    updateTopBarButtons();
  }

  function saveStateNow() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(st)); } catch (_) {}
    dirty = false;
    updateTopBarButtons();
    notify('Semua perubahan Studio berhasil disimpan.', 'success');
  }

  function undo() {
    if (histIdx <= 0) return;
    histIdx--;
    st = JSON.parse(history[histIdx]);
    dirty = true;
    renderAll();
  }

  function redo() {
    if (histIdx >= history.length - 1) return;
    histIdx++;
    st = JSON.parse(history[histIdx]);
    dirty = true;
    renderAll();
  }

  function loadMenuCfg() {
    try { return JSON.parse(localStorage.getItem(MENU_CFG_KEY) || '{}') || {}; } catch (_) { return {}; }
  }

  function saveMenuCfg(cfg) {
    try { localStorage.setItem(MENU_CFG_KEY, JSON.stringify(cfg)); } catch (_) {}
    if (typeof window.applyQmapsLiveMenuConfig === 'function') window.applyQmapsLiveMenuConfig();
  }

  function notify(msg, type = 'success') {
    if (typeof window.showToast === 'function') window.showToast(msg, type);
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function updateTopBarButtons() {
    const saveBtn = document.getElementById('asSaveBtn');
    const undoBtn = document.getElementById('asUndoBtn');
    const redoBtn = document.getElementById('asRedoBtn');
    if (saveBtn) {
      saveBtn.disabled = !dirty;
      saveBtn.className = dirty
        ? 'px-4 py-1.5 rounded text-[11px] font-bold tracking-wider bg-[#1a73e8] hover:bg-[#1557b0] text-white cursor-pointer shadow-xs'
        : 'px-4 py-1.5 rounded text-[11px] font-bold tracking-wider bg-slate-200 text-slate-400 cursor-not-allowed';
    }
    if (undoBtn) undoBtn.disabled = histIdx <= 0;
    if (redoBtn) redoBtn.disabled = histIdx >= history.length - 1;
  }

  const SHELL_HTML = `
  <section id="tab-qmaps-studio" class="hidden flex-1 flex-col min-w-0 min-h-0 bg-white overflow-hidden font-sans text-slate-800">
    <!-- TOP HEADER ALA APPSHEET -->
    <header class="h-12 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 select-none">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-7 h-7 rounded bg-[#1a73e8] text-white flex items-center justify-center font-black text-sm shrink-0">7</div>
        <span id="asTopAppName" class="text-[14px] font-semibold text-slate-700 truncate">qmaps-portal</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button id="asUndoBtn" type="button" onclick="window.__asUndo()" title="Undo" class="w-8 h-8 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer flex items-center justify-center">↶</button>
        <button id="asRedoBtn" type="button" onclick="window.__asRedo()" title="Redo" class="w-8 h-8 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer flex items-center justify-center">↷</button>
        <button id="asSaveBtn" type="button" onclick="window.__asSave()" disabled class="px-4 py-1.5 rounded text-[11px] font-bold tracking-wider bg-slate-200 text-slate-400 cursor-not-allowed">SAVE</button>
        <button type="button" onclick="window.switchTab && window.switchTab('utama')" title="Kembali ke Portal" class="ml-1 w-8 h-8 rounded-full bg-[#1a73e8] text-white text-xs font-bold cursor-pointer flex items-center justify-center">R</button>
      </div>
    </header>

    <!-- 3-COLUMN WORKSPACE -->
    <div class="flex flex-1 min-h-0 overflow-hidden">
      <!-- 1. LEFT SIDEBAR -->
      <aside class="w-44 shrink-0 bg-white border-r border-slate-200 flex flex-col py-2.5 select-none overflow-y-auto">
        <div class="px-3 mb-2.5">
          <button type="button" id="asDeployPill" onclick="window.__asToggleDeploy()" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-emerald-300 bg-emerald-50 text-emerald-700 cursor-pointer">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span id="asDeployLabel">Deployed</span>
          </button>
        </div>

        <nav id="asSideNav" class="space-y-0.5 px-1.5 text-[12px] font-medium text-slate-600"></nav>
      </aside>

      <!-- 2. CENTER EDITOR -->
      <div class="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
        <div id="asSubTabs" class="flex items-center gap-1 px-4 border-b border-slate-200 bg-white shrink-0 h-11 text-[12px] font-semibold overflow-x-auto"></div>
        <div id="asContent" class="flex-1 overflow-auto p-5 bg-white"></div>
      </div>

      <!-- 3. RIGHT CONTEXT PANE (LIVE PREVIEW / SETTINGS / OVERVIEW) -->
      <aside id="asRightPane" class="w-[390px] max-w-[42vw] shrink-0 border-l border-slate-200 bg-[#f8f9fa] flex flex-col overflow-hidden"></aside>
    </div>
  </section>

  <!-- Modal New Table -->
  <div id="asTableModal" class="hidden fixed inset-0 z-[1600] bg-slate-950/45 flex items-center justify-center p-4">
    <div class="w-full max-w-[380px] bg-white rounded-lg border border-slate-300 shadow-2xl overflow-hidden text-[12px]">
      <div class="px-4 py-2.5 bg-[#1a73e8] text-white flex items-center justify-between font-bold">
        <span>New Table</span>
        <button type="button" onclick="document.getElementById('asTableModal').classList.add('hidden')" class="cursor-pointer">✕</button>
      </div>
      <div class="p-4 space-y-3">
        <div>
          <label class="block font-bold text-slate-700 mb-1">Table Name</label>
          <input id="asTblName" type="text" class="w-full px-2.5 py-1.5 border border-slate-300 rounded" placeholder="mis. Promo_Outlet" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Source</label>
            <input id="asTblSource" type="text" class="w-full px-2.5 py-1.5 border border-slate-300 rounded" value="Cloudflare D1" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1">Qualifier</label>
            <input id="asTblQual" type="text" class="w-full px-2.5 py-1.5 border border-slate-300 rounded" placeholder="nama_tabel" />
          </div>
        </div>
        <div class="pt-2 border-t border-slate-200 flex justify-end gap-2">
          <button type="button" onclick="document.getElementById('asTableModal').classList.add('hidden')" class="px-3 py-1.5 rounded bg-slate-100 text-slate-700 font-bold cursor-pointer">Cancel</button>
          <button type="button" onclick="window.__asCreateTable()" class="px-4 py-1.5 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">Add Table</button>
        </div>
      </div>
    </div>
  </div>
  `;

  function renderSideNav() {
    const navEl = document.getElementById('asSideNav');
    if (!navEl) return;
    const warnDot = st.warnings.length > 0 ? '<span class="ml-1.5 w-2 h-2 rounded-full bg-amber-400 inline-block"></span>' : '';
    const items = [
      { id: 'home', icon: '⌂', label: 'Home' },
      { id: 'info', icon: 'ⓘ', label: 'Info', extra: warnDot },
      { id: 'data', icon: '🗄', label: 'Data' },
      { id: 'ux', icon: '▤', label: 'UX' },
      { id: 'behavior', icon: '⇄', label: 'Behavior' },
      { id: 'automation', icon: '🤖', label: 'Automation' },
      { id: 'chat', icon: '💬', label: 'Chat apps' },
      { id: 'security', icon: '🛡', label: 'Security' },
      { id: 'intelligence', icon: '💡', label: 'Intelligence' },
      { sep: true },
      { id: 'manage', icon: '⚙', label: 'Manage' }
    ];
    navEl.innerHTML = items.map(it => {
      if (it.sep) return '<div class="my-2 border-t border-slate-200"></div>';
      const active = nav === it.id;
      return `<button type="button" onclick="window.__asNav('${it.id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-left cursor-pointer transition ${active ? 'bg-[#e8f0fe] text-[#1967d2] font-semibold' : 'hover:bg-slate-100 text-slate-600'}">
        <span class="w-4 text-center text-[13px]">${it.icon}</span>
        <span class="truncate flex-1">${it.label}${it.extra || ''}</span>
      </button>`;
    }).join('');
  }

  function renderSubTabs() {
    const el = document.getElementById('asSubTabs');
    if (!el) return;
    const tabs = SUB_TABS[nav] || [];
    if (tabs.length === 0) {
      el.innerHTML = `<span class="text-slate-600 font-semibold capitalize">${nav}</span>`;
      return;
    }
    el.innerHTML = tabs.map(t => {
      const act = subTab === t.id;
      return `<button type="button" onclick="window.__asSub('${t.id}')" class="h-full px-3 border-b-2 transition cursor-pointer whitespace-nowrap ${act ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-slate-500 hover:text-slate-800'}">${t.label}${t.id === 'errors' && st.warnings.length ? ` <span class="ml-1 w-1.5 h-1.5 rounded-full bg-amber-400 inline-block"></span>` : ''}</button>`;
    }).join('');
  }

  function renderRightPane() {
    const pane = document.getElementById('asRightPane');
    if (!pane) return;

    if (nav === 'automation') {
      pane.innerHTML = `
        <div class="flex items-center justify-between px-3 py-2 bg-white border-b border-slate-200 text-slate-500">
          <div class="flex items-center gap-2 text-xs font-semibold"><span>⚙ Automation settings</span></div>
          <button type="button" onclick="window.__asOpenTab()" class="w-7 h-7 rounded hover:bg-slate-100 cursor-pointer">↗</button>
        </div>
        <div class="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-500">
          <div class="w-20 h-20 rounded-xl bg-gradient-to-tr from-sky-100 to-blue-50 border border-sky-200 flex items-center justify-center text-3xl mb-3">📄</div>
          <div class="text-[12.5px] font-semibold text-slate-600">Automation settings</div>
          <p class="text-[11px] text-slate-400 mt-1">Pilih Bot di panel tengah untuk mengatur Event, Process, dan Task.</p>
        </div>
      `;
      return;
    }

    if (nav === 'chat') {
      pane.innerHTML = `
        <div class="flex items-center justify-between px-3 py-2 bg-white border-b border-slate-200 text-slate-600">
          <span class="text-xs font-semibold">💬 Chat app overview</span>
        </div>
        <div class="flex-1 overflow-auto p-4 space-y-4 text-[11.5px] text-slate-600">
          <div>
            <div class="font-bold text-slate-800 mb-1">First message</div>
            <p class="text-slate-500 leading-relaxed">Bot mengirim kartu menu utama ketika pertama kali ditambahkan ke ruang obrolan atau dashboard.</p>
          </div>
          <div class="p-3 bg-white border border-slate-200 rounded-lg shadow-xs space-y-2">
            <div class="font-bold text-[#1a73e8]">${esc(st.chatApp.botName)}</div>
            <div class="text-[10.5px] text-slate-500">Status: ${st.chatApp.enabled ? '<span class="text-emerald-600 font-bold">Aktif</span>' : '<span class="text-slate-400">Belum diaktifkan</span>'}</div>
            <div class="flex gap-1.5"><span class="px-2 py-0.5 bg-slate-100 rounded text-[10px]">/help</span><span class="px-2 py-0.5 bg-slate-100 rounded text-[10px]">/sync</span><span class="px-2 py-0.5 bg-slate-100 rounded text-[10px]">/status</span></div>
          </div>
        </div>
      `;
      return;
    }

    const base = PREVIEW_SIZES[previewDev] || PREVIEW_SIZES.mobile;
    const w = previewRotated ? base.h : base.w;
    const h = previewRotated ? base.w : base.h;
    const isFsLaptop = previewFs && previewDev === 'laptop';

    pane.innerHTML = `
      <div class="flex items-center justify-between px-3 py-2 bg-white border-b border-slate-200 shrink-0">
        <div class="flex items-center gap-1">
          <button type="button" onclick="window.__asPrevDev('mobile')" title="Mobile" class="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer ${previewDev === 'mobile' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'text-slate-600 hover:bg-slate-100'}">▯</button>
          <button type="button" onclick="window.__asPrevDev('tablet')" title="Tablet" class="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer ${previewDev === 'tablet' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'text-slate-600 hover:bg-slate-100'}">▤</button>
          <button type="button" onclick="window.__asPrevDev('laptop')" title="Laptop" class="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer ${previewDev === 'laptop' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'text-slate-600 hover:bg-slate-100'}">💻</button>
        </div>
        <div class="flex items-center gap-1.5 text-slate-600">
          <label class="inline-flex items-center gap-1 text-[11px] cursor-pointer mr-1">
            <input type="checkbox" ${previewEditToggle ? 'checked' : ''} onchange="window.__asTogglePrevEdit(this.checked)" />
            <span>Edit</span>
          </label>
          <button type="button" onclick="window.__asRotate()" title="Rotate" class="w-7 h-7 rounded-full hover:bg-slate-100 cursor-pointer">↻</button>
          <button type="button" onclick="window.__asFs()" title="Fullscreen Preview" class="w-7 h-7 rounded-full hover:bg-slate-100 cursor-pointer">${previewFs ? '✕' : '⛶'}</button>
          <button type="button" onclick="window.__asOpenTab()" title="Buka di Tab Baru" class="w-7 h-7 rounded-full hover:bg-slate-100 cursor-pointer">↗</button>
        </div>
      </div>

      <div class="flex-1 overflow-auto flex items-start justify-center p-3 bg-[#f1f3f4]">
        <div id="asPrevBox" class="bg-white rounded shadow-[0_8px_28px_rgba(15,23,42,0.16)] border border-slate-300 overflow-hidden transition-all duration-200 shrink-0" style="width:${isFsLaptop ? '100%' : w + 'px'};height:${isFsLaptop ? '100%' : h + 'px'};">
          <iframe
            id="asPrevIframe"
            class="w-full h-full border-0 bg-white"
            title="Q-MAPS Live Preview"
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads"
            src="${window.location.origin + window.location.pathname}?preview=1"
          ></iframe>
        </div>
      </div>

      <div class="px-3 py-2.5 bg-white border-t border-slate-200 shrink-0 space-y-1.5">
        <div class="text-[11px] font-semibold text-slate-600">Preview app as <span class="text-slate-400">ⓘ</span></div>
        <div class="flex items-center gap-2">
          <input id="asPrevNik" type="text" placeholder="NIK User..." class="flex-1 px-2.5 py-1.5 text-[11.5px] border border-slate-300 rounded focus:outline-none focus:border-[#1a73e8]" />
          <button type="button" onclick="window.__asReloadPrev()" class="px-3 py-1.5 text-[11.5px] font-semibold rounded bg-slate-100 hover:bg-[#e8f0fe] text-slate-700 hover:text-[#1a73e8] border border-slate-300 cursor-pointer">Apply</button>
        </div>
        <div class="text-[10.5px] text-slate-500">View: <span class="text-[#1a73e8] font-semibold">${esc(st.views[0]?.name || 'Home')}</span> &nbsp;|&nbsp; Size: <span class="font-mono">${w}×${h}</span></div>
      </div>
    `;
  }

  function renderContent() {
    const el = document.getElementById('asContent');
    if (!el) return;

    // HOME
    if (nav === 'home') {
      el.innerHTML = `
        <h2 class="text-lg font-bold text-slate-800 mb-3">Q-MAPS Studio Workspace</h2>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <div onclick="window.__asNav('data')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-2xl font-extrabold text-[#1a73e8]">${st.tables.length}</div><div class="text-xs text-slate-500">Tables</div></div>
          <div onclick="window.__asNav('ux')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-2xl font-extrabold text-emerald-600">${st.views.length}</div><div class="text-xs text-slate-500">UX Views</div></div>
          <div onclick="window.__asNav('behavior')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-2xl font-extrabold text-indigo-600">${st.actions.length}</div><div class="text-xs text-slate-500">Actions</div></div>
          <div onclick="window.__asNav('automation')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-2xl font-extrabold text-amber-600">${st.bots.length}</div><div class="text-xs text-slate-500">Automation Bots</div></div>
        </div>
        <p class="text-xs text-slate-500">Pilih menu di sebelah kiri untuk mengedit struktur data, tampilan UX, action, keamanan, dan melihat hasilnya secara langsung di panel preview kanan.</p>
      `;
      return;
    }

    // INFO
    if (nav === 'info') {
      if (subTab === 'dashboard') {
        el.innerHTML = `
          ${st.warnings.length ? `<div onclick="window.__asSub('errors')" class="mb-4 px-3.5 py-2.5 rounded bg-[#fef7e0] border border-[#f9e3a2] text-[12px] text-amber-900 flex items-center gap-2 cursor-pointer"><span>⚠</span><span>Your app has <strong>${st.warnings.length} warnings</strong></span></div>` : ''}
          <div class="p-5 rounded-lg bg-[#f1f3f4] flex flex-wrap items-center gap-4 mb-5">
            <img src="${esc(st.app.logo)}" alt="logo" class="w-12 h-12 object-contain bg-white rounded p-1 border border-slate-200" />
            <div class="min-w-0">
              <div class="flex items-baseline gap-2.5">
                <span class="text-2xl font-semibold text-slate-800">${esc(st.app.name)}</span>
                <span class="text-xs font-mono text-slate-500">${esc(st.app.version)}</span>
              </div>
              <div class="mt-1 flex flex-wrap gap-3 text-[11.5px] font-semibold text-[#1a73e8]">
                <button type="button" onclick="window.__asSub('properties')" class="hover:underline cursor-pointer">Edit logo</button>
                <button type="button" onclick="window.__asEditAppName()" class="hover:underline cursor-pointer">Edit name</button>
                <button type="button" onclick="window.__asSub('properties')" class="hover:underline cursor-pointer">Edit description</button>
              </div>
            </div>
          </div>
          <div class="flex flex-col items-start gap-2.5">
            <button type="button" onclick="window.__asNav('manage')" class="px-4 py-2 text-[12px] font-semibold text-[#1a73e8] bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">👥 App usage</button>
            <button type="button" onclick="window.openSystemArchitectureModule && window.openSystemArchitectureModule()" class="px-4 py-2 text-[12px] font-semibold text-[#1a73e8] bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">📊 App performance (System Arch)</button>
            <button type="button" onclick="window.__asNav('manage')" class="px-4 py-2 text-[12px] font-semibold text-[#1a73e8] bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">⎇ Earlier versions</button>
            <button type="button" onclick="window.__asNav('security')" class="px-4 py-2 text-[12px] font-semibold text-[#1a73e8] bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">🛒 Plan requirements</button>
          </div>
        `;
      } else if (subTab === 'properties') {
        el.innerHTML = `
          <p class="text-[12px] text-slate-600 mb-3">These properties provide information about the app.</p>
          <div class="space-y-2.5 max-w-3xl">
            <details open class="border border-slate-200 rounded-md bg-white">
              <summary class="px-4 py-3 text-[13px] font-semibold text-slate-700 cursor-pointer">App Properties</summary>
              <div class="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3 text-[12px]">
                <div><label class="block font-semibold text-slate-600 mb-1">App Name</label><input type="text" value="${esc(st.app.name)}" onchange="window.__asSetApp('name',this.value)" class="w-full px-3 py-1.5 border border-slate-300 rounded" /></div>
                <div><label class="block font-semibold text-slate-600 mb-1">Short Description</label><textarea onchange="window.__asSetApp('description',this.value)" class="w-full px-3 py-1.5 border border-slate-300 rounded" rows="2">${esc(st.app.description)}</textarea></div>
              </div>
            </details>
            <details class="border border-slate-200 rounded-md bg-white">
              <summary class="px-4 py-3 text-[13px] font-semibold text-slate-700 cursor-pointer">Information for App Users</summary>
              <div class="px-4 pb-4 pt-3 border-t border-slate-100 text-[12px] text-slate-500">Menampilkan info versi <strong>${esc(st.app.version)}</strong> dan akses login NIK + biometrik wajah.</div>
            </details>
            <details class="border border-slate-200 rounded-md bg-white">
              <summary class="px-4 py-3 text-[13px] font-semibold text-slate-700 cursor-pointer">App Documentation</summary>
              <div class="px-4 pb-4 pt-3 border-t border-slate-100 text-[12px] text-slate-500">Terintegrasi dengan Cloudflare D1 API (<code>https://ktng.asia/api/*</code>) dan Leaflet Map Engine.</div>
            </details>
          </div>
        `;
      } else if (subTab === 'errors') {
        el.innerHTML = `
          <p class="text-[12px] text-slate-600 mb-3">Please fix any errors or warnings that are shown here as you edit the app definition.</p>
          <h3 class="text-base font-semibold text-slate-700 mb-3">Warnings</h3>
          <div class="space-y-2.5">
            ${st.warnings.map((w, i) => `
              <div class="px-4 py-3 rounded bg-[#fef7e0] border border-[#f9e3a2] flex items-center justify-between gap-3 text-[12px] text-amber-900">
                <div><strong>⚠</strong> &nbsp;${esc(w.text)}</div>
                <div class="flex items-center gap-3 shrink-0">
                  <button type="button" onclick="alert('${esc(w.detail)}')" class="text-amber-800 hover:underline font-semibold cursor-pointer">More info</button>
                  <button type="button" onclick="window.__asDismissWarn(${i})" class="text-slate-500 hover:text-slate-800 font-bold cursor-pointer">✕</button>
                </div>
              </div>
            `).join('') || '<div class="p-4 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">✓ Tidak ada error atau warning.</div>'}
          </div>
        `;
      } else {
        // SPEC (List / Graph View seperti screenshot AppSheet)
        el.innerHTML = `
          <div class="flex items-center gap-2 mb-4">
            <div class="inline-flex border border-slate-300 rounded overflow-hidden">
              <button type="button" onclick="window.__asSpecMode('list')" class="px-2.5 py-1 text-xs cursor-pointer ${specMode === 'list' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'bg-white text-slate-600'}">☰</button>
              <button type="button" onclick="window.__asSpecMode('graph')" class="px-2.5 py-1 text-xs border-l border-slate-300 cursor-pointer ${specMode === 'graph' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'bg-white text-slate-600'}">◈</button>
            </div>
            <span class="text-xs text-slate-500">${specMode === 'graph' ? 'Graph view (Tables & Slices)' : 'List view'}</span>
          </div>
          ${specMode === 'graph' ? `
            <div class="relative w-full min-h-[380px] border border-slate-100 rounded-lg bg-white overflow-auto p-6">
              <div class="flex flex-wrap items-center justify-center gap-10">
                ${st.tables.map(t => {
                  const relSlices = st.slices.filter(s => s.sourceTable === t.name);
                  return `<div class="flex flex-col items-center gap-4">
                    <div class="w-16 h-16 bg-[#4c8bf5] rounded shadow-md flex items-center justify-center text-white text-[10px] font-bold text-center px-1">${esc(t.name)}</div>
                    ${relSlices.length ? `<div class="flex gap-5 pt-2 border-t border-slate-300">
                      ${relSlices.map(s => `<div class="flex flex-col items-center gap-1"><div class="w-11 h-11 bg-[#2cc5d6] rotate-45 shadow-sm flex items-center justify-center"><span class="-rotate-45 text-[8px] text-white font-bold text-center leading-tight">${esc(s.name)}</span></div></div>`).join('')}
                    </div>` : ''}
                  </div>`;
                }).join('')}
              </div>
            </div>
          ` : `
            <table class="w-full border-collapse text-[12px]">
              <thead><tr class="bg-slate-50 text-left text-slate-600"><th class="p-2 border border-slate-200">Name</th><th class="p-2 border border-slate-200">Type</th><th class="p-2 border border-slate-200">Source</th></tr></thead>
              <tbody>
                ${st.tables.map(t => `<tr><td class="p-2 border border-slate-200 font-semibold">${esc(t.name)}</td><td class="p-2 border border-slate-200">Table</td><td class="p-2 border border-slate-200">${esc(t.source)}</td></tr>`).join('')}
                ${st.slices.map(s => `<tr><td class="p-2 border border-slate-200 font-semibold">${esc(s.name)}</td><td class="p-2 border border-slate-200">Slice</td><td class="p-2 border border-slate-200">${esc(s.sourceTable)}</td></tr>`).join('')}
              </tbody>
            </table>
          `}
        `;
      }
      return;
    }

    // DATA
    if (nav === 'data') {
      if (subTab === 'tables') {
        const filtered = st.tables.filter(t => !tableSearch || `${t.name} ${t.source} ${t.qualifier}`.toLowerCase().includes(tableSearch.toLowerCase()));
        el.innerHTML = `
          <p class="text-[12px] text-slate-600 mb-3">Add new tables and modify table properties in this pane.</p>
          <div class="flex flex-wrap gap-2.5 mb-4">
            <button type="button" onclick="document.getElementById('asTableModal').classList.remove('hidden')" class="w-28 h-20 rounded-md border border-slate-300 bg-white hover:border-[#1a73e8] flex flex-col items-center justify-center gap-1 text-[#1a73e8] font-semibold text-[11.5px] cursor-pointer shadow-xs">
              <span class="text-2xl leading-none font-light">+</span><span>New Table</span>
            </button>
            ${st.quickTables.map((q, i) => `
              <div onclick="window.__asQuickTable(${i})" class="relative w-36 h-20 rounded-md border border-slate-200 bg-white hover:border-[#1a73e8] p-2.5 flex flex-col justify-center cursor-pointer shadow-xs">
                <button type="button" onclick="event.stopPropagation(); window.__asDismissQuick(${i})" class="absolute top-1 right-2 text-slate-400 hover:text-slate-700 text-xs cursor-pointer">×</button>
                <div class="text-[11.5px] font-bold text-slate-700 truncate">Add Table "${esc(q.name)}"</div>
                <div class="text-[10.5px] text-slate-400 truncate">From "${esc(q.source)}"</div>
              </div>
            `).join('')}
          </div>
          <input type="text" value="${esc(tableSearch)}" oninput="window.__asTableSearch(this.value)" placeholder="🔍  Search tables" class="w-full mb-4 px-3 py-2 text-[12px] border border-slate-200 rounded bg-slate-50 focus:bg-white focus:outline-none focus:border-[#1a73e8]" />
          <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            ${filtered.map(t => `
              <div onclick="window.__asInspectTable('${t.id}')" class="rounded-md border border-slate-200 hover:border-[#1a73e8] hover:shadow-md bg-white p-3.5 cursor-pointer transition">
                <div class="flex items-start gap-2.5">
                  <span class="w-7 h-7 rounded bg-slate-100 text-slate-600 inline-flex items-center justify-center shrink-0">▤</span>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between"><span class="text-[13px] font-bold text-slate-800 truncate">${esc(t.name)}</span><button type="button" onclick="event.stopPropagation(); window.__asDelTable('${t.id}')" class="text-slate-300 hover:text-rose-500 text-xs cursor-pointer">✕</button></div>
                    <div class="text-[10.5px] text-slate-400 mt-0.5">source: <span class="text-slate-600">${esc(t.source)}</span> &nbsp;qualifier: <span class="text-slate-600">${esc(t.qualifier)}</span><br/>datasource: <span class="text-slate-600">${esc(t.datasource)}</span> • ${t.columns.length} cols</div>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        `;
      } else if (subTab === 'columns') {
        const tbl = st.tables.find(t => t.id === selectedTableId) || st.tables[0];
        if (!tbl) { el.innerHTML = '<p class="text-xs text-slate-500">Belum ada tabel.</p>'; return; }
        selectedTableId = tbl.id;
        el.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div class="flex items-center gap-2"><span class="text-xs font-bold">Table:</span><select onchange="window.__asPickTable(this.value)" class="px-2.5 py-1 text-xs font-bold border border-slate-300 rounded">${st.tables.map(t => `<option value="${t.id}" ${t.id === tbl.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
            <button type="button" onclick="window.__asAddCol('${tbl.id}')" class="px-3 py-1 rounded bg-[#1a73e8] text-white text-xs font-bold cursor-pointer">+ Add Column</button>
          </div>
          <table class="w-full border-collapse text-[11.5px]">
            <thead><tr class="bg-slate-50 text-left text-slate-600"><th class="p-2 border border-slate-200">Name</th><th class="p-2 border border-slate-200">Type</th><th class="p-2 border border-slate-200 text-center">KEY</th><th class="p-2 border border-slate-200 text-center">LABEL</th><th class="p-2 border border-slate-200 text-center">REQ</th><th class="p-2 border border-slate-200 text-center">Del</th></tr></thead>
            <tbody>
              ${tbl.columns.map((c, ci) => `<tr>
                <td class="p-1.5 border border-slate-200"><input type="text" value="${esc(c.name)}" onchange="window.__asUpdCol('${tbl.id}',${ci},'name',this.value)" class="w-full px-2 py-1 border border-slate-200 rounded" /></td>
                <td class="p-1.5 border border-slate-200"><select onchange="window.__asUpdCol('${tbl.id}',${ci},'type',this.value)" class="w-full px-2 py-1 border border-slate-200 rounded">${['Text','Number','Date','LatLong','Image','Enum','Ref','Yes/No'].map(tp => `<option ${c.type === tp ? 'selected' : ''}>${tp}</option>`).join('')}</select></td>
                <td class="p-1.5 border border-slate-200 text-center"><input type="checkbox" ${c.key ? 'checked' : ''} onchange="window.__asUpdCol('${tbl.id}',${ci},'key',this.checked)" /></td>
                <td class="p-1.5 border border-slate-200 text-center"><input type="checkbox" ${c.label ? 'checked' : ''} onchange="window.__asUpdCol('${tbl.id}',${ci},'label',this.checked)" /></td>
                <td class="p-1.5 border border-slate-200 text-center"><input type="checkbox" ${c.required ? 'checked' : ''} onchange="window.__asUpdCol('${tbl.id}',${ci},'required',this.checked)" /></td>
                <td class="p-1.5 border border-slate-200 text-center"><button type="button" onclick="window.__asDelCol('${tbl.id}',${ci})" class="text-rose-500 font-bold cursor-pointer">✕</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
        `;
      } else if (subTab === 'slices') {
        el.innerHTML = `
          <div class="flex justify-between items-center mb-3"><p class="text-xs text-slate-600">Subsets of table rows and columns.</p><button type="button" onclick="window.__asAddSlice()" class="px-3 py-1 rounded bg-[#1a73e8] text-white text-xs font-bold cursor-pointer">+ New Slice</button></div>
          <div class="space-y-2.5">${st.slices.map((s, i) => `
            <div class="p-3 border border-slate-200 rounded-md bg-white flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div><div class="font-bold text-slate-800">${esc(s.name)}</div><div class="text-[10.5px] text-slate-500 font-mono">Table: ${esc(s.sourceTable)} • Filter: ${esc(s.filter)}</div></div>
              <button type="button" onclick="window.__asDelSlice(${i})" class="text-rose-500 text-xs font-bold cursor-pointer">Delete</button>
            </div>
          `).join('')}</div>
        `;
      } else {
        el.innerHTML = `<div class="p-4 border border-slate-200 rounded text-xs text-slate-600">Opsi Sinkronisasi Data: <strong>Cloudflare D1 Enterprise API</strong> (cache sesi aktif).</div>`;
      }
      return;
    }

    // UX
    if (nav === 'ux') {
      if (subTab === 'views') {
        const vw = st.views.find(v => v.id === selectedViewId) || st.views[0];
        if (vw) selectedViewId = vw.id;
        el.innerHTML = `
          ${vw ? `
          <div class="border border-slate-200 rounded-md bg-white mb-5 overflow-hidden">
            <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div><div class="text-[13px] font-bold text-slate-800">⌂ ${esc(vw.name)}</div><div class="text-[10.5px] text-slate-500">${esc(vw.position)} &nbsp;type: ${esc(vw.type)}</div></div>
              <button type="button" onclick="window.__asAddView()" class="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 rounded bg-white hover:bg-slate-50 cursor-pointer">+ New View</button>
            </div>
            <div class="p-4 space-y-4 text-[12px]">
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center">
                <div class="font-semibold text-slate-700">View name</div>
                <input type="text" value="${esc(vw.name)}" onchange="window.__asUpdView('${vw.id}','name',this.value)" class="max-w-xs px-2.5 py-1.5 border border-slate-300 rounded bg-slate-50" />
              </div>
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-start">
                <div class="font-semibold text-slate-700">View type</div>
                <div class="flex flex-wrap gap-1.5">
                  ${['calendar','deck','table','gallery','detail','map','chart','dashboard','form'].map(tp => `
                    <button type="button" onclick="window.__asUpdView('${vw.id}','type','${tp}')" class="w-16 py-1.5 rounded border text-[10.5px] capitalize cursor-pointer ${vw.type === tp ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'border-slate-200 bg-white text-slate-600'}">${tp}</button>
                  `).join('')}
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center">
                <div class="font-semibold text-slate-700">Position</div>
                <div class="inline-flex border border-slate-300 rounded overflow-hidden">
                  ${['first','next','middle','later','last','menu','ref'].map(pos => `
                    <button type="button" onclick="window.__asUpdView('${vw.id}','position','${pos}')" class="px-2.5 py-1 text-[11px] border-l first:border-l-0 border-slate-300 cursor-pointer ${vw.position === pos ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">${pos}</button>
                  `).join('')}
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center">
                <div class="font-semibold text-slate-700">Interactive mode</div>
                <input type="checkbox" ${vw.interactive ? 'checked' : ''} onchange="window.__asUpdView('${vw.id}','interactive',this.checked)" />
              </div>
            </div>
          </div>` : ''}
          <div class="text-[12px] font-bold text-slate-600 mb-2">All Views</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            ${st.views.map(v => `
              <div onclick="window.__asPickView('${v.id}')" class="p-3 border rounded-md cursor-pointer ${v.id === selectedViewId ? 'border-[#1a73e8] bg-[#e8f0fe]/40' : 'border-slate-200 bg-white hover:border-slate-300'}">
                <div class="text-[12px] font-bold text-slate-800">${esc(v.name)}</div>
                <div class="text-[10.5px] text-slate-500">data: ${esc(v.data)} • type: ${esc(v.type)}</div>
              </div>
            `).join('')}
          </div>
        `;
      } else if (subTab === 'menu') {
        const cfg = loadMenuCfg();
        const leaves = Array.from(document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]'))
          .map(b => ({ key: b.getAttribute('data-sidebar-leaf') || '', label: (b.innerText || b.textContent || '').replace(/[≡📹🎮◈▤]/g, '').trim() }))
          .filter(x => x.key && x.key !== 'system-arch' && x.key !== 'qmaps-studio');
        el.innerHTML = `
          <p class="text-xs text-slate-600 mb-3">Kontrol langsung visibilitas (ON/OFF) &amp; label menu sidebar Q-MAPS utama.</p>
          <div class="space-y-2">${leaves.map(l => {
            const nid = `menu_${l.key.replace(/[^a-zA-Z0-9_]/g, '_')}`;
            const cur = cfg[nid] || { enabled: true, customLabel: '' };
            return `<div class="flex items-center justify-between gap-3 p-2.5 border border-slate-200 rounded bg-white">
              <div class="flex-1 min-w-0"><div class="text-[10px] font-mono text-slate-400">${nid}</div><input type="text" value="${esc(cur.customLabel || l.label)}" onchange="window.__asSaveMenu('${nid}', ${cur.enabled !== false}, this.value)" class="w-full px-2 py-1 text-xs font-semibold border border-slate-200 rounded mt-0.5" /></div>
              <label class="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"><input type="checkbox" ${cur.enabled !== false ? 'checked' : ''} onchange="window.__asSaveMenu('${nid}', this.checked, '${esc(cur.customLabel || '')}')" /><span class="${cur.enabled !== false ? 'text-emerald-600' : 'text-rose-500'}">${cur.enabled !== false ? 'ON' : 'OFF'}</span></label>
            </div>`;
          }).join('')}</div>
        `;
      } else {
        el.innerHTML = `<div class="p-4 border border-slate-200 rounded text-xs text-slate-500">Pengaturan tema <strong>${esc(subTab.toUpperCase())}</strong> dapat disesuaikan langsung lewat bar bawah Q-MAPS Portal.</div>`;
      }
      return;
    }

    // BEHAVIOR
    if (nav === 'behavior') {
      if (subTab === 'actions') {
        const act = st.actions.find(a => a.id === selectedActionId) || st.actions[0];
        if (act) selectedActionId = act.id;
        el.innerHTML = `
          ${act ? `
          <div class="border border-slate-200 rounded-md bg-white mb-5 overflow-hidden">
            <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div><div class="text-[13px] font-bold text-slate-800">${esc(act.name)}</div><div class="text-[10.5px] text-slate-500">effect: ${esc(act.type)}</div></div>
              <button type="button" onclick="window.__asAddAction()" class="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 rounded bg-white cursor-pointer">+ New Action</button>
            </div>
            <div class="p-4 space-y-3 text-[12px]">
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center"><div class="font-semibold text-slate-700">Action name</div><input type="text" value="${esc(act.name)}" onchange="window.__asUpdAct('${act.id}','name',this.value)" class="max-w-sm px-2.5 py-1.5 border border-slate-300 rounded" /></div>
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center"><div class="font-semibold text-slate-700">For a record of this table</div><select onchange="window.__asUpdAct('${act.id}','table',this.value)" class="max-w-xs px-2.5 py-1.5 border border-slate-300 rounded">${st.tables.map(t => `<option ${t.name === act.table ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center"><div class="font-semibold text-slate-700">Target (Formula)</div><input type="text" value="${esc(act.target)}" onchange="window.__asUpdAct('${act.id}','target',this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11px] text-[#1a73e8]" /></div>
              <div class="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center"><div class="font-semibold text-slate-700">Position</div><div class="inline-flex border border-slate-300 rounded overflow-hidden">${['Primary','Prominent','Inline','Hide'].map(p => `<button type="button" onclick="window.__asUpdAct('${act.id}','position','${p}')" class="px-3 py-1 text-[11px] border-l first:border-l-0 border-slate-300 cursor-pointer ${act.position === p ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">${p}</button>`).join('')}</div></div>
            </div>
          </div>` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            ${st.actions.map(a => `<div onclick="window.__asPickAct('${a.id}')" class="p-3 border rounded-md cursor-pointer ${a.id === selectedActionId ? 'border-[#1a73e8] bg-[#e8f0fe]/40' : 'border-slate-200 bg-white'}"><div class="text-[12px] font-bold">${esc(a.name)}</div><div class="text-[10.5px] text-slate-500">${esc(a.table)} • ${esc(a.position)}</div></div>`).join('')}
          </div>
        `;
      } else {
        el.innerHTML = `<div class="p-4 border border-slate-200 rounded text-xs text-slate-600">Service Worker (<code>sw.js</code>) aktif untuk caching aset statis &amp; pemulihan cepat.</div>`;
      }
      return;
    }

    // AUTOMATION
    if (nav === 'automation') {
      el.innerHTML = `
        <p class="text-[12px] text-slate-600 mb-3">A <strong>Bot</strong> defines the automation you want Q-MAPS to run — when something happens (Events), do some set of activities (Tasks/Processes).</p>
        <div class="flex flex-wrap gap-2.5 mb-5">
          <button type="button" onclick="window.__asAddBot()" class="w-28 h-20 rounded-md border border-slate-300 bg-white hover:border-[#1a73e8] flex flex-col items-center justify-center gap-1 text-[#1a73e8] font-semibold text-[11.5px] cursor-pointer"><span class="text-2xl font-light">+</span><span>New Bot</span></button>
          ${st.bots.map((b, i) => `<div class="w-48 h-20 rounded-md border border-slate-200 bg-white p-2.5 flex flex-col justify-between text-[11px]"><div><div class="font-bold text-slate-800 truncate">${esc(b.name)}</div><div class="text-[10px] text-slate-500 truncate">${esc(b.event)}</div></div><div class="flex justify-between items-center"><span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9.5px] font-bold">${esc(b.status)}</span><button type="button" onclick="window.__asDelBot(${i})" class="text-rose-500 text-[10px] font-bold cursor-pointer">Delete</button></div></div>`).join('')}
        </div>
        <div class="p-8 border border-dashed border-slate-300 rounded-lg text-center text-xs text-slate-400">Event &rarr; Process &rarr; Step (Action / Task)</div>
      `;
      return;
    }

    // CHAT APPS
    if (nav === 'chat') {
      el.innerHTML = `
        <div class="p-5 border border-slate-200 rounded-lg bg-white max-w-2xl space-y-4">
          <div class="flex items-start gap-4">
            <div class="w-14 h-14 rounded-xl bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center text-2xl shrink-0">💬</div>
            <div>
              <div class="text-base font-semibold text-[#1a73e8]">Chat app</div>
              <p class="text-xs text-slate-500 mt-1">Hubungkan perintah cepat &amp; notifikasi otomatis ke dalam portal Q-MAPS.</p>
              <button type="button" onclick="window.__asToggleChat()" class="mt-3 px-4 py-1.5 rounded bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold cursor-pointer">${st.chatApp.enabled ? 'Disable Chat App' : 'Create'}</button>
            </div>
          </div>
          <div class="space-y-2 text-xs text-slate-500">
            <div class="px-3 py-2 border border-slate-200 rounded">① Enable</div>
            <div class="px-3 py-2 border border-slate-200 rounded">② Customize</div>
            <div class="px-3 py-2 border border-slate-200 rounded">③ Test</div>
            <div class="px-3 py-2 border border-slate-200 rounded">④ Share</div>
          </div>
        </div>
      `;
      return;
    }

    // SECURITY
    if (nav === 'security') {
      if (subTab === 'signin') {
        el.innerHTML = `
          <p class="text-xs text-slate-600 mb-4">Control who can access the app.</p>
          <div class="max-w-xl space-y-4 text-[12px]">
            <div class="flex items-start justify-between gap-4"><div><div class="font-bold text-slate-800">Require user sign-in?</div><div class="text-[11px] text-slate-500">Wajibkan verifikasi NIK dan biometrik wajah.</div></div><input type="checkbox" ${st.security.requireSignIn ? 'checked' : ''} onchange="window.__asSetSec('requireSignIn',this.checked)" /></div>
            <div class="px-3.5 py-2.5 rounded bg-[#e8f0fe] text-[#1967d2] text-[11.5px]">${st.security.requireSignIn ? 'Akses dilindungi oleh login NIK & Face Biometric.' : 'Perhatian: Mode publik tidak disarankan untuk data produksi.'}</div>
            <div class="flex items-start justify-between gap-4"><div><div class="font-bold text-slate-800">Yes, the data in this app is public</div><div class="text-[11px] text-slate-500">Centang hanya jika aplikasi tidak memuat data rahasia.</div></div><input type="checkbox" ${st.security.dataIsPublic ? 'checked' : ''} onchange="window.__asSetSec('dataIsPublic',this.checked)" /></div>
            <div class="flex items-start justify-between gap-4"><div><div class="font-bold text-slate-800">Yes, I am authorized to set up an insecure app</div><div class="text-[11px] text-slate-500">Otorisasi khusus administrator NIK ${ALLOWED_NIK}.</div></div><input type="checkbox" ${st.security.authorizedInsecure ? 'checked' : ''} onchange="window.__asSetSec('authorizedInsecure',this.checked)" /></div>
          </div>
        `;
      } else {
        el.innerHTML = `<div class="max-w-lg text-[12px] space-y-2"><label class="font-bold text-slate-700 block">Security Filter Expression</label><input type="text" value="${esc(st.security.filterExpr)}" onchange="window.__asSetSec('filterExpr',this.value)" class="w-full px-3 py-2 border border-slate-300 rounded font-mono text-[#1a73e8]" /></div>`;
      }
      return;
    }

    // INTELLIGENCE
    if (nav === 'intelligence') {
      el.innerHTML = `
        <p class="text-xs text-slate-600 mb-3">Create custom machine learning models or assistant commands in your app.</p>
        <button type="button" onclick="window.__asAddModel()" class="w-32 h-20 rounded-md border border-slate-300 bg-white hover:border-[#1a73e8] flex flex-col items-center justify-center gap-1 text-[#1a73e8] font-semibold text-[11px] cursor-pointer mb-4">
          <span class="text-2xl font-light">+</span><span>New Predictive Model</span>
        </button>
        <div class="px-3.5 py-2.5 rounded bg-[#e8f0fe] text-[#1967d2] text-xs">Predictive models allow you to use machine learning to make predictions based on your data. (${st.intelligence.models.length} model terdaftar)</div>
      `;
      return;
    }

    // MANAGE
    el.innerHTML = `
      <div class="max-w-xl space-y-4 text-xs">
        <div class="p-4 border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-between">
          <div><div class="font-bold text-slate-800">Deployment Status</div><div class="text-slate-500">Saat ini: <strong>${st.app.deployed ? 'Deployed (Live)' : 'Draft'}</strong></div></div>
          <button type="button" onclick="window.__asToggleDeploy()" class="px-3 py-1.5 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">Toggle Status</button>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="window.__asExport()" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">⬇ Export Studio JSON</button>
          <button type="button" onclick="window.__asReset()" class="px-4 py-2 rounded bg-rose-100 text-rose-700 font-bold cursor-pointer">↺ Reset Studio Default</button>
        </div>
      </div>
    `;
  }

  function renderAll() {
    document.getElementById('asTopAppName').textContent = st.app.name;
    const pill = document.getElementById('asDeployPill');
    const lbl = document.getElementById('asDeployLabel');
    if (pill && lbl) {
      lbl.textContent = st.app.deployed ? 'Deployed' : 'Draft';
      pill.className = st.app.deployed
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-emerald-300 bg-emerald-50 text-emerald-700 cursor-pointer'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-amber-300 bg-amber-50 text-amber-700 cursor-pointer';
    }
    renderSideNav();
    renderSubTabs();
    renderContent();
    renderRightPane();
    updateTopBarButtons();
  }

  // Global Actions
  window.__asNav = (n) => { nav = n; subTab = (SUB_TABS[n] && SUB_TABS[n][0]?.id) || ''; renderAll(); };
  window.__asSub = (s) => { subTab = s; renderSubTabs(); renderContent(); };
  window.__asSave = saveStateNow;
  window.__asUndo = undo;
  window.__asRedo = redo;
  window.__asToggleDeploy = () => { st.app.deployed = !st.app.deployed; pushChange(); renderAll(); };
  window.__asSetApp = (k, v) => { st.app[k] = v; pushChange(); document.getElementById('asTopAppName').textContent = st.app.name; };
  window.__asEditAppName = () => { const v = prompt('Ubah nama aplikasi:', st.app.name); if (v && v.trim()) { st.app.name = v.trim(); pushChange(); renderAll(); } };
  window.__asDismissWarn = (i) => { st.warnings.splice(i, 1); pushChange(); renderAll(); };
  window.__asSpecMode = (m) => { specMode = m; renderContent(); };
  window.__asTableSearch = (q) => { tableSearch = q; renderContent(); };
  window.__asCreateTable = () => {
    const name = (document.getElementById('asTblName')?.value || '').trim();
    if (!name) return notify('Nama tabel wajib diisi.', 'warning');
    const source = (document.getElementById('asTblSource')?.value || 'Cloudflare D1').trim();
    const qualifier = (document.getElementById('asTblQual')?.value || name.toLowerCase()).trim();
    const id = 'tbl_' + Date.now();
    st.tables.push({ id, name, source, qualifier, datasource: 'D1', access: { read: true, add: true, update: true, delete: false }, columns: [{ name: 'id', type: 'Text', key: true, label: true, required: true }] });
    selectedTableId = id; pushChange();
    document.getElementById('asTableModal').classList.add('hidden');
    renderContent();
  };
  window.__asQuickTable = (i) => { const q = st.quickTables[i]; if (!q) return; st.tables.push({ id: 'tbl_' + Date.now(), name: q.name, source: q.source, qualifier: q.name, datasource: 'D1', access: { read: true, add: true, update: true, delete: false }, columns: [{ name: 'id', type: 'Text', key: true, label: true, required: true }] }); st.quickTables.splice(i, 1); pushChange(); renderContent(); };
  window.__asDismissQuick = (i) => { st.quickTables.splice(i, 1); pushChange(); renderContent(); };
  window.__asInspectTable = (id) => { selectedTableId = id; subTab = 'columns'; renderSubTabs(); renderContent(); };
  window.__asPickTable = (id) => { selectedTableId = id; renderContent(); };
  window.__asDelTable = (id) => { st.tables = st.tables.filter(t => t.id !== id); pushChange(); renderContent(); };
  window.__asAddCol = (id) => { const t = st.tables.find(x => x.id === id); if (t) { t.columns.push({ name: 'col_' + (t.columns.length + 1), type: 'Text', key: false, label: false, required: false }); pushChange(); renderContent(); } };
  window.__asUpdCol = (id, ci, k, v) => { const t = st.tables.find(x => x.id === id); if (t && t.columns[ci]) { t.columns[ci][k] = v; pushChange(); } };
  window.__asDelCol = (id, ci) => { const t = st.tables.find(x => x.id === id); if (t) { t.columns.splice(ci, 1); pushChange(); renderContent(); } };
  window.__asAddSlice = () => { const n = prompt('Nama Slice baru:'); if (!n) return; st.slices.push({ id: 'slc_' + Date.now(), name: n.trim(), sourceTable: st.tables[0]?.name || 'Cust', filter: 'TRUE' }); pushChange(); renderContent(); };
  window.__asDelSlice = (i) => { st.slices.splice(i, 1); pushChange(); renderContent(); };
  window.__asPickView = (id) => { selectedViewId = id; renderContent(); };
  window.__asAddView = () => { const n = prompt('Nama View baru:'); if (!n) return; const id = 'vw_' + Date.now(); st.views.push({ id, name: n.trim(), data: st.tables[0]?.name || 'Cust', type: 'table', position: 'menu', interactive: false }); selectedViewId = id; pushChange(); renderContent(); };
  window.__asUpdView = (id, k, v) => { const vw = st.views.find(x => x.id === id); if (vw) { vw[k] = v; pushChange(); renderContent(); } };
  window.__asSaveMenu = (nid, en, lbl) => { const cfg = loadMenuCfg(); cfg[nid] = { enabled: en, customLabel: String(lbl || '').trim(), updatedAt: Date.now() }; saveMenuCfg(cfg); renderContent(); notify('Menu sidebar diperbarui.'); };
  window.__asPickAct = (id) => { selectedActionId = id; renderContent(); };
  window.__asAddAction = () => { const n = prompt('Nama Action baru:'); if (!n) return; const id = 'act_' + Date.now(); st.actions.push({ id, name: n.trim(), table: st.tables[0]?.name || 'Cust', type: 'External: go to a website', target: '""', position: 'Inline', column: 'id', launchExternal: false }); selectedActionId = id; pushChange(); renderContent(); };
  window.__asUpdAct = (id, k, v) => { const a = st.actions.find(x => x.id === id); if (a) { a[k] = v; pushChange(); renderContent(); } };
  window.__asAddBot = () => { const n = prompt('Nama Bot baru:'); if (!n) return; st.bots.push({ id: 'bot_' + Date.now(), name: n.trim(), event: 'On Data Change', process: 'Default Task', status: 'ON' }); pushChange(); renderContent(); };
  window.__asDelBot = (i) => { st.bots.splice(i, 1); pushChange(); renderContent(); };
  window.__asToggleChat = () => { st.chatApp.enabled = !st.chatApp.enabled; pushChange(); renderAll(); };
  window.__asSetSec = (k, v) => { st.security[k] = v; pushChange(); renderContent(); };
  window.__asAddModel = () => { st.intelligence.models.push({ id: 'm_' + Date.now(), name: 'Model_' + (st.intelligence.models.length + 1) }); pushChange(); renderContent(); };
  window.__asExport = () => { const b = new Blob([JSON.stringify(st, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'qmaps-studio-config.json'; a.click(); };
  window.__asReset = () => { if (!confirm('Reset seluruh Studio ke default?')) return; st = JSON.parse(JSON.stringify(DEFAULT_STATE)); saveStateNow(); renderAll(); };

  // Preview Controls (CSS Overlay Fullscreen — tidak mengganggu web utama)
  window.__asPrevDev = (d) => { previewDev = PREVIEW_SIZES[d] ? d : 'mobile'; previewRotated = false; renderRightPane(); };
  window.__asTogglePrevEdit = (v) => { previewEditToggle = v; };
  window.__asRotate = () => { previewRotated = !previewRotated; renderRightPane(); };
  window.__asOpenTab = () => {
    const nik = (document.getElementById('asPrevNik')?.value || '').trim();
    const base = window.location.origin + window.location.pathname + '?preview=1';
    window.open(nik ? `${base}&previewNik=${encodeURIComponent(nik)}` : base, '_blank', 'noopener,noreferrer');
  };
  window.__asReloadPrev = () => {
    const iframe = document.getElementById('asPrevIframe');
    const nik = (document.getElementById('asPrevNik')?.value || '').trim();
    const base = window.location.origin + window.location.pathname + '?preview=1';
    if (iframe) iframe.src = nik ? `${base}&previewNik=${encodeURIComponent(nik)}` : base;
  };
  window.__asFs = () => {
    const pane = document.getElementById('asRightPane');
    if (!pane) return;
    previewFs = !previewFs;
    if (previewFs) pane.classList.add('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen', 'max-w-none');
    else pane.classList.remove('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen', 'max-w-none');
    renderRightPane();
  };

  window.openQmapsStudioModule = function () {
    if (!isAllowed()) return notify('Akses Studio Editor khusus NIK 20210005.', 'warning');
    if (typeof window.hideAllWorkspaceSections === 'function') window.hideAllWorkspaceSections();

    if (!injected) {
      const mainEl = document.querySelector('#appShell main');
      if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', SHELL_HTML);
      injected = true;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && previewFs) window.__asFs();
      });
    }

    const sec = document.getElementById('tab-qmaps-studio');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    if (typeof window.setSafeText === 'function') {
      window.setSafeText('gnisBreadcrumbTitle', '[STUDIO] System Manager > Q-MAPS AppSheet-Style Studio');
    }
    renderAll();
  };
})();
