// =========================================================================
// QMAPS MASTER STUDIO — CORE SHELL, SHARED STATE & DEPLOY APK (SLIM)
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
      android: {
        appId: 'com.ktng.qmapsportal', enabled: true, versionNumber: 1, versionName: '1.0.0',
        webUrl: 'https://ktng.asia/',
        apkUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.apk',
        aabUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.aab',
        lastBuiltAt: ''
      },
      ios: { bundleId: '', shortVersion: '1.0.0', locationDesc: 'Q-MAPS requires GPS location access for attendance and outlet visits.' }
    }
  };

  const SUB_TABS = {
    github: [{ id: 'editor', label: 'Code Editor' }, { id: 'settings', label: 'GitHub Config' }],
    cloudflare: [
      { id: 'd1', label: 'D1 SQL Console' },
      { id: 'r2', label: 'R2 Storage' },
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

  function ensureDefaults(obj) {
    const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
    if (!obj || typeof obj !== 'object') return base;
    return {
      app: Object.assign(base.app, obj.app || {}),
      deploy: {
        brandedEnabled: obj.deploy?.brandedEnabled ?? base.deploy.brandedEnabled,
        android: Object.assign(base.deploy.android, obj.deploy?.android || {}),
        ios: Object.assign(base.deploy.ios, obj.deploy?.ios || {})
      }
    };
  }

  let st = ensureDefaults(Q.loadJson(STATE_KEY, DEFAULT_STATE));
  let nav = 'github', subTab = 'editor', previewOpen = false, injected = false;

  Q.MENU_CFG_KEY = MENU_CFG_KEY;
  Q.getState = () => st;
  Q.saveState = () => {
    Q.saveJson(STATE_KEY, st);
    if (typeof window.applyQmapsStudioRuntime === 'function') window.applyQmapsStudioRuntime();
  };
  Q.getNav = () => nav;
  Q.getSubTab = () => subTab;
  Q.setSubTab = (s) => { subTab = s; };

  function isAllowed() {
    const nik = String(window.state?.currentUser?.nik || '').trim();
    if (nik) return nik === ALLOWED_NIK;
    try { return String((JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null') || {}).nik || '').trim() === ALLOWED_NIK; }
    catch (_) { return false; }
  }

  // APK / Deploy Helpers
  const buildCapacitorConfig = () => { const a = st.deploy.android; return JSON.stringify({ appId: a.appId, appName: st.app.name, webDir: 'www', server: { url: a.webUrl, cleartext: false } }, null, 2); };
  const buildPwaManifest = () => JSON.stringify({ name: st.app.name, short_name: 'Q-MAPS', start_url: '/', display: 'fullscreen' }, null, 2);
  const buildGithubApkWorkflowYaml = () => {
    const a = st.deploy.android;
    return `name: Build Q-MAPS Android APK\non:\n  workflow_dispatch:\njobs:\n  build-apk:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 20\n      - uses: actions/setup-java@v4\n        with:\n          distribution: temurin\n          java-version: 17\n      - run: npm init -y && npm install @capacitor/core @capacitor/cli @capacitor/android && npx cap init "${st.app.name}" "${a.appId}" --web-dir=. && npx cap add android && npx cap sync android\n      - working-directory: android\n        run: ./gradlew assembleDebug\n`;
  };

  function renderDeployPanel(el) {
    const esc = Q.esc, a = st.deploy.android, ios = st.deploy.ios, isDep = st.app.deployed !== false;
    el.innerHTML = `<div class="max-w-4xl space-y-4 text-[12px] pb-6">
      <div class="border border-slate-200 rounded-md overflow-hidden bg-white">
        <div class="px-4 py-2.5 bg-slate-50 border-b flex justify-between"><div class="font-bold">Deployment Check</div><span class="gh-action-badge-slot"></span></div>
        <div class="p-4 flex items-center justify-between"><span>App <strong>${esc(st.app.name)}</strong> is <strong class="${isDep ? 'text-emerald-700' : 'text-amber-700'}">${isDep ? 'deployed' : 'prototype'}</strong>.</span>
        <button type="button" onclick="window.__asToggleDeploy()" class="px-3.5 py-1.5 rounded border bg-white text-[#1a73e8] font-semibold cursor-pointer">${isDep ? 'Return to prototype' : 'Move to deployed'}</button></div>
      </div>
      <div class="border border-slate-200 rounded-md overflow-hidden bg-white">
        <div class="px-4 py-2.5 bg-slate-50 border-b font-bold">Branded Apps (Android APK / iOS)</div>
        <div class="p-4 space-y-3">
          <div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">Application ID</label><input value="${esc(a.appId)}" onchange="window.__dpSetAndroid('appId',this.value)" class="px-2.5 py-1.5 border rounded font-mono"/></div>
          <div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">Version</label><div class="flex gap-2"><input type="number" value="${esc(a.versionNumber)}" onchange="window.__dpSetAndroid('versionNumber',Number(this.value)||1)" class="w-20 px-2.5 py-1.5 border rounded font-mono"/><input value="${esc(a.versionName)}" onchange="window.__dpSetAndroid('versionName',this.value)" class="w-28 px-2.5 py-1.5 border rounded font-mono"/></div></div>
          <div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">APK URL</label><input value="${esc(a.apkUrl)}" onchange="window.__dpSetAndroid('apkUrl',this.value)" class="px-2.5 py-1.5 border rounded font-mono"/></div>
          <div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">iOS Bundle ID</label><input value="${esc(ios.bundleId)}" onchange="window.__dpSetIos('bundleId',this.value)" class="px-2.5 py-1.5 border rounded font-mono"/></div>
          <div class="pt-2 border-t flex flex-wrap gap-2 justify-between">
            <div class="flex flex-wrap gap-1.5">
              <button type="button" onclick="window.__dpDownloadCap()" class="px-3 py-1.5 rounded bg-slate-100 border font-bold cursor-pointer">⬇ capacitor.config.json</button>
              <button type="button" onclick="window.__dpDownloadManifest()" class="px-3 py-1.5 rounded bg-slate-100 border font-bold cursor-pointer">⬇ manifest.json</button>
              <button type="button" onclick="window.__dpDownloadWorkflow()" class="px-3 py-1.5 rounded bg-slate-100 border font-bold cursor-pointer">⬇ build-apk.yml</button>
            </div>
            <button type="button" onclick="window.__dpPushWorkflow()" class="px-3.5 py-1.5 rounded bg-emerald-600 text-white font-bold cursor-pointer">Push Build APK to GitHub</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  const SHELL_HTML = `
  <section id="tab-qmaps-studio" class="hidden flex-1 flex-col min-w-0 min-h-0 bg-white overflow-hidden font-sans text-slate-800">
    <header class="h-11 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 select-none">
      <div class="flex items-center gap-2 min-w-0">
        <div class="w-7 h-7 rounded bg-[#1a73e8] text-white flex items-center justify-center font-black text-sm shrink-0">Q</div>
        <span class="text-[13.5px] font-semibold text-slate-700 truncate">Q-MAPS Master Studio</span>
        <span class="hidden sm:inline px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 text-[9px] font-mono font-bold">GITHUB • CF • APK</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="gh-action-badge-slot hidden md:inline-flex"></span>
        <button type="button" onclick="window.__qmsPublishGlobal()" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold cursor-pointer">Publish Global</button>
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
        <iframe id="asPreviewFrame" class="w-full h-full border-0 bg-white" data-src="${window.location.origin + window.location.pathname}?preview=1" src="about:blank"></iframe>
      </aside>
    </div>
  </section>`;

  const ARROW_SVG = `<svg class="qms-arrow w-2.5 h-2.5 shrink-0 text-[#1E3A5F]" viewBox="0 0 10 10" fill="currentColor"><path d="M2 1.2L8.4 5 2 8.8V1.2z"/></svg>`;
  Q.renderSideNav = () => {
    const el = document.getElementById('asSideNav'); if (!el) return;
    const items = [
      { id: 'github', label: 'GitHub IDE' },
      { id: 'cloudflare', label: 'Cloudflare' },
      { sep: true },
      { id: 'manage', label: 'Manage (APK)' }
    ];
    el.innerHTML = items.map(it => it.sep ? '<div class="my-1.5 border-t border-slate-200"></div>'
      : `<button type="button" onclick="window.__asNav('${it.id}')" class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-full text-left cursor-pointer ${nav === it.id ? 'bg-[#e8f0fe] text-[#1967d2] font-semibold' : 'hover:bg-slate-100 text-slate-600'}">${ARROW_SVG}<span class="truncate">${it.label}</span></button>`).join('');
  };

  Q.renderSubTabs = () => {
    const el = document.getElementById('asSubTabs'); if (!el) return;
    el.innerHTML = (SUB_TABS[nav] || []).map(t => `<button type="button" onclick="window.__asSub('${t.id}')" class="h-full px-3 border-b-2 cursor-pointer whitespace-nowrap ${subTab === t.id ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-slate-500'}">${t.label}</button>`).join('');
  };

  Q.renderContent = () => {
    const el = document.getElementById('asContent'); if (!el) return;
    const isIdeFullHeight = (nav === 'github' && subTab === 'editor') || (nav === 'cloudflare' && ['d1', 'r2', 'worker'].includes(subTab));
    el.className = isIdeFullHeight ? 'flex-1 flex flex-col min-h-0 overflow-hidden p-2.5 bg-white' : 'flex-1 overflow-auto p-2.5 bg-white';
    if (nav === 'github' && typeof Q.renderGithubPanel === 'function') return Q.renderGithubPanel(el, subTab);
    if (nav === 'cloudflare' && typeof Q.renderCloudflarePanel === 'function') return Q.renderCloudflarePanel(el, subTab);
    if (nav === 'manage' && subTab === 'deploy') return renderDeployPanel(el);
    if (nav === 'manage' && subTab === 'backup') {
      el.innerHTML = `<div class="flex gap-2"><button type="button" onclick="QMS.downloadTextFile('qmaps-studio.json', JSON.stringify(JSON.parse(localStorage.getItem('${STATE_KEY}')||'{}'), null, 2), 'application/json')" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold text-xs cursor-pointer">⬇ Export JSON</button><button type="button" onclick="window.__asResetStudio()" class="px-4 py-2 rounded bg-rose-100 text-rose-700 font-bold text-xs cursor-pointer">↺ Reset Default</button></div>`;
      return;
    }
    el.innerHTML = `<div class="p-4 border rounded text-xs text-slate-500">Panel <b>${Q.esc(nav.toUpperCase())} / ${Q.esc(subTab.toUpperCase())}</b> aktif.</div>`;
  };

  Q.renderAll = () => { Q.renderSideNav(); Q.renderSubTabs(); Q.renderContent(); };

  window.__asNav = (n) => { nav = n; subTab = SUB_TABS[n]?.[0]?.id || ''; Q.renderAll(); };
  window.__asSub = (s) => { subTab = s; Q.renderSubTabs(); Q.renderContent(); };
  window.__asTogglePrev = () => {
    previewOpen = !previewOpen;
    document.getElementById('asRightPane')?.classList.toggle('hidden', !previewOpen);
    const frame = document.getElementById('asPreviewFrame');
    if (frame) frame.src = previewOpen ? (frame.dataset.src || 'about:blank') : 'about:blank';
  };
  window.__asToggleDeploy = () => { st.app.deployed = !(st.app.deployed !== false); Q.saveState(); Q.renderContent(); };
  window.__asResetStudio = () => { if (!confirm('Reset Studio to default?')) return; st = ensureDefaults(DEFAULT_STATE); Q.saveState(); Q.renderAll(); };

  window.__qmsPublishGlobal = async () => {
    if (typeof window.pushQmapsStudioToD1 !== 'function') return Q.notify('Runtime bridge not loaded.', 'warning');
    try { Q.saveState(); await window.pushQmapsStudioToD1(Q.getState()); Q.notify('✓ Studio config published to D1!', 'success'); }
    catch (e) { Q.notify(`Publish failed: ${e.message}`, 'error'); }
  };

  window.__dpSetAndroid = (k, v) => { st.deploy.android[k] = v; Q.saveState(); };
  window.__dpSetIos = (k, v) => { st.deploy.ios[k] = v; Q.saveState(); };
  window.__dpDownloadCap = () => Q.downloadTextFile('capacitor.config.json', buildCapacitorConfig(), 'application/json');
  window.__dpDownloadManifest = () => Q.downloadTextFile('manifest.json', buildPwaManifest(), 'application/json');
  window.__dpDownloadWorkflow = () => Q.downloadTextFile('build-apk.yml', buildGithubApkWorkflowYaml(), 'text/yaml');
  window.__dpPushWorkflow = async () => {
    if (typeof window.__qmsGhPutRawFile !== 'function') return Q.notify('GitHub module not ready.', 'warning');
    try {
      await window.__qmsGhPutRawFile('.github/workflows/build-apk.yml', buildGithubApkWorkflowYaml(), `Add/Update APK build workflow v${st.deploy.android.versionNumber}`);
      Q.notify('Workflow build-apk.yml pushed to GitHub!', 'success');
      if (typeof window.__qmsStartGhActionPolling === 'function') window.__qmsStartGhActionPolling();
    } catch (e) { Q.notify(e.message, 'error'); }
  };

  window.__qmsOpenStudioImpl = function () {
    if (!isAllowed()) return Q.notify('Master Studio access is restricted to NIK 20210005.', 'warning');
    if (typeof window.hideAllWorkspaceSections === 'function') window.hideAllWorkspaceSections();
    if (!injected) {
      const mainEl = document.querySelector('#appShell main'); if (!mainEl) return;
      mainEl.insertAdjacentHTML('beforeend', SHELL_HTML);
      injected = true;
    }
    const sec = document.getElementById('tab-qmaps-studio');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    if (typeof window.setSafeText === 'function') window.setSafeText('gnisBreadcrumbTitle', '[MASTER STUDIO] System > Storage');
    Q.renderAll();
  };
})();