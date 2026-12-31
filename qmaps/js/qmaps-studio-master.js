// =========================================================================
// QMAPS MASTER STUDIO — CONSOLIDATED CORE, LOADER, ACTION, STORAGE & APK
// File: qmaps/js/qmaps-studio-master.js
// =========================================================================
(function () {
  window.__QMAPS_STUDIO_LOADED__ = true; window.__QMS_CORE_READY__ = true;
  const Q = window.QMS || (window.QMS = {});
  const FILES = ['js/qmaps-studio-github.js','js/qmaps-studio-cf.js','js/qmaps-studio-action-sdv-download.js','js/qmaps-studio-speed-monitor.js'];
  const ALLOWED_NIK = '20210005', STATE_KEY = 'qmaps_studio_state_v4', MENU_CFG_KEY = 'qmaps_live_menu_config_v1', STO_AUTO_KEY = 'qmaps_sto_auto_sec_v1', RY_CUBE_PNG = 'assets/ry-cube.png';
  const LANG_META = { JavaScript:'#F59E0B', HTML:'#EF4444', CSS:'#3B82F6', JSON:'#10B981', Media:'#8B5CF6', Other:'#64748B' };
  const ARROW_SVG = `<svg class="qms-arrow w-2 h-2 shrink-0 text-[#1E3A5F]" viewBox="0 0 10 10" fill="currentColor"><path d="M2 1.2L8.4 5 2 8.8V1.2z"/></svg>`;
  const DEFAULT_STATE = {
    app: { name:'qmaps-portal', version:'v2027.004', deployed:true },
    deploy: {
      brandedEnabled:true,
      android: { appId:'com.ktng.qmapsportal', enabled:true, versionNumber:1, versionName:'1.0.0', webUrl:'https://ktng.asia/', apkUrl:'https://ktng.asia/downloads/qmaps-portal-v1.apk', aabUrl:'https://ktng.asia/downloads/qmaps-portal-v1.aab', lastBuiltAt:'' },
      ios: { bundleId:'', shortVersion:'1.0.0', locationDesc:'Q-MAPS requires GPS location access for attendance and outlet visits.' }
    }
  };
  const SUB_TABS = {
    github: [{ id:'editor', label:'Code Editor' }, { id:'settings', label:'GitHub Config' }],
    cloudflare: [{ id:'d1', label:'D1 SQL Console' }, { id:'r2', label:'R2 Storage' }, { id:'cache', label:'Cache & Deploy' }, { id:'settings', label:'CF Config' }],
    action: [], speed: [], storage: [],
    manage: [{ id:'deploy', label:'Deploy / APK' }, { id:'backup', label:'Export / Reset' }]
  };

  Q.loadJson = (k, fb) => { try { const r = localStorage.getItem(k); if (r) return JSON.parse(r); } catch (_) {} return JSON.parse(JSON.stringify(fb)); };
  Q.saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  Q.esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  Q.notify = (m, t = 'success') => { if (typeof window.showToast === 'function') window.showToast(m, t); };
  Q.utf8ToBase64 = (str) => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); };
  Q.base64ToUtf8 = (b64) => { const bin = atob(String(b64 || '').replace(/\s+/g, '')), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); };
  Q.formatBytes = (bytes) => { const b = Number(bytes) || 0; return b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(b < 10240 ? 1 : 0)} KB` : `${(b / 1048576).toFixed(2)} MB`; };
  Q.downloadTextFile = (fn, c, mime = 'text/plain;charset=utf-8') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([c], { type:mime })); a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); };

  const loadOne = (src) => typeof window.loadExternalScriptOnce === 'function' ? window.loadExternalScriptOnce(src) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(`Failed to load: ${src}`)); document.head.appendChild(s); });
  const ensureDefaults = (o) => { const b = JSON.parse(JSON.stringify(DEFAULT_STATE)); if (!o || typeof o !== 'object') return b; return { app:Object.assign(b.app, o.app || {}), deploy:{ brandedEnabled:o.deploy?.brandedEnabled ?? b.deploy.brandedEnabled, android:Object.assign(b.deploy.android, o.deploy?.android || {}), ios:Object.assign(b.deploy.ios, o.deploy?.ios || {}) } }; };

  let st = ensureDefaults(Q.loadJson(STATE_KEY, DEFAULT_STATE));
  let nav = 'storage', subTab = '', previewOpen = false, injected = false, __filesReady = false, __hdrSparkTimer = null, stoAutoTimer = null, stoInitTimer = null, stoBusy = false;
  let stoAutoSec = (() => { const v = Number(localStorage.getItem(STO_AUTO_KEY)); return [0,15,30,60].includes(v) ? v : 30; })();
  Q.MENU_CFG_KEY = MENU_CFG_KEY; Q.getState = () => st; Q.saveState = () => Q.saveJson(STATE_KEY, st);
  Q.getNav = () => nav; Q.getSubTab = () => subTab; Q.setSubTab = (s) => { subTab = s; };

  function isAllowed() {
    const nik = String(window.state?.currentUser?.nik || '').trim();
    if (nik) return nik === ALLOWED_NIK;
    try { return String((JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null') || {}).nik || '').trim() === ALLOWED_NIK; } catch (_) { return false; }
  }
  function showLoaderError(msg) {
    const m = document.querySelector('#appShell main'); if (!m) return;
    let b = document.getElementById('qmsLoaderErrBox'); if (!b) { b = document.createElement('div'); b.id = 'qmsLoaderErrBox'; m.appendChild(b); }
    b.className = 'm-4 p-4 rounded border border-rose-300 bg-rose-50 text-rose-800 text-xs font-mono space-y-1';
    b.innerHTML = `<div class="font-bold text-sm">✕ Failed to open Q-MAPS Master Studio</div><div>${Q.esc(msg)}</div>`;
  }
  function injectStudioStyle() {
    let s = document.getElementById('qmsGlassHeaderStyle'); if (!s) { s = document.createElement('style'); s.id = 'qmsGlassHeaderStyle'; document.head.appendChild(s); }
    s.textContent = `@keyframes qmsBubbleFloat{0%,100%{transform:translateY(0) scale(1);opacity:.48;}50%{transform:translateY(-6px) scale(1.08);opacity:.82;}}#tab-qmaps-studio,#tab-qmaps-studio *:not(svg):not(path):not(circle),#qmsSpeedPane,#qmsSpeedPane *,#qmsSdvConfirmModal,#qmsSdvConfirmModal *{font-family:Consolas,"Courier New",monospace!important;}#tab-qmaps-studio{font-size:10.5px!important;}#tab-qmaps-studio #asSideNav button{font-size:10px!important;padding:3px 6px!important;gap:6px!important;line-height:1.25!important;border-radius:5px!important;}#tab-qmaps-studio #asSideNav .qms-arrow{width:7px!important;height:7px!important;}#tab-qmaps-studio #asSubTabs button,#tab-qmaps-studio #asContent,#tab-qmaps-studio pre,#tab-qmaps-studio code,#tab-qmaps-studio textarea,#tab-qmaps-studio input,#tab-qmaps-studio select,#tab-qmaps-studio table,#tab-qmaps-studio button{font-size:10.5px!important;line-height:1.4;}#tab-qmaps-studio .qms-glass-header{position:relative;overflow:hidden;background:linear-gradient(120deg,rgba(12,34,68,.92) 0%,rgba(23,61,116,.86) 45%,rgba(37,99,235,.78) 100%);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid rgba(191,219,254,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 2px 10px rgba(15,23,42,.18);}#tab-qmaps-studio .qms-bubble{position:absolute;border-radius:9999px;pointer-events:none;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.65),rgba(147,197,253,.18) 58%,rgba(59,130,246,.04) 100%);border:1px solid rgba(255,255,255,.28);box-shadow:inset 0 1px 2px rgba(255,255,255,.45);animation:qmsBubbleFloat 5.5s ease-in-out infinite;}#tab-qmaps-studio .qms-ry-wrap{position:relative;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;cursor:pointer;background:transparent;border:none;}#tab-qmaps-studio .qms-ry-img{width:24px;height:24px;object-fit:contain;display:block;background:transparent;}`;
  }
  function startStudioCubeSparks() {
    if (__hdrSparkTimer) return;
    __hdrSparkTimer = setInterval(() => {
      if (document.hidden) return; const el = document.getElementById('qmsRyCubeWrap'); if (!el || !el.offsetParent) return;
      const r = el.getBoundingClientRect(); window.playPortalWakeupSound?.(true, r.left + r.width / 2, r.top + r.height / 2, 'idle');
    }, 1500);
  }

  // ===================== ACTION: SDV DOWNLOAD =====================
  window.closeSdvConfirmModal = () => document.getElementById('qmsSdvConfirmModal')?.remove();
  window.executeSdvDownloadConfirmed = () => { window.closeSdvConfirmModal(); if (typeof window.openSdvDownloadModal === 'function') window.openSdvDownloadModal(); };
  window.confirmSdvDownloadAction = () => {
    window.closeSdvConfirmModal();
    const w = document.createElement('div'); w.id = 'qmsSdvConfirmModal';
    w.className = 'fixed inset-0 z-[200] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4';
    w.onclick = (e) => { if (e.target === w) window.closeSdvConfirmModal(); };
    w.innerHTML = `<div class="w-full max-w-sm bg-white border border-slate-300 rounded-lg shadow-2xl overflow-hidden text-slate-800"><div class="px-4 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between"><span class="text-[11px] font-extrabold">Execution Confirmation</span><button type="button" onclick="window.closeSdvConfirmModal()" class="text-white/80 hover:text-white text-sm font-bold cursor-pointer">✕</button></div><div class="p-4 space-y-1.5 text-[11px]"><div class="font-bold text-slate-900">Run SDV Download?</div><p class="text-slate-600">This will open the <b>SDV Download & Upload</b> module for Q-MAPS. Click <b>Execute</b> to continue or <b>Cancel</b> to abort.</p></div><div class="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2"><button type="button" onclick="window.closeSdvConfirmModal()" class="px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded text-[10.5px] font-bold cursor-pointer">Cancel</button><button type="button" onclick="window.executeSdvDownloadConfirmed()" class="px-3.5 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white rounded text-[10.5px] font-bold cursor-pointer">Execute</button></div></div>`;
    document.body.appendChild(w);
  };
  const renderActionPanel = (el) => { el.innerHTML = `<div class="flex flex-col gap-2.5 bg-[#F8FAFC] p-1"><div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1.5 flex items-center justify-between"><span class="font-extrabold text-[#1E3A5F]">Action — Execution List</span><span class="text-[9.5px] font-semibold text-slate-500">1 Action available</span></div><div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs"><table class="w-full border-collapse"><thead class="bg-[#D9E2EC] text-[#1E3A5F] font-bold border-b border-slate-300"><tr><th class="px-3 py-1.5 text-left">Action</th><th class="px-3 py-1.5 text-left">Description</th><th class="px-3 py-1.5 text-right w-24">Run</th></tr></thead><tbody class="divide-y divide-slate-200"><tr class="hover:bg-blue-50/50"><td class="px-3 py-2 font-bold text-slate-900">SDV Download</td><td class="px-3 py-2 text-slate-600">Run SDV Download & Upload process to Q-MAPS</td><td class="px-3 py-2 text-right"><button type="button" onclick="window.confirmSdvDownloadAction()" class="px-3 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white font-bold rounded-xs cursor-pointer">Run</button></td></tr></tbody></table></div></div>`; };

  // ===================== STORAGE & LANGUAGE COMPOSITION =====================
  const stopStoAuto = () => { if (stoAutoTimer) { clearInterval(stoAutoTimer); stoAutoTimer = null; } if (stoInitTimer) { clearTimeout(stoInitTimer); stoInitTimer = null; } };
  const startStoAuto = () => {
    if (stoAutoTimer) { clearInterval(stoAutoTimer); stoAutoTimer = null; }
    if (!stoAutoSec || nav !== 'storage') return;
    stoAutoTimer = setInterval(() => {
      if (document.hidden || nav !== 'storage') return;
      const sec = document.getElementById('tab-qmaps-studio');
      if (!sec || sec.classList.contains('hidden') || !document.getElementById('qmsStoStatus')) return stopStoAuto();
      window.refreshStudioStorageView(true);
    }, stoAutoSec * 1000);
  };
  window.__qmsSetStoAuto = (v) => {
    const n = Number(v) || 0; stoAutoSec = [0,15,30,60].includes(n) ? n : 0;
    try { localStorage.setItem(STO_AUTO_KEY, String(stoAutoSec)); } catch (_) {}
    startStoAuto(); const dot = document.getElementById('qmsStoAutoDot');
    if (dot) dot.className = `w-2 h-2 rounded-full inline-block ${stoAutoSec ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`;
  };
  function isResourceLikelyUsed(rawUrl, initType) {
    const clean = (rawUrl || '').split('?')[0].toLowerCase(), fn = clean.split('/').pop() || '';
    if (/\.(woff2?|ttf|otf|eot)$/.test(clean)) return { used:true, note:'Active font' };
    if (clean.includes('favicon')) return { used:true, note:'Browser tab icon' };
    if (clean.endsWith('.webmanifest') || clean.includes('manifest')) return { used:true, note:'PWA manifest' };
    if (initType === 'link' || initType === 'css') return { used:true, note:'CSS/Link reference' };
    if (fn && document.documentElement.innerHTML.toLowerCase().includes(fn)) return { used:true, note:'Present in DOM' };
    if (initType === 'audio' || /\.(mp3|wav|ogg)$/.test(clean)) return { used:true, note:'System audio' };
    return { used:false, note:'Not detected in DOM' };
  }
  function collectBrowserLangStats() {
    const map = { JavaScript:0, HTML:0, CSS:0, JSON:0, Media:0, Other:0 }, mediaItems = [], otherItems = [];
    map.HTML += new Blob([document.documentElement.outerHTML]).size;
    (performance.getEntriesByType?.('resource') || []).forEach((r) => {
      const fullUrl = r.name || '', url = fullUrl.split('?')[0].toLowerCase(), sz = r.encodedBodySize || r.transferSize || r.decodedBodySize || 0;
      if (sz <= 0) return; const type = r.initiatorType || '-', label = fullUrl.split('?')[0].split('/').pop() || fullUrl;
      if (url.endsWith('.js') || type === 'script') map.JavaScript += sz;
      else if (url.endsWith('.css') || type === 'css') map.CSS += sz;
      else if (url.endsWith('.html')) map.HTML += sz;
      else if (url.endsWith('.json') || type === 'fetch' || type === 'xmlhttprequest') map.JSON += sz;
      else if (/\.(png|jpe?g|gif|webp|svg|mp3|wav|ogg)$/.test(url)) { map.Media += sz; mediaItems.push({ name:label, url:fullUrl, type, size:sz, ...isResourceLikelyUsed(fullUrl, type) }); }
      else { map.Other += sz; otherItems.push({ name:label, url:fullUrl, type, size:sz, ...isResourceLikelyUsed(fullUrl, type) }); }
    });
    mediaItems.sort((a, b) => b.size - a.size); otherItems.sort((a, b) => b.size - a.size); return { map, mediaItems, otherItems };
  }
  function collectLocalStorageStats() {
    const items = []; let total = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), sz = new Blob([k + (localStorage.getItem(k) || '')]).size; total += sz; items.push({ key:k, size:sz }); } } catch (_) {}
    items.sort((a, b) => b.size - a.size); return { total, count:items.length, items };
  }
  function renderDonutSvg(entries, total) {
    if (!total) return '<div class="text-slate-400 py-8 text-center">No data available</div>';
    const R = 52, C = 2 * Math.PI * R; let offset = 0;
    const circles = entries.map(([l, b]) => { const d = (b / total) * C, s = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${LANG_META[l] || '#64748B'}" stroke-width="20" stroke-dasharray="${d.toFixed(2)} ${(C - d).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 70 70)"/>`; offset += d; return s; }).join('');
    return `<svg viewBox="0 0 140 140" class="w-36 h-36 shrink-0">${circles}<circle cx="70" cy="70" r="37" fill="#fff"/><text x="70" y="67" text-anchor="middle" font-size="11" font-weight="800" fill="#1E3A5F">${Q.formatBytes(total)}</text><text x="70" y="81" text-anchor="middle" font-size="8.5" font-weight="600" fill="#64748B">Total Assets</text></svg>`;
  }
  const renderDetailRows = (items, empty) => items.length ? items.map(it => `<tr class="hover:bg-slate-50"><td class="px-2.5 py-1 text-slate-700 truncate max-w-[260px]" title="${Q.esc(it.url)}">${Q.esc(it.name)}</td><td class="px-2 py-1 text-slate-500">${Q.esc(it.type)}</td><td class="px-2 py-1 text-center">${it.used ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[9px]">✓ IN USE</span>' : '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[9px]">✕ UNUSED / CHECK</span>'}</td><td class="px-2 py-1 text-slate-500">${Q.esc(it.note)}</td><td class="px-2.5 py-1 text-right font-semibold">${Q.formatBytes(it.size)}</td></tr>`).join('') : `<tr><td colspan="5" class="px-2.5 py-4 text-center text-slate-400">${empty}</td></tr>`;

  window.refreshStudioStorageView = async (isAuto = false) => {
    if (stoBusy) return; stoBusy = true;
    const status = document.getElementById('qmsStoStatus'); if (status && !isAuto) status.textContent = 'Scanning...';
    try {
      const { map: langMap, mediaItems, otherItems } = collectBrowserLangStats(), ls = collectLocalStorageStats();
      let r2Files = [], r2Total = 0, salesCnt = 0, cmEcCnt = 0, r2Errs = []; const ts = Date.now();
      const results = await Promise.allSettled([
        fetch(`/api/sales_detail/archives?_t=${ts}`, { cache:'no-store' }).then(async r => { if (!r.ok) throw new Error(`sales_detail HTTP ${r.status}`); return { src:'sales_detail', json:await r.json() }; }),
        fetch(`/api/cm_ec/archives?_t=${ts}`, { cache:'no-store' }).then(async r => { if (!r.ok) throw new Error(`cm_ec HTTP ${r.status}`); return { src:'cm_ec', json:await r.json() }; })
      ]);
      results.forEach(res => {
        if (res.status !== 'fulfilled') return r2Errs.push(res.reason?.message || 'R2 fetch error');
        const files = Array.isArray(res.value.json?.files) ? res.value.json.files : [];
        if (res.value.src === 'sales_detail') salesCnt = files.length; else cmEcCnt = files.length;
        files.forEach(f => { r2Total += Number(f.sizeBytes) || 0; r2Files.push({ ...f, src:res.value.src }); });
      });
      r2Files.sort((a, b) => a.src.localeCompare(b.src) || String(a.ym || a.key).localeCompare(String(b.ym || b.key)));
      const r2Err = r2Errs.join(' | '), langEntries = Object.entries(langMap).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), langTotal = langEntries.reduce((s, [, v]) => s + v, 0);
      const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setT('qmsStoTotalAll', Q.formatBytes(langTotal + ls.total + r2Total)); setT('qmsStoAssetSize', Q.formatBytes(langTotal));
      setT('qmsStoR2Size', Q.formatBytes(r2Total)); setT('qmsStoR2Sub', r2Err || `${r2Files.length} files (${salesCnt} sales • ${cmEcCnt} cm_ec)`);
      setT('qmsStoLsSize', Q.formatBytes(ls.total)); setT('qmsStoLsSub', `${ls.count} saved keys`);
      setT('qmsStoTopLang', langEntries[0] ? `${langEntries[0][0]} (${((langEntries[0][1] / (langTotal || 1)) * 100).toFixed(1)}%)` : '-');
      setT('qmsStoMediaCnt', `${mediaItems.length} items`); setT('qmsStoOtherCnt', `${otherItems.length} items`);
      if (status) status.textContent = `Updated ${new Date().toLocaleTimeString('en-US', { hour12:false })}`;
      const cb = document.getElementById('qmsStoChartBox');
      if (cb) cb.innerHTML = `<div class="flex flex-col sm:flex-row items-center gap-4">${renderDonutSvg(langEntries, langTotal)}<div class="flex-1 w-full space-y-2">${langEntries.map(([l, b]) => { const pct = ((b / (langTotal || 1)) * 100).toFixed(1), col = LANG_META[l] || '#64748B'; return `<div class="space-y-0.5"><div class="flex justify-between font-bold"><span class="flex items-center gap-1.5 text-slate-700"><span class="w-2.5 h-2.5 rounded-xs inline-block" style="background:${col}"></span>${Q.esc(l)}</span><span class="text-slate-600">${Q.formatBytes(b)} • ${pct}%</span></div><div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full rounded-full" style="width:${pct}%;background:${col}"></div></div></div>`; }).join('') || '<div class="text-slate-400">No resources detected.</div>'}</div></div>`;
      const mb = document.getElementById('qmsStoMediaBody'); if (mb) mb.innerHTML = renderDetailRows(mediaItems, 'No Media resources found.');
      const ob = document.getElementById('qmsStoOtherBody'); if (ob) ob.innerHTML = renderDetailRows(otherItems, 'No Other resources found.');
      const r2B = document.getElementById('qmsStoR2Body'); if (r2B) r2B.innerHTML = r2Files.length ? r2Files.map(f => `<tr class="hover:bg-slate-50"><td class="px-2.5 py-1"><span class="px-1.5 py-0.5 rounded text-[9px] font-bold mr-1.5 ${f.src === 'cm_ec' ? 'bg-teal-100 text-teal-800' : 'bg-sky-100 text-sky-800'}">${Q.esc(f.src)}</span><span class="font-bold text-[#1E3A5F]">${Q.esc(f.ym || f.key)}</span></td><td class="px-2.5 py-1 text-right">${Q.formatBytes(f.sizeBytes)}</td><td class="px-2.5 py-1 text-right text-slate-500">${Q.esc(String(f.uploadedAt || '-').slice(0, 10))}</td></tr>`).join('') : `<tr><td colspan="3" class="px-2.5 py-4 text-center text-slate-400">${r2Err ? Q.esc(r2Err) : 'No R2 archive files found.'}</td></tr>`;
      const lsB = document.getElementById('qmsStoLsBody'); if (lsB) lsB.innerHTML = ls.items.length ? ls.items.slice(0, 15).map(it => `<tr class="hover:bg-slate-50"><td class="px-2.5 py-1 text-slate-700 truncate max-w-[200px]" title="${Q.esc(it.key)}">${Q.esc(it.key)}</td><td class="px-2.5 py-1 text-right font-semibold">${Q.formatBytes(it.size)}</td></tr>`).join('') : '<tr><td colspan="2" class="px-2.5 py-4 text-center text-slate-400">LocalStorage is empty.</td></tr>';
    } finally { stoBusy = false; }
  };
  const buildDetailCard = (t, cId, bId) => `<div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs shrink-0"><div class="px-2.5 py-1.5 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 flex justify-between"><span>${t}</span><span id="${cId}" class="text-slate-600">0 items</span></div><div class="overflow-x-auto max-h-64 overflow-y-auto"><table class="w-full border-collapse"><thead class="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200"><tr><th class="px-2.5 py-1 text-left">Resource / File</th><th class="px-2 py-1 text-left">Type</th><th class="px-2 py-1 text-center">Status</th><th class="px-2 py-1 text-left">Notes</th><th class="px-2.5 py-1 text-right">Size</th></tr></thead><tbody id="${bId}" class="divide-y divide-slate-100"></tbody></table></div></div>`;
  function renderStoragePanel(el) {
    const opt = (v, l) => `<option value="${v}" ${stoAutoSec === v ? 'selected' : ''}>${l}</option>`;
    el.innerHTML = `<div class="flex flex-col gap-2.5 bg-[#F8FAFC] p-1"><div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0"><div class="flex items-center gap-2"><span class="font-extrabold text-[#1E3A5F]">Storage & Language Composition</span><span id="qmsStoStatus" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-[9px] font-bold text-slate-500">Ready</span></div><div class="flex items-center gap-1.5"><label class="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[9.5px] font-bold text-slate-700"><span id="qmsStoAutoDot" class="w-2 h-2 rounded-full inline-block ${stoAutoSec ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}"></span><span>Auto:</span><select onchange="window.__qmsSetStoAuto(this.value)" class="bg-transparent font-bold focus:outline-none cursor-pointer">${opt(0,'Off')}${opt(15,'15s')}${opt(30,'30s')}${opt(60,'60s')}</select></label><button id="qmsStoRefreshBtn" type="button" onclick="window.refreshStudioStorageView(false)" class="px-2.5 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white font-bold rounded-xs cursor-pointer">Refresh</button></div></div><div class="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0"><div class="bg-white border border-slate-300 border-t-2 border-t-[#1E3A5F] rounded-xs px-3 py-2"><div class="text-[9px] font-bold text-slate-500 uppercase">Total Storage</div><div id="qmsStoTotalAll" class="text-[15px] font-extrabold text-[#1E3A5F]">--</div><div class="text-[9px] text-slate-400">Assets + R2 + Local</div></div><div class="bg-white border border-slate-300 border-t-2 border-t-amber-500 rounded-xs px-3 py-2"><div class="text-[9px] font-bold text-slate-500 uppercase">Primary Category</div><div id="qmsStoTopLang" class="text-[13px] font-extrabold text-amber-700 truncate">--</div><div id="qmsStoAssetSize" class="text-[9px] text-slate-400">--</div></div><div class="bg-white border border-slate-300 border-t-2 border-t-emerald-600 rounded-xs px-3 py-2"><div class="text-[9px] font-bold text-slate-500 uppercase">Cloudflare R2</div><div id="qmsStoR2Size" class="text-[15px] font-extrabold text-emerald-700">--</div><div id="qmsStoR2Sub" class="text-[9px] text-slate-400">sales_detail + cm_ec</div></div><div class="bg-white border border-slate-300 border-t-2 border-t-sky-600 rounded-xs px-3 py-2"><div class="text-[9px] font-bold text-slate-500 uppercase">LocalStorage</div><div id="qmsStoLsSize" class="text-[15px] font-extrabold text-sky-700">--</div><div id="qmsStoLsSub" class="text-[9px] text-slate-400">--</div></div></div><div class="bg-white border border-slate-300 rounded-xs p-3 shadow-2xs shrink-0"><div class="font-extrabold text-[#1E3A5F] mb-2 pb-1 border-b border-slate-200">Programming Languages & Assets Breakdown (Browser Runtime)</div><div id="qmsStoChartBox"></div></div>${buildDetailCard('"Media" Resource Details & Usage Status','qmsStoMediaCnt','qmsStoMediaBody')}${buildDetailCard('"Other" Resource Details & Usage Status','qmsStoOtherCnt','qmsStoOtherBody')}<div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5 shrink-0"><div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs"><div class="px-2.5 py-1.5 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">Cloudflare R2 Archives (sales_detail + cm_ec)</div><table class="w-full border-collapse"><thead class="bg-slate-50 text-slate-600 border-b border-slate-200"><tr><th class="px-2.5 py-1 text-left">Dataset / Period</th><th class="px-2.5 py-1 text-right">Size</th><th class="px-2.5 py-1 text-right">Date</th></tr></thead><tbody id="qmsStoR2Body" class="divide-y divide-slate-100"></tbody></table></div><div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs"><div class="px-2.5 py-1.5 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">Top 15 LocalStorage Keys</div><table class="w-full border-collapse"><thead class="bg-slate-50 text-slate-600 border-b border-slate-200"><tr><th class="px-2.5 py-1 text-left">Key</th><th class="px-2.5 py-1 text-right">Size</th></tr></thead><tbody id="qmsStoLsBody" class="divide-y divide-slate-100"></tbody></table></div></div></div>`;
    stopStoAuto(); document.getElementById('qmsStoRefreshBtn')?.click();
    stoInitTimer = setTimeout(() => { if (nav === 'storage') document.getElementById('qmsStoRefreshBtn')?.click(); }, 1200);
    startStoAuto();
  }

  // ===================== DEPLOY / APK =====================
  const buildCapacitorConfig = () => JSON.stringify({ appId:st.deploy.android.appId, appName:st.app.name, webDir:'www', server:{ url:st.deploy.android.webUrl, cleartext:false } }, null, 2);
  const buildPwaManifest = () => JSON.stringify({ name:st.app.name, short_name:'Q-MAPS', start_url:'/', display:'fullscreen' }, null, 2);
  const buildGithubApkWorkflowYaml = () => `name: Build Q-MAPS Android APK\non:\n  workflow_dispatch:\njobs:\n  build-apk:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 20\n      - uses: actions/setup-java@v4\n        with:\n          distribution: temurin\n          java-version: 17\n      - run: npm init -y && npm install @capacitor/core @capacitor/cli @capacitor/android && npx cap init "${st.app.name}" "${st.deploy.android.appId}" --web-dir=. && npx cap add android && npx cap sync android\n      - working-directory: android\n        run: ./gradlew assembleDebug\n`;
  function renderDeployPanel(el) {
    const esc = Q.esc, a = st.deploy.android, ios = st.deploy.ios, isDep = st.app.deployed !== false;
    el.innerHTML = `<div class="max-w-4xl space-y-4 pb-6"><div class="border border-slate-200 rounded-md overflow-hidden bg-white"><div class="px-4 py-2 bg-slate-50 border-b flex justify-between"><div class="font-bold">Deployment Check</div><span class="gh-action-badge-slot"></span></div><div class="p-4 flex items-center justify-between"><span>App <strong>${esc(st.app.name)}</strong> is <strong class="${isDep ? 'text-emerald-700' : 'text-amber-700'}">${isDep ? 'deployed' : 'prototype'}</strong>.</span><button type="button" onclick="window.__asToggleDeploy()" class="px-3 py-1 rounded border bg-white text-[#1a73e8] font-semibold cursor-pointer">${isDep ? 'Return to prototype' : 'Move to deployed'}</button></div></div><div class="border border-slate-200 rounded-md overflow-hidden bg-white"><div class="px-4 py-2 bg-slate-50 border-b font-bold">Branded Apps (Android APK / iOS)</div><div class="p-4 space-y-2.5"><div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">Application ID</label><input value="${esc(a.appId)}" onchange="window.__dpSetAndroid('appId',this.value)" class="px-2.5 py-1 border rounded"/></div><div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">Version</label><div class="flex gap-2"><input type="number" value="${esc(a.versionNumber)}" onchange="window.__dpSetAndroid('versionNumber',Number(this.value)||1)" class="w-20 px-2.5 py-1 border rounded"/><input value="${esc(a.versionName)}" onchange="window.__dpSetAndroid('versionName',this.value)" class="w-28 px-2.5 py-1 border rounded"/></div></div><div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">APK URL</label><input value="${esc(a.apkUrl)}" onchange="window.__dpSetAndroid('apkUrl',this.value)" class="px-2.5 py-1 border rounded"/></div><div class="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 items-center"><label class="font-semibold">iOS Bundle ID</label><input value="${esc(ios.bundleId)}" onchange="window.__dpSetIos('bundleId',this.value)" class="px-2.5 py-1 border rounded"/></div><div class="pt-2 border-t flex flex-wrap gap-2 justify-between"><div class="flex flex-wrap gap-1.5"><button type="button" onclick="window.__dpDownloadCap()" class="px-2.5 py-1 rounded bg-slate-100 border font-bold cursor-pointer">⬇ capacitor.config.json</button><button type="button" onclick="window.__dpDownloadManifest()" class="px-2.5 py-1 rounded bg-slate-100 border font-bold cursor-pointer">⬇ manifest.json</button><button type="button" onclick="window.__dpDownloadWorkflow()" class="px-2.5 py-1 rounded bg-slate-100 border font-bold cursor-pointer">⬇ build-apk.yml</button></div><button type="button" onclick="window.__dpPushWorkflow()" class="px-3 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer">Push Build APK to GitHub</button></div></div></div></div>`;
  }

  // ===================== PREVIEW GUARD (KHUSUS mobile.html, TERKUNCI DI DALAM IFRAME) =====================
  const getMobilePreviewUrl = () => new URL('mobile.html?preview=1', window.location.href).href;
  window.__qmsLockPreview = (f) => {
    try {
      const w = f.contentWindow, d = f.contentDocument; if (!w || !d) return;
      w.open = () => { Q.notify('Link eksternal dikunci di dalam Preview Mobile.', 'info'); return null; };
      d.addEventListener('click', (e) => {
        const a = e.target.closest?.('a[href]');
        if (a && (a.target === '_blank' || a.target === '_top' || a.target === '_parent' || /index\.html/i.test(a.getAttribute('href') || ''))) {
          e.preventDefault(); e.stopPropagation(); Q.notify('Navigasi keluar dinonaktifkan di Preview.', 'info');
        }
        const btn = e.target.closest?.('button[onclick]');
        if (btn && /index\.html|location\.href|window\.open/i.test(btn.getAttribute('onclick') || '')) {
          e.preventDefault(); e.stopPropagation(); Q.notify('Tombol Desktop dinonaktifkan di dalam Preview.', 'info');
        }
      }, true);
    } catch (_) {}
  };

  // ===================== SHELL & NAVIGATION =====================
  const SHELL_HTML = `<section id="tab-qmaps-studio" class="hidden flex-1 flex-col min-w-0 min-h-0 bg-white overflow-hidden text-slate-800"><header class="qms-glass-header h-11 px-3 flex items-center justify-between gap-2 shrink-0 select-none"><span class="qms-bubble w-9 h-9 -top-3 left-[14%]" style="animation-delay:0s;"></span><span class="qms-bubble w-5 h-5 bottom-0.5 left-[29%]" style="animation-delay:1.1s;"></span><span class="qms-bubble w-11 h-11 -bottom-5 left-[48%]" style="animation-delay:2.2s;"></span><span class="qms-bubble w-4 h-4 top-1.5 left-[64%]" style="animation-delay:0.7s;"></span><span class="qms-bubble w-8 h-8 -top-2 right-[18%]" style="animation-delay:1.8s;"></span><span class="qms-bubble w-6 h-6 bottom-0 right-[6%]" style="animation-delay:2.9s;"></span><div class="relative z-10 flex items-center gap-2 min-w-0"><div id="qmsRyCubeWrap" class="qms-ry-wrap shrink-0" title="Q-MAPS Master Studio" onmouseenter="window.playPortalWakeupSound?.(true,null,null,'idle')"><img src="${RY_CUBE_PNG}" alt="RY Cube" class="qms-ry-img" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" /><span class="hidden text-xs font-black text-white">RY</span></div><span class="text-[12px] font-bold text-white drop-shadow-xs truncate">Q-MAPS Master Studio</span><span class="hidden sm:inline px-1.5 py-0.5 rounded bg-slate-950/50 border border-white/25 text-amber-300 text-[9px] font-bold">GITHUB • CF • APK</span></div><div class="relative z-10 flex items-center gap-1.5 shrink-0"><span class="gh-action-badge-slot hidden md:inline-flex"></span><button type="button" onclick="window.__asTogglePrev()" class="px-2.5 py-1 rounded border border-white/35 bg-white/15 hover:bg-white/25 text-white font-bold cursor-pointer">Preview</button><button type="button" onclick="window.switchTab && window.switchTab('utama')" class="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 border border-white/40 text-white font-bold cursor-pointer">R</button></div></header><div class="flex flex-1 min-h-0 overflow-hidden"><aside class="w-[122px] shrink-0 bg-white border-r border-slate-200 flex flex-col py-1 select-none overflow-y-auto"><nav id="asSideNav" class="space-y-0 px-1 font-medium text-slate-600"></nav></aside><div class="flex-1 flex flex-col min-w-0 bg-white overflow-hidden"><div id="asSubTabs" class="flex items-center gap-1 px-3 border-b border-slate-200 bg-white shrink-0 h-8 font-semibold overflow-x-auto"></div><div id="asContent" class="flex-1 overflow-auto p-2.5 bg-white"></div></div><aside id="asRightPane" class="hidden shrink-0 border-l border-slate-200 bg-[#020817] flex flex-col overflow-hidden" style="width:360px;"><div class="px-2.5 py-1 bg-slate-900 border-b border-slate-700 flex items-center justify-between text-[9.5px] text-sky-200 shrink-0"><span>📱 mobile.html (Isolated Preview)</span><div class="flex gap-1"><button type="button" onclick="window.__asReloadPrev()" class="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white cursor-pointer">↻</button><button type="button" onclick="window.__asTogglePrev()" class="px-1.5 py-0.5 rounded bg-rose-700 hover:bg-rose-600 text-white cursor-pointer">✕</button></div></div><iframe id="asPreviewFrame" class="w-full flex-1 border-0 bg-[#020817]" sandbox="allow-scripts allow-same-origin allow-forms allow-modals" onload="window.__qmsLockPreview(this)" src="about:blank"></iframe></aside></div></section>`;
  const NAV_ITEMS = [{ id:'github', label:'GitHub IDE' }, { id:'cloudflare', label:'Cloudflare' }, { id:'action', label:'Action' }, { id:'speed', label:'Speed' }, { id:'storage', label:'Storage' }, { sep:true }, { id:'manage', label:'Manage (APK)' }];

  Q.renderSideNav = () => { const el = document.getElementById('asSideNav'); if (!el) return; el.innerHTML = NAV_ITEMS.map(it => it.sep ? '<div class="my-1 border-t border-slate-200"></div>' : `<button type="button" onclick="window.__asNav('${it.id}')" class="w-full flex items-center gap-1.5 px-2 py-0.5 rounded-md text-left cursor-pointer ${nav === it.id ? 'bg-[#e8f0fe] text-[#1967d2] font-semibold' : 'hover:bg-slate-100 text-slate-600'}">${ARROW_SVG}<span class="truncate">${it.label}</span></button>`).join(''); };
  Q.renderSubTabs = () => { const el = document.getElementById('asSubTabs'); if (!el) return; const tabs = SUB_TABS[nav] || []; el.classList.toggle('hidden', !tabs.length); el.innerHTML = tabs.map(t => `<button type="button" onclick="window.__asSub('${t.id}')" class="h-full px-3 border-b-2 cursor-pointer whitespace-nowrap ${subTab === t.id ? 'border-[#1a73e8] text-[#1a73e8]' : 'border-transparent text-slate-500'}">${t.label}</button>`).join(''); };
  Q.renderContent = () => {
    const el = document.getElementById('asContent'); if (!el) return; if (nav !== 'storage') stopStoAuto();
    const isIdeFull = (nav === 'github' && subTab === 'editor') || (nav === 'cloudflare' && ['d1','r2'].includes(subTab));
    el.className = isIdeFull ? 'flex-1 flex flex-col min-h-0 overflow-hidden p-2.5 bg-white' : 'flex-1 overflow-auto p-2.5 bg-white';
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = `[MASTER STUDIO] System > ${nav.charAt(0).toUpperCase() + nav.slice(1)}`;
    if (nav === 'github' && typeof Q.renderGithubPanel === 'function') return Q.renderGithubPanel(el, subTab);
    if (nav === 'cloudflare' && typeof Q.renderCloudflarePanel === 'function') return Q.renderCloudflarePanel(el, subTab);
    if (nav === 'action') return renderActionPanel(el);
    if (nav === 'storage') return renderStoragePanel(el);
    if (nav === 'speed') return typeof window.openStudioSpeedView === 'function' ? window.openStudioSpeedView() : (el.innerHTML = '<div class="p-4 text-slate-500">Speed Monitor module is loading...</div>');
    if (nav === 'manage' && subTab === 'deploy') return renderDeployPanel(el);
    if (nav === 'manage' && subTab === 'backup') { el.innerHTML = `<div class="flex gap-2"><button type="button" onclick="QMS.downloadTextFile('qmaps-studio.json', JSON.stringify(JSON.parse(localStorage.getItem('${STATE_KEY}')||'{}'), null, 2), 'application/json')" class="px-4 py-1.5 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">⬇ Export JSON</button><button type="button" onclick="window.__asResetStudio()" class="px-4 py-1.5 rounded bg-rose-100 text-rose-700 font-bold cursor-pointer">↺ Reset Default</button></div>`; return; }
    el.innerHTML = `<div class="p-4 border rounded text-slate-500">Panel <b>${Q.esc(nav.toUpperCase())} / ${Q.esc(subTab.toUpperCase())}</b> aktif.</div>`;
  };
  Q.renderAll = () => { Q.renderSideNav(); Q.renderSubTabs(); Q.renderContent(); };

  window.openStudioActionView = () => window.__asNav('action'); window.openStudioStorageView = () => window.__asNav('storage');
  window.__asNav = (n) => { stopStoAuto(); document.getElementById('qmsSpeedPane')?.remove(); document.querySelectorAll('[data-qms-spd-hidden]').forEach((ch) => { ch.style.display = ch.getAttribute('data-qms-spd-prev-display') || ''; ch.removeAttribute('data-qms-spd-hidden'); ch.removeAttribute('data-qms-spd-prev-display'); }); nav = n; subTab = SUB_TABS[n]?.[0]?.id || ''; Q.renderAll(); };
  window.__asSub = (s) => { subTab = s; Q.renderSubTabs(); Q.renderContent(); };
  window.__asReloadPrev = () => { const f = document.getElementById('asPreviewFrame'); if (f && previewOpen) f.src = `${getMobilePreviewUrl()}&_t=${Date.now()}`; };
  window.__asTogglePrev = () => { previewOpen = !previewOpen; document.getElementById('asRightPane')?.classList.toggle('hidden', !previewOpen); const f = document.getElementById('asPreviewFrame'); if (f) f.src = previewOpen ? `${getMobilePreviewUrl()}&_t=${Date.now()}` : 'about:blank'; };
  window.__asToggleDeploy = () => { st.app.deployed = !(st.app.deployed !== false); Q.saveState(); Q.renderContent(); };
  window.__asResetStudio = () => { if (!confirm('Reset Studio to default?')) return; st = ensureDefaults(DEFAULT_STATE); Q.saveState(); Q.renderAll(); };
  window.__dpSetAndroid = (k, v) => { st.deploy.android[k] = v; Q.saveState(); }; window.__dpSetIos = (k, v) => { st.deploy.ios[k] = v; Q.saveState(); };
  window.__dpDownloadCap = () => Q.downloadTextFile('capacitor.config.json', buildCapacitorConfig(), 'application/json');
  window.__dpDownloadManifest = () => Q.downloadTextFile('manifest.json', buildPwaManifest(), 'application/json');
  window.__dpDownloadWorkflow = () => Q.downloadTextFile('build-apk.yml', buildGithubApkWorkflowYaml(), 'text/yaml');
  window.__dpPushWorkflow = async () => {
    if (typeof window.__qmsGhPutRawFile !== 'function') return Q.notify('GitHub module not ready.', 'warning');
    try { await window.__qmsGhPutRawFile('.github/workflows/build-apk.yml', buildGithubApkWorkflowYaml(), `Add/Update APK build workflow v${st.deploy.android.versionNumber}`); Q.notify('Workflow build-apk.yml pushed to GitHub!', 'success'); window.__qmsStartGhActionPolling?.(); }
    catch (e) { Q.notify(e.message, 'error'); }
  };

  window.__qmsOpenStudioImpl = function () {
    if (!isAllowed()) return Q.notify('Master Studio access is restricted to NIK 20210005.', 'warning');
    window.hideAllWorkspaceSections?.(); injectStudioStyle();
    if (!injected) { const m = document.querySelector('#appShell main'); if (!m) return; m.insertAdjacentHTML('beforeend', SHELL_HTML); injected = true; }
    const sec = document.getElementById('tab-qmaps-studio'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    startStudioCubeSparks(); Q.renderAll();
  };
  window.openQmapsStudioModule = async () => {
    try { if (!__filesReady) { await Promise.all(FILES.map(loadOne)); __filesReady = true; } document.getElementById('qmsLoaderErrBox')?.remove(); window.__qmsOpenStudioImpl(); }
    catch (err) { console.error('[QMS MASTER ERROR]', err); showLoaderError(err?.message || String(err)); }
  };
})();