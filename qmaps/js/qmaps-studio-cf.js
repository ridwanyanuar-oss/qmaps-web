// QMAPS MASTER STUDIO — CLOUDFLARE (D1 + R2 + FORMULA + CACHE)
// File: qmaps/js/qmaps-studio-cf.js
(function () {
  window.__QMS_CF_READY__ = true;
  const Q = window.QMS || (window.QMS = {});
  const CF_CFG_KEY = 'qmaps_studio_cf_cfg_v1', FORMULA_KEY = 'qmaps_d1_sql_formulas_v2', R2_BUCKET = 'qmaps-sales-archive';
  let cfCfg = Q.loadJson(CF_CFG_KEY, { accountId: '', zoneId: '', dbId: '', token: '', proxyUrl: '' });
  let cfSql = "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;", cfResult = null, cfStatusMsg = 'Masukkan kredensial Cloudflare di tab CF Config.', cfLoading = false, cfTableCounts = {}, cfTableSizes = {};
  let activeFormulaGroup = 'ALL', editingFormulaId = null;
  let r2Files = [], r2CutoffYm = '', r2Loading = false, r2Search = '', r2Status = 'Klik Refresh untuk memuat isi bucket qmaps-sales-archive.', r2Path = 'archives/sales_detail/', r2LoadedKey = '';

  const CF_SOURCES = { customers: 'Cloudflare D1 • /api/customers & /api/sync/customers', program_detail: 'Cloudflare D1 • /api/program_detail & /api/sync/program_detail', product_detail: 'Cloudflare D1 • /api/product_detail', sales_detail: 'Cloudflare D1 • /api/sales-detail (bulan berjalan)', sales_l3m_summary: 'Cloudflare D1 • /api/sales_detail/l3m_summary (from R2)', cm_ec: 'Cloudflare D1 • /api/cm_ec (bulan berjalan, arsip di R2)', org_users: 'Cloudflare D1 • /api/org-structure & /api/login', org_settings: 'Cloudflare D1 • /api/org-structure/permissions', studio_config: 'Cloudflare D1 • /api/studio-config', _cf_KV: 'Cloudflare Internal / KV Metadata' };
  const CF_CATS = { customers: { label: 'Master Data', cls: 'bg-sky-100 text-sky-800 border-sky-200' }, product_detail: { label: 'Master Produk', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' }, program_detail: { label: 'Transaksi / Program', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' }, sales_detail: { label: 'Transaksi / Sales', cls: 'bg-teal-100 text-teal-800 border-teal-200' }, sales_l3m_summary: { label: 'Summary / L3M', cls: 'bg-cyan-100 text-cyan-800 border-cyan-200' }, cm_ec: { label: 'Report / CM EC', cls: 'bg-teal-100 text-teal-800 border-teal-200' }, org_users: { label: 'User & Auth', cls: 'bg-amber-100 text-amber-800 border-amber-200' }, org_settings: { label: 'Config / Akses', cls: 'bg-purple-100 text-purple-800 border-purple-200' }, studio_config: { label: 'Config / Studio', cls: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200' }, _cf_KV: { label: 'Sistem / Metadata', cls: 'bg-slate-200 text-slate-700 border-slate-300' } };
  const CF_RELS = { customers: 'Q-Maps Map Outlet, Check-in, Callsheet 81 Kolom, Bulk Update', product_detail: 'Product Mnt., Mapping Brand, Sales Detail View (FACTORY / FAM)', program_detail: 'Report MNT. > Program Detail View ([SMSRA003M1])', sales_detail: 'Report MNT. > Sales Detail View (bulan berjalan, closing di R2)', sales_l3m_summary: 'Cache agregat L3M yang dihitung dari file arsip R2', cm_ec: 'Report MNT. > CM/EC Report View (bulan berjalan, closing di R2)', org_users: 'Login, Face Descriptor, GPS Tracking SR, Org Chart & Tabel User', org_settings: 'Manajemen Hak Akses / Permissions Map per Jabatan & User', studio_config: 'Global State Q-Maps Master Studio (hanya NIK 20210005)', _cf_KV: 'Internal Cloudflare D1 (tidak direferensikan langsung oleh UI)' };
  const DEFAULT_FORMULAS = [
    { id: 'def_tables', group: 'Umum', title: 'Daftar Semua Tabel D1', sql: "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;" },
    { id: 'def_counts', group: 'Umum', title: 'Cek Jumlah Baris Semua Tabel Utama', sql: "SELECT 'customers' AS tabel, COUNT(*) AS total FROM customers UNION ALL SELECT 'program_detail', COUNT(*) FROM program_detail UNION ALL SELECT 'product_detail', COUNT(*) FROM product_detail UNION ALL SELECT 'sales_detail', COUNT(*) FROM sales_detail UNION ALL SELECT 'cm_ec', COUNT(*) FROM cm_ec UNION ALL SELECT 'sales_l3m_summary', COUNT(*) FROM sales_l3m_summary UNION ALL SELECT 'org_users', COUNT(*) FROM org_users UNION ALL SELECT 'org_settings', COUNT(*) FROM org_settings UNION ALL SELECT 'studio_config', COUNT(*) FROM studio_config;" },
    { id: 'def_sales_ym', group: 'sales_detail', title: 'Cek Jumlah Baris sales_detail per Bulan', sql: 'SELECT sales_ym, COUNT(*) AS total_baris FROM sales_detail GROUP BY sales_ym ORDER BY sales_ym DESC;' },
    { id: 'def_cm_ec_ym', group: 'cm_ec', title: 'Cek Jumlah Baris cm_ec per Bulan', sql: 'SELECT sales_ym, COUNT(*) AS total_baris FROM cm_ec GROUP BY sales_ym ORDER BY sales_ym DESC;' },
    { id: 'def_prog_schema', group: 'program_detail', title: 'Cek Struktur Kolom program_detail', sql: 'PRAGMA table_info(program_detail);' },
    { id: 'def_prog_recent', group: 'program_detail', title: 'Lihat 50 Data Terbaru program_detail', sql: "SELECT uniq_id, tanggal, amo, wh, reg, salesman, program, reward, cust_id, cust_name FROM program_detail WHERE uniq_id != '__META_HEADERS__' ORDER BY tanggal DESC LIMIT 50;" },
    { id: 'def_prog_check_nyasar', group: 'program_detail', title: 'Cek Data Nyasar (Kode 910512)', sql: "SELECT COUNT(*) AS total_nyasar FROM program_detail WHERE uniq_id != '__META_HEADERS__' AND json_extract(raw_json, '$[1]') = '910512';" },
    { id: 'def_prog_check_format', group: 'program_detail', title: 'Cek Format Tanggal Tidak Valid (Tanpa /)', sql: "SELECT json_extract(raw_json, '$[1]') AS col_tanggal, COUNT(*) AS jumlah FROM program_detail WHERE uniq_id != '__META_HEADERS__' AND json_extract(raw_json, '$[1]') NOT LIKE '%/%' GROUP BY col_tanggal ORDER BY jumlah DESC LIMIT 20;" },
    { id: 'def_prog_del_910512', group: 'program_detail', title: 'Hapus Data Nyasar (Kode 910512)', sql: "DELETE FROM program_detail WHERE uniq_id != '__META_HEADERS__' AND json_extract(raw_json, '$[1]') = '910512';" },
    { id: 'def_prog_rekap_wh', group: 'program_detail', title: 'Rekap Baris program_detail per WH & Program', sql: "SELECT wh, program, COUNT(*) AS total_row FROM program_detail WHERE uniq_id != '__META_HEADERS__' GROUP BY wh, program ORDER BY wh ASC, total_row DESC;" },
    { id: 'def_prod_all', group: 'product_detail', title: 'Lihat Semua Produk (product_detail)', sql: 'SELECT prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus FROM product_detail ORDER BY rowid ASC;' },
    { id: 'def_prod_by_fac', group: 'product_detail', title: 'Rekap Jumlah SKU per FACTORY & FAM', sql: 'SELECT factory, fam, COUNT(*) AS total_sku FROM product_detail GROUP BY factory, fam ORDER BY factory ASC, total_sku DESC;' },
    { id: 'def_cust_by_wh', group: 'customers', title: 'Rekap Jumlah Outlet per WH', sql: "SELECT wh, COUNT(*) AS total_outlet FROM customers WHERE id != '__META_HEADERS__' GROUP BY wh ORDER BY total_outlet DESC;" },
    { id: 'def_cust_status', group: 'customers', title: 'Rekap Outlet berdasarkan Outlet Status', sql: "SELECT outlet_status, COUNT(*) AS total FROM customers WHERE id != '__META_HEADERS__' GROUP BY outlet_status ORDER BY total DESC;" },
    { id: 'def_org_pos', group: 'org_users', title: 'Rekap User per Position', sql: 'SELECT position, COUNT(*) AS total_user FROM org_users GROUP BY position ORDER BY total_user DESC;' },
    { id: 'def_org_all', group: 'org_users', title: 'Lihat Daftar User & Login Terakhir', sql: 'SELECT nik, name, position, amo, wh, region, login_date, login_location FROM org_users ORDER BY wh ASC, position ASC, nik ASC;' },
    { id: 'def_settings_view', group: 'Config', title: 'Lihat Isi org_settings', sql: 'SELECT key, updated_at, LENGTH(value) AS ukuran_byte FROM org_settings;' },
    { id: 'def_studio_view', group: 'Config', title: 'Lihat Isi studio_config', sql: 'SELECT config_key, updated_by, updated_at, LENGTH(config_json) AS ukuran_byte FROM studio_config;' }
  ];

  const loadCustomFormulas = () => { try { const p = JSON.parse(localStorage.getItem(FORMULA_KEY) || '[]'); return Array.isArray(p) ? p : []; } catch (_) { return []; } };
  const saveCustomFormulas = (l) => localStorage.setItem(FORMULA_KEY, JSON.stringify(l));
  const getAllFormulas = () => [...loadCustomFormulas(), ...DEFAULT_FORMULAS];
  const fmtBytes = (b) => b == null || isNaN(+b) ? '—' : (typeof Q.formatBytes === 'function' ? Q.formatBytes(+b) : (+b < 1024 ? `${+b} B` : (+b < 1048576 ? `${(+b / 1024).toFixed(1)} KB` : `${(+b / 1048576).toFixed(2)} MB`)));
  const cfApiUrl = (p) => { const base = (cfCfg.proxyUrl || '').trim(); return base ? `${base.replace(/\/+$/, '')}${p}` : `https://api.cloudflare.com/client/v4${p}`; };
  const r2Key = () => r2Path.includes('cm_ec') ? 'cm_ec' : 'sales_detail';

  async function cfFetch(apiPath, method = 'GET', bodyObj = null, rawHeaders = null) {
    const headers = rawHeaders || { 'Content-Type': 'application/json' };
    if (cfCfg.token) headers.Authorization = `Bearer ${cfCfg.token.trim()}`;
    const res = await fetch(cfApiUrl(apiPath), { method, headers, body: bodyObj === null ? undefined : (typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj)) });
    const raw = await res.text(); let json = {};
    try { json = raw ? JSON.parse(raw) : {}; } catch (_) { if (!res.ok) throw new Error(`HTTP ${res.status}: ${raw.slice(0, 120) || 'body kosong'}`); return { success: true, rawText: raw }; }
    if (!res.ok || json.success === false) throw new Error(json.errors?.[0]?.message || json.error || `HTTP ${res.status}`);
    return json;
  }
  Q.getCfCfg = () => cfCfg;
  Q.cfFetch = cfFetch;

  async function cfFetchMeta(names) {
    if (!cfCfg.accountId || !cfCfg.dbId || !names?.length) return;
    const bp = `/accounts/${encodeURIComponent(cfCfg.accountId)}/d1/database/${encodeURIComponent(cfCfg.dbId)}/query`;
    await Promise.allSettled(names.map(async (name) => {
      const safe = String(name).replace(/"/g, '""');
      const cnt = (await cfFetch(bp, 'POST', { sql: `SELECT COUNT(*) AS cnt FROM "${safe}";` })).result?.[0]?.results?.[0]?.cnt;
      if (cnt !== undefined) cfTableCounts[name] = +cnt;
      try {
        const cols = (await cfFetch(bp, 'POST', { sql: `PRAGMA table_info("${safe}");` })).result?.[0]?.results || [];
        if (cols.length) {
          const sum = cols.map(c => `COALESCE(LENGTH(CAST("${String(c.name).replace(/"/g, '""')}" AS TEXT)), 0)`).join(' + ');
          const bytes = (await cfFetch(bp, 'POST', { sql: `SELECT COALESCE(SUM(${sum}), 0) AS total_bytes FROM "${safe}";` })).result?.[0]?.results?.[0]?.total_bytes;
          if (bytes !== undefined) cfTableSizes[name] = +bytes;
        } else cfTableSizes[name] = null;
      } catch (_) { cfTableSizes[name] = null; }
    }));
    Q.renderContent();
  }

  async function cfRunD1Query() {
    const ta = document.getElementById('cfSqlTextarea'); if (ta) cfSql = ta.value;
    if (!cfCfg.accountId || !cfCfg.dbId) { Q.notify('Isi Account ID & D1 Database ID di tab CF Config.', 'warning'); Q.setSubTab('settings'); return Q.renderAll(); }
    cfLoading = true; cfStatusMsg = 'Menjalankan query D1...'; Q.renderContent();
    try {
      const data = await cfFetch(`/accounts/${encodeURIComponent(cfCfg.accountId)}/d1/database/${encodeURIComponent(cfCfg.dbId)}/query`, 'POST', { sql: cfSql });
      cfResult = data.result?.[0]?.results || []; cfStatusMsg = `✓ Query sukses: ${cfResult.length} baris dikembalikan.`; Q.notify(cfStatusMsg, 'success');
      if (/sqlite_master/i.test(cfSql) && cfResult.length && 'name' in cfResult[0]) cfFetchMeta(cfResult.map(r => r.name).filter(Boolean));
    } catch (e) { cfResult = null; cfStatusMsg = `✕ Error D1: ${e.message}`; Q.notify('Gagal menjalankan query D1.', 'error'); }
    finally { cfLoading = false; Q.renderContent(); }
  }

  async function cfPurgeCache() {
    if (!cfCfg.zoneId) { Q.notify('Isi Zone ID di tab CF Config.', 'warning'); Q.setSubTab('settings'); return Q.renderAll(); }
    if (!confirm('Purge semua cache Cloudflare untuk zone ini?')) return;
    cfLoading = true; cfStatusMsg = 'Membersihkan cache Cloudflare...'; Q.renderContent();
    try { await cfFetch(`/zones/${encodeURIComponent(cfCfg.zoneId)}/purge_cache`, 'POST', { purge_everything: true }); cfStatusMsg = '✓ Cache Cloudflare berhasil dibersihkan.'; Q.notify(cfStatusMsg, 'success'); }
    catch (e) { cfStatusMsg = `✕ Gagal purge cache: ${e.message}`; Q.notify(cfStatusMsg, 'error'); }
    finally { cfLoading = false; Q.renderContent(); }
  }

  async function r2LoadArchives() {
    const k = r2Key(); r2LoadedKey = k; r2Loading = true; r2Status = `Memuat arsip ${k}...`; Q.renderContent();
    try {
      const res = await fetch(`/api/${k}/archives?_t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json(); if (!res.ok || !data.ok) throw new Error(data.message || `HTTP ${res.status}`);
      r2Files = Array.isArray(data.files) ? data.files : []; r2CutoffYm = data.cutoffYm || '';
      r2Status = `✓ ${r2Files.length} file arsip ${k} ditemukan di ${R2_BUCKET}`;
    } catch (e) { r2Files = []; r2Status = `✕ Gagal memuat R2 (${k}): ${e.message}`; Q.notify(e.message, 'error'); }
    finally { r2Loading = false; Q.renderContent(); }
  }

  async function r2ArchiveClosed() {
    const k = r2Key();
    if (!confirm(`Pindahkan bulan closing ${k} (< bulan berjalan) dari D1 ke R2 lalu hapus dari D1?`)) return;
    r2Loading = true; r2Status = `Mengarsipkan bulan closing ${k} ke R2...`; Q.renderContent();
    try {
      const body = k === 'cm_ec' ? { keep_months: 1, delete_after_archive: true } : { all_closed: true, keep_months: 1, delete_after_archive: true };
      const res = await fetch(`/api/${k}/archive`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer QMAPS_SYNC_2027' }, body: JSON.stringify(body) });
      const data = await res.json(); if (!res.ok || !data.ok) throw new Error(data.message || data.skipped || `HTTP ${res.status}`);
      Q.notify(`Arsip ${k} selesai.`, 'success'); await r2LoadArchives();
    } catch (e) { r2Status = `✕ Gagal arsip (${k}): ${e.message}`; Q.notify(e.message, 'error'); r2Loading = false; Q.renderContent(); }
  }

  async function r2RebuildL3m() {
    r2Loading = true; r2Status = 'Rebuild L3M Summary dari R2...'; Q.renderContent();
    try {
      const res = await fetch('/api/sales_detail/rebuild_l3m_summary', { method: 'POST', headers: { Authorization: 'Bearer QMAPS_SYNC_2027' } });
      const data = await res.json(); if (!res.ok || !data.ok) throw new Error(data.message || `HTTP ${res.status}`);
      r2Status = `✓ L3M rebuilt (${data.windowLabel || '-'}) • ${data.cachedRows || 0} customer`; Q.notify(r2Status, 'success');
    } catch (e) { r2Status = `✕ Gagal rebuild L3M: ${e.message}`; Q.notify(e.message, 'error'); }
    finally { r2Loading = false; Q.renderContent(); }
  }

  function renderR2Panel(el) {
    const esc = Q.esc, k = r2Key(), totalBytes = r2Files.reduce((a, f) => a + (Number(f.sizeBytes) || 0), 0), q = r2Search.trim().toLowerCase();
    const filtered = r2Files.filter(f => !q || String(f.ym || f.key || '').toLowerCase().includes(q));
    const crumbs = ['R2', R2_BUCKET, ...r2Path.split('/').filter(Boolean)];
    const folderRow = (name, next) => `<tr class="hover:bg-slate-50 cursor-pointer" onclick="window.__r2Nav('${next}')"><td class="p-2.5 border-b border-slate-200 font-bold text-[#0969da]">📁 ${name}</td><td class="p-2.5 border-b border-slate-200">Folder</td><td class="p-2.5 border-b border-slate-200">—</td><td class="p-2.5 border-b border-slate-200 text-right">—</td><td class="p-2.5 border-b border-slate-200">—</td><td class="p-2.5 border-b border-slate-200"></td></tr>`;
    const rowsHtml = r2Path === '' ? folderRow('archives/', 'archives/') : r2Path === 'archives/' ? `${folderRow('sales_detail/', 'archives/sales_detail/')}${folderRow('cm_ec/', 'archives/cm_ec/')}` :
      (filtered.length ? filtered.map(f => `<tr class="hover:bg-[#e8f0fe]/50"><td class="p-2 border-b border-slate-200 font-mono font-bold text-[#0969da] whitespace-nowrap">${esc(f.ym)}.json</td><td class="p-2 border-b border-slate-200 text-slate-600">application/json</td><td class="p-2 border-b border-slate-200 text-slate-600">Standard</td><td class="p-2 border-b border-slate-200 text-right font-mono whitespace-nowrap">${esc(fmtBytes(f.sizeBytes))}</td><td class="p-2 border-b border-slate-200 text-slate-500 whitespace-nowrap">${esc(f.uploadedAt ? new Date(f.uploadedAt).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) : '—')}</td><td class="p-2 border-b border-slate-200 text-right whitespace-nowrap"><a href="/api/${k}/archive/${encodeURIComponent(f.ym)}" target="_blank" rel="noopener" class="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[#0969da] text-[10.5px] font-bold">Lihat ↗</a></td></tr>`).join('') : `<tr><td colspan="6" class="py-8 text-center text-slate-400">${r2Loading ? 'Memuat...' : 'Belum ada file arsip — klik Refresh.'}</td></tr>`);
    const dsBtn = (name) => `<button type="button" onclick="window.__r2Nav('archives/${name}/')" class="px-2.5 py-1 rounded text-[11px] font-bold border cursor-pointer ${r2Path === `archives/${name}/` ? 'bg-[#1a73e8] text-white border-[#1a73e8]' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'}">${name}</button>`;

    el.innerHTML = `<div class="flex flex-col gap-3 text-[12px]" style="height: calc(100vh - 146px); min-height: 480px;">
      <div class="p-2.5 rounded bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0"><div class="flex items-center gap-1.5 font-mono text-[11px] flex-wrap">${crumbs.map((c, i) => `${i ? '<span class="text-slate-400">&gt;</span>' : ''}<button type="button" onclick="window.__r2Nav('${i <= 1 ? '' : (i === 2 ? 'archives/' : `archives/${k}/`)}')" class="hover:underline font-bold ${i === crumbs.length - 1 ? 'text-slate-900' : 'text-[#0969da]'} cursor-pointer">${esc(c)}</button>`).join('')}</div><span class="text-[10.5px] font-mono text-slate-500">${esc(r2Status)} ${r2Loading ? '<span class="inline-block w-3 h-3 rounded-full border-2 border-sky-600 border-t-transparent animate-spin align-middle ml-1"></span>' : ''}</span></div>
      <div class="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
        <div class="flex-1 flex flex-col gap-2 min-w-0 min-h-0">
          <div class="flex flex-wrap items-center gap-2 shrink-0">${dsBtn('sales_detail')}${dsBtn('cm_ec')}<input type="text" value="${esc(r2Search)}" oninput="window.__r2Search(this.value)" placeholder="Cari bulan (mis. 2026-09)..." class="flex-1 min-w-[160px] px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[11px] focus:outline-none focus:border-[#0969da]" /><button type="button" onclick="window.__r2Refresh()" ${r2Loading ? 'disabled' : ''} class="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded text-[11px] font-bold cursor-pointer">⟳ Refresh</button><button type="button" onclick="window.__r2ArchiveClosed()" ${r2Loading ? 'disabled' : ''} class="px-3 py-1.5 bg-[#0051c3] hover:bg-[#003e96] text-white rounded text-[11px] font-bold cursor-pointer">Arsipkan Bulan Closing → R2</button>${k === 'sales_detail' ? `<button type="button" onclick="window.__r2RebuildL3m()" ${r2Loading ? 'disabled' : ''} class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold cursor-pointer">Rebuild L3M</button>` : ''}</div>
          <div class="flex-1 min-h-[240px] overflow-auto border border-slate-200 rounded bg-white"><table class="w-full border-collapse text-[11px]"><thead class="bg-[#f6f8fa] sticky top-0 z-10 text-slate-700 font-bold border-b border-slate-200"><tr><th class="p-2 text-left">Objects</th><th class="p-2 text-left">Type</th><th class="p-2 text-left">Storage Class</th><th class="p-2 text-right">Size</th><th class="p-2 text-left">Modified (WITA)</th><th class="p-2 text-right">Aksi</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
        </div>
        <div class="w-full lg:w-64 shrink-0 space-y-2.5 overflow-y-auto">
          <div class="bg-white border border-slate-200 rounded p-3 space-y-2 text-[11px]"><div class="font-extrabold text-slate-800 border-b border-slate-100 pb-1">Configuration</div><div class="flex justify-between"><span class="text-slate-500">Bucket</span><span class="font-mono font-bold">${R2_BUCKET}</span></div><div class="flex justify-between"><span class="text-slate-500">Folder</span><span class="font-mono font-bold text-[#0969da]">${k}</span></div><div class="flex justify-between"><span class="text-slate-500">Storage Class</span><span class="font-semibold">Standard</span></div><div class="flex justify-between"><span class="text-slate-500">Public Access</span><span class="font-semibold text-slate-700">Disabled</span></div></div>
          <div class="bg-white border border-slate-200 rounded p-3 space-y-2 text-[11px]"><div class="font-extrabold text-slate-800 border-b border-slate-100 pb-1">Usage</div><div class="flex justify-between"><span class="text-slate-500">Total Objects</span><span class="font-mono font-bold">${r2Files.length}</span></div><div class="flex justify-between"><span class="text-slate-500">Total Size</span><span class="font-mono font-bold">${esc(fmtBytes(totalBytes))}</span></div><div class="flex justify-between"><span class="text-slate-500">Cutoff D1</span><span class="font-mono font-bold text-[#0051c3]">${esc(r2CutoffYm || '—')}</span></div></div>
        </div>
      </div>
    </div>`;
  }

  function ensureFormulaModal() {
    if (document.getElementById('d1FormulaModal')) return;
    const m = document.createElement('div'); m.id = 'd1FormulaModal';
    m.className = 'hidden fixed inset-0 z-[220] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4';
    m.onclick = () => window.__cfCloseFormulaModal();
    m.innerHTML = `<div onclick="event.stopPropagation()" class="w-full max-w-4xl max-h-[88vh] bg-white border border-slate-300 rounded-md shadow-2xl flex flex-col overflow-hidden text-[12px]">
      <div class="px-4 py-2.5 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-2 shrink-0"><div class="font-extrabold flex items-center gap-2"><span>⚡</span><span>Kumpulan Formula SQL Cloudflare D1</span><span id="d1FormulaCountBadge" class="px-2 py-0.5 text-[10px] rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">0</span></div><div class="flex items-center gap-1.5"><button type="button" onclick="window.__cfExportFormulas()" class="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-bold rounded cursor-pointer">Export JSON</button><label class="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-bold rounded cursor-pointer">Import JSON<input type="file" accept="application/json" onchange="window.__cfImportFormulas(event)" class="hidden" /></label><button type="button" onclick="window.__cfCloseFormulaModal()" class="w-6 h-6 rounded bg-white/10 hover:bg-rose-500 text-white font-bold cursor-pointer">✕</button></div></div>
      <div class="p-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 shrink-0"><div class="flex flex-wrap gap-2"><input type="text" id="d1FormulaSearch" oninput="window.__cfRenderFormulaList()" placeholder="Cari judul, kategori, atau isi SQL..." class="flex-1 min-w-[180px] px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[11px] focus:outline-none focus:border-blue-500" /><button type="button" onclick="window.__cfOpenAddFormula()" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[11px] cursor-pointer">+ Simpan Formula Baru</button></div><div id="d1FormulaGroupTabs" class="flex flex-wrap gap-1.5"></div><div id="d1AddFormulaBox" class="hidden p-2.5 bg-white border border-emerald-300 rounded flex-col gap-2"><div class="text-[11px] font-extrabold text-emerald-800" id="d1FormBoxTitle">Tambah Formula SQL Baru</div><div class="grid grid-cols-1 md:grid-cols-3 gap-2"><input type="text" id="d1NewFormulaTitle" placeholder="Judul formula..." class="md:col-span-2 px-2 py-1 border border-slate-300 rounded text-[11px]" /><input type="text" id="d1NewFormulaGroup" placeholder="Kategori (mis: program_detail)" class="px-2 py-1 border border-slate-300 rounded text-[11px]" /></div><textarea id="d1NewFormulaSql" rows="4" placeholder="Tempel query SQL di sini..." class="w-full p-2 bg-[#0F172A] text-emerald-300 font-mono text-[11px] rounded"></textarea><div class="flex justify-end gap-2"><button type="button" onclick="window.__cfCloseAddFormula()" class="px-2.5 py-1 bg-slate-200 text-slate-700 rounded text-[11px] font-bold cursor-pointer">Batal</button><button type="button" onclick="window.__cfSaveFormula()" class="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold cursor-pointer">Simpan Formula</button></div></div></div>
      <div id="d1FormulaList" class="flex-1 overflow-y-auto p-3 space-y-2 bg-white"></div>
    </div>`;
    document.body.appendChild(m);
  }

  function renderFormulaList() {
    const esc = Q.esc, listEl = document.getElementById('d1FormulaList'), tabsEl = document.getElementById('d1FormulaGroupTabs'), badgeEl = document.getElementById('d1FormulaCountBadge');
    if (!listEl) return;
    const all = getAllFormulas(); if (badgeEl) badgeEl.textContent = `${all.length} formula`;
    const groups = ['ALL', ...new Set(all.map(f => f.group))]; if (!groups.includes(activeFormulaGroup)) activeFormulaGroup = 'ALL';
    if (tabsEl) tabsEl.innerHTML = groups.map(g => `<button type="button" data-group="${esc(g)}" onclick="window.__cfSetFormulaGroup(this.dataset.group)" class="px-2 py-0.5 text-[10.5px] font-bold border rounded cursor-pointer ${g === activeFormulaGroup ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]' : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50'}">${esc(g)}</button>`).join('');
    const q = (document.getElementById('d1FormulaSearch')?.value || '').trim().toLowerCase();
    const fil = all.filter(f => (activeFormulaGroup === 'ALL' || f.group === activeFormulaGroup) && (!q || f.title.toLowerCase().includes(q) || f.group.toLowerCase().includes(q) || f.sql.toLowerCase().includes(q)));
    listEl.innerHTML = fil.length ? fil.map(f => `<div class="p-2.5 border border-slate-200 rounded bg-slate-50/60 flex flex-col gap-1.5"><div class="flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2 min-w-0"><span class="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-800 shrink-0">${esc(f.group)}</span><span class="font-bold text-slate-800 truncate">${esc(f.title)}</span>${f.isCustom ? '<span class="px-1.5 py-0.5 text-[9.5px] font-bold rounded bg-emerald-100 text-emerald-700">Kustom</span>' : ''}</div><div class="flex items-center gap-1 shrink-0"><button type="button" data-id="${esc(f.id)}" onclick="window.__cfUseFormula(this.dataset.id)" class="px-2.5 py-1 bg-[#0F766E] hover:bg-teal-800 text-white text-[10px] font-bold rounded cursor-pointer">Pakai</button><button type="button" data-id="${esc(f.id)}" onclick="window.__cfCopyFormula(this.dataset.id)" class="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-bold rounded cursor-pointer">Salin</button>${f.isCustom ? `<button type="button" data-id="${esc(f.id)}" onclick="window.__cfOpenAddFormula(this.dataset.id)" class="px-2 py-1 bg-amber-100 hover:bg-amber-500 hover:text-white text-amber-800 text-[10px] font-bold rounded cursor-pointer">Edit</button><button type="button" data-id="${esc(f.id)}" onclick="window.__cfDeleteFormula(this.dataset.id)" class="px-2 py-1 bg-rose-100 hover:bg-rose-600 hover:text-white text-rose-700 text-[10px] font-bold rounded cursor-pointer">Hapus</button>` : ''}</div></div><pre class="p-2 bg-[#0F172A] text-emerald-300 font-mono text-[10.5px] rounded overflow-x-auto whitespace-pre-wrap">${esc(f.sql)}</pre></div>`).join('') : '<div class="py-8 text-center text-slate-400">Tidak ada formula yang cocok.</div>';
  }

  Q.renderCloudflarePanel = function (el, subTab) {
    const esc = Q.esc;
    if (subTab === 'r2') { if (r2LoadedKey !== r2Key() && !r2Loading && (r2Path === 'archives/sales_detail/' || r2Path === 'archives/cm_ec/')) r2LoadArchives(); return renderR2Panel(el); }
    if (subTab === 'settings') {
      el.innerHTML = `<div class="max-w-xl space-y-3 text-[12px]"><h3 class="text-sm font-bold text-slate-800">Cloudflare API Configuration</h3><div class="grid grid-cols-2 gap-3"><div><label class="block font-semibold mb-1">Account ID</label><input id="cfAccInp" type="text" value="${esc(cfCfg.accountId)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div><div><label class="block font-semibold mb-1">Zone ID</label><input id="cfZoneInp" type="text" value="${esc(cfCfg.zoneId)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div></div><div class="grid grid-cols-2 gap-3"><div><label class="block font-semibold mb-1">D1 Database ID</label><input id="cfDbInp" type="text" value="${esc(cfCfg.dbId)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div><div><label class="block font-semibold mb-1">API Token</label><input id="cfTokInp" type="password" value="${esc(cfCfg.token)}" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div></div><div><label class="block font-semibold mb-1">Optional CORS Proxy Base URL</label><input id="cfProxyInp" type="text" value="${esc(cfCfg.proxyUrl)}" placeholder="mis. https://ktng.asia/api/cf-proxy" class="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" /></div><div class="flex gap-2 pt-2"><button type="button" onclick="window.__cfSaveCfg()" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">Save CF Config</button><button type="button" onclick="window.__cfClearCfg()" class="px-4 py-2 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer">Clear Token</button></div></div>`;
      return;
    }
    if (subTab === 'cache') { el.innerHTML = `<div class="max-w-xl space-y-3 text-[12px]"><div class="p-3 rounded bg-slate-50 border border-slate-200 font-mono text-[11px]">${esc(cfStatusMsg)}</div><button type="button" onclick="window.__cfPurgeCache()" class="px-4 py-2 rounded bg-amber-600 text-white font-bold cursor-pointer">🧹 Purge Everything</button></div>`; return; }

    const cols = Array.isArray(cfResult) && cfResult.length ? Object.keys(cfResult[0]) : [];
    const isTblList = cols.length === 1 && cols[0] === 'name' && /sqlite_master/i.test(cfSql);
    const tblName = (!isTblList && cfSql.match(/FROM\s+["'`]?([A-Za-z0-9_]+)["'`]?/i)?.[1]) || '';
    const tblTotal = tblName && cfTableCounts[tblName] !== undefined ? cfTableCounts[tblName].toLocaleString('id-ID') : null;
    const tblSize = tblName && cfTableSizes[tblName] != null ? fmtBytes(cfTableSizes[tblName]) : null;

    el.innerHTML = `<div class="flex flex-col gap-3 text-[12px]" style="height: calc(100vh - 146px); min-height: 480px;">
      <div class="p-2.5 rounded bg-slate-50 border border-slate-200 font-mono text-[11px] shrink-0">${esc(cfStatusMsg)} ${cfLoading ? '<span class="inline-block w-3 h-3 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin align-middle ml-1"></span>' : ''}</div>
      <textarea id="cfSqlTextarea" rows="4" oninput="window.__cfSyncSql(this.value)" class="w-full p-3 rounded border border-slate-300 bg-[#0f172a] text-emerald-300 font-mono text-[12px] shrink-0">${esc(cfSql)}</textarea>
      <div class="flex flex-wrap items-center gap-2 shrink-0"><button type="button" onclick="window.__cfRunSql()" class="px-4 py-1.5 rounded bg-emerald-600 text-white font-bold cursor-pointer">▶ Run D1 SQL</button><button type="button" onclick="window.__cfListTables()" class="px-3 py-1.5 rounded bg-slate-100 border border-slate-300 font-bold cursor-pointer">List Tables</button><button type="button" id="d1FormulaBtn" onclick="window.__cfOpenFormulaModal()" class="px-3 py-1.5 rounded bg-white hover:bg-blue-50 text-[#1E3A5F] border border-blue-400 font-bold cursor-pointer">⚡ Formula SQL</button>${isTblList ? '<span class="text-[11px] text-slate-500">Klik nama tabel untuk melihat isinya (LIMIT 50).</span>' : ''}</div>
      ${tblName && cols.length ? `<div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#e8f0fe] border border-[#c6dafc] rounded text-[11.5px] shrink-0"><div class="flex items-center gap-2"><span class="font-bold text-slate-800">Tabel: <code class="text-[#1a73e8]">${esc(tblName)}</code></span><span class="px-2 py-0.5 rounded-full bg-[#1a73e8] text-white text-[10px] font-bold">Total: ${tblTotal ?? cfResult.length} baris</span>${tblSize ? `<span class="px-2 py-0.5 rounded-full bg-slate-700 text-white text-[10px] font-bold">Est: ${esc(tblSize)}</span>` : ''}</div><span class="text-[10.5px] font-mono text-slate-600">Source: ${esc(CF_SOURCES[tblName] || `Cloudflare D1 • DB ${String(cfCfg.dbId || '').slice(0, 8)}...`)}</span></div>` : ''}
      <div class="flex-1 min-h-[240px] overflow-auto border border-slate-200 rounded bg-white">${cols.length ? `<table class="w-full border-collapse text-[11px] font-mono"><thead><tr class="bg-slate-100 sticky top-0 z-10">${isTblList ? '<th class="p-2 border border-slate-200 text-left">name (Total Data)</th><th class="p-2 border border-slate-200 text-left">Kategori Data</th><th class="p-2 border border-slate-200 text-right">Ukuran (Est.)</th><th class="p-2 border border-slate-200 text-left">Relation dengan QMAPS</th><th class="p-2 border border-slate-200 text-left">Source Data / Endpoint</th>' : cols.map(c => `<th class="p-2 border border-slate-200 text-left">${esc(c)}</th>`).join('')}</tr></thead><tbody>${cfResult.map(r => { if (!isTblList) return `<tr>${cols.map(c => `<td class="p-2 border border-slate-200">${esc(r[c])}</td>`).join('')}</tr>`; const cat = CF_CATS[r.name] || { label: 'Lainnya', cls: 'bg-slate-100 text-slate-600 border-slate-200' }, sv = cfTableSizes[r.name]; return `<tr class="hover:bg-[#e8f0fe]/60"><td class="p-1.5 border border-slate-200 whitespace-nowrap"><button type="button" data-table="${esc(r.name)}" onclick="window.__cfOpenTable(this.dataset.table)" class="w-full text-left px-1.5 py-0.5 rounded text-[#1a73e8] hover:underline font-bold cursor-pointer flex items-center justify-between gap-2"><span class="flex items-center gap-2"><span>${esc(r.name)}</span><span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-bold">${cfTableCounts[r.name] !== undefined ? `${cfTableCounts[r.name].toLocaleString('id-ID')} rows` : 'menghitung...'}</span></span><span class="text-[10px] font-normal text-slate-400">Lihat isi →</span></button></td><td class="p-2 border border-slate-200 whitespace-nowrap"><span class="px-2 py-0.5 rounded border text-[10px] font-bold ${cat.cls}">${esc(cat.label)}</span></td><td class="p-2 border border-slate-200 text-right whitespace-nowrap text-[10.5px] font-semibold text-slate-700">${esc(sv === undefined ? 'menghitung...' : (sv === null ? '—' : fmtBytes(sv)))}</td><td class="p-2 border border-slate-200 text-[10.5px] font-sans text-slate-700">${esc(CF_RELS[r.name] || '—')}</td><td class="p-2 border border-slate-200 text-[10px] text-slate-500 whitespace-nowrap">${esc(CF_SOURCES[r.name] || `Cloudflare D1 • DB ${String(cfCfg.dbId || '').slice(0, 8)}...`)}</td></tr>`; }).join('')}</tbody></table>` : '<div class="p-4 text-xs text-slate-400">Belum ada hasil query.</div>'}</div>
    </div>`;
  };

  window.__cfSyncSql = (v) => { cfSql = v; };
  window.__cfSaveCfg = () => { cfCfg = { accountId: (document.getElementById('cfAccInp')?.value || '').trim(), zoneId: (document.getElementById('cfZoneInp')?.value || '').trim(), dbId: (document.getElementById('cfDbInp')?.value || '').trim(), token: (document.getElementById('cfTokInp')?.value || '').trim(), proxyUrl: (document.getElementById('cfProxyInp')?.value || '').trim() }; Q.saveJson(CF_CFG_KEY, cfCfg); Q.notify('Cloudflare config disimpan.'); Q.setSubTab('d1'); Q.renderSubTabs(); Q.renderContent(); };
  window.__cfClearCfg = () => { cfCfg = { accountId: '', zoneId: '', dbId: '', token: '', proxyUrl: '' }; Q.saveJson(CF_CFG_KEY, cfCfg); Q.renderContent(); Q.notify('Token Cloudflare dihapus.', 'info'); };
  window.__cfListTables = () => { cfSql = "SELECT name FROM sqlite_master WHERE type = 'table' LIMIT 50;"; const ta = document.getElementById('cfSqlTextarea'); if (ta) ta.value = cfSql; cfRunD1Query(); };
  window.__cfOpenTable = (n) => { if (!n) return; cfSql = `SELECT * FROM "${String(n).replace(/"/g, '""')}" LIMIT 50;`; const ta = document.getElementById('cfSqlTextarea'); if (ta) ta.value = cfSql; cfRunD1Query(); };
  window.__cfRunSql = cfRunD1Query; window.__cfPurgeCache = cfPurgeCache;
  window.__r2Refresh = r2LoadArchives; window.__r2ArchiveClosed = r2ArchiveClosed; window.__r2RebuildL3m = r2RebuildL3m;
  window.__r2Nav = (p) => { r2Path = p || ''; r2Search = ''; if (r2Path === 'archives/sales_detail/' || r2Path === 'archives/cm_ec/') { if (r2LoadedKey !== r2Key()) return r2LoadArchives(); } Q.renderContent(); };
  window.__r2Search = (v) => { r2Search = v || ''; Q.renderContent(); };
  window.__cfOpenFormulaModal = () => { ensureFormulaModal(); renderFormulaList(); const m = document.getElementById('d1FormulaModal'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); } };
  window.__cfCloseFormulaModal = () => { const m = document.getElementById('d1FormulaModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.__cfRenderFormulaList = renderFormulaList; window.__cfSetFormulaGroup = (g) => { activeFormulaGroup = g || 'ALL'; renderFormulaList(); };
  window.__cfOpenAddFormula = (id = null) => {
    const box = document.getElementById('d1AddFormulaBox'), hdr = document.getElementById('d1FormBoxTitle'), tEl = document.getElementById('d1NewFormulaTitle'), gEl = document.getElementById('d1NewFormulaGroup'), sEl = document.getElementById('d1NewFormulaSql');
    if (!box || !tEl || !gEl || !sEl) return; editingFormulaId = id;
    if (id) { const f = loadCustomFormulas().find(x => x.id === id); if (!f) return; hdr.textContent = 'Edit Formula SQL Kustom'; tEl.value = f.title; gEl.value = f.group; sEl.value = f.sql; }
    else { hdr.textContent = 'Tambah Formula SQL Baru'; tEl.value = ''; gEl.value = activeFormulaGroup !== 'ALL' ? activeFormulaGroup : 'Kustom'; sEl.value = (document.getElementById('cfSqlTextarea')?.value || cfSql).trim(); }
    box.classList.remove('hidden'); box.classList.add('flex'); tEl.focus();
  };
  window.__cfCloseAddFormula = () => { editingFormulaId = null; const b = document.getElementById('d1AddFormulaBox'); if (b) { b.classList.add('hidden'); b.classList.remove('flex'); } };
  window.__cfSaveFormula = () => {
    const title = (document.getElementById('d1NewFormulaTitle')?.value || '').trim(), group = (document.getElementById('d1NewFormulaGroup')?.value || 'Kustom').trim(), sql = (document.getElementById('d1NewFormulaSql')?.value || '').trim();
    if (!title || !sql) return Q.notify('Judul dan query SQL wajib diisi.', 'warning');
    const list = loadCustomFormulas();
    if (editingFormulaId) { const i = list.findIndex(f => f.id === editingFormulaId); if (i >= 0) list[i] = { ...list[i], title, group, sql, updatedAt: new Date().toISOString() }; Q.notify('Formula diperbarui!', 'success'); }
    else { list.unshift({ id: `custom_${Date.now()}`, group, title, sql, isCustom: true, createdAt: new Date().toISOString() }); Q.notify('Formula ditambahkan!', 'success'); }
    saveCustomFormulas(list); window.__cfCloseAddFormula(); renderFormulaList();
  };
  window.__cfDeleteFormula = (id) => { if (!confirm('Hapus formula kustom ini?')) return; saveCustomFormulas(loadCustomFormulas().filter(f => f.id !== id)); renderFormulaList(); Q.notify('Formula dihapus.', 'info'); };
  window.__cfUseFormula = (id) => { const f = getAllFormulas().find(x => x.id === id); if (!f) return; cfSql = f.sql; const ta = document.getElementById('cfSqlTextarea'); if (ta) { ta.value = f.sql; ta.focus(); } window.__cfCloseFormulaModal(); Q.notify(`Formula "${f.title}" siap dijalankan.`, 'success'); };
  window.__cfCopyFormula = async (id) => { const f = getAllFormulas().find(x => x.id === id); if (!f) return; try { await navigator.clipboard.writeText(f.sql); Q.notify('SQL disalin.', 'success'); } catch (_) { Q.notify('Gagal salin otomatis. Pakai tombol "Pakai".', 'warning'); } };
  window.__cfExportFormulas = () => { const u = URL.createObjectURL(new Blob([JSON.stringify(loadCustomFormulas(), null, 2)], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `qmaps_d1_formulas_${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(u); };
  window.__cfImportFormulas = (e) => {
    const file = e.target.files?.[0]; if (!file) return; const r = new FileReader();
    r.onload = () => { try { const imp = JSON.parse(String(r.result || '[]')); if (!Array.isArray(imp)) throw new Error('Format JSON harus array.'); const v = imp.filter(x => x?.title && x?.sql).map(x => ({ id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, group: String(x.group || 'Kustom').trim(), title: String(x.title).trim(), sql: String(x.sql).trim(), isCustom: true })); saveCustomFormulas([...v, ...loadCustomFormulas()]); renderFormulaList(); Q.notify(`Berhasil impor ${v.length} formula.`, 'success'); } catch (err) { Q.notify('Gagal import JSON: ' + err.message, 'error'); } finally { e.target.value = ''; } };
    r.readAsText(file);
  };
})();