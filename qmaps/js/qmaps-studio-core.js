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
      android: {
        appId: 'com.ktng.qmapsportal',
        enabled: true,
        versionNumber: 1,
        versionName: '1.0.0',
        webUrl: 'https://ktng.asia/',
        apkUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.apk',
        aabUrl: 'https://ktng.asia/downloads/qmaps-portal-v1.aab',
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

  function ensureDefaults(obj) {
    if (!obj || typeof obj !== 'object') return JSON.parse(JSON.stringify(DEFAULT_STATE));
    if (!obj.app) obj.app = JSON.parse(JSON.stringify(DEFAULT_STATE.app));
    if (!obj.deploy) obj.deploy = JSON.parse(JSON.stringify(DEFAULT_STATE.deploy));
    if (!obj.deploy.android) obj.deploy.android = JSON.parse(JSON.stringify(DEFAULT_STATE.deploy.android));
    if (!obj.deploy.ios) obj.deploy.ios = JSON.parse(JSON.stringify(DEFAULT_STATE.deploy.ios));
    return obj;
  }

  let st = ensureDefaults(Q.loadJson(STATE_KEY, DEFAULT_STATE));
  let nav = 'manage';
  let subTab = 'deploy';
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

  // =========================================================================
  // APK / BRANDED APPS GENERATOR HELPERS
  // =========================================================================
  function buildCapacitorConfig() {
    const a = st.deploy.android;
    return JSON.stringify({
      appId: a.appId || 'com.ktng.qmapsportal',
      appName: st.app.name || 'Q-MAPS Portal',
      webDir: 'www',
      server: { url: a.webUrl || 'https://ktng.asia/', cleartext: false },
      android: { buildOptions: { releaseType: 'APK' } }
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
        { src: 'qmapsportal.png', sizes: '192x192', type: 'image/png' },
        { src: 'qmapsportal.png', sizes: '512x512', type: 'image/png' }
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

  // =========================================================================
  // RENDER: MANAGE -> DEPLOY / APK
  // =========================================================================
  function renderDeployPanel(el) {
    const esc = Q.esc;
    const d = st.deploy;
    const a = d.android;
    const ios = d.ios;
    const isDep = st.app.deployed !== false;

    el.innerHTML = `
      <div class="max-w-4xl space-y-5 text-[12px] text-slate-700 pb-6">
        <div class="border border-slate-200 rounded-md overflow-hidden bg-white">
          <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <div class="text-[13px] font-bold text-slate-800">Deployment Check</div>
              <div class="text-[11px] text-slate-500">Jalankan pengecekan ini sebelum aplikasi dipakai penuh di lapangan.</div>
            </div>
            <span class="gh-action-badge-slot"></span>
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

        <div class="border border-slate-200 rounded-md overflow-hidden bg-white">
          <div class="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
            <div class="text-[13px] font-bold text-slate-800">Branded Apps (Generate APK / AAB / iOS)</div>
            <div class="text-[11px] text-slate-500">Konversi web portal Q-MAPS menjadi aplikasi mobile Android (.APK / .AAB) dan paket konfigurasi iOS.</div>
          </div>
          <div class="p-4 space-y-4">
            <div class="px-3.5 py-2.5 rounded bg-[#e8f0fe] text-[#174ea6] text-[11.5px]">
              Gunakan tombol <strong>Push Build APK to GitHub</strong> di bawah untuk memicu build APK otomatis melalui GitHub Actions.
            </div>
            <div class="flex items-center gap-6">
              <span class="font-bold text-slate-800 w-36">Brand this app?</span>
              <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" ${d.brandedEnabled ? 'checked' : ''} onchange="window.__dpSetRoot('brandedEnabled', this.checked)" class="w-4 h-4 accent-[#1a73e8]" />
                <span class="text-[11px] font-semibold ${d.brandedEnabled ? 'text-[#1a73e8]' : 'text-slate-400'}">${d.brandedEnabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>

            ${d.brandedEnabled ? `
            <div class="border border-slate-200 rounded-md overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11.5px]">For Android</div>
              <div class="p-4 space-y-3">
                <div class="text-[11px] text-slate-500">Your application id is <code class="px-1.5 py-0.5 bg-slate-100 rounded text-slate-800 font-bold">${esc(a.appId)}</code></div>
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
                  <label class="font-semibold text-slate-700">Android APK download url</label>
                  <div class="flex gap-1.5">
                    <input type="text" value="${esc(a.apkUrl)}" onchange="window.__dpSetAndroid('apkUrl', this.value)" class="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11px] bg-slate-50" />
                    <button type="button" onclick="window.__dpCopyUrl('${esc(a.apkUrl)}')" class="px-2.5 py-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 text-[11px] font-bold cursor-pointer">Copy</button>
                  </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-center">
                  <label class="font-semibold text-slate-700">Android App Bundle (.aab) url</label>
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

            <div class="border border-slate-200 rounded-md overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11.5px]">For iOS</div>
              <div class="p-4 space-y-3">
                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Bundle Id*</label></div>
                  <input type="text" value="${esc(ios.bundleId)}" onchange="window.__dpSetIos('bundleId', this.value)" placeholder="com.ktng.qmaps" class="px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11.5px]" />
                </div>
                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Short Version String*</label></div>
                  <input type="text" value="${esc(ios.shortVersion)}" onchange="window.__dpSetIos('shortVersion', this.value)" placeholder="1.0.0" class="w-40 px-2.5 py-1.5 border border-slate-300 rounded font-mono text-[11.5px]" />
                </div>
                <div class="grid grid-cols-1 md:grid-cols-[210px_1fr] gap-2 items-start">
                  <div><label class="font-semibold text-slate-700">Location Usage Description</label></div>
                  <textarea rows="2" onchange="window.__dpSetIos('locationDesc', this.value)" class="px-2.5 py-1.5 border border-slate-300 rounded text-[11px]">${esc(ios.locationDesc)}</textarea>
                </div>
              </div>
            </div>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // RENDER: INFO -> AUDIT LIST
  // =========================================================================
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
    const isIdeFullHeight = (nav === 'github' && subTab === 'editor') || (nav === 'cloudflare' && subTab === 'worker');
    el.className = isIdeFullHeight
      ? 'flex-1 flex flex-col min-h-0 overflow-hidden p-2.5 bg-white'
      : 'flex-1 overflow-auto p-2.5 bg-white';

    if (nav === 'github' && typeof Q.renderGithubPanel === 'function') return Q.renderGithubPanel(el, subTab);
    if (nav === 'cloudflare' && typeof Q.renderCloudflarePanel === 'function') return Q.renderCloudflarePanel(el, subTab);
    if (nav === 'manage' && subTab === 'deploy') return renderDeployPanel(el);
    if (nav === 'manage' && subTab === 'backup') {
      el.innerHTML = `<div class="flex gap-2">
        <button type="button" onclick="QMS.downloadTextFile('qmaps-studio.json', JSON.stringify(JSON.parse(localStorage.getItem('${STATE_KEY}')||'{}'), null, 2), 'application/json')" class="px-4 py-2 rounded bg-[#1a73e8] text-white font-bold text-xs cursor-pointer">⬇ Export JSON</button>
        <button type="button" onclick="window.__asResetStudio()" class="px-4 py-2 rounded bg-rose-100 text-rose-700 font-bold text-xs cursor-pointer">↺ Reset Default</button>
      </div>`;
      return;
    }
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
    el.innerHTML = `<div class="p-4 border rounded text-xs text-slate-500">Panel <b>${Q.esc(nav.toUpperCase())} / ${Q.esc(subTab.toUpperCase())}</b> aktif.</div>`;
  };

  Q.renderAll = () => { Q.renderSideNav(); Q.renderSubTabs(); Q.renderContent(); };

  // Global Handlers
  window.__asNav = (n) => { nav = n; subTab = (SUB_TABS[n] && SUB_TABS[n][0]?.id) || ''; Q.renderAll(); };
  window.__asSub = (s) => { subTab = s; Q.renderSubTabs(); Q.renderContent(); };
  window.__asRescanAudit = () => { auditRowsCache = scanAudit(); Q.renderContent(); };
  window.__asTogglePrev = () => { previewOpen = !previewOpen; document.getElementById('asRightPane')?.classList.toggle('hidden', !previewOpen); };
  window.__asSaveMenu = (nid, en) => { const cfg = Q.loadJson(MENU_CFG_KEY, {}); cfg[nid] = { enabled: en, updatedAt: Date.now() }; Q.saveJson(MENU_CFG_KEY, cfg); if (window.applyQmapsLiveMenuConfig) window.applyQmapsLiveMenuConfig(); };
  window.__asToggleDeploy = () => { st.app.deployed = !(st.app.deployed !== false); Q.saveJson(STATE_KEY, st); Q.renderContent(); };
  window.__asResetStudio = () => { if (!confirm('Reset konfigurasi Studio ke default?')) return; st = ensureDefaults(DEFAULT_STATE); Q.saveJson(STATE_KEY, st); Q.renderAll(); };

  // Deploy / APK Handlers
  window.__dpSetRoot = (k, v) => { st.deploy[k] = v; Q.saveJson(STATE_KEY, st); Q.renderContent(); };
  window.__dpSetAndroid = (k, v) => { st.deploy.android[k] = v; Q.saveJson(STATE_KEY, st); };
  window.__dpSetIos = (k, v) => { st.deploy.ios[k] = v; Q.saveJson(STATE_KEY, st); };
  window.__dpCopyUrl = (url) => navigator.clipboard?.writeText(url || '').then(() => Q.notify('URL disalin ke clipboard.', 'info'));
  window.__dpDownloadCap = () => Q.downloadTextFile('capacitor.config.json', buildCapacitorConfig(), 'application/json');
  window.__dpDownloadManifest = () => Q.downloadTextFile('manifest.json', buildPwaManifest(), 'application/json');
  window.__dpDownloadWorkflow = () => Q.downloadTextFile('build-apk.yml', buildGithubApkWorkflowYaml(), 'text/yaml');
  window.__dpBumpAndroid = () => {
    st.deploy.android.versionNumber = (Number(st.deploy.android.versionNumber) || 1) + 1;
    st.deploy.android.lastBuiltAt = new Date().toLocaleString('id-ID');
    Q.saveJson(STATE_KEY, st); Q.renderContent();
    Q.notify(`Versi Android diperbarui ke v${st.deploy.android.versionNumber}.`);
  };
  window.__dpPushWorkflow = async () => {
    if (typeof window.__qmsGhPutRawFile !== 'function') {
      return Q.notify('Modul GitHub belum siap.', 'warning');
    }
    try {
      await window.__qmsGhPutRawFile('.github/workflows/build-apk.yml', buildGithubApkWorkflowYaml(), `Add/Update Android APK build workflow v${st.deploy.android.versionNumber}`);
      st.deploy.android.lastBuiltAt = new Date().toLocaleString('id-ID');
      Q.saveJson(STATE_KEY, st); Q.renderContent();
      Q.notify('Workflow build-apk.yml berhasil di-push ke GitHub! Memantau status Actions...', 'success');
      if (typeof window.__qmsStartGhActionPolling === 'function') window.__qmsStartGhActionPolling();
    } catch (e) {
      Q.notify(e.message, 'error');
    }
  };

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
    if (typeof window.setSafeText === 'function') window.setSafeText('gnisBreadcrumbTitle', '[MASTER STUDIO] Manage > Deploy / APK');
    Q.renderAll();
  };
})();