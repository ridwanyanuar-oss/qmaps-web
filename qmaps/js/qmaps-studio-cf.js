// =========================================================================
// QMAPS MASTER STUDIO — CLOUDFLARE MODULE (D1 + CACHE + WORKER.JS EDITOR)
// File: qmaps/js/qmaps-studio-cf.js
// =========================================================================
(function () {
  window.__QMS_CF_READY__ = true;
  const Q = window.QMS || (window.QMS = {});
  const CF_CFG_KEY = 'qmaps_studio_cf_cfg_v1';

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
  const CF_TABLE_SOURCES = {
    customers: 'Cloudflare D1 • /api/customers & /api/sync/customers',
    sales_detail: 'Cloudflare D1 • /api/sales-detail & /api/sync/sales-detail',
    org_users: 'Cloudflare D1 • /api/org-structure & /api/login',
    org_settings: 'Cloudflare D1 • /api/org-structure/permissions',
    _cf_KV: 'Cloudflare Internal / KV Metadata'
  };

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

  async function cfFetchTableCounts(names) {
    if (!cfCfg.accountId || !cfCfg.dbId || !Array.isArray(names) || !names.length) return;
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
        cfFetchTableCounts(cfResult.map(r => r.name).filter(Boolean));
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
          ${isTableList ? '<span class="text-[11px] text-slate-500">Klik nama tabel untuk melihat isinya (LIMIT 50).</span>' : ''}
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
            <thead><tr class="bg-slate-100">
              ${isTableList
                ? '<th class="p-2 border border-slate-200 text-left">name (Total Data)</th><th class="p-2 border border-slate-200 text-left">Source Data / Endpoint</th>'
                : cols.map(c => `<th class="p-2 border border-slate-200 text-left">${esc(c)}</th>`).join('')}
            </tr></thead>
            <tbody>
              ${cfResult.map(r => isTableList ? `
                <tr class="hover:bg-[#e8f0fe]/60">
                  <td class="p-1.5 border border-slate-200">
                    <button type="button" data-table="${esc(r.name)}" onclick="window.__cfOpenTable(this.dataset.table)" class="w-full text-left px-1.5 py-0.5 rounded text-[#1a73e8] hover:underline font-bold cursor-pointer flex items-center justify-between gap-2">
                      <span class="flex items-center gap-2"><span>${esc(r.name)}</span>
                        <span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-bold">${cfTableCounts[r.name] !== undefined ? `${cfTableCounts[r.name].toLocaleString('id-ID')} rows` : 'menghitung...'}</span>
                      </span>
                      <span class="text-[10px] font-normal text-slate-400">Lihat isi →</span>
                    </button>
                  </td>
                  <td class="p-2 border border-slate-200 text-[10.5px] text-slate-500">${esc(CF_TABLE_SOURCES[r.name] || `Cloudflare D1 • ${String(cfCfg.dbId || '').slice(0, 8)}...`)}</td>
                </tr>` : `<tr>${cols.map(c => `<td class="p-2 border border-slate-200">${esc(r[c])}</td>`).join('')}</tr>`
              ).join('')}
            </tbody>
          </table>` : '<div class="p-4 text-xs text-slate-400">Belum ada hasil query.</div>'}
        </div>
      </div>
    `;
  };

  // Global Handlers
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