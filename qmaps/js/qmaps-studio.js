// =========================================================================
// QMAPS STUDIO — APPSHEET-STYLE DASHBOARD EDITOR (KHUSUS NIK 20210005)
// File: qmaps/js/qmaps-studio.js
// =========================================================================
(function () {
  window.__QMAPS_STUDIO_LOADED__ = true;

  const ALLOWED_NIK = '20210005';
  const STUDIO_KEY = 'qmaps_studio_schema_v1';
  const MENU_CFG_KEY = 'qmaps_live_menu_config_v1';

  const DEFAULT_SCHEMA = {
    deployed: true,
    tables: [
      {
        id: 'tbl_cust', name: 'Cust', source: 'Cloudflare D1', qualifier: 'customers',
        datasource: 'D1', access: { read: true, add: true, update: true, delete: false },
        columns: [
          { name: 'id', type: 'Text', key: true, label: false, required: true },
          { name: 'outlet_name', type: 'Text', key: false, label: true, required: true },
          { name: 'region', type: 'Enum', key: false, label: false, required: true },
          { name: 'latlng', type: 'LatLong', key: false, label: false, required: false }
        ]
      },
      {
        id: 'tbl_users', name: 'Users', source: 'Cloudflare D1', qualifier: 'users',
        datasource: 'D1', access: { read: true, add: true, update: true, delete: false },
        columns: [
          { name: 'nik', type: 'Text', key: true, label: false, required: true },
          { name: 'name', type: 'Text', key: false, label: true, required: true },
          { name: 'position', type: 'Enum', key: false, label: false, required: true },
          { name: 'face_descriptor', type: 'Text', key: false, label: false, required: false }
        ]
      },
      {
        id: 'tbl_visits', name: 'Visits', source: 'Cloudflare D1', qualifier: 'visits',
        datasource: 'D1', access: { read: true, add: true, update: false, delete: false },
        columns: [
          { name: 'visit_id', type: 'Text', key: true, label: false, required: true },
          { name: 'outlet_id', type: 'Ref', key: false, label: false, required: true },
          { name: 'photo_url', type: 'Image', key: false, label: false, required: true },
          { name: 'created_at', type: 'Date', key: false, label: true, required: true }
        ]
      }
    ],
    quickSuggestions: [
      { name: 'link', source: 'routing' },
      { name: 'Produk', source: 'Callsheet' },
      { name: 'home', source: 'routing' },
      { name: 'spin', source: 'routing' }
    ]
  };

  const PREVIEW_SIZES = {
    mobile: { w: 375,  h: 720 },
    tablet: { w: 768,  h: 1024 },
    laptop: { w: 1280, h: 720 }
  };

  let schema = loadSchema();
  let activeNav = 'data';       // info | data | ux | security | manage
  let activeDataTab = 'tables'; // tables | columns | slices | options
  let selectedTableId = schema.tables[0]?.id || null;
  let searchQuery = '';
  let previewDev = 'mobile';
  let previewRotated = false;
  let previewFs = false;
  let injected = false;

  function isAllowed() {
    const nik = String((window.state && window.state.currentUser && window.state.currentUser.nik) || '').trim();
    if (nik) return nik === ALLOWED_NIK;
    try {
      const u = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null');
      return String((u && u.nik) || '').trim() === ALLOWED_NIK;
    } catch (_) { return false; }
  }

  function loadSchema() {
    try {
      const raw = localStorage.getItem(STUDIO_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.tables)) return parsed;
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_SCHEMA));
  }

  function saveSchema() {
    try { localStorage.setItem(STUDIO_KEY, JSON.stringify(schema)); } catch (_) {}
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

  const STUDIO_HTML = `
  <section id="tab-qmaps-studio" class="hidden flex-1 flex-col min-w-0 min-h-0 bg-white overflow-hidden">
    <div class="flex flex-1 min-h-0 overflow-hidden">
      <!-- 1. SIDEBAR KIRI ALA APPSHEET -->
      <aside class="w-44 shrink-0 bg-white border-r border-slate-200 flex flex-col py-3 select-none">
        <div class="px-3 mb-3 flex items-center justify-between">
          <button type="button" id="stDeployBadge" onclick="window.__stToggleDeploy()" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border border-emerald-300 bg-emerald-50 text-emerald-700 cursor-pointer">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Deployed</span>
          </button>
        </div>

        <nav class="flex-1 space-y-0.5 px-2 text-[12px] font-semibold text-slate-600">
          <button type="button" data-st-nav="info" onclick="window.__stSetNav('info')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 cursor-pointer"><span>ⓘ</span><span>Info</span></button>
          <button type="button" data-st-nav="data" onclick="window.__stSetNav('data')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-sky-50 text-sky-700 cursor-pointer"><span>🗄</span><span>Data</span></button>
          <button type="button" data-st-nav="ux" onclick="window.__stSetNav('ux')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 cursor-pointer"><span>▤</span><span>UX (Menu)</span></button>
          <button type="button" data-st-nav="security" onclick="window.__stSetNav('security')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 cursor-pointer"><span>🛡</span><span>Security</span></button>
          <button type="button" data-st-nav="manage" onclick="window.__stSetNav('manage')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-100 cursor-pointer"><span>⚙</span><span>Manage</span></button>
        </nav>

        <div class="px-3 pt-2 border-t border-slate-100 text-[10px] text-slate-400 font-mono">
          Q-MAPS Studio • 20210005
        </div>
      </aside>

      <!-- 2. PANEL EDITOR TENGAH -->
      <div class="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
        <!-- Sub-Tab Atas -->
        <div id="stSubTabBar" class="flex items-center gap-1 px-4 border-b border-slate-200 bg-white shrink-0 h-11 text-[12px] font-bold"></div>
        <!-- Isi Editor Dinamis -->
        <div id="stMainContent" class="flex-1 overflow-auto p-4 bg-white"></div>
      </div>

      <!-- 3. PANEL LIVE PREVIEW KANAN ALA APPSHEET -->
      <aside id="stPreviewPane" class="w-[410px] max-w-[44vw] shrink-0 border-l border-slate-200 bg-[#f8f9fa] flex flex-col overflow-hidden">
        <div class="flex items-center justify-between px-3 py-2 bg-white border-b border-slate-200 shrink-0">
          <div class="flex items-center gap-1">
            <button type="button" data-st-dev="mobile" onclick="window.__stSetPreviewDev('mobile')" title="Mobile" class="w-8 h-8 rounded-full inline-flex items-center justify-center bg-sky-100 text-sky-700 cursor-pointer">▯</button>
            <button type="button" data-st-dev="tablet" onclick="window.__stSetPreviewDev('tablet')" title="Tablet" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer">▤</button>
            <button type="button" data-st-dev="laptop" onclick="window.__stSetPreviewDev('laptop')" title="Laptop" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer">💻</button>
          </div>
          <div class="flex items-center gap-1 text-slate-600">
            <button type="button" onclick="window.__stRotatePreview()" title="Rotate" class="w-8 h-8 rounded-full hover:bg-slate-100 cursor-pointer">↻</button>
            <button type="button" onclick="window.__stReloadPreview()" title="Reload" class="w-8 h-8 rounded-full hover:bg-slate-100 cursor-pointer">⟳</button>
            <button type="button" id="stPreviewFsBtn" onclick="window.__stTogglePreviewFs()" title="Fullscreen Preview" class="w-8 h-8 rounded-full hover:bg-slate-100 cursor-pointer">⛶</button>
            <button type="button" onclick="window.__stOpenPreviewTab()" title="Buka Tab Baru" class="w-8 h-8 rounded-full hover:bg-slate-100 cursor-pointer">↗</button>
          </div>
        </div>

        <div class="flex-1 overflow-auto flex items-start justify-center p-3 bg-[#f1f3f4]">
          <div id="stPreviewFrameBox" class="bg-white rounded-md shadow-[0_8px_28px_rgba(15,23,42,0.18)] border border-slate-300 overflow-hidden transition-all duration-300 shrink-0" style="width:375px;height:720px;">
            <iframe
              id="stPreviewIframe"
              class="w-full h-full border-0 bg-white"
              title="Q-MAPS Live Preview"
              sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads"
            ></iframe>
          </div>
        </div>

        <div class="px-3 py-2.5 bg-white border-t border-slate-200 shrink-0 space-y-1.5">
          <div class="text-[11px] font-semibold text-slate-600">Preview app as</div>
          <div class="flex items-center gap-2">
            <input id="stPreviewAsInput" type="text" placeholder="NIK User..." class="flex-1 px-2.5 py-1.5 text-[11.5px] border border-slate-300 rounded focus:outline-none focus:border-sky-500" />
            <button type="button" onclick="window.__stReloadPreview()" class="px-3 py-1.5 text-[11.5px] font-bold rounded bg-slate-100 hover:bg-sky-100 text-slate-700 hover:text-sky-800 border border-slate-300 cursor-pointer">Apply</button>
          </div>
          <div id="stPreviewMeta" class="text-[10.5px] text-slate-500 font-mono">Size: 375 × 720 • View: Home</div>
        </div>
      </aside>
    </div>
  </section>

  <!-- Modal Tambah / Edit Tabel -->
  <div id="stTableModal" class="hidden fixed inset-0 z-[1600] bg-slate-950/45 flex items-center justify-center p-4">
    <div class="w-full max-w-[380px] bg-white rounded-lg border border-slate-300 shadow-2xl overflow-hidden text-[12px]">
      <div class="px-4 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between font-bold">
        <span id="stTblModalTitle">New Table</span>
        <button type="button" onclick="document.getElementById('stTableModal').classList.add('hidden')" class="cursor-pointer">✕</button>
      </div>
      <div class="p-4 space-y-3">
        <div>
          <label class="block font-bold text-slate-700 mb-1">Table Name</label>
          <input id="stTblName" type="text" class="w-full px-2.5 py-1.5 border border-slate-300 rounded" placeholder="e.g. Outlet_Promo" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Source</label>
            <input id="stTblSource" type="text" class="w-full px-2.5 py-1.5 border border-slate-300 rounded" value="Cloudflare D1" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1">Qualifier</label>
            <input id="stTblQualifier" type="text" class="w-full px-2.5 py-1.5 border border-slate-300 rounded" placeholder="table_name" />
          </div>
        </div>
        <div class="pt-2 border-t border-slate-200 flex justify-end gap-2">
          <button type="button" onclick="document.getElementById('stTableModal').classList.add('hidden')" class="px-3 py-1.5 rounded bg-slate-100 text-slate-700 font-bold cursor-pointer">Cancel</button>
          <button type="button" onclick="window.__stSaveTable()" class="px-4 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer">Save Table</button>
        </div>
      </div>
    </div>
  </div>
  `;

  function renderSubTabs() {
    const bar = document.getElementById('stSubTabBar');
    if (!bar) return;
    if (activeNav === 'data') {
      const tabs = [
        { id: 'tables', label: 'Tables' },
        { id: 'columns', label: 'Columns' },
        { id: 'slices', label: 'Slices' },
        { id: 'options', label: 'Options' }
      ];
      bar.innerHTML = tabs.map(t => `
        <button type="button" onclick="window.__stSetDataTab('${t.id}')" class="h-full px-3 border-b-2 transition cursor-pointer ${activeDataTab === t.id ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-500 hover:text-slate-800'}">${t.label}</button>
      `).join('');
    } else {
      const titleMap = { info: 'App Info & Summary', ux: 'UX • Sidebar Menu & Labels', security: 'Security & Access Control', manage: 'Manage • Backup & Config' };
      bar.innerHTML = `<span class="text-slate-700">${titleMap[activeNav] || 'Studio'}</span>`;
    }
  }

  function renderTablesView(el) {
    const filtered = schema.tables.filter(t =>
      !searchQuery || `${t.name} ${t.source} ${t.qualifier}`.toLowerCase().includes(searchQuery.toLowerCase())
    );

    el.innerHTML = `
      <p class="text-[12px] text-slate-600 mb-3">Add new tables and modify table properties in this pane.</p>

      <!-- Baris New Table + Quick Suggestions -->
      <div class="flex flex-wrap gap-2.5 mb-4">
        <button type="button" onclick="window.__stOpenNewTable()" class="w-28 h-20 rounded-md border border-slate-300 bg-white hover:border-sky-500 hover:bg-sky-50/40 flex flex-col items-center justify-center gap-1 text-sky-600 font-semibold text-[11.5px] cursor-pointer shadow-xs">
          <span class="text-2xl leading-none font-light">+</span>
          <span>New Table</span>
        </button>
        ${schema.quickSuggestions.map((s, idx) => `
          <div class="relative w-36 h-20 rounded-md border border-slate-200 bg-white hover:border-sky-400 p-2.5 flex flex-col justify-center cursor-pointer shadow-xs" onclick="window.__stQuickAddTable(${idx})">
            <button type="button" onclick="event.stopPropagation(); window.__stDismissSuggestion(${idx})" class="absolute top-1.5 right-2 text-slate-400 hover:text-slate-700 text-xs cursor-pointer">×</button>
            <div class="text-[11.5px] font-bold text-slate-700 truncate">Add Table "${s.name}"</div>
            <div class="text-[10.5px] text-slate-400 mt-0.5 truncate">From "${s.source}"</div>
          </div>
        `).join('')}
      </div>

      <!-- Search Tables -->
      <div class="mb-4">
        <input type="text" value="${searchQuery}" oninput="window.__stSearchTables(this.value)" placeholder="🔍  Search tables" class="w-full px-3 py-2 text-[12px] border border-slate-200 rounded bg-slate-50 focus:bg-white focus:outline-none focus:border-sky-500" />
      </div>

      <!-- Grid Kartu Tabel -->
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${filtered.map(t => `
          <div class="rounded-md border ${selectedTableId === t.id ? 'border-sky-500 ring-1 ring-sky-200' : 'border-slate-200'} bg-white hover:shadow-md p-3.5 transition cursor-pointer" onclick="window.__stInspectTable('${t.id}')">
            <div class="flex items-start gap-2.5">
              <span class="w-7 h-7 rounded bg-slate-100 text-slate-600 inline-flex items-center justify-center text-sm shrink-0">▤</span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <div class="text-[13px] font-bold text-slate-800 truncate">${t.name}</div>
                  <button type="button" onclick="event.stopPropagation(); window.__stDeleteTable('${t.id}')" title="Hapus Tabel" class="text-slate-300 hover:text-rose-500 text-xs font-bold cursor-pointer">✕</button>
                </div>
                <div class="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                  source: <span class="text-slate-600">${t.source}</span> &nbsp; qualifier: <span class="text-slate-600">${t.qualifier}</span><br/>
                  datasource: <span class="text-slate-600">${t.datasource}</span> &nbsp; • &nbsp; ${t.columns.length} cols
                </div>
              </div>
            </div>
            <div class="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold">
              <div class="flex items-center gap-1.5">
                <span class="px-1.5 py-0.5 rounded ${t.access.add ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}">ADD</span>
                <span class="px-1.5 py-0.5 rounded ${t.access.update ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-400'}">UPD</span>
                <span class="px-1.5 py-0.5 rounded ${t.access.delete ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-400'}">DEL</span>
              </div>
              <span class="text-sky-600">Edit Columns →</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderColumnsView(el) {
    const tbl = schema.tables.find(t => t.id === selectedTableId) || schema.tables[0];
    if (!tbl) { el.innerHTML = '<p class="text-xs text-slate-500">Belum ada tabel.</p>'; return; }
    selectedTableId = tbl.id;

    el.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div class="flex items-center gap-2">
          <span class="text-[12px] font-bold text-slate-700">Table:</span>
          <select onchange="window.__stSelectTable(this.value)" class="px-2.5 py-1 text-[12px] font-bold border border-slate-300 rounded bg-white">
            ${schema.tables.map(t => `<option value="${t.id}" ${t.id === tbl.id ? 'selected' : ''}>${t.name}</option>`).join('')}
          </select>
        </div>
        <div class="flex items-center gap-2 text-[11px]">
          <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" ${tbl.access.add ? 'checked' : ''} onchange="window.__stToggleAccess('${tbl.id}','add',this.checked)"> Adds</label>
          <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" ${tbl.access.update ? 'checked' : ''} onchange="window.__stToggleAccess('${tbl.id}','update',this.checked)"> Updates</label>
          <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" ${tbl.access.delete ? 'checked' : ''} onchange="window.__stToggleAccess('${tbl.id}','delete',this.checked)"> Deletes</label>
          <button type="button" onclick="window.__stAddColumn('${tbl.id}')" class="ml-2 px-3 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer">+ Add Column</button>
        </div>
      </div>

      <table class="w-full border-collapse text-[11.5px]">
        <thead>
          <tr class="bg-slate-50 text-slate-600 text-left">
            <th class="p-2 border border-slate-200">Column Name</th>
            <th class="p-2 border border-slate-200">Type</th>
            <th class="p-2 border border-slate-200 text-center">KEY</th>
            <th class="p-2 border border-slate-200 text-center">LABEL</th>
            <th class="p-2 border border-slate-200 text-center">REQ</th>
            <th class="p-2 border border-slate-200 text-center">Del</th>
          </tr>
        </thead>
        <tbody>
          ${tbl.columns.map((c, ci) => `
            <tr>
              <td class="p-1.5 border border-slate-200"><input type="text" value="${c.name}" onchange="window.__stUpdateCol('${tbl.id}',${ci},'name',this.value)" class="w-full px-2 py-1 border border-slate-200 rounded font-semibold" /></td>
              <td class="p-1.5 border border-slate-200">
                <select onchange="window.__stUpdateCol('${tbl.id}',${ci},'type',this.value)" class="w-full px-2 py-1 border border-slate-200 rounded">
                  ${['Text', 'Number', 'Date', 'LatLong', 'Image', 'Enum', 'Ref', 'Yes/No'].map(tp => `<option ${c.type === tp ? 'selected' : ''}>${tp}</option>`).join('')}
                </select>
              </td>
              <td class="p-1.5 border border-slate-200 text-center"><input type="checkbox" ${c.key ? 'checked' : ''} onchange="window.__stUpdateCol('${tbl.id}',${ci},'key',this.checked)" /></td>
              <td class="p-1.5 border border-slate-200 text-center"><input type="checkbox" ${c.label ? 'checked' : ''} onchange="window.__stUpdateCol('${tbl.id}',${ci},'label',this.checked)" /></td>
              <td class="p-1.5 border border-slate-200 text-center"><input type="checkbox" ${c.required ? 'checked' : ''} onchange="window.__stUpdateCol('${tbl.id}',${ci},'required',this.checked)" /></td>
              <td class="p-1.5 border border-slate-200 text-center"><button type="button" onclick="window.__stDeleteCol('${tbl.id}',${ci})" class="text-rose-500 hover:underline font-bold cursor-pointer">✕</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function renderUxMenuView(el) {
    const cfg = loadMenuCfg();
    const leaves = Array.from(document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]'))
      .map(btn => ({
        key: btn.getAttribute('data-sidebar-leaf') || '',
        label: (btn.innerText || btn.textContent || '').replace(/[≡📹🎮◈]/g, '').trim()
      }))
      .filter(x => x.key && x.key !== 'system-arch' && x.key !== 'qmaps-studio');

    el.innerHTML = `
      <p class="text-[12px] text-slate-600 mb-3">Atur menu sidebar Q-MAPS (ON/OFF &amp; rename langsung diterapkan ke aplikasi).</p>
      <div class="space-y-2">
        ${leaves.map(l => {
          const nid = `menu_${l.key.replace(/[^a-zA-Z0-9_]/g, '_')}`;
          const cur = cfg[nid] || { enabled: true, customLabel: '' };
          return `
            <div class="flex items-center justify-between gap-3 p-2.5 border border-slate-200 rounded-md bg-white">
              <div class="flex-1 min-w-0">
                <div class="text-[10px] font-mono text-slate-400">${nid}</div>
                <input type="text" value="${cur.customLabel || l.label}" onchange="window.__stSaveMenuItem('${nid}', ${cur.enabled !== false}, this.value)" class="w-full mt-0.5 px-2 py-1 text-[12px] font-semibold border border-slate-200 rounded" />
              </div>
              <label class="inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <input type="checkbox" ${cur.enabled !== false ? 'checked' : ''} onchange="window.__stSaveMenuItem('${nid}', this.checked, '${(cur.customLabel || '').replace(/'/g, '')}')" />
                <span class="text-[11px] font-bold ${cur.enabled !== false ? 'text-emerald-600' : 'text-rose-500'}">${cur.enabled !== false ? 'ON' : 'OFF'}</span>
              </label>
            </div>
          `;
        }).join('') || '<p class="text-xs text-slate-400">Tidak ada leaf menu sidebar terdeteksi.</p>'}
      </div>
    `;
  }

  function renderMainContent() {
    renderSubTabs();
    const el = document.getElementById('stMainContent');
    if (!el) return;

    if (activeNav === 'data') {
      if (activeDataTab === 'tables') renderTablesView(el);
      else if (activeDataTab === 'columns') renderColumnsView(el);
      else el.innerHTML = `<div class="p-6 text-center text-slate-400 text-xs border border-dashed border-slate-300 rounded-lg">Tab <strong>${activeDataTab.toUpperCase()}</strong> siap dikembangkan untuk filter &amp; opsi lanjutan.</div>`;
    } else if (activeNav === 'ux') {
      renderUxMenuView(el);
    } else if (activeNav === 'info') {
      el.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
          <div class="p-4 border border-slate-200 rounded-lg bg-slate-50"><div class="text-2xl font-extrabold text-sky-700">${schema.tables.length}</div><div class="text-[11px] text-slate-500 font-semibold">Tables</div></div>
          <div class="p-4 border border-slate-200 rounded-lg bg-slate-50"><div class="text-2xl font-extrabold text-emerald-600">${schema.tables.reduce((s, t) => s + t.columns.length, 0)}</div><div class="text-[11px] text-slate-500 font-semibold">Total Columns</div></div>
          <div class="p-4 border border-slate-200 rounded-lg bg-slate-50"><div class="text-2xl font-extrabold text-amber-600">${schema.deployed ? 'LIVE' : 'DRAFT'}</div><div class="text-[11px] text-slate-500 font-semibold">App Status</div></div>
        </div>
      `;
    } else if (activeNav === 'security') {
      el.innerHTML = `<div class="p-4 border border-amber-200 bg-amber-50 rounded-lg text-[12px] text-amber-900"><strong>Access Rule:</strong> Studio ini dikunci khusus untuk <strong>NIK ${ALLOWED_NIK}</strong>. Perubahan menu tersimpan ke <code>${MENU_CFG_KEY}</code>.</div>`;
    } else if (activeNav === 'manage') {
      el.innerHTML = `
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="window.__stExportJson()" class="px-4 py-2 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer">⬇ Export Schema JSON</button>
          <button type="button" onclick="window.__stResetSchema()" class="px-4 py-2 rounded bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold text-xs cursor-pointer">↺ Reset Default</button>
        </div>
      `;
    }
  }

  function applyPreviewSize() {
    const pane = document.getElementById('stPreviewPane');
    const box = document.getElementById('stPreviewFrameBox');
    const meta = document.getElementById('stPreviewMeta');
    const base = PREVIEW_SIZES[previewDev] || PREVIEW_SIZES.mobile;
    const w = previewRotated ? base.h : base.w;
    const h = previewRotated ? base.w : base.h;

    if (meta) meta.textContent = `Size: ${w} × ${h} • View: Home`;
    if (!box) return;

    if (previewFs && previewDev === 'laptop') {
      box.style.width = '100%';
      box.style.height = '100%';
    } else {
      box.style.width = `${w}px`;
      box.style.height = `${h}px`;
    }

    if (pane) {
      document.querySelectorAll('[data-st-dev]').forEach(btn => {
        const active = btn.getAttribute('data-st-dev') === previewDev;
        btn.className = active
          ? 'w-8 h-8 rounded-full inline-flex items-center justify-center bg-sky-100 text-sky-700 cursor-pointer'
          : 'w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer';
      });
    }
  }

  // Global Actions
  window.__stToggleDeploy = () => {
    schema.deployed = !schema.deployed;
    saveSchema();
    const b = document.getElementById('stDeployBadge');
    if (b) {
      b.className = schema.deployed
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border border-emerald-300 bg-emerald-50 text-emerald-700 cursor-pointer'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border border-amber-300 bg-amber-50 text-amber-700 cursor-pointer';
      b.innerHTML = `<span class="w-2 h-2 rounded-full ${schema.deployed ? 'bg-emerald-500' : 'bg-amber-500'}"></span><span>${schema.deployed ? 'Deployed' : 'Draft'}</span>`;
    }
  };
  window.__stSetNav = (nav) => {
    activeNav = nav;
    document.querySelectorAll('[data-st-nav]').forEach(b => {
      const act = b.getAttribute('data-st-nav') === nav;
      b.className = `w-full flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer ${act ? 'bg-sky-50 text-sky-700' : 'hover:bg-slate-100 text-slate-600'}`;
    });
    renderMainContent();
  };
  window.__stSetDataTab = (tab) => { activeDataTab = tab; renderMainContent(); };
  window.__stSearchTables = (q) => { searchQuery = q; renderMainContent(); };
  window.__stInspectTable = (id) => { selectedTableId = id; activeDataTab = 'columns'; renderMainContent(); };
  window.__stSelectTable = (id) => { selectedTableId = id; renderMainContent(); };
  window.__stOpenNewTable = () => {
    document.getElementById('stTblName').value = '';
    document.getElementById('stTblQualifier').value = '';
    document.getElementById('stTableModal')?.classList.remove('hidden');
  };
  window.__stSaveTable = () => {
    const name = (document.getElementById('stTblName')?.value || '').trim();
    if (!name) return notify('Nama tabel wajib diisi.', 'warning');
    const source = (document.getElementById('stTblSource')?.value || 'Cloudflare D1').trim();
    const qualifier = (document.getElementById('stTblQualifier')?.value || name.toLowerCase()).trim();
    const id = 'tbl_' + Date.now();
    schema.tables.push({
      id, name, source, qualifier, datasource: 'D1',
      access: { read: true, add: true, update: true, delete: false },
      columns: [{ name: 'id', type: 'Text', key: true, label: true, required: true }]
    });
    selectedTableId = id;
    saveSchema();
    document.getElementById('stTableModal')?.classList.add('hidden');
    renderMainContent();
    notify(`Tabel "${name}" ditambahkan.`);
  };
  window.__stQuickAddTable = (idx) => {
    const s = schema.quickSuggestions[idx];
    if (!s) return;
    schema.tables.push({
      id: 'tbl_' + Date.now(), name: s.name, source: s.source, qualifier: s.name, datasource: 'D1',
      access: { read: true, add: true, update: true, delete: false },
      columns: [{ name: 'id', type: 'Text', key: true, label: true, required: true }]
    });
    schema.quickSuggestions.splice(idx, 1);
    saveSchema(); renderMainContent(); notify(`Tabel "${s.name}" ditambahkan.`);
  };
  window.__stDismissSuggestion = (idx) => { schema.quickSuggestions.splice(idx, 1); saveSchema(); renderMainContent(); };
  window.__stDeleteTable = (id) => { schema.tables = schema.tables.filter(t => t.id !== id); saveSchema(); renderMainContent(); notify('Tabel dihapus.', 'info'); };
  window.__stToggleAccess = (id, key, val) => { const t = schema.tables.find(x => x.id === id); if (t) { t.access[key] = val; saveSchema(); } };
  window.__stAddColumn = (id) => { const t = schema.tables.find(x => x.id === id); if (t) { t.columns.push({ name: 'new_col_' + (t.columns.length + 1), type: 'Text', key: false, label: false, required: false }); saveSchema(); renderMainContent(); } };
  window.__stUpdateCol = (id, ci, field, val) => { const t = schema.tables.find(x => x.id === id); if (t && t.columns[ci]) { t.columns[ci][field] = val; saveSchema(); } };
  window.__stDeleteCol = (id, ci) => { const t = schema.tables.find(x => x.id === id); if (t) { t.columns.splice(ci, 1); saveSchema(); renderMainContent(); } };
  window.__stSaveMenuItem = (nid, enabled, customLabel) => {
    const cfg = loadMenuCfg();
    cfg[nid] = { enabled, customLabel: String(customLabel || '').trim(), updatedAt: Date.now() };
    saveMenuCfg(cfg); renderMainContent(); notify('Menu diperbarui.');
  };
  window.__stExportJson = () => {
    const blob = new Blob([JSON.stringify(schema, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'qmaps-studio-schema.json'; a.click();
  };
  window.__stResetSchema = () => { schema = JSON.parse(JSON.stringify(DEFAULT_SCHEMA)); saveSchema(); renderMainContent(); notify('Schema di-reset.'); };

  // Preview Controls (Isolated CSS Fullscreen)
  window.__stSetPreviewDev = (dev) => { previewDev = PREVIEW_SIZES[dev] ? dev : 'mobile'; previewRotated = false; applyPreviewSize(); };
  window.__stRotatePreview = () => { previewRotated = !previewRotated; applyPreviewSize(); };
  window.__stReloadPreview = () => {
    const iframe = document.getElementById('stPreviewIframe');
    const nik = (document.getElementById('stPreviewAsInput')?.value || '').trim();
    const base = window.location.origin + window.location.pathname + '?preview=1';
    if (iframe) iframe.src = nik ? `${base}&previewNik=${encodeURIComponent(nik)}` : base;
  };
  window.__stOpenPreviewTab = () => {
    const nik = (document.getElementById('stPreviewAsInput')?.value || '').trim();
    const base = window.location.origin + window.location.pathname + '?preview=1';
    window.open(nik ? `${base}&previewNik=${encodeURIComponent(nik)}` : base, '_blank', 'noopener,noreferrer');
  };
  window.__stTogglePreviewFs = () => {
    const pane = document.getElementById('stPreviewPane');
    const btn = document.getElementById('stPreviewFsBtn');
    if (!pane) return;
    previewFs = !previewFs;
    if (previewFs) {
      pane.classList.add('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen', 'max-w-none');
      if (btn) btn.textContent = '✕';
    } else {
      pane.classList.remove('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen', 'max-w-none');
      if (btn) btn.textContent = '⛶';
    }
    applyPreviewSize();
  };

  window.openQmapsStudioModule = function () {
    if (!isAllowed()) return notify('Akses Q-MAPS Studio khusus NIK 20210005.', 'warning');
    if (typeof window.hideAllWorkspaceSections === 'function') window.hideAllWorkspaceSections();

    if (!injected) {
      const mainEl = document.querySelector('#appShell main');
      if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', STUDIO_HTML);
      injected = true;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && previewFs) window.__stTogglePreviewFs();
      });
    }

    const sec = document.getElementById('tab-qmaps-studio');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    if (typeof window.setSafeText === 'function') {
      window.setSafeText('gnisBreadcrumbTitle', '[STUDIO] System Manager > Q-MAPS Studio Editor');
    }

    renderMainContent();
    const iframe = document.getElementById('stPreviewIframe');
    if (iframe && !iframe.getAttribute('src')) window.__stReloadPreview();
    applyPreviewSize();
  };
})();
