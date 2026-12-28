// =========================================================================
// QMAPS MASTER STUDIO — CLOUDFLARE MODULE (D1 + FORMULA SQL + CACHE + WORKER.JS EDITOR)
// File: qmaps/js/qmaps-studio-cf.js
// =========================================================================
(function () {
  window.__QMS_CF_READY__ = true;
  const Q = window.QMS || (window.QMS = {});
  const CF_CFG_KEY = 'qmaps_studio_cf_cfg_v1';
  const FORMULA_STORAGE_KEY = 'qmaps_d1_sql_formulas_v2';

  let cfCfg = Q.loadJson(CF_CFG_KEY, {
    accountId: '', zoneId: '', dbId: '', token: '', proxyUrl: '',
    workerName: 'qmaps-portal',
    workerUrl: 'https://qmaps-portal.ridwan-yanuar.workers.dev/'
  });

  // D1 State
  let cfSql = "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;";
  let cfResult = null;
  let cfStatusMsg = 'Masukkan kredensial Cloudflare di tab CF Config.';
  let cfLoading = false;
  let cfTableCounts = {};
  let cfTableSizes = {};

  const CF_TABLE_SOURCES = {
    customers: 'Cloudflare D1 • /api/customers & /api/sync/customers',
    program_detail: 'Cloudflare D1 • /api/program_detail & /api/sync/program_detail',
    product_detail: 'Cloudflare D1 • /api/product_detail',
    sales_detail: 'Cloudflare D1 • /api/sales-detail (terpisah)',
    org_users: 'Cloudflare D1 • /api/org-structure & /api/login',
    org_settings: 'Cloudflare D1 • /api/org-structure/permissions',
    studio_config: 'Cloudflare D1 • /api/studio-config',
    _cf_KV: 'Cloudflare Internal / KV Metadata'
  };

  const CF_TABLE_CATEGORIES = {
    customers: { label: 'Master Data', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
    product_detail: { label: 'Master Produk', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
    program_detail: { label: 'Transaksi / Program', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    sales_detail: { label: 'Transaksi / Sales', cls: 'bg-teal-100 text-teal-800 border-teal-200' },
    org_users: { label: 'User & Auth', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
    org_settings: { label: 'Config / Akses', cls: 'bg-purple-100 text-purple-800 border-purple-200' },
    studio_config: { label: 'Config / Studio', cls: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200' },
    _cf_KV: { label: 'Sistem / Metadata', cls: 'bg-slate-200 text-slate-700 border-slate-300' }
  };

  const CF_TABLE_RELATIONS = {
    customers: 'Q-Maps Map Outlet, Check-in, Callsheet 81 Kolom, Bulk Update',
    product_detail: 'Product Mnt., Mapping Brand, Sales Detail View (FACTORY / FAM)',
    program_detail: 'Report MNT. > Program Detail View ([SMSRA003M1])',
    sales_detail: 'Report MNT. > Sales Detail View (terpisah dari program_detail)',
    org_users: 'Login, Face Descriptor, GPS Tracking SR, Org Chart & Tabel User',
    org_settings: 'Manajemen Hak Akses / Permissions Map per Jabatan & User',
    studio_config: 'Global State Q-Maps Master Studio (hanya NIK 20210005)',
    _cf_KV: 'Internal Cloudflare D1 (tidak direferensikan langsung oleh UI)'
  };

  // Formula SQL State
  const DEFAULT_FORMULAS = [
    {
      id: 'def_tables',
      group: 'Umum',
      title: 'Daftar Semua Tabel D1',
      sql: "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;"
    },
    {
      id: 'def_counts',
      group: 'Umum',
      title: 'Cek Jumlah Baris Semua Tabel Utama',
      sql: `SELECT 'customers' AS tabel, COUNT(*) AS total FROM customers
UNION ALL SELECT 'program_detail', COUNT(*) FROM program_detail
UNION ALL SELECT 'product_detail', COUNT(*) FROM product_detail
UNION ALL SELECT 'org_users', COUNT(*) FROM org_users
UNION ALL SELECT 'org_settings', COUNT(*) FROM org_settings
UNION ALL SELECT 'studio_config', COUNT(*) FROM studio_config;`
    },
    {
      id: 'def_prog_schema',
      group: 'program_detail',
      title: 'Cek Struktur Kolom program_detail',
      sql: 'PRAGMA table_info(program_detail);'
    },
    {
      id: 'def_prog_recent',
      group: 'program_detail',
      title: 'Lihat 50 Data Terbaru program_detail',
      sql: `SELECT uniq_id, tanggal, amo, wh, reg, salesman, program, reward, cust_id, cust_name
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
ORDER BY tanggal DESC
LIMIT 50;`
    },
    {
      id: 'def_prog_check_nyasar',
      group: 'program_detail',
      title: 'Cek Data Nyasar (Kode 910512)',
      sql: `SELECT COUNT(*) AS total_nyasar
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
  AND json_extract(raw_json, '$[1]') = '910512';`
    },
    {
      id: 'def_prog_check_format',
      group: 'program_detail',
      title: 'Cek Format Tanggal Tidak Valid (Tanpa /)',
      sql: `SELECT json_extract(raw_json, '$[1]') AS col_tanggal, COUNT(*) AS jumlah
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
  AND json_extract(raw_json, '$[1]') NOT LIKE '%/%'
GROUP BY col_tanggal
ORDER BY jumlah DESC
LIMIT 20;`
    },
    {
      id: 'def_prog_del_910512',
      group: 'program_detail',
      title: 'Hapus Data Nyasar (Kode 910512)',
      sql: `DELETE FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
  AND json_extract(raw_json, '$[1]') = '910512';`
    },
    {
      id: 'def_prog_rekap_wh',
      group: 'program_detail',
      title: 'Rekap Baris program_detail per WH & Program',
      sql: `SELECT wh, program, COUNT(*) AS total_row
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
GROUP BY wh, program
ORDER BY wh ASC, total_row DESC;`
    },
    {
      id: 'def_prod_all',
      group: 'product_detail',
      title: 'Lihat Semua Produk (product_detail)',
      sql: `SELECT prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus
FROM product_detail
ORDER BY rowid ASC;`
    },
    {
      id: 'def_prod_by_fac',
      group: 'product_detail',
      title: 'Rekap Jumlah SKU per FACTORY & FAM',
      sql: `SELECT factory, fam, COUNT(*) AS total_sku
FROM product_detail
GROUP BY factory, fam
ORDER BY factory ASC, total_sku DESC;`
    },
    {
      id: 'def_cust_by_wh',
      group: 'customers',
      title: 'Rekap Jumlah Outlet per WH',
      sql: `SELECT wh, COUNT(*) AS total_outlet
FROM customers
WHERE id != '__META_HEADERS__'
GROUP BY wh
ORDER BY total_outlet DESC;`
    },
    {
      id: 'def_cust_status',
      group: 'customers',
      title: 'Rekap Outlet berdasarkan Outlet Status',
      sql: `SELECT outlet_status, COUNT(*) AS total
FROM customers
WHERE id != '__META_HEADERS__'
GROUP BY outlet_status
ORDER BY total DESC;`
    },
    {
      id: 'def_org_pos',
      group: 'org_users',
      title: 'Rekap User per Position',
      sql: `SELECT position, COUNT(*) AS total_user
FROM org_users
GROUP BY position
ORDER BY total_user DESC;`
    },
    {
      id: 'def_org_all',
      group: 'org_users',
      title: 'Lihat Daftar User & Login Terakhir',
      sql: `SELECT nik, name, position, amo, wh, region, login_date, login_location
FROM org_users
ORDER BY wh ASC, position ASC, nik ASC;`
    },
    {
      id: 'def_settings_view',
      group: 'Config',
      title: 'Lihat Isi org_settings',
      sql: 'SELECT key, updated_at, LENGTH(value) AS ukuran_byte FROM org_settings;'
    },
    {
      id: 'def_studio_view',
      group: 'Config',
      title: 'Lihat Isi studio_config',
      sql: 'SELECT config_key, updated_by, updated_at, LENGTH(config_json) AS ukuran_byte FROM studio_config;'
    }
  ];
  let activeFormulaGroup = 'ALL';
  let editingFormulaId = null;

  function loadCustomFormulas() {
    try {
      const raw = localStorage.getItem(FORMULA_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomFormulas(list) {
    localStorage.setItem(FORMULA_STORAGE_KEY, JSON.stringify(list));
  }

  function getAllFormulas() {
    return [...loadCustomFormulas(), ...DEFAULT_FORMULAS];
  }

  function formatBytesSafe(bytes) {
    if (bytes === undefined || bytes === null || isNaN(Number(bytes))) return '—';
    const b = Number(bytes);
    if (typeof Q.formatBytes === 'function') return Q.formatBytes(b);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  // Worker.js Quick Edit State
  let wkCode = '// Klik "Load from GitHub" atau "Load from CF" untuk membuka worker.js\n';
  let wkOrigCode = wkCode;
  let wkLoading = false;
  let wkStatus = 'Siap';
  let wkRightTab = 'preview'; // 'preview' | 'logs'
  let wkLogs = [];
  let wkPreviewUrl = cfCfg.workerUrl || 'https://qmaps-portal.ridwan-yanuar.workers.dev/';

  function addWkLog(msg, type = 'info') {
    const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
    wkLogs.unshift({ time, msg, type });
    if (wkLogs.length > 50) wkLogs.pop();
    const box = document.getElementById('wkConsoleBody');
    if (box) box.innerHTML = renderWkLogsHtml();
  }

  function renderWkLogsHtml() {
    if (!wkLogs.length) return '<div class="text-slate-400 text-[10.5px] p-2">Belum ada log.</div>';
    return wkLogs.map(l => {
      const cls = l.type === 'err' ? 'text-rose-600' : (l.type === 'ok' ? 'text-emerald-700' : 'text-slate-600');
      return `<div class="px-2 py-0.5 border-b border-slate-100 font-mono text-[10.5px] ${cls}"><span class="text-slate-400 mr-2">${l.time}</span>${Q.esc(l.msg)}</div>`;
    }).join('');
  }

  async function cfFetch(apiPath, method = 'GET', bodyObj = null, rawHeaders = null) {
    const base = (cfCfg.proxyUrl || '').trim();
    const targetUrl = base
      ? `${base.replace(/\/+$/, '')}${apiPath}`
      : `https://api.cloudflare.com/client/v4${apiPath}`;
    const headers = rawHeaders || { 'Content-Type': 'application/json' };
    if (cfCfg.token) headers.Authorization = `Bearer ${cfCfg.token.trim()}`;
    const res = await fetch(targetUrl, {
      method,
      headers,
      body: bodyObj === null ? undefined : (typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj))
    });
    const rawText = await res.text();
    let json = {};
    try { json = rawText ? JSON.parse(rawText) : {}; }
    catch (_) {
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${rawText.slice(0, 120) || 'body kosong'}`);
      return { success: true, rawText };
    }
    if (!res.ok || json.success === false) {
      const errMsg = (json.errors && json.errors[0] && json.errors[0].message) || json.error || `HTTP ${res.status}`;
      throw new Error(errMsg);
    }
    return json;
  }

  async function cfFetchTableCountsAndSizes(names) {
    if (!cfCfg.accountId || !cfCfg.dbId || !Array.isArray(names) || !names.length) return;
    const basePath = `/accounts/${encodeURIComponent(cfCfg.accountId)}/d1/database/${encodeURIComponent(cfCfg.dbId)}/query`;

    await Promise.allSettled(names.map(async (name) => {
      const safe = String(name).replace(/"/g, '""');

      // 1. Hitung jumlah baris
      const countData = await cfFetch(basePath, 'POST', {
        sql: `SELECT COUNT(*) AS cnt FROM "${safe}";`
      });
      const cnt = countData.result?.[0]?.results?.[0]?.cnt;
      if (cnt !== undefined) cfTableCounts[name] = Number(cnt);

      // 2. Estimasi ukuran tabel dari jumlah byte semua kolom
      try {
        const infoData = await cfFetch(basePath, 'POST', {
          sql: `PRAGMA table_info("${safe}");`
        });
        const colsInfo = infoData.result?.[0]?.results || [];
        if (colsInfo.length > 0) {
          const sumExpr = colsInfo
            .map(c => `COALESCE(LENGTH(CAST("${String(c.name).replace(/"/g, '""')}" AS TEXT)), 0)`)
            .join(' + ');
          const sizeData = await cfFetch(basePath, 'POST', {
            sql: `SELECT COALESCE(SUM(${sumExpr}), 0) AS total_bytes FROM "${safe}";`
          });
          const totalBytes = sizeData.result?.[0]?.results?.[0]?.total_bytes;
          if (totalBytes !== undefined) cfTableSizes[name] = Number(totalBytes);
        } else {
          cfTableSizes[name] = null;
        }
      } catch (_) {
        cfTableSizes[name] = null;
      }
    }));
    Q.renderContent();
  }

  async function cfRunD1Query() {
    const ta = document.getElementById('cfSqlTextarea');
    if (ta) cfSql = ta.value;
    if (!cfCfg.accountId || !cfCfg.dbId) {
      Q.notify('Isi Account ID & D1 Database ID di tab CF Config.', 'warning');
      Q.setSubTab('settings'); Q.renderAll(); return;
    }
    cfLoading = true; cfStatusMsg = 'Menjalankan query D1...'; Q.renderContent();
    try {
      const data = await cfFetch(`/accounts/${encodeURIComponent(cfCfg.accountId)}/d1/database/${encodeURIComponent(cfCfg.dbId)}/query`, 'POST', { sql: cfSql });
      cfResult = data.result?.[0]?.results || [];
      cfStatusMsg = `✓ Query sukses: ${cfResult.length} baris dikembalikan.`;
      Q.notify(cfStatusMsg, 'success');
      if (/sqlite_master/i.test(cfSql) && cfResult.length > 0 && 'name' in cfResult[0]) {
        cfFetchTableCountsAndSizes(cfResult.map(r => r.name).filter(Boolean));
      }
    } catch (e) {
      cfResult = null;
      cfStatusMsg = `✕ Error D1: ${e.message}`;
      Q.notify('Gagal menjalankan query D1.', 'error');
    } finally {
      cfLoading = false; Q.renderContent();
    }
  }

  async function cfPurgeCache() {
    if (!cfCfg.zoneId) {
      Q.notify('Isi Zone ID di tab CF Config.', 'warning');
      Q.setSubTab('settings'); Q.renderAll(); return;
    }
    if (!confirm('Purge semua cache Cloudflare untuk zone ini?')) return;
    cfLoading = true; cfStatusMsg = 'Membersihkan cache Cloudflare...'; Q.renderContent();
    try {
      await cfFetch(`/zones/${encodeURIComponent(cfCfg.zoneId)}/purge_cache`, 'POST', { purge_everything: true });
      cfStatusMsg = '✓ Cache Cloudflare berhasil dibersihkan.';
      Q.notify(cfStatusMsg, 'success');
    } catch (e) {
      cfStatusMsg = `✕ Gagal purge cache: ${e.message}`;
      Q.notify(cfStatusMsg, 'error');
    } finally {
      cfLoading = false; Q.renderContent();
    }
  }

  // =========================================================================
  // FORMULA SQL MODAL (TAMBAH / EDIT / HAPUS / IMPORT / EXPORT)
  // =========================================================================
  function ensureFormulaModal() {
    if (document.getElementById('d1FormulaModal')) return;
    const modal = document.createElement('div');
    modal.id = 'd1FormulaModal';
    modal.className = 'hidden fixed inset-0 z-[220] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4';
    modal.onclick = () => window.__cfCloseFormulaModal();
    modal.innerHTML = `
      <div onclick="event.stopPropagation()" class="w-full max-w-4xl max-h-[88vh] bg-white border border-slate-300 rounded-md shadow-2xl flex flex-col overflow-hidden text-[12px]">
        <div class="px-4 py-2.5 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="font-extrabold flex items-center gap-2">
            <span>⚡</span>
            <span>Kumpulan Formula SQL Cloudflare D1</span>
            <span id="d1FormulaCountBadge" class="px-2 py-0.5 text-[10px] rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">0</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="window.__cfExportFormulas()" class="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-bold rounded cursor-pointer">Export JSON</button>
            <label class="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-bold rounded cursor-pointer">
              Import JSON
              <input type="file" accept="application/json" onchange="window.__cfImportFormulas(event)" class="hidden" />
            </label>
            <button type="button" onclick="window.__cfCloseFormulaModal()" class="w-6 h-6 rounded bg-white/10 hover:bg-rose-500 text-white font-bold cursor-pointer">✕</button>
          </div>
        </div>

        <div class="p-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 shrink-0">
          <div class="flex flex-wrap gap-2">
            <input type="text" id="d1FormulaSearch" oninput="window.__cfRenderFormulaList()" placeholder="Cari judul, kategori, atau isi SQL..."
              class="flex-1 min-w-[180px] px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[11px] focus:outline-none focus:border-blue-500" />
            <button type="button" onclick="window.__cfOpenAddFormula()" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[11px] cursor-pointer">+ Simpan Formula Baru</button>
          </div>
          <div id="d1FormulaGroupTabs" class="flex flex-wrap gap-1.5"></div>
          <div id="d1AddFormulaBox" class="hidden p-2.5 bg-white border border-emerald-300 rounded flex-col gap-2">
            <div class="text-[11px] font-extrabold text-emerald-800" id="d1FormBoxTitle">Tambah Formula SQL Baru</div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input type="text" id="d1NewFormulaTitle" placeholder="Judul formula..." class="md:col-span-2 px-2 py-1 border border-slate-300 rounded text-[11px]" />
              <input type="text" id="d1NewFormulaGroup" placeholder="Kategori (mis: program_detail)" class="px-2 py-1 border border-slate-300 rounded text-[11px]" />
            </div>
            <textarea id="d1NewFormulaSql" rows="4" placeholder="Tempel query SQL di sini..."
              class="w-full p-2 bg-[#0F172A] text-emerald-300 font-mono text-[11px] rounded"></textarea>
            <div class="flex justify-end gap-2">
              <button type="button" onclick="window.__cfCloseAddFormula()" class="px-2.5 py-1 bg-slate-200 text-slate-700 rounded text-[11px] font-bold cursor-pointer">Batal</button>
              <button type="button" onclick="window.__cfSaveFormula()" class="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold cursor-pointer">Simpan Formula</button>
            </div>
          </div>
        </div>
        <div id="d1FormulaList" class="flex-1 overflow-y-auto p-3 space-y-2 bg-white"></div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  function renderFormulaList() {
    const esc = Q.esc;
    const listEl = document.getElementById('d1FormulaList');
    const tabsEl = document.getElementById('d1FormulaGroupTabs');
    const badgeEl = document.getElementById('d1FormulaCountBadge');
    if (!listEl) return;

    const all = getAllFormulas();
    if (badgeEl) badgeEl.textContent = `${all.length} formula`;

    const groups = ['ALL', ...Array.from(new Set(all.map(f => f.group)))];
    if (!groups.includes(activeFormulaGroup)) activeFormulaGroup = 'ALL';
    if (tabsEl) {
      tabsEl.innerHTML = groups.map(g => {
        const cls = g === activeFormulaGroup
          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
          : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50';
        return `<button type="button" data-group="${esc(g)}" onclick="window.__cfSetFormulaGroup(this.dataset.group)" class="px-2 py-0.5 text-[10.5px] font-bold border rounded cursor-pointer ${cls}">${esc(g)}</button>`;
      }).join('');
    }

    const q = (document.getElementById('d1FormulaSearch')?.value || '').trim().toLowerCase();
    const filtered = all.filter(f =>
      (activeFormulaGroup === 'ALL' || f.group === activeFormulaGroup) &&
      (!q || f.title.toLowerCase().includes(q) || f.group.toLowerCase().includes(q) || f.sql.toLowerCase().includes(q))
    );

    if (!filtered.length) {
      listEl.innerHTML = '<div class="py-8 text-center text-slate-400">Tidak ada formula yang cocok.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(f => `
      <div class="p-2.5 border border-slate-200 rounded bg-slate-50/60 flex flex-col gap-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-800 shrink-0">${esc(f.group)}</span>
            <span class="font-bold text-slate-800 truncate">${esc(f.title)}</span>
            ${f.isCustom ? '<span class="px-1.5 py-0.5 text-[9.5px] font-bold rounded bg-emerald-100 text-emerald-700">Kustom</span>' : ''}
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-id="${esc(f.id)}" onclick="window.__cfUseFormula(this.dataset.id)" class="px-2.5 py-1 bg-[#0F766E] hover:bg-teal-800 text-white text-[10px] font-bold rounded cursor-pointer">Pakai</button>
            <button type="button" data-id="${esc(f.id)}" onclick="window.__cfCopyFormula(this.dataset.id)" class="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-bold rounded cursor-pointer">Salin</button>
            ${f.isCustom ? `
              <button type="button" data-id="${esc(f.id)}" onclick="window.__cfOpenAddFormula(this.dataset.id)" class="px-2 py-1 bg-amber-100 hover:bg-amber-500 hover:text-white text-amber-800 text-[10px] font-bold rounded cursor-pointer">Edit</button>
              <button type="button" data-id="${esc(f.id)}" onclick="window.__cfDeleteFormula(this.dataset.id)" class="px-2 py-1 bg-rose-100 hover:bg-rose-600 hover:text-white text-rose-700 text-[10px] font-bold rounded cursor-pointer">Hapus</button>
            ` : ''}
          </div>
        </div>
        <pre class="p-2 bg-[#0F172A] text-emerald-300 font-mono text-[10.5px] rounded overflow-x-auto whitespace-pre-wrap">${esc(f.sql)}</pre>
      </div>
    `).join('');
  }

  // =========================================================================
  // WORKER.JS LOAD & DEPLOY
  // =========================================================================
  async function wkLoadFromGithub() {
    const ghCfg = Q.loadJson('qmaps_studio_gh_cfg_v1', {});
    if (!ghCfg.owner || !ghCfg.repo) return Q.notify('Isi Owner & Repo di GitHub Config terlebih dahulu.', 'warning');
    wkLoading = true; wkStatus = 'Memuat worker.js dari GitHub...'; Q.renderContent();
    try {
      const headers = { Accept: 'application/vnd.github+json' };
      if (ghCfg.token) headers.Authorization = `Bearer ${ghCfg.token.trim()}`;
      const candidates = ['qmaps/worker.js', 'worker.js'];
      let loaded = null;
      let usedPath = '';
      for (const p of candidates) {
        const res = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${p}?ref=${encodeURIComponent(ghCfg.branch || 'main')}`,
          { headers, cache: 'no-store' }
        );
        if (res.ok) { loaded = await res.json(); usedPath = p; break; }
      }
      if (!loaded) throw new Error('File worker.js tidak ditemukan di repo (qmaps/worker.js atau worker.js).');
      wkCode = loaded.encoding === 'base64' ? Q.base64ToUtf8(loaded.content) : (loaded.content || '');
      wkOrigCode = wkCode;
      wkStatus = `✓ Loaded: ${usedPath}`;
      addWkLog(`Loaded ${usedPath} (${Q.formatBytes(loaded.size || wkCode.length)}) dari GitHub`, 'ok');
    } catch (e) {
      wkStatus = `✕ Gagal: ${e.message}`;
      addWkLog(`Error load GitHub: ${e.message}`, 'err');
      Q.notify(e.message, 'error');
    } finally {
      wkLoading = false; Q.renderContent();
    }
  }

  async function wkLoadFromCf() {
    if (!cfCfg.accountId || !cfCfg.workerName) {
      Q.notify('Isi Account ID & Worker Name di tab CF Config.', 'warning');
      Q.setSubTab('settings'); Q.renderAll(); return;
    }
    wkLoading = true; wkStatus = 'Memuat dari Cloudflare API...'; Q.renderContent();
    try {
      const base = (cfCfg.proxyUrl || '').trim();
      const apiPath = `/accounts/${encodeURIComponent(cfCfg.accountId)}/workers/scripts/${encodeURIComponent(cfCfg.workerName)}`;
      const targetUrl = base ? `${base.replace(/\/+$/, '')}${apiPath}` : `https://api.cloudflare.com/client/v4${apiPath}`;
      const headers = {};
      if (cfCfg.token) headers.Authorization = `Bearer ${cfCfg.token.trim()}`;
      const res = await fetch(targetUrl, { headers, cache: 'no-store' });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
      wkCode = text;
      wkOrigCode = text;
      wkStatus = `✓ Loaded from CF (${cfCfg.workerName})`;
      addWkLog(`Loaded worker "${cfCfg.workerName}" (${Q.formatBytes(text.length)}) dari Cloudflare`, 'ok');
    } catch (e) {
      wkStatus = `✕ Gagal: ${e.message}`;
      addWkLog(`Error load CF: ${e.message}`, 'err');
      Q.notify(e.message, 'error');
    } finally {
      wkLoading = false; Q.renderContent();
    }
  }

  async function wkDeployToGithub() {
    if (typeof window.__qmsGhPutRawFile !== 'function') {
      return Q.notify('Modul GitHub belum siap.', 'warning');
    }
    const ta = document.getElementById('wkCodeTextarea');
    if (ta) wkCode = ta.value;
    wkLoading = true; wkStatus = 'Commit & Deploy via GitHub...'; Q.renderContent();
    try {
      const target = 'qmaps/worker.js';
      await window.__qmsGhPutRawFile(target, wkCode, `Update ${target} via Cloudflare Worker Studio`);
      wkOrigCode = wkCode;
      wkStatus = '✓ Pushed to GitHub (Auto-deploy CF berjalan)';
      addWkLog(`GET/PUT ${target} → Commit sukses, memantau GitHub Actions`, 'ok');
      Q.notify('worker.js di-commit ke GitHub! Cloudflare Workers Builds akan deploy otomatis.', 'success');
      if (typeof window.__qmsStartGhActionPolling === 'function') window.__qmsStartGhActionPolling();
    } catch (e) {
      wkStatus = `✕ Gagal deploy: ${e.message}`;
      addWkLog(`Deploy gagal: ${e.message}`, 'err');
      Q.notify(e.message, 'error');
    } finally {
      wkLoading = false; Q.renderContent();
    }
  }

  function renderWorkerEditorPanel(el) {
    const esc = Q.esc;
    const isDirty = wkCode !== wkOrigCode;
    const lines = String(wkCode || '').split('\n');
    const lineCount = Math.max(1, lines.length);
    const lineNumsHtml = Array.from({ length: lineCount }, (_, i) => i + 1).join('<br>');

    el.innerHTML = `
      <div class="flex flex-col border border-[#d0d7de] rounded-md overflow-hidden bg-white" style="height: calc(100vh - 146px); min-height: 440px;">
        <!-- TOP BAR ala Cloudflare Workers Quick Edit -->
        <div class="px-3 py-1.5 bg-[#f6f8fa] border-b border-[#d0d7de] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10.5px] font-bold font-mono">JS</span>
            <span class="font-semibold text-[12px] text-[#1f2328] truncate">${esc(cfCfg.workerName || 'qmaps-portal')} / worker.js${isDirty ? ' <span class="text-amber-500">●</span>' : ''}</span>
            <span class="text-[10.5px] font-mono text-[#656d76] hidden sm:inline">(${esc(wkStatus)})</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="window.__wkLoadGh()" class="px-2 py-1 rounded border border-[#d0d7de] bg-white hover:bg-[#eaeef2] text-[11px] font-semibold cursor-pointer">Load GitHub</button>
            <button type="button" onclick="window.__wkLoadCf()" class="px-2 py-1 rounded border border-[#d0d7de] bg-white hover:bg-[#eaeef2] text-[11px] font-semibold cursor-pointer">Load CF</button>
            <button type="button" onclick="window.__wkVisit()" class="px-2 py-1 rounded border border-[#d0d7de] bg-white hover:bg-[#eaeef2] text-[#0969da] text-[11px] font-semibold cursor-pointer">Visit ↗</button>
            <button type="button" onclick="window.__wkDeploy()" ${wkLoading ? 'disabled' : ''} class="px-3 py-1 rounded bg-[#0051c3] hover:bg-[#003e96] disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer">
              ${wkLoading ? 'Deploying...' : 'Deploy'}
            </button>
          </div>
        </div>

        <!-- SPLIT LEFT: EDITOR | RIGHT: PREVIEW & CONSOLE -->
        <div class="flex-1 flex flex-row min-h-0 overflow-hidden">
          <!-- KIRI: KODE WORKER.JS -->
          <div class="flex-1 flex flex-col min-w-0 min-h-0 border-r border-[#d0d7de]">
            <div class="px-2.5 py-1 bg-white border-b border-[#eaeef2] flex items-center justify-between text-[10.5px] text-[#656d76] font-mono shrink-0">
              <span>worker.js</span>
              <span id="wkLineCountLbl">Ln ${lineCount} • ${Q.formatBytes(wkCode.length)}</span>
            </div>
            <div class="flex-1 flex min-h-0 overflow-hidden bg-white">
              <div id="wkLineNums" class="w-11 shrink-0 py-2 pr-2.5 pl-1 bg-[#f6f8fa] border-r border-[#eaeef2] text-right font-mono text-[11px] leading-[18px] text-[#656d76] select-none overflow-hidden">${lineNumsHtml}</div>
              <textarea id="wkCodeTextarea"
                oninput="window.__wkEditBuf(this.value)"
                onscroll="const ln=document.getElementById('wkLineNums'); if(ln) ln.scrollTop=this.scrollTop;"
                spellcheck="false" wrap="off"
                class="flex-1 w-full p-2 bg-white text-[#1f2328] font-mono text-[11px] leading-[18px] focus:outline-none resize-none overflow-auto">${esc(wkCode)}</textarea>
            </div>
          </div>

          <!-- KANAN: PREVIEW & CONSOLE -->
          <div class="flex flex-col min-h-0 bg-white shrink-0" style="width: 38%;">
            <div class="px-2 py-1 bg-[#f6f8fa] border-b border-[#d0d7de] flex items-center gap-1 shrink-0">
              <button type="button" onclick="window.__wkSetRightTab('preview')" class="px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${wkRightTab === 'preview' ? 'bg-white border border-[#d0d7de] text-[#1f2328]' : 'text-[#656d76]'}">Preview</button>
              <button type="button" onclick="window.__wkSetRightTab('logs')" class="px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${wkRightTab === 'logs' ? 'bg-white border border-[#d0d7de] text-[#1f2328]' : 'text-[#656d76]'}">HTTP / Console</button>
            </div>

            ${wkRightTab === 'preview' ? `
            <div class="p-1.5 border-b border-[#eaeef2] flex items-center gap-1 shrink-0 bg-white">
              <input id="wkPreviewUrlInp" type="text" value="${esc(wkPreviewUrl)}" onchange="window.__wkSetPreviewUrl(this.value)"
                class="flex-1 px-2 py-0.5 rounded border border-[#d0d7de] text-[10.5px] font-mono focus:outline-none focus:border-[#0969da]" />
              <button type="button" onclick="window.__wkReloadPreview()" title="Reload Preview" class="px-2 py-0.5 rounded bg-[#0051c3] text-white text-[10.5px] font-bold cursor-pointer">⟳</button>
            </div>
            <iframe id="wkPreviewFrame" src="${esc(wkPreviewUrl)}" class="flex-1 w-full border-0 bg-white" title="Worker Preview"></iframe>
            ` : `<div class="flex-1 overflow-auto p-2 text-[11px] text-[#656d76]">Gunakan tab <b>Preview</b> untuk menguji endpoint worker secara langsung, lalu pantau hasil deploy di konsol bawah.</div>`}

            <div class="h-28 border-t border-[#d0d7de] flex flex-col shrink-0 bg-white">
              <div class="px-2 py-1 bg-[#f6f8fa] border-b border-[#eaeef2] flex items-center justify-between text-[10px] font-bold text-[#656d76]">
                <span>CONSOLE</span>
                <button type="button" onclick="window.__wkClearLogs()" class="hover:text-[#1f2328] cursor-pointer">Clear</button>
              </div>
              <div id="wkConsoleBody" class="flex-1 overflow-auto">${renderWkLogsHtml()}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // MAIN RENDERER CLOUDFLARE
  // =========================================================================
  Q.renderCloudflarePanel = function (el, subTab) {
    const esc = Q.esc;
    if (subTab === 'worker') return renderWorkerEditorPanel(el);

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
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block font-semibold mb-1">Worker Script Name</label><input id="cfWkNameInp" type="text" value="${esc(cfCfg.workerName || 'qmaps-portal')}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
            <div><label class="block font-semibold mb-1">Worker Preview URL</label><input id="cfWkUrlInp" type="text" value="${esc(cfCfg.workerUrl || 'https://qmaps-portal.ridwan-yanuar.workers.dev/')}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div>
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
    const activeTblSize = activeTblName && cfTableSizes[activeTblName] !== undefined && cfTableSizes[activeTblName] !== null
      ? formatBytesSafe(cfTableSizes[activeTblName])
      : null;
    const activeTblSource = activeTblName
      ? (CF_TABLE_SOURCES[activeTblName] || `Cloudflare D1 • DB ${String(cfCfg.dbId || '').slice(0, 8)}...`)
      : '';

    el.innerHTML = `
      <div class="flex flex-col gap-3 text-[12px]" style="height: calc(100vh - 146px); min-height: 480px;">
        <div class="p-2.5 rounded bg-slate-50 border border-slate-200 font-mono text-[11px] shrink-0">${esc(cfStatusMsg)} ${cfLoading ? '<span class="inline-block w-3 h-3 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin align-middle ml-1"></span>' : ''}</div>
        <textarea id="cfSqlTextarea" rows="4" oninput="window.__cfSyncSql(this.value)" class="w-full p-3 rounded border border-slate-300 bg-[#0f172a] text-emerald-300 font-mono text-[12px] shrink-0">${esc(cfSql)}</textarea>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onclick="window.__cfRunSql()" class="px-4 py-1.5 rounded bg-emerald-600 text-white font-bold cursor-pointer">▶ Run D1 SQL</button>
          <button type="button" onclick="window.__cfListTables()" class="px-3 py-1.5 rounded bg-slate-100 border border-slate-300 font-bold cursor-pointer">List Tables</button>
          <button type="button" id="d1FormulaBtn" onclick="window.__cfOpenFormulaModal()" class="px-3 py-1.5 rounded bg-white hover:bg-blue-50 text-[#1E3A5F] border border-blue-400 font-bold cursor-pointer">⚡ Formula SQL</button>
          ${isTableList ? '<span class="text-[11px] text-slate-500">Klik nama tabel untuk melihat isinya (LIMIT 50).</span>' : ''}
        </div>
        ${activeTblName && cols.length ? `
        <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#e8f0fe] border border-[#c6dafc] rounded text-[11.5px] shrink-0">
          <div class="flex items-center gap-2">
            <span class="font-bold text-slate-800">Tabel: <code class="text-[#1a73e8]">${esc(activeTblName)}</code></span>
            <span class="px-2 py-0.5 rounded-full bg-[#1a73e8] text-white text-[10px] font-bold">Total: ${activeTblTotal ?? cfResult.length} baris</span>
            ${activeTblSize ? `<span class="px-2 py-0.5 rounded-full bg-slate-700 text-white text-[10px] font-bold">Est: ${esc(activeTblSize)}</span>` : ''}
          </div>
          <span class="text-[10.5px] font-mono text-slate-600">Source: ${esc(activeTblSource)}</span>
        </div>` : ''}
        <div class="flex-1 min-h-[240px] overflow-auto border border-slate-200 rounded bg-white">
          ${cols.length ? `<table class="w-full border-collapse text-[11px] font-mono">
            <thead><tr class="bg-slate-100 sticky top-0 z-10">
              ${isTableList
                ? '<th class="p-2 border border-slate-200 text-left">name (Total Data)</th><th class="p-2 border border-slate-200 text-left">Kategori Data</th><th class="p-2 border border-slate-200 text-right">Ukuran (Est.)</th><th class="p-2 border border-slate-200 text-left">Relation dengan QMAPS</th><th class="p-2 border border-slate-200 text-left">Source Data / Endpoint</th>'
                : cols.map(c => `<th class="p-2 border border-slate-200 text-left">${esc(c)}</th>`).join('')}
            </tr></thead>
            <tbody>
              ${cfResult.map(r => {
                if (!isTableList) {
                  return `<tr>${cols.map(c => `<td class="p-2 border border-slate-200">${esc(r[c])}</td>`).join('')}</tr>`;
                }
                const cat = CF_TABLE_CATEGORIES[r.name] || { label: 'Lainnya', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
                const rel = CF_TABLE_RELATIONS[r.name] || '—';
                const sizeVal = cfTableSizes[r.name];
                const sizeText = sizeVal === undefined ? 'menghitung...' : (sizeVal === null ? '—' : formatBytesSafe(sizeVal));
                return `
                <tr class="hover:bg-[#e8f0fe]/60">
                  <td class="p-1.5 border border-slate-200 whitespace-nowrap">
                    <button type="button" data-table="${esc(r.name)}" onclick="window.__cfOpenTable(this.dataset.table)" class="w-full text-left px-1.5 py-0.5 rounded text-[#1a73e8] hover:underline font-bold cursor-pointer flex items-center justify-between gap-2">
                      <span class="flex items-center gap-2"><span>${esc(r.name)}</span>
                        <span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-bold">${cfTableCounts[r.name] !== undefined ? `${cfTableCounts[r.name].toLocaleString('id-ID')} rows` : 'menghitung...'}</span>
                      </span>
                      <span class="text-[10px] font-normal text-slate-400">Lihat isi →</span>
                    </button>
                  </td>
                  <td class="p-2 border border-slate-200 whitespace-nowrap">
                    <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${cat.cls}">${esc(cat.label)}</span>
                  </td>
                  <td class="p-2 border border-slate-200 text-right whitespace-nowrap text-[10.5px] font-semibold text-slate-700">${esc(sizeText)}</td>
                  <td class="p-2 border border-slate-200 text-[10.5px] font-sans text-slate-700">${esc(rel)}</td>
                  <td class="p-2 border border-slate-200 text-[10.5px] text-slate-500 whitespace-nowrap">${esc(CF_TABLE_SOURCES[r.name] || `Cloudflare D1 • DB ${String(cfCfg.dbId || '').slice(0, 8)}...`)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>` : '<div class="p-4 text-xs text-slate-400">Belum ada hasil query.</div>'}
        </div>
      </div>
    `;
  };

  // Global Handlers
  window.__cfSyncSql = (v) => { cfSql = v; };
  window.__cfSaveCfg = () => {
    cfCfg = {
      accountId: (document.getElementById('cfAccInp')?.value || '').trim(),
      zoneId: (document.getElementById('cfZoneInp')?.value || '').trim(),
      dbId: (document.getElementById('cfDbInp')?.value || '').trim(),
      token: (document.getElementById('cfTokInp')?.value || '').trim(),
      workerName: (document.getElementById('cfWkNameInp')?.value || 'qmaps-portal').trim(),
      workerUrl: (document.getElementById('cfWkUrlInp')?.value || '').trim(),
      proxyUrl: (document.getElementById('cfProxyInp')?.value || '').trim()
    };
    wkPreviewUrl = cfCfg.workerUrl || wkPreviewUrl;
    Q.saveJson(CF_CFG_KEY, cfCfg);
    Q.notify('Cloudflare config disimpan.');
    Q.setSubTab('d1'); Q.renderSubTabs(); Q.renderContent();
  };
  window.__cfClearCfg = () => {
    cfCfg = { accountId: '', zoneId: '', dbId: '', token: '', workerName: 'qmaps-portal', workerUrl: '', proxyUrl: '' };
    Q.saveJson(CF_CFG_KEY, cfCfg); Q.renderContent(); Q.notify('Token Cloudflare dihapus.', 'info');
  };
  window.__cfListTables = () => {
    cfSql = "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;";
    const ta = document.getElementById('cfSqlTextarea'); if (ta) ta.value = cfSql;
    cfRunD1Query();
  };
  window.__cfOpenTable = (tblName) => {
    if (!tblName) return;
    cfSql = `SELECT * FROM "${String(tblName).replace(/"/g, '""')}" LIMIT 50;`;
    const ta = document.getElementById('cfSqlTextarea'); if (ta) ta.value = cfSql;
    cfRunD1Query();
  };
  window.__cfRunSql = cfRunD1Query;
  window.__cfPurgeCache = cfPurgeCache;

  // Formula SQL Handlers
  window.__cfOpenFormulaModal = () => {
    ensureFormulaModal();
    renderFormulaList();
    const m = document.getElementById('d1FormulaModal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };
  window.__cfCloseFormulaModal = () => {
    const m = document.getElementById('d1FormulaModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };
  window.__cfRenderFormulaList = renderFormulaList;
  window.__cfSetFormulaGroup = (g) => { activeFormulaGroup = g || 'ALL'; renderFormulaList(); };
  window.__cfOpenAddFormula = (id = null) => {
    const box = document.getElementById('d1AddFormulaBox');
    const titleHeader = document.getElementById('d1FormBoxTitle');
    const titleEl = document.getElementById('d1NewFormulaTitle');
    const groupEl = document.getElementById('d1NewFormulaGroup');
    const sqlEl = document.getElementById('d1NewFormulaSql');
    if (!box || !titleEl || !groupEl || !sqlEl) return;

    editingFormulaId = id;
    if (id) {
      const target = loadCustomFormulas().find(f => f.id === id);
      if (!target) return;
      titleHeader.textContent = 'Edit Formula SQL Kustom';
      titleEl.value = target.title;
      groupEl.value = target.group;
      sqlEl.value = target.sql;
    } else {
      const ta = document.getElementById('cfSqlTextarea');
      titleHeader.textContent = 'Tambah Formula SQL Baru';
      titleEl.value = '';
      groupEl.value = activeFormulaGroup !== 'ALL' ? activeFormulaGroup : 'Kustom';
      sqlEl.value = ta ? ta.value.trim() : cfSql.trim();
    }
    box.classList.remove('hidden');
    box.classList.add('flex');
    titleEl.focus();
  };
  window.__cfCloseAddFormula = () => {
    editingFormulaId = null;
    const box = document.getElementById('d1AddFormulaBox');
    if (box) { box.classList.add('hidden'); box.classList.remove('flex'); }
  };
  window.__cfSaveFormula = () => {
    const title = (document.getElementById('d1NewFormulaTitle')?.value || '').trim();
    const group = (document.getElementById('d1NewFormulaGroup')?.value || 'Kustom').trim();
    const sql = (document.getElementById('d1NewFormulaSql')?.value || '').trim();
    if (!title || !sql) return Q.notify('Judul dan query SQL wajib diisi.', 'warning');

    const list = loadCustomFormulas();
    if (editingFormulaId) {
      const idx = list.findIndex(f => f.id === editingFormulaId);
      if (idx >= 0) list[idx] = { ...list[idx], title, group, sql, updatedAt: new Date().toISOString() };
      Q.notify('Formula berhasil diperbarui!', 'success');
    } else {
      list.unshift({ id: `custom_${Date.now()}`, group, title, sql, isCustom: true, createdAt: new Date().toISOString() });
      Q.notify('Formula baru berhasil ditambahkan!', 'success');
    }
    saveCustomFormulas(list);
    window.__cfCloseAddFormula();
    renderFormulaList();
  };
  window.__cfDeleteFormula = (id) => {
    if (!confirm('Hapus formula kustom ini?')) return;
    saveCustomFormulas(loadCustomFormulas().filter(f => f.id !== id));
    renderFormulaList();
    Q.notify('Formula kustom dihapus.', 'info');
  };
  window.__cfUseFormula = (id) => {
    const found = getAllFormulas().find(f => f.id === id);
    if (!found) return;
    cfSql = found.sql;
    const ta = document.getElementById('cfSqlTextarea');
    if (ta) { ta.value = found.sql; ta.focus(); }
    window.__cfCloseFormulaModal();
    Q.notify(`Formula "${found.title}" siap dijalankan.`, 'success');
  };
  window.__cfCopyFormula = async (id) => {
    const found = getAllFormulas().find(f => f.id === id);
    if (!found) return;
    try {
      await navigator.clipboard.writeText(found.sql);
      Q.notify('SQL berhasil disalin ke clipboard.', 'success');
    } catch (_) {
      Q.notify('Gagal menyalin otomatis. Silakan pakai tombol "Pakai".', 'warning');
    }
  };
  window.__cfExportFormulas = () => {
    const blob = new Blob([JSON.stringify(loadCustomFormulas(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qmaps_d1_formulas_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  window.__cfImportFormulas = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result || '[]'));
        if (!Array.isArray(imported)) throw new Error('Format JSON harus berupa array.');
        const valid = imported.filter(x => x && x.title && x.sql).map(x => ({
          id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          group: String(x.group || 'Kustom').trim(),
          title: String(x.title).trim(),
          sql: String(x.sql).trim(),
          isCustom: true
        }));
        saveCustomFormulas([...valid, ...loadCustomFormulas()]);
        renderFormulaList();
        Q.notify(`Berhasil mengimpor ${valid.length} formula.`, 'success');
      } catch (err) {
        Q.notify('Gagal import JSON: ' + err.message, 'error');
      } finally {
        event.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Worker.js Editor Handlers
  window.__wkLoadGh = wkLoadFromGithub;
  window.__wkLoadCf = wkLoadFromCf;
  window.__wkDeploy = wkDeployToGithub;
  window.__wkVisit = () => window.open(wkPreviewUrl || cfCfg.workerUrl, '_blank', 'noopener,noreferrer');
  window.__wkSetRightTab = (t) => { wkRightTab = t; Q.renderContent(); };
  window.__wkSetPreviewUrl = (u) => { wkPreviewUrl = String(u || '').trim(); };
  window.__wkReloadPreview = () => {
    const f = document.getElementById('wkPreviewFrame');
    if (f) { f.src = wkPreviewUrl; addWkLog(`GET ${wkPreviewUrl}`); }
  };
  window.__wkClearLogs = () => { wkLogs = []; const b = document.getElementById('wkConsoleBody'); if (b) b.innerHTML = renderWkLogsHtml(); };
  window.__wkEditBuf = (v) => {
    wkCode = v;
    const count = String(v || '').split('\n').length;
    const ln = document.getElementById('wkLineNums');
    if (ln) ln.innerHTML = Array.from({ length: Math.max(1, count) }, (_, i) => i + 1).join('<br>');
    const lbl = document.getElementById('wkLineCountLbl');
    if (lbl) lbl.textContent = `Ln ${count} • ${Q.formatBytes(v.length)}`;
  };
})();