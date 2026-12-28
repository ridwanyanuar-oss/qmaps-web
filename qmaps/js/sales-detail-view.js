// =========================================================================
// QMAPS: SALES DETAIL VIEW (qmaps-server + R2 ARCHIVE DIRECT + COMPACT + LOCK)
// File: qmaps/js/sales-detail-view.js
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;
  const SALES_API_URL = '/api/sales_detail', BATCH_RENDER_SIZE = 40;
  const ALLOWED_WH_LIST = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'], ALLOWED_CH_LIST = ['WS', 'NON WS'];
  const MONTH_NAMES_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const RAW_HEADERS_12 = ["Ws. Name","CH","Region","Sales Date","Customer Code","Customer Name","Pita Cukai","Prod. Code","Brand","Sales Qty.","Sales Price","Bio","FACTORY","FAM"];

  const srState = {
    monthCache: {}, comparisonCache: {}, latestDataDateIso: null, filteredRecords: [], summaryExportRows: [],
    loadedCount: 0, renderedCount: 0, pageSize: 100000, hasQueried: false, isBusy: false, lastMetrics: null,
    multiFilters: { wh: new Set(), ch: new Set(), region: new Set(), factory: new Set(), brand: new Set(), fam: new Set() },
    optionsCache: { wh: [], ch: [], region: [], factory: [], brand: [], fam: [] }
  };
  let __productMapCache = null;
  const __monthInflight = {};

  function getCurrentYmWitaClient() {
    const nowWita = new Date(Date.now() + 8 * 3600 * 1000);
    return `${nowWita.getUTCFullYear()}-${String(nowWita.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  function ensureAnalyticalAssistantLoaded() {
    if (window.__QMAPS_ANALYTICAL_ASSISTANT_LOADED__ && window.QmapsAnalyticalAssistant) return Promise.resolve(true);
    return new Promise((res) => {
      const ex = document.querySelector('script[data-module="analytical-assistant"]');
      if (ex) { ex.addEventListener('load', () => res(true), { once: true }); ex.addEventListener('error', () => res(false), { once: true }); return; }
      const s = document.createElement('script');
      s.src = `js/analytical-assistant.js?v=202612281738${Date.now()}`; s.dataset.module = 'analytical-assistant';
      s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s);
    });
  }

  function ensureWakeupAudioEl() {
    let el = document.getElementById('srWakeupSfx');
    if (!el) {
      document.body.insertAdjacentHTML('beforeend', `<audio id="srWakeupSfx" preload="auto"><source src="wakeup.mp3" type="audio/mpeg"><source src="/wakeup.mp3" type="audio/mpeg"><source src="qmaps/wakeup.mp3" type="audio/mpeg"><source src="wakeup.wav" type="audio/wav"><source src="wakeup.ogg" type="audio/ogg"></audio>`);
      el = document.getElementById('srWakeupSfx');
    }
    return el;
  }
  function playWakeupSynthFallback() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = new AC(); if (ctx.state === 'suspended') ctx.resume(); const now = ctx.currentTime;
      [{f:523.25,s:0,d:.28,p:.14},{f:659.25,s:.08,d:.3,p:.15},{f:783.99,s:.16,d:.34,p:.16},{f:1046.5,s:.24,d:.65,p:.19}].forEach(n => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(n.f, now + n.s);
        g.gain.setValueAtTime(0.0001, now + n.s); g.gain.exponentialRampToValueAtTime(n.p, now + n.s + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, now + n.s + n.d); o.connect(g); g.connect(ctx.destination);
        o.start(now + n.s); o.stop(now + n.s + n.d + 0.02);
      });
    } catch (_) {}
  }
  function playRetrieveDoneWakeup() {
    const a = ensureWakeupAudioEl();
    if (a) { try { a.pause(); a.currentTime = 0; a.volume = 0.85; const p = a.play(); if (p && p.catch) p.catch(playWakeupSynthFallback); return; } catch (_) {} }
    playWakeupSynthFallback();
  }

  function syncExcelBtnState() {
    const btn = document.getElementById('srRepExcelBtn'); if (!btn) return;
    const isReady = srState.hasQueried && srState.filteredRecords.length > 0 && srState.loadedCount >= srState.filteredRecords.length && !srState.isBusy;
    btn.disabled = !isReady;
    btn.className = isReady
      ? 'px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs transition-colors'
      : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-not-allowed';
    btn.title = isReady ? 'Export seluruh data ke Excel (CSV)' : 'Selesaikan seluruh Additional Inquiry terlebih dahulu untuk mengaktifkan Export Excel';
  }
  function setSummarizeButtonEnabled(enabled) {
    const btn = document.getElementById('srRepSummarizeBtn'); if (!btn) return;
    const allLoaded = srState.hasQueried && srState.filteredRecords.length > 0 && srState.loadedCount >= srState.filteredRecords.length;
    const ok = Boolean(enabled) && allLoaded && !srState.isBusy;
    btn.disabled = !ok;
    btn.className = ok
      ? 'px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors'
      : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed';
    btn.title = ok ? 'Tampilkan ringkasan Volume Bio by Warehouse & Channel' : 'Selesaikan seluruh Additional Inquiry terlebih dahulu untuk mengaktifkan Summarize';
  }
  function syncAddInquiryBtnState() {
    const btn = document.getElementById('srRepAddInquiryBtn');
    if (btn) {
      const hasMore = srState.hasQueried && srState.loadedCount < srState.filteredRecords.length;
      btn.disabled = srState.isBusy || !hasMore;
      btn.className = (!srState.isBusy && hasMore)
        ? 'px-2.5 py-0.5 bg-[#3A5F85] hover:bg-[#2B547E] text-white border border-[#3A5F85] text-[10px] font-bold rounded-xs cursor-pointer shrink-0'
        : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0';
    }
    syncExcelBtnState();
    setSummarizeButtonEnabled(srState.summaryExportRows?.length > 0);
  }
  function setAssistantPlayButtonEnabled(enabled) {
    const btn = document.getElementById('srRepDashToggleBtn'); if (!btn) return;
    const ok = Boolean(enabled) && !srState.isBusy; btn.disabled = !ok;
    btn.className = ok
      ? 'px-2.5 py-0.5 bg-gradient-to-r from-[#2B547E] to-[#0284C7] hover:opacity-95 text-white border border-sky-700 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs transition-all'
      : 'px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0';
    btn.title = ok ? 'Buka Transparent Hologram ANALYTICAL ASSISTANT' : 'Pilih periode dan klik Inquiry terlebih dahulu untuk mengaktifkan Analytical Assistant';
  }
  function setPageLocked(locked) {
    srState.isBusy = Boolean(locked);
    document.getElementById('srPageLockOverlay')?.classList.toggle('hidden', !locked);
    const sec = document.getElementById('tab-salesreport'); if (!sec) return;
    sec.querySelectorAll('button, input, select').forEach(el => {
      if (locked) { if (!el.hasAttribute('data-prev-disabled')) el.setAttribute('data-prev-disabled', el.disabled ? '1' : '0'); el.disabled = true; }
      else { el.disabled = el.getAttribute('data-prev-disabled') === '1'; el.removeAttribute('data-prev-disabled'); }
    });
    if (!locked) {
      syncAddInquiryBtnState();
      setAssistantPlayButtonEnabled(srState.hasQueried && srState.lastMetrics?.totalRows > 0);
    }
  }
  function showLoadingOverlay(show) {
    const ov = document.getElementById('srRepLoadingOverlay'); setPageLocked(show); if (!ov) return;
    ov.classList.toggle('hidden', !show); ov.style.display = show ? 'flex' : 'none';
  }

  window.openSalesBioSummaryModal = function () {
    if (srState.isBusy) return;
    if (!srState.hasQueried || !srState.summaryExportRows?.length) {
      if (typeof showToast === 'function') showToast('Pilih periode dan klik Inquiry terlebih dahulu untuk melihat Summarize.', 'warning');
      return;
    }
    if (srState.loadedCount < srState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Selesaikan seluruh Additional Inquiry terlebih dahulu sebelum membuka Summarize.', 'warning');
      return;
    }
    const m = document.getElementById('srBioSummaryModal'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };
  window.closeSalesBioSummaryModal = function () {
    const m = document.getElementById('srBioSummaryModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  function pickField(row, keys, fb = '-') {
    if (!row || typeof row !== 'object') return fb;
    for (let i = 0; i < keys.length; i++) { const v = row[keys[i]]; if (v !== undefined && v !== null && v !== '') return v; }
    return fb;
  }
  function extractPitaCukai(b) {
    const s = String(b || '').trim(); if (!s || s === '-') return '-';
    const m = s.match(/^(\d{2})/) || s.match(/(\d{2})/); return m ? `20${m[1]}` : '-';
  }
  function normalizeWhKey(w) { return String(w || '').toUpperCase().replace(/^AMO[\s_-]+/i, '').replace(/[_\s-]+WH$/i, '').replace(/[^A-Z0-9]/g, '').trim(); }
  function formatProperWh(w) {
    const n = normalizeWhKey(w);
    if (n.includes('BANJARMASIN')) return 'Banjarmasin_Wh';
    if (n.includes('BATULICIN')) return 'Batulicin_Wh';
    if (n.includes('HULUSUNGAI')) return 'Hulu Sungai_Wh';
    return (n === 'KA' || n.startsWith('KA')) ? 'KA_Wh' : String(w || '-').trim();
  }
  function normalizeChGroup(c) { const s = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return (s === 'WS' || s.includes('WHOLESALER')) ? 'WS' : 'NON WS'; }
  function getWarehouseSortRank(w) {
    const n = normalizeWhKey(w);
    return n.includes('BANJARMASIN') ? 1 : n.includes('BATULICIN') ? 2 : n.includes('HULUSUNGAI') ? 3 : (n === 'KA' || n.startsWith('KA')) ? 4 : 99;
  }
  function compareWarehousesByPriority(a, b) { const d = getWarehouseSortRank(a) - getWarehouseSortRank(b); return d !== 0 ? d : String(a || '').localeCompare(String(b || '')); }

  function computeRowDatesFast(row, expMo) {
    const raw = String(pickField(row, ['Sales Date','sales_date','Date'], '')).trim();
    if (!raw) { row._dispDate = '-'; row._isoDate = ''; return; }
    const im = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (im) { const mm = im[2].padStart(2,'0'), dd = im[3].padStart(2,'0'); row._dispDate = `${dd}/${mm}/${im[1]}`; row._isoDate = `${im[1]}-${mm}-${dd}`; return; }
    const sm = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (sm) {
      const p1 = +sm[1], p2 = +sm[2]; let d = p1, m = p2;
      if (p1 > 12) { d = p1; m = p2; } else if (p2 > 12) { m = p1; d = p2; }
      else if (expMo && p1 === expMo && p2 !== expMo) { m = p1; d = p2; }
      else if (expMo && p2 === expMo && p1 !== expMo) { d = p1; m = p2; }
      else { m = p1; d = p2; }
      const dd = String(d).padStart(2,'0'), mm = String(m).padStart(2,'0');
      row._dispDate = `${dd}/${mm}/${sm[3]}`; row._isoDate = `${sm[3]}-${mm}-${dd}`; return;
    }
    row._dispDate = raw; row._isoDate = '';
  }
  function normalizeRow(raw, headersRef = RAW_HEADERS_12, expMo = 0) {
    if (!raw) return null; let obj = raw;
    if (Array.isArray(raw)) { obj = {}; for (let i = 0; i < headersRef.length; i++) obj[headersRef[i]] = raw[i]; }
    if (!obj['Brand']) obj['Brand'] = obj['Prod. Name'] || '-';
    if (obj['Bio'] === undefined || obj['Bio'] === null || obj['Bio'] === '') obj['Bio'] = obj['BIO'] ?? 0;
    obj['Pita Cukai'] = extractPitaCukai(pickField(obj, ['Batch No.','batch_no','Batch No'], ''));
    obj._pitaCukai = obj['Pita Cukai']; obj._fileMonth = expMo;
    obj._whProper = formatProperWh(pickField(obj, ['Ws. Name','ws_name'], '-'));
    obj._chGroup = normalizeChGroup(pickField(obj, ['CH','Channel(Mid)','channel_mid'], 'NON WS'));
    computeRowDatesFast(obj, expMo); return obj;
  }
  function formatSalesDateDisplay(r) { if (r && r._dispDate !== undefined) return r._dispDate; computeRowDatesFast(r, +(r?._fileMonth || 0)); return r?._dispDate || '-'; }
  function toIsoDateComparable(r) { if (r && r._isoDate !== undefined) return r._isoDate; computeRowDatesFast(r, +(r?._fileMonth || 0)); return r?._isoDate || ''; }
  function getTodayIsoString() { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; }
  function formatIsoToSlash(s) { if (!s || !s.includes('-')) return '-'; const [y,m,d] = s.split('-'); return `${d}/${m}/${y}`; }
  function getMonthKeysInRange(f, t) {
    const a = f || getTodayIsoString(), b = t || a; let [sY, sM] = a.split('-').map(Number), [eY, eM] = b.split('-').map(Number);
    if (!sY || !sM || !eY || !eM) return [a.slice(0,7)];
    const out = []; while ((sY < eY || (sY === eY && sM <= eM)) && out.length < 60) { out.push(`${sY}-${String(sM).padStart(2,'0')}`); if (++sM > 12) { sM = 1; sY++; } }
    return out;
  }
  function syncDynamicBatchSizeByDateRange() {
    srState.pageSize = 100000; const fmt = '100,000';
    const info = document.getElementById('srRepBatchNoticeText'), add = document.getElementById('srRepAddInquiryBtn');
    if (info) info.textContent = `※ Data is retrieved upto ${fmt} rows. Click "Add Inquiry" if total count is more than ${fmt} rows.`;
    if (add) add.textContent = `Additional Inquiry (+${fmt})`;
    return srState.pageSize;
  }
  function countWorkingDaysMonToSat(y, m1, upTo = null) {
    if (window.QmapsPredictiveEngine?.countWorkingDays) return window.QmapsPredictiveEngine.countWorkingDays(y, m1, upTo);
    const dim = new Date(y, m1, 0).getDate(), lim = upTo !== null ? Math.min(dim, Math.max(1, upTo)) : dim; let wdCount = 0;
    for (let d = 1; d <= lim; d++) if (new Date(y, m1 - 1, d).getDay() !== 0) wdCount++;
    return { wdCount, daysInMonth: dim };
  }

  function computeEntityAnalytics(dailyMap, metaMap, sortedDates) {
    const names = Object.keys(dailyMap || {}); if (!names.length) return [];
    const single = !sortedDates || sortedDates.length < 2, mid = single ? 0 : Math.floor(sortedDates.length / 2);
    const s1 = single ? new Set() : new Set(sortedDates.slice(0, mid)), s2 = single ? new Set(sortedDates) : new Set(sortedDates.slice(mid));
    const lastD = sortedDates.at(-1) || '', prevD = sortedDates.length > 1 ? sortedDates.at(-2) : '';
    return names.map(name => {
      const dm = dailyMap[name] || {}, mt = metaMap?.[name] || {}; let f1 = 0, f2 = 0;
      Object.keys(dm).forEach(d => { if (s1.has(d)) f1 += dm[d]; else if (s2.has(d)) f2 += dm[d]; });
      const bio = f1 + f2, delta = f2 - f1, lastDayBio = lastD ? (dm[lastD] || 0) : bio, prevDayBio = prevD ? (dm[prevD] || 0) : 0;
      const dodDelta = prevD ? (lastDayBio - prevDayBio) : 0;
      return {
        name, bio, pack: mt.pack || 0, amt: mt.amt || 0, trx: mt.trx || 0, factory: mt.factory || '-', fam: mt.fam || '-',
        whCount: mt.whSet ? mt.whSet.size : 0, firstHalf: f1, secondHalf: f2, delta,
        growthPct: f1 > 0 ? (delta / f1) * 100 : (f2 > 0 ? 100 : 0),
        lastDayBio, prevDayBio, dodDelta, dodPct: prevDayBio > 0 ? (dodDelta / prevDayBio) * 100 : (lastDayBio > 0 && prevD ? 100 : 0),
        hasDod: Boolean(prevD), isSingleDay: single
      };
    }).filter(x => x.bio > 0 || x.pack > 0).sort((a, b) => b.bio - a.bio);
  }
  function computeTop10BrandTrends(list, sortedDates) {
    if (!Array.isArray(list) || !list.length) return { topRisingBrand: null, topDecliningBrand: null, top10SharePct: 0, familyGrowthMap: {} };
    const tot = list.reduce((a, b) => a + b.bio, 0) || 1, single = !sortedDates || sortedDates.length < 2;
    const t10 = list.slice(0, 10).map((it, i) => ({ ...it, brand: it.name, total: it.bio, rank: i + 1 }));
    const top10SharePct = (t10.reduce((a, b) => a + b.bio, 0) / tot) * 100;
    const topRisingBrand = single ? (t10[0] || null) : (t10.filter(x => x.delta > 0).sort((a, b) => b.delta - a.delta || b.growthPct - a.growthPct)[0] || null);
    const topDecliningBrand = single ? (t10.length > 1 ? t10.at(-1) : null) : (t10.filter(x => x.delta < 0).sort((a, b) => a.delta - b.delta || a.growthPct - b.growthPct)[0] || null);
    const bks = { ESSE:{f:0,s:0}, JUARA:{f:0,s:0}, 'OTHER TSPM':{f:0,s:0}, WIN:{f:0,s:0}, CLIMAX:{f:0,s:0}, 'OTHER PARTNER':{f:0,s:0} };
    list.forEach(r => {
      const u = r.name.toUpperCase(), k = u.includes('ESSE') ? 'ESSE' : u.includes('JUARA') ? 'JUARA' : u.includes('WIN') ? 'WIN' : u.includes('CLIMAX') ? 'CLIMAX' : 'OTHER TSPM';
      bks[k].f += r.firstHalf; bks[k].s += r.secondHalf;
    });
    const familyGrowthMap = {};
    Object.keys(bks).forEach(k => { const d = bks[k].s - bks[k].f; familyGrowthMap[k] = { delta: d, pct: bks[k].f > 0 ? (d / bks[k].f) * 100 : (bks[k].s > 0 ? 100 : 0) }; });
    return { topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap };
  }
  function buildActiveFilterContextSummary() {
    const p = [], l = [], mf = srState.multiFilters;
    const add = (arr, pTxt, lKey) => { if (arr.length) { p.push(`${pTxt} ${arr.slice(0,3).join(', ')}`); l.push(`${lKey}: ${arr.length === 1 ? arr[0] : arr.length + ' dipilih'}`); } };
    add([...mf.wh],'warehouse','WH'); add([...mf.region],'region','Reg'); add([...mf.ch],'channel','CH');
    add([...mf.factory],'pabrik','Factory'); add([...mf.fam],'brand family','FAM'); add([...mf.brand],'merek','Brand');
    const c = (document.getElementById('srRepFilterCust')?.value || '').trim(), co = (document.getElementById('srRepFilterCompany')?.value || '').trim();
    if (c) { p.push(`kode customer ${c}`); l.push(`Cust: ${c}`); } if (co) { p.push(`nama outlet ${co}`); l.push(`Company: ${co}`); }
    return { hasFilter: p.length > 0, spokenScope: p.length ? `dengan filter ${p.join(', ')}` : 'untuk seluruh wilayah dan kategori', badgeText: l.length ? `Filter Aktif: ${l.join(' • ')}` : 'Scope: ALL Data' };
  }

  const getFactoryColOrder = f => { const u = String(f || '').toUpperCase(); return u.includes('TSPM') ? 1 : u.includes('PARTNER') ? 2 : 9; };
  const getFamColOrder = fm => { const u = String(fm || '').toUpperCase(); return u.includes('ESSE') ? 1 : u.includes('WIN') ? 2 : u.includes('CLIMAX') ? 3 : u.includes('JUARA') ? 4 : 9; };

  function renderSalesBioSummaryTable(whAcc, grandAcc, facTot, famTot) {
    const thead = document.getElementById('srBioSummaryHead'), tbody = document.getElementById('srBioSummaryBody'); if (!thead || !tbody) return;
    const whList = Object.values(whAcc || {}).filter(w => w.totalBio > 0).sort((a, b) => compareWarehousesByPriority(a.whDisp, b.whDisp));
    if (!srState.hasQueried || !whList.length || !grandAcc || grandAcc.totalBio <= 0) {
      thead.innerHTML = ''; tbody.innerHTML = ''; srState.summaryExportRows = []; setSummarizeButtonEnabled(false); return;
    }
    const facs = Object.keys(facTot || {}).filter(f => facTot[f] > 0).sort((a, b) => getFactoryColOrder(a) - getFactoryColOrder(b) || facTot[b] - facTot[a]);
    const fams = Object.keys(famTot || {}).filter(fm => famTot[fm] > 0).sort((a, b) => getFamColOrder(a) - getFamColOrder(b) || famTot[b] - famTot[a]);
    const selCh = srState.multiFilters.ch;
    const chShow = selCh?.size ? ALLOWED_CH_LIST.filter(ch => [...selCh].some(x => normalizeChGroup(x) === ch)) : ALLOWED_CH_LIST;

    thead.innerHTML = `<tr class="bg-[#1E3A5F] text-[10px] uppercase tracking-wider border-b border-slate-500">
      <th rowspan="2" style="width:16%;" class="px-2 py-1 border-r border-slate-400 text-left align-middle">Warehouse / CH</th>
      <th colspan="${Math.max(1, facs.length)}" class="px-2 py-0.5 border-r border-slate-400 text-center bg-[#264B77] text-amber-200">Volume Bio by Factory</th>
      <th rowspan="2" style="width:10%;" class="px-2 py-1 border-r border-slate-400 text-right align-middle bg-[#173254] text-amber-300">Total Volume<br/>(Bio)</th>
      <th colspan="${Math.max(1, fams.length)}" class="px-2 py-0.5 border-r border-slate-400 text-center bg-[#2B547E] text-sky-200">Volume Bio by Brand FAM</th>
      <th colspan="${Math.max(1, facs.length)}" class="px-2 py-0.5 text-center bg-[#193354] text-emerald-200">% Contribution by Factory</th>
    </tr><tr class="bg-[#2B547E] text-[10px]">
      ${facs.map(f => `<th class="px-1.5 py-0.5 border-r border-slate-500 text-right">${f}</th>`).join('')}
      ${fams.map(fm => `<th class="px-1.5 py-0.5 border-r border-slate-500 text-right">${fm}</th>`).join('')}
      ${facs.map(f => `<th class="px-1.5 py-0.5 border-r border-slate-600 text-right">% ${f}</th>`).join('')}
    </tr>`;

    const flat = [];
    whList.forEach(w => {
      flat.push({ ...w, rowType: 'WH', csvLabel: w.whDisp });
      chShow.forEach(ch => { const s = w.byCh[ch] || { totalBio: 0, byFactory: {}, byFam: {} }; flat.push({ whDisp: ch, csvLabel: `${w.whDisp} - ${ch}`, rowType: 'WH_CH', chName: ch, ...s }); });
    });
    flat.push({ ...grandAcc, rowType: 'GRAND', csvLabel: grandAcc.whDisp });
    chShow.forEach(ch => { const s = grandAcc.byCh[ch] || { totalBio: 0, byFactory: {}, byFam: {} }; flat.push({ whDisp: `Total ${ch}`, csvLabel: `TOTAL ALL WH - ${ch}`, rowType: 'GRAND_CH', chName: ch, ...s }); });

    srState.summaryExportRows = flat.map(r => {
      const pf = {}; facs.forEach(f => { pf[f] = r.totalBio > 0 ? ((r.byFactory[f] || 0) / r.totalBio) * 100 : 0; });
      return { label: r.csvLabel, totalBio: r.totalBio, byFactory: r.byFactory, byFam: r.byFam, pctFactory: pf };
    });
    srState.summaryExportFactories = facs; srState.summaryExportFams = fams;

    const fmtB = v => (Number(v) || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtP = v => `${(Number(v) || 0).toFixed(1).replace('.', ',')}%`;
    tbody.innerHTML = flat.map(row => {
      const isG = row.rowType === 'GRAND', isGC = row.rowType === 'GRAND_CH', isWC = row.rowType === 'WH_CH', bCls = (isG || isGC) ? 'border-slate-600' : 'border-slate-300';
      const rCls = isG ? 'bg-[#0F294A] text-white font-extrabold border-t-2 border-amber-400' : isGC ? 'bg-[#163660] text-slate-100 font-semibold' : isWC ? 'bg-white hover:bg-blue-50/50 text-slate-700 font-semibold' : 'bg-[#E6F0FA] hover:bg-sky-100/80 text-[#1E3A5F] font-extrabold border-t border-slate-300';
      let lbl = row.whDisp, lCls = `px-2 py-0.5 border-r ${bCls} text-left` + (isG ? ' text-amber-300' : '');
      if (isGC || isWC) {
        const bg = isGC ? (row.chName === 'WS' ? 'bg-sky-400/20 text-sky-200 border-sky-400/40' : 'bg-amber-400/20 text-amber-200 border-amber-400/40') : (row.chName === 'WS' ? 'bg-sky-50 text-sky-800 border-sky-300' : 'bg-slate-100 text-slate-700 border-slate-300');
        lCls = `pl-5 pr-2 py-0.5 border-r ${bCls} text-left`; lbl = `<span class="px-1.5 py-0.2 rounded-xs border text-[9.5px] font-bold ${bg}">${row.whDisp}</span>`;
      }
      const totBg = isG ? 'text-amber-300 bg-[#173863]' : isGC ? 'text-amber-200' : isWC ? 'text-[#1E3A5F] bg-slate-50 font-bold' : 'text-slate-900 bg-[#D5E6F7] font-extrabold';
      return `<tr class="${rCls}"><td class="${lCls}">${lbl}</td>
        ${facs.map(f => `<td class="px-1.5 py-0.5 border-r ${bCls} text-right font-mono">${fmtB(row.byFactory[f])}</td>`).join('')}
        <td class="px-2 py-0.5 border-r ${bCls} text-right font-mono ${totBg}">${fmtB(row.totalBio)}</td>
        ${fams.map(fm => `<td class="px-1.5 py-0.5 border-r ${bCls} text-right font-mono">${fmtB(row.byFam[fm])}</td>`).join('')}
        ${facs.map(f => `<td class="px-1.5 py-0.5 border-r ${bCls} text-right font-bold ${(isG || isGC) ? 'text-emerald-300' : 'text-emerald-700'}">${fmtP(row.totalBio > 0 ? ((row.byFactory[f] || 0) / row.totalBio) * 100 : 0)}</td>`).join('')}
      </tr>`;
    }).join('');
    setSummarizeButtonEnabled(true);
  }

  window.toggleBioSalesDashboard = async function () {
    if (srState.isBusy) return;
    if (!srState.hasQueried || !srState.lastMetrics?.totalRows) {
      if (typeof showToast === 'function') showToast('Pilih periode dan klik Inquiry terlebih dahulu untuk menjalankan Analytical Assistant.', 'warning');
      return;
    }
    const ok = await ensureAnalyticalAssistantLoaded();
    if (!ok || !window.QmapsAnalyticalAssistant) { if (typeof showToast === 'function') showToast('File qmaps/js/analytical-assistant.js belum ditemukan di server.', 'error'); return; }
    window.QmapsAnalyticalAssistant.init(); window.QmapsAnalyticalAssistant.updateMetrics(srState.lastMetrics); window.QmapsAnalyticalAssistant.setVisible(true, true);
  };
  window.setBioSalesDashboardVisible = (show, auto = false) => { if (window.QmapsAnalyticalAssistant) window.QmapsAnalyticalAssistant.setVisible(show, auto); };

  const TABLE_COLUMNS = [
    { label:'Sales Date', width:'5.8%', align:'center', getVal:r => formatSalesDateDisplay(r) },
    { label:'Ws. Name', width:'7.4%', align:'left', bold:true, wrap:true, getVal:r => r._whProper || formatProperWh(pickField(r,['Ws. Name'])) },
    { label:'CH', width:'4.2%', align:'center', bold:true, getVal:r => r._chGroup || normalizeChGroup(pickField(r,['CH'])) },
    { label:'Region', width:'3.6%', align:'center', getVal:r => pickField(r,['Region']) },
    { label:'Customer Code', width:'6.2%', align:'center', getVal:r => pickField(r,['Customer Code']) },
    { label:'Customer Name', width:'14.5%', align:'left', wrap:true, getVal:r => pickField(r,['Customer Name']) },
    { label:'Pita Cukai', width:'4.8%', align:'center', bold:true, getVal:r => r._pitaCukai || extractPitaCukai(pickField(r,['Batch No.','batch_no','Batch No'],'')) },
    { label:'Prod. Code', width:'6.5%', align:'center', getVal:r => pickField(r,['Prod. Code','prod_code']) },
    { label:'Brand', width:'15.8%', align:'left', wrap:true, getVal:r => pickField(r,['Brand','Prod. Name']) },
    { label:'Sales Qty.', width:'5.0%', align:'right', isNum:true, getVal:r => Number(pickField(r,['Sales Qty.'],0)) || 0 },
    { label:'Sales Price', width:'9.2%', align:'right', isCurrency:true, getVal:r => Number(pickField(r,['Sales Price'],0)) || 0 },
    { label:'Bio', width:'4.8%', align:'right', isBio:true, getVal:r => Number(pickField(r,['Bio','BIO'],0)) || 0 },
    { label:'FACTORY', width:'5.6%', align:'center', getVal:r => pickField(r,['FACTORY']) },
    { label:'FAM', width:'6.6%', align:'center', wrap:true, getVal:r => pickField(r,['FAM']) }
  ];

  function buildMultiSelectHtml(k, label, hi = false) {
    return `<div class="flex items-center gap-1.5 relative" data-ms-wrap="${k}">
      <label class="w-20 text-right font-semibold text-slate-700 shrink-0 truncate" title="${label}">${label}</label>
      <div class="relative w-full">
        <button type="button" id="srMsBtn_${k}" onclick="toggleSrMultiDropdown('${k}',event)" class="w-full px-1.5 py-0.5 ${hi ? 'bg-[#FFF9DB] border-amber-400 font-bold' : 'bg-white border-slate-300'} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate">
          <span id="srMsLabel_${k}" class="truncate">ALL</span><span class="text-[8px] text-slate-500 shrink-0">▾</span>
        </button>
        <div id="srMsPanel_${k}" onclick="event.stopPropagation()" class="hidden absolute left-0 mt-0.5 w-56 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
          <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1">
            <input type="text" id="srMsSearch_${k}" oninput="renderSrMultiOptions('${k}')" placeholder="Cari ${label}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
            <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold">
              <button type="button" onclick="selectAllSrMulti('${k}',true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
              <button type="button" onclick="selectAllSrMulti('${k}',false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button>
            </div>
          </div>
          <div id="srMsList_${k}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div>
        </div>
      </div>
    </div>`;
  }
  window.toggleSrMultiDropdown = function (k, e) {
    if (srState.isBusy) return; if (e) e.stopPropagation();
    const p = document.getElementById(`srMsPanel_${k}`), open = p?.classList.contains('hidden');
    document.querySelectorAll('[id^="srMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); });
    if (open && p) { p.classList.remove('hidden'); p.classList.add('flex'); window.renderSrMultiOptions(k); setTimeout(() => document.getElementById(`srMsSearch_${k}`)?.focus(), 40); }
  };
  document.addEventListener('click', e => { if (!e.target.closest('[data-ms-wrap]')) document.querySelectorAll('[id^="srMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); });
  function updateSrMultiButtonLabel(k) {
    const el = document.getElementById(`srMsLabel_${k}`); if (!el) return;
    const s = [...(srState.multiFilters[k] || [])]; el.textContent = !s.length ? 'ALL' : s.length === 1 ? s[0] : `${s.length} dipilih (${s[0]}...)`;
  }
  window.toggleSrMultiOption = (k, v, c) => { if (srState.isBusy) return; const s = srState.multiFilters[k]; if (!s) return; c ? s.add(v) : s.delete(v); updateSrMultiButtonLabel(k); };
  window.selectAllSrMulti = (k, all) => { if (srState.isBusy) return; const s = srState.multiFilters[k]; if (!s) return; s.clear(); if (all) (srState.optionsCache[k] || []).forEach(v => s.add(v)); updateSrMultiButtonLabel(k); window.renderSrMultiOptions(k); };
  window.renderSrMultiOptions = function (k) {
    const el = document.getElementById(`srMsList_${k}`); if (!el) return;
    const q = (document.getElementById(`srMsSearch_${k}`)?.value || '').trim().toLowerCase();
    const opts = (srState.optionsCache[k] || []).filter(v => !q || v.toLowerCase().includes(q)), sel = srState.multiFilters[k] || new Set();
    el.innerHTML = opts.length ? opts.map(v => { const ev = v.replace(/"/g, '&quot;'); return `<label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none"><input type="checkbox" ${sel.has(v)?'checked':''} onchange="toggleSrMultiOption('${k}',this.value,this.checked)" value="${ev}" class="rounded-xs accent-[#3A5F85]" /><span class="truncate text-slate-700" title="${ev}">${ev}</span></label>`; }).join('') : `<div class="py-2 text-center text-slate-400">Tidak ada opsi tersedia</div>`;
  };

  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main') || document.body; mainEl?.classList.add('relative');
    const maxD = srState.latestDataDateIso || getTodayIsoString(), sec = document.createElement('section');
    sec.id = 'tab-salesreport'; sec.className = 'hidden relative flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11.5px] font-extrabold text-[#2B547E]">📈 Sales Detail View</span>
        <div class="flex items-center gap-1.5">
          <button type="button" id="srRepInquiryBtn" onclick="runSalesReportInquiry(false)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10.5px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg>
            <span id="srRepInquiryLabel">Inquiry</span>
          </button>
          <button type="button" id="srRepSummarizeBtn" disabled onclick="openSalesBioSummaryModal()" title="Selesaikan seluruh Additional Inquiry terlebih dahulu untuk mengaktifkan Summarize" class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed"><span>∑</span><span>Summarize</span></button>
          <button type="button" id="srRepExcelBtn" disabled onclick="exportSalesReportCsv()" title="Selesaikan seluruh Additional Inquiry terlebih dahulu untuk mengaktifkan Export Excel" class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-not-allowed">Excel</button>
          <button type="button" onclick="if(!window.__SR_IS_BUSY__){resetSalesDetailViewState();switchTab('utama');}" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1 text-[10.5px] shrink-0">
        ${buildMultiSelectHtml('wh','Ws. Name',true)}${buildMultiSelectHtml('region','Region',false)}
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label><input type="text" id="srRepFilterCust" onkeyup="if(event.key==='Enter')runSalesReportInquiry(false)" placeholder="Customer Code..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        ${buildMultiSelectHtml('factory','FACTORY',false)}
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="srRepFilterDateFrom" value="" max="${maxD}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>
        ${buildMultiSelectHtml('ch','CH',true)}${buildMultiSelectHtml('brand','Brand',false)}
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label><input type="text" id="srRepFilterCompany" onkeyup="if(event.key==='Enter')runSalesReportInquiry(false)" placeholder="Customer Name..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        ${buildMultiSelectHtml('fam','FAM',false)}
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="srRepFilterDateTo" value="" max="${maxD}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>
      </div>
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="srRepDashToggleBtn" disabled onclick="toggleBioSalesDashboard()" title="Pilih periode dan klik Inquiry terlebih dahulu untuk mengaktifkan Analytical Assistant" class="px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0"><span>▼</span><span>PLAY</span></button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">ANALYTICAL ASSISTANT</span>
        </div>
        <span id="srRepDashPeriodPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-600 flex items-center gap-1.5 shrink-0"><span>📅</span><span>Pilih Start Date / End Date lalu klik Inquiry</span></span>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9.5px]">▶</span><span>Sales Detail View</span>
          <span id="srRepShowingLabel" class="ml-1 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
          <span id="srRepProgressiveProgress" class="ml-1 font-semibold text-slate-500 text-[10px]"></span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span id="srRepBatchNoticeText" class="text-[10px] font-semibold text-blue-700 hidden xl:inline">※ Data is retrieved upto 100,000 rows. Click "Add Inquiry" if total count is more than 100,000 rows.</span>
          <button type="button" id="srRepAddInquiryBtn" disabled onclick="runSalesReportInquiry(true)" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0">Additional Inquiry (+100,000)</button>
        </div>
      </div>
      <div id="srPeriodPromptBox" class="flex-1 min-h-[200px] bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-1.5 text-slate-500 p-6 text-center">
        <span class="text-[12.5px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</span>
        <span class="text-[11px] max-w-md">Silakan tentukan <b>Start Date / End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel ringkasan dan rincian penjualan.</span>
      </div>
      <div id="srDetailSectionWrap" class="hidden relative w-full flex-1 min-h-[150px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srRepLoadingOverlay" style="display:none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2.5 px-4">
          <div class="relative w-20 h-20 flex items-center justify-center">
            <div class="absolute inset-0 rounded-full border-4 border-sky-200/70 border-t-[#0284C7] border-r-[#22C55E] animate-spin shadow-[0_0_15px_rgba(14,165,233,0.35)]"></div>
            <svg viewBox="0 0 100 100" class="w-14 h-14 animate-pulse" xmlns="http://www.w3.org/2000/svg">
              <defs><linearGradient id="srQHexBlue" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#38BDF8"/><stop offset="50%" stop-color="#0284C7"/><stop offset="100%" stop-color="#1E3A8A"/></linearGradient><linearGradient id="srQTailGreen" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#86EFAC"/><stop offset="50%" stop-color="#22C55E"/><stop offset="100%" stop-color="#15803D"/></linearGradient></defs>
              <circle cx="50" cy="50" r="44" fill="#0F172A" stroke="#38BDF8" stroke-width="2" stroke-dasharray="10 4 3 4"/>
              <polygon points="35,20 65,20 80,35 80,65 65,80 35,80 20,65 20,35" fill="none" stroke="url(#srQHexBlue)" stroke-width="7" stroke-linejoin="round"/>
              <polygon points="38,27 62,27 73,38 73,62 62,73 38,73 27,62 27,38" fill="none" stroke="#7DD3FC" stroke-width="1.5"/>
              <polygon points="48,50 58,50 86,78 76,86" fill="url(#srQTailGreen)" stroke="#DCFCE7" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
          </div>
          <span id="srRepLoadingText" class="text-[11px] font-extrabold text-[#2B547E] tracking-wide">Retrieving Sales Detail...</span>
          <div class="w-56 space-y-1 text-center">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold"><span id="srRepLoadingRowCounter" class="text-slate-700">0 / 0 rows</span><span id="srRepLoadingPercentText" class="text-[#0284C7]">0%</span></div>
            <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70"><div id="srRepLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div></div>
          </div>
        </div>
        <div id="srRepTableScrollWrap" onscroll="onSrVirtualTableScroll()" class="w-full h-full overflow-x-auto lg:overflow-x-hidden overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[10px]">
            <thead id="srRepTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="srRepTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
          </table>
        </div>
      </div>
      <div id="srBioSummaryModal" onclick="closeSalesBioSummaryModal()" class="hidden fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-[1280px] max-h-[85vh] bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3 py-2 bg-[#1E3A5F] text-white flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 font-extrabold text-[11.5px]"><span>∑</span><span>Summarize — Volume Bio by Warehouse & Channel</span></div>
            <button type="button" onclick="closeSalesBioSummaryModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center cursor-pointer">✕</button>
          </div>
          <div class="p-2.5 overflow-auto bg-[#F8FAFC]">
            <div id="srBioSummarySectionWrap" class="w-full bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
              <div class="w-full overflow-x-auto"><table class="w-full table-fixed border-collapse text-[10.5px]"><thead id="srBioSummaryHead" class="bg-[#2B547E] text-white font-extrabold border-b border-slate-300 select-none"></thead><tbody id="srBioSummaryBody" class="divide-y divide-slate-200 text-slate-800"></tbody></table></div>
            </div>
          </div>
        </div>
      </div>
      <div id="srPageLockOverlay" class="hidden absolute inset-0 z-[100] bg-slate-900/10 cursor-wait"></div>`;
    mainEl.appendChild(sec); renderTableHeader(); ensureWakeupAudioEl();
  }

  function renderTableHeader() {
    const th = document.getElementById('srRepTableHead'); if (!th) return;
    th.innerHTML = `<tr>${TABLE_COLUMNS.map(c => `<th style="width:${c.width};text-align:${c.align};" class="px-1 py-1 border-r border-slate-300 whitespace-normal break-words leading-tight text-[9.5px]">${c.label}</th>`).join('')}</tr>`;
  }
  function buildRowHtml(r, idx) {
    let cells = '';
    for (let i = 0; i < TABLE_COLUMNS.length; i++) {
      const c = TABLE_COLUMNS[i]; let v = c.getVal(r);
      if (c.isCurrency) v = 'Rp ' + (Number(v) || 0).toLocaleString('id-ID');
      else if (c.isNum) v = (Number(v) || 0).toLocaleString('id-ID');
      else if (c.isBio) v = (Number(v) || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      cells += `<td style="width:${c.width};text-align:${c.align};" class="px-1 py-0.5 border-r border-slate-200 ${c.wrap?'whitespace-normal break-words leading-tight':'whitespace-nowrap'} ${c.bold?'font-bold text-slate-900':''}" title="${v}">${v}</td>`;
    }
    return `<tr class="${idx % 2 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/70">${cells}</tr>`;
  }
  function updateProgressiveRenderLabel() {
    const el = document.getElementById('srRepProgressiveProgress'); if (!el) return;
    el.textContent = (!srState.hasQueried || !srState.loadedCount) ? '' : srState.renderedCount < srState.loadedCount
      ? `• Tergambar ${srState.renderedCount.toLocaleString('id-ID')} dari ${srState.loadedCount.toLocaleString('id-ID')} baris (scroll ke bawah untuk memuat lanjutan)`
      : `• Seluruh ${srState.loadedCount.toLocaleString('id-ID')} baris telah tergambar`;
  }
  function appendNextSalesBatch(reset = false) {
    const tb = document.getElementById('srRepTableBody'); if (!tb) return;
    if (reset) { tb.innerHTML = ''; srState.renderedCount = 0; }
    if (srState.loadedCount <= 0) {
      if (srState.hasQueried) tb.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data di qmaps-server maupun Arsip R2 pada rentang tanggal/filter yang dipilih.</td></tr>`;
      updateProgressiveRenderLabel(); return;
    }
    if (srState.renderedCount >= srState.loadedCount) { updateProgressiveRenderLabel(); return; }
    const end = Math.min(srState.loadedCount, srState.renderedCount + BATCH_RENDER_SIZE); let html = '';
    for (let i = srState.renderedCount; i < end; i++) html += buildRowHtml(srState.filteredRecords[i], i);
    tb.insertAdjacentHTML('beforeend', html); srState.renderedCount = end; updateProgressiveRenderLabel();
  }
  window.onSrVirtualTableScroll = function () {
    if (srState.isBusy || !srState.hasQueried || srState.renderedCount >= srState.loadedCount) return;
    const w = document.getElementById('srRepTableScrollWrap');
    if (w && w.scrollTop + w.clientHeight >= w.scrollHeight - 120) appendNextSalesBatch(false);
  };
  function updateTableHeaderStatusAndRender(resetTop = true, done = null) {
    const el = document.getElementById('srRepShowingLabel'), w = document.getElementById('srRepTableScrollWrap');
    if (el) el.textContent = `(${srState.loadedCount.toLocaleString('id-ID')} / ${srState.filteredRecords.length.toLocaleString('id-ID')} rows loaded)`;
    syncAddInquiryBtnState(); if (resetTop && w) w.scrollTop = 0; appendNextSalesBatch(resetTop); if (done) done();
  }

  function setRetrieveProgress(pct, cur, tot, msg = null) {
    const b = document.getElementById('srRepLoadingProgressBar'), p = document.getElementById('srRepLoadingPercentText'), c = document.getElementById('srRepLoadingRowCounter'), t = document.getElementById('srRepLoadingText');
    if (b) b.style.width = `${Math.min(100, Math.max(0, pct))}%`; if (p) p.textContent = `${Math.round(pct)}%`;
    if (c) c.textContent = `${cur.toLocaleString('id-ID')} / ${tot.toLocaleString('id-ID')} rows`; if (t && msg) t.textContent = msg;
  }
  function rebuildChecklistOptionsFromRecords(records) {
    const s = { wh: new Set(), ch: new Set(ALLOWED_CH_LIST), region: new Set(), factory: new Set(), brand: new Set(), fam: new Set() };
    for (let i = 0; i < records.length; i++) {
      const r = records[i], w = r._whProper || formatProperWh(r['Ws. Name']);
      if (w && w !== '-' && w !== 'KA_Wh') s.wh.add(w);
      if (r['Region'] && r['Region'] !== '-') s.region.add(String(r['Region']).trim());
      if (r['FACTORY'] && r['FACTORY'] !== '-') s.factory.add(String(r['FACTORY']).trim());
      if (r['Brand'] && r['Brand'] !== '-') s.brand.add(String(r['Brand']).trim());
      if (r['FAM'] && r['FAM'] !== '-') s.fam.add(String(r['FAM']).trim());
    }
    srState.optionsCache.wh = [...s.wh].sort(compareWarehousesByPriority); srState.optionsCache.ch = ALLOWED_CH_LIST;
    ['region','factory','brand','fam'].forEach(k => { srState.optionsCache[k] = [...s[k]].sort(); });
  }

  async function ensureProductMapLoaded() {
    if (__productMapCache && Object.keys(__productMapCache).length > 0) return __productMapCache;
    const map = {};
    const ingest = (raw) => {
      if (!raw || typeof raw !== 'object') return;
      const list = Array.isArray(raw) ? raw
        : (Array.isArray(raw.rows) ? raw.rows : (Array.isArray(raw.data) ? raw.data : (Array.isArray(raw.records) ? raw.records : (Array.isArray(raw.items) ? raw.items : null))));
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const p = list[i] || {}, code = String(p['Prod. Code'] || p.prod_code || '').trim().toUpperCase();
          if (!code) continue;
          map[code] = {
            brand: String(p['Prod. Name'] || p.prod_name || p.brand || '').trim(),
            stick: Number(String(p['Stick'] ?? p.stick ?? p.sticks ?? '0').replace(/,/g, '').trim()) || 0,
            factory: String(p['FACTORY'] || p.factory || '').trim(),
            fam: String(p['FAM'] || p.fam || '').trim()
          };
        }
      } else {
        Object.entries(raw).forEach(([k, m]) => {
          if (!m || typeof m !== 'object' || Array.isArray(m)) return;
          const code = String(k || '').trim().toUpperCase();
          if (!code || ['RECORDS','DATA','ITEMS','ROWS','COLUMNS','HEADERS','META','UPDATEDAT','VERSION'].includes(code)) return;
          map[code] = {
            brand: String(m.brand ?? m['Prod. Name'] ?? m.prod_name ?? '').trim(),
            stick: Number(String(m.sticks ?? m['Stick'] ?? m.stick ?? '0').replace(/,/g, '').trim()) || 0,
            factory: String(m.factory ?? m['FACTORY'] ?? '').trim(),
            fam: String(m.fam ?? m['FAM'] ?? '').trim()
          };
        });
      }
    };
    try {
      const res = await fetch('/api/product_detail');
      if (res.ok) ingest(await res.json());
    } catch (e) { console.warn('[SalesDetail] Gagal memuat /api/product_detail:', e); }
    if (!Object.keys(map).length) {
      try {
        const fb = await fetch('/data/mapping-brand.json');
        if (fb.ok) ingest(await fb.json());
      } catch (e) { console.warn('[SalesDetail] Gagal memuat fallback mapping-brand.json:', e); }
    }
    if (Object.keys(map).length > 0) __productMapCache = map;
    return map;
  }

  function mapR2ArchiveRowToUi(raw, prodMap) {
    const code = String(raw.prod_code || raw['Prod. Code'] || '').trim();
    const p = prodMap[code.toUpperCase()] || null, qty = Number(raw.sales_qty ?? raw['Sales Qty.'] ?? 0) || 0, stick = p ? p.stick : 0;
    const bio = raw.BIO !== undefined ? (Number(raw.BIO) || 0) : raw.Bio !== undefined ? (Number(raw.Bio) || 0) : ((qty * stick) / 10000);
    const chMid = String(raw.channel_mid || raw['Channel(Mid)'] || '').trim();
    return {
      'No': raw.row_no ?? raw['No'] ?? '', 'Org. Code': raw.org_code ?? raw['Org. Code'] ?? '', 'Org. Name': raw.org_name ?? raw['Org. Name'] ?? '',
      'From W/H': raw.from_wh ?? raw['From W/H'] ?? '', 'Ws. Name': raw.ws_name ?? raw['Ws. Name'] ?? '', 'Region': raw.region ?? raw['Region'] ?? '',
      'Sales Man': raw.sales_man ?? raw['Sales Man'] ?? '', 'Sales Man Name': raw.sales_man_name ?? raw['Sales Man Name'] ?? '',
      'Sales Date': raw.sales_date ?? raw['Sales Date'] ?? '', 'Sales Time': raw.sales_time ?? raw['Sales Time'] ?? '',
      'Customer Code': raw.customer_code ?? raw['Customer Code'] ?? '', 'Customer Name': raw.customer_name ?? raw['Customer Name'] ?? '',
      'Channel(High)': raw.channel_high ?? raw['Channel(High)'] ?? '', 'Channel(Mid)': chMid, 'Channel(Low)': raw.channel_low ?? raw['Channel(Low)'] ?? '',
      'CH': raw.CH || (chMid.toLowerCase() === 'wholesaler' ? 'WS' : 'NON WS'), 'Prod. Code': code, 'Batch No.': raw.batch_no ?? raw['Batch No.'] ?? '',
      'Prod. Name': raw.prod_name ?? raw['Prod. Name'] ?? '', 'Brand': p?.brand || raw.prod_name || raw['Brand'] || '-',
      'FACTORY': p?.factory || raw['FACTORY'] || '', 'FAM': p?.fam || raw['FAM'] || '',
      'Virtual Customer': raw.virtual_customer ?? raw['Virtual Customer'] ?? '', 'Virtual Customer Name': raw.virtual_customer_name ?? raw['Virtual Customer Name'] ?? '',
      'Remark': raw.remark ?? raw['Remark'] ?? '', 'Sales Qty.': qty, 'Stick': stick, 'BIO': bio, 'Bio': bio,
      'Sales Price': Number(raw.sales_price ?? raw['Sales Price'] ?? 0) || 0
    };
  }

  async function fetchSingleMonthFromR2(mk, expMo) {
    const rows = [];
    const ar = await fetch(`/api/sales_detail/archive/${encodeURIComponent(mk)}`);
    if (!ar.ok) return { ok: false, rows };
    const aj = await ar.json();
    const aRows = Array.isArray(aj.rows) ? aj.rows : (Array.isArray(aj) ? aj : []);
    if (aRows.length) {
      const pMap = await ensureProductMapLoaded();
      for (let i = 0; i < aRows.length; i++) {
        const n = normalizeRow(mapR2ArchiveRowToUi(aRows[i], pMap), RAW_HEADERS_12, expMo);
        if (n) rows.push(n);
      }
    }
    return { ok: true, rows };
  }

  async function fetchSingleMonthFromD1(mk, force = false) {
    if (!force && srState.monthCache[mk]?.length) return srState.monthCache[mk];
    if (!force && __monthInflight[mk]) return __monthInflight[mk];

    const job = (async () => {
      const expMo = +(mk.split('-')[1] || 0);
      const currentYm = getCurrentYmWitaClient();
      const rows = [];
      let ok = false;

      try {
        // 1. Bulan closing (< bulan berjalan) -> langsung dari R2
        if (mk < currentYm) {
          const r2 = await fetchSingleMonthFromR2(mk, expMo);
          ok = r2.ok;
          if (r2.rows.length) {
            srState.monthCache[mk] = r2.rows;
            return r2.rows;
          }
        }

        // 2. Bulan berjalan -> qmaps-server (dengan auto-retry 1x)
        const limit = 10000;
        let offset = 0, total = null;
        while (true) {
          let res = null;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              res = await fetch(`${SALES_API_URL}?months=${encodeURIComponent(mk)}&limit=${limit}&offset=${offset}&_t=${Date.now()}`, { cache: 'no-store' });
              if (res.ok) break;
            } catch (_) {}
            await new Promise(r => setTimeout(r, 350));
          }
          if (!res || !res.ok) break;
          ok = true;
          const j = await res.json(), arr = Array.isArray(j.rows) ? j.rows : [];
          if (j.total !== null && j.total !== undefined) total = Number(j.total);
          for (let i = 0; i < arr.length; i++) {
            const n = normalizeRow(arr[i], RAW_HEADERS_12, expMo);
            if (n) rows.push(n);
          }
          offset += arr.length;
          if (arr.length < limit || (total !== null && offset >= total)) break;
        }

        // 3. Fallback ke R2 jika bulan berjalan ternyata kosong di qmaps-server
        if (!rows.length && mk >= currentYm) {
          const r2 = await fetchSingleMonthFromR2(mk, expMo);
          if (r2.ok && r2.rows.length) {
            ok = true;
            rows.push(...r2.rows);
          }
        }
      } catch (e) {
        console.warn(`[SalesDetail] Gagal memuat bulan ${mk}:`, e);
      }

      if (ok && rows.length) srState.monthCache[mk] = rows;
      else delete srState.monthCache[mk];
      return rows;
    })();

    __monthInflight[mk] = job;
    try { return await job; }
    finally { delete __monthInflight[mk]; }
  }

  async function resolveLatestAvailableDataDate(force = false) {
    if (!force && srState.latestDataDateIso) return srState.latestDataDateIso;
    try {
      const res = await fetch(`${SALES_API_URL}?limit=1&offset=0&_t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const rows = (await res.json())?.rows || [];
        if (rows.length) { const d = toIsoDateComparable(normalizeRow(rows[0], RAW_HEADERS_12, 0)); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return (srState.latestDataDateIso = d); }
      }
    } catch (_) {}
    return (srState.latestDataDateIso = getTodayIsoString());
  }

  async function fetchMonthlyRecordsForRange(f, t, upd = false, skipOpts = false, force = false) {
    const keys = getMonthKeysInRange(f, t); if (!keys.length) return [];
    const curYm = getCurrentYmWitaClient();
    if (upd) setRetrieveProgress(25, 0, 0, `Memuat ${keys.length} bulan (qmaps-server / R2 Archive)...`);
    let done = 0;
    const chunks = await Promise.all(keys.map(async mk => {
      const r = await fetchSingleMonthFromD1(mk, force); done++;
      const src = mk < curYm ? 'R2' : 'qmaps-server';
      if (upd) setRetrieveProgress(Math.round(25 + (done / keys.length) * 45), 0, 0, `Loaded ${done}/${keys.length} bulan (${mk} • ${src})...`);
      return r;
    }));
    const out = []; for (let i = 0; i < chunks.length; i++) for (let j = 0; j < chunks[i].length; j++) out.push(chunks[i][j]);
    if (!skipOpts) rebuildChecklistOptionsFromRecords(out); return out;
  }

  function matchesAttributeFilters(r, fx) {
    const rReg = String(r['Region'] || '').toUpperCase().trim();
    if (!fx.isTopMgr && fx.allowedRegs.length && !fx.allowedRegs.includes(rReg)) return false;
    const hit = (s, v) => !s?.size || [...s].some(x => String(x).toUpperCase().trim() === String(v || '').toUpperCase().trim());
    if (!hit(fx.selWh, r._whProper || formatProperWh(r['Ws. Name'])) || !hit(fx.selCh, r._chGroup || normalizeChGroup(r['CH'])) ||
        !hit(fx.selReg, rReg) || !hit(fx.selFactory, r['FACTORY']) || !hit(fx.selBrand, r['Brand']) || !hit(fx.selFam, r['FAM'])) return false;
    if (fx.custQ && !String(r['Customer Code'] || '').toLowerCase().includes(fx.custQ)) return false;
    if (fx.compQ && !String(r['Customer Name'] || '').toLowerCase().includes(fx.compQ)) return false;
    return true;
  }

  window.preloadMonthOptionsOnDateChange = async function () {
    if (srState.isBusy) return;
    const f = (document.getElementById('srRepFilterDateFrom')?.value || '').trim(), t = (document.getElementById('srRepFilterDateTo')?.value || '').trim();
    if (!(f || t)) return; syncDynamicBatchSizeByDateRange();
    try { await fetchMonthlyRecordsForRange(f || t, t || f, false, false, false); } catch (_) {}
  };

  window.resetSalesDetailViewState = function () {
    if (srState.isBusy) return;
    window.QmapsAnalyticalAssistant?.setVisible(false, false);
    srState.filteredRecords = []; srState.summaryExportRows = []; srState.loadedCount = 0; srState.renderedCount = 0; srState.hasQueried = false; srState.lastMetrics = null;
    showLoadingOverlay(false); setAssistantPlayButtonEnabled(false); window.closeSalesBioSummaryModal(); setSummarizeButtonEnabled(false);
    const dw = document.getElementById('srDetailSectionWrap'); if (dw) { dw.classList.add('hidden'); dw.classList.remove('flex'); }
    document.getElementById('srPeriodPromptBox')?.classList.remove('hidden');
    Object.keys(srState.multiFilters).forEach(k => { srState.multiFilters[k].clear(); updateSrMultiButtonLabel(k); });
    const maxD = srState.latestDataDateIso || getTodayIsoString();
    ['srRepFilterDateFrom','srRepFilterDateTo'].forEach(id => { const el = document.getElementById(id); if (el) { el.value = ''; el.max = maxD; } });
    syncDynamicBatchSizeByDateRange();
    const pill = document.getElementById('srRepDashPeriodPill'); if (pill) pill.innerHTML = `<span>📅</span><span>Pilih Start Date / End Date lalu klik Inquiry</span>`;
    ['srRepFilterCust','srRepFilterCompany'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    updateTableHeaderStatusAndRender(true);
  };

  window.runSalesReportInquiry = async function (appendMore = false) {
    if (srState.isBusy) return; injectSalesReportSection(); ensureWakeupAudioEl(); window.QmapsAnalyticalAssistant?.stopVoice(false);
    const rawF = (document.getElementById('srRepFilterDateFrom')?.value || '').trim(), rawT = (document.getElementById('srRepFilterDateTo')?.value || '').trim();
    if (!rawF && !rawT) { if (typeof showToast === 'function') showToast('Pilih filter periode (Start Date / End Date) terlebih dahulu!', 'warning'); return; }
    const dateFrom = rawF || rawT, dateTo = rawT || rawF; syncDynamicBatchSizeByDateRange();
    window.closeSalesBioSummaryModal(); document.querySelectorAll('[id^="srMsPanel_"]').forEach(p => { p.classList.add('hidden'); p.classList.remove('flex'); });
    document.getElementById('srPeriodPromptBox')?.classList.add('hidden');
    const dw = document.getElementById('srDetailSectionWrap'); if (dw) { dw.classList.remove('hidden'); dw.classList.add('flex'); }
    const inqLbl = document.getElementById('srRepInquiryLabel');
    window.__SR_IS_BUSY__ = true; showLoadingOverlay(true); if (inqLbl) inqLbl.textContent = 'Retrieving...';
    setRetrieveProgress(10, 0, 0, 'Retrieving Sales Detail...'); await new Promise(r => requestAnimationFrame(r));

    try {
      if (appendMore) {
        const next = Math.min(srState.filteredRecords.length, srState.loadedCount + srState.pageSize);
        setRetrieveProgress(50, srState.loadedCount, srState.filteredRecords.length, 'Loading Additional Rows...'); await new Promise(r => requestAnimationFrame(r));
        srState.loadedCount = next; setRetrieveProgress(90, next, srState.filteredRecords.length, 'Rendering Table...'); await new Promise(r => requestAnimationFrame(r));
        updateTableHeaderStatusAndRender(false, () => { setRetrieveProgress(100, next, srState.filteredRecords.length, 'Data Retrieved!'); window.__SR_IS_BUSY__ = false; showLoadingOverlay(false); requestAnimationFrame(playRetrieveDoneWakeup); });
        return;
      }

      const pool = await fetchMonthlyRecordsForRange(dateFrom, dateTo, true, false, false); srState.hasQueried = true;
      const g = typeof state !== 'undefined' && state, u = g ? (state.currentUser || {}) : {}, pos = String(u.position || '').toUpperCase().trim();
      const fx = {
        isTopMgr: !pos || ['AREA MANAGER','CHIEF ADMIN','FMS'].includes(pos),
        allowedRegs: g && Array.isArray(state.allowedRegions) ? state.allowedRegions.map(x => String(x).toUpperCase().trim()) : [],
        selWh: srState.multiFilters.wh, selCh: srState.multiFilters.ch, selReg: srState.multiFilters.region,
        selFactory: srState.multiFilters.factory, selBrand: srState.multiFilters.brand, selFam: srState.multiFilters.fam,
        custQ: (document.getElementById('srRepFilterCust')?.value || '').trim().toLowerCase(),
        compQ: (document.getElementById('srRepFilterCompany')?.value || '').trim().toLowerCase()
      };

      let sumBio = 0, sumPack = 0, sumAmt = 0, sumTspm = 0, sumPartner = 0, sumEsse = 0, sumJuara = 0, sumOtherTspm = 0, sumWin = 0, sumClimax = 0, sumOtherPartner = 0;
      const prodSet = new Set(), dailyBioMap = {}, bD = {}, bM = {}, wD = {}, wM = {}, wBF = {}, rD = {}, rM = {}, rwD = {}, rwM = {}, rnD = {}, rnM = {}, cD = {}, cM = {}, fD = {}, fM = {};
      const whAcc = {}, grandAcc = { whDisp:'★ TOTAL ALL WH', isGrandTotal:true, totalBio:0, byFactory:{}, byFam:{}, byCh:{ WS:{totalBio:0,byFactory:{},byFam:{}}, 'NON WS':{totalBio:0,byFactory:{},byFam:{}} } }, facTot = {}, famTot = {};
      const addDM = (dMap, mMap, k, iso, bio, qty, amt, extra) => {
        if (!dMap[k]) dMap[k] = {}; if (!mMap[k]) mMap[k] = { pack:0, amt:0, trx:0, ...(extra||{}) };
        if (iso) dMap[k][iso] = (dMap[k][iso] || 0) + bio; mMap[k].pack += qty; mMap[k].amt += amt; mMap[k].trx += 1;
      };

      srState.filteredRecords = pool.filter(r => {
        if (!matchesAttributeFilters(r, fx)) return false;
        const iso = toIsoDateComparable(r); if ((dateFrom && iso && iso < dateFrom) || (dateTo && iso && iso > dateTo)) return false;
        const fac = String(r['FACTORY'] || '').trim(), brd = String(r['Brand'] || '').trim(), fam = String(r['FAM'] || '').trim();
        const ch = r._chGroup || normalizeChGroup(r['CH']), reg = String(r['Region'] || '').trim(), wh = r._whProper || formatProperWh(r['Ws. Name']);
        const qty = Number(r['Sales Qty.']) || 0, amt = Number(r['Sales Price']) || 0, bio = Number(r['Bio']) || 0;
        sumBio += bio; sumPack += qty; sumAmt += amt;
        const facU = fac.toUpperCase(), famU = fam.toUpperCase(), brdU = brd.toUpperCase();
        const whK = wh && wh !== '-' ? wh : 'OTHER WH', facK = facU && facU !== '-' ? facU : 'OTHER', famK = famU && famU !== '-' ? famU : 'OTHER';
        if (!whAcc[whK]) whAcc[whK] = { whDisp:whK, isGrandTotal:false, totalBio:0, byFactory:{}, byFam:{}, byCh:{ WS:{totalBio:0,byFactory:{},byFam:{}}, 'NON WS':{totalBio:0,byFactory:{},byFam:{}} } };
        const addAcc = a => { a.totalBio += bio; a.byFactory[facK] = (a.byFactory[facK]||0)+bio; a.byFam[famK] = (a.byFam[famK]||0)+bio; a.byCh[ch].totalBio += bio; a.byCh[ch].byFactory[facK] = (a.byCh[ch].byFactory[facK]||0)+bio; a.byCh[ch].byFam[famK] = (a.byCh[ch].byFam[famK]||0)+bio; };
        addAcc(whAcc[whK]); addAcc(grandAcc); facTot[facK] = (facTot[facK]||0)+bio; famTot[famK] = (famTot[famK]||0)+bio;
        const isE = famU.includes('ESSE')||brdU.includes('ESSE'), isJ = famU.includes('JUARA')||brdU.includes('JUARA'), isW = famU.includes('WIN')||brdU.includes('WIN'), isC = famU.includes('CLIMAX')||brdU.includes('CLIMAX'), isOP = famU.includes('OTHER PARTNER');
        const nf = isE?'ESSE':isJ?'JUARA':isW?'WIN':isC?'CLIMAX':(facU==='PARTNER'||isOP)?'OTHER PARTNER':'OTHER TSPM';
        if (ch && ch !== '-') addDM(cD, cM, ch, iso, bio, qty, amt);
        if (fam && fam !== '-') addDM(fD, fM, fam, iso, bio, qty, amt);
        if (reg && reg !== '-') { addDM(rD, rM, reg, iso, bio, qty, amt, { whSet: new Set() }); if (wh && wh !== '-') rM[reg].whSet.add(wh); addDM(ch==='WS'?rwD:rnD, ch==='WS'?rwM:rnM, reg, iso, bio, qty, amt); }
        if (wh && wh !== '-') {
          addDM(wD, wM, wh, iso, bio, qty, amt);
          if (!wBF[wh]) wBF[wh] = { name:wh, bio:0, fams:{ ESSE:0, WIN:0, CLIMAX:0, JUARA:0, 'OTHER TSPM':0, 'OTHER PARTNER':0 } };
          wBF[wh].bio += bio; wBF[wh].fams[nf] = (wBF[wh].fams[nf]||0)+bio;
        }
        if (iso) { dailyBioMap[iso] = (dailyBioMap[iso]||0)+bio; if (brd && brd !== '-') addDM(bD, bM, brd, iso, bio, qty, amt, { factory: fac||'-', fam: fam||'-' }); }
        if (facU === 'TSPM') { sumTspm += bio; isE ? sumEsse += bio : isJ ? sumJuara += bio : sumOtherTspm += bio; }
        else if (facU === 'PARTNER' || isOP) { sumPartner += bio; isW ? sumWin += bio : isC ? sumClimax += bio : sumOtherPartner += bio; }
        else { isE ? sumEsse += bio : isJ ? sumJuara += bio : isW ? sumWin += bio : isC ? sumClimax += bio : 0; }
        if (brd && brd !== '-') prodSet.add(brd); return true;
      });

      srState.filteredRecords.sort((a, b) => { const da = toIsoDateComparable(a), db = toIsoDateComparable(b); return da === db ? 0 : !da ? 1 : !db ? -1 : db.localeCompare(da); });
      renderSalesBioSummaryTable(whAcc, grandAcc, facTot, famTot);

      const sortedDates = Object.keys(dailyBioMap).sort(), pill = document.getElementById('srRepDashPeriodPill');
      if (pill) pill.innerHTML = `<span>📅</span><span>${formatIsoToSlash(sortedDates[0]||dateFrom)} - ${formatIsoToSlash(sortedDates.at(-1)||dateTo)} (${sortedDates.length||1}d)</span>`;

      const chList = computeEntityAnalytics(cD,cM,sortedDates), famList = computeEntityAnalytics(fD,fM,sortedDates), allBrandList = computeEntityAnalytics(bD,bM,sortedDates);
      const whList = computeEntityAnalytics(wD,wM,sortedDates), regionList = computeEntityAnalytics(rD,rM,sortedDates), regWsList = computeEntityAnalytics(rwD,rwM,sortedDates), regNonWsList = computeEntityAnalytics(rnD,rnM,sortedDates);
      const whBrandFamList = Object.values(wBF).sort((a,b) => b.bio - a.bio).map(w => ({ name:w.name, bio:w.bio, famShares:['ESSE','WIN','CLIMAX','JUARA','OTHER TSPM','OTHER PARTNER'].map(k => ({ fam:k, bio:w.fams[k]||0, pct:((w.fams[k]||0)/(w.bio||1))*100 })) }));
      const { topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap } = computeTop10BrandTrends(allBrandList, sortedDates);

      const [tY, tM, tD] = dateTo.split('-').map(Number), moStart = `${dateTo.slice(0,7)}-01`, ytdYear = dateTo.slice(0,4), ytdPrevYear = String(+ytdYear - 1);
      const ytdStart = `${ytdYear}-01-01`, lyStart = `${ytdPrevYear}-01-01`, lyEnd = `${ytdPrevYear}${dateTo.slice(4)}`, lySameF = `${+dateFrom.slice(0,4)-1}${dateFrom.slice(4)}`;
      const ck = JSON.stringify({ dateFrom, dateTo, wh:[...fx.selWh].sort(), ch:[...fx.selCh].sort(), reg:[...fx.selReg].sort(), fac:[...fx.selFactory].sort(), brd:[...fx.selBrand].sort(), fam:[...fx.selFam].sort(), c:fx.custQ, co:fx.compQ });
      let mtdTargetMonthBio = 0, periodSameLyBio = 0, ytdBio = 0, ytdLastYearBio = 0;

      if (srState.comparisonCache[ck]) ({ mtdTargetMonthBio, periodSameLyBio, ytdBio, ytdLastYearBio } = srState.comparisonCache[ck]);
      else {
        setRetrieveProgress(82, srState.filteredRecords.length, srState.filteredRecords.length, `Menghitung Proyeksi EOM & YTD ${ytdYear}...`);
        const [curP, prvP] = await Promise.all([dateFrom === ytdStart ? Promise.resolve(pool) : fetchMonthlyRecordsForRange(ytdStart, dateTo, false, true, false), fetchMonthlyRecordsForRange(lyStart < lySameF ? lyStart : lySameF, lyEnd, false, true, false)]);
        for (let i = 0; i < curP.length; i++) { const rw = curP[i]; if (!matchesAttributeFilters(rw, fx)) continue; const ri = toIsoDateComparable(rw), bv = Number(rw['Bio'])||0; if (ri && ri >= ytdStart && ri <= dateTo) ytdBio += bv; if (ri && ri >= moStart && ri <= dateTo) mtdTargetMonthBio += bv; }
        for (let i = 0; i < prvP.length; i++) { const rw = prvP[i]; if (!matchesAttributeFilters(rw, fx)) continue; const ri = toIsoDateComparable(rw), bv = Number(rw['Bio'])||0; if (ri && ri >= lyStart && ri <= lyEnd) ytdLastYearBio += bv; if (ri && ri >= lySameF && ri <= lyEnd) periodSameLyBio += bv; }
        srState.comparisonCache[ck] = { mtdTargetMonthBio, periodSameLyBio, ytdBio, ytdLastYearBio };
      }

      const eomProj = window.QmapsPredictiveEngine?.calculateEomProjection
        ? window.QmapsPredictiveEngine.calculateEomProjection(dateTo, mtdTargetMonthBio, dailyBioMap)
        : (() => {
            const { wdCount: totalWD } = countWorkingDaysMonToSat(tY, tM, null), { wdCount: elapsedWD } = countWorkingDaysMonToSat(tY, tM, tD), avg = mtdTargetMonthBio / Math.max(1, elapsedWD);
            return { monthName:`${MONTH_NAMES_ID[tM-1]} ${tY}`, elapsedWD, totalWD, remainingWD:Math.max(0, totalWD - elapsedWD), isFullMonth:elapsedWD >= totalWD, mtdBio:mtdTargetMonthBio, avgPerWd:avg, projectedBio:elapsedWD >= totalWD ? mtdTargetMonthBio : avg * totalWD };
          })();

      const totalMatched = srState.filteredRecords.length, initCount = Math.min(totalMatched, srState.pageSize);
      setRetrieveProgress(100, initCount, totalMatched, 'Data Retrieved!');
      srState.lastMetrics = {
        sumBio, sumPack, sumAmt, uniqueCount:prodSet.size, sumTspm, sumPartner, sumEsse, sumJuara, sumOtherTspm, sumWin, sumClimax, sumOtherPartner,
        dailyBioMap, whDailyBioMap:wD, dateFrom, dateTo, totalRows:totalMatched, periodSameLyBio, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
        eomProj, topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap, chList, regionList, whList, allBrandList, famList, regWsList, regNonWsList, whBrandFamList, filterInfo:buildActiveFilterContextSummary()
      };
      window.QmapsAnalyticalAssistant?.updateMetrics(srState.lastMetrics);
      srState.loadedCount = initCount;
      updateTableHeaderStatusAndRender(true, () => { window.__SR_IS_BUSY__ = false; showLoadingOverlay(false); requestAnimationFrame(playRetrieveDoneWakeup); });
    } catch (err) {
      window.__SR_IS_BUSY__ = false; showLoadingOverlay(false);
      if (typeof showToast === 'function') showToast('Gagal memuat data penjualan (qmaps-server): ' + err.message, 'error');
    } finally {
      window.__SR_IS_BUSY__ = false; if (srState.isBusy) showLoadingOverlay(false); if (inqLbl) inqLbl.textContent = 'Inquiry';
    }
  };

  window.exportSalesReportCsv = function () {
    if (srState.isBusy) return;
    if (!srState.hasQueried || !srState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Pilih periode dan klik Inquiry terlebih dahulu sebelum export Excel.', 'warning'); return;
    }
    if (srState.loadedCount < srState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Selesaikan seluruh Additional Inquiry terlebih dahulu sebelum export Excel.', 'warning'); return;
    }
    const facs = srState.summaryExportFactories || [], fams = srState.summaryExportFams || [];
    const sLines = [
      ['WAREHOUSE / CH', ...facs, 'TOTAL VOLUME (BIO)', ...fams, ...facs.map(f => `% ${f}`)].join(','),
      ...(srState.summaryExportRows || []).map(s => [`"${s.label}"`, ...facs.map(f => (s.byFactory[f]||0).toFixed(2)), s.totalBio.toFixed(2), ...fams.map(fm => (s.byFam[fm]||0).toFixed(2)), ...facs.map(f => `"${(s.pctFactory[f]||0).toFixed(1)}%"`)].join(',')),
      ''
    ];
    const lines = [TABLE_COLUMNS.map(c => c.label).join(','), ...srState.filteredRecords.map(r => TABLE_COLUMNS.map(c => `"${String(c.getVal(r) ?? '').replace(/"/g,'""')}"`).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + [...sLines, ...lines].join('\n')], { type:'text/csv;charset=utf-8;' }));
    a.download = `Sales_Detail_${srState.latestDataDateIso || getTodayIsoString()}.csv`; a.click();
  };

  window.__mountSalesmanDetailViewImpl = async function () {
    injectSalesReportSection();
    const mainEl = document.querySelector('#appShell main');
    if (mainEl) { mainEl.classList.remove('overflow-y-auto'); mainEl.classList.add('overflow-hidden','relative'); }
    ['utama','profile'].forEach(t => document.getElementById(`tab-${t}`)?.classList.add('hidden'));
    ['tab-mymenu-viewer','tab-database','tab-salesdetail','tab-depstock','tab-distdetail','tab-cmecreport','tab-org-chart','tab-org-table'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    const sec = document.getElementById('tab-salesreport'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[RMUM20107A] Report MNT. > Sales Detail View';
    srState.monthCache = {}; srState.comparisonCache = {}; __productMapCache = null;
    await resolveLatestAvailableDataDate(true);
    window.resetSalesDetailViewState();
  };
  window.openSalesmanSalesDetailView = window.__mountSalesmanDetailViewImpl;
})();