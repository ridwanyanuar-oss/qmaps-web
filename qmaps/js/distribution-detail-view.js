// =========================================================================
// QMAPS MODULE: REPORT MNT. -> DISTRIBUTION DETAIL VIEW (qmaps-server + R2)
// File: qmaps/js/distribution-detail-view.js
// =========================================================================
(function () {
  window.__QMAPS_DISTRIBUTION_DETAIL_LOADED__ = true;
  const R2_ARCHIVES_URL = '/api/sales_detail/archives', R2_ARCHIVE_ITEM_URL = '/api/sales_detail/archive/';
  const SALES_API_URL = '/api/sales_detail', PRODUCT_API_URL = '/api/product_detail';
  const ROW_H = 28, COL_W = { wh:64, ch:38, region:50, sumWh:102, sumMaster:50, metric:48, brand:54 };

  const distState = {
    masterOutlets:[], masterLoaded:false, manifestMonths:[], salesByMonthCache:{}, productMapCache:null,
    brandLaunchMeta:{}, brandLaunchScanned:false, latestRefDate:null, summaryRows:[], tableRows:[],
    activeBrandCols:[], intelligence:null, hasQueried:false, isAssistantOpen:false,
    vScrollRaf:null, lastVRange:{ start:-1, end:-1, total:-1 },
    multiFilters:{ wh:new Set(), region:new Set(), ch:new Set(), brand:new Set(), month:new Set(), status:'' },
    optionsCache:{ wh:[], region:[], ch:[], brand:[], month:[] }
  };

  const getCurrentYmWita = () => { const d = new Date(Date.now() + 8 * 3600 * 1000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  const getFieldLoose = (obj, cands, fb = '') => {
    if (!obj || typeof obj !== 'object') return fb;
    for (const k of cands) if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    const norm = cands.map(c => c.toLowerCase().replace(/[^a-z0-9]/g, ''));
    for (const k of Object.keys(obj)) if (norm.includes(k.toLowerCase().replace(/[^a-z0-9]/g, '')) && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    return fb;
  };
  const normalizeWhKey = w => String(w || '').toUpperCase().replace(/^AMO[\s_-]+/i, '').replace(/[_\s-]+WH$/i, '').replace(/[^A-Z0-9]/g, '').trim();
  const isExcludedKaWarehouse = w => { const n = normalizeWhKey(w); return n === 'KA' || n === 'KAWH'; };
  const formatWhDisplay = w => { const k = normalizeWhKey(w); return k.includes('BANJARMASIN') ? 'Banjarmasin_WH' : k.includes('BATULICIN') ? 'Batulicin_WH' : k.includes('HULUSUNGAI') ? 'Hulu Sungai_WH' : (k === 'KA' || k === 'KAWH') ? 'KA_WH' : String(w || '-').trim(); };
  const getWhRank = w => { const n = normalizeWhKey(w); return n.includes('BANJARMASIN') ? 1 : n.includes('BATULICIN') ? 2 : n.includes('HULUSUNGAI') ? 3 : 99; };
  const compareWh = (a, b) => (getWhRank(a) - getWhRank(b)) || String(a || '').localeCompare(String(b || ''));
  const getFacRank = f => { const u = String(f || '').toUpperCase(); return u.includes('TSPM') ? 1 : u.includes('PARTNER') ? 2 : 3; };
  const normalizeChKey = c => String(c || '').toUpperCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() === 'WS' ? 'WS' : 'NON WS';
  const normalizeBrandKey = b => String(b || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const normalizeCodeKey = c => { const s = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim(); return !s ? '' : (/^\d+$/.test(s) ? String(+s) : s); };
  const parseNumSafe = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : 0; const s = String(v ?? '').trim(); if (!s) return 0; const n = Number(/,\d{1,4}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  const fmtPct1 = v => `${(Number(v) || 0).toFixed(1).replace('.', ',')}%`;

  function toIsoDateStr(raw, hintYm = '') {
    const s = String(raw || '').trim(); if (!s) return hintYm ? `${hintYm}-01` : '';
    let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) { const mo = +m[2], d = +m[3]; if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${m[1]}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) {
      const p1 = +m[1], p2 = +m[2], hm = hintYm ? +hintYm.slice(5, 7) : 0;
      let mo = p2, d = p1;
      if (p1 > 12 && p2 <= 12) { d = p1; mo = p2; } else if (p2 > 12 && p1 <= 12) { mo = p1; d = p2; } else if (hm >= 1 && hm <= 12) { if (p1 === hm && p2 !== hm) { mo = p1; d = p2; } else { d = p1; mo = p2; } }
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${m[3]}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    }
    return hintYm ? `${hintYm}-01` : '';
  }

  async function ensureProductMapLoaded() {
    if (distState.productMapCache && Object.keys(distState.productMapCache).length) return distState.productMapCache;
    const map = {};
    try {
      const r = await fetch(PRODUCT_API_URL, { cache:'no-store' });
      if (r.ok) {
        const raw = await r.json();
        const arr = Array.isArray(raw) ? raw : (raw?.rows || raw?.data || raw?.records || raw?.items || null);
        if (Array.isArray(arr)) arr.forEach(p => {
          const k = String(p?.['Prod. Code'] || p?.prod_code || '').trim().toUpperCase();
          if (k) map[k] = {
            brand: String(p['Prod. Name'] || p.prod_name || p.brand || '').trim(),
            stick: Number(String(p['Stick'] ?? p.stick ?? p.sticks ?? '0').replace(/,/g, '').trim()) || 0,
            factory: String(p['FACTORY'] || p.factory || '').trim().toUpperCase()
          };
        });
      }
    } catch (_) {}
    if (Object.keys(map).length) distState.productMapCache = map;
    return map;
  }

  async function ensureMasterCustomersLoaded() {
    if (distState.masterLoaded && distState.masterOutlets.length) return distState.masterOutlets;
    let rawList = [];
    for (const u of ['/api/cust_detail', 'https://ktng.asia/api/customers?limit=15000&includeRaw=1&all=1']) {
      try {
        const j = await (await fetch(u, { cache:'no-store' })).json();
        const arr = Array.isArray(j?.rows) ? j.rows : (Array.isArray(j?.customers) ? j.customers : []);
        if (arr.length) { rawList = arr; break; }
      } catch (_) {}
    }
    if (!rawList.length && typeof state !== 'undefined' && Array.isArray(state.outlets)) rawList = state.outlets;
    const whS = new Set(), regS = new Set(), chS = new Set();
    distState.masterOutlets = rawList.map((c, idx) => {
      let ro = {}; if (c && typeof c.raw === 'string') { try { ro = JSON.parse(c.raw); } catch (_) {} } else if (c?.raw && typeof c.raw === 'object') ro = c.raw;
      const mg = { ...ro, ...c }, whR = getFieldLoose(mg, ['wh','Wh','WH','ws_name','Ws. Name','warehouse','amo','AMO'], '-');
      if (isExcludedKaWarehouse(whR)) return null;
      const whDisp = whR && whR !== '-' ? formatWhDisplay(whR) : '-';
      const ch = normalizeChKey(getFieldLoose(mg, ['ch','CH','channel','Channel','outlet_type','type'], 'NON WS'));
      const region = String(getFieldLoose(mg, ['region','Region','REGION','reg','area'], '-')).trim().toUpperCase() || '-';
      if (whDisp !== '-') whS.add(whDisp); if (region !== '-') regS.add(region); chS.add(ch);
      return { whKey:normalizeWhKey(whDisp), whDisp, ch, region, custCode:normalizeCodeKey(getFieldLoose(mg, ['customer','Customer','cust_code','customer_code','Customer Code','CUST_CODE','code','id','outlet_id'], '')) || `ROW_${idx}` };
    }).filter(x => x && (x.whDisp !== '-' || x.region !== '-'));
    distState.optionsCache.wh = [...whS].sort(compareWh); distState.optionsCache.region = [...regS].sort(); distState.optionsCache.ch = [...chS].sort();
    distState.masterLoaded = true; return distState.masterOutlets;
  }

  function normalizeSalesArray(arr, ym, pMap) {
    return (arr || []).map(o => {
      const whR = getFieldLoose(o, ['Ws. Name','ws_name','Wh','Warehouse'], '-'); if (isExcludedKaWarehouse(whR)) return null;
      const whDisp = formatWhDisplay(whR);
      const code = String(getFieldLoose(o, ['Prod. Code','prod_code'], '')).trim().toUpperCase();
      const pm = pMap?.[code] || null;
      const brandName = String(pm?.brand || getFieldLoose(o, ['Brand','Prod. Name','prod_name','SKU'], '')).trim();
      const qty = parseNumSafe(getFieldLoose(o, ['Sales Qty.','sales_qty','Qty'], 0));
      const rawBio = o.BIO !== undefined ? o.BIO : (o.Bio !== undefined ? o.Bio : getFieldLoose(o, ['Total Bio'], ''));
      const bio = rawBio !== '' ? parseNumSafe(rawBio) : ((qty * (pm?.stick || 0)) / 10000);
      return {
        ym, whKey:normalizeWhKey(whDisp), whDisp,
        ch:normalizeChKey(getFieldLoose(o, ['CH','Ch','channel_mid','Channel(Mid)','Channel'], 'NON WS')),
        region:String(getFieldLoose(o, ['Region','region','Reg'], '-')).trim().toUpperCase() || '-',
        isoDate:toIsoDateStr(getFieldLoose(o, ['Sales Date','sales_date','Date'], ''), ym),
        custCode:normalizeCodeKey(getFieldLoose(o, ['Customer Code','customer_code','cust_code'], '')),
        brandName, brandKey:normalizeBrandKey(brandName),
        factory:String(pm?.factory || getFieldLoose(o, ['FACTORY','Factory','factory'], '')).trim().toUpperCase(),
        qty, bio
      };
    }).filter(Boolean);
  }

  async function fetchCurrentMonthFromD1(ym, pMap) {
    const [yy, mm] = ym.split('-').map(Number), lastDay = new Date(yy, mm, 0).getDate(), rows = [];
    for (let d = 1; d <= lastDay; d += 7) {
      const f = `${ym}-${String(d).padStart(2, '0')}`, t = `${ym}-${String(Math.min(d + 6, lastDay)).padStart(2, '0')}`;
      let offset = 0, total = null;
      while (true) {
        let res = null;
        for (let a = 0; a < 2; a++) {
          try {
            res = await fetch(`${SALES_API_URL}?date_from=${encodeURIComponent(f)}&date_to=${encodeURIComponent(t)}&limit=5000&offset=${offset}${offset === 0 ? '&include_total=1' : ''}&_t=${Date.now()}`, { cache:'no-store' });
            if (res.ok) break;
          } catch (_) {}
          await new Promise(r => setTimeout(r, 300));
        }
        if (!res || !res.ok) break;
        const j = await res.json(), arr = Array.isArray(j.rows) ? j.rows : [];
        if (offset === 0 && j.total != null) total = Number(j.total);
        rows.push(...normalizeSalesArray(arr, ym, pMap));
        offset += arr.length;
        if (arr.length < 5000 || (total !== null && offset >= total)) break;
      }
    }
    return rows;
  }

  async function loadSingleSalesMonth(ym) {
    if (distState.salesByMonthCache[ym]) return distState.salesByMonthCache[ym];
    const pMap = await ensureProductMapLoaded(), curYm = getCurrentYmWita();
    try {
      if (ym >= curYm) {
        const d1Rows = await fetchCurrentMonthFromD1(ym, pMap);
        if (d1Rows.length) return (distState.salesByMonthCache[ym] = d1Rows);
      }
      const r = await fetch(`${R2_ARCHIVE_ITEM_URL}${encodeURIComponent(ym)}`, { cache:'no-store' });
      if (r.ok) {
        const j = await r.json(), arr = Array.isArray(j?.rows) ? j.rows : (Array.isArray(j) ? j : []);
        const norm = normalizeSalesArray(arr, ym, pMap);
        if (norm.length) return (distState.salesByMonthCache[ym] = norm);
      }
    } catch (_) {}
    return (distState.salesByMonthCache[ym] = []);
  }

  async function ensureSalesManifestAndBrandLaunchHistory() {
    if (!distState.manifestMonths.length) {
      const ymSet = new Set([getCurrentYmWita()]);
      try {
        const r = await fetch(R2_ARCHIVES_URL, { cache:'no-store' });
        if (r.ok) {
          const files = (await r.json())?.files || [];
          files.forEach(f => { const ym = String(f.ym || '').trim(); if (/^\d{4}-\d{2}$/.test(ym)) ymSet.add(ym); });
        }
      } catch (_) {}
      distState.manifestMonths = [...ymSet].sort();
      distState.optionsCache.month = [...distState.manifestMonths].reverse();
    }
    if (distState.brandLaunchScanned) return distState.brandLaunchMeta;
    const sorted = [...distState.manifestMonths].sort(), bSet = new Set(); let maxD = '';
    for (const ym of sorted) {
      const rows = await loadSingleSalesMonth(ym);
      for (const r of rows) {
        if (!r.brandKey) continue; bSet.add(r.brandName); if (r.isoDate && r.isoDate > maxD) maxD = r.isoDate;
        const ex = distState.brandLaunchMeta[r.brandKey], cd = r.isoDate || `${ym}-01`;
        if (!ex) distState.brandLaunchMeta[r.brandKey] = { brandKey:r.brandKey, brandName:r.brandName, factory:r.factory||'TSPM', firstDate:cd, firstYm:cd.slice(0,7) };
        else { if (cd < ex.firstDate) { ex.firstDate = cd; ex.firstYm = cd.slice(0,7); } if ((!ex.factory || ex.factory === '-') && r.factory) ex.factory = r.factory; }
      }
    }
    const latestYm = sorted.at(-1) || getCurrentYmWita(), refIso = maxD || `${latestYm}-28`; distState.latestRefDate = refIso;
    const refMs = Date.parse(`${refIso}T00:00:00`) || Date.now(), [rY, rM] = refIso.split('-').map(Number);
    Object.values(distState.brandLaunchMeta).forEach(m => {
      const [fY, fM] = (m.firstYm || latestYm).split('-').map(Number), span = ((rY - fY) * 12) + (rM - fM), fMs = Date.parse(`${m.firstDate}T00:00:00`);
      m.ageDays = Number.isFinite(fMs) ? Math.max(0, Math.round((refMs - fMs) / 86400000)) : span * 30;
      m.status = (m.ageDays > 90 || span >= 3) ? 'Existing' : 'Npl';
    });
    distState.optionsCache.brand = [...bSet].sort(); distState.brandLaunchScanned = true; return distState.brandLaunchMeta;
  }

  const buildDistMultiSelectHtml = (k, lbl, hi = false) => `<div class="flex items-center gap-1.5 relative" data-dist-ms-wrap="${k}"><label class="w-16 text-right font-semibold text-slate-700 shrink-0 truncate" title="${lbl}">${lbl}</label><div class="relative w-full min-w-0"><button type="button" id="distMsBtn_${k}" onclick="toggleDistMultiDropdown('${k}',event)" class="w-full px-2 py-1 ${hi?'bg-[#FFF9DB] border-amber-400 font-bold':'bg-white border-slate-300'} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate"><span id="distMsLabel_${k}" class="truncate">${k==='month'?'Pilih Month...':'ALL'}</span><span class="text-[8px] text-slate-500 shrink-0">▾</span></button><div id="distMsPanel_${k}" onclick="event.stopPropagation()" class="hidden absolute left-0 mt-0.5 w-60 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]"><div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1"><input type="text" id="distMsSearch_${k}" oninput="renderDistMultiOptions('${k}')" placeholder="Cari ${lbl}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500"/><div class="flex items-center justify-between gap-1 text-[9.5px] font-bold"><button type="button" onclick="selectAllDistMulti('${k}',true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button><button type="button" onclick="selectAllDistMulti('${k}',false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear</button></div></div><div id="distMsList_${k}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div></div></div></div>`;
  window.toggleDistMultiDropdown = (k, e) => { e?.stopPropagation(); const p = document.getElementById(`distMsPanel_${k}`), open = p?.classList.contains('hidden'); document.querySelectorAll('[id^="distMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); if (open && p) { p.classList.remove('hidden'); p.classList.add('flex'); window.renderDistMultiOptions(k); setTimeout(() => document.getElementById(`distMsSearch_${k}`)?.focus(), 40); } };
  document.addEventListener('click', e => { if (!e.target.closest('[data-dist-ms-wrap]')) document.querySelectorAll('[id^="distMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); });
  const updateDistMultiLabel = k => { const l = document.getElementById(`distMsLabel_${k}`); if (!l) return; const s = [...(distState.multiFilters[k] || [])]; l.textContent = !s.length ? (k === 'month' ? 'Pilih Month...' : 'ALL') : s.length === 1 ? s[0] : `${s.length} dipilih (${s[0]}...)`; };
  window.toggleDistMultiOption = (k, v, c) => { const s = distState.multiFilters[k]; if (s) { c ? s.add(v) : s.delete(v); updateDistMultiLabel(k); } };
  window.selectAllDistMulti = (k, all) => { const s = distState.multiFilters[k]; if (s) { s.clear(); if (all) (distState.optionsCache[k] || []).forEach(v => s.add(v)); updateDistMultiLabel(k); window.renderDistMultiOptions(k); } };
  window.renderDistMultiOptions = k => {
    const el = document.getElementById(`distMsList_${k}`); if (!el) return;
    const q = (document.getElementById(`distMsSearch_${k}`)?.value || '').trim().toLowerCase(), opts = (distState.optionsCache[k] || []).filter(v => !q || v.toLowerCase().includes(q)), sel = distState.multiFilters[k] || new Set();
    el.innerHTML = opts.length ? opts.map(v => { const ev = v.replace(/"/g, '&quot;'); return `<label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none"><input type="checkbox" ${sel.has(v)?'checked':''} onchange="toggleDistMultiOption('${k}',this.value,this.checked)" value="${ev}" class="rounded-xs accent-[#3A5F85]"/><span class="truncate text-slate-700 font-semibold" title="${ev}">${ev}</span></label>`; }).join('') : '<div class="py-2 text-center text-slate-400">Tidak ada opsi tersedia</div>';
  };

  const setDistAssistantPlayEnabled = on => { const b = document.getElementById('distAssistantPlayBtn'); if (!b) return; b.disabled = !on; b.className = on ? 'px-2.5 py-0.5 bg-gradient-to-r from-[#2B547E] to-[#0284C7] hover:opacity-95 text-white border border-sky-700 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs' : 'px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0'; };
  const getActivePeriodScopeLabel = () => { const sm = [...distState.multiFilters.month].sort(), sd = (document.getElementById('distStartDateInput')?.value || '').trim(), ed = (document.getElementById('distEndDateInput')?.value || '').trim(), p = []; if (sm.length) p.push(`Month: ${sm.join(', ')}`); if (sd || ed) p.push(`Date: ${sd || '...'} s/d ${ed || '...'}`); return p.join(' | ') || '-'; };

  function computeDistributionIntelligence() {
    const rows = distState.tableRows || [], cols = distState.activeBrandCols || [], grand = distState.summaryRows.find(s => s.isGrandTotal), whCh = {};
    rows.forEach(r => { if (!whCh[r.whDisp]) whCh[r.whDisp] = { ws:0, nonWs:0 }; if (r.ch === 'WS') whCh[r.whDisp].ws += r.masterOutletsCount; else whCh[r.whDisp].nonWs += r.masterOutletsCount; });
    const whList = distState.summaryRows.filter(s => !s.isGrandTotal).map(w => ({ name:w.whDisp, masterOutlets:w.masterOutletsCount, activePct:w.pctOutletActive, tspmActivePct:w.pctTspmActive, avgDropsize:w.dropsizePack, totalPack:w.totalPackQty, wsOutlets:whCh[w.whDisp]?.ws||0, nonWsOutlets:whCh[w.whDisp]?.nonWs||0 })).sort((a, b) => compareWh(a.name, b.name));
    const brandSummary = cols.map(b => ({ ...b, avgDistPct:grand ? (grand.brandDistMap[b.brandKey] || 0) : 0 })), existingBrands = brandSummary.filter(b => b.status === 'Existing');
    const nplKeys = new Set(), nplBrands = [];
    brandSummary.forEach(b => { if (b.status === 'Npl') { nplKeys.add(b.brandKey); nplBrands.push(b); } });
    Object.values(distState.brandLaunchMeta).forEach(m => { if (m.status === 'Npl' && !nplKeys.has(m.brandKey)) { nplKeys.add(m.brandKey); nplBrands.push({ brandKey:m.brandKey, brandName:m.brandName, factory:m.factory||'TSPM', status:'Npl', firstYm:m.firstYm, firstDate:m.firstDate, totalPack:0, avgDistPct:grand ? (grand.brandDistMap[m.brandKey] || 0) : 0 }); } });
    nplBrands.sort((a, b) => b.avgDistPct - a.avgDistPct);
    return { totMaster:grand?.masterOutletsCount||0, totActiveBuyers:grand?.uniqueBuyersCount||0, totTspmBuyers:grand?.tspmBuyersCount||0, totPackAll:grand?.totalPackQty||0, overallActivePct:grand?.pctOutletActive||0, overallTspmActivePct:grand?.pctTspmActive||0, overallDropsize:grand?.dropsizePack||0, whList, brandSummary, existingBrands, nplBrands, focusOpportunities:rows.filter(r => r.masterOutletsCount >= 5).sort((a, b) => a.pctOutletActive - b.pctOutletActive).slice(0, 12) };
  }

  function ensureDistAssistantOverlay() {
    if (document.getElementById('distHoloOverlay')) return;
    const m = document.querySelector('#appShell main') || document.body; m?.classList.add('relative');
    m.insertAdjacentHTML('beforeend', `<div id="distHoloOverlay" style="display:none;background:radial-gradient(ellipse 80% 35% at 50% 100%,rgba(56,189,248,.25) 0%,rgba(6,14,28,.9) 100%);backdrop-filter:blur(3px);" class="absolute inset-0 z-50 flex-col justify-between p-2.5 text-slate-100 overflow-hidden">
      <div class="bg-slate-950/90 border border-cyan-400/45 rounded-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2"><span class="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/60 text-cyan-200 font-extrabold text-[9.5px] uppercase">DISTRIBUTION INTELLIGENCE</span><span class="text-[12.5px] font-extrabold text-white uppercase">ANALYTICAL ASSISTANT • DISTRIBUTION DETAIL VIEW</span><span id="distHoloScopePill" class="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 font-semibold text-[9.5px]">Periode: -</span></div>
        <div class="flex items-center gap-1.5"><button type="button" onclick="startDistVoiceNarration()" class="px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full cursor-pointer">▶ Replay Voice</button><button type="button" onclick="stopDistVoiceNarration()" class="px-2.5 py-1 bg-rose-600/90 text-white border border-rose-400 text-[10px] font-bold rounded-full cursor-pointer">⏹ Stop</button><button type="button" id="distShareWaImgBtn" onclick="shareDistDashboardImageToWa()" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/70 text-[10px] font-extrabold rounded-full flex items-center gap-1.5 cursor-pointer"><span>🖼️</span><span id="distShareWaImgLabel">Share WA (Image)</span></button><button type="button" onclick="closeDistAssistantOverlay()" class="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-extrabold rounded-full cursor-pointer">✕ BACK</button></div>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 my-1.5 shrink-0">
        <div class="bg-slate-950/85 border border-cyan-400/40 rounded-xl px-3 py-2"><div class="text-[9.5px] font-bold text-cyan-200 uppercase">% OUTLET ACTIVE</div><div id="distHoloActiveVal" class="text-[19px] font-extrabold text-white mt-0.5">0,0%</div><div id="distHoloActiveSub" class="text-[9.5px] text-emerald-300 font-semibold">-</div></div>
        <div class="bg-slate-950/85 border border-sky-400/40 rounded-xl px-3 py-2"><div class="text-[9.5px] font-bold text-sky-200 uppercase">% TSPM ACTIVE &amp; DROPSIZE</div><div id="distHoloTspmVal" class="text-[19px] font-extrabold text-sky-300 mt-0.5">0,0%</div><div id="distHoloTspmSub" class="text-[9.5px] text-slate-300 font-semibold">-</div></div>
        <div class="bg-slate-950/85 border border-emerald-400/40 rounded-xl px-3 py-2"><div class="text-[9.5px] font-bold text-emerald-200 uppercase">TOP EXISTING (&gt; 3 BULAN)</div><div id="distHoloExistVal" class="text-[16px] font-extrabold text-emerald-300 mt-1 truncate">-</div><div id="distHoloExistSub" class="text-[9.5px] text-slate-300 font-semibold truncate">-</div></div>
        <div class="bg-slate-950/85 border border-amber-400/45 rounded-xl px-3 py-2"><div class="text-[9.5px] font-bold text-amber-200 uppercase">HIGHLIGHT SEMUA NPL (&lt; 3 BLN)</div><div id="distHoloNplVal" class="text-[16px] font-extrabold text-amber-300 mt-1 truncate">0 Brand Npl</div><div id="distHoloNplSub" class="text-[9.5px] text-amber-100 font-semibold truncate">-</div></div>
      </div>
      <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 overflow-hidden">
        <div class="lg:col-span-4 bg-slate-950/85 border border-cyan-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden"><div class="flex justify-between pb-1 border-b border-cyan-400/25 shrink-0"><span class="text-[10.5px] font-extrabold text-cyan-200 uppercase">1. ACTIVE, TSPM &amp; DROPSIZE PER WH</span><span class="text-[9px] text-cyan-300 font-semibold">Non-KA_WH</span></div><div id="distHoloWhListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10.5px]"></div></div>
        <div class="lg:col-span-4 bg-slate-950/85 border border-amber-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden"><div class="flex justify-between pb-1 border-b border-amber-400/25 shrink-0"><span class="text-[10.5px] font-extrabold text-amber-300 uppercase">2. HIGHLIGHT NPL &amp; % DISTRIBUTION</span><span class="text-[9px] font-bold text-amber-200">Semua Npl + Top Existing</span></div><div id="distHoloBrandListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10px]"></div></div>
        <div class="lg:col-span-4 bg-slate-950/85 border border-rose-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden"><div class="flex justify-between pb-1 border-b border-rose-400/25 shrink-0"><span class="text-[10.5px] font-extrabold text-rose-300 uppercase">3. FOKUS EKSPANSI OUTLET</span><span class="text-[9px] font-bold text-rose-200">Outlet Active Terendah</span></div><div id="distHoloFocusListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10px]"></div></div>
      </div></div>`);
  }

  function renderDistAssistantPanels() {
    ensureDistAssistantOverlay(); const it = distState.intelligence || computeDistributionIntelligence(), topEx = it.existingBrands[0];
    document.getElementById('distHoloScopePill').textContent = `Periode: ${getActivePeriodScopeLabel()}`;
    document.getElementById('distHoloActiveVal').textContent = fmtPct1(it.overallActivePct);
    document.getElementById('distHoloActiveSub').textContent = `${it.totActiveBuyers.toLocaleString('id-ID')} Aktif dari ${it.totMaster.toLocaleString('id-ID')} Master Outlet`;
    document.getElementById('distHoloTspmVal').textContent = fmtPct1(it.overallTspmActivePct);
    document.getElementById('distHoloTspmSub').textContent = `TSPM: ${it.totTspmBuyers.toLocaleString('id-ID')} Outlet • Dropsize: ${it.overallDropsize.toFixed(1).replace('.', ',')} Pack`;
    document.getElementById('distHoloExistVal').textContent = topEx ? topEx.brandName : '-';
    document.getElementById('distHoloExistSub').textContent = topEx ? `Distribusi: ${fmtPct1(topEx.avgDistPct)}` : 'Tidak ada brand Existing';
    document.getElementById('distHoloNplVal').textContent = `${it.nplBrands.length} Brand Npl`;
    document.getElementById('distHoloNplSub').textContent = it.nplBrands.length ? it.nplBrands.map(x => `${x.brandName} (${fmtPct1(x.avgDistPct)})`).join(' • ') : 'Seluruh brand berusia > 3 bulan';
    document.getElementById('distHoloWhListBox').innerHTML = it.whList.map((w, i) => `<div class="bg-slate-900/85 border border-cyan-500/25 rounded-lg p-2"><div class="flex justify-between font-extrabold"><span class="text-white">#${i+1} ${w.name}</span><span class="text-emerald-300">Active: ${fmtPct1(w.activePct)}</span></div><div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden my-1"><div class="h-full bg-gradient-to-r from-cyan-400 to-emerald-400" style="width:${Math.min(100,w.activePct).toFixed(1)}%"></div></div><div class="flex justify-between text-[9.5px] text-slate-300"><span>TSPM Active: <b class="text-sky-300">${fmtPct1(w.tspmActivePct)}</b></span><span class="text-amber-300 font-bold">Dropsize: ${w.avgDropsize.toFixed(1).replace('.',',')} Pk</span></div><div class="text-[9px] text-slate-400 mt-0.5">Master: ${w.masterOutlets.toLocaleString('id-ID')} (WS: ${w.wsOutlets} | NON WS: ${w.nonWsOutlets})</div></div>`).join('');
    document.getElementById('distHoloBrandListBox').innerHTML = [...it.nplBrands, ...it.existingBrands.slice(0, 12)].map(b => `<div class="border ${b.status==='Npl'?'border-amber-400/60 bg-amber-950/35':'border-slate-800 bg-slate-900/85'} rounded-md px-2.5 py-1.5"><div class="flex justify-between gap-1"><span class="font-extrabold text-white truncate">${b.brandName}</span><span class="${b.status==='Npl'?'text-amber-300':'text-emerald-300'} font-extrabold shrink-0">${fmtPct1(b.avgDistPct)}</span></div><div class="flex justify-between text-[9px] text-slate-300 mt-0.5"><span>${b.status==='Npl'?`<span class="px-1.5 py-0.2 rounded-xs bg-amber-400 text-slate-950 text-[8.5px] font-extrabold">HIGHLIGHT NPL • Sejak ${b.firstYm}</span>`:`<span class="px-1.5 py-0.2 rounded-xs bg-slate-700 text-slate-200 text-[8.5px] font-bold">Existing (${b.factory||'-'})</span>`}</span><span>Vol: ${Math.round(b.totalPack).toLocaleString('id-ID')} Pack</span></div></div>`).join('');
    document.getElementById('distHoloFocusListBox').innerHTML = it.focusOpportunities.length ? it.focusOpportunities.map(f => `<div class="bg-slate-900/85 border border-rose-500/30 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2"><div class="min-w-0"><div class="font-extrabold text-white truncate">${f.whDisp} • ${f.region} (${f.ch})</div><div class="text-[9px] text-slate-400">Active: ${fmtPct1(f.pctOutletActive)} • TSPM: ${fmtPct1(f.pctTspmActive)} • Drop: ${f.dropsizePack.toFixed(1).replace('.',',')} Pk</div></div><span class="px-1.5 py-0.5 rounded-xs bg-rose-500/25 border border-rose-400/50 text-rose-200 font-extrabold text-[9.5px] shrink-0">${fmtPct1(f.pctOutletActive)}</span></div>`).join('') : '<div class="text-emerald-300 text-center py-6">Seluruh region memiliki tingkat keaktifan outlet yang tinggi.</div>';
  }

  window.stopDistVoiceNarration = () => { try { window.speechSynthesis?.cancel(); } catch (_) {} };
  window.startDistVoiceNarration = () => {
    window.stopDistVoiceNarration(); if (!('speechSynthesis' in window) || !distState.tableRows.length) return;
    const it = distState.intelligence || computeDistributionIntelligence(), topEx = it.existingBrands[0], low = it.focusOpportunities[0];
    let txt = `Analisis distribusi periode terpilih menunjukkan outlet active ${fmtPct1(it.overallActivePct)}, T S P M active ${fmtPct1(it.overallTspmActivePct)}, dan rata-rata dropsize ${it.overallDropsize.toFixed(1).replace('.',',')} pack per outlet. `;
    if (it.nplBrands.length) txt += `Produk baru N P L: ${it.nplBrands.map(n => `${n.brandName} ${fmtPct1(n.avgDistPct)}`).join(', ')}. `;
    if (topEx) txt += `Existing tertinggi: ${topEx.brandName} ${fmtPct1(topEx.avgDistPct)}. `;
    if (low) txt += `Fokus ekspansi: ${low.whDisp} region ${low.region} channel ${low.ch} dengan outlet active ${fmtPct1(low.pctOutletActive)}.`;
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'id-ID'; u.rate = 1.1; const v = window.speechSynthesis.getVoices().find(x => /id[-_]ID/i.test(x.lang)); if (v) u.voice = v; window.speechSynthesis.speak(u);
  };
  window.openDistAssistantOverlay = () => { if (!distState.hasQueried || !distState.tableRows.length) return; renderDistAssistantPanels(); const el = document.getElementById('distHoloOverlay'); if (el) { el.classList.remove('hidden'); el.style.display = 'flex'; } distState.isAssistantOpen = true; window.startDistVoiceNarration(); };
  window.closeDistAssistantOverlay = () => { window.stopDistVoiceNarration(); const el = document.getElementById('distHoloOverlay'); if (el) { el.classList.add('hidden'); el.style.display = 'none'; } distState.isAssistantOpen = false; };

  const rr = (c, x, y, w, h, r) => { const rd = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + rd, y); c.arcTo(x + w, y, x + w, y + h, rd); c.arcTo(x + w, y + h, x, y + h, rd); c.arcTo(x, y + h, x, y, rd); c.arcTo(x, y, x + w, y, rd); c.closePath(); };
  const fitTxt = (c, t, mw) => { let s = String(t || ''); if (c.measureText(s).width <= mw) return s; while (s.length > 3 && c.measureText(s + '…').width > mw) s = s.slice(0, -1); return s + '…'; };
  async function renderDistDashboardToPngBlob() {
    const it = distState.intelligence || computeDistributionIntelligence(), W = 1600, H = 900, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#071122'); bg.addColorStop(1, '#0b1c36'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const rg = c.createRadialGradient(W / 2, H, 40, W / 2, H, 760); rg.addColorStop(0, 'rgba(56,189,248,.24)'); rg.addColorStop(1, 'rgba(6,14,28,0)'); c.fillStyle = rg; c.fillRect(0, 0, W, H);
    rr(c, 24, 20, W - 48, 56, 14); c.fillStyle = 'rgba(2,6,23,.92)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(34,211,238,.45)'; c.stroke();
    rr(c, 40, 33, 225, 30, 15); c.fillStyle = 'rgba(6,182,212,.22)'; c.fill(); c.strokeStyle = 'rgba(103,232,249,.65)'; c.stroke();
    c.fillStyle = '#a5f3fc'; c.font = '800 12px "Segoe UI",Arial'; c.fillText('DISTRIBUTION INTELLIGENCE', 54, 52);
    c.fillStyle = '#fff'; c.font = '800 19px "Segoe UI",Arial'; c.fillText('ANALYTICAL ASSISTANT • DISTRIBUTION DETAIL VIEW', 280, 55);
    c.fillStyle = '#7dd3fc'; c.font = '700 13px "Segoe UI",Arial'; c.textAlign = 'right'; c.fillText(`${getActivePeriodScopeLabel()} • Q-MAPS`, W - 44, 53); c.textAlign = 'left';
    const topEx = it.existingBrands[0], kW = (W - 96) / 4;
    [
      ['% OUTLET ACTIVE', fmtPct1(it.overallActivePct), `${it.totActiveBuyers.toLocaleString('id-ID')} Aktif / ${it.totMaster.toLocaleString('id-ID')} Master`, 'rgba(34,211,238,.45)', '#a5f3fc', '#fff', '#6ee7b7'],
      ['% TSPM ACTIVE & DROPSIZE', fmtPct1(it.overallTspmActivePct), `TSPM: ${it.totTspmBuyers.toLocaleString('id-ID')} • Drop: ${it.overallDropsize.toFixed(1).replace('.',',')} Pk`, 'rgba(56,189,248,.45)', '#bae6fd', '#7dd3fc', '#cbd5e1'],
      ['TOP EXISTING (> 3 BULAN)', topEx ? fitTxt(c, topEx.brandName, kW - 36) : '-', topEx ? `Distribusi: ${fmtPct1(topEx.avgDistPct)}` : '-', 'rgba(16,185,129,.45)', '#a7f3d0', '#6ee7b7', '#cbd5e1'],
      ['HIGHLIGHT SEMUA NPL (< 3 BLN)', `${it.nplBrands.length} Brand Npl`, it.nplBrands.length ? it.nplBrands.map(x => `${x.brandName} (${fmtPct1(x.avgDistPct)})`).join(' • ') : 'Semua > 3 bln', 'rgba(251,191,36,.5)', '#fde68a', '#fcd34d', '#fef3c7']
    ].forEach((k, i) => { const x = 24 + i * (kW + 16); rr(c, x, 92, kW, 104, 14); c.fillStyle = 'rgba(2,6,23,.86)'; c.fill(); c.strokeStyle = k[3]; c.stroke(); c.fillStyle = k[4]; c.font = '700 12px "Segoe UI",Arial'; c.fillText(k[0], x + 18, 120); c.fillStyle = k[5]; c.font = `${i===2?'800 22px':'800 28px'} "Segoe UI",Arial`; c.fillText(k[1], x + 18, 155); c.fillStyle = k[6]; c.font = '600 12px "Segoe UI",Arial'; c.fillText(fitTxt(c, k[2], kW - 36), x + 18, 180); });
    const cY = 212, cH = H - cY - 22, cW = (W - 80) / 3;
    const drawPanel = (x, clr, title) => { rr(c, x, cY, cW, cH, 14); c.fillStyle = 'rgba(2,6,23,.86)'; c.fill(); c.strokeStyle = clr; c.stroke(); c.fillStyle = clr.replace(/,.*?\)/, ',1)').replace('rgba', 'rgb'); c.font = '800 13.5px "Segoe UI",Arial'; c.fillText(title, x + 18, cY + 28); c.strokeStyle = clr; c.beginPath(); c.moveTo(x + 16, cY + 40); c.lineTo(x + cW - 16, cY + 40); c.stroke(); };
    drawPanel(24, 'rgba(34,211,238,.42)', '1. ACTIVE, TSPM & DROPSIZE PER WH');
    it.whList.slice(0, 3).forEach((w, i) => { const y = cY + 52 + i * 116; rr(c, 40, y, cW - 32, 104, 10); c.fillStyle = 'rgba(15,23,42,.88)'; c.fill(); c.strokeStyle = 'rgba(6,182,212,.3)'; c.stroke(); c.fillStyle = '#fff'; c.font = '800 14px "Segoe UI",Arial'; c.fillText(`#${i+1} ${w.name}`, 54, y + 25); c.textAlign = 'right'; c.fillStyle = '#6ee7b7'; c.fillText(`Active: ${fmtPct1(w.activePct)}`, 24 + cW - 30, y + 25); c.textAlign = 'left'; rr(c, 54, y + 36, cW - 60, 8, 4); c.fillStyle = '#1e293b'; c.fill(); rr(c, 54, y + 36, Math.max(8, ((cW - 60) * Math.min(100, w.activePct)) / 100), 8, 4); c.fillStyle = '#22d3ee'; c.fill(); c.fillStyle = '#7dd3fc'; c.font = '700 12px "Segoe UI",Arial'; c.fillText(`TSPM Active: ${fmtPct1(w.tspmActivePct)}`, 54, y + 64); c.textAlign = 'right'; c.fillStyle = '#fcd34d'; c.fillText(`Dropsize: ${w.avgDropsize.toFixed(1).replace('.',',')} Pk`, 24 + cW - 30, y + 64); c.textAlign = 'left'; c.fillStyle = '#94a3b8'; c.font = '600 11.5px "Segoe UI",Arial'; c.fillText(`Master: ${w.masterOutlets.toLocaleString('id-ID')} (WS: ${w.wsOutlets} | NON WS: ${w.nonWsOutlets})`, 54, y + 86); });
    const x2 = 40 + cW; drawPanel(x2, 'rgba(251,191,36,.42)', '2. HIGHLIGHT NPL & % DISTRIBUTION');
    [...it.nplBrands, ...it.existingBrands].slice(0, 8).forEach((b, i) => { const y = cY + 50 + i * 75, n = b.status === 'Npl'; rr(c, x2 + 16, y, cW - 32, 66, 9); c.fillStyle = n ? 'rgba(120,53,15,.45)' : 'rgba(15,23,42,.88)'; c.fill(); c.strokeStyle = n ? 'rgba(251,191,36,.65)' : 'rgba(148,163,184,.25)'; c.stroke(); c.fillStyle = '#fff'; c.font = '800 13px "Segoe UI",Arial'; c.fillText(fitTxt(c, b.brandName, cW - 135), x2 + 28, y + 24); c.textAlign = 'right'; c.fillStyle = n ? '#fcd34d' : '#6ee7b7'; c.fillText(fmtPct1(b.avgDistPct), x2 + cW - 28, y + 24); c.textAlign = 'left'; rr(c, x2 + 28, y + 35, n ? 175 : 108, 20, 4); c.fillStyle = n ? '#fbbf24' : 'rgba(100,116,139,.35)'; c.fill(); c.fillStyle = n ? '#0f172a' : '#e2e8f0'; c.font = '800 10px "Segoe UI",Arial'; c.fillText(n ? `HIGHLIGHT NPL • Sejak ${b.firstYm}` : `Existing (${b.factory||'-'})`, x2 + 35, y + 49); c.textAlign = 'right'; c.fillStyle = '#cbd5e1'; c.font = '600 11px "Segoe UI",Arial'; c.fillText(`Vol: ${Math.round(b.totalPack).toLocaleString('id-ID')} Pk`, x2 + cW - 28, y + 49); c.textAlign = 'left'; });
    const x3 = x2 + cW + 16; drawPanel(x3, 'rgba(251,113,133,.42)', '3. FOKUS EKSPANSI OUTLET (LOW ACTIVE)');
    it.focusOpportunities.slice(0, 8).forEach((f, i) => { const y = cY + 50 + i * 75; rr(c, x3 + 16, y, cW - 32, 66, 9); c.fillStyle = 'rgba(15,23,42,.88)'; c.fill(); c.strokeStyle = 'rgba(244,63,94,.3)'; c.stroke(); c.fillStyle = '#fff'; c.font = '800 13px "Segoe UI",Arial'; c.fillText(fitTxt(c, `${f.whDisp} • ${f.region} (${f.ch})`, cW - 125), x3 + 28, y + 24); rr(c, x3 + cW - 96, y + 10, 68, 22, 5); c.fillStyle = 'rgba(244,63,94,.25)'; c.fill(); c.strokeStyle = 'rgba(251,113,133,.5)'; c.stroke(); c.fillStyle = '#fecdd3'; c.font = '800 11.5px "Segoe UI",Arial'; c.textAlign = 'right'; c.fillText(fmtPct1(f.pctOutletActive), x3 + cW - 35, y + 25); c.textAlign = 'left'; c.fillStyle = '#94a3b8'; c.font = '600 11.5px "Segoe UI",Arial'; c.fillText(`TSPM: ${fmtPct1(f.pctTspmActive)} • Drop: ${f.dropsizePack.toFixed(1).replace('.',',')} Pk`, x3 + 28, y + 49); });
    return new Promise(res => cv.toBlob(res, 'image/png'));
  }

  window.shareDistDashboardImageToWa = async () => {
    if (!distState.tableRows.length) return;
    const b = document.getElementById('distShareWaImgBtn'), l = document.getElementById('distShareWaImgLabel'); if (b) b.disabled = true; if (l) l.textContent = 'Rendering PNG...';
    try {
      const blob = await renderDistDashboardToPngBlob(); if (!blob) return;
      const fn = `Distribution_Detail_Intelligence_${new Date().toISOString().slice(0,10)}.png`, file = new File([blob], fn, { type:'image/png' }), cap = `Analytical Assistant • Distribution Detail View (${getActivePeriodScopeLabel()})`;
      if (navigator.canShare?.({ files:[file] })) { try { await navigator.share({ files:[file], title:'Distribution Detail View', text:cap }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      let copied = false; try { if (navigator.clipboard && window.ClipboardItem) { await navigator.clipboard.write([new ClipboardItem({ 'image/png':blob })]); copied = true; } } catch (_) {}
      const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      typeof showToast === 'function' && showToast(copied ? 'Gambar tersalin! Tekan Ctrl+V di WhatsApp Web.' : 'Gambar terunduh! Silakan lampirkan di WhatsApp.', 'success');
      window.open(`https://wa.me/?text=${encodeURIComponent(cap)}`, '_blank', 'noopener,noreferrer');
    } finally { if (b) b.disabled = false; if (l) l.textContent = 'Share WA (Image)'; }
  };

  function injectDistributionDetailSection() {
    if (document.getElementById('tab-distdetail')) return;
    const mainEl = document.querySelector('#appShell main') || document.body, sec = document.createElement('section');
    sec.id = 'tab-distdetail'; sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📊 Distribution Detail View (qmaps-server)</span>
        <div class="flex items-center gap-1.5">
          <button type="button" id="distInquiryBtn" onclick="runDistributionDetailInquiry()" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg><span id="distInquiryLabel">Inquiry</span></button>
          <button type="button" onclick="exportDistributionDetailCsv()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
          <button type="button" onclick="resetDistributionDetailState();switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-1.5 text-[10.5px] shrink-0">
        ${buildDistMultiSelectHtml('wh','Wh',true)}${buildDistMultiSelectHtml('ch','Ch',false)}${buildDistMultiSelectHtml('month','Month',true)}
        <div class="flex items-center gap-1.5"><label class="w-16 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="distStartDateInput" class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800"/></div>
        ${buildDistMultiSelectHtml('region','Region',false)}${buildDistMultiSelectHtml('brand','Brand',false)}
        <div class="flex items-center gap-1.5"><label class="w-16 text-right font-semibold text-slate-700 shrink-0">Status</label><select id="distStatusSelect" onchange="distStateStatusChanged(this.value)" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800 cursor-pointer"><option value="">ALL (Existing &amp; Npl)</option><option value="Existing">Existing (&gt; 3 Bulan)</option><option value="Npl">Npl (Belum 3 Bulan)</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-16 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="distEndDateInput" class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800"/></div>
      </div>
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0"><button type="button" id="distAssistantPlayBtn" disabled onclick="openDistAssistantOverlay()" class="px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0"><span>▼</span><span>PLAY</span></button><span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">ANALYTICAL ASSISTANT (OUTLET ACTIVE, TSPM ACTIVE, DROPSIZE &amp; BRAND DISTRIBUTION)</span></div>
        <div id="distSummaryPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-700 shrink-0">Pilih filter periode (Month / Start-End Date) lalu klik Inquiry</div>
      </div>
      <div id="distSummarySectionWrap" class="hidden w-full bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs shrink-0"><div id="distSummaryScrollWrap" onscroll="syncDistHorizontalScroll('summary')" class="w-full overflow-x-auto overflow-y-hidden"><table class="table-fixed border-collapse text-[9.5px]"><thead id="distSummaryHead" class="bg-[#2B547E] text-white font-extrabold border-b border-slate-300 select-none"></thead><tbody id="distSummaryBody" class="divide-y divide-slate-200 text-slate-800"></tbody></table></div></div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Distribution Detail View</span><span id="distShowingLabel" class="ml-1.5 font-semibold text-slate-600">(0 rows loaded)</span></div>
        <div class="flex flex-wrap items-center gap-2 text-[9.5px] font-bold"><span class="text-slate-500">Order: NPL First → TSPM → PARTNER | Rules:</span><span class="text-emerald-700">■ ≥75%</span><span class="text-sky-700">■ 50-74%</span><span class="text-amber-600">■ 25-49%</span><span class="text-rose-600">■ &gt;0-24%</span><span class="text-slate-400">■ 0%</span></div>
      </div>
      <div id="distDetailSectionWrap" class="hidden relative w-full flex-1 min-h-[180px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="distLoadingOverlay" style="display:none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4"><div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span class="text-[11px] font-extrabold text-[#2B547E]">Calculating Outlet Active, TSPM Active, Dropsize &amp; Brand Distribution...</span></div>
        <div id="distTableScrollWrap" onscroll="syncDistHorizontalScroll('detail');onDistVirtualTableScroll();" class="w-full h-full overflow-x-auto overflow-y-auto"><table class="table-fixed border-collapse text-[9.5px]"><thead id="distTableHead" class="sticky top-0 z-20 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead><tbody id="distTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody></table></div>
      </div>
      <div id="distPeriodPromptBox" style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;" class="flex-1 min-h-[180px] bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-1.5 text-slate-500 p-6 select-none">
        <img src="assets/inquiry.gif" alt="Inquiry" onerror="if(!this.dataset.f){this.dataset.f='1';this.src='/assets/inquiry.gif';}else if(this.dataset.f==='1'){this.dataset.f='2';this.src='qmaps/assets/inquiry.gif';}" style="width:150px;max-width:45vw;height:auto;object-fit:contain;margin:0 auto 10px auto;display:block;"/>
        <span class="text-[12px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</span>
        <span class="text-[10.5px] max-w-md">Silakan pilih minimal satu <b>Month</b> atau tentukan <b>Start Date / End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel ringkasan dan rincian distribusi.</span>
      </div>`;
    mainEl.appendChild(sec);
  }

  let isSyncing = false;
  window.syncDistHorizontalScroll = src => { if (isSyncing) return; const sw = document.getElementById('distSummaryScrollWrap'), dw = document.getElementById('distTableScrollWrap'); if (!sw || !dw) return; isSyncing = true; if (src === 'summary') dw.scrollLeft = sw.scrollLeft; else sw.scrollLeft = dw.scrollLeft; requestAnimationFrame(() => { isSyncing = false; }); };
  window.distStateStatusChanged = v => { distState.multiFilters.status = String(v || '').trim(); };

  const mkBucket = (whDisp, ch, region, isSummary = false, isGrandTotal = false) => ({ whDisp, ch, region, isSummary, isGrandTotal, masterOutletSet:new Set(), periodActiveOutlets:new Set(), periodTspmOutlets:new Set(), totalPackQty:0, totalBio:0, brandPeriodOutlets:{}, brandCumulativeNplOutlets:{}, brandPeriodPack:{} });
  const finalizeBucket = (b, cols) => {
    const rawM = b.masterOutletSet.size, effM = rawM > 0 ? rawM : Math.max(b.periodActiveOutlets.size, 1), act = b.periodActiveOutlets.size, tspm = b.periodTspmOutlets.size, brandDistMap = {};
    cols.forEach(c => { const set = c.status === 'Npl' ? b.brandCumulativeNplOutlets[c.brandKey] : b.brandPeriodOutlets[c.brandKey]; brandDistMap[c.brandKey] = Math.min(100, ((set ? set.size : 0) / effM) * 100); });
    return { whDisp:b.whDisp, ch:b.ch, region:b.region, isSummary:b.isSummary, isGrandTotal:b.isGrandTotal, masterOutletsCount:rawM > 0 ? rawM : act, uniqueBuyersCount:act, tspmBuyersCount:tspm, pctOutletActive:Math.min(100, (act / effM) * 100), pctTspmActive:Math.min(100, (tspm / effM) * 100), dropsizePack:act > 0 ? (b.totalPackQty / act) : 0, totalPackQty:b.totalPackQty, brandDistMap };
  };

  async function computeDistributionMatrix() {
    const [master] = await Promise.all([ensureMasterCustomersLoaded(), ensureSalesManifestAndBrandLaunchHistory()]);
    const { wh:selWh, region:selReg, ch:selCh, brand:selBrand, month:selMonth, status:selStatus } = distState.multiFilters;
    const sd = (document.getElementById('distStartDateInput')?.value || '').trim(), ed = (document.getElementById('distEndDateInput')?.value || '').trim();
    let tMonths = selMonth.size ? [...selMonth].sort() : ((sd || ed) ? distState.manifestMonths : []);
    if (sd || ed) { const sY = sd ? sd.slice(0,7) : '2025-01', eY = ed ? ed.slice(0,7) : '2099-12'; tMonths = tMonths.filter(m => m >= sY && m <= eY); }
    const maxEnd = ed || (tMonths.length ? `${tMonths.at(-1)}-31` : '2099-12-31'), needed = new Set(tMonths);
    Object.values(distState.brandLaunchMeta).forEach(m => { if (m.status === 'Npl') distState.manifestMonths.forEach(ym => { if (ym >= m.firstYm && ym <= maxEnd.slice(0,7)) needed.add(ym); }); });
    const allM = [...needed].sort(); await Promise.all(allM.map(loadSingleSalesMonth));
    const regToWh = {}; allM.forEach(ym => (distState.salesByMonthCache[ym] || []).forEach(r => { if (r.region !== '-' && r.whDisp !== '-' && !isExcludedKaWarehouse(r.whDisp)) regToWh[r.region] = r.whDisp; }));
    const gMap = {}, wMap = {}, grand = mkBucket('TOTAL ALL WH','ALL','GRAND TOTAL',true,true);
    const getG = (w, c, r) => { const k = `${normalizeWhKey(w)}||${c}||${r}`; return gMap[k] || (gMap[k] = mkBucket(w, c, r)); };
    const getW = w => { const k = normalizeWhKey(w); return wMap[k] || (wMap[k] = mkBucket(w, 'ALL', 'SUMMARY WH', true)); };
    master.forEach(m => {
      const rw = (m.whDisp && m.whDisp !== '-') ? m.whDisp : (regToWh[m.region] || '-'); if (!rw || rw === '-' || isExcludedKaWarehouse(rw)) return;
      if ((selWh.size && !selWh.has(rw)) || (selReg.size && !selReg.has(m.region)) || (selCh.size && !selCh.has(m.ch))) return;
      if (m.custCode) [getG(rw, m.ch, m.region), getW(rw), grand].forEach(b => b.masterOutletSet.add(m.custCode));
    });
    const tSet = new Set(tMonths), bPack = {}, bInfo = {};
    for (const ym of allM) {
      const inT = tSet.has(ym);
      for (const r of (distState.salesByMonthCache[ym] || [])) {
        if (!r.brandKey || isExcludedKaWarehouse(r.whDisp) || (selWh.size && !selWh.has(r.whDisp)) || (selReg.size && !selReg.has(r.region)) || (selCh.size && !selCh.has(r.ch))) continue;
        const meta = distState.brandLaunchMeta[r.brandKey] || { brandKey:r.brandKey, brandName:r.brandName, factory:r.factory||'TSPM', firstDate:r.isoDate||`${ym}-01`, firstYm:ym, status:'Existing' };
        const bkts = [getG(r.whDisp, r.ch, r.region), getW(r.whDisp), grand];
        if (meta.status === 'Npl' && r.custCode && (!meta.firstDate || !r.isoDate || r.isoDate >= meta.firstDate) && (!r.isoDate || r.isoDate <= maxEnd)) bkts.forEach(b => { (b.brandCumulativeNplOutlets[r.brandKey] || (b.brandCumulativeNplOutlets[r.brandKey] = new Set())).add(r.custCode); });
        if (!inT || (sd && r.isoDate && r.isoDate < sd) || (ed && r.isoDate && r.isoDate > ed)) continue;
        const isTspm = r.factory.includes('TSPM');
        bkts.forEach(b => { if (r.custCode) { b.periodActiveOutlets.add(r.custCode); if (isTspm) b.periodTspmOutlets.add(r.custCode); } b.totalPackQty += r.qty; b.totalBio += r.bio; });
        if ((selBrand.size && !selBrand.has(r.brandName)) || (selStatus && meta.status !== selStatus)) continue;
        if (!bInfo[r.brandKey]) bInfo[r.brandKey] = { brandKey:r.brandKey, brandName:r.brandName, factory:r.factory||meta.factory||'TSPM', status:meta.status, firstYm:meta.firstYm, firstDate:meta.firstDate };
        bPack[r.brandKey] = (bPack[r.brandKey] || 0) + r.qty;
        bkts.forEach(b => { b.brandPeriodPack[r.brandKey] = (b.brandPeriodPack[r.brandKey] || 0) + r.qty; if (r.custCode) (b.brandPeriodOutlets[r.brandKey] || (b.brandPeriodOutlets[r.brandKey] = new Set())).add(r.custCode); });
      }
    }
    Object.values(distState.brandLaunchMeta).forEach(m => { if (m.status === 'Npl' && (!selBrand.size || selBrand.has(m.brandName)) && (!selStatus || m.status === selStatus) && !bInfo[m.brandKey]) { bInfo[m.brandKey] = { brandKey:m.brandKey, brandName:m.brandName, factory:m.factory||'TSPM', status:m.status, firstYm:m.firstYm, firstDate:m.firstDate }; bPack[m.brandKey] = 0; } });
    const cols = Object.values(bInfo).map(b => ({ ...b, totalPack:bPack[b.brandKey]||0 })).sort((a, b) => (a.status==='Npl'?1:2) - (b.status==='Npl'?1:2) || getFacRank(a.factory) - getFacRank(b.factory) || (Math.abs(b.totalPack - a.totalPack) > 0.01 ? b.totalPack - a.totalPack : a.brandName.localeCompare(b.brandName)));
    const whSums = Object.values(wMap).filter(w => w.masterOutletSet.size || w.periodActiveOutlets.size).map(w => finalizeBucket(w, cols)).sort((a, b) => compareWh(a.whDisp, b.whDisp));
    distState.summaryRows = (grand.masterOutletSet.size || grand.periodActiveOutlets.size) ? [...whSums, finalizeBucket(grand, cols)] : whSums;
    distState.tableRows = Object.values(gMap).filter(g => g.masterOutletSet.size || g.periodActiveOutlets.size).map(g => finalizeBucket(g, cols)).sort((a, b) => compareWh(a.whDisp, b.whDisp) || a.ch.localeCompare(b.ch) || a.region.localeCompare(b.region));
    distState.activeBrandCols = cols; distState.intelligence = computeDistributionIntelligence(); return distState.tableRows;
  }

  const fmtCell = (val, dark = false) => { const n = Number(val) || 0, s = fmtPct1(n); return `<span class="${dark?(n>=75?'font-extrabold text-emerald-300':n>=50?'font-extrabold text-sky-300':n>=25?'font-bold text-amber-300':n>0?'font-bold text-rose-300':'text-slate-400'):(n>=75?'font-extrabold text-emerald-700':n>=50?'font-extrabold text-sky-700':n>=25?'font-bold text-amber-600':n>0?'font-semibold text-rose-600':'text-slate-400')}">${s}</span>`; };
  function renderDistributionTableHeader() {
    const sw = document.getElementById('distSummarySectionWrap'), sh = document.getElementById('distSummaryHead'), sb = document.getElementById('distSummaryBody'), th = document.getElementById('distTableHead'), cols = distState.activeBrandCols || [];
    if (sw && sh && sb) {
      if (!distState.hasQueried || !distState.summaryRows.length) sw.classList.add('hidden');
      else {
        sw.classList.remove('hidden');
        sh.innerHTML = `<tr><th style="width:${COL_W.sumWh}px;min-width:${COL_W.sumWh}px;" class="sticky left-0 z-30 bg-[#1E3A5F] px-1 py-1 border-r border-slate-500 text-left text-[8.5px]">Summary WH</th><th style="width:${COL_W.sumMaster}px;min-width:${COL_W.sumMaster}px;" class="sticky left-[${COL_W.sumWh}px] z-30 bg-[#1E3A5F] px-1 py-1 border-r border-slate-400 text-right text-[8.5px]">Master Outlet</th><th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-500 text-right text-[8px]">% Outlet Active</th><th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-500 text-right text-[8px]">% TSPM Active</th><th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-400 text-right text-[8px]">Dropsize (Pack)</th>${cols.map(b => `<th style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;" class="px-0.5 py-1 border-r border-slate-500 text-center align-middle whitespace-normal break-words leading-tight"><div class="font-extrabold text-[8px]">${b.brandName}</div><div><span class="inline-block mt-0.5 px-1 rounded-xs ${b.status==='Npl'?'bg-amber-300 text-slate-950 font-extrabold':'bg-white/15 text-sky-100 font-semibold'} text-[7px] leading-none py-0.5">${b.status==='Npl'?`Npl•${b.firstYm.slice(2)}`:(b.factory.includes('PARTNER')?'PRT':'TSPM')}</span></div></th>`).join('')}</tr>`;
        sb.innerHTML = distState.summaryRows.map(s => { const g = s.isGrandTotal, bd = g ? 'border-slate-600' : 'border-slate-300'; return `<tr class="${g?'bg-[#0F294A] text-white font-extrabold border-t-2 border-amber-400':'bg-[#F0F7FF] hover:bg-sky-100/70 text-[#1E3A5F] font-bold'}"><td style="width:${COL_W.sumWh}px;min-width:${COL_W.sumWh}px;" class="sticky left-0 z-20 ${g?'bg-[#0F294A] text-amber-300':'bg-[#F0F7FF] text-[#1E3A5F]'} px-1 py-0.5 border-r ${bd} text-[9px]">${g?'★ TOTAL ALL':s.whDisp}</td><td style="width:${COL_W.sumMaster}px;min-width:${COL_W.sumMaster}px;" class="sticky left-[${COL_W.sumWh}px] z-20 ${g?'bg-[#0F294A] text-white':'bg-[#F0F7FF] text-slate-700'} px-1 py-0.5 border-r ${g?'border-slate-500':'border-slate-400'} text-right font-mono text-[9px]">${s.masterOutletsCount.toLocaleString('id-ID')}</td><td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-1 py-0.5 border-r ${bd} text-right text-[9px]">${fmtCell(s.pctOutletActive,g)}</td><td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-1 py-0.5 border-r ${bd} text-right text-[9px]">${fmtCell(s.pctTspmActive,g)}</td><td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-1 py-0.5 border-r ${g?'border-slate-500':'border-slate-400'} text-right font-extrabold text-[9px]">${s.dropsizePack.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})}</td>${cols.map(b => `<td style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;" class="px-1 py-0.5 border-r ${bd} text-right text-[9px]">${fmtCell(s.brandDistMap[b.brandKey]||0,g)}</td>`).join('')}</tr>`; }).join('');
      }
    }
    if (th) th.innerHTML = `<tr><th style="width:${COL_W.wh}px;min-width:${COL_W.wh}px;" class="sticky left-0 z-30 bg-[#D9E2EC] px-1 py-1 border-r border-slate-300 text-left text-[8.5px]">Warehouse</th><th style="width:${COL_W.ch}px;min-width:${COL_W.ch}px;" class="sticky left-[${COL_W.wh}px] z-30 bg-[#D9E2EC] px-0.5 py-1 border-r border-slate-300 text-center text-[8.5px]">Ch</th><th style="width:${COL_W.region}px;min-width:${COL_W.region}px;" class="sticky left-[${COL_W.wh+COL_W.ch}px] z-30 bg-[#D9E2EC] px-1 py-1 border-r border-slate-300 text-left text-[8.5px]">Region</th><th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-300 text-right text-[8px]">% Outlet Active</th><th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-300 text-right text-[8px]">% TSPM Active</th><th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-300 text-right text-[8px]">Dropsize (Pack)</th>${cols.map(b => `<th style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;" class="px-0.5 py-1 border-r border-slate-300 text-center align-middle whitespace-normal break-words leading-tight bg-[#E2E8F0]"><div class="font-extrabold text-[#1E3A5F] text-[8px]">${b.brandName}</div><div><span class="inline-block mt-0.5 px-1 rounded-xs ${b.status==='Npl'?'bg-amber-200 text-amber-900 border border-amber-400 font-extrabold':'bg-slate-200 text-slate-700 border border-slate-300 font-bold'} text-[7px] leading-none py-0.5">${b.status==='Npl'?`Npl•${b.firstYm.slice(2)}`:(b.factory.includes('PARTNER')?'PRT':'TSPM')}</span></div></th>`).join('')}</tr>`;
  }

  function renderDistVirtualTable(reset = false) {
    const tb = document.getElementById('distTableBody'), sw = document.getElementById('distTableScrollWrap'); if (!tb || !sw) return;
    const cols = distState.activeBrandCols || [], tc = 6 + cols.length, tot = distState.tableRows.length;
    if (!tot) { distState.lastVRange = { start:-1, end:-1, total:0 }; tb.innerHTML = `<tr><td colspan="${tc}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data distribusi sesuai filter yang dipilih.</td></tr>`; return; }
    const s = Math.max(0, Math.floor((sw.scrollTop || 0) / ROW_H) - 12), e = Math.min(tot, Math.ceil(((sw.scrollTop || 0) + (sw.clientHeight || 420)) / ROW_H) + 12);
    if (!reset && distState.lastVRange.start === s && distState.lastVRange.end === e && distState.lastVRange.total === tot) return;
    distState.lastVRange = { start:s, end:e, total:tot };
    let html = s > 0 ? `<tr style="height:${s * ROW_H}px;"><td colspan="${tc}" style="padding:0;border:none;"></td></tr>` : '';
    for (let i = s; i < e; i++) {
      const r = distState.tableRows[i], bg = i % 2 ? 'bg-[#F8FAFC]' : 'bg-white';
      html += `<tr style="height:${ROW_H}px;" class="${i%2?'bg-slate-50/80':'bg-white'} hover:bg-blue-50/70"><td style="width:${COL_W.wh}px;min-width:${COL_W.wh}px;height:${ROW_H}px;" class="sticky left-0 z-10 ${bg} px-1 py-0.5 border-r border-slate-200 font-bold text-slate-800 text-[8.5px]">${r.whDisp}</td><td style="width:${COL_W.ch}px;min-width:${COL_W.ch}px;height:${ROW_H}px;" class="sticky left-[${COL_W.wh}px] z-10 ${bg} px-0.5 py-0.5 border-r border-slate-200 text-center font-semibold text-slate-700 text-[8.5px]">${r.ch}</td><td style="width:${COL_W.region}px;min-width:${COL_W.region}px;height:${ROW_H}px;" class="sticky left-[${COL_W.wh+COL_W.ch}px] z-10 ${bg} px-1 py-0.5 border-r border-slate-300 font-semibold text-slate-700 text-[8.5px]">${r.region}</td><td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;height:${ROW_H}px;" class="px-1 py-0.5 border-r border-slate-200 text-right text-[9px]">${fmtCell(r.pctOutletActive,false)}</td><td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;height:${ROW_H}px;" class="px-1 py-0.5 border-r border-slate-200 text-right text-[9px]">${fmtCell(r.pctTspmActive,false)}</td><td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;height:${ROW_H}px;" class="px-1 py-0.5 border-r border-slate-300 text-right font-extrabold text-slate-900 text-[9px]">${r.dropsizePack.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})}</td>${cols.map(b => `<td style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;height:${ROW_H}px;" class="px-1 py-0.5 border-r border-slate-200 text-right text-[9px]">${fmtCell(r.brandDistMap[b.brandKey]||0,false)}</td>`).join('')}</tr>`;
    }
    if (e < tot) html += `<tr style="height:${(tot - e) * ROW_H}px;"><td colspan="${tc}" style="padding:0;border:none;"></td></tr>`;
    tb.innerHTML = html;
  }
  window.onDistVirtualTableScroll = () => { if (!distState.vScrollRaf) distState.vScrollRaf = requestAnimationFrame(() => { distState.vScrollRaf = null; renderDistVirtualTable(false); }); };

  function updateDistSummaryBadge() {
    const se = document.getElementById('distShowingLabel'), pe = document.getElementById('distSummaryPill'), g = distState.summaryRows.find(s => s.isGrandTotal);
    if (se) se.textContent = `(${distState.tableRows.length.toLocaleString('id-ID')} rows loaded)`;
    if (pe) pe.textContent = distState.hasQueried ? `Master: ${(g?.masterOutletsCount||0).toLocaleString('id-ID')} • Active: ${fmtPct1(g?.pctOutletActive)} • TSPM Active: ${fmtPct1(g?.pctTspmActive)} • Dropsize: ${(g?.dropsizePack||0).toFixed(1).replace('.',',')} Pack` : 'Pilih filter periode (Month / Start-End Date) lalu klik Inquiry';
  }

  window.runDistributionDetailInquiry = async () => {
    injectDistributionDetailSection();
    const sd = (document.getElementById('distStartDateInput')?.value || '').trim(), ed = (document.getElementById('distEndDateInput')?.value || '').trim();
    if (!distState.multiFilters.month.size && !sd && !ed) return typeof showToast === 'function' && showToast('Pilih filter periode (Month atau Start/End Date) terlebih dahulu!', 'warning');
    const pb = document.getElementById('distPeriodPromptBox'); if (pb) { pb.classList.add('hidden'); pb.style.display = 'none'; }
    const dw = document.getElementById('distDetailSectionWrap'); if (dw) { dw.classList.remove('hidden'); dw.classList.add('flex'); }
    const ov = document.getElementById('distLoadingOverlay'), btn = document.getElementById('distInquiryBtn'), lbl = document.getElementById('distInquiryLabel');
    if (ov) { ov.classList.remove('hidden'); ov.style.display = 'flex'; } if (btn) btn.disabled = true; if (lbl) lbl.textContent = 'Retrieving...';
    try {
      await computeDistributionMatrix(); distState.hasQueried = true; setDistAssistantPlayEnabled(distState.tableRows.length > 0); renderDistributionTableHeader();
      const sw = document.getElementById('distSummaryScrollWrap'), dw2 = document.getElementById('distTableScrollWrap');
      if (sw) sw.scrollLeft = 0; if (dw2) { dw2.scrollTop = 0; dw2.scrollLeft = 0; }
      renderDistVirtualTable(true); updateDistSummaryBadge();
    } catch (err) { typeof showToast === 'function' && showToast('Gagal memuat Distribution Detail: ' + err.message, 'error'); }
    finally { if (ov) { ov.classList.add('hidden'); ov.style.display = 'none'; } if (btn) btn.disabled = false; if (lbl) lbl.textContent = 'Inquiry'; }
  };

  window.resetDistributionDetailState = () => {
    window.closeDistAssistantOverlay(); distState.summaryRows = []; distState.tableRows = []; distState.activeBrandCols = []; distState.intelligence = null; distState.hasQueried = false;
    distState.lastVRange = { start:-1, end:-1, total:-1 }; distState.multiFilters.status = ''; setDistAssistantPlayEnabled(false);
    ['wh','region','ch','brand','month'].forEach(k => { distState.multiFilters[k].clear(); updateDistMultiLabel(k); });
    ['distStatusSelect','distStartDateInput','distEndDateInput'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('distSummarySectionWrap')?.classList.add('hidden');
    const dw = document.getElementById('distDetailSectionWrap'); if (dw) { dw.classList.add('hidden'); dw.classList.remove('flex'); }
    const pb = document.getElementById('distPeriodPromptBox'); if (pb) { pb.classList.remove('hidden'); pb.style.display = 'flex'; }
    updateDistSummaryBadge();
  };

  window.exportDistributionDetailCsv = () => {
    if (!distState.hasQueried || !distState.tableRows.length) return typeof showToast === 'function' && showToast('Pilih filter periode dan klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
    const cols = distState.activeBrandCols || [], hdr = ['Warehouse','Ch','Region','Master Outlet','% Outlet Active','% TSPM Active','Dropsize (Pack)', ...cols.map(b => `${b.brandName} (${b.status} - ${b.factory}) %`)];
    const lines = [hdr.join(','), ...[...distState.summaryRows, ...distState.tableRows].map(r => [`"${r.whDisp}"`,`"${r.ch}"`,`"${r.region}"`,r.masterOutletsCount,`"${r.pctOutletActive.toFixed(2)}%"`,`"${r.pctTspmActive.toFixed(2)}%"`,r.dropsizePack.toFixed(2), ...cols.map(b => `"${(r.brandDistMap[b.brandKey]||0).toFixed(2)}%"`)].join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' })); a.download = `Distribution_Detail_View_${new Date().toISOString().slice(0,10)}.csv`; a.click();
  };

  const closeSilently = () => { window.closeDistAssistantOverlay(); const s = document.getElementById('tab-distdetail'); if (s && !s.classList.contains('hidden')) { s.classList.add('hidden'); s.classList.remove('flex'); } document.querySelector('[data-sidebar-leaf="distdetail"]')?.classList.remove('bg-sky-100','text-[#0284C7]'); };
  function installAutoClose() {
    if (window.__DIST_DETAIL_AUTOCLOSE_INSTALLED__) return; window.__DIST_DETAIL_AUTOCLOSE_INSTALLED__ = true;
    if (typeof window.switchTab === 'function') { const o = window.switchTab; window.switchTab = function (t, ...a) { if (t !== 'distdetail') closeSilently(); return o.apply(this, [t, ...a]); }; }
    if (typeof window.hideAllWorkspaceSections === 'function') { const o = window.hideAllWorkspaceSections; window.hideAllWorkspaceSections = function (...a) { closeSilently(); return o.apply(this, a); }; }
    document.addEventListener('click', e => { const n = e.target.closest('[data-sidebar-leaf],[onclick*="switchTab"],[onclick*="openSalesmanSalesDetailView"],[onclick*="openCmEcReportView"],[onclick*="openDepStockStatusView"],[onclick*="openOrgChartModule"],[onclick*="openUserManagementModule"]'); if (n && n.getAttribute('data-sidebar-leaf') !== 'distdetail') closeSilently(); }, true);
  }
  installAutoClose();

  window.openDistributionDetailView = async () => {
    installAutoClose(); window.hideAllWorkspaceSections?.();
    document.querySelector('[data-sidebar-leaf="distdetail"]')?.classList.add('bg-sky-100','text-[#0284C7]');
    injectDistributionDetailSection();
    const mainEl = document.querySelector('#appShell main'); if (mainEl) { mainEl.classList.remove('overflow-y-auto'); mainEl.classList.add('overflow-hidden','relative'); }
    ['utama','profile','salesreport'].forEach(t => { const el = document.getElementById(`tab-${t}`); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    ['tab-mymenu-viewer','tab-database','tab-salesdetail','tab-depstock','tab-cmecreport','tab-org-chart','tab-org-table'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    const sec = document.getElementById('tab-distdetail'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = 'Report MNT. > Distribution Detail View';
    window.resetDistributionDetailState();
    await Promise.all([ensureMasterCustomersLoaded(), ensureSalesManifestAndBrandLaunchHistory()]);
  };
})();