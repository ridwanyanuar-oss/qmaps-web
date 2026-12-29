// =========================================================================
// QMAPS MASTER STUDIO — MODULAR LOADER (CLEAN SIDEBAR: ARROW ICONS)
// File: qmaps/js/qmaps-studio.js
// =========================================================================
(function () {
  window.__QMAPS_STUDIO_LOADED__ = true;
  const FILES = [
    'js/qmaps-studio-core.js', 'js/qmaps-studio-data.js', 'js/qmaps-studio-ux.js',
    'js/qmaps-studio-github.js', 'js/qmaps-studio-cf.js', 'js/sdv-download.js',
    'js/qmaps-studio-speed-monitor.js'
  ];
  const LANG_META = { JavaScript:'#F59E0B', HTML:'#EF4444', CSS:'#3B82F6', JSON:'#10B981', Media:'#8B5CF6', Other:'#64748B' };
  const REMOVED_MENUS = ['home', 'info', 'data', 'ux'];
  const ARROW_SVG = `<svg class="qms-arrow w-2.5 h-2.5 shrink-0 text-[#1E3A5F]" viewBox="0 0 10 10" fill="currentColor"><path d="M2 1.2L8.4 5 2 8.8V1.2z"/></svg>`;
  let __qmsObs = null, __qmsNavBound = false;

  const loadOne = (src) => typeof window.loadExternalScriptOnce === 'function'
    ? window.loadExternalScriptOnce(src)
    : new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(`Failed to load: ${src}`)); document.head.appendChild(s); });
  const fmtBytes = (b) => { const n = Number(b) || 0; return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`; };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

  function showLoaderError(msg) {
    const m = document.querySelector('#appShell main'); if (!m) return;
    let b = document.getElementById('qmsLoaderErrBox'); if (!b) { b = document.createElement('div'); b.id = 'qmsLoaderErrBox'; m.appendChild(b); }
    b.className = 'm-4 p-4 rounded border border-rose-300 bg-rose-50 text-rose-800 text-xs font-mono space-y-1';
    b.innerHTML = `<div class="font-bold text-sm">✕ Failed to open Q-MAPS Master Studio</div><div>${esc(msg)}</div>`;
  }
  const findStudioRoot = () => document.querySelector('#tab-qmaps-studio, #qmapsStudioSection, [id*="qms"][id*="Root"], [id*="studio" i]:not(#sidebarQmapsStudioItem)') || document.querySelector('#appShell main');
  function findStudioLayout() {
    const nav = document.getElementById('asSideNav'), root = document.getElementById('tab-qmaps-studio');
    const sidebar = nav ? (nav.closest('aside') || nav.parentElement) : null;
    if (!sidebar?.parentElement) return null;
    const contentPane = [...sidebar.parentElement.children].find((c) => c !== sidebar && c.tagName !== 'SCRIPT' && c.tagName !== 'HEADER') || root?.querySelector('main');
    return contentPane ? { sidebar, contentPane } : null;
  }

  const BTN_BASE = 'w-full px-3 py-2 rounded-lg text-left text-[12px] flex items-center gap-2.5 cursor-pointer transition';
  const setExtraBtnActive = (id, on, onCls, offCls) => { const b = document.getElementById(id); if (b) b.className = on ? onCls : offCls; };
  const resetExtraBtnStyles = (activeId = '') => {
    setExtraBtnActive('btnActionListStudio', activeId === 'btnActionListStudio', `${BTN_BASE} font-bold bg-blue-50 text-[#1E3A5F]`, `${BTN_BASE} font-medium text-slate-700 hover:bg-blue-50 hover:text-[#1E3A5F]`);
    setExtraBtnActive('btnSpeedMonitorStudio', activeId === 'btnSpeedMonitorStudio', `${BTN_BASE} font-bold bg-blue-50 text-[#1E3A5F]`, `${BTN_BASE} font-medium text-slate-700 hover:bg-blue-50 hover:text-[#1E3A5F]`);
    setExtraBtnActive('btnStorageStudio', activeId === 'btnStorageStudio', `${BTN_BASE} font-bold bg-blue-50 text-[#1E3A5F]`, `${BTN_BASE} font-medium text-slate-700 hover:bg-blue-50 hover:text-[#1E3A5F]`);
  };
  function restoreStudioContent() {
    ['qmsActionPane', 'qmsSpeedPane', 'qmsStoragePane'].forEach((id) => document.getElementById(id)?.remove());
    document.querySelectorAll('[data-qms-act-hidden]').forEach((ch) => { ch.style.display = ch.getAttribute('data-qms-act-prev-display') || ''; ch.removeAttribute('data-qms-act-hidden'); ch.removeAttribute('data-qms-act-prev-display'); });
    resetExtraBtnStyles('');
  }
  function hideBaseContent(contentPane) {
    restoreStudioContent();
    [...contentPane.children].forEach((ch) => { ch.setAttribute('data-qms-act-prev-display', ch.style.display || ''); ch.setAttribute('data-qms-act-hidden', '1'); ch.style.display = 'none'; });
  }
  function bindGlobalNavRestore() {
    if (__qmsNavBound) return; __qmsNavBound = true;
    document.addEventListener('click', (e) => {
      if (!document.getElementById('qmsActionPane') && !document.getElementById('qmsStoragePane')) return;
      const btn = e.target.closest('button, a');
      if (!btn || ['btnActionListStudio', 'btnSpeedMonitorStudio', 'btnStorageStudio'].includes(btn.id)) return;
      if (btn.closest('#qmsActionPane, #qmsStoragePane, #qmsSdvConfirmModal')) return;
      if (findStudioLayout()?.sidebar.contains(btn)) restoreStudioContent();
    }, true);
  }

  // ===================== CLEANUP HOME/INFO/DATA/UX & UNIFORM ARROW ICONS =====================
  function pruneRemovedMenusAndPanels() {
    const layout = findStudioLayout(); if (!layout) return;
    layout.sidebar.querySelectorAll('button, a, [role="button"], li').forEach((el) => {
      const txt = (el.textContent || '').trim().toLowerCase();
      const target = el.tagName === 'LI' ? el : (el.closest('li') || el);
      if (REMOVED_MENUS.includes(txt)) target.remove();
    });
    // Hapus panel konten bawaan Home, Info, Data, UX
    ['home', 'info', 'data', 'ux'].forEach((k) => {
      layout.contentPane.querySelectorAll(`[data-as-panel="${k}"], [data-panel="${k}"], [id*="Panel"][id*="${k}" i], [id*="Pane"][id*="${k}" i], [id^="as${k[0].toUpperCase()}${k.slice(1)}"]`).forEach((p) => {
        if (!['qmsActionPane', 'qmsSpeedPane', 'qmsStoragePane'].includes(p.id)) p.remove();
      });
    });
    // Seragamkan seluruh ikon tombol sidebar menjadi panah biru tua
    layout.sidebar.querySelectorAll('button, a').forEach((btn) => {
      if (btn.querySelector('.qms-arrow')) return;
      const iconEl = btn.querySelector('svg, img, i, span:first-child');
      if (iconEl && iconEl.nextElementSibling) {
        iconEl.outerHTML = ARROW_SVG;
      } else {
        const label = (btn.textContent || '').replace(/^[^\w]+/, '').trim();
        if (label) btn.innerHTML = `${ARROW_SVG}<span>${esc(label)}</span>`;
      }
    });
  }

  // ===================== ACTION: SDV DOWNLOAD =====================
  window.closeSdvConfirmModal = () => document.getElementById('qmsSdvConfirmModal')?.remove();
  window.executeSdvDownloadConfirmed = () => { window.closeSdvConfirmModal(); if (typeof window.openSdvDownloadModal === 'function') window.openSdvDownloadModal(); };
  window.confirmSdvDownloadAction = () => {
    window.closeSdvConfirmModal();
    const w = document.createElement('div'); w.id = 'qmsSdvConfirmModal';
    w.className = 'fixed inset-0 z-[200] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4';
    w.onclick = (e) => { if (e.target === w) window.closeSdvConfirmModal(); };
    w.innerHTML = `<div class="w-full max-w-sm bg-white border border-slate-300 rounded-lg shadow-2xl overflow-hidden text-slate-800">
      <div class="px-4 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between"><span class="text-[12px] font-extrabold">Execution Confirmation</span><button type="button" onclick="window.closeSdvConfirmModal()" class="text-white/80 hover:text-white text-sm font-bold cursor-pointer">✕</button></div>
      <div class="p-4 space-y-1.5 text-[12px]"><div class="font-bold text-slate-900">Run SDV Download?</div><p class="text-[11px] text-slate-600">This will open the <b>SDV Download & Upload</b> module for Q-MAPS. Click <b>Execute</b> to continue or <b>Cancel</b> to abort.</p></div>
      <div class="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2"><button type="button" onclick="window.closeSdvConfirmModal()" class="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-md text-[11px] font-bold cursor-pointer">Cancel</button><button type="button" onclick="window.executeSdvDownloadConfirmed()" class="px-3.5 py-1.5 bg-[#1E3A5F] hover:bg-[#2B547E] text-white rounded-md text-[11px] font-bold cursor-pointer">Execute</button></div>
    </div>`;
    document.body.appendChild(w);
  };
  window.openStudioActionView = () => {
    const layout = findStudioLayout(); if (!layout) return; hideBaseContent(layout.contentPane);
    const pane = document.createElement('div'); pane.id = 'qmsActionPane';
    pane.className = 'w-full h-full flex flex-col gap-3 p-3 overflow-y-auto bg-[#F8FAFC] text-slate-800';
    pane.innerHTML = `<div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1.5 flex items-center justify-between"><span class="text-[12px] font-extrabold text-[#1E3A5F]">Action — Execution List</span><span class="text-[10px] font-semibold text-slate-500">1 Action available</span></div>
      <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs"><table class="w-full border-collapse text-[11px]"><thead class="bg-[#D9E2EC] text-[#1E3A5F] font-bold border-b border-slate-300"><tr><th class="px-3 py-1.5 text-left">Action</th><th class="px-3 py-1.5 text-left">Description</th><th class="px-3 py-1.5 text-right w-28">Run</th></tr></thead>
      <tbody class="divide-y divide-slate-200"><tr class="hover:bg-blue-50/50"><td class="px-3 py-2.5 font-bold text-slate-900">SDV Download</td><td class="px-3 py-2.5 text-slate-600">Run SDV Download & Upload process to Q-MAPS</td><td class="px-3 py-2.5 text-right"><button type="button" onclick="window.confirmSdvDownloadAction()" class="px-3 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white text-[10.5px] font-bold rounded-xs cursor-pointer">Run</button></td></tr></tbody></table></div>`;
    layout.contentPane.appendChild(pane); resetExtraBtnStyles('btnActionListStudio'); bindGlobalNavRestore();
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[MASTER STUDIO] System > Action';
  };

  // ===================== STORAGE + MEDIA & OTHER DETAILS =====================
  function isResourceLikelyUsed(rawUrl, initType) {
    const clean = (rawUrl || '').split('?')[0].toLowerCase(), fileName = clean.split('/').pop() || '';
    if (/\.(woff2?|ttf|otf|eot)$/.test(clean)) return { used:true, note:'Active font' };
    if (clean.includes('favicon')) return { used:true, note:'Browser tab icon' };
    if (clean.endsWith('.webmanifest') || clean.includes('manifest')) return { used:true, note:'PWA manifest' };
    if (initType === 'link' || initType === 'css') return { used:true, note:'CSS/Link reference' };
    if (fileName && document.documentElement.innerHTML.toLowerCase().includes(fileName)) return { used:true, note:'Present in DOM' };
    if (initType === 'audio' || /\.(mp3|wav|ogg)$/.test(clean)) return { used:true, note:'System audio' };
    return { used:false, note:'Not detected in DOM' };
  }
  function collectBrowserLangStats() {
    const map = { JavaScript:0, HTML:0, CSS:0, JSON:0, Media:0, Other:0 }, mediaItems = [], otherItems = [];
    map.HTML += new Blob([document.documentElement.outerHTML]).size;
    (performance.getEntriesByType?.('resource') || []).forEach((r) => {
      const fullUrl = r.name || '', url = fullUrl.split('?')[0].toLowerCase();
      const sz = r.encodedBodySize || r.transferSize || r.decodedBodySize || 0;
      if (sz <= 0) return;
      const type = r.initiatorType || '-', label = fullUrl.split('?')[0].split('/').pop() || fullUrl;
      if (url.endsWith('.js') || type === 'script') map.JavaScript += sz;
      else if (url.endsWith('.css') || type === 'css') map.CSS += sz;
      else if (url.endsWith('.html')) map.HTML += sz;
      else if (url.endsWith('.json') || type === 'fetch' || type === 'xmlhttprequest') map.JSON += sz;
      else if (/\.(png|jpe?g|gif|webp|svg|mp3|wav|ogg)$/.test(url)) {
        map.Media += sz; const st = isResourceLikelyUsed(fullUrl, type);
        mediaItems.push({ name:label, url:fullUrl, type, size:sz, used:st.used, note:st.note });
      } else {
        map.Other += sz; const st = isResourceLikelyUsed(fullUrl, type);
        otherItems.push({ name:label, url:fullUrl, type, size:sz, used:st.used, note:st.note });
      }
    });
    mediaItems.sort((a, b) => b.size - a.size); otherItems.sort((a, b) => b.size - a.size);
    return { map, mediaItems, otherItems };
  }
  function collectLocalStorageStats() {
    const items = []; let total = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), v = localStorage.getItem(k) || '', sz = new Blob([k + v]).size; total += sz; items.push({ key:k, size:sz }); } } catch (_) {}
    items.sort((a, b) => b.size - a.size); return { total, count:items.length, items };
  }
  function renderDonutSvg(entries, total) {
    if (!total) return '<div class="text-[11px] text-slate-400 py-8 text-center">No data available</div>';
    const R = 52, C = 2 * Math.PI * R; let offset = 0;
    const circles = entries.map(([lang, bytes]) => {
      const dash = (bytes / total) * C;
      const svg = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${LANG_META[lang] || '#64748B'}" stroke-width="20" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 70 70)"/>`;
      offset += dash; return svg;
    }).join('');
    return `<svg viewBox="0 0 140 140" class="w-36 h-36 shrink-0">${circles}<circle cx="70" cy="70" r="37" fill="#fff"/><text x="70" y="67" text-anchor="middle" font-size="11" font-weight="800" fill="#1E3A5F">${fmtBytes(total)}</text><text x="70" y="81" text-anchor="middle" font-size="8.5" font-weight="600" fill="#64748B">Total Assets</text></svg>`;
  }
  const renderDetailRows = (items, emptyMsg) => items.length
    ? items.map((it) => `<tr class="hover:bg-slate-50"><td class="px-2.5 py-1.5 font-mono text-slate-700 truncate max-w-[260px]" title="${esc(it.url)}">${esc(it.name)}</td><td class="px-2 py-1.5 text-slate-500">${esc(it.type)}</td><td class="px-2 py-1.5 text-center">${it.used ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[9.5px]">✓ IN USE</span>' : '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[9.5px]">✕ UNUSED / CHECK</span>'}</td><td class="px-2 py-1.5 text-slate-500 text-[10px]">${esc(it.note)}</td><td class="px-2.5 py-1.5 text-right font-mono font-semibold">${fmtBytes(it.size)}</td></tr>`).join('')
    : `<tr><td colspan="5" class="px-2.5 py-4 text-center text-slate-400">${emptyMsg}</td></tr>`;

  window.refreshStudioStorageView = async () => {
    const status = document.getElementById('qmsStoStatus'); if (status) status.textContent = 'Scanning...';
    const { map: langMap, mediaItems, otherItems } = collectBrowserLangStats(), ls = collectLocalStorageStats();
    let r2Files = [], r2Total = 0, r2Err = '';
    try {
      const res = await fetch('/api/sales_detail/archives?_t=' + Date.now(), { cache:'no-store' });
      if (res.ok) { const j = await res.json(); r2Files = Array.isArray(j?.files) ? j.files : []; r2Total = r2Files.reduce((s, f) => s + (Number(f.sizeBytes) || 0), 0); }
      else r2Err = `HTTP ${res.status}`;
    } catch (e) { r2Err = e.message || 'Failed to access R2'; }

    const langEntries = Object.entries(langMap).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const langTotal = langEntries.reduce((s, [, v]) => s + v, 0);
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setT('qmsStoTotalAll', fmtBytes(langTotal + ls.total + r2Total));
    setT('qmsStoAssetSize', fmtBytes(langTotal));
    setT('qmsStoR2Size', fmtBytes(r2Total)); setT('qmsStoR2Sub', r2Err || `${r2Files.length} archive files`);
    setT('qmsStoLsSize', fmtBytes(ls.total)); setT('qmsStoLsSub', `${ls.count} saved keys`);
    setT('qmsStoTopLang', langEntries[0] ? `${langEntries[0][0]} (${((langEntries[0][1] / (langTotal || 1)) * 100).toFixed(1)}%)` : '-');
    setT('qmsStoMediaCnt', `${mediaItems.length} items`); setT('qmsStoOtherCnt', `${otherItems.length} items`);
    if (status) status.textContent = `Updated ${new Date().toLocaleTimeString('en-US', { hour12:false })}`;

    const chartBox = document.getElementById('qmsStoChartBox');
    if (chartBox) {
      const bars = langEntries.map(([lang, bytes]) => {
        const pct = ((bytes / (langTotal || 1)) * 100).toFixed(1), col = LANG_META[lang] || '#64748B';
        return `<div class="space-y-0.5"><div class="flex justify-between text-[10.5px] font-bold"><span class="flex items-center gap-1.5 text-slate-700"><span class="w-2.5 h-2.5 rounded-xs inline-block" style="background:${col}"></span>${esc(lang)}</span><span class="font-mono text-slate-600">${fmtBytes(bytes)} • ${pct}%</span></div><div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full rounded-full" style="width:${pct}%;background:${col}"></div></div></div>`;
      }).join('');
      chartBox.innerHTML = `<div class="flex flex-col sm:flex-row items-center gap-4">${renderDonutSvg(langEntries, langTotal)}<div class="flex-1 w-full space-y-2">${bars || '<div class="text-[11px] text-slate-400">No resources detected.</div>'}</div></div>`;
    }
    const mb = document.getElementById('qmsStoMediaBody'); if (mb) mb.innerHTML = renderDetailRows(mediaItems, 'No Media resources found.');
    const ob = document.getElementById('qmsStoOtherBody'); if (ob) ob.innerHTML = renderDetailRows(otherItems, 'No Other resources found.');
    const r2Body = document.getElementById('qmsStoR2Body');
    if (r2Body) r2Body.innerHTML = r2Files.length
      ? r2Files.map((f) => `<tr class="hover:bg-slate-50"><td class="px-2.5 py-1.5 font-mono font-bold text-[#1E3A5F]">${esc(f.ym || f.key)}</td><td class="px-2.5 py-1.5 text-right font-mono">${fmtBytes(f.sizeBytes)}</td><td class="px-2.5 py-1.5 text-right text-slate-500">${esc(String(f.uploadedAt || '-').slice(0, 10))}</td></tr>`).join('')
      : `<tr><td colspan="3" class="px-2.5 py-4 text-center text-slate-400">${r2Err ? esc(r2Err) : 'No R2 archive files found.'}</td></tr>`;
    const lsBody = document.getElementById('qmsStoLsBody');
    if (lsBody) lsBody.innerHTML = ls.items.length
      ? ls.items.slice(0, 15).map((it) => `<tr class="hover:bg-slate-50"><td class="px-2.5 py-1.5 font-mono text-slate-700 truncate max-w-[200px]" title="${esc(it.key)}">${esc(it.key)}</td><td class="px-2.5 py-1.5 text-right font-mono font-semibold">${fmtBytes(it.size)}</td></tr>`).join('')
      : '<tr><td colspan="2" class="px-2.5 py-4 text-center text-slate-400">LocalStorage is empty.</td></tr>';
  };

  const buildDetailCard = (title, cntId, bodyId) => `
    <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs shrink-0">
      <div class="px-2.5 py-1.5 bg-[#D9E2EC] text-[#1E3A5F] text-[10.5px] font-extrabold border-b border-slate-300 flex justify-between"><span>${title}</span><span id="${cntId}" class="font-mono text-slate-600">0 items</span></div>
      <div class="overflow-x-auto max-h-64 overflow-y-auto"><table class="w-full text-[10.5px] border-collapse"><thead class="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200"><tr><th class="px-2.5 py-1 text-left">Resource / File</th><th class="px-2 py-1 text-left">Type</th><th class="px-2 py-1 text-center">Status</th><th class="px-2 py-1 text-left">Notes</th><th class="px-2.5 py-1 text-right">Size</th></tr></thead><tbody id="${bodyId}" class="divide-y divide-slate-100"></tbody></table></div>
    </div>`;

  window.openStudioStorageView = () => {
    const layout = findStudioLayout(); if (!layout) return; hideBaseContent(layout.contentPane);
    const pane = document.createElement('div'); pane.id = 'qmsStoragePane';
    pane.className = 'w-full h-full flex flex-col gap-2.5 p-3 overflow-y-auto bg-[#F8FAFC] text-slate-800';
    pane.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2"><span class="text-[12px] font-extrabold text-[#1E3A5F]">Storage & Language Composition</span><span id="qmsStoStatus" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-[9.5px] font-bold text-slate-500">Ready</span></div>
        <button type="button" onclick="window.refreshStudioStorageView()" class="px-2.5 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white text-[10.5px] font-bold rounded-xs cursor-pointer">Refresh</button>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <div class="bg-white border border-slate-300 border-t-2 border-t-[#1E3A5F] rounded-xs px-3 py-2"><div class="text-[9.5px] font-bold text-slate-500 uppercase">Total Storage</div><div id="qmsStoTotalAll" class="text-[16px] font-extrabold text-[#1E3A5F] font-mono">--</div><div class="text-[9.5px] text-slate-400">Assets + R2 + Local</div></div>
        <div class="bg-white border border-slate-300 border-t-2 border-t-amber-500 rounded-xs px-3 py-2"><div class="text-[9.5px] font-bold text-slate-500 uppercase">Primary Category</div><div id="qmsStoTopLang" class="text-[14px] font-extrabold text-amber-700 truncate">--</div><div id="qmsStoAssetSize" class="text-[9.5px] text-slate-400 font-mono">--</div></div>
        <div class="bg-white border border-slate-300 border-t-2 border-t-emerald-600 rounded-xs px-3 py-2"><div class="text-[9.5px] font-bold text-slate-500 uppercase">Cloudflare R2</div><div id="qmsStoR2Size" class="text-[16px] font-extrabold text-emerald-700 font-mono">--</div><div id="qmsStoR2Sub" class="text-[9.5px] text-slate-400">sales_detail archives</div></div>
        <div class="bg-white border border-slate-300 border-t-2 border-t-sky-600 rounded-xs px-3 py-2"><div class="text-[9.5px] font-bold text-slate-500 uppercase">LocalStorage</div><div id="qmsStoLsSize" class="text-[16px] font-extrabold text-sky-700 font-mono">--</div><div id="qmsStoLsSub" class="text-[9.5px] text-slate-400">--</div></div>
      </div>
      <div class="bg-white border border-slate-300 rounded-xs p-3 shadow-2xs shrink-0"><div class="text-[11px] font-extrabold text-[#1E3A5F] mb-2 pb-1 border-b border-slate-200">Programming Languages & Assets Breakdown (Browser Runtime)</div><div id="qmsStoChartBox"></div></div>
      ${buildDetailCard('"Media" Resource Details & Usage Status', 'qmsStoMediaCnt', 'qmsStoMediaBody')}
      ${buildDetailCard('"Other" Resource Details & Usage Status', 'qmsStoOtherCnt', 'qmsStoOtherBody')}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5 shrink-0">
        <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs"><div class="px-2.5 py-1.5 bg-[#D9E2EC] text-[#1E3A5F] text-[10.5px] font-extrabold border-b border-slate-300">Cloudflare R2 Archives</div><table class="w-full text-[10.5px] border-collapse"><thead class="bg-slate-50 text-slate-600 border-b border-slate-200"><tr><th class="px-2.5 py-1 text-left">Period</th><th class="px-2.5 py-1 text-right">Size</th><th class="px-2.5 py-1 text-right">Date</th></tr></thead><tbody id="qmsStoR2Body" class="divide-y divide-slate-100"></tbody></table></div>
        <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs"><div class="px-2.5 py-1.5 bg-[#D9E2EC] text-[#1E3A5F] text-[10.5px] font-extrabold border-b border-slate-300">Top 15 LocalStorage Keys</div><table class="w-full text-[10.5px] border-collapse"><thead class="bg-slate-50 text-slate-600 border-b border-slate-200"><tr><th class="px-2.5 py-1 text-left">Key</th><th class="px-2.5 py-1 text-right">Size</th></tr></thead><tbody id="qmsStoLsBody" class="divide-y divide-slate-100"></tbody></table></div>
      </div>`;
    layout.contentPane.appendChild(pane); resetExtraBtnStyles('btnStorageStudio'); bindGlobalNavRestore();
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[MASTER STUDIO] System > Storage';
    window.refreshStudioStorageView();
  };

  // ===================== SIDEBAR INJECTION =====================
  function attachStudioExtraButtons() {
    document.getElementById('btnSdvDownloadStudio')?.remove(); document.getElementById('qmsSdvFloatingDock')?.remove();
    const root = findStudioRoot(); if (!root) return false;
    const hasAct = Boolean(document.getElementById('btnActionListStudio')), hasSpd = Boolean(document.getElementById('btnSpeedMonitorStudio')), hasSto = Boolean(document.getElementById('btnStorageStudio'));
    if (!hasAct || !hasSpd || !hasSto) {
      const cfItem = [...root.querySelectorAll('button, a, [role="button"], li')].find((el) => { const t = (el.textContent || '').trim().toLowerCase(); return t === 'cloudflare' || (t.includes('cloudflare') && el.children.length <= 2); });
      if (cfItem) {
        const target = cfItem.tagName === 'LI' ? cfItem : (cfItem.closest('li') || cfItem);
        const wrap = (html) => target.tagName === 'LI' ? `<li class="list-none">${html}</li>` : html;
        let markup = '';
        if (!hasAct) markup += wrap(`<button id="btnActionListStudio" type="button" onclick="window.openStudioActionView()" title="Action List" class="${BTN_BASE} ${document.getElementById('qmsActionPane') ? 'font-bold bg-blue-50 text-[#1E3A5F]' : 'font-medium text-slate-700 hover:bg-blue-50 hover:text-[#1E3A5F]'}">${ARROW_SVG}<span>Action</span></button>`);
        if (!hasSpd) markup += wrap(`<button id="btnSpeedMonitorStudio" type="button" onclick="window.openStudioSpeedView()" title="Cloudflare & GitHub Speed" class="${BTN_BASE} ${document.getElementById('qmsSpeedPane') ? 'font-bold bg-blue-50 text-[#1E3A5F]' : 'font-medium text-slate-700 hover:bg-blue-50 hover:text-[#1E3A5F]'}">${ARROW_SVG}<span>Speed</span></button>`);
        if (!hasSto) markup += wrap(`<button id="btnStorageStudio" type="button" onclick="window.openStudioStorageView()" title="Storage & Language Composition" class="${BTN_BASE} ${document.getElementById('qmsStoragePane') ? 'font-bold bg-blue-50 text-[#1E3A5F]' : 'font-medium text-slate-700 hover:bg-blue-50 hover:text-[#1E3A5F]'}">${ARROW_SVG}<span>Storage</span></button>`);
        if (markup) target.insertAdjacentHTML('afterend', markup);
      }
    }
    pruneRemovedMenusAndPanels();
    return true;
  }
  function startSidebarObserver() {
    if (__qmsObs) __qmsObs.disconnect(); const root = findStudioRoot(); if (!root) return; let queued = false;
    __qmsObs = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; attachStudioExtraButtons(); }); });
    __qmsObs.observe(root, { childList:true, subtree:true });
  }
  window.openQmapsStudioModule = async () => {
    try {
      for (const src of FILES) await loadOne(src);
      document.getElementById('qmsLoaderErrBox')?.remove();
      if (typeof window.__qmsOpenStudioImpl !== 'function') throw new Error('Function __qmsOpenStudioImpl not found in qmaps-studio-core.js');
      window.__qmsOpenStudioImpl();
      setTimeout(() => { attachStudioExtraButtons(); startSidebarObserver(); window.openStudioStorageView(); }, 80);
    } catch (err) { console.error('[QMS LOADER ERROR]', err); showLoaderError(err?.message || String(err)); }
  };
})();