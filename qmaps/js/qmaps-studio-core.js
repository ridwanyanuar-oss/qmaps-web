// =========================================================================
// QMAPS MASTER STUDIO — CORE SHELL, AUDIT LIST, DATA, APK DEPLOY
// File: qmaps/js/qmaps-studio-core.js
// =========================================================================
(function () {
  window.__QMS_CORE_READY__ = true;
  const Q = window.QMS || (window.QMS = {});

  const ALLOWED_NIK = '20210005';
  const STATE_KEY = 'qmaps_studio_state_v4';
  const MENU_CFG_KEY = 'qmaps_live_menu_config_v1';

  const DEFAULT_STATE = {
    app: { name: 'qmaps-portal', version: 'v2027.004', deployed: true },
    deploy: {
      brandedEnabled: true,
      android: { appId: 'com.ktng.qmapsportal', versionNumber: 1, versionName: '1.0.0', webUrl: 'https://ktng.asia/', apkUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.apk', aabUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.aab', lastBuiltAt: '' },
      ios: { bundleId: '', shortVersion: '1.0.0', locationDesc: 'Akses lokasi GPS untuk presensi dan kunjungan.' }
    },
    tables: [
      { id: 'tbl_cust', name: 'Cust', source: 'Cloudflare D1', columns: [{ name: 'id', type: 'Text' }, { name: 'outlet_name', type: 'Text' }, { name: 'region', type: 'Enum' }] },
      { id: 'tbl_users', name: 'Users', source: 'Cloudflare D1', columns: [{ name: 'nik', type: 'Text' }, { name: 'name', type: 'Text' }, { name: 'position', type: 'Enum' }] }
    ]
  };

  const SUB_TABS = {
    home: [],
    info: [{ id: 'dashboard', label: 'Audit List' }, { id: 'properties', label: 'Properties' }, { id: 'errors', label: 'Errors' }, { id: 'spec', label: 'Spec' }],
    data: [{ id: 'tables', label: 'Tables' }, { id: 'columns', label: 'Columns' }],
    ux: [{ id: 'views', label: 'Views' }, { id: 'menu', label: 'Sidebar Menu' }],
    github: [{ id: 'editor', label: 'Code Editor' }, { id: 'settings', label: 'GitHub Config' }],
    cloudflare: [
      { id: 'd1', label: 'D1 SQL Console' },
      { id: 'worker', label: 'Worker.js' },
      { id: 'cache', label: 'Cache & Deploy' },
      { id: 'settings', label: 'CF Config' }
    ],
    manage: [{ id: 'deploy', label: 'Deploy / APK' }, { id: 'backup', label: 'Export / Reset' }]
  };

  // Shared Utilities
  Q.loadJson = (k, fb) => { try { const r = localStorage.getItem(k); if (r) return JSON.parse(r); } catch (_) {} return JSON.parse(JSON.stringify(fb)); };
  Q.saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  Q.esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  Q.notify = (m, t = 'success') => { if (typeof window.showToast === 'function') window.showToast(m, t); };
  Q.utf8ToBase64 = (str) => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); };
  Q.base64ToUtf8 = (b64) => { const bin = atob(String(b64 || '').replace(/\s+/g, '')); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); };
  Q.formatBytes = (bytes) => { const b = Number(bytes) || 0; return b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(b < 10240 ? 1 : 0)} KB` : `${(b / 1048576).toFixed(2)} MB`; };
  Q.downloadTextFile = (fn, c, mime = 'text/plain;charset=utf-8') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([c], { type: mime })); a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); };

  let st = Q.loadJson(STATE_KEY, DEFAULT_STATE);
  let nav = 'cloudflare';
  let subTab = 'd1';
  let previewOpen = false;
  let injected = false;
  let auditRowsCache = null;

  Q.getNav = () => nav;
  Q.getSubTab = () => subTab;
  Q.setSubTab = (s) => { subTab = s; };

  function isAllowed() {
    const nik = String((window.state && window.state.currentUser && window.state.currentUser.nik) || '').trim();
    if (nik) return nik === ALLOWED_NIK;
    try { return String((JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null') || {}).nik || '').trim() === ALLOWED_NIK; }
    catch (_) { return false; }
  }

  function scanAudit() {
    const perfMap = {};
    try {
      (performance.getEntriesByType('resource') || []).forEach(r => {
        const f = (r.name || '').split('/').pop().split('?')[0];
        const kb = Math.round((r.transferSize || r.encodedBodySize || r.decodedBodySize || 0) / 1024);
        if (f && kb > 0) perfMap[f] = kb;
      });
    } catch (_) {}
    let flow = { nodes: {}, edges: {} };
    try { flow = JSON.parse(localStorage.getItem('qmaps_auto_flow_graph_v2') || '{"nodes":{},"edges":{}}') || { nodes: {}, edges: {} }; } catch (_) {}
    const nodes = Object.assign({}, flow.nodes);
    nodes.index_html = nodes.index_html || { id: 'index_html', title: 'index.html', sub: 'Entry & Auto-Fullscreen', type: 'entry' };
    nodes.local_storage = nodes.local_storage || { id: 'local_storage', title: 'localStorage', sub: `${Object.keys(localStorage).length} keys aktif`, type: 'backend' };
    document.querySelectorAll('script[src]').forEach(s => {
      const file = (s.getAttribute('src') || '').split('/').pop().split('?')[0];
      if (!file) return;
      const nid = 'js_' + file.replace(/[^a-zA-Z0-9_]/g, '_');
      if (!nodes[nid]) nodes[nid] = { id: nid, title: file, sub: 'Active DOM script', type: /studio/i.test(file) ? 'core' : 'module' };
    });
    const inMap = {}, outMap = {};
    Object.values(flow.edges || {}).forEach(e => {
      const f = nodes[e.from]?.title || e.from, t = nodes[e.to]?.title || e.to;
      (inMap[e.to] = inMap[e.to] || []).includes(f) || inMap[e.to].push(f);
      (outMap[e.from] = outMap[e.from] || []).includes(t) || outMap[e.from].push(t);
    });
    return Object.values(nodes).map(n => {
      const kb = perfMap[n.title] ?? null;
      return { title: n.title, sub: n.sub || '', type: n.type || 'module', kb, relIn: (inMap[n.id] || []).join(', ') || '—', relOut: (outMap[n.id] || []).join(', ') || '—' };
    });
  }

  function renderAuditPanel(el) {
    if (!auditRowsCache) auditRowsCache = scanAudit();
    const esc = Q.esc;
    el.innerHTML = `
      <div class="space-y-2 text-[11.5px]">
        <div class="flex items-center justify-between px-3 py-1.5 bg-slate-50 border border-slate-200 rounded">
          <span class="font-bold text-slate-600">Audit List (${auditRowsCache.length} komponen)</span>
          <button type="button" onclick="window.__asRescanAudit()" class="px-2.5 py-0.5 rounded border border-slate-300 bg-white text-[10.5px] font-bold cursor-pointer">↻ Rescan</button>
        </div>
        <div class="overflow-auto border border-slate-200 rounded" style="max-height: calc(100vh - 190px);">
          <table class="w-full border-collapse text-[10.5px]">
            <thead class="sticky top-0 bg-slate-100 text-slate-700"><tr class="text-left">
              <th class="p-2 border-b">Komponen / File</th><th class="p-2 border-b">Kategori</th>
              <th class="p-2 border-b">Beban (Aktual)</th><th class="p-2 border-b">Rekomendasi</th>
              <th class="p-2 border-b">Relasi Masuk</th><th class="p-2 border-b">Relasi Keluar</th>
            </tr></thead>
            <tbody class="divide-y divide-slate-200 bg-white">
              ${auditRowsCache.map(r => `<tr>
                <td class="p-2"><div class="font-bold">${esc(r.title)}</div><div class="text-[9.5px] text-slate-500">${esc(r.sub)}</div></td>
                <td class="p-2"><span class="px-2 py-0.5 rounded bg-slate-700 text-white text-[9px] font-bold uppercase">${esc(r.type)}</span></td>
                <td class="p-2"><span class="px-2 py-0.5 rounded ${r.kb >= 150 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'} text-[9.5px] font-bold">${r.kb ? `${r.kb}KB` : 'RINGAN'}</span></td>
                <td class="p-2"><span class="px-2 py-0.5 rounded bg-sky-100 text-sky-700 text-[9.5px] font-bold">PERLU</span></td>
                <td class="p-2 text-slate-600">${esc(r.relIn)}</td><td class="p-2 text-slate-600">${esc(r.relOut)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  const SHELL_HTML = `
  <section id="tab-qmaps-studio" class="hidden flex-1 flex-col min-w-0 min-h-0 bg-white overflow-hidden font-sans text-slate-800">
    <header class="h-11 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 select-none">
      <div class="flex items-center gap-2 min-w-0">
        <div class="w-7 h-7 rounded bg-[#1a73e8] text-white flex items-center justify-center font-black text-sm shrink-0">Q</div>
        <span class="text-[13.5px] font-semibold text-slate-700 truncate">Q-MAPS Master Studio</span>
        <span class="hidden sm:inline px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 text-[9px] font-mono font-bold">GITHUB • CLOUDFLARE • WORKER</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="gh-action-badge-slot hidden md:inline-flex"></span>
        <button type="button" onclick="window.__asTogglePrev()" class="px-2.5 py-1 rounded border border-slate-300 bg-white text-[10.5px] font-bold cursor-pointer">Preview</button>
        <button type="button" onclick="window.switchTab && window.switchTab('utama')" class="w-7 h-7 rounded-full bg-[#1a73e8] text-white text-xs font-bold cursor-pointer">R</button>
      </div>
    </header>
    <div class="flex flex-1 min-h-0 overflow-hidden">
      <aside class="w-40 shrink-0 bg-white border-r border-slate-200 flex flex-col py-2 select-none overflow-y-auto">
        <nav id="asSideNav" class="space-y-0.5 px-1.5 text-[11.5px] font-medium text-slate-600"></nav>
      </aside>
      <div class="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
        <div id="asSubTabs" class="flex items-center gap-1 px-3 border-b border-slate-200 bg-white shrink-0 h-9 text-[11.5px] font-semibold overflow-x-auto"></div>
        <div id="asContent" class="flex-1 overflow-auto p-2.5 bg-white"></div>
      </div>
      <aside id="asRightPane" class="hidden shrink-0 border-l border-slate-200 bg-[#f8f9fa] flex flex-col overflow-hidden" style="width:340px;">
        <iframe class="w-full h-full border-0 bg-white" src="${window.location.origin + window.location.pathname}?preview=1"></iframe>
      </aside>
    </div>
  </section>`;

  Q.renderSideNav = () => {
    const el = document.getElementById('asSideNav'); if (!el) return;
    const items = [
      { id: 'home', icon: '⌂', label: 'Home' },
      { id: 'info', icon: 'ⓘ', label: 'Info' },
      { id: 'data', icon: '🗄', label: 'Data' },
      { id: 'ux', icon: '▤', label: 'UX' },
      { sep: true },
      { id: 'github', icon: '🐙', label: 'GitHub IDE' },
      { id: 'cloudflare', icon: '☁', label: 'Cloudflare' },
      { sep: true },
      { id: 'manage', icon: '⚙', label: 'Manage (APK)' }
    ];
    el.innerHTML = items.map(it => it.sep ? '<div class="my-1.5 border-t border-slate-200"></div>'
      : `<button type="button" onclick="window.__asNav('${it.id}')" class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-full text-left cursor-pointer ${nav === it.id ? 'bg-[#e8f0fe] text-[#1967d2] font-semibold' : 'hover:bg-slate-100 text-slate-600'}"><span class="w-4 text-center">${it.icon}</span><span class="truncate">${it.label}</span></button>`).join('');
  };

  Q.renderSubTabs = () => {
    const el = document.getElementById('asSubTabs'); if (!el) return;
    const tabs = SUB_TABS[nav] || [];
    el.innerHTML = tabs.map(t => `<button type="button" onclick="window.__asSub('${t.id}')" class="h-full px-3 border-b-2 cursor-pointer whitespace-nowrap ${subTab === t.id ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-slate-500'}">${t.label}</button>`).join('');
  };

  Q.renderContent = () => {
    const el = document.getElementById('asContent'); if (!el) return;
    if (nav === 'github' && typeof Q.renderGithubPanel === 'function') return Q.renderGithubPanel(el, subTab);
    if (nav === 'cloudflare' && typeof Q.renderCloudflarePanel === 'function') return Q.renderCloudflarePanel(el, subTab);
    if (nav === 'info' && subTab === 'dashboard') return renderAuditPanel(el);
    if (nav === 'ux' && subTab === 'menu') {
      const cfg = Q.loadJson(MENU_CFG_KEY, {});
      const leaves = Array.from(document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]'))
        .map(b => ({ key: b.getAttribute('data-sidebar-leaf') || '', label: (b.innerText || '').trim() }))
        .filter(x => x.key && x.key !== 'system-arch' && x.key !== 'qmaps-studio');
      el.innerHTML = `<div class="space-y-1.5">${leaves.map(l => {
        const nid = `menu_${l.key.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        const cur = cfg[nid] || { enabled: true };
        return `<div class="flex items-center justify-between p-2 border rounded text-xs"><span>${Q.esc(l.label)}</span><input type="checkbox" ${cur.enabled !== false ? 'checked' : ''} onchange="window.__asSaveMenu('${nid}', this.checked)" /></div>`;
      }).join('')}</div>`;
      return;
    }
    if (nav === 'manage' && subTab === 'backup') {
      el.innerHTML = `<button type="button" onclick="QMS.downloadTextFile('qmaps-studio.json', JSON.stringify(localStorage.getItem('${STATE_KEY}'), null, 2))" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold text-xs cursor-pointer">⬇ Export JSON</button>`;
      return;
    }
    el.innerHTML = `<div class="p-4 border rounded text-xs text-slate-500">Panel <b>${Q.esc(nav.toUpperCase())} / ${Q.esc(subTab.toUpperCase())}</b> aktif.</div>`;
  };

  Q.renderAll = () => { Q.renderSideNav(); Q.renderSubTabs(); Q.renderContent(); };

  window.__asNav = (n) => { nav = n; subTab = (SUB_TABS[n] && SUB_TABS[n][0]?.id) || ''; Q.renderAll(); };
  window.__asSub = (s) => { subTab = s; Q.renderSubTabs(); Q.renderContent(); };
  window.__asRescanAudit = () => { auditRowsCache = scanAudit(); Q.renderContent(); };
  window.__asTogglePrev = () => { previewOpen = !previewOpen; document.getElementById('asRightPane')?.classList.toggle('hidden', !previewOpen); };
  window.__asSaveMenu = (nid, en) => { const cfg = Q.loadJson(MENU_CFG_KEY, {}); cfg[nid] = { enabled: en, updatedAt: Date.now() }; Q.saveJson(MENU_CFG_KEY, cfg); if (window.applyQmapsLiveMenuConfig) window.applyQmapsLiveMenuConfig(); };

  window.__qmsOpenStudioImpl = function () {
    if (!isAllowed()) return Q.notify('Akses Master Studio khusus NIK 20210005.', 'warning');
    if (typeof window.hideAllWorkspaceSections === 'function') window.hideAllWorkspaceSections();
    if (!injected) {
      const mainEl = document.querySelector('#appShell main');
      if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', SHELL_HTML);
      injected = true;
    }
    const sec = document.getElementById('tab-qmaps-studio');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    if (typeof window.setSafeText === 'function') window.setSafeText('gnisBreadcrumbTitle', '[MASTER STUDIO] Modular Workspace');
    Q.renderAll();
  };
})();
