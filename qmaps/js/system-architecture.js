// =========================================================================
// QMAPS MODULE: SYSTEM ARCHITECTURE & LIVE FLOW AUDIT (LAZY-LOADED)
// File: qmaps/js/system-architecture.js
// Khusus NIK: 20210005 — Optimized (Single-Pass Scan & Zero-Rebuild Drag)
// + AppSheet-Style Responsive Web Preview (Sandbox + CSS Fullscreen)
// =========================================================================
(function () {
  window.__QMAPS_SYSTEM_ARCH_LOADED__ = true;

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

  const PREVIEW_SIZES = {
    laptop: { w: 1280, h: 720 },
    tablet: { w: 768,  h: 1024 },
    mobile: { w: 390,  h: 844 }
  };

  const SECTION_HTML = `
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
            <button type="button" id="specBtnPreview" onclick="window.toggleQmapsSpecMode('preview')" class="px-2.5 py-1 text-[10.5px] font-bold bg-white text-slate-600 hover:bg-slate-50 border-l border-slate-300 cursor-pointer">🖥 Web Preview</button>
          </div>
          <button type="button" onclick="window.resetQmapsSpecGraph()" class="px-2.5 py-1 text-[10.5px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xs cursor-pointer">↺ Reset &amp; Rescan</button>
        </div>
      </div>

      <!-- Legend Status Beban & Kebutuhan -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-white border-b border-slate-200 text-[10.5px] text-slate-600 shrink-0">
        <div class="flex flex-wrap items-center gap-3">
          <span class="font-bold text-slate-700">Beban:</span>
          <span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-300 font-bold text-[9.5px]">BERAT ≥150KB</span>
          <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[9.5px]">SEDANG 40-149KB</span>
          <span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-300 font-bold text-[9.5px]">RINGAN &lt;40KB</span>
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
              <th class="px-2.5 py-2 border border-slate-300">Beban (Aktual)</th>
              <th class="px-2.5 py-2 border border-slate-300">Rekomendasi</th>
              <th class="px-2.5 py-2 border border-slate-300">Relasi Masuk</th>
              <th class="px-2.5 py-2 border border-slate-300">Relasi Keluar</th>
            </tr>
          </thead>
          <tbody id="qmapsSpecListBody"></tbody>
        </table>
      </div>

      <!-- Web Preview View (Gaya AppSheet: Mobile / Tablet / Laptop + Sandbox + CSS Fullscreen) -->
      <div id="qmapsSpecPreviewWrap" data-fs-mode="0" class="hidden flex-1 flex-col bg-[#f8f9fa] overflow-hidden min-h-[560px]">
        <!-- Toolbar Atas Ala AppSheet -->
        <div class="flex items-center justify-between gap-2 px-4 py-2 bg-white border-b border-slate-200 shrink-0">
          <div class="flex items-center gap-1">
            <button type="button" data-preview-dev="mobile" onclick="window.setQmapsPreviewDevice('mobile')" title="Mobile (390×844)" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><circle cx="12" cy="18" r="0.8" fill="currentColor"/></svg>
            </button>
            <button type="button" data-preview-dev="tablet" onclick="window.setQmapsPreviewDevice('tablet')" title="Tablet (768×1024)" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="18.5" cy="12" r="0.8" fill="currentColor"/></svg>
            </button>
            <button type="button" data-preview-dev="laptop" onclick="window.setQmapsPreviewDevice('laptop')" title="Laptop (1280×720)" class="w-8 h-8 rounded-full inline-flex items-center justify-center bg-sky-100 text-sky-700 cursor-pointer transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="10" rx="1.5"/><path stroke-linecap="round" d="M2 18h20"/></svg>
            </button>
          </div>

          <div class="flex items-center gap-1.5">
            <button type="button" onclick="window.rotateQmapsPreview()" title="Rotate Portrait / Landscape" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer transition text-sm">↻</button>
            <button type="button" onclick="window.reloadQmapsPreview()" title="Reload Preview" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer transition text-sm">⟳</button>
            <button type="button" id="specPreviewFsBtn" onclick="window.toggleQmapsPreviewFullscreen()" title="Perbesar Layar Preview" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer transition text-sm">⛶</button>
            <button type="button" onclick="window.openQmapsPreviewNewTab()" title="Buka di Tab Baru" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14 5h5v5M10 14L19 5M19 14v5H5V5h5"/></svg>
            </button>
          </div>
        </div>

        <!-- Area Frame Perangkat -->
        <div class="flex-1 overflow-auto flex items-start justify-center p-4 bg-[#f1f3f4]">
          <div id="specPreviewFrameBox" class="bg-white rounded-md shadow-[0_8px_30px_rgba(15,23,42,0.18)] border border-slate-300 overflow-hidden transition-all duration-300 shrink-0" style="width:1280px;height:720px;">
            <iframe
              id="qmapsSpecPreviewIframe"
              class="w-full h-full bg-white border-0"
              title="Q-MAPS Web Preview"
              sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads"
            ></iframe>
          </div>
        </div>

        <!-- Footer Ala AppSheet: Preview app as + Info -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border-t border-slate-200 shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-semibold text-slate-600">Preview app as</span>
            <input id="specPreviewAsNik" type="text" placeholder="NIK User..." class="w-36 px-2.5 py-1 text-[11px] border border-slate-300 rounded bg-white text-slate-700 focus:outline-none focus:border-sky-500" />
            <button type="button" onclick="window.applyQmapsPreviewUser()" class="px-3 py-1 text-[11px] font-bold rounded bg-slate-100 hover:bg-sky-100 text-slate-700 hover:text-sky-800 border border-slate-300 cursor-pointer">Apply</button>
          </div>
          <div class="flex items-center gap-2 text-[10.5px] text-slate-500 font-mono">
            <span>Size: <strong id="specPreviewSizeLabel" class="text-sky-700">1280 × 720</strong></span>
          </div>
        </div>
      </div>
    </div>
  </section>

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
  `;

  let specNodes = [];
  let specEdges = [];
  let specNodeElMap = new Map();
  let specEdgeElList = [];
  let specDragging = null;
  let specDragMoved = false;
  let specActiveNodeId = null;
  let specEditingNode = null;
  let specZoom = 1;
  let specListenersBound = false;
  let domInjected = false;
  let auditTableDirty = true;
  let previewDevice = 'laptop';
  let previewRotated = false;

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

  function loadCapturedFlowStore() {
    try {
      const raw = localStorage.getItem(SPEC_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (!parsed.nodes) parsed.nodes = {};
          if (!parsed.edges) parsed.edges = {};
          if (!parsed.hits) parsed.hits = {};
          return parsed;
        }
      }
    } catch (_) {}
    return { nodes: {}, edges: {}, hits: {} };
  }

  function saveCapturedFlowStore(store) {
    try { localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
  }

  function loadLiveMenuConfig() {
    try {
      const raw = localStorage.getItem(SPEC_MENU_CONFIG_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (_) {}
    return {};
  }

  function saveLiveMenuConfigLocal(cfg) {
    try { localStorage.setItem(SPEC_MENU_CONFIG_KEY, JSON.stringify(cfg)); } catch (_) {}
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

  function canonicalScriptNodeId(fileName) {
    const f = String(fileName || '').toLowerCase();
    if (f === 'boot-cinematic.js') return 'boot_cine';
    if (f === 'dashboard-shell.js') return 'dash_shell';
    return 'js_' + f.replace(/[^a-zA-Z0-9_]/g, '_');
  }

  function classifyScriptType(fileName) {
    const f = fileName.toLowerCase();
    if (f.includes('boot') || f.includes('index')) return 'entry';
    if (f.includes('face') || f.includes('auth') || f.includes('perm') || f.includes('intel')) return 'auth';
    if (f.includes('dashboard-shell') || f.includes('gps-tracker') || f.includes('assistant')) return 'core';
    return 'module';
  }

  function evaluateNodeAudit(node, resourceEntries = []) {
    const key = `${node.id} ${node.title}`.toLowerCase();
    const isMenuLeaf = node.type === 'module' && String(node.id || '').startsWith('menu_');

    const isUnknownHash = /^js_v[a-f0-9]{16,}/i.test(node.id) || /^[a-f0-9]{16,}$/i.test(node.title);
    const isGenericSheet = key.includes('sheet') && node.title === 'GSheet: Sheet';
    const isOptional = key.includes('workforce') || key.includes('cctv') || key.includes('assistant');

    let status = 'PERLU';
    let sColor = '#0369a1';
    let sBg = '#e0f2fe';

    if (isUnknownHash || isGenericSheet) {
      status = 'CEK / HAPUS';
      sColor = '#ffffff';
      sBg = '#e11d48';
    } else if (isOptional) {
      status = 'OPSIONAL';
      sColor = '#334155';
      sBg = '#e2e8f0';
    }

    let sizeBytes = 0;
    let fromCache = false;
    const needle = String(node.title || '').toLowerCase();

    if (needle && !isMenuLeaf && needle !== 'localstorage' && needle !== 'nik validation' && needle !== 'biometric auth') {
      let latest = null;
      for (let i = resourceEntries.length - 1; i >= 0; i--) {
        const e = resourceEntries[i];
        if (e && e.name && e.name.toLowerCase().includes(needle)) {
          latest = e;
          break;
        }
      }
      if (latest) {
        if (latest.transferSize > 0) sizeBytes = latest.transferSize;
        else if (latest.encodedBodySize > 0) { sizeBytes = latest.encodedBodySize; fromCache = true; }
        else if (latest.decodedBodySize > 0) { sizeBytes = latest.decodedBodySize; fromCache = true; }
      }
    }

    const sizeKb = sizeBytes > 0 ? Math.max(1, Math.round(sizeBytes / 1024)) : null;

    let weight = 'RINGAN';
    let wColor = '#059669';
    let wBg = '#d1fae5';

    if (sizeKb !== null) {
      const tag = fromCache ? `${sizeKb}KB*` : `${sizeKb}KB`;
      if (sizeKb >= 150) { weight = `BERAT (${tag})`; wColor = '#be123c'; wBg = '#ffe4e6'; }
      else if (sizeKb >= 40) { weight = `SEDANG (${tag})`; wColor = '#92400e'; wBg = '#fef3c7'; }
      else { weight = `RINGAN (${tag})`; wColor = '#059669'; wBg = '#d1fae5'; }
    } else if (isMenuLeaf) {
      weight = 'RINGAN (MENU)';
    }

    return { weight, wColor, wBg, status, sColor, sBg, sizeKb: sizeKb || 0 };
  }

  function scanLiveQmapsSystemFlow() {
    const store = loadCapturedFlowStore();
    const now = Date.now();

    const addNode = (id, title, sub, type) => {
      const prev = store.nodes[id];
      store.nodes[id] = {
        id,
        title: title || (prev && prev.title) || id,
        sub: sub || (prev && prev.sub) || '',
        type: type || (prev && prev.type) || 'module',
        updatedAt: now
      };
      store.hits[id] = (store.hits[id] || 0) + 1;
    };

    const addEdge = (from, to, label = '') => {
      if (!from || !to || from === to) return;
      const key = `${from}__${to}`;
      store.edges[key] = { from, to, label: label || (store.edges[key] && store.edges[key].label) || '' };
    };

    Object.keys(store.nodes).forEach(id => {
      if (/^js_v[a-f0-9]{16,}/i.test(id)) delete store.nodes[id];
    });

    addNode('index_html', 'index.html', 'Entry & Auto-Fullscreen', 'entry');

    if (document.getElementById('qmapsPermGate') || typeof window.startQmapsInitialBootLoader === 'function') {
      addNode('boot_cine', 'boot-cinematic.js', 'Intro • Audio • Verify Bar', 'entry');
      addEdge('index_html', 'boot_cine', 'boot');
    }
    if (document.getElementById('loginForm')) {
      addNode('nik_check', 'NIK Validation', 'Input • Status • Voice Error', 'auth');
      addNode('auth_flow', 'Biometric Auth', 'Face Match / Enrollment', 'auth');
      addEdge('index_html', 'nik_check', 'login');
      addEdge('nik_check', 'auth_flow', 'valid');
      addEdge('auth_flow', 'dash_shell', 'granted');
    }
    if (document.getElementById('appShell')) {
      addNode('dash_shell', 'dashboard-shell.js', 'Sidebar • Tabs • Audio UI', 'core');
      addEdge('index_html', 'dash_shell', 'mount');
    }

    let qKeyCount = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('qmaps_') && !k.startsWith('qmaps_auto_flow_graph')) qKeyCount++;
    }
    if (qKeyCount > 0) {
      addNode('local_store', 'localStorage', `${qKeyCount} keys aktif`, 'backend');
      addEdge('local_store', 'dash_shell', 'restore');
    }

    document.querySelectorAll('script[src]').forEach(s => {
      const src = s.getAttribute('src') || '';
      if (!src.includes('js/') || /cloudflareinsights|cdn-cgi/i.test(src)) return;
      const clean = src.split('?')[0].split('/').pop();
      if (!clean || /^v[a-f0-9]{16,}$/i.test(clean)) return;
      const nid = canonicalScriptNodeId(clean);
      const ntype = classifyScriptType(clean);
      addNode(nid, clean, 'Active DOM script', ntype);
      if (ntype === 'module') addEdge('dash_shell', nid, 'script');
      else if (ntype === 'auth') addEdge('nik_check', nid, 'load');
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
      addNode(nid, label, `${fnName}()`, 'module');
      addEdge('dash_shell', nid, 'menu');
    });

    saveCapturedFlowStore(store);
  }

  function buildAutoLayoutGraph() {
    const store = loadCapturedFlowStore();
    const allNodes = Object.values(store.nodes);
    const cols = [[], [], [], [], []];

    let resourceEntries = [];
    try { resourceEntries = performance.getEntriesByType('resource') || []; } catch (_) {}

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
          audit: evaluateNodeAudit(n, resourceEntries)
        });
      });
    });

    const validIds = new Set(layoutNodes.map(n => n.id));
    const layoutEdges = Object.values(store.edges).filter(e => validIds.has(e.from) && validIds.has(e.to));

    return { nodes: layoutNodes, edges: layoutEdges, totalWidth, totalHeight };
  }

  function applySpecSvgScale() {
    const svg = document.getElementById('qmapsSpecSvg');
    if (!svg) return;
    const vb = (svg.getAttribute('viewBox') || '0 0 1680 900').split(/\s+/).map(Number);
    svg.setAttribute('width', Math.round((vb[2] || 1680) * specZoom));
    svg.setAttribute('height', Math.round((vb[3] || 900) * specZoom));
  }

  function getSpecNode(id) {
    return specNodes.find(n => n.id === id);
  }

  function computeEdgePathD(a, b) {
    const hw = 134, hh = 43;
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

    return `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
  }

  function updateSpecHighlight() {
    specEdgeElList.forEach(({ edge, path }) => {
      const isActive = specActiveNodeId && (edge.from === specActiveNodeId || edge.to === specActiveNodeId);
      path.setAttribute('stroke', isActive ? '#0284c7' : '#94a3b8');
      path.setAttribute('stroke-width', isActive ? '2.8' : '1.4');
      path.setAttribute('opacity', specActiveNodeId && !isActive ? '0.14' : '0.88');
      path.setAttribute('marker-end', isActive ? 'url(#specArrowActive)' : 'url(#specArrow)');
    });

    specNodeElMap.forEach((entry, id) => {
      const { g, rect, isMenuOff, meta } = entry;
      const connected = !specActiveNodeId || id === specActiveNodeId || specEdges.some(e =>
        (e.from === specActiveNodeId && e.to === id) || (e.to === specActiveNodeId && e.from === id)
      );
      g.setAttribute('opacity', isMenuOff ? (connected ? '0.6' : '0.22') : (connected ? '1' : '0.26'));
      rect.setAttribute('stroke', specActiveNodeId === id ? '#0f172a' : (isMenuOff ? '#e11d48' : meta.color));
      rect.setAttribute('stroke-width', specActiveNodeId === id ? '2.8' : '1.8');
    });
  }

  function updateDraggedNodeGeometry(nodeId) {
    const entry = specNodeElMap.get(nodeId);
    if (!entry) return;
    entry.g.setAttribute('transform', `translate(${entry.node.x},${entry.node.y})`);

    specEdgeElList.forEach(({ edge, path }) => {
      if (edge.from === nodeId || edge.to === nodeId) {
        const a = getSpecNode(edge.from);
        const b = getSpecNode(edge.to);
        if (a && b) path.setAttribute('d', computeEdgePathD(a, b));
      }
    });
  }

  function renderAuditTable() {
    const tbody = document.getElementById('qmapsSpecListBody');
    if (!tbody) return;
    const menuCfg = loadLiveMenuConfig();

    tbody.innerHTML = specNodes.map(n => {
      const meta = SPEC_TYPE_META[n.type] || SPEC_TYPE_META.module;
      const a = n.audit || { weight: 'RINGAN', wBg: '#d1fae5', wColor: '#059669', status: 'PERLU', sBg: '#e0f2fe', sColor: '#0369a1' };
      const itemCfg = menuCfg[n.id];
      const isMenuOff = itemCfg && itemCfg.enabled === false;
      const displayTitle = (itemCfg && itemCfg.customLabel && itemCfg.customLabel.trim()) ? itemCfg.customLabel.trim() : n.title;
      const incoming = specEdges
        .filter(e => e.to === n.id)
        .map(e => (getSpecNode(e.from) || { title: e.from }).title)
        .join(', ') || '—';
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
        <td class="px-2.5 py-2 border border-slate-200 text-slate-600">${incoming}</td>
        <td class="px-2.5 py-2 border border-slate-200 text-slate-600">${out}</td>
      </tr>`;
    }).join('');
    auditTableDirty = false;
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
    specNodeElMap.clear();
    specEdgeElList = [];

    const hw = 134, hh = 43;
    const menuCfg = loadLiveMenuConfig();

    const edgeFrag = document.createDocumentFragment();
    specEdges.forEach(e => {
      const a = getSpecNode(e.from);
      const b = getSpecNode(e.to);
      if (!a || !b) return;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', computeEdgePathD(a, b));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#94a3b8');
      path.setAttribute('stroke-width', '1.4');
      path.setAttribute('opacity', '0.88');
      path.setAttribute('marker-end', 'url(#specArrow)');
      edgeFrag.appendChild(path);
      specEdgeElList.push({ edge: e, path });
    });
    edgesG.appendChild(edgeFrag);

    let heavyCount = 0, checkCount = 0, offCount = 0;
    const nodeFrag = document.createDocumentFragment();

    specNodes.forEach(n => {
      const meta = SPEC_TYPE_META[n.type] || SPEC_TYPE_META.module;
      const a = n.audit;
      const itemCfg = menuCfg[n.id];
      const isMenuOff = itemCfg && itemCfg.enabled === false;
      const displayTitle = (itemCfg && itemCfg.customLabel && itemCfg.customLabel.trim()) ? itemCfg.customLabel.trim() : (n.title || '');

      if (a.weight.startsWith('BERAT')) heavyCount++;
      if (a.status === 'CEK / HAPUS') checkCount++;
      if (isMenuOff) offCount++;

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', `translate(${n.x},${n.y})`);
      g.setAttribute('opacity', isMenuOff ? '0.6' : '1');
      g.style.cursor = 'grab';

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', -hw); rect.setAttribute('y', -hh);
      rect.setAttribute('width', hw * 2); rect.setAttribute('height', hh * 2);
      rect.setAttribute('rx', 8);
      rect.setAttribute('fill', isMenuOff ? '#fff1f2' : '#ffffff');
      rect.setAttribute('stroke', isMenuOff ? '#e11d48' : meta.color);
      rect.setAttribute('stroke-width', '1.8');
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
      wb.setAttribute('width', 102); wb.setAttribute('height', 19);
      wb.setAttribute('rx', 4); wb.setAttribute('fill', a.wBg);
      g.appendChild(wb);

      const wt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      wt.setAttribute('x', -hw + 69); wt.setAttribute('y', 27);
      wt.setAttribute('text-anchor', 'middle');
      wt.setAttribute('font-size', '9.2'); wt.setAttribute('font-weight', '800');
      wt.setAttribute('fill', a.wColor);
      wt.textContent = a.weight;
      g.appendChild(wt);

      const sb = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      sb.setAttribute('x', -hw + 126); sb.setAttribute('y', 14);
      sb.setAttribute('width', 98); sb.setAttribute('height', 19);
      sb.setAttribute('rx', 4); sb.setAttribute('fill', isMenuOff ? '#e11d48' : a.sBg);
      g.appendChild(sb);

      const st = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      st.setAttribute('x', -hw + 175); st.setAttribute('y', 27);
      st.setAttribute('text-anchor', 'middle');
      st.setAttribute('font-size', '9.2'); st.setAttribute('font-weight', '800');
      st.setAttribute('fill', isMenuOff ? '#ffffff' : a.sColor);
      st.textContent = isMenuOff ? 'OFF' : a.status;
      g.appendChild(st);

      g.addEventListener('pointerenter', () => {
        if (!specDragging) { specActiveNodeId = n.id; updateSpecHighlight(); }
      });
      g.addEventListener('pointerleave', () => {
        if (!specDragging) { specActiveNodeId = null; updateSpecHighlight(); }
      });
      g.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        const ctm = svg.getScreenCTM();
        if (!ctm) return;
        const pt = svg.createSVGPoint();
        pt.x = ev.clientX; pt.y = ev.clientY;
        const loc = pt.matrixTransform(ctm.inverse());
        specDragMoved = false;
        specDragging = { node: n, g, ox: loc.x - n.x, oy: loc.y - n.y, startX: ev.clientX, startY: ev.clientY };
        specActiveNodeId = n.id;
        g.style.cursor = 'grabbing';
        updateSpecHighlight();
      });

      specNodeElMap.set(n.id, { node: n, g, rect, isMenuOff, meta });
      nodeFrag.appendChild(g);
    });
    nodesG.appendChild(nodeFrag);

    const statsEl = document.getElementById('specSummaryStats');
    if (statsEl) {
      statsEl.textContent = `${specNodes.length} komponen • ${heavyCount} berat • ${checkCount} cek/hapus • ${offCount} off`;
    }

    auditTableDirty = true;
    const listWrap = document.getElementById('qmapsSpecListWrap');
    if (listWrap && !listWrap.classList.contains('hidden')) {
      renderAuditTable();
    }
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

  function bindSpecListeners() {
    if (specListenersBound) return;
    specListenersBound = true;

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
      updateDraggedNodeGeometry(specDragging.node.id);
    }, { passive: true });

    window.addEventListener('pointerup', () => {
      if (!specDragging) return;
      const clickedNode = !specDragMoved ? specDragging.node : null;
      specDragging.g.style.cursor = 'grab';
      specDragging = null;
      specActiveNodeId = null;
      updateSpecHighlight();
      if (clickedNode) window.openSpecNodeConfig(clickedNode);
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        const wrap = document.getElementById('qmapsSpecPreviewWrap');
        if (wrap && wrap.dataset.fsMode === '1') {
          window.toggleQmapsPreviewFullscreen(false);
        }
      }
    });
  }

  window.__qmapsGetSpecNode = getSpecNode;

  window.stepQmapsSpecZoom = function (delta) {
    specZoom = Math.min(1.8, Math.max(0.55, Number((specZoom + delta).toFixed(2))));
    const lbl = document.getElementById('specZoomLabel');
    if (lbl) lbl.textContent = `${Math.round(specZoom * 100)}%`;
    applySpecSvgScale();
  };

  window.resetQmapsSpecGraph = function () {
    localStorage.removeItem('qmaps_auto_flow_graph_v1');
    localStorage.removeItem(SPEC_STORAGE_KEY);
    scanLiveQmapsSystemFlow();
    rebuildAndRenderSpecGraph();
  };

  function applyPreviewFrameLayout() {
    const wrap = document.getElementById('qmapsSpecPreviewWrap');
    const box = document.getElementById('specPreviewFrameBox');
    const lbl = document.getElementById('specPreviewSizeLabel');
    const base = PREVIEW_SIZES[previewDevice] || PREVIEW_SIZES.laptop;
    const w = previewRotated ? base.h : base.w;
    const h = previewRotated ? base.w : base.h;
    const isFs = wrap && wrap.dataset.fsMode === '1';

    if (lbl) lbl.textContent = `${w} × ${h}`;
    if (!box) return;

    if (isFs && previewDevice === 'laptop') {
      box.style.width = '100%';
      box.style.height = '100%';
      box.style.borderWidth = '0px';
      box.style.borderRadius = '0px';
    } else {
      box.style.width = `${w}px`;
      box.style.height = `${h}px`;
      box.style.borderWidth = '1px';
      box.style.borderRadius = '6px';
    }
  }

  window.setQmapsPreviewDevice = function (device) {
    previewDevice = PREVIEW_SIZES[device] ? device : 'laptop';
    previewRotated = false;
    applyPreviewFrameLayout();

    document.querySelectorAll('[data-preview-dev]').forEach(btn => {
      const active = btn.getAttribute('data-preview-dev') === previewDevice;
      btn.className = active
        ? 'w-8 h-8 rounded-full inline-flex items-center justify-center bg-sky-100 text-sky-700 cursor-pointer transition'
        : 'w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer transition';
    });
  };

  window.rotateQmapsPreview = function () {
    previewRotated = !previewRotated;
    applyPreviewFrameLayout();
  };

  window.openQmapsPreviewNewTab = function () {
    const nik = (document.getElementById('specPreviewAsNik')?.value || '').trim();
    const base = window.location.origin + window.location.pathname + '?preview=1';
    window.open(nik ? `${base}&previewNik=${encodeURIComponent(nik)}` : base, '_blank', 'noopener,noreferrer');
  };

  window.applyQmapsPreviewUser = function () {
    const iframe = document.getElementById('qmapsSpecPreviewIframe');
    const nik = (document.getElementById('specPreviewAsNik')?.value || '').trim();
    const base = window.location.origin + window.location.pathname + '?preview=1';
    if (iframe) iframe.src = nik ? `${base}&previewNik=${encodeURIComponent(nik)}` : base;
  };

  window.toggleQmapsPreviewFullscreen = function (forceState) {
    const wrap = document.getElementById('qmapsSpecPreviewWrap');
    const btn = document.getElementById('specPreviewFsBtn');
    if (!wrap) return;

    const currentlyFs = wrap.dataset.fsMode === '1';
    const nextFs = typeof forceState === 'boolean' ? forceState : !currentlyFs;
    wrap.dataset.fsMode = nextFs ? '1' : '0';

    if (nextFs) {
      wrap.classList.add('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen');
      if (btn) btn.textContent = '✕';
    } else {
      wrap.classList.remove('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen');
      if (btn) btn.textContent = '⛶';
    }

    applyPreviewFrameLayout();
  };

  window.reloadQmapsPreview = function () {
    window.applyQmapsPreviewUser();
  };

  window.toggleQmapsSpecMode = function (mode) {
    const gw = document.getElementById('qmapsSpecGraphWrap');
    const lw = document.getElementById('qmapsSpecListWrap');
    const pw = document.getElementById('qmapsSpecPreviewWrap');
    const bg = document.getElementById('specBtnGraph');
    const bl = document.getElementById('specBtnList');
    const bp = document.getElementById('specBtnPreview');
    if (!gw || !lw) return;

    const isGraph = mode === 'graph';
    const isList = mode === 'list';
    const isPreview = mode === 'preview';

    if (!isPreview && pw && pw.dataset.fsMode === '1') {
      window.toggleQmapsPreviewFullscreen(false);
    }

    gw.classList.toggle('hidden', !isGraph);
    lw.classList.toggle('hidden', !isList);
    if (pw) {
      pw.classList.toggle('hidden', !isPreview);
      pw.classList.toggle('flex', isPreview);
    }

    if (isList && auditTableDirty) renderAuditTable();
    if (isPreview) {
      const iframe = document.getElementById('qmapsSpecPreviewIframe');
      if (iframe && !iframe.getAttribute('src')) {
        window.applyQmapsPreviewUser();
      }
      applyPreviewFrameLayout();
    }

    const activeCls = (border) => `px-2.5 py-1 text-[10.5px] font-bold bg-sky-100 text-sky-800 ${border ? 'border-l border-slate-300' : ''} cursor-pointer`;
    const idleCls   = (border) => `px-2.5 py-1 text-[10.5px] font-bold bg-white text-slate-600 hover:bg-slate-50 ${border ? 'border-l border-slate-300' : ''} cursor-pointer`;

    if (bl) bl.className = isList    ? activeCls(false) : idleCls(false);
    if (bg) bg.className = isGraph   ? activeCls(true)  : idleCls(true);
    if (bp) bp.className = isPreview ? activeCls(true)  : idleCls(true);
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

    const a = node.audit;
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
    if (typeof window.applyQmapsLiveMenuConfig === 'function') {
      window.applyQmapsLiveMenuConfig();
    }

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

  window.mountSystemArchitectureView = function () {
    if (!isCurrentUserAllowedForArch()) {
      if (typeof showToast === 'function') showToast('Akses System Architecture khusus NIK 20210005.', 'warning');
      return;
    }

    if (!domInjected) {
      const mainEl = document.querySelector('#appShell main');
      if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', SECTION_HTML);
      domInjected = true;
      bindSpecListeners();
    }

    const sec = document.getElementById('tab-system-arch');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }
    if (typeof setSafeText === 'function') {
      setSafeText('gnisBreadcrumbTitle', '[SYS-ARCH] System Manager > System Architecture & Audit Graph');
    }

    scanLiveQmapsSystemFlow();
    rebuildAndRenderSpecGraph();
  };
})();
