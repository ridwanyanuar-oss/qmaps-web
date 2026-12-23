// =========================================================================
// QMAPS MASTER STUDIO — APPSHEET EDITOR + GITHUB IDE + CLOUDFLARE + APK DEPLOY
// File: qmaps/js/qmaps-studio.js
// Khusus NIK: 20210005
// =========================================================================
(function () {
  window.__QMAPS_STUDIO_LOADED__ = true;

  const ALLOWED_NIK = '20210005';
  const STATE_KEY = 'qmaps_studio_state_v4';
  const MENU_CFG_KEY = 'qmaps_live_menu_config_v1';
  const GH_CFG_KEY = 'qmaps_studio_gh_cfg_v1';
  const CF_CFG_KEY = 'qmaps_studio_cf_cfg_v1';

  const DEFAULT_STATE = {
    app: {
      name: 'qmaps-portal',
      version: 'v2027.004',
      description: 'Q-MAPS Portal 2027 Field Operation & Master Studio',
      logo: 'qmapsportal.png',
      deployed: true
    },
    deploy: {
      brandedEnabled: true,
      android: {
        appId: 'com.ktng.qmapsportal',
        enabled: true,
        versionNumber: 1,
        versionName: '1.0.0',
        apkUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.apk',
        aabUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.aab',
        webUrl: 'https://ktng.asia/',
        lastBuiltAt: ''
      },
      ios: {
        bundleId: '',
        shortVersion: '1.0.0',
        certFileName: '',
        certPassword: '',
        appStoreProfileName: '',
        adHocProfileName: '',
        locationDesc: 'Q-MAPS membutuhkan akses lokasi GPS untuk validasi titik presensi dan kunjungan outlet.',
        cameraDesc: 'Q-MAPS membutuhkan akses kamera untuk verifikasi wajah dan dokumentasi outlet.',
        galleryDesc: 'Q-MAPS membutuhkan akses galeri untuk mengunggah foto profil atau lampiran laporan.',
        firebaseFileName: ''
      }
    },
    warnings: [
      { id: 'w1', text: 'Studio schema disimpan di localStorage (qmaps_studio_state_v4)', detail: 'Gunakan Manage > Export / Reset untuk backup JSON berkala.' }
    ],
    tables: [
      {
        id: 'tbl_cust', name: 'Cust', source: 'Cloudflare D1', qualifier: 'customers', datasource: 'D1',
        access: { read: true, add: true, update: true, delete: false },
        securityFilter: '[region] = USERREGION()',
        columns: [
          { name: 'id', type: 'Text', key: true, label: false, required: true, virtual: false, appFormula: '', initialValue: 'UNIQUEID()', showIf: 'TRUE', editableIf: 'FALSE', validIf: '' },
          { name: 'outlet_name', type: 'Text', key: false, label: true, required: true, virtual: false, appFormula: '', initialValue: '', showIf: 'TRUE', editableIf: 'TRUE', validIf: 'LEN([outlet_name]) >= 3' },
          { name: 'region', type: 'Enum', key: false, label: false, required: true, virtual: false, appFormula: '', initialValue: 'USERREGION()', showIf: 'TRUE', editableIf: 'TRUE', validIf: '' },
          { name: 'channel', type: 'Enum', key: false, label: false, required: true, virtual: false, appFormula: '', initialValue: '"NON KPP"', showIf: 'TRUE', editableIf: 'TRUE', validIf: 'IN([channel], LIST("KPP", "NON KPP", "WS"))' },
          { name: 'target_qty', type: 'Number', key: false, label: false, required: false, virtual: false, appFormula: '', initialValue: '10', showIf: 'TRUE', editableIf: 'TRUE', validIf: '[target_qty] >= 0' },
          { name: 'latlng', type: 'LatLong', key: false, label: false, required: false, virtual: false, appFormula: '', initialValue: '', showIf: 'TRUE', editableIf: 'TRUE', validIf: '' },
          { name: 'display_label', type: 'Text', key: false, label: false, required: false, virtual: true, appFormula: 'CONCATENATE([region], " - ", UPPER([outlet_name]))', initialValue: '', showIf: 'TRUE', editableIf: 'FALSE', validIf: '' }
        ]
      },
      {
        id: 'tbl_users', name: 'Users', source: 'Cloudflare D1', qualifier: 'users', datasource: 'D1',
        access: { read: true, add: true, update: true, delete: false },
        securityFilter: 'TRUE',
        columns: [
          { name: 'nik', type: 'Text', key: true, label: false, required: true, virtual: false, appFormula: '', initialValue: '', showIf: 'TRUE', editableIf: 'FALSE', validIf: 'LEN([nik]) >= 6' },
          { name: 'name', type: 'Text', key: false, label: true, required: true, virtual: false, appFormula: '', initialValue: '', showIf: 'TRUE', editableIf: 'TRUE', validIf: '' },
          { name: 'position', type: 'Enum', key: false, label: false, required: true, virtual: false, appFormula: '', initialValue: '"SR"', showIf: 'TRUE', editableIf: 'USERROLE() = "ADMIN"', validIf: '' },
          { name: 'region', type: 'Text', key: false, label: false, required: true, virtual: false, appFormula: '', initialValue: '', showIf: 'TRUE', editableIf: 'TRUE', validIf: '' },
          { name: 'status', type: 'Enum', key: false, label: false, required: true, virtual: false, appFormula: '', initialValue: '"ACTIVE"', showIf: 'TRUE', editableIf: 'TRUE', validIf: 'IN([status], LIST("ACTIVE", "NON"))' }
        ]
      }
    ],
    slices: [
      { id: 'slc_kpp', name: 'Cust_KPP', sourceTable: 'Cust', filter: '[channel] = "KPP"' },
      { id: 'slc_active', name: 'Users_Active', sourceTable: 'Users', filter: '[status] = "ACTIVE"' }
    ],
    views: [
      { id: 'vw_home', name: 'Home', data: 'Cust', type: 'dashboard', position: 'middle', interactive: true, showIf: 'TRUE' },
      { id: 'vw_map', name: 'Coverage Maps', data: 'Cust', type: 'map', position: 'first', interactive: false, showIf: 'TRUE' }
    ],
    actions: [
      { id: 'act_go_loc', name: 'GO TO LOCATION', table: 'Cust', type: 'External: go to a website', target: 'CONCATENATE("https://www.google.com/maps/dir/", [latlng])', condition: 'ISNOTBLANK([latlng])', position: 'Inline', column: 'latlng', launchExternal: false },
      { id: 'act_sync', name: 'Sync Data D1', table: 'Cust', type: 'App: sync app data', target: 'SYNC()', condition: 'TRUE', position: 'Primary', column: 'id', launchExternal: false }
    ],
    bots: [
      { id: 'bot_1', name: 'Daily Visit Summary', event: 'Schedule (Daily 18:00)', condition: 'COUNT(Cust[id]) > 0', process: 'Generate Report', status: 'ON' }
    ],
    security: { requireSignIn: true, dataIsPublic: false, authorizedInsecure: false }
  };

  const SAMPLE_FALLBACK = {
    Cust: [
      { id: 'C-001', outlet_name: 'Toko Sinar Jaya', region: 'BJM-1', channel: 'KPP', target_qty: 25, latlng: '-3.3186,114.5944' },
      { id: 'C-002', outlet_name: 'Warung Berkah', region: 'BJM-1', channel: 'NON KPP', target_qty: 12, latlng: '-3.3241,114.6012' },
      { id: 'C-003', outlet_name: 'Grosir Borneo', region: 'BJM-2', channel: 'WS', target_qty: 40, latlng: '-3.4420,114.8410' }
    ],
    Users: [
      { nik: '20210005', name: 'Admin Q-MAPS', position: 'AREA MANAGER', region: 'ALL', status: 'ACTIVE' },
      { nik: '20220112', name: 'Budi Santoso', position: 'SR', region: 'BJM-1', status: 'ACTIVE' }
    ]
  };

  const FN_LIBRARY = {
    'Yes/No': [
      { sig: 'IF(cond, then, else)', tpl: 'IF([target_qty] >= 20, "HIGH", "NORMAL")' },
      { sig: 'AND(c1, c2, ...)', tpl: 'AND([channel] = "KPP", [target_qty] >= 15)' },
      { sig: 'OR(c1, c2, ...)', tpl: 'OR([channel] = "KPP", [channel] = "WS")' },
      { sig: 'NOT(cond)', tpl: 'NOT([channel] = "NON KPP")' },
      { sig: 'ISBLANK(val)', tpl: 'ISBLANK([latlng])' },
      { sig: 'ISNOTBLANK(val)', tpl: 'ISNOTBLANK([latlng])' },
      { sig: 'IN(val, list)', tpl: 'IN([channel], LIST("KPP", "WS"))' },
      { sig: 'CONTAINS(text, sub)', tpl: 'CONTAINS(UPPER([outlet_name]), "TOKO")' }
    ],
    'Text': [
      { sig: 'CONCATENATE(a, b, ...)', tpl: 'CONCATENATE([region], " - ", [outlet_name])' },
      { sig: 'UPPER(text)', tpl: 'UPPER([outlet_name])' },
      { sig: 'LOWER(text)', tpl: 'LOWER([outlet_name])' },
      { sig: 'TRIM(text)', tpl: 'TRIM([outlet_name])' },
      { sig: 'LEN(text)', tpl: 'LEN([outlet_name])' },
      { sig: 'LEFT(text, n)', tpl: 'LEFT([id], 3)' },
      { sig: 'RIGHT(text, n)', tpl: 'RIGHT([id], 3)' }
    ],
    'Lists & Data': [
      { sig: 'LIST(a, b, ...)', tpl: 'LIST("KPP", "NON KPP", "WS")' },
      { sig: 'SELECT(Table[Col], cond)', tpl: 'SELECT(Cust[outlet_name], [channel] = "KPP")' },
      { sig: 'COUNT(list)', tpl: 'COUNT(SELECT(Cust[id], [channel] = "KPP"))' },
      { sig: 'SUM(list)', tpl: 'SUM(Cust[target_qty])' },
      { sig: 'AVERAGE(list)', tpl: 'AVERAGE(Cust[target_qty])' }
    ],
    'Time & User': [
      { sig: 'USEREMAIL()', tpl: 'USEREMAIL()' },
      { sig: 'USERREGION()', tpl: 'USERREGION()' },
      { sig: 'USERROLE()', tpl: 'USERROLE()' },
      { sig: 'TODAY()', tpl: 'TODAY()' },
      { sig: 'NOW()', tpl: 'NOW()' },
      { sig: 'UNIQUEID()', tpl: 'UNIQUEID()' }
    ]
  };

  const PREVIEW_SIZES = {
    mobile: { w: 360, h: 680 },
    tablet: { w: 768, h: 1024 },
    laptop: { w: 1280, h: 720 }
  };

  const SUB_TABS = {
    home: [],
    info: [
      { id: 'dashboard', label: 'Audit List' },
      { id: 'properties', label: 'Properties' },
      { id: 'errors', label: 'Errors' },
      { id: 'spec', label: 'Spec' }
    ],
    data: [{ id: 'tables', label: 'Tables' }, { id: 'columns', label: 'Columns' }, { id: 'slices', label: 'Slices' }],
    ux: [{ id: 'views', label: 'Views' }, { id: 'menu', label: 'Sidebar Menu' }],
    behavior: [{ id: 'actions', label: 'Actions' }],
    automation: [{ id: 'bots', label: 'Bots' }],
    security: [{ id: 'signin', label: 'Require Sign-In' }, { id: 'filters', label: 'Security Filters' }],
    github: [{ id: 'editor', label: 'Code Editor' }, { id: 'settings', label: 'GitHub Config' }],
    cloudflare: [{ id: 'd1', label: 'D1 SQL Console' }, { id: 'cache', label: 'Cache & Deploy' }, { id: 'settings', label: 'CF Config' }],
    manage: [
      { id: 'deploy', label: 'Deploy / APK' },
      { id: 'versions', label: 'Versions' },
      { id: 'backup', label: 'Export / Reset' }
    ]
  };

  let st = ensureDeployDefaults(loadJson(STATE_KEY, DEFAULT_STATE));
  let ghCfg = loadJson(GH_CFG_KEY, { owner: '', repo: '', branch: 'main', token: '' });
  let cfCfg = loadJson(CF_CFG_KEY, { accountId: '', zoneId: '', dbId: '', token: '', proxyUrl: '' });

  let history = [JSON.stringify(st)];
  let histIdx = 0;
  let dirty = false;

  let nav = 'manage';
  let subTab = 'deploy';
  let selectedTableId = st.tables[0]?.id || null;
  let previewDev = 'mobile';
  let previewRotated = false;
  let previewFs = false;
  let previewOpen = true;
  let previewAsNik = '';
  let injected = false;
  let exprCtx = null;
  let exprFnTab = 'Yes/No';
  let auditRowsCache = null;

  // GitHub state
  let ghTree = [];
  let ghFilter = '';
  let ghCurrentPath = '';
  let ghCurrentSha = '';
  let ghOriginalContent = '';
  let ghEditorContent = '';
  let ghStatusMsg = 'Belum terhubung. Isi Repo & Token di tab GitHub Config lalu klik Connect.';
  let ghLoading = false;
  let ghOpenFolders = new Set(['qmaps', 'qmaps/js']);
  let ghActionState = { status: 'idle', name: '', url: '', updatedAt: '' };
  let ghActionTimer = null;

  // Cloudflare state
  let cfSql = "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;";
  let cfResult = null;
  let cfStatusMsg = 'Masukkan Account ID / Zone ID / D1 Database ID / Token (atau Proxy URL) di tab CF Config.';
  let cfLoading = false;
  let cfTableCounts = {};
  const CF_TABLE_SOURCES = {
    customers: 'Cloudflare D1 • /api/customers & /api/sync/customers',
    sales_detail: 'Cloudflare D1 • /api/sales-detail & /api/sync/sales-detail',
    org_users: 'Cloudflare D1 • /api/org-structure & /api/login',
    org_settings: 'Cloudflare D1 • /api/org-structure/permissions',
    _cf_KV: 'Cloudflare Internal / KV Metadata'
  };

  // =========================================================================
  // HELPERS
  // =========================================================================
  function ensureDeployDefaults(obj) {
    if (!obj || typeof obj !== 'object') return JSON.parse(JSON.stringify(DEFAULT_STATE));
    if (!obj.deploy) obj.deploy = JSON.parse(JSON.stringify(DEFAULT_STATE.deploy));
    if (!obj.deploy.android) obj.deploy.android = JSON.parse(JSON.stringify(DEFAULT_STATE.deploy.android));
    if (!obj.deploy.ios) obj.deploy.ios = JSON.parse(JSON.stringify(DEFAULT_STATE.deploy.ios));
    return obj;
  }

  function isAllowed() {
    const nik = String((window.state && window.state.currentUser && window.state.currentUser.nik) || '').trim();
    if (nik) return nik === ALLOWED_NIK;
    try {
      const u = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null');
      return String((u && u.nik) || '').trim() === ALLOWED_NIK;
    } catch (_) { return false; }
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(fallback));
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function loadMenuCfg() { return loadJson(MENU_CFG_KEY, {}); }
  function saveMenuCfg(cfg) {
    saveJson(MENU_CFG_KEY, cfg);
    if (typeof window.applyQmapsLiveMenuConfig === 'function') window.applyQmapsLiveMenuConfig();
  }

  function notify(msg, type = 'success') {
    if (typeof window.showToast === 'function') window.showToast(msg, type);
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function downloadTextFile(filename, content, mime = 'application/json') {
    const b = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function pushChange() {
    history = history.slice(0, histIdx + 1);
    history.push(JSON.stringify(st));
    if (history.length > 30) history.shift();
    histIdx = history.length - 1;
    dirty = true;
    updateTopBarButtons();
  }

  function saveStateNow() {
    saveJson(STATE_KEY, st);
    dirty = false;
    updateTopBarButtons();
    notify('Perubahan Studio disimpan ke localStorage.', 'success');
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

  // =========================================================================
  // APPSHEET EXPRESSION ENGINE
  // =========================================================================
  function getUserContext() {
    const cu = (window.state && window.state.currentUser) || {};
    const targetNik = (previewAsNik || cu.nik || ALLOWED_NIK).trim();
    const userRow = getTableRows('Users').find(u => String(u.nik) === targetNik);
    return {
      nik: targetNik,
      email: `${targetNik}@ktng.asia`,
      region: (userRow && userRow.region) || cu.region || 'BJM-1',
      role: (userRow && userRow.position) || cu.position || 'ADMIN'
    };
  }

  function getTableRows(tableName) {
    const name = String(tableName || '').trim();
    if (name.toLowerCase() === 'cust' && window.state && Array.isArray(window.state.outlets) && window.state.outlets.length > 0) {
      return window.state.outlets.slice(0, 25).map((o, i) => ({
        id: o.id || o.outlet_id || `C-${i + 1}`,
        outlet_name: o.name || o.outlet_name || o.nama || `Outlet ${i + 1}`,
        region: o.region || o.reg || 'BJM-1',
        channel: o.channel || o.type || (o.isKpp ? 'KPP' : 'NON KPP'),
        target_qty: Number(o.target_qty || o.qty || (10 + (i % 5) * 5)),
        latlng: (o.lat && o.lng) ? `${o.lat},${o.lng}` : ''
      }));
    }
    return SAMPLE_FALLBACK[name] || [{ id: 'R-001', name: 'Sample Row 1' }];
  }

  function splitTopLevelArgs(argStr) {
    const out = [];
    let cur = '', depth = 0, inStr = false, qChar = '';
    for (let i = 0; i < argStr.length; i++) {
      const ch = argStr[i];
      if (inStr) {
        cur += ch;
        if (ch === qChar && argStr[i - 1] !== '\\') inStr = false;
      } else {
        if (ch === '"' || ch === "'") { inStr = true; qChar = ch; cur += ch; }
        else if (ch === '(') { depth++; cur += ch; }
        else if (ch === ')') { depth--; cur += ch; }
        else if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
    }
    if (cur.trim() !== '') out.push(cur.trim());
    return out;
  }

  function evalAppSheetCore(rawExpr, row, tableName) {
    let expr = String(rawExpr || '').trim();
    if (!expr) return '';
    if (expr.startsWith('=')) expr = expr.slice(1).trim();
    if (/^TRUE$/i.test(expr)) return true;
    if (/^FALSE$/i.test(expr)) return false;
    if (/^NULL$/i.test(expr)) return null;

    if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
      let closedEarly = false;
      for (let i = 1; i < expr.length - 1; i++) {
        if (expr[i] === expr[0] && expr[i - 1] !== '\\') { closedEarly = true; break; }
      }
      if (!closedEarly) return expr.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
    }
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);

    if (expr.startsWith('(') && expr.endsWith(')')) {
      let d = 0, wraps = true, inS = false, qc = '';
      for (let i = 0; i < expr.length - 1; i++) {
        const c = expr[i];
        if (inS) { if (c === qc && expr[i - 1] !== '\\') inS = false; continue; }
        if (c === '"' || c === "'") { inS = true; qc = c; continue; }
        if (c === '(') d++; else if (c === ')') d--;
        if (d === 0) { wraps = false; break; }
      }
      if (wraps) return evalAppSheetCore(expr.slice(1, -1), row, tableName);
    }

    const findOp = (ops) => {
      let d = 0, inS = false, qc = '';
      for (let i = expr.length - 1; i >= 0; i--) {
        const c = expr[i];
        if (inS) { if (c === qc && expr[i - 1] !== '\\') inS = false; continue; }
        if (c === '"' || c === "'") { inS = true; qc = c; continue; }
        if (c === ')') d++; else if (c === '(') d--;
        if (d === 0) {
          for (const op of ops) {
            if (expr.slice(i - op.length + 1, i + 1) === op) return { idx: i - op.length + 1, op };
          }
        }
      }
      return null;
    };

    const cmp = findOp(['<>', '!=', '<=', '>=', '=', '<', '>']);
    if (cmp) {
      const L = evalAppSheetCore(expr.slice(0, cmp.idx), row, tableName);
      const R = evalAppSheetCore(expr.slice(cmp.idx + cmp.op.length), row, tableName);
      if (cmp.op === '=') return String(L ?? '').toLowerCase() === String(R ?? '').toLowerCase();
      if (cmp.op === '<>' || cmp.op === '!=') return String(L ?? '').toLowerCase() !== String(R ?? '').toLowerCase();
      if (cmp.op === '<') return Number(L) < Number(R);
      if (cmp.op === '>') return Number(L) > Number(R);
      if (cmp.op === '<=') return Number(L) <= Number(R);
      if (cmp.op === '>=') return Number(L) >= Number(R);
    }

    const tc = expr.match(/^([A-Za-z_]\w*)\[([A-Za-z_]\w*)\]$/);
    if (tc) return getTableRows(tc[1]).map(r => r[tc[2]]);

    const cm = expr.match(/^\[([A-Za-z_]\w*)\]$/);
    if (cm) return (row && cm[1] in row) ? row[cm[1]] : '';

    const fm = expr.match(/^([A-Za-z_]\w*)\s*\(([\s\S]*)\)$/);
    if (fm) {
      const fn = fm[1].toUpperCase();
      const args = splitTopLevelArgs(fm[2]);
      const ev = (a) => evalAppSheetCore(a, row, tableName);
      const u = getUserContext();
      switch (fn) {
        case 'USEREMAIL': return u.email;
        case 'USERREGION': return u.region;
        case 'USERROLE': return u.role;
        case 'TODAY': return new Date().toISOString().slice(0, 10);
        case 'NOW': return new Date().toISOString().replace('T', ' ').slice(0, 19);
        case 'UNIQUEID': return Math.random().toString(16).slice(2, 10);
        case 'CONCATENATE': return args.map(a => String(ev(a) ?? '')).join('');
        case 'UPPER': return String(ev(args[0]) ?? '').toUpperCase();
        case 'LOWER': return String(ev(args[0]) ?? '').toLowerCase();
        case 'TRIM': return String(ev(args[0]) ?? '').trim();
        case 'LEN': return String(ev(args[0]) ?? '').length;
        case 'LEFT': return String(ev(args[0]) ?? '').slice(0, Number(ev(args[1]) || 0));
        case 'RIGHT': { const s = String(ev(args[0]) ?? ''); return s.slice(Math.max(0, s.length - Number(ev(args[1]) || 0))); }
        case 'CONTAINS': return String(ev(args[0]) ?? '').toLowerCase().includes(String(ev(args[1]) ?? '').toLowerCase());
        case 'ISBLANK': { const v = ev(args[0]); return v === '' || v === null || v === undefined; }
        case 'ISNOTBLANK': { const v = ev(args[0]); return !(v === '' || v === null || v === undefined); }
        case 'NOT': return !Boolean(ev(args[0]));
        case 'AND': return args.every(a => Boolean(ev(a)));
        case 'OR': return args.some(a => Boolean(ev(a)));
        case 'IF': return Boolean(ev(args[0])) ? ev(args[1]) : ev(args[2]);
        case 'LIST': return args.map(ev);
        case 'IN': {
          const val = String(ev(args[0]) ?? '').toLowerCase();
          const list = ev(args[1]);
          return Array.isArray(list) && list.map(x => String(x ?? '').toLowerCase()).includes(val);
        }
        case 'SELECT': {
          const m = String(args[0] || '').match(/^([A-Za-z_]\w*)\[([A-Za-z_]\w*)\]$/);
          if (!m) throw new Error('Format SELECT: Table[Column], kondisi');
          return getTableRows(m[1]).filter(r => Boolean(evalAppSheetCore(args[1] || 'TRUE', r, m[1]))).map(r => r[m[2]]);
        }
        case 'COUNT': { const l = ev(args[0]); return Array.isArray(l) ? l.length : 0; }
        case 'SUM': { const l = ev(args[0]); return Array.isArray(l) ? l.reduce((s, n) => s + (Number(n) || 0), 0) : 0; }
        case 'AVERAGE': { const l = ev(args[0]); return (Array.isArray(l) && l.length) ? (l.reduce((s, n) => s + (Number(n) || 0), 0) / l.length).toFixed(2) : 0; }
        case 'SYNC': return 'SYNC_TRIGGERED';
        default: throw new Error(`Fungsi tidak dikenal: ${fn}()`);
      }
    }
    throw new Error(`Sintaks tidak dikenal: "${expr}"`);
  }

  function evalFormula(expr, row, tableName) {
    try {
      const value = evalAppSheetCore(expr, row, tableName);
      const type = Array.isArray(value) ? 'List' : typeof value === 'boolean' ? 'Yes/No' : typeof value === 'number' ? 'Number' : 'Text';
      return { ok: true, value, type };
    } catch (e) {
      return { ok: false, error: e.message || String(e), type: 'Error' };
    }
  }

  // =========================================================================
  // APK / BRANDED APPS GENERATOR HELPERS
  // =========================================================================
  function buildCapacitorConfig() {
    const a = st.deploy.android;
    return JSON.stringify({
      appId: a.appId || 'com.ktng.qmapsportal',
      appName: st.app.name || 'Q-MAPS Portal',
      webDir: 'www',
      server: {
        url: a.webUrl || 'https://ktng.asia/',
        cleartext: false
      },
      android: {
        buildOptions: {
          releaseType: 'APK'
        }
      }
    }, null, 2);
  }

  function buildPwaManifest() {
    return JSON.stringify({
      name: st.app.name || 'Q-MAPS PORTAL 2027',
      short_name: 'Q-MAPS',
      start_url: '/',
      display: 'fullscreen',
      orientation: 'portrait',
      background_color: '#020817',
      theme_color: '#1E3A5F',
      icons: [
        { src: st.app.logo || 'qmapsportal.png', sizes: '192x192', type: 'image/png' },
        { src: st.app.logo || 'qmapsportal.png', sizes: '512x512', type: 'image/png' }
      ]
    }, null, 2);
  }

  function buildGithubApkWorkflowYaml() {
    const a = st.deploy.android;
    return `name: Build Q-MAPS Android APK
on:
  workflow_dispatch:
jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - name: Initialize Capacitor Android Project
        run: |
          npm init -y
          npm install @capacitor/core @capacitor/cli @capacitor/android
          npx cap init "${st.app.name || 'Q-MAPS Portal'}" "${a.appId || 'com.ktng.qmapsportal'}" --web-dir=.
          npx cap add android
          npx cap sync android
      - name: Build Debug APK
        working-directory: android
        run: ./gradlew assembleDebug
      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: qmaps-portal-v${a.versionNumber || 1}
          path: android/app/build/outputs/apk/debug/app-debug.apk
`;
  }

  async function ghPutRawFile(path, content, message) {
    if (!ghCfg.owner || !ghCfg.repo || !ghCfg.token) {
      throw new Error('Konfigurasi GitHub (Owner, Repo, PAT) belum diisi di menu GitHub IDE > GitHub Config.');
    }
    const encPath = path.split('/').map(encodeURIComponent).join('/');
    const url = `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${encPath}`;
    let sha = '';
    try {
      const checkRes = await fetch(`${url}?ref=${encodeURIComponent(ghCfg.branch || 'main')}`, { headers: ghHeaders(), cache: 'no-store' });
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        sha = checkData.sha || '';
      }
    } catch (_) {}

    const body = { message, content: utf8ToBase64(content), branch: ghCfg.branch || 'main' };
    if (sha) body.sha = sha;
    const res = await fetch(url, {
      method: 'PUT',
      headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
  }

  // =========================================================================
  // GITHUB REST API CLIENT + LIVE ACTIONS SPINNER POLLING
  // =========================================================================
  function ghHeaders() {
    const h = { Accept: 'application/vnd.github+json' };
    if (ghCfg.token) h.Authorization = `Bearer ${ghCfg.token.trim()}`;
    return h;
  }

  function renderGhActionBadgeHtml() {
    const s = ghActionState;
    if (s.status === 'running' || s.status === 'queued') {
      return `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-[10.5px] font-bold">
          <span class="w-3 h-3 rounded-full border-2 border-amber-600 border-t-transparent animate-spin inline-block"></span>
          <span>Action: ${esc(s.status === 'queued' ? 'Antre' : 'Berjalan')}${s.name ? ` (${esc(s.name)})` : ''}</span>
          ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" class="underline ml-1">Lihat</a>` : ''}
        </span>
      `;
    }
    if (s.status === 'success') {
      return `
        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10.5px] font-bold">
          <span>✓ Action: Sukses</span>
          ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" class="underline ml-1">Log</a>` : ''}
        </span>
      `;
    }
    if (s.status === 'failure' || s.status === 'cancelled') {
      return `
        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-700 text-[10.5px] font-bold">
          <span>✕ Action: ${esc(s.status === 'cancelled' ? 'Dibatalkan' : 'Gagal')}</span>
          ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" class="underline ml-1">Log</a>` : ''}
        </span>
      `;
    }
    return '';
  }

  function updateGhActionBadgesInDom() {
    const html = renderGhActionBadgeHtml();
    document.querySelectorAll('.gh-action-badge-slot').forEach(el => { el.innerHTML = html; });
  }

  function stopGhActionPolling() {
    if (ghActionTimer) {
      clearInterval(ghActionTimer);
      ghActionTimer = null;
    }
  }

  async function ghCheckLatestAction(notifyOnFinish = false) {
    if (!ghCfg.owner || !ghCfg.repo) return;
    try {
      const url = `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/actions/runs?per_page=1`;
      const res = await fetch(url, { headers: ghHeaders(), cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const run = data.workflow_runs && data.workflow_runs[0];
      if (!run) {
        ghActionState = { status: 'idle', name: '', url: '', updatedAt: '' };
        updateGhActionBadgesInDom();
        return;
      }

      const prevStatus = ghActionState.status;
      if (run.status === 'in_progress' || run.status === 'queued' || run.status === 'waiting') {
        ghActionState = {
          status: run.status === 'queued' || run.status === 'waiting' ? 'queued' : 'running',
          name: run.name || 'Workflow',
          url: run.html_url || '',
          updatedAt: run.updated_at || ''
        };
      } else {
        const conclusion = run.conclusion || 'success';
        ghActionState = {
          status: conclusion === 'success' ? 'success' : (conclusion === 'cancelled' ? 'cancelled' : 'failure'),
          name: run.name || 'Workflow',
          url: run.html_url || '',
          updatedAt: run.updated_at || ''
        };
        stopGhActionPolling();
        if (notifyOnFinish && (prevStatus === 'running' || prevStatus === 'queued')) {
          if (conclusion === 'success') notify(`✓ GitHub Action "${run.name}" selesai & SUKSES!`, 'success');
          else notify(`✕ GitHub Action "${run.name}" selesai dengan status: ${conclusion}`, 'error');
        }
      }
      updateGhActionBadgesInDom();
    } catch (_) {}
  }

  function startGhActionPolling() {
    stopGhActionPolling();
    ghActionState = { status: 'queued', name: 'Checking...', url: '', updatedAt: '' };
    updateGhActionBadgesInDom();
    setTimeout(() => ghCheckLatestAction(true), 2000);
    ghActionTimer = setInterval(() => ghCheckLatestAction(true), 5000);
  }

  async function ghLoadTree() {
    if (!ghCfg.owner || !ghCfg.repo) {
      notify('Isi Owner dan Repository terlebih dahulu di GitHub Config.', 'warning');
      subTab = 'settings'; renderAll(); return;
    }
    ghLoading = true; ghStatusMsg = 'Memuat struktur file dari GitHub...'; renderContent();
    try {
      const branch = encodeURIComponent(ghCfg.branch || 'main');
      const url = `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/git/trees/${branch}?recursive=1`;
      const res = await fetch(url, { headers: ghHeaders(), cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
      ghTree = (data.tree || []).filter(it => it.type === 'blob').sort((a, b) => a.path.localeCompare(b.path));
      ghStatusMsg = `Terhubung: ${ghCfg.owner}/${ghCfg.repo} (${ghCfg.branch}) — ${ghTree.length} file.`;
      notify(`Berhasil memuat ${ghTree.length} file dari GitHub.`);
      ghCheckLatestAction(false);
    } catch (e) {
      ghStatusMsg = `Gagal konek GitHub: ${e.message}`;
      notify(ghStatusMsg, 'error');
    } finally {
      ghLoading = false; renderContent();
    }
  }

  async function ghOpenFile(path) {
    ghLoading = true; ghStatusMsg = `Membuka ${path}...`; renderContent();
    try {
      const branch = encodeURIComponent(ghCfg.branch || 'main');
      const encPath = path.split('/').map(encodeURIComponent).join('/');
      const url = `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${encPath}?ref=${branch}`;
      const res = await fetch(url, { headers: ghHeaders(), cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
      ghCurrentPath = path;
      ghCurrentSha = data.sha || '';
      ghOriginalContent = data.encoding === 'base64' ? base64ToUtf8(data.content) : (data.content || '');
      ghEditorContent = ghOriginalContent;
      ghStatusMsg = `Dibuka: ${path} (${data.size} bytes)`;
    } catch (e) {
      ghStatusMsg = `Gagal membuka file: ${e.message}`;
      notify(ghStatusMsg, 'error');
    } finally {
      ghLoading = false; renderContent();
    }
  }

  async function ghCommitFile() {
    if (!ghCurrentPath) return notify('Pilih file terlebih dahulu.', 'warning');
    if (!ghCfg.token) return notify('Personal Access Token (PAT) wajib diisi untuk Commit & Push.', 'warning');
    const msg = (document.getElementById('ghCommitMsg')?.value || '').trim() || `Update ${ghCurrentPath} via Q-MAPS Master Studio`;
    const ta = document.getElementById('ghCodeTextarea');
    if (ta) ghEditorContent = ta.value;
    ghLoading = true; ghStatusMsg = `Menyimpan & push ${ghCurrentPath}...`; renderContent();
    try {
      const data = await ghPutRawFile(ghCurrentPath, ghEditorContent, msg);
      ghCurrentSha = data.content?.sha || ghCurrentSha;
      ghOriginalContent = ghEditorContent;
      ghStatusMsg = `✓ Push sukses ke branch ${ghCfg.branch}: ${ghCurrentPath}`;
      notify('Commit & Push berhasil! Memantau status GitHub Actions...', 'success');
      if (!ghTree.some(f => f.path === ghCurrentPath)) {
        ghTree.push({ path: ghCurrentPath, type: 'blob' });
        ghTree.sort((a, b) => a.path.localeCompare(b.path));
      }
      startGhActionPolling();
    } catch (e) {
      ghStatusMsg = `✕ Gagal push: ${e.message}`;
      notify(ghStatusMsg, 'error');
    } finally {
      ghLoading = false; renderContent();
    }
  }

  async function ghDeleteFile() {
    if (!ghCurrentPath || !ghCurrentSha) return notify('Pilih file yang ada di repo.', 'warning');
    if (!ghCfg.token) return notify('PAT wajib diisi untuk menghapus file.', 'warning');
    if (!confirm(`Hapus file "${ghCurrentPath}" secara permanen dari GitHub branch ${ghCfg.branch}?`)) return;
    ghLoading = true;
    try {
      const encPath = ghCurrentPath.split('/').map(encodeURIComponent).join('/');
      const url = `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${encPath}`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: `Delete ${ghCurrentPath} via Q-MAPS Master Studio`, sha: ghCurrentSha, branch: ghCfg.branch || 'main' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
      ghTree = ghTree.filter(f => f.path !== ghCurrentPath);
      ghStatusMsg = `✓ File dihapus: ${ghCurrentPath}`;
      ghCurrentPath = ''; ghCurrentSha = ''; ghEditorContent = ''; ghOriginalContent = '';
      notify('File dihapus dari GitHub.', 'info');
      startGhActionPolling();
    } catch (e) {
      ghStatusMsg = `✕ Gagal hapus: ${e.message}`;
      notify(ghStatusMsg, 'error');
    } finally {
      ghLoading = false; renderContent();
    }
  }

  // =========================================================================
  // CLOUDFLARE REST API CLIENT
  // =========================================================================
  async function cfFetch(apiPath, method = 'GET', bodyObj = null) {
    const base = (cfCfg.proxyUrl || '').trim();
    const targetUrl = base
      ? `${base.replace(/\/+$/, '')}${apiPath}`
      : `https://api.cloudflare.com/client/v4${apiPath}`;
    const headers = { 'Content-Type': 'application/json' };
    if (cfCfg.token) headers.Authorization = `Bearer ${cfCfg.token.trim()}`;
    const res = await fetch(targetUrl, { method, headers, body: bodyObj ? JSON.stringify(bodyObj) : undefined });
    const rawText = await res.text();
    let json = {};
    try {
      json = rawText ? JSON.parse(rawText) : {};
    } catch (_) {
      throw new Error(`HTTP ${res.status}: Respons bukan JSON (${rawText.slice(0, 80) || 'body kosong'})`);
    }
    if (!res.ok || json.success === false) {
      const errMsg = (json.errors && json.errors[0] && json.errors[0].message) || json.error || `HTTP ${res.status}`;
      throw new Error(errMsg);
    }
    return json;
  }

  async function cfFetchTableCounts(names) {
    if (!cfCfg.accountId || !cfCfg.dbId || !Array.isArray(names) || names.length === 0) return;
    await Promise.allSettled(names.map(async (name) => {
      const safe = String(name).replace(/"/g, '""');
      const data = await cfFetch(
        `/accounts/${encodeURIComponent(cfCfg.accountId)}/d1/database/${encodeURIComponent(cfCfg.dbId)}/query`,
        'POST',
        { sql: `SELECT COUNT(*) AS cnt FROM "${safe}";` }
      );
      const cnt = data.result?.[0]?.results?.[0]?.cnt;
      if (cnt !== undefined) cfTableCounts[name] = Number(cnt);
    }));
    renderContent();
  }

  async function cfRunD1Query() {
    const ta = document.getElementById('cfSqlTextarea');
    if (ta) cfSql = ta.value;
    if (!cfCfg.accountId || !cfCfg.dbId) {
      notify('Isi Account ID & D1 Database ID di tab CF Config.', 'warning');
      subTab = 'settings'; renderAll(); return;
    }
    cfLoading = true; cfStatusMsg = 'Menjalankan query D1...'; renderContent();
    try {
      const data = await cfFetch(`/accounts/${encodeURIComponent(cfCfg.accountId)}/d1/database/${encodeURIComponent(cfCfg.dbId)}/query`, 'POST', { sql: cfSql });
      cfResult = data.result?.[0]?.results || [];
      cfStatusMsg = `✓ Query sukses: ${cfResult.length} baris dikembalikan.`;
      notify(cfStatusMsg, 'success');

      if (/sqlite_master/i.test(cfSql) && cfResult.length > 0 && 'name' in cfResult[0]) {
        const names = cfResult.map(r => r.name).filter(Boolean);
        cfFetchTableCounts(names);
      }
    } catch (e) {
      cfResult = null;
      cfStatusMsg = `✕ Error D1: ${e.message}`;
      notify('Gagal menjalankan query D1.', 'error');
    } finally {
      cfLoading = false; renderContent();
    }
  }

  async function cfPurgeCache() {
    if (!cfCfg.zoneId) {
      notify('Isi Zone ID di tab CF Config.', 'warning');
      subTab = 'settings'; renderAll(); return;
    }
    if (!confirm('Purge semua cache Cloudflare untuk zone ini?')) return;
    cfLoading = true; cfStatusMsg = 'Membersihkan cache Cloudflare...'; renderContent();
    try {
      await cfFetch(`/zones/${encodeURIComponent(cfCfg.zoneId)}/purge_cache`, 'POST', { purge_everything: true });
      cfStatusMsg = '✓ Cache Cloudflare berhasil dibersihkan.';
      notify(cfStatusMsg, 'success');
    } catch (e) {
      cfStatusMsg = `✕ Gagal purge cache: ${e.message}`;
      notify(cfStatusMsg, 'error');
    } finally {
      cfLoading = false; renderContent();
    }
  }

  // =========================================================================
  // SHELL HTML
  // =========================================================================
  const SHELL_HTML = `
  <section id="tab-qmaps-studio" class="hidden flex-1 flex-col min-w-0 min-h-0 bg-white overflow-hidden font-sans text-slate-800">
    <header class="h-11 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 select-none">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-7 h-7 rounded bg-[#1a73e8] text-white flex items-center justify-center font-black text-sm shrink-0">Q</div>
        <span id="asTopAppName" class="text-[13.5px] font-semibold text-slate-700 truncate">Q-MAPS Master Studio</span>
        <span class="hidden sm:inline px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 text-[9px] font-mono font-bold">GITHUB • CLOUDFLARE • APK</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="gh-action-badge-slot hidden md:inline-flex"></span>
        <button id="asUndoBtn" type="button" onclick="window.__asUndo()" title="Undo" class="w-7 h-7 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer">↶</button>
        <button id="asRedoBtn" type="button" onclick="window.__asRedo()" title="Redo" class="w-7 h-7 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer">↷</button>
        <button id="asSaveBtn" type="button" onclick="window.__asSave()" disabled class="px-3.5 py-1 rounded text-[11px] font-bold tracking-wider bg-slate-200 text-slate-400 cursor-not-allowed">SAVE</button>
        <button type="button" onclick="window.switchTab && window.switchTab('utama')" title="Kembali ke Portal" class="ml-1 w-7 h-7 rounded-full bg-[#1a73e8] text-white text-xs font-bold cursor-pointer">R</button>
      </div>
    </header>

    <div class="flex flex-1 min-h-0 overflow-hidden">
      <aside class="w-40 shrink-0 bg-white border-r border-slate-200 flex flex-col py-2 select-none overflow-y-auto">
        <div class="px-2.5 mb-2">
          <button type="button" id="asDeployPill" onclick="window.__asToggleDeploy()" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border border-emerald-300 bg-emerald-50 text-emerald-700 cursor-pointer">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span id="asDeployLabel">Deployed</span>
          </button>
        </div>
        <nav id="asSideNav" class="space-y-0.5 px-1.5 text-[11.5px] font-medium text-slate-600"></nav>
      </aside>

      <div class="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
        <div id="asSubTabs" class="flex items-center gap-1 px-3 border-b border-slate-200 bg-white shrink-0 h-9 text-[11.5px] font-semibold overflow-x-auto"></div>
        <div id="asContent" class="flex-1 overflow-auto p-2.5 bg-white"></div>
      </div>

      <div class="relative w-0 shrink-0 z-20 flex items-center">
        <button id="asPrevToggleHandle" type="button" onclick="window.__asTogglePrevPane()" title="Sembunyikan / Tampilkan Preview"
          class="absolute -left-3.5 w-3.5 h-12 bg-white hover:bg-[#e8f0fe] border border-slate-300 border-r-0 rounded-l flex items-center justify-center text-[10px] text-slate-500 hover:text-[#1a73e8] shadow-xs cursor-pointer select-none">▸</button>
      </div>

      <aside id="asRightPane" class="w-[340px] shrink-0 border-l border-slate-200 bg-[#f8f9fa] flex flex-col overflow-hidden transition-all duration-200"></aside>
    </div>
  </section>

  <!-- EXPRESSION ASSISTANT MODAL -->
  <div id="asExprModal" class="hidden fixed inset-0 z-[1800] bg-slate-950/50 flex items-center justify-center p-4">
    <div class="w-full max-w-[760px] max-h-[88vh] bg-white rounded-lg border border-slate-300 shadow-2xl flex flex-col overflow-hidden text-[12px]">
      <div class="px-4 py-2.5 bg-[#f8f9fa] border-b border-slate-200 flex items-center justify-between">
        <div>
          <div class="font-bold text-slate-800 text-[13px]">Expression Assistant — <span id="asExprTitle" class="text-[#1a73e8]">Formula</span></div>
          <div id="asExprTableHint" class="text-[10.5px] text-slate-500">Table: Cust</div>
        </div>
        <button type="button" onclick="window.__asCloseExpr()" class="w-7 h-7 rounded hover:bg-slate-200 text-slate-600 font-bold cursor-pointer">✕</button>
      </div>
      <div class="p-4 flex-1 overflow-auto space-y-3">
        <textarea id="asExprInput" rows="3" oninput="window.__asValidateExpr()" class="w-full px-3 py-2 border border-slate-300 rounded font-mono text-[12.5px] text-[#1967d2] bg-slate-50 focus:bg-white"></textarea>
        <div id="asExprStatus" class="px-3 py-2 rounded text-[11.5px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700">✓ Valid expression</div>
        <div id="asExprTestOut" class="hidden border border-slate-200 rounded bg-slate-50 p-3 space-y-1 max-h-40 overflow-auto"></div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="border border-slate-200 rounded overflow-hidden">
            <div id="asExprFnTabs" class="flex bg-slate-50 border-b border-slate-200 text-[10.5px] font-bold overflow-x-auto"></div>
            <div id="asExprFnList" class="p-2 max-h-40 overflow-auto space-y-1"></div>
          </div>
          <div class="border border-slate-200 rounded overflow-hidden">
            <div class="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10.5px] font-bold text-slate-600">Insert Column</div>
            <div id="asExprColList" class="p-2 max-h-40 overflow-auto flex flex-wrap gap-1.5"></div>
          </div>
        </div>
      </div>
      <div class="px-4 py-2.5 bg-[#f8f9fa] border-t border-slate-200 flex items-center justify-between">
        <button type="button" onclick="window.__asTestExpr()" class="px-3.5 py-1.5 rounded border border-slate-300 bg-white text-[#1a73e8] font-bold cursor-pointer">▶ Test</button>
        <div class="flex gap-2">
          <button type="button" onclick="window.__asCloseExpr()" class="px-3.5 py-1.5 rounded bg-slate-100 text-slate-700 font-bold cursor-pointer">Cancel</button>
          <button type="button" onclick="window.__asSaveExpr()" class="px-4 py-1.5 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">Save</button>
        </div>
      </div>
    </div>
  </div>
  `;

  function exprInputChip(val, handlerJs, placeholder = 'TRUE') {
    const hasVal = String(val || '').trim().length > 0;
    return `<div class="flex items-center border border-slate-300 rounded bg-white overflow-hidden">
      <button type="button" onclick="${handlerJs}" class="px-2 py-1 bg-slate-50 hover:bg-[#e8f0fe] text-[#1a73e8] font-mono font-black border-r border-slate-300 cursor-pointer">=</button>
      <input type="text" value="${esc(val || '')}" placeholder="${esc(placeholder)}" readonly onclick="${handlerJs}" class="w-full px-2 py-1 text-[11px] font-mono ${hasVal ? 'text-[#1967d2]' : 'text-slate-400'} bg-white cursor-pointer truncate" />
    </div>`;
  }

  // =========================================================================
  // RENDERERS
  // =========================================================================
  function renderSideNav() {
    const navEl = document.getElementById('asSideNav');
    if (!navEl) return;
    const items = [
      { id: 'home', icon: '⌂', label: 'Home' },
      { id: 'info', icon: 'ⓘ', label: 'Info' },
      { id: 'data', icon: '🗄', label: 'Data' },
      { id: 'ux', icon: '▤', label: 'UX' },
      { id: 'behavior', icon: '⇄', label: 'Behavior' },
      { id: 'automation', icon: '🤖', label: 'Automation' },
      { id: 'security', icon: '🛡', label: 'Security' },
      { sep: true },
      { id: 'github', icon: '🐙', label: 'GitHub IDE' },
      { id: 'cloudflare', icon: '☁', label: 'Cloudflare' },
      { sep: true },
      { id: 'manage', icon: '⚙', label: 'Manage (APK)' }
    ];
    navEl.innerHTML = items.map(it => {
      if (it.sep) return '<div class="my-1.5 border-t border-slate-200"></div>';
      const active = nav === it.id;
      return `<button type="button" onclick="window.__asNav('${it.id}')" class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-full text-left cursor-pointer transition ${active ? 'bg-[#e8f0fe] text-[#1967d2] font-semibold' : 'hover:bg-slate-100 text-slate-600'}">
        <span class="w-4 text-center text-[12.5px]">${it.icon}</span>
        <span class="truncate flex-1">${it.label}</span>
      </button>`;
    }).join('');
  }

  function renderSubTabs() {
    const el = document.getElementById('asSubTabs');
    if (!el) return;
    const tabs = SUB_TABS[nav] || [];
    el.innerHTML = tabs.length
      ? tabs.map(t => `<button type="button" onclick="window.__asSub('${t.id}')" class="h-full px-3 border-b-2 transition cursor-pointer whitespace-nowrap ${subTab === t.id ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-slate-500 hover:text-slate-800'}">${t.label}</button>`).join('')
      : `<span class="text-slate-600 font-semibold capitalize">${nav}</span>`;
  }

  function fitPreviewIframe() {
    const stage = document.getElementById('asPrevStage');
    const scaler = document.getElementById('asPrevScaler');
    const meta = document.getElementById('asPrevScaleLabel');
    if (!stage || !scaler) return;
    const base = PREVIEW_SIZES[previewDev] || PREVIEW_SIZES.mobile;
    const targetW = previewRotated ? base.h : base.w;
    const targetH = previewRotated ? base.w : base.h;
    if (previewFs && previewDev === 'laptop') {
      scaler.style.width = '100%';
      scaler.style.height = '100%';
      scaler.style.transform = 'none';
      if (meta) meta.textContent = '100%';
      return;
    }
    const scale = Math.min(Math.max(120, stage.clientWidth - 20) / targetW, Math.max(120, stage.clientHeight - 20) / targetH, 1);
    scaler.style.width = `${targetW}px`;
    scaler.style.height = `${targetH}px`;
    scaler.style.transform = `scale(${scale.toFixed(4)})`;
    scaler.style.transformOrigin = 'top center';
    if (meta) meta.textContent = `${Math.round(scale * 100)}%`;
  }

  function renderRightPane() {
    const pane = document.getElementById('asRightPane');
    const handle = document.getElementById('asPrevToggleHandle');
    if (!pane) return;
    if (!previewOpen) {
      pane.classList.add('hidden');
      if (handle) handle.textContent = '◂';
      return;
    }
    pane.classList.remove('hidden');
    if (handle) handle.textContent = '▸';
    if (!previewFs) pane.style.width = previewDev === 'laptop' ? '500px' : (previewDev === 'tablet' ? '420px' : '340px');
    else pane.style.width = '';

    const base = PREVIEW_SIZES[previewDev] || PREVIEW_SIZES.mobile;
    const w = previewRotated ? base.h : base.w;
    const h = previewRotated ? base.w : base.h;
    const u = getUserContext();

    pane.innerHTML = `
      <div class="flex items-center justify-between px-3 py-1.5 bg-white border-b border-slate-200 shrink-0">
        <div class="flex items-center gap-1">
          <button type="button" onclick="window.__asPrevDev('mobile')" title="Mobile" class="w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer ${previewDev === 'mobile' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'text-slate-600 hover:bg-slate-100'}">▯</button>
          <button type="button" onclick="window.__asPrevDev('tablet')" title="Tablet" class="w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer ${previewDev === 'tablet' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'text-slate-600 hover:bg-slate-100'}">▤</button>
          <button type="button" onclick="window.__asPrevDev('laptop')" title="Laptop" class="w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer ${previewDev === 'laptop' ? 'bg-[#e8f0fe] text-[#1a73e8]' : 'text-slate-600 hover:bg-slate-100'}">💻</button>
        </div>
        <div class="flex items-center gap-1 text-slate-600">
          <span id="asPrevScaleLabel" class="text-[10px] font-mono text-slate-400 mr-1">100%</span>
          <button type="button" onclick="window.__asRotate()" title="Rotate" class="w-7 h-7 rounded-full hover:bg-slate-100 cursor-pointer">↻</button>
          <button type="button" onclick="window.__asFs()" title="Fullscreen Preview" class="w-7 h-7 rounded-full hover:bg-slate-100 cursor-pointer">${previewFs ? '✕' : '⛶'}</button>
          <button type="button" onclick="window.__asOpenTab()" title="Buka Tab Baru" class="w-7 h-7 rounded-full hover:bg-slate-100 cursor-pointer">↗</button>
        </div>
      </div>
      <div id="asPrevStage" class="flex-1 overflow-hidden flex items-start justify-center p-2 bg-[#f1f3f4] relative">
        <div id="asPrevScaler" class="bg-white rounded-md shadow-[0_8px_28px_rgba(15,23,42,0.16)] border border-slate-300 overflow-hidden shrink-0">
          <iframe id="asPrevIframe" class="w-full h-full border-0 bg-white" title="Q-MAPS Live Preview"
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads"
            src="${window.location.origin + window.location.pathname}?preview=1"></iframe>
        </div>
      </div>
      <div class="px-3 py-2 bg-white border-t border-slate-200 shrink-0 space-y-1">
        <div class="text-[10.5px] font-semibold text-slate-600">Preview app as <span class="text-slate-400">(${esc(u.role)} • ${esc(u.region)})</span></div>
        <div class="flex items-center gap-1.5">
          <input id="asPrevNik" type="text" value="${esc(previewAsNik)}" placeholder="NIK (mis. 20220112)" class="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded" />
          <button type="button" onclick="window.__asApplyPrevAs()" class="px-2.5 py-1 text-[11px] font-semibold rounded bg-slate-100 hover:bg-[#e8f0fe] text-slate-700 hover:text-[#1a73e8] border border-slate-300 cursor-pointer">Apply</button>
        </div>
        <div class="text-[9.5px] text-slate-500 font-mono">${esc(u.email)} • ${w}×${h}</div>
      </div>
    `;
    requestAnimationFrame(fitPreviewIframe);
  }

  // =========================================================================
  // INFO -> AUDIT LIST (TABEL 6 KOLOM TANPA GRAPH / WEB PREVIEW)
  // =========================================================================
  function scanAuditComponents() {
    const perfMap = {};
    try {
      (performance.getEntriesByType('resource') || []).forEach(r => {
        const file = (r.name || '').split('/').pop().split('?')[0];
        const kb = Math.round((r.transferSize || r.encodedBodySize || r.decodedBodySize || 0) / 1024);
        if (file && kb > 0) perfMap[file] = kb;
      });
    } catch (_) {}

    let flow = { nodes: {}, edges: {} };
    try {
      flow = JSON.parse(localStorage.getItem('qmaps_auto_flow_graph_v2') || '{"nodes":{},"edges":{}}') || { nodes: {}, edges: {} };
    } catch (_) {}

    const nodes = Object.assign({}, flow.nodes);
    nodes.index_html = nodes.index_html || { id: 'index_html', title: 'index.html', sub: 'Entry & Auto-Fullscreen', type: 'entry' };
    nodes.nik_check = nodes.nik_check || { id: 'nik_check', title: 'NIK Validation', sub: 'Input • Status • Voice Error', type: 'auth' };
    nodes.local_storage = nodes.local_storage || {
      id: 'local_storage',
      title: 'localStorage',
      sub: `${Object.keys(localStorage).length} keys aktif`,
      type: 'backend'
    };

    document.querySelectorAll('script[src]').forEach(s => {
      const file = (s.getAttribute('src') || '').split('/').pop().split('?')[0];
      if (!file) return;
      const f = file.toLowerCase();
      const nid = f === 'boot-cinematic.js' ? 'boot_cine'
        : f === 'dashboard-shell.js' ? 'dash_shell'
        : 'js_' + f.replace(/[^a-zA-Z0-9_]/g, '_');
      if (!nodes[nid]) {
        const type = f.includes('boot') || f.includes('index') ? 'entry'
          : f.includes('face') || f.includes('auth') || f.includes('perm') || f.includes('intel') ? 'auth'
          : f.includes('studio') ? 'core' : 'module';
        nodes[nid] = { id: nid, title: file, sub: 'Active DOM script', type };
      }
    });

    const inMap = {};
    const outMap = {};
    Object.values(flow.edges || {}).forEach(e => {
      const fromTitle = nodes[e.from]?.title || e.from;
      const toTitle = nodes[e.to]?.title || e.to;
      if (!inMap[e.to]) inMap[e.to] = [];
      if (!inMap[e.to].includes(fromTitle)) inMap[e.to].push(fromTitle);
      if (!outMap[e.from]) outMap[e.from] = [];
      if (!outMap[e.from].includes(toTitle)) outMap[e.from].push(toTitle);
    });

    const catOrder = { entry: 1, auth: 2, core: 3, module: 4, backend: 5 };
    const catLabel = {
      entry: { text: 'ENTRY / BOOT', cls: 'bg-sky-500 text-white' },
      auth: { text: 'AUTH & SECURITY', cls: 'bg-amber-500 text-white' },
      core: { text: 'CORE ENGINE', cls: 'bg-indigo-600 text-white' },
      module: { text: 'MODULE JS', cls: 'bg-slate-700 text-white' },
      backend: { text: 'BACKEND / DATA', cls: 'bg-emerald-600 text-white' }
    };

    return Object.values(nodes)
      .sort((a, b) => (catOrder[a.type] || 9) - (catOrder[b.type] || 9))
      .map(n => {
        const kb = perfMap[n.title] ?? perfMap[n.title.replace(/^\/api\//, '')] ?? null;
        const loadCls = kb !== null && kb >= 150 ? 'bg-rose-100 text-rose-700'
          : kb !== null && kb >= 40 ? 'bg-amber-100 text-amber-800'
          : 'bg-emerald-100 text-emerald-700';
        const loadTxt = kb === null ? 'RINGAN'
          : kb >= 150 ? `BERAT (${kb}KB)`
          : kb >= 40 ? `SEDANG (${kb}KB)`
          : `RINGAN (${kb}KB)`;
        return {
          title: n.title,
          sub: n.sub || 'Active DOM script',
          cat: catLabel[n.type] || catLabel.module,
          loadCls,
          loadTxt,
          isHeavy: kb !== null && kb >= 150,
          rec: 'PERLU',
          relIn: (inMap[n.id] || []).join(', ') || '—',
          relOut: (outMap[n.id] || []).join(', ') || '—'
        };
      });
  }

  function renderAuditPanel(el) {
    if (!auditRowsCache) auditRowsCache = scanAuditComponents();
    const heavyCount = auditRowsCache.filter(r => r.isHeavy).length;

    el.innerHTML = `
      <div class="space-y-2.5 text-[11.5px]">
        <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded">
          <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span class="text-slate-500">Beban:</span>
            <span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">BERAT ≥150KB</span>
            <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">SEDANG 40-149KB</span>
            <span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">RINGAN &lt;40KB</span>
            <span class="text-slate-300 mx-1">|</span>
            <span class="text-slate-500">Status:</span>
            <span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 border border-sky-200">PERLU</span>
            <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">OPSIONAL</span>
            <span class="px-1.5 py-0.5 rounded bg-rose-600 text-white">CEK / HAPUS</span>
            <span class="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200">OFF</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[10.5px] font-mono text-slate-500">${auditRowsCache.length} komponen • ${heavyCount} berat</span>
            <button type="button" onclick="window.__asRescanAudit()" class="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[10.5px] font-bold cursor-pointer">↻ Rescan</button>
          </div>
        </div>

        <div class="overflow-auto border border-slate-200 rounded max-h-[calc(100vh-195px)]">
          <table class="w-full border-collapse text-[10.5px]">
            <thead class="sticky top-0 bg-slate-100 text-slate-700">
              <tr class="text-left">
                <th class="p-2 border-b border-slate-200">Komponen / File</th>
                <th class="p-2 border-b border-slate-200">Kategori</th>
                <th class="p-2 border-b border-slate-200">Beban (Aktual)</th>
                <th class="p-2 border-b border-slate-200">Rekomendasi</th>
                <th class="p-2 border-b border-slate-200">Relasi Masuk</th>
                <th class="p-2 border-b border-slate-200">Relasi Keluar</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 bg-white">
              ${auditRowsCache.map(r => `
                <tr class="hover:bg-slate-50">
                  <td class="p-2">
                    <div class="font-bold text-slate-800">${esc(r.title)}</div>
                    <div class="text-[9.5px] text-slate-500">${esc(r.sub)}</div>
                  </td>
                  <td class="p-2">
                    <span class="inline-block px-2 py-0.5 rounded text-[9px] font-bold text-center ${r.cat.cls}">${esc(r.cat.text)}</span>
                  </td>
                  <td class="p-2">
                    <span class="inline-block px-2 py-0.5 rounded text-[9.5px] font-bold ${r.loadCls}">${esc(r.loadTxt)}</span>
                  </td>
                  <td class="p-2">
                    <span class="inline-block px-2 py-0.5 rounded text-[9.5px] font-bold bg-sky-100 text-sky-700 border border-sky-200">${esc(r.rec)}</span>
                  </td>
                  <td class="p-2 text-slate-600">${esc(r.relIn)}</td>
                  <td class="p-2 text-slate-600">${esc(r.relOut)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // MANAGE -> DEPLOY / GENERATE APK (APPSHEET BRANDED APPS STYLE)
  // =========================================================================
  function renderDeployPanel(el) {
    const d = st.deploy;
    const a = d.android;
    const ios = d.ios;
    const isDep = st.app.deployed;

    el.innerHTML = `
      <div class="max-w-4xl space-y-5 text-[12px] text-slate-700 pb-6">
        <!-- 1. Deployment Check -->
        <div class="border border-slate-200 rounded-md overflow-hidden bg-white">
          <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <div class="text-[13px] font-bold text-slate-800">Deployment Check</div>
              <div class="text-[11px] text-slate-500">Jalankan pengecekan ini sebelum aplikasi dipakai penuh di lapangan.</div>
            </div>
            <span class="gh-action-badge-slot">${renderGhActionBadgeHtml()}</span>
          </div>
          <div class="p-4 space-y-3">
            <div>Your app <strong>${esc(st.app.name)}</strong> is <strong class="${isDep ? 'text-emerald-700' : 'text-amber-700'}">${isDep ? 'deployed' : 'in prototype state'}</strong>.</div>
            <div class="px-3.5 py-2.5 rounded bg-[#e8f0fe] border border-[#c6dafc] text-[#174ea6] text-[11.5px]">
              <strong>Note:</strong> Jika kembali ke mode prototype, pengguna tetap bisa membuka aplikasi tetapi akan melihat banner peringatan.
            </div>
            <div class="flex justify-end pt-1">
              <button type="button" onclick="window.__asToggleDeploy()" class="px-4 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[#1a73e8] font-semibold cursor-pointer">
                ${isDep ? 'Return to prototype state' : 'Move app to deployed state'}
              </button>
            </div>
          </div>
        </div>

        <!-- 2. Branded Apps (Android APK / AAB & iOS) -->
        <div class="border border-slate-200 rounded-md overflow-hidden bg-white">
          <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
            <div class="text-[13px] font-bold text-slate-800">Branded Apps (Generate APK / AAB / iOS)</div>
            <div class="text-[11px] text-slate-500">Konversi web portal Q-MAPS menjadi aplikasi mobile Android (.APK / .AAB) dan paket konfigurasi iOS.</div>
          </div>

          <div class="p-4 space-y-4">
            <div class="px-3.5 py-2.5 rounded bg-[#e8f0fe] text-[#174ea6] text-[11.5px]">
              Gunakan tombol <strong>Push GitHub Actions Build APK</strong> di bawah untuk memicu build APK otomatis melalui GitHub Actions (tanpa keluar dari Studio Editor).
            </div>

            <div class="flex items-center gap-6">
              <span class="font-bold text-slate-800 w-36">Brand this app?</span>
              <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" ${d.brandedEnabled ? 'checked' : ''} onchange="window.__dpSetRoot('brandedEnabled', this.checked)" class="sr-only peer" />
                <div class="w-10 h-5 bg-slate-300 peer-checked:bg-[#1a73e8] rounded-full relative transition">
                  <span class="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition peer-checked:translate-x-5"></span>
                </div>
                <span class="text-[11px] font-semibold ${d.brandedEnabled ? 'text-[#1a73e8]' : 'text-slate-400'}">${d.brandedEnabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>

            ${d.brandedEnabled ? `
            <!-- FOR ANDROID -->
            <div class="border border-slate-200 rounded-md overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11.5px]">For Android</div>
              <div class="p-4 space-y-3">
                <div class="text-[11px] text-slate-500">
                  Your application id is <code class="px-1.5 py-0.5 bg-slate-100 rounded text-slate-800 font-bold">${esc(a.appId)}</code> • Status:
                  <strong class="${a.enabled ? 'text-emerald-700' : 'text-rose-600'}">${a.enabled ? 'Branded app is enabled for Android devices' : 'Disabled'}</strong>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-center">
                  <label class="font-semibold text-slate-700">Application ID (Package)</label>
                  <input type="text" value="${esc(a.appId)}" onchange="window.__dpSetAndroid('appId', this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11.5px]" />
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-center">
                  <label class="font-semibold text-slate-700">Android app version number</label>
                  <div class="flex items-center gap-2">
                    <input type="number" min="1" value="${esc(a.versionNumber)}" onchange="window.__dpSetAndroid('versionNumber', Number(this.value)||1)" class="w-24 px-2.5 py-1.5 border border-slate-300 rounded font-mono font-bold" />
                    <input type="text" value="${esc(a.versionName)}" onchange="window.__dpSetAndroid('versionName', this.value)" placeholder="1.0.0" class="w-28 px-2.5 py-1.5 border border-slate-300 rounded font-mono" />
                  </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-center">
                  <label class="font-semibold text-slate-700">Web App Source URL</label>
                  <input type="text" value="${esc(a.webUrl)}" onchange="window.__dpSetAndroid('webUrl', this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11px]" />
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-center">
                  <label class="font-semibold text-slate-700">Android APK (app package)<br/><span class="font-normal text-[10.5px] text-slate-500">download url</span></label>
                  <div class="flex gap-1.5">
                    <input type="text" value="${esc(a.apkUrl)}" onchange="window.__dpSetAndroid('apkUrl', this.value)" class="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11px] bg-slate-50" />
                    <button type="button" onclick="window.__dpCopyUrl('${esc(a.apkUrl)}')" class="px-2.5 py-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 text-[11px] font-bold cursor-pointer">Copy</button>
                  </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-center">
                  <label class="font-semibold text-slate-700">Android App Bundle (.aab)<br/><span class="font-normal text-[10.5px] text-slate-500">download url</span></label>
                  <div class="flex gap-1.5">
                    <input type="text" value="${esc(a.aabUrl)}" onchange="window.__dpSetAndroid('aabUrl', this.value)" class="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11px] bg-slate-50" />
                    <button type="button" onclick="window.__dpCopyUrl('${esc(a.aabUrl)}')" class="px-2.5 py-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 text-[11px] font-bold cursor-pointer">Copy</button>
                  </div>
                </div>

                ${a.lastBuiltAt ? `<div class="text-[10.5px] text-emerald-700 font-mono">Terakhir diperbarui: ${esc(a.lastBuiltAt)}</div>` : ''}

                <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap gap-1.5">
                    <button type="button" onclick="window.__dpDownloadCap()" class="px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer">⬇ capacitor.config.json</button>
                    <button type="button" onclick="window.__dpDownloadManifest()" class="px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer">⬇ manifest.json</button>
                    <button type="button" onclick="window.__dpDownloadWorkflow()" class="px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer">⬇ build-apk.yml</button>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <button type="button" onclick="window.__dpPushWorkflow()" class="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer">🚀 Push Build APK to GitHub</button>
                    <button type="button" onclick="window.__dpBumpAndroid()" class="px-3.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-sky-50 text-[#1a73e8] text-[11px] font-semibold cursor-pointer">Bump Version &amp; Update</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- FOR iOS -->
            <div class="border border-slate-200 rounded-md overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11.5px]">For iOS</div>
              <div class="p-4 space-y-3">
                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Bundle Id*</label><div class="text-[10px] text-slate-400">Identifier unik aplikasi iOS.</div></div>
                  <input type="text" value="${esc(ios.bundleId)}" onchange="window.__dpSetIos('bundleId', this.value)" placeholder="com.ktng.qmaps" class="px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11.5px]" />
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Short Version String*</label><div class="text-[10px] text-slate-400">Nomor versi aplikasi iOS.</div></div>
                  <input type="text" value="${esc(ios.shortVersion)}" onchange="window.__dpSetIos('shortVersion', this.value)" placeholder="1.0.0" class="w-40 px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11.5px]" />
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Certificate File*</label><div class="text-[10px] text-slate-400">File sertifikat (.p12) dari Apple Developer.</div></div>
                  <div class="flex items-center gap-2"><input type="file" accept=".p12,.cer,.pem" onchange="window.__dpPickIosFile('certFileName', this)" class="text-[11px]" /><span class="text-[10.5px] font-mono text-slate-500">${esc(ios.certFileName || '')}</span></div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Certificate Password*</label><div class="text-[10px] text-slate-400">Password saat export sertifikat keychain.</div></div>
                  <input type="password" value="${esc(ios.certPassword)}" onchange="window.__dpSetIos('certPassword', this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded" />
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">AppStore Provisioning Profile*</label><div class="text-[10px] text-slate-400">File .mobileprovision untuk App Store.</div></div>
                  <div class="flex items-center gap-2"><input type="file" accept=".mobileprovision" onchange="window.__dpPickIosFile('appStoreProfileName', this)" class="text-[11px]" /><span class="text-[10.5px] font-mono text-slate-500">${esc(ios.appStoreProfileName || '')}</span></div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Ad-Hoc Provisioning Profile*</label><div class="text-[10px] text-slate-400">File .mobileprovision untuk distribusi Ad-Hoc.</div></div>
                  <div class="flex items-center gap-2"><input type="file" accept=".mobileprovision" onchange="window.__dpPickIosFile('adHocProfileName', this)" class="text-[11px]" /><span class="text-[10.5px] font-mono text-slate-500">${esc(ios.adHocProfileName || '')}</span></div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Location Usage Description</label><div class="text-[10px] text-slate-400">Deskripsi izin GPS untuk App Store.</div></div>
                  <textarea rows="2" onchange="window.__dpSetIos('locationDesc', this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded text-[11px]">${esc(ios.locationDesc)}</textarea>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Camera Usage Description</label><div class="text-[10px] text-slate-400">Deskripsi izin kamera untuk App Store.</div></div>
                  <textarea rows="2" onchange="window.__dpSetIos('cameraDesc', this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded text-[11px]">${esc(ios.cameraDesc)}</textarea>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Gallery Usage Description</label><div class="text-[10px] text-slate-400">Deskripsi izin galeri foto untuk App Store.</div></div>
                  <textarea rows="2" onchange="window.__dpSetIos('galleryDesc', this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded text-[11px]">${esc(ios.galleryDesc)}</textarea>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Optional: Firebase Notification Configuration File</label><div class="text-[10px] text-slate-400">File GoogleService-Info.plist untuk push notification.</div></div>
                  <div class="flex items-center gap-2"><input type="file" accept=".plist,.json" onchange="window.__dpPickIosFile('firebaseFileName', this)" class="text-[11px]" /><span class="text-[10.5px] font-mono text-slate-500">${esc(ios.firebaseFileName || '')}</span></div>
                </div>
              </div>
            </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // GITHUB IDE: FOLDER TREE + LINE NUMBERS + LIVE FILTER + ACTIONS SPINNER
  // =========================================================================
  function buildGhTree(files) {
    const root = { dirs: {}, files: [] };
    files.forEach(f => {
      const parts = f.path.split('/');
      let cur = root;
      for (let i = 0; i < parts.length - 1; i++) {
        const dir = parts[i];
        if (!cur.dirs[dir]) {
          cur.dirs[dir] = { name: dir, path: parts.slice(0, i + 1).join('/'), dirs: {}, files: [] };
        }
        cur = cur.dirs[dir];
      }
      cur.files.push({ name: parts[parts.length - 1], path: f.path });
    });
    return root;
  }

  function renderGhTreeHtml(node, depth = 0, forceOpen = false) {
    const dirKeys = Object.keys(node.dirs).sort((a, b) => a.localeCompare(b));
    let html = '';

    dirKeys.forEach(k => {
      const d = node.dirs[k];
      const isOpen = forceOpen || ghOpenFolders.has(d.path);
      html += `
        <div>
          <button type="button" data-folder="${esc(d.path)}" onclick="window.__ghToggleFolder(this.dataset.folder)"
            style="padding-left:${8 + depth * 12}px"
            class="w-full text-left py-1 pr-2 rounded flex items-center gap-1.5 text-slate-700 hover:bg-slate-200/70 font-semibold cursor-pointer truncate">
            <span class="text-[9px] text-slate-400 w-3">${isOpen ? '▾' : '▸'}</span>
            <span>${isOpen ? '📂' : '📁'}</span>
            <span class="truncate">${esc(d.name)}</span>
          </button>
          ${isOpen ? renderGhTreeHtml(d, depth + 1, forceOpen) : ''}
        </div>
      `;
    });

    node.files.forEach(f => {
      const active = ghCurrentPath === f.path;
      html += `
        <button type="button" data-path="${esc(f.path)}" onclick="window.__ghOpenFile(this.dataset.path)"
          style="padding-left:${22 + depth * 12}px"
          title="${esc(f.path)}"
          class="w-full text-left py-1 pr-2 rounded truncate cursor-pointer flex items-center gap-1.5 ${active ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'text-slate-600 hover:bg-slate-200/70'}">
          <span class="text-[10px] opacity-60">📄</span>
          <span class="truncate">${esc(f.name)}</span>
        </button>
      `;
    });

    return html;
  }

  function renderGithubPanel(el) {
    if (subTab === 'settings') {
      el.innerHTML = `
        <div class="max-w-xl space-y-3 text-[12px]">
          <h3 class="text-sm font-bold text-slate-800">GitHub Repository Configuration</h3>
          <p class="text-[11px] text-slate-500">Kredensial hanya disimpan di <code>localStorage</code> browser Anda.</p>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block font-semibold mb-1">Owner / Username</label><input id="ghOwnerInp" type="text" value="${esc(ghCfg.owner)}" placeholder="mis. qmaps-web" class="w-full px-3 py-1.5 border border-slate-300 rounded" /></div>
            <div><label class="block font-semibold mb-1">Repository Name</label><input id="ghRepoInp" type="text" value="${esc(ghCfg.repo)}" placeholder="mis. qmaps" class="w-full px-3 py-1.5 border border-slate-300 rounded" /></div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block font-semibold mb-1">Branch</label><input id="ghBranchInp" type="text" value="${esc(ghCfg.branch || 'main')}" placeholder="main" class="w-full px-3 py-1.5 border border-slate-300 rounded" /></div>
            <div><label class="block font-semibold mb-1">Personal Access Token (repo)</label><input id="ghTokenInp" type="password" value="${esc(ghCfg.token)}" placeholder="ghp_..." class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
          </div>
          <div class="flex gap-2 pt-2">
            <button type="button" onclick="window.__ghSaveCfg(true)" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">Save &amp; Connect Repo</button>
            <button type="button" onclick="window.__ghClearCfg()" class="px-4 py-2 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer">Clear Token</button>
          </div>
        </div>
      `;
      return;
    }

    const filteredFiles = ghTree.filter(f => !ghFilter || f.path.toLowerCase().includes(ghFilter.toLowerCase()));
    const treeHtml = filteredFiles.length
      ? renderGhTreeHtml(buildGhTree(filteredFiles), 0, Boolean(ghFilter.trim()))
      : '<div class="p-3 text-slate-400 text-[10.5px]">Belum ada file dimuat. Klik <b>Reload Repo</b>.</div>';

    const isDirty = ghCurrentPath && ghEditorContent !== ghOriginalContent;
    const lineCount = String(ghEditorContent || '').split('\n').length;
    const lineNumsHtml = Array.from({ length: Math.max(1, lineCount) }, (_, i) => i + 1).join('<br>');

    el.innerHTML = `
      <div class="flex flex-col h-[calc(100vh-150px)] min-h-[380px] gap-1.5 overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded text-[10.5px] shrink-0">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="font-mono text-slate-600 truncate">${esc(ghStatusMsg)} ${ghLoading ? '<span class="inline-block w-3 h-3 rounded-full border-2 border-sky-600 border-t-transparent animate-spin align-middle ml-1"></span>' : ''}</span>
            <span class="gh-action-badge-slot">${renderGhActionBadgeHtml()}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="window.__ghCheckAction()" title="Cek Status GitHub Actions" class="px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 font-bold cursor-pointer">↻ Action</button>
            <button type="button" onclick="window.__ghNewFile()" class="px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 font-bold cursor-pointer">+ New File</button>
            <button type="button" onclick="window.__ghLoadTree()" class="px-2 py-0.5 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">⟳ Reload Repo</button>
          </div>
        </div>
        <div class="flex-1 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-1.5 min-h-0 overflow-hidden">
          <div class="border border-slate-200 rounded flex flex-col overflow-hidden bg-slate-50 min-h-0">
            <div class="p-1.5 border-b border-slate-200 bg-white shrink-0">
              <input id="ghFilterInp" type="text" value="${esc(ghFilter)}" oninput="window.__ghFilterFiles(this.value)" placeholder="Filter file..." class="w-full px-2 py-1 text-[10.5px] border border-slate-300 rounded focus:outline-none focus:border-[#1a73e8]" />
            </div>
            <div id="ghTreeList" class="flex-1 overflow-auto p-1 space-y-0.5 text-[10.5px] font-mono">
              ${treeHtml}
            </div>
          </div>
          <div class="border border-slate-300 rounded flex flex-col overflow-hidden bg-[#0f172a] min-h-0">
            <div class="px-2.5 py-1.5 bg-[#1e293b] border-b border-slate-700 flex items-center justify-between text-[10.5px] text-slate-200 shrink-0">
              <span class="font-mono font-bold truncate">${ghCurrentPath ? esc(ghCurrentPath) + (isDirty ? ' ●' : '') : 'Pilih file di kiri untuk mengedit'}</span>
              <div class="flex items-center gap-2 shrink-0">
                <span class="text-[10px] font-mono text-slate-400">${lineCount} baris</span>
                ${ghCurrentPath ? `<button type="button" onclick="window.__ghDeleteFile()" class="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer">🗑 Delete</button>` : ''}
              </div>
            </div>
            <div class="flex-1 flex min-h-0 overflow-hidden bg-[#0f172a]">
              <div id="ghLineNums" class="w-10 shrink-0 py-2 pr-2 pl-1 bg-[#0b1220] border-r border-slate-800 text-right font-mono text-[11px] leading-[18px] text-slate-500 select-none overflow-hidden">${lineNumsHtml}</div>
              <textarea id="ghCodeTextarea"
                oninput="window.__ghEditBuf(this.value)"
                onscroll="window.__ghSyncScroll(this)"
                spellcheck="false"
                wrap="off"
                class="flex-1 w-full p-2 bg-[#0f172a] text-sky-100 font-mono text-[11px] leading-[18px] focus:outline-none resize-none overflow-auto">${esc(ghEditorContent)}</textarea>
            </div>
            <div class="p-1.5 bg-[#1e293b] border-t border-slate-700 flex flex-wrap items-center gap-1.5 shrink-0">
              <input id="ghCommitMsg" type="text" placeholder="Commit message..." class="flex-1 min-w-[160px] px-2.5 py-1 text-[11px] rounded bg-slate-900 text-white border border-slate-600 focus:outline-none focus:border-emerald-500" />
              <button type="button" onclick="window.__ghCommitFile()" ${!ghCurrentPath || ghLoading ? 'disabled' : ''} class="px-3.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer">⬆ Commit &amp; Push</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // CLOUDFLARE D1 SQL CONSOLE: COUNT(*) + SOURCE DATA
  // =========================================================================
  function renderCloudflarePanel(el) {
    if (subTab === 'settings') {
      el.innerHTML = `
        <div class="max-w-xl space-y-3 text-[12px]">
          <h3 class="text-sm font-bold text-slate-800">Cloudflare API Configuration</h3>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block font-semibold mb-1">Account ID</label><input id="cfAccInp" type="text" value="${esc(cfCfg.accountId)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
            <div><label class="block font-semibold mb-1">Zone ID</label><input id="cfZoneInp" type="text" value="${esc(cfCfg.zoneId)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block font-semibold mb-1">D1 Database ID</label><input id="cfDbInp" type="text" value="${esc(cfCfg.dbId)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
            <div><label class="block font-semibold mb-1">API Token</label><input id="cfTokInp" type="password" value="${esc(cfCfg.token)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
          </div>
          <div><label class="block font-semibold mb-1">Optional CORS Proxy Base URL</label><input id="cfProxyInp" type="text" value="${esc(cfCfg.proxyUrl)}" placeholder="mis. https://ktng.asia/api/cf-proxy" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
          <div class="flex gap-2 pt-2">
            <button type="button" onclick="window.__cfSaveCfg()" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">Save CF Config</button>
            <button type="button" onclick="window.__cfClearCfg()" class="px-4 py-2 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer">Clear Token</button>
          </div>
        </div>
      `;
      return;
    }

    if (subTab === 'cache') {
      el.innerHTML = `<div class="max-w-xl space-y-3 text-[12px]"><div class="p-3 rounded bg-slate-50 border border-slate-200 font-mono text-[11px]">${esc(cfStatusMsg)}</div><button type="button" onclick="window.__cfPurgeCache()" class="px-4 py-2 rounded bg-amber-600 text-white font-bold cursor-pointer">🧹 Purge Everything</button></div>`;
      return;
    }

    const cols = Array.isArray(cfResult) && cfResult.length > 0 ? Object.keys(cfResult[0]) : [];
    const isTableList = cols.length === 1 && cols[0] === 'name' && /sqlite_master/i.test(cfSql);
    const activeTblMatch = !isTableList ? cfSql.match(/FROM\s+["'`]?([A-Za-z0-9_]+)["'`]?/i) : null;
    const activeTblName = activeTblMatch ? activeTblMatch[1] : '';
    const activeTblTotal = activeTblName && cfTableCounts[activeTblName] !== undefined
      ? cfTableCounts[activeTblName].toLocaleString('id-ID')
      : null;
    const activeTblSource = activeTblName
      ? (CF_TABLE_SOURCES[activeTblName] || `Cloudflare D1 • DB ${String(cfCfg.dbId || '').slice(0, 8)}...`)
      : '';

    el.innerHTML = `
      <div class="space-y-3 text-[12px]">
        <div class="p-2.5 rounded bg-slate-50 border border-slate-200 font-mono text-[11px]">${esc(cfStatusMsg)} ${cfLoading ? '<span class="inline-block w-3 h-3 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin align-middle ml-1"></span>' : ''}</div>
        <textarea id="cfSqlTextarea" rows="5" class="w-full p-3 rounded border border-slate-300 bg-[#0f172a] text-emerald-300 font-mono text-[12px]">${esc(cfSql)}</textarea>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="window.__cfRunSql()" class="px-4 py-1.5 rounded bg-emerald-600 text-white font-bold cursor-pointer">▶ Run D1 SQL</button>
          <button type="button" onclick="window.__cfListTables()" class="px-3 py-1.5 rounded bg-slate-100 border border-slate-300 font-bold cursor-pointer">List Tables</button>
          ${isTableList ? `<span class="text-[11px] text-slate-500">Klik nama tabel untuk melihat isinya (LIMIT 50).</span>` : ''}
        </div>

        ${activeTblName && cols.length ? `
        <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#e8f0fe] border border-[#c6dafc] rounded text-[11.5px]">
          <div class="flex items-center gap-2">
            <span class="font-bold text-slate-800">Tabel: <code class="text-[#1a73e8]">${esc(activeTblName)}</code></span>
            <span class="px-2 py-0.5 rounded-full bg-[#1a73e8] text-white text-[10px] font-bold">Total: ${activeTblTotal ?? cfResult.length} baris</span>
          </div>
          <span class="text-[10.5px] font-mono text-slate-600">Source: ${esc(activeTblSource)}</span>
        </div>` : ''}

        <div class="overflow-auto border border-slate-200 rounded max-h-72">
          ${cols.length ? `<table class="w-full border-collapse text-[11px] font-mono">
            <thead>
              <tr class="bg-slate-100">
                ${isTableList
                  ? `<th class="p-2 border border-slate-200 text-left">name (Total Data)</th><th class="p-2 border border-slate-200 text-left">Source Data / Endpoint</th>`
                  : cols.map(c => `<th class="p-2 border border-slate-200 text-left">${esc(c)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${cfResult.map(r => isTableList ? `
                <tr class="hover:bg-[#e8f0fe]/60">
                  <td class="p-1.5 border border-slate-200">
                    <button type="button" data-table="${esc(r.name)}" onclick="window.__cfOpenTable(this.dataset.table)" class="w-full text-left px-1.5 py-0.5 rounded text-[#1a73e8] hover:underline font-bold cursor-pointer flex items-center justify-between gap-2">
                      <span class="flex items-center gap-2">
                        <span>${esc(r.name)}</span>
                        <span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-bold">
                          ${cfTableCounts[r.name] !== undefined ? `${cfTableCounts[r.name].toLocaleString('id-ID')} rows` : 'menghitung...'}
                        </span>
                      </span>
                      <span class="text-[10px] font-normal text-slate-400">Lihat isi →</span>
                    </button>
                  </td>
                  <td class="p-2 border border-slate-200 text-[10.5px] text-slate-500">
                    ${esc(CF_TABLE_SOURCES[r.name] || `Cloudflare D1 • ${String(cfCfg.dbId || '').slice(0, 8)}...`)}
                  </td>
                </tr>` : `<tr>${cols.map(c => `<td class="p-2 border border-slate-200">${esc(r[c])}</td>`).join('')}</tr>`
              ).join('')}
            </tbody>
          </table>` : '<div class="p-4 text-xs text-slate-400">Belum ada hasil query.</div>'}
        </div>
      </div>
    `;
  }

  function renderContent() {
    const el = document.getElementById('asContent');
    if (!el) return;

    if (nav === 'manage') {
      if (subTab === 'deploy') return renderDeployPanel(el);
      if (subTab === 'versions') {
        el.innerHTML = `<div class="p-4 border rounded bg-slate-50 text-xs space-y-1"><div><strong>Current Version:</strong> ${esc(st.app.version)}</div><div><strong>Android App Version Number:</strong> ${esc(st.deploy.android.versionNumber)} (${esc(st.deploy.android.versionName)})</div><div><strong>iOS Short Version:</strong> ${esc(st.deploy.ios.shortVersion)}</div></div>`;
        return;
      }
      el.innerHTML = `<div class="flex gap-2"><button type="button" onclick="window.__asExport()" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold text-xs cursor-pointer">⬇ Export Studio JSON</button><button type="button" onclick="window.__asReset()" class="px-4 py-2 rounded bg-rose-100 text-rose-700 font-bold text-xs cursor-pointer">↺ Reset Default</button></div>`;
      return;
    }

    if (nav === 'github') return renderGithubPanel(el);
    if (nav === 'cloudflare') return renderCloudflarePanel(el);
    if (nav === 'info' && (subTab === 'dashboard' || subTab === 'audit')) return renderAuditPanel(el);

    if (nav === 'home') {
      el.innerHTML = `
        <h2 class="text-lg font-bold text-slate-800 mb-3">Q-MAPS Master Editor</h2>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div onclick="window.__asNav('manage')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-xl font-extrabold text-emerald-600">APK Deploy</div><div class="text-xs text-slate-500">v${esc(st.deploy.android.versionNumber)} (${esc(st.deploy.android.versionName)})</div></div>
          <div onclick="window.__asNav('github')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-xl font-extrabold text-slate-900">GitHub IDE</div><div class="text-xs text-slate-500">${ghTree.length} files</div></div>
          <div onclick="window.__asNav('cloudflare')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-xl font-extrabold text-amber-600">Cloudflare</div><div class="text-xs text-slate-500">D1 SQL &amp; Cache</div></div>
          <div onclick="window.__asNav('data')" class="p-4 border border-slate-200 rounded-lg hover:border-[#1a73e8] cursor-pointer"><div class="text-xl font-extrabold text-[#1a73e8]">${st.tables.length} Tables</div><div class="text-xs text-slate-500">Schema &amp; Formula</div></div>
        </div>
      `;
      return;
    }

    if (nav === 'data') {
      if (subTab === 'tables') {
        el.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">${st.tables.map(t => `<div onclick="window.__asInspectTable('${t.id}')" class="p-3.5 border rounded hover:border-[#1a73e8] cursor-pointer"><div class="font-bold">${esc(t.name)}</div><div class="text-[11px] text-slate-500">${esc(t.source)} • ${t.columns.length} cols</div></div>`).join('')}</div>`;
      } else if (subTab === 'columns') {
        const tbl = st.tables.find(t => t.id === selectedTableId) || st.tables[0];
        if (!tbl) return;
        selectedTableId = tbl.id;
        el.innerHTML = `
          <div class="flex justify-between mb-3"><select onchange="window.__asPickTable(this.value)" class="px-2 py-1 text-xs font-bold border rounded">${st.tables.map(t => `<option value="${t.id}" ${t.id === tbl.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
          <button type="button" onclick="window.__asAddCol('${tbl.id}', true)" class="px-3 py-1 rounded bg-[#1a73e8] text-white text-xs font-bold cursor-pointer">+ Virtual Column</button></div>
          <div class="overflow-x-auto"><table class="w-full border-collapse text-[11px]"><thead><tr class="bg-slate-50 text-left"><th class="p-2 border">Name</th><th class="p-2 border">Type</th><th class="p-2 border">App Formula</th><th class="p-2 border">Initial Value</th><th class="p-2 border">Valid_If</th></tr></thead>
          <tbody>${tbl.columns.map((c, ci) => `<tr><td class="p-1.5 border font-semibold">${esc(c.name)}</td><td class="p-1.5 border">${esc(c.type)}</td><td class="p-1.5 border">${exprInputChip(c.appFormula, `window.__asOpenColExpr('${tbl.id}',${ci},'appFormula')`, '—')}</td><td class="p-1.5 border">${exprInputChip(c.initialValue, `window.__asOpenColExpr('${tbl.id}',${ci},'initialValue')`, '—')}</td><td class="p-1.5 border">${exprInputChip(c.validIf, `window.__asOpenColExpr('${tbl.id}',${ci},'validIf')`, 'TRUE')}</td></tr>`).join('')}</tbody></table></div>`;
      } else {
        el.innerHTML = `<div class="space-y-2">${st.slices.map((s, i) => `<div class="p-3 border rounded space-y-1.5 text-xs"><div class="font-bold">${esc(s.name)} (${esc(s.sourceTable)})</div>${exprInputChip(s.filter, `window.__asOpenSliceExpr(${i})`, 'TRUE')}</div>`).join('')}</div>`;
      }
      return;
    }

    if (nav === 'ux' && subTab === 'menu') {
      const cfg = loadMenuCfg();
      const leaves = Array.from(document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]'))
        .map(b => ({ key: b.getAttribute('data-sidebar-leaf') || '', label: (b.innerText || b.textContent || '').replace(/[≡📹🎮◈▤]/g, '').trim() }))
        .filter(x => x.key && x.key !== 'system-arch' && x.key !== 'qmaps-studio');
      el.innerHTML = `<div class="space-y-2">${leaves.map(l => {
        const nid = `menu_${l.key.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        const cur = cfg[nid] || { enabled: true, customLabel: '' };
        return `<div class="flex items-center justify-between gap-2 p-2 border rounded text-xs"><input type="text" value="${esc(cur.customLabel || l.label)}" onchange="window.__asSaveMenu('${nid}', ${cur.enabled !== false}, this.value)" class="flex-1 px-2 py-1 border rounded" /><label class="flex items-center gap-1 font-bold cursor-pointer"><input type="checkbox" ${cur.enabled !== false ? 'checked' : ''} onchange="window.__asSaveMenu('${nid}', this.checked, '${esc(cur.customLabel || '')}')" /><span>${cur.enabled !== false ? 'ON' : 'OFF'}</span></label></div>`;
      }).join('')}</div>`;
      return;
    }

    el.innerHTML = `<div class="p-4 border rounded text-xs text-slate-500">Panel <strong>${esc(nav.toUpperCase())} / ${esc(subTab.toUpperCase())}</strong> aktif.</div>`;
  }

  function renderAll() {
    const lbl = document.getElementById('asDeployLabel');
    if (lbl) lbl.textContent = st.app.deployed ? 'Deployed' : 'Draft';
    renderSideNav();
    renderSubTabs();
    renderContent();
    renderRightPane();
    updateTopBarButtons();
    updateGhActionBadgesInDom();
  }

  // =========================================================================
  // GLOBAL HANDLERS
  // =========================================================================
  window.__asNav = (n) => { nav = n; subTab = (SUB_TABS[n] && SUB_TABS[n][0]?.id) || ''; renderAll(); };
  window.__asSub = (s) => { subTab = s; renderSubTabs(); renderContent(); };
  window.__asSave = saveStateNow;
  window.__asUndo = () => { if (histIdx > 0) { histIdx--; st = JSON.parse(history[histIdx]); dirty = true; renderAll(); } };
  window.__asRedo = () => { if (histIdx < history.length - 1) { histIdx++; st = JSON.parse(history[histIdx]); dirty = true; renderAll(); } };
  window.__asToggleDeploy = () => { st.app.deployed = !st.app.deployed; pushChange(); renderAll(); };
  window.__asInspectTable = (id) => { selectedTableId = id; subTab = 'columns'; renderSubTabs(); renderContent(); };
  window.__asPickTable = (id) => { selectedTableId = id; renderContent(); };
  window.__asAddCol = (id, isVirtual) => { const t = st.tables.find(x => x.id === id); if (t) { t.columns.push({ name: (isVirtual ? 'vcol_' : 'col_') + (t.columns.length + 1), type: 'Text', key: false, label: false, required: false, virtual: Boolean(isVirtual), appFormula: '', initialValue: '', showIf: 'TRUE', editableIf: 'TRUE', validIf: '' }); pushChange(); renderContent(); } };
  window.__asSaveMenu = (nid, en, lbl) => { const cfg = loadMenuCfg(); cfg[nid] = { enabled: en, customLabel: String(lbl || '').trim(), updatedAt: Date.now() }; saveMenuCfg(cfg); renderContent(); notify('Menu sidebar diperbarui.'); };
  window.__asExport = () => downloadTextFile('qmaps-master-studio.json', JSON.stringify(st, null, 2));
  window.__asReset = () => { if (!confirm('Reset Studio ke default?')) return; st = JSON.parse(JSON.stringify(DEFAULT_STATE)); saveStateNow(); renderAll(); };
  window.__asRescanAudit = () => { auditRowsCache = scanAuditComponents(); renderContent(); };

  // Deploy / APK Handlers
  window.__dpSetRoot = (k, v) => { st.deploy[k] = v; pushChange(); renderContent(); };
  window.__dpSetAndroid = (k, v) => { st.deploy.android[k] = v; pushChange(); };
  window.__dpSetIos = (k, v) => { st.deploy.ios[k] = v; pushChange(); };
  window.__dpPickIosFile = (k, input) => { st.deploy.ios[k] = input?.files?.[0]?.name || ''; pushChange(); renderContent(); };
  window.__dpCopyUrl = (url) => { navigator.clipboard?.writeText(url || '').then(() => notify('URL disalin ke clipboard.', 'info')).catch(() => notify('Gagal menyalin URL.', 'warning')); };
  window.__dpDownloadCap = () => downloadTextFile('capacitor.config.json', buildCapacitorConfig());
  window.__dpDownloadManifest = () => downloadTextFile('manifest.json', buildPwaManifest());
  window.__dpDownloadWorkflow = () => downloadTextFile('build-apk.yml', buildGithubApkWorkflowYaml(), 'text/yaml');
  window.__dpBumpAndroid = () => {
    st.deploy.android.versionNumber = (Number(st.deploy.android.versionNumber) || 1) + 1;
    st.deploy.android.lastBuiltAt = new Date().toLocaleString('id-ID');
    pushChange(); saveStateNow(); renderContent();
    notify(`Versi Android diperbarui ke v${st.deploy.android.versionNumber}.`);
  };
  window.__dpPushWorkflow = async () => {
    try {
      await ghPutRawFile('.github/workflows/build-apk.yml', buildGithubApkWorkflowYaml(), `Add/Update Android APK build workflow v${st.deploy.android.versionNumber}`);
      st.deploy.android.lastBuiltAt = new Date().toLocaleString('id-ID');
      pushChange(); saveStateNow(); renderContent();
      notify('Workflow build-apk.yml berhasil di-push ke GitHub! Memantau status Actions...', 'success');
      startGhActionPolling();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  // Expression modal handlers
  function openExprModal(tableName, title, initialExpr, onApply) {
    exprCtx = { tableName: tableName || 'Cust', title: title || 'Expression', onApply };
    document.getElementById('asExprTitle').textContent = exprCtx.title;
    document.getElementById('asExprTableHint').textContent = `Table: ${exprCtx.tableName}`;
    document.getElementById('asExprInput').value = initialExpr || '';
    document.getElementById('asExprTestOut').classList.add('hidden');
    renderExprHelpers();
    window.__asValidateExpr();
    document.getElementById('asExprModal').classList.remove('hidden');
  }
  function renderExprHelpers() {
    document.getElementById('asExprFnTabs').innerHTML = Object.keys(FN_LIBRARY).map(k => `<button type="button" onclick="window.__asExprTab('${k}')" class="px-2.5 py-1 cursor-pointer ${exprFnTab === k ? 'bg-white text-[#1a73e8] border-b-2 border-[#1a73e8]' : 'text-slate-600'}">${k}</button>`).join('');
    document.getElementById('asExprFnList').innerHTML = (FN_LIBRARY[exprFnTab] || []).map(f => `<div class="flex justify-between px-2 py-1 text-[11px]"><code>${esc(f.sig)}</code><button type="button" onclick="window.__asInsertExpr('${esc(f.tpl).replace(/'/g, "\\'")}')" class="text-[#1a73e8] font-bold cursor-pointer">Insert</button></div>`).join('');
    const tbl = st.tables.find(t => t.name === exprCtx?.tableName) || st.tables[0];
    document.getElementById('asExprColList').innerHTML = (tbl?.columns || []).map(c => `<button type="button" onclick="window.__asInsertExpr('[${c.name}]')" class="px-2 py-1 rounded bg-sky-50 text-[#1a73e8] border border-sky-200 font-mono text-[10.5px] font-bold cursor-pointer">[${esc(c.name)}]</button>`).join('');
  }
  window.__asExprTab = (k) => { exprFnTab = k; renderExprHelpers(); };
  window.__asInsertExpr = (txt) => { const inp = document.getElementById('asExprInput'); if (inp) { inp.value = inp.value ? `${inp.value} ${txt}` : txt; window.__asValidateExpr(); } };
  window.__asValidateExpr = () => {
    const inp = document.getElementById('asExprInput'); const stEl = document.getElementById('asExprStatus'); if (!inp || !stEl || !exprCtx) return;
    const raw = inp.value.trim(); if (!raw) { stEl.textContent = 'Kosong.'; return; }
    const res = evalFormula(raw, getTableRows(exprCtx.tableName)[0] || {}, exprCtx.tableName);
    stEl.className = res.ok ? 'px-3 py-2 rounded text-[11.5px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700' : 'px-3 py-2 rounded text-[11.5px] font-semibold bg-rose-50 border border-rose-200 text-rose-700';
    stEl.textContent = res.ok ? `✓ Valid — ${res.type} (sample: ${JSON.stringify(res.value)})` : `✕ ${res.error}`;
  };
  window.__asTestExpr = () => {
    const inp = document.getElementById('asExprInput'); const out = document.getElementById('asExprTestOut'); if (!inp || !out || !exprCtx) return;
    const rows = getTableRows(exprCtx.tableName).slice(0, 6);
    out.classList.remove('hidden');
    out.innerHTML = rows.map((r, i) => { const res = evalFormula(inp.value, r, exprCtx.tableName); return `<div class="flex justify-between text-[11px] font-mono border-t pt-1"><span>Row ${i + 1}</span><span>${esc(res.ok ? JSON.stringify(res.value) : res.error)}</span></div>`; }).join('');
  };
  window.__asCloseExpr = () => { document.getElementById('asExprModal')?.classList.add('hidden'); exprCtx = null; };
  window.__asSaveExpr = () => { if (!exprCtx) return; exprCtx.onApply((document.getElementById('asExprInput')?.value || '').trim()); window.__asCloseExpr(); pushChange(); renderContent(); };
  window.__asOpenColExpr = (tid, ci, field) => { const t = st.tables.find(x => x.id === tid); if (t && t.columns[ci]) openExprModal(t.name, `${t.name}[${t.columns[ci].name}] • ${field}`, t.columns[ci][field], v => { t.columns[ci][field] = v; }); };
  window.__asOpenSliceExpr = (i) => { const s = st.slices[i]; if (s) openExprModal(s.sourceTable, `Slice ${s.name}`, s.filter, v => { s.filter = v || 'TRUE'; }); };

  // GitHub handlers
  window.__ghSaveCfg = (connect) => {
    ghCfg = {
      owner: (document.getElementById('ghOwnerInp')?.value || '').trim(),
      repo: (document.getElementById('ghRepoInp')?.value || '').trim(),
      branch: (document.getElementById('ghBranchInp')?.value || 'main').trim(),
      token: (document.getElementById('ghTokenInp')?.value || '').trim()
    };
    saveJson(GH_CFG_KEY, ghCfg); notify('GitHub config disimpan.');
    if (connect) { subTab = 'editor'; renderSubTabs(); ghLoadTree(); }
  };
  window.__ghClearCfg = () => { ghCfg = { owner: '', repo: '', branch: 'main', token: '' }; saveJson(GH_CFG_KEY, ghCfg); renderContent(); notify('Token GitHub dihapus.', 'info'); };
  window.__ghLoadTree = ghLoadTree;
  window.__ghFilterFiles = (v) => {
    ghFilter = v;
    const listEl = document.getElementById('ghTreeList');
    if (!listEl) return;
    const filteredFiles = ghTree.filter(f => !ghFilter || f.path.toLowerCase().includes(ghFilter.toLowerCase()));
    listEl.innerHTML = filteredFiles.length
      ? renderGhTreeHtml(buildGhTree(filteredFiles), 0, Boolean(ghFilter.trim()))
      : '<div class="p-3 text-slate-400 text-[10.5px]">File tidak ditemukan.</div>';
  };
  window.__ghOpenFile = ghOpenFile;
  window.__ghToggleFolder = (folderPath) => {
    if (ghOpenFolders.has(folderPath)) ghOpenFolders.delete(folderPath);
    else ghOpenFolders.add(folderPath);
    renderContent();
  };
  window.__ghSyncScroll = (ta) => {
    const ln = document.getElementById('ghLineNums');
    if (ln) ln.scrollTop = ta.scrollTop;
  };
  window.__ghEditBuf = (v) => {
    ghEditorContent = v;
    const ln = document.getElementById('ghLineNums');
    if (ln) {
      const count = String(v || '').split('\n').length;
      ln.innerHTML = Array.from({ length: Math.max(1, count) }, (_, i) => i + 1).join('<br>');
    }
  };
  window.__ghCheckAction = () => { ghCheckLatestAction(true); };
  window.__ghCommitFile = ghCommitFile;
  window.__ghDeleteFile = ghDeleteFile;
  window.__ghNewFile = () => {
    const p = prompt('Path file baru di repo (contoh: js/modul-baru.js):');
    if (!p || !p.trim()) return;
    ghCurrentPath = p.trim().replace(/^\/+/, '');
    ghCurrentSha = ''; ghOriginalContent = '';
    ghEditorContent = '// File baru dibuat dari Q-MAPS Master Studio\n';
    ghStatusMsg = `File baru siap di-commit: ${ghCurrentPath}`;
    renderContent();
  };

  // Cloudflare handlers
  window.__cfSaveCfg = () => {
    cfCfg = {
      accountId: (document.getElementById('cfAccInp')?.value || '').trim(),
      zoneId: (document.getElementById('cfZoneInp')?.value || '').trim(),
      dbId: (document.getElementById('cfDbInp')?.value || '').trim(),
      token: (document.getElementById('cfTokInp')?.value || '').trim(),
      proxyUrl: (document.getElementById('cfProxyInp')?.value || '').trim()
    };
    saveJson(CF_CFG_KEY, cfCfg); notify('Cloudflare config disimpan.');
    subTab = 'd1'; renderSubTabs(); renderContent();
  };
  window.__cfClearCfg = () => { cfCfg = { accountId: '', zoneId: '', dbId: '', token: '', proxyUrl: '' }; saveJson(CF_CFG_KEY, cfCfg); renderContent(); notify('Token Cloudflare dihapus.', 'info'); };
  window.__cfSetSql = (sql) => { cfSql = sql; renderContent(); };
  window.__cfListTables = () => {
    cfSql = "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;";
    const ta = document.getElementById('cfSqlTextarea');
    if (ta) ta.value = cfSql;
    cfRunD1Query();
  };
  window.__cfOpenTable = (tblName) => {
    if (!tblName) return;
    const safeName = String(tblName).replace(/"/g, '""');
    cfSql = `SELECT * FROM "${safeName}" LIMIT 50;`;
    const ta = document.getElementById('cfSqlTextarea');
    if (ta) ta.value = cfSql;
    cfRunD1Query();
  };
  window.__cfRunSql = cfRunD1Query;
  window.__cfPurgeCache = cfPurgeCache;

  // Preview handlers
  window.__asPrevDev = (d) => { previewDev = PREVIEW_SIZES[d] ? d : 'mobile'; previewRotated = false; renderRightPane(); };
  window.__asRotate = () => { previewRotated = !previewRotated; renderRightPane(); };
  window.__asApplyPrevAs = () => { previewAsNik = (document.getElementById('asPrevNik')?.value || '').trim(); renderRightPane(); renderContent(); };
  window.__asOpenTab = () => {
    const base = window.location.origin + window.location.pathname + '?preview=1';
    window.open(previewAsNik ? `${base}&previewNik=${encodeURIComponent(previewAsNik)}` : base, '_blank', 'noopener,noreferrer');
  };
  window.__asTogglePrevPane = () => {
    previewOpen = !previewOpen;
    if (!previewOpen && previewFs) {
      previewFs = false;
      document.getElementById('asRightPane')?.classList.remove('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen', 'max-w-none');
    }
    renderRightPane();
  };
  window.__asFs = () => {
    const pane = document.getElementById('asRightPane');
    if (!pane) return;
    previewFs = !previewFs;
    if (previewFs) pane.classList.add('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen', 'max-w-none');
    else pane.classList.remove('fixed', 'inset-0', 'z-[9999]', 'w-screen', 'h-screen', 'max-w-none');
    renderRightPane();
  };

  window.addEventListener('resize', () => {
    if (previewOpen && document.getElementById('asPrevStage')) fitPreviewIframe();
  });

  window.openQmapsStudioModule = function () {
    if (!isAllowed()) return notify('Akses Master Studio khusus NIK 20210005.', 'warning');
    if (typeof window.hideAllWorkspaceSections === 'function') window.hideAllWorkspaceSections();

    if (!injected) {
      const mainEl = document.querySelector('#appShell main');
      if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', SHELL_HTML);
      injected = true;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (!document.getElementById('asExprModal')?.classList.contains('hidden')) window.__asCloseExpr();
          else if (previewFs) window.__asFs();
        }
      });
    }

    const sec = document.getElementById('tab-qmaps-studio');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    if (typeof window.setSafeText === 'function') {
      window.setSafeText('gnisBreadcrumbTitle', '[MASTER STUDIO] Manage > Deploy / Generate APK');
    }
    renderAll();
  };
})();