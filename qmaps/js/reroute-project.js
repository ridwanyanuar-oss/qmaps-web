// =========================================================================
// QMAPS MODULE: REROUTE PROJECT — INTEGRASI PENUH MODUL GIS EXISTING
// File: qmaps/js/reroute-project.js
// Memanggil langsung: gis-spatial-table.js, spatial-gis.js, gis-ai-cluster.js
// =========================================================================
(function () {
  if (window.__QMAPS_REROUTE_PROJECT_LOADED__) return;
  window.__QMAPS_REROUTE_PROJECT_LOADED__ = true;

  const CUST_API_URL = '/api/cust_detail', PROJECT_API_URL = '/api/reroute_projects', SYNC_TOKEN = 'QMAPS_SYNC_2027', MAX_VISIBLE_OPTS = 150;
  const FILTER_DEFS = [
    { id:'rrFilterAmo', label:'AMO', key:'amo', placeholder:'Cari AMO...' },
    { id:'rrFilterWh', label:'WH', key:'ws_name', placeholder:'Cari WH...' },
    { id:'rrFilterCh', label:'CH', key:'ch', placeholder:'Cari CH...' },
    { id:'rrFilterLeader', label:'LEADER', key:'leader_name', placeholder:'Cari Leader...' },
    { id:'rrFilterRegion', label:'REGION', key:'region', placeholder:'Cari Region...' }
  ];
  const EDITABLE_COLS = [
    { key:'ws_name', label:'WH', width:'95px' }, { key:'ch', label:'CH', width:'50px' },
    { key:'region', label:'Region', width:'58px' }, { key:'cycle', label:'Cycle', width:'105px' },
    { key:'leader_name', label:'Leader', width:'110px' }, { key:'sr_nik', label:'SR NIK', width:'78px' },
    { key:'sr_name', label:'SR Name', width:'110px' }, { key:'kpp_status', label:'KPP', width:'68px' }
  ];
  const PALETTE = ['#2563EB','#DC2626','#059669','#D97706','#7C3AED','#0891B2','#DB2777','#65A30D','#EA580C','#4F46E5','#0D9488','#BE123C','#9333EA','#0284C7','#CA8A04','#16A34A','#E11D48','#475569'];
  const CYCLE_ORDER = ['SENIN GANJIL','SELASA GANJIL','RABU GANJIL','KAMIS GANJIL','JUMAT GANJIL','SABTU GANJIL','SENIN GENAP','SELASA GENAP','RABU GENAP','KAMIS GENAP','JUMAT GENAP','SABTU GENAP'];

  const filterOptions = {}, filterSelected = {};
  FILTER_DEFS.forEach(f => { filterOptions[f.id] = []; filterSelected[f.id] = new Set(); });

  let custAllRows = [], custMatchedRows = [], projectList = [], activeProject = null, isDirtyProject = false;
  let rrLeafletMap = null, rrBaseTileOsm = null, rrBaseTileSat = null, rrLayerGroup = null, rrLastBounds = [];
  let rrViewMode = 'map', rrBaseLayer = 'osm', gisBridgeActive = false, liveContextBackup = null;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const fmtNum = n => (Number(n) || 0).toLocaleString('id-ID');
  const setStatusBadgeText = txt => { const el = document.getElementById('rrStatusBadge'); if (el) el.textContent = txt; };
  const getCurrentUserLabel = () => { try { const u = window.state?.currentUser || JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); return u ? `${u.name || u.nik || ''}` : ''; } catch (_) { return ''; } };
  const parseLatlong = raw => { const m = String(raw || '').trim().match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/); if (!m) return null; const lat = parseFloat(m[1]), lng = parseFloat(m[2]); return (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ? { lat, lng } : null; };

  function ensureHelperGlobals() {
    if (typeof window.calcDistanceMeters !== 'function') {
      window.calcDistanceMeters = (lat1, lng1, lat2, lng2) => {
        const R = 6371000, rad = d => (d * Math.PI) / 180, dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };
    }
    if (typeof window.formatDistanceText !== 'function') window.formatDistanceText = m => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
  }

  function buildCurvedLatLngs(p1, p2, curv = 0.14, segs = 8) {
    const dLat = p2.lat - p1.lat, dLng = p2.lng - p1.lng, cLat = (p1.lat + p2.lat) / 2 - dLng * curv, cLng = (p1.lng + p2.lng) / 2 + dLat * curv, pts = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs, o = 1 - t; pts.push([o * o * p1.lat + 2 * o * t * cLat + t * t * p2.lat, o * o * p1.lng + 2 * o * t * cLng + t * t * p2.lng]); }
    return pts;
  }

  function ensureLeafletLoaded() {
    if (typeof window.L?.map === 'function') return Promise.resolve(true);
    if (!document.getElementById('qmaps-leaflet-css')) { const l = document.createElement('link'); l.id = 'qmaps-leaflet-css'; l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); }
    return new Promise(res => {
      if (document.getElementById('qmaps-leaflet-js')) { const t = setInterval(() => { if (typeof window.L !== 'undefined') { clearInterval(t); res(true); } }, 60); setTimeout(() => { clearInterval(t); res(typeof window.L !== 'undefined'); }, 5000); return; }
      const s = document.createElement('script'); s.id = 'qmaps-leaflet-js'; s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s);
    });
  }

  async function loadExistingGisScripts() {
    for (const src of ['js/gis-spatial-table.js?v=202612291757','js/spatial-gis.js?v=202612291757','js/gis-ai-cluster.js?v=202612291757']) {
      if (typeof window.loadExternalScriptOnce === 'function') { try { await window.loadExternalScriptOnce(src); } catch (_) {} }
      else await new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = r; s.onerror = r; document.head.appendChild(s); });
    }
  }

  function buildAdapterOutletsFromProject() {
    if (!activeProject || !Array.isArray(activeProject.rows)) return [];
    return activeProject.rows.map((r, idx) => {
      const c = parseLatlong(r.latlong);
      return {
        id:String(r.customer || `RR_${idx + 1}`).trim(), __rrIdx:idx, customer:r.customer || '', company:r.company || '', name:r.company || r.customer || '',
        amo:r.amo || '', wh:r.ws_name || '', reg:String(r.region || '').trim().toUpperCase(), channel:r.ch || '', category:r.ch || '',
        cycle:r.cycle || '', kppStatus:r.kpp_status || '', srName:r.sr_name || '', srNik:r.sr_nik || '', leader:r.leader_name || '',
        phone:r.phone || '', address:r.address || '', city:r.city || '', rtw:r.rtw || '', lat:c ? c.lat : null, lng:c ? c.lng : null, latlong:r.latlong || ''
      };
    });
  }

  function syncAdapterOutletsBackToProject() {
    const src = Array.isArray(window.__RR_ACTIVE_OUTLETS__) ? window.__RR_ACTIVE_OUTLETS__ : (Array.isArray(window.state?.outlets) ? window.state.outlets : []);
    if (!activeProject || !src.length) return;
    src.forEach(o => {
      const r = o.__rrIdx !== undefined ? activeProject.rows[o.__rrIdx] : null; if (!r) return;
      r.amo = o.amo || r.amo || ''; r.ws_name = o.wh || r.ws_name || ''; r.region = o.reg || r.region || '';
      r.ch = o.channel || o.category || r.ch || ''; r.cycle = o.cycle || r.cycle || ''; r.kpp_status = o.kppStatus || r.kpp_status || '';
      r.sr_name = o.srName || r.sr_name || ''; r.sr_nik = o.srNik || r.sr_nik || ''; r.leader_name = o.leader || r.leader_name || '';
      r.company = o.company || o.name || r.company || ''; r.phone = o.phone || r.phone || ''; r.city = o.city || r.city || ''; r.address = o.address || r.address || ''; r.rtw = o.rtw || r.rtw || '';
    });
    window.markRerouteDirty();
  }

  function activateGisBridge() {
    ensureHelperGlobals();
    if (!gisBridgeActive) {
      liveContextBackup = {
        gojekMap:window.gojekMap,
        outlets:(typeof state !== 'undefined' && state) ? state.outlets : window.state?.outlets,
        renderOutletsOnMap:window.renderOutletsOnMap,
        focusOutletOnMap:window.focusOutletOnMap
      };
      gisBridgeActive = true;
    }
    const rrOutlets = buildAdapterOutletsFromProject();
    window.__QMAPS_ACTIVE_GIS_CONTEXT__ = 'reroute';
    window.__RR_ACTIVE_PROJECT_NAME__ = activeProject?.project_name || 'Reroute_Project';
    window.__RR_ACTIVE_OUTLETS__ = rrOutlets;
    window.gojekMap = rrLeafletMap;
    if (typeof state !== 'undefined' && state) state.outlets = rrOutlets;
    if (window.state) window.state.outlets = rrOutlets;
    window.renderOutletsOnMap = () => renderRerouteGisMap(false);
    window.focusOutletOnMap = idStr => {
      const f = (window.__RR_ACTIVE_OUTLETS__ || []).find(o => String(o.id) === String(idStr));
      if (f && f.lat !== null && f.lng !== null && rrLeafletMap) rrLeafletMap.flyTo([f.lat, f.lng], Math.max(rrLeafletMap.getZoom(), 16), { animate:true, duration:0.5 });
    };
    setStatusBadgeText(`Project Aktif: ${window.__RR_ACTIVE_PROJECT_NAME__} (${fmtNum(rrOutlets.length)} Outlet)`);
  }

  function restoreGisBridge() {
    if (!gisBridgeActive || !liveContextBackup) return;
    window.__QMAPS_ACTIVE_GIS_CONTEXT__ = null; window.__RR_ACTIVE_PROJECT_NAME__ = null; window.__RR_ACTIVE_OUTLETS__ = null;
    window.closeQgisLayerStylingPanel?.(); window.clearSpatialSelection?.();
    window.gojekMap = liveContextBackup.gojekMap;
    if (typeof state !== 'undefined' && state) state.outlets = liveContextBackup.outlets;
    if (window.state) window.state.outlets = liveContextBackup.outlets;
    window.renderOutletsOnMap = liveContextBackup.renderOutletsOnMap;
    window.focusOutletOnMap = liveContextBackup.focusOutletOnMap;
    liveContextBackup = null; gisBridgeActive = false;
    setStatusBadgeText(`${fmtNum(custAllRows.length)} Outlet • ${projectList.length} Project`);
  }

  window.saveRerouteChangesFromGis = async () => {
    syncAdapterOutletsBackToProject(); renderEditorTable(); await window.saveActiveRerouteProject();
    window.spatialDirtyOutletIds?.clear(); window.__QGIS_CORE__?.updateSpatialSelectionBadge?.();
  };
  window.openRerouteGisStylingPanel = async () => {
    await loadExistingGisScripts(); activateGisBridge();
    if (typeof window.openQgisLayerStylingPanel === 'function') await window.openQgisLayerStylingPanel();
    else window.showToast?.('Modul spatial-gis.js belum termuat.', 'warning');
  };

  // MULTI-SELECT DROPDOWN
  const buildMultiSelectHtml = def => `
    <div class="relative w-full" data-rr-ms="${def.id}">
      <button type="button" onclick="window.toggleRrMultiDropdown('${def.id}',event)" class="w-full px-2 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-xs text-[10px] text-left flex items-center justify-between gap-1 cursor-pointer focus:outline-none focus:border-blue-500">
        <span id="${def.id}_label" class="truncate text-slate-700">ALL</span><span class="text-[8px] text-slate-400 shrink-0">▼</span>
      </button>
      <div id="${def.id}_panel" class="hidden absolute left-0 right-0 top-full mt-0.5 z-50 bg-white border border-slate-300 rounded-xs shadow-xl min-w-[190px]">
        <div class="p-1.5 bg-slate-50 border-b border-slate-200">
          <input type="text" id="${def.id}_search" oninput="window.renderRrMultiOptions('${def.id}')" placeholder="${esc(def.placeholder)}" class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500"/>
          <div class="flex items-center justify-between mt-1 px-0.5 text-[9px] font-bold">
            <button type="button" onclick="window.setAllRrMultiOptions('${def.id}',true)" class="text-blue-600 hover:underline cursor-pointer">Pilih Semua</button>
            <button type="button" onclick="window.setAllRrMultiOptions('${def.id}',false)" class="text-rose-600 hover:underline cursor-pointer">Reset (ALL)</button>
          </div>
        </div>
        <div id="${def.id}_list" class="max-h-44 overflow-y-auto py-1 text-[10px] divide-y divide-slate-100"></div>
      </div>
    </div>`;

  const closeAllRrDropdowns = (exceptId = '') => FILTER_DEFS.forEach(f => { if (f.id !== exceptId) document.getElementById(`${f.id}_panel`)?.classList.add('hidden'); });
  const updateRrMultiLabel = id => {
    const lbl = document.getElementById(`${id}_label`), sel = filterSelected[id]; if (!lbl) return;
    if (!sel || !sel.size) { lbl.textContent = 'ALL'; lbl.className = 'truncate text-slate-700'; }
    else { lbl.textContent = sel.size === 1 ? [...sel][0] : `${sel.size} dipilih`; lbl.className = 'truncate font-bold text-blue-700'; }
  };
  window.toggleRrMultiDropdown = (id, ev) => {
    ev?.stopPropagation(); const panel = document.getElementById(`${id}_panel`); if (!panel) return;
    const open = panel.classList.contains('hidden'); closeAllRrDropdowns(id); panel.classList.toggle('hidden', !open);
    if (open) { window.renderRrMultiOptions(id); setTimeout(() => document.getElementById(`${id}_search`)?.focus(), 30); }
  };
  window.renderRrMultiOptions = id => {
    const el = document.getElementById(`${id}_list`); if (!el) return;
    const q = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase(), opts = filterOptions[id] || [], sel = filterSelected[id];
    const list = q ? opts.filter(v => v.toUpperCase().includes(q)) : opts;
    if (!list.length) { el.innerHTML = `<div class="px-2 py-2 text-center text-slate-400">Tidak ditemukan</div>`; return; }
    el.innerHTML = list.slice(0, MAX_VISIBLE_OPTS).map(v => `<label class="flex items-center gap-2 px-2 py-1 hover:bg-sky-50 cursor-pointer select-none"><input type="checkbox" ${sel.has(v)?'checked':''} data-rr-id="${esc(id)}" data-rr-val="${esc(v)}" onchange="window.toggleRrMultiItem(this.dataset.rrId,this.dataset.rrVal,this.checked)" class="w-3 h-3 rounded-xs border-slate-300 text-blue-600 cursor-pointer shrink-0"/><span class="truncate text-slate-700" title="${esc(v)}">${esc(v)}</span></label>`).join('')
      + (list.length > MAX_VISIBLE_OPTS ? `<div class="px-2 py-1 text-center text-[9px] text-slate-500 bg-slate-50">Menampilkan ${MAX_VISIBLE_OPTS} dari ${list.length}. Ketik untuk mempersempit.</div>` : '');
  };
  window.toggleRrMultiItem = (id, val, checked) => { checked ? filterSelected[id].add(val) : filterSelected[id].delete(val); updateRrMultiLabel(id); applyCopyFilter(); };
  window.setAllRrMultiOptions = (id, all) => {
    const sel = filterSelected[id];
    if (!all) sel.clear(); else { const q = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase(); (filterOptions[id] || []).forEach(v => { if (!q || v.toUpperCase().includes(q)) sel.add(v); }); }
    updateRrMultiLabel(id); window.renderRrMultiOptions(id); applyCopyFilter();
  };
  document.addEventListener('click', e => { if (!e.target.closest('[data-rr-ms]')) closeAllRrDropdowns(''); });

  const populateFilterOptions = () => FILTER_DEFS.forEach(d => {
    const u = new Set(); custAllRows.forEach(r => { const v = String(r[d.key] || '').trim().toUpperCase(); if (v && v !== '-') u.add(v); });
    filterOptions[d.id] = [...u].sort((a, b) => a.localeCompare(b, 'id')); updateRrMultiLabel(d.id);
  });
  const applyCopyFilter = () => {
    custMatchedRows = custAllRows.filter(r => FILTER_DEFS.every(d => !filterSelected[d.id].size || filterSelected[d.id].has(String(r[d.key] || '').trim().toUpperCase())));
    const cnt = document.getElementById('rrCopyPreviewCount'); if (cnt) cnt.textContent = `${fmtNum(custMatchedRows.length)} / ${fmtNum(custAllRows.length)} outlet terpilih`;
    const btn = document.getElementById('rrCopyCreateBtn'); if (btn) btn.disabled = !custMatchedRows.length;
  };
  window.generateAutoProjectName = () => {
    const w = [...filterSelected.rrFilterWh], r = [...filterSelected.rrFilterRegion], tag = r.length === 1 ? r[0] : (w.length === 1 ? w[0].replace(/_WH$/i, '') : 'ALL');
    const now = new Date(), ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const ex = new Set(projectList.map(p => String(p.project_name || '').trim().toUpperCase()));
    let seq = 1, cand = ''; do { cand = `REROUTE_${tag}_${ymd}_${String(seq++).padStart(2, '0')}`; } while (ex.has(cand.toUpperCase()));
    const inp = document.getElementById('rrNewProjectName'); if (inp) inp.value = cand; return cand;
  };

  // INJECT UI
  function injectSection() {
    if (document.getElementById('tab-reroute')) return;
    const mainEl = document.querySelector('#appShell main') || document.body, sec = document.createElement('section');
    sec.id = 'tab-reroute'; sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold text-[#2B547E]">▸ Reroute Project — GIS Map &amp; AI Cluster</span>
          <span id="rrStatusBadge" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-[9.5px] font-bold text-slate-600">Siap</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="window.refreshRerouteModule()" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Refresh</button>
          <button type="button" onclick="window.closeRerouteProject()" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>

      <div id="rrHomeView" class="flex-1 flex flex-col gap-2 min-h-0 overflow-hidden">
        <div class="bg-white border border-slate-300 rounded-xs p-2.5 shadow-2xs shrink-0 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[10.5px] font-extrabold text-[#1E3A5F] uppercase tracking-wide">1. Filtering Choice — Pilih Data dari Cust Detail Inquiry</span>
            <span id="rrCopyPreviewCount" class="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-mono font-bold">0 / 0 outlet terpilih</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 text-[10px]">
            ${FILTER_DEFS.map(d => `<div><label class="block font-bold text-slate-600 mb-0.5">${d.label}</label>${buildMultiSelectHtml(d)}</div>`).join('')}
          </div>
          <div class="pt-2 border-t border-slate-200 flex flex-wrap items-end gap-2">
            <div class="flex-1 min-w-[200px]">
              <label class="block text-[9.5px] font-bold text-slate-600 mb-0.5">Nama Project (unik, tidak boleh sama dengan List Project)</label>
              <div class="flex items-center gap-1">
                <input type="text" id="rrNewProjectName" placeholder="Contoh: REROUTE_BJM_20261227_01" class="flex-1 px-2 py-1 border border-slate-300 rounded-xs text-[10.5px] font-bold text-slate-800 focus:outline-none focus:border-blue-500"/>
                <button type="button" onclick="window.generateAutoProjectName()" class="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xs text-[10px] font-bold text-slate-700 cursor-pointer">Auto Nama</button>
              </div>
            </div>
            <div class="flex-1 min-w-[180px]">
              <label class="block text-[9.5px] font-bold text-slate-600 mb-0.5">Catatan (Opsional)</label>
              <input type="text" id="rrNewProjectNotes" placeholder="Keterangan reroute..." class="w-full px-2 py-1 border border-slate-300 rounded-xs text-[10.5px] focus:outline-none focus:border-blue-500"/>
            </div>
            <button type="button" id="rrCopyCreateBtn" onclick="window.copyDataForRerouteProject()" class="px-3.5 py-1.5 bg-[#0F766E] hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold text-[10.5px] rounded-xs cursor-pointer shadow-xs shrink-0">🗺️ Copy Data for Reroute Project</button>
          </div>
        </div>
        <div class="flex-1 flex flex-col min-h-0 bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
          <div class="px-2.5 py-1.5 bg-[#D9E2EC] border-b border-slate-300 flex items-center justify-between gap-2 shrink-0">
            <span class="text-[10.5px] font-extrabold text-[#1E3A5F]">2. List Project Tersimpan (qmaps-server)</span>
            <input type="text" id="rrProjectSearch" oninput="window.renderRerouteProjectList()" placeholder="Cari nama project..." class="w-48 px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500"/>
          </div>
          <div class="flex-1 overflow-auto">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead class="sticky top-0 bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                <tr>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-center w-10">No</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-left">Nama Project</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-center w-20">Jumlah Outlet</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-left">Catatan</th>
                  <th class="border-r border-slate-200 px-2 py-1.5 text-center w-32">Terakhir Update</th>
                  <th class="px-2 py-1.5 text-center w-56">Aksi</th>
                </tr>
              </thead>
              <tbody id="rrProjectListBody" class="divide-y divide-slate-200"><tr><td colspan="6" class="py-8 text-center text-slate-400">Memuat daftar project...</td></tr></tbody>
            </table>
          </div>
        </div>
      </div>

      <div id="rrEditorView" class="hidden flex-1 flex-col gap-1.5 min-h-0 overflow-hidden">
        <div class="bg-[#0F172A] text-white border border-slate-700 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-1.5 flex-wrap flex-1 min-w-[260px]">
            <button type="button" onclick="window.backToRerouteList()" class="px-2 py-1 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xs text-[10px] font-bold text-white cursor-pointer">← List</button>
            <input type="text" id="rrEditProjectName" oninput="window.markRerouteDirty()" class="px-2 py-0.5 bg-white/95 border border-slate-300 rounded-xs text-[10.5px] font-extrabold text-[#1E3A5F] w-52 focus:outline-none focus:ring-1 focus:ring-sky-400"/>
            <input type="text" id="rrEditProjectNotes" oninput="window.markRerouteDirty()" placeholder="Catatan project..." class="px-2 py-0.5 bg-white/10 border border-white/25 rounded-xs text-[10px] text-white placeholder:text-slate-400 flex-1 min-w-[120px] focus:outline-none focus:bg-white focus:text-slate-800"/>
            <span id="rrEditorRowCount" class="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[9.5px] font-mono font-bold">0 rows</span>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap shrink-0">
            <div class="inline-flex rounded-xs overflow-hidden border border-white/25 text-[9.5px] font-bold">
              <button type="button" data-rr-view="map" onclick="window.setRerouteViewMode('map')" class="px-2 py-1 cursor-pointer bg-sky-600 text-white">Map GIS</button>
              <button type="button" data-rr-view="split" onclick="window.setRerouteViewMode('split')" class="px-2 py-1 cursor-pointer bg-white/10 text-slate-200 hover:bg-white/20">Split</button>
              <button type="button" data-rr-view="table" onclick="window.setRerouteViewMode('table')" class="px-2 py-1 cursor-pointer bg-white/10 text-slate-200 hover:bg-white/20">Table</button>
            </div>
            <button type="button" id="rrOpenGisPanelBtn" onclick="window.openRerouteGisStylingPanel()" class="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-extrabold rounded-xs cursor-pointer">🎨 GIS / AI Cluster (<span id="qgisActiveToolLabel">GIS</span>)</button>
            <button type="button" id="rrSaveProjectBtn" onclick="window.saveActiveRerouteProject()" class="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-extrabold rounded-xs cursor-pointer">💾 Save</button>
            <button type="button" onclick="window.downloadActiveRerouteExcel()" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">⬇ Excel</button>
            <button type="button" onclick="window.deleteActiveRerouteProject()" class="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">🗑 Delete</button>
          </div>
        </div>
        <div class="flex-1 flex min-h-0 gap-1.5 overflow-hidden">
          <div id="rrTablePane" class="hidden w-[380px] lg:w-[410px] max-w-[44%] shrink-0 flex-col min-h-0 bg-white border border-slate-400 rounded-xs overflow-hidden">
            <div class="flex-1 overflow-auto">
              <table class="w-full border-collapse text-[9.5px] whitespace-nowrap">
                <thead class="sticky top-0 z-10 bg-[#1E3A5F] text-white font-bold">
                  <tr>
                    <th class="border border-slate-500 px-1 py-1 text-center w-8">No</th>
                    <th class="border border-slate-500 px-1.5 py-1 text-left w-20">Customer</th>
                    <th class="border border-slate-500 px-1.5 py-1 text-left w-36">Company</th>
                    ${EDITABLE_COLS.map(c => `<th class="border border-slate-500 px-1.5 py-1 text-center" style="min-width:${c.width};">${c.label}</th>`).join('')}
                  </tr>
                </thead>
                <tbody id="rrEditorTableBody" class="divide-y divide-slate-200"></tbody>
              </table>
            </div>
          </div>
          <div id="rrMapPane" class="flex-1 min-w-0 relative bg-slate-200 border border-slate-400 rounded-xs overflow-hidden">
            <div id="rrLeafletMap" class="w-full h-full"></div>
            <div class="absolute top-2.5 left-12 z-[500] flex items-center gap-1">
              <button type="button" id="rrBaseLayerBtn" onclick="window.toggleRerouteBaseLayer()" class="px-2 py-1 rounded bg-white/95 hover:bg-sky-50 border border-slate-300 shadow text-[9.5px] font-bold text-slate-700 cursor-pointer">Satellite</button>
              <button type="button" onclick="window.fitRerouteMapBounds()" class="px-2 py-1 rounded bg-white/95 hover:bg-sky-50 border border-slate-300 shadow text-[9.5px] font-bold text-slate-700 cursor-pointer">Fit Bounds</button>
            </div>
            <div id="rrMapLegend" class="absolute bottom-2.5 left-2.5 z-[500] px-2.5 py-1.5 rounded-md bg-white/95 border border-slate-300 shadow text-[9px] font-bold text-slate-700 max-w-[56%] max-h-24 overflow-y-auto flex flex-wrap gap-x-2.5 gap-y-1"></div>
          </div>
        </div>
      </div>`;
    mainEl.appendChild(sec);
  }

  window.renderRerouteProjectList = () => {
    const tbody = document.getElementById('rrProjectListBody'); if (!tbody) return;
    const q = (document.getElementById('rrProjectSearch')?.value || '').trim().toUpperCase();
    const list = q ? projectList.filter(p => String(p.project_name || '').toUpperCase().includes(q) || String(p.notes || '').toUpperCase().includes(q)) : projectList;
    if (!list.length) { tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada project tersimpan. Pilih filter di atas lalu klik <b>Copy Data for Reroute Project</b>.</td></tr>`; return; }
    tbody.innerHTML = list.map((p, i) => `
      <tr class="hover:bg-sky-50">
        <td class="border-r border-slate-200 px-2 py-1 text-center font-mono text-slate-500">${i + 1}</td>
        <td class="border-r border-slate-200 px-2 py-1 font-extrabold text-[#1E3A5F]">${esc(p.project_name)}</td>
        <td class="border-r border-slate-200 px-2 py-1 text-center font-mono font-bold text-blue-700">${fmtNum(p.row_count)}</td>
        <td class="border-r border-slate-200 px-2 py-1 text-slate-600 truncate max-w-[240px]" title="${esc(p.notes || '')}">${esc(p.notes || '-')}</td>
        <td class="border-r border-slate-200 px-2 py-1 text-center font-mono text-[9.5px] text-slate-500">${esc(p.updated_at || '-')}</td>
        <td class="px-2 py-1 text-center space-x-1">
          <button type="button" onclick="window.openRerouteProjectById(${p.id},'map')" class="px-2 py-0.5 rounded-xs bg-blue-600 hover:bg-blue-700 text-white text-[9.5px] font-bold cursor-pointer">Map GIS / Edit</button>
          <button type="button" onclick="window.downloadRerouteProjectById(${p.id})" class="px-2 py-0.5 rounded-xs bg-emerald-600 hover:bg-emerald-700 text-white text-[9.5px] font-bold cursor-pointer">Excel</button>
          <button type="button" onclick="window.deleteRerouteProjectById(${p.id},'${esc(p.project_name)}')" class="px-2 py-0.5 rounded-xs bg-rose-600 hover:bg-rose-700 text-white text-[9.5px] font-bold cursor-pointer">Delete</button>
        </td>
      </tr>`).join('');
  };

  window.copyDataForRerouteProject = async () => {
    if (!custMatchedRows.length) return window.showToast?.('Tidak ada data outlet yang sesuai filter.', 'warning');
    let name = (document.getElementById('rrNewProjectName')?.value || '').trim() || window.generateAutoProjectName();
    if (projectList.some(p => String(p.project_name || '').trim().toUpperCase() === name.toUpperCase())) {
      window.showToast?.(`Nama Project "${name}" sudah ada! Gunakan nama berbeda.`, 'error');
      return document.getElementById('rrNewProjectName')?.focus();
    }
    const notes = (document.getElementById('rrNewProjectNotes')?.value || '').trim(), filters = {};
    FILTER_DEFS.forEach(d => { filters[d.key] = [...filterSelected[d.id]]; });
    const copiedRows = custMatchedRows.map(r => ({ amo:r.amo||'', ws_name:r.ws_name||'', region:r.region||'', city:r.city||'', customer:r.customer||'', company:r.company||'', address:r.address||'', phone:r.phone||'', ch:r.ch||'', cycle:r.cycle||'', kpp_status:r.kpp_status||'', latlong:r.latlong||'', leader_name:r.leader_name||'', sr_nik:r.sr_nik||'', sr_name:r.sr_name||'', rtw:r.rtw||'' }));
    const btn = document.getElementById('rrCopyCreateBtn'); if (btn) btn.disabled = true;
    try {
      const resp = await fetch(PROJECT_API_URL, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ project_name:name, filters, notes, rows:copiedRows, created_by:getCurrentUserLabel() }) });
      const res = await resp.json().catch(() => ({})); if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
      document.getElementById('rrNewProjectName').value = ''; document.getElementById('rrNewProjectNotes').value = '';
      window.showToast?.(`Project "${name}" (${fmtNum(copiedRows.length)} outlet) dibuat! Membuka Map Project GIS...`, 'success');
      await loadProjectList(); if (res.id) await window.openRerouteProjectById(res.id, 'map');
    } catch (err) { window.showToast?.('Gagal membuat project: ' + err.message, 'error'); }
    finally { if (btn) btn.disabled = false; }
  };

  window.setRerouteViewMode = mode => {
    rrViewMode = mode || 'map';
    const tp = document.getElementById('rrTablePane'), mp = document.getElementById('rrMapPane');
    if (tp && mp) {
      if (rrViewMode === 'map') { tp.classList.add('hidden'); tp.classList.remove('flex'); mp.classList.remove('hidden'); }
      else if (rrViewMode === 'table') { tp.classList.remove('hidden','w-[380px]','lg:w-[410px]','max-w-[44%]','shrink-0'); tp.classList.add('flex','flex-1','w-full'); mp.classList.add('hidden'); }
      else { tp.classList.remove('hidden','flex-1','w-full'); tp.classList.add('flex','w-[380px]','lg:w-[410px]','max-w-[44%]','shrink-0'); mp.classList.remove('hidden'); }
    }
    document.querySelectorAll('[data-rr-view]').forEach(b => { b.className = b.getAttribute('data-rr-view') === rrViewMode ? 'px-2 py-1 cursor-pointer bg-sky-600 text-white' : 'px-2 py-1 cursor-pointer bg-white/10 text-slate-200 hover:bg-white/20'; });
    if (rrViewMode !== 'table') setTimeout(() => rrLeafletMap?.invalidateSize(), 120);
  };
  window.toggleRerouteBaseLayer = () => {
    if (!rrLeafletMap || !rrBaseTileOsm || !rrBaseTileSat) return;
    const btn = document.getElementById('rrBaseLayerBtn');
    if (rrBaseLayer === 'osm') { rrBaseLayer = 'sat'; rrLeafletMap.removeLayer(rrBaseTileOsm); rrBaseTileSat.addTo(rrLeafletMap); if (btn) btn.textContent = 'Maps (OSM)'; }
    else { rrBaseLayer = 'osm'; rrLeafletMap.removeLayer(rrBaseTileSat); rrBaseTileOsm.addTo(rrLeafletMap); if (btn) btn.textContent = 'Satellite'; }
  };
  window.fitRerouteMapBounds = () => { if (rrLeafletMap && rrLastBounds.length) rrLeafletMap.fitBounds(rrLastBounds, { padding:[40,40], maxZoom:16 }); };

  async function renderRerouteGisMap(shouldFit = true) {
    const mapEl = document.getElementById('rrLeafletMap'), legendEl = document.getElementById('rrMapLegend'); if (!mapEl || !activeProject) return;
    if (!(await ensureLeafletLoaded())) { mapEl.innerHTML = `<div class="w-full h-full flex items-center justify-center text-rose-600 font-bold text-xs">Gagal memuat library peta Leaflet.</div>`; return; }
    if (!rrLeafletMap) {
      rrLeafletMap = window.L.map('rrLeafletMap', { zoomControl:true }).setView([-2.5, 115.5], 8);
      rrBaseTileOsm = window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom:19, attribution:'&copy; OpenStreetMap' }).addTo(rrLeafletMap);
      rrBaseTileSat = window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom:19, attribution:'&copy; Esri' });
      rrLayerGroup = window.L.layerGroup().addTo(rrLeafletMap);
    }
    if (gisBridgeActive) window.gojekMap = rrLeafletMap;
    rrLayerGroup.clearLayers();
    const outlets = (gisBridgeActive && Array.isArray(window.__RR_ACTIVE_OUTLETS__)) ? window.__RR_ACTIVE_OUTLETS__ : buildAdapterOutletsFromProject();
    const groups = new Map(), bounds = [];
    outlets.forEach(o => {
      if (o.lat === null || o.lng === null || isNaN(o.lat) || isNaN(o.lng)) return;
      if (typeof window.isQgisCategoryVisible === 'function' && !window.isQgisCategoryVisible(o)) return;
      const isSel = Boolean(window.spatialSelectedIds?.has(String(o.id))), qCol = typeof window.resolveQgisOutletColor === 'function' ? window.resolveQgisOutletColor(o, isSel) : null;
      const gk = String(o.cycle || o.reg || '(KOSONG)').trim().toUpperCase();
      if (!groups.has(gk)) groups.set(gk, []); groups.get(gk).push({ o, isSel, qCol }); bounds.push([o.lat, o.lng]);
    });
    const sorted = [...groups.keys()].sort((a, b) => { const ia = CYCLE_ORDER.indexOf(a), ib = CYCLE_ORDER.indexOf(b); return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b); });
    const colorMap = new Map(sorted.map((k, i) => [k, PALETTE[i % PALETTE.length]]));
    sorted.forEach(gk => {
      const pts = groups.get(gk) || [], defCol = colorMap.get(gk);
      if (pts.length > 1) {
        pts.sort((a, b) => a.o.lat - b.o.lat || a.o.lng - b.o.lng);
        for (let i = 0; i < pts.length - 1; i++) window.L.polyline(buildCurvedLatLngs(pts[i].o, pts[i + 1].o, 0.14, 8), { color:pts[i].qCol || defCol, weight:0.85, opacity:0.55, interactive:false }).addTo(rrLayerGroup);
      }
      pts.forEach(({ o, isSel, qCol }) => window.L.circleMarker([o.lat, o.lng], { radius:isSel ? 6 : 3.8, fillColor:qCol || defCol, color:isSel ? '#78350F' : '#FFFFFF', weight:isSel ? 2 : 0.8, fillOpacity:0.94 })
        .bindPopup(`<div style="font-size:10.5px;line-height:1.38;"><b>${esc(o.company || '-')}</b> (${esc(o.customer || '-')})<br/><span>${esc(o.wh || '-')} • ${esc(o.channel || '-')} • Reg: <b>${esc(o.reg || '-')}</b></span><br/><span>Cycle: <b>${esc(o.cycle || '-')}</b> • ${esc(o.kppStatus || '-')}</span><br/><span style="color:#64748b;font-size:9.5px;">SR: ${esc(o.srName || '-')}</span></div>`).addTo(rrLayerGroup));
    });
    if (legendEl) legendEl.innerHTML = sorted.map(gk => `<span class="flex items-center gap-1 whitespace-nowrap"><span style="background:${colorMap.get(gk)};" class="w-3 h-1 rounded-xs inline-block"></span>${esc(gk)} <span class="text-slate-400 font-normal">(${groups.get(gk)?.length || 0})</span></span>`).join('');
    rrLastBounds = bounds;
    setTimeout(() => { if (!rrLeafletMap) return; rrLeafletMap.invalidateSize(); if (shouldFit && bounds.length) rrLeafletMap.fitBounds(bounds, { padding:[40,40], maxZoom:16 }); }, 120);
  }

  const showEditorView = show => { document.getElementById('rrHomeView')?.classList.toggle('hidden', show); document.getElementById('rrEditorView')?.classList.toggle('hidden', !show); document.getElementById('rrEditorView')?.classList.toggle('flex', show); };
  window.backToRerouteList = () => { if (isDirtyProject && !confirm('Ada perubahan yang belum disimpan. Yakin kembali ke List Project?')) return; restoreGisBridge(); activeProject = null; isDirtyProject = false; showEditorView(false); loadProjectList(); };
  window.closeRerouteProject = () => { restoreGisBridge(); window.switchTab?.('utama'); };
  window.markRerouteDirty = () => { isDirtyProject = true; const b = document.getElementById('rrSaveProjectBtn'); if (b) b.className = 'px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-extrabold rounded-xs cursor-pointer'; };
  const clearDirty = () => { isDirtyProject = false; const b = document.getElementById('rrSaveProjectBtn'); if (b) b.className = 'px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-extrabold rounded-xs cursor-pointer'; };

  window.openRerouteProjectById = async (id, initialMode = 'map') => {
    try {
      const resp = await fetch(`${PROJECT_API_URL}/${id}?_t=${Date.now()}`, { cache:'no-store' });
      const res = await resp.json().catch(() => ({})); if (!resp.ok || !res.project) throw new Error(res.message || `HTTP ${resp.status}`);
      activeProject = res.project;
      document.getElementById('rrEditProjectName').value = activeProject.project_name || '';
      document.getElementById('rrEditProjectNotes').value = activeProject.notes || '';
      clearDirty(); showEditorView(true); window.setRerouteViewMode(initialMode); renderEditorTable();
      await ensureLeafletLoaded(); await loadExistingGisScripts(); activateGisBridge(); await renderRerouteGisMap(true);
      window.gojekMap = rrLeafletMap;
      if (typeof window.openQgisLayerStylingPanel === 'function') await window.openQgisLayerStylingPanel();
    } catch (err) { window.showToast?.('Gagal membuka project: ' + err.message, 'error'); }
  };

  function renderEditorTable() {
    const tbody = document.getElementById('rrEditorTableBody'), cnt = document.getElementById('rrEditorRowCount'); if (!tbody || !activeProject) return;
    const rows = activeProject.rows || []; if (cnt) cnt.textContent = `${fmtNum(rows.length)} rows`;
    if (!rows.length) { tbody.innerHTML = `<tr><td colspan="${3 + EDITABLE_COLS.length}" class="py-8 text-center text-slate-400">Tidak ada baris outlet di project ini.</td></tr>`; return; }
    tbody.innerHTML = rows.map((r, i) => `
      <tr class="hover:bg-sky-50">
        <td class="border-r border-slate-200 px-1 py-0.5 text-center font-mono text-slate-500">${i + 1}</td>
        <td class="border-r border-slate-200 px-1.5 py-0.5 font-mono text-slate-700">${esc(r.customer || '')}</td>
        <td class="border-r border-slate-200 px-1.5 py-0.5 font-semibold text-slate-800 truncate max-w-[160px]" title="${esc(r.company || '')}">${esc(r.company || '')}</td>
        ${EDITABLE_COLS.map(c => `<td class="border-r border-slate-200 p-0"><input type="text" value="${esc(r[c.key] || '')}" onchange="window.updateRerouteCell(${i},'${c.key}',this.value)" class="w-full px-1.5 py-0.5 text-[9.5px] bg-transparent focus:bg-[#FFFBEB] focus:outline-none border-0"/></td>`).join('')}
      </tr>`).join('');
  }

  window.updateRerouteCell = (idx, key, val) => {
    if (!activeProject?.rows[idx]) return;
    activeProject.rows[idx][key] = String(val || '').trim();
    if (gisBridgeActive) { const rr = buildAdapterOutletsFromProject(); window.__RR_ACTIVE_OUTLETS__ = rr; if (typeof state !== 'undefined' && state) state.outlets = rr; if (window.state) window.state.outlets = rr; }
    window.markRerouteDirty(); renderRerouteGisMap(false);
  };

  window.saveActiveRerouteProject = async () => {
    if (!activeProject) return;
    const newName = (document.getElementById('rrEditProjectName')?.value || '').trim(), newNotes = (document.getElementById('rrEditProjectNotes')?.value || '').trim();
    if (!newName) return window.showToast?.('Nama Project wajib diisi.', 'warning');
    try {
      const resp = await fetch(`${PROJECT_API_URL}/${activeProject.id}`, { method:'PUT', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ project_name:newName, notes:newNotes, rows:activeProject.rows }) });
      const res = await resp.json().catch(() => ({})); if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
      activeProject.project_name = newName; activeProject.notes = newNotes; window.__RR_ACTIVE_PROJECT_NAME__ = newName;
      setStatusBadgeText(`Project Aktif: ${newName} (${fmtNum(activeProject.rows.length)} Outlet)`); clearDirty();
      window.showToast?.(`Project "${newName}" berhasil disimpan ke qmaps-server!`, 'success');
    } catch (err) { window.showToast?.('Gagal menyimpan project: ' + err.message, 'error'); }
  };

  window.deleteRerouteProjectById = async (id, name) => {
    if (!confirm(`Hapus permanen project "${name}" dari qmaps-server?`)) return;
    try {
      const resp = await fetch(`${PROJECT_API_URL}/${id}`, { method:'DELETE', headers:{ Authorization:`Bearer ${SYNC_TOKEN}` } });
      const res = await resp.json().catch(() => ({})); if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
      window.showToast?.(`Project "${name}" telah dihapus.`, 'success');
      if (activeProject && activeProject.id === id) { restoreGisBridge(); activeProject = null; isDirtyProject = false; showEditorView(false); }
      await loadProjectList();
    } catch (err) { window.showToast?.('Gagal menghapus project: ' + err.message, 'error'); }
  };
  window.deleteActiveRerouteProject = () => activeProject && window.deleteRerouteProjectById(activeProject.id, activeProject.project_name);

  async function ensureXlsxLoaded() {
    if (typeof XLSX !== 'undefined') return true;
    await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    return typeof XLSX !== 'undefined';
  }
  function exportRowsToExcel(projectName, rows) {
    const aoa = [['No','Amo','Ws. Name','Region','City','Customer','Company','Address','Phone','Ch','Cycle','Kpp Status','Latlong','Leader Name','SR Nik','SR Name','RTW']];
    (rows || []).forEach((r, i) => aoa.push([i + 1, r.amo||'', r.ws_name||'', r.region||'', r.city||'', r.customer||'', r.company||'', r.address||'', r.phone||'', r.ch||'', r.cycle||'', r.kpp_status||'', r.latlong||'', r.leader_name||'', r.sr_nik||'', r.sr_name||'', r.rtw||'']));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Reroute_Project');
    XLSX.writeFile(wb, `${String(projectName || 'Reroute_Project').replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`);
  }
  window.downloadActiveRerouteExcel = async () => { if (!activeProject) return; if (!(await ensureXlsxLoaded())) return window.showToast?.('Library Excel (XLSX) belum tersedia.', 'warning'); exportRowsToExcel(activeProject.project_name, activeProject.rows); };
  window.downloadRerouteProjectById = async id => {
    try {
      if (!(await ensureXlsxLoaded())) throw new Error('Library Excel (XLSX) belum tersedia.');
      const resp = await fetch(`${PROJECT_API_URL}/${id}?_t=${Date.now()}`, { cache:'no-store' });
      const res = await resp.json().catch(() => ({})); if (!resp.ok || !res.project) throw new Error(res.message || `HTTP ${resp.status}`);
      exportRowsToExcel(res.project.project_name, res.project.rows);
    } catch (err) { window.showToast?.('Gagal download Excel: ' + err.message, 'error'); }
  };

  async function loadProjectList() {
    try {
      const r = await fetch(`${PROJECT_API_URL}?_t=${Date.now()}`, { cache:'no-store' });
      const j = await r.json().catch(() => ({}));
      projectList = Array.isArray(j?.projects) ? j.projects : [];
    } catch (_) {
      projectList = [];
    }
    window.renderRerouteProjectList();
  }

  window.refreshRerouteModule = async () => {
    setStatusBadgeText('Loading...');
    try {
      const [custResp, projResp] = await Promise.all([
        fetch(`${CUST_API_URL}?_t=${Date.now()}`, { cache:'no-store' }),
        fetch(`${PROJECT_API_URL}?_t=${Date.now()}`, { cache:'no-store' }).catch(() => null)
      ]);
      if (!custResp.ok) throw new Error(`HTTP ${custResp.status}`);
      const custJson = await custResp.json();
      custAllRows = Array.isArray(custJson?.rows) ? custJson.rows : [];
      if (projResp?.ok) {
        const projJson = await projResp.json().catch(() => ({}));
        projectList = Array.isArray(projJson?.projects) ? projJson.projects : [];
      } else {
        projectList = [];
      }
      window.renderRerouteProjectList();
      populateFilterOptions(); applyCopyFilter();
      setStatusBadgeText(activeProject && gisBridgeActive ? `Project Aktif: ${activeProject.project_name} (${fmtNum(activeProject.rows.length)} Outlet)` : `${fmtNum(custAllRows.length)} Outlet • ${projectList.length} Project`);
    } catch (err) {
      setStatusBadgeText('Gagal memuat');
      window.showToast?.('Gagal memuat Reroute Project: ' + err.message, 'error');
    }
  };

  window.openRerouteProject = () => {
    injectSection(); window.closeOrgTableModule?.(); window.closeOrgChartModule?.();
    ['tab-database','tab-oplan','tab-mymenu-viewer','tab-salesdetail','tab-salesreport','tab-depstock','tab-distdetail','tab-product-mnt'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    ['utama','customer','laporan','profile'].forEach(t => document.getElementById(`tab-${t}`)?.classList.add('hidden'));
    const sec = document.getElementById('tab-reroute'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SMSAA002M3] Customer Data MNT. > Reroute Project.';
    restoreGisBridge(); showEditorView(false); window.refreshRerouteModule();
  };
})();