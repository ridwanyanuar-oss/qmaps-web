// ==========================================================================
// QMAPS MODULE: DEP. SALES MNT. -> DEP. STOCK STATUS (CLOUDFLARE D1 + L3M R2)
// File: qmaps/js/dep-stock-view.js
// ==========================================================================
(function () {
  window.__QMAPS_DEP_STOCK_VIEW_LOADED__ = true;
  const DEP_STOCK_API_URL = '/api/dep_stock_status', R2_ARCHIVES_URL = '/api/sales_detail/archives', R2_ARCHIVE_ITEM_URL = '/api/sales_detail/archive/';
  const PRODUCT_API_URL = '/api/product_detail', MUT_API_URL = '/api/dep_stock_mutation', SYNC_TOKEN = 'QMAPS_SYNC_2027', ROW_HEIGHT_PX = 28, UPLOAD_PASSWORD = '20210005';
  const REC_MUT_OPTS = ['Ada Plan (+ / -)','Plan Masuk (+ In)','Plan Keluar (- Out)','Tanpa Plan (-)'];
  const WH_BUCKETS = ['BJM','BTL','HLS'], WH_CODE_TO_LABEL = { BJM:'Banjarmasin_WH', BTL:'Batulicin_WH', HLS:'Hulu Sungai_WH' };

  const dsState = {
    rawRecords:[], allAccessibleEnriched:[], filteredRecords:[], runRateMap:{}, runRatePeriodLabel:'-', intelligence:null,
    productMetaByBrand:{}, productMetaByCode:{}, hasQueried:false, vScrollRaf:null, lastVRange:{ start:-1, end:-1, total:-1 },
    mutationPlans:[], activePopupCtx:null, pendingUploadRows:[], pendingUploadFile:'', sumPc:'2026', sumUnit:'BIO',
    multiFilters:{ wh:new Set(), brand:new Set(), pc:new Set(), mutation:new Set(), prodStatus:new Set(), brandStatus:new Set(), brandFocus:new Set() },
    optionsCache:{ wh:[], brand:[], pc:['2026','2027'], mutation:[...REC_MUT_OPTS], prodStatus:[], brandStatus:[], brandFocus:[] }
  };

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const getFieldLoose = (o, c, fb = '') => {
    if (!o || typeof o !== 'object') return fb;
    for (const k of c) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
    const n = c.map(x => x.toLowerCase().replace(/[^a-z0-9]/g, ''));
    for (const k of Object.keys(o)) if (n.includes(k.toLowerCase().replace(/[^a-z0-9]/g, '')) && o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
    return fb;
  };
  const getTodayIsoWita = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const getNowWitaSql = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  const getCurrentYmWita = () => getTodayIsoWita().slice(0, 7);
  const mapDepStockWh = w => { const s = String(w || ''); return s.includes('Banjarmasin') ? 'Banjarmasin_Wh' : s.includes('Batulicin') ? 'Batulicin_Wh' : s.includes('Hulu Sungai') ? 'Hulu Sungai_Wh' : s.includes('KA') ? 'KA_Wh' : ''; };
  const normalizeWhKey = w => String(w || '').toUpperCase().replace(/^AMO[\s_-]+/i, '').replace(/[_\s-]+WH$/i, '').replace(/[^A-Z0-9]/g, '').trim();
  const whBucket = w => { const n = normalizeWhKey(w); return n.includes('BANJARMASIN') || n === 'BJM' ? 'BJM' : n.includes('BATULICIN') || n === 'BTL' ? 'BTL' : n.includes('HULUSUNGAI') || n === 'HLS' ? 'HLS' : (n === 'KA' || n.startsWith('KA')) ? 'KA' : ''; };
  const isExcludedKaWarehouse = w => whBucket(w) === 'KA';
  const getWhRank = w => { const b = whBucket(w); return b === 'BJM' ? 1 : b === 'BTL' ? 2 : b === 'HLS' ? 3 : b === 'KA' ? 4 : 99; };
  const compareWh = (a, b) => (getWhRank(a) - getWhRank(b)) || String(a || '').localeCompare(String(b || ''));
  const normalizeBrandKey = b => String(b || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const parseNumericSafe = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : 0; const s = String(v ?? '').trim(); if (!s) return 0; const n = Number(/,\d{1,4}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  const fmtNum = v => Math.round(Number(v) || 0).toLocaleString('id-ID');
  const fmtBio = v => (Number(v) || 0).toLocaleString('id-ID', { minimumFractionDigits:2, maximumFractionDigits:2 });
  const fmtDec1 = v => (Number(v) || 0).toFixed(1);
  const unitLabel = u => u === 'PACK' ? 'PACK' : 'BOX';
  const setSyncBadge = (t, cls) => { const el = document.getElementById('dsSyncBadge'); if (el) { el.textContent = t; el.className = `text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${cls}`; } };
  const setOverlay = (id, show) => { const el = document.getElementById(id); if (el) { el.classList.toggle('hidden', !show); el.style.display = show ? 'flex' : 'none'; } };

  function setActionBtnsEnabled(on) {
    const ok = Boolean(on), sb = document.getElementById('dsSummarizeBtn'), eb = document.getElementById('dsExcelBtn');
    if (sb) { sb.disabled = !ok; sb.className = ok ? 'px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs' : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed'; }
    if (eb) { eb.disabled = !ok; eb.className = ok ? 'px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs' : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed'; }
  }

  async function ensureXlsxLib() {
    if (window.XLSX) return window.XLSX;
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat SheetJS.')); document.head.appendChild(s); });
    return window.XLSX;
  }

  async function loadMutationPlansFromCloudflare() {
    try {
      const r = await fetch(`${MUT_API_URL}?_t=${Date.now()}`, { cache:'no-store' }); if (!r.ok) return (dsState.mutationPlans = []);
      const j = await r.json(), arr = Array.isArray(j?.rows) ? j.rows : (Array.isArray(j) ? j : []);
      dsState.mutationPlans = arr.map(x => ({ pc:String(x.pc || '2026').trim(), brand:String(x.brand || '').trim(), fromWh:String(x.from_wh || x.fromWh || '').trim(), toWh:String(x.to_wh || x.toWh || '').trim(), bio:Number(x.bio) || 0, pack:Math.round(Number(x.pack) || 0) })).filter(x => x.brand && x.fromWh && x.toWh && (x.bio > 0 || x.pack > 0));
    } catch (_) { dsState.mutationPlans = []; }
  }
  async function saveMutationPlansToCloudflare(replacePcOnly = null) {
    setSyncBadge('⟳ Menyimpan ke qmaps-server...', 'bg-sky-50 text-sky-700 border-sky-300');
    const activeBrandKeys = new Set((dsState.rawRecords || []).map(r => normalizeBrandKey(r['Brand'])));
    const rowsToSave = (dsState.mutationPlans || []).filter(p => !activeBrandKeys.size || activeBrandKeys.has(normalizeBrandKey(p.brand))).map(p => ({ pc:String(p.pc || '2026'), brand:p.brand, from_wh:p.fromWh, to_wh:p.toWh, bio:Number(p.bio) || 0, pack:Math.round(Number(p.pack) || 0) }));
    const resp = await fetch(MUT_API_URL, { method:'PUT', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ replace_all:true, pc:replacePcOnly, rows:rowsToSave }) });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || json.success === false) { setSyncBadge('! Gagal Simpan qmaps-server', 'bg-rose-50 text-rose-700 border-rose-300'); throw new Error(json.message || json.error || `HTTP ${resp.status}`); }
    setSyncBadge('✓ Synced qmaps-server (Real-Time)', 'bg-emerald-50 text-emerald-700 border-emerald-300'); return true;
  }

  function formatDateDisplay(raw) {
    if (raw && typeof raw === 'object') raw = getFieldLoose(raw, ['date','Date','Stock Date','stock_date','updated_at'], '');
    const s = String(raw || '').trim(); if (!s) return '-';
    let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/); if (m) return `${m[3].padStart(2,'0')}/${m[2].padStart(2,'0')}/${m[1]}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) { const p1 = +m[1], p2 = +m[2]; return p1 <= 12 && p2 > 12 ? `${String(p2).padStart(2,'0')}/${String(p1).padStart(2,'0')}/${m[3]}` : `${String(p1).padStart(2,'0')}/${String(p2).padStart(2,'0')}/${m[3]}`; }
    return s;
  }
  const getUserWarehouseAccess = () => { const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {}, pos = String(u.position || '').toUpperCase().trim(), aw = String(u.wh || '').trim(); return { isTopMgr:['AREA MANAGER','CHIEF ADMIN','FMS'].includes(pos), assignedWh:aw && aw !== '-' ? aw : '', position:pos }; };
  const countWorkingDaysMonToSat = (y, m1, upTo = null) => { const dim = new Date(y, m1, 0).getDate(), lim = upTo !== null ? Math.min(dim, Math.max(1, upTo)) : dim; let wd = 0; for (let d = 1; d <= lim; d++) if (new Date(y, m1 - 1, d).getDay() !== 0) wd++; return { wdCount:wd, daysInMonth:dim }; };

  const ALL_STOCK_COLUMNS = [
    { key:'Wh', label:'Wh', width:'86px', align:'left', type:'text', pcTag:'BASE' },
    { key:'Stock Date', label:'Stock Date', width:'62px', align:'center', type:'date', pcTag:'BASE' },
    { key:'Brand', label:'Brand', width:'136px', align:'left', type:'text', pcTag:'BASE' },
    { key:'Stock Pack PC 2026', label:'Pack PC 2026', width:'58px', align:'right', type:'int', pcTag:'2026' },
    { key:'Stock Pack PC 2027', label:'Pack PC 2027', width:'58px', align:'right', type:'int', pcTag:'2027' },
    { key:'Total Stock Pack', label:'Total Pack', width:'58px', align:'right', type:'int', pcTag:'TOTAL' },
    { key:'Bio PC 2026', label:'Box PC 2026', width:'52px', align:'right', type:'bio', pcTag:'2026' },
    { key:'Bio PC 2027', label:'Box PC 2027', width:'52px', align:'right', type:'bio', pcTag:'2027' },
    { key:'Total Bio', label:'Total Box', width:'52px', align:'right', type:'bio', pcTag:'TOTAL' },
    { key:'_avgBioWd', label:'Avg Box/WD (L3M)', width:'56px', align:'right', type:'bio', pcTag:'BASE' },
    { key:'_coverWd', label:'Stock Cover (WD)', width:'86px', align:'center', type:'cover', pcTag:'BASE' },
    { key:'_mutationPlan', label:'Mutation Plan', width:'152px', align:'left', type:'mutation', wrap:true, pcTag:'BASE' },
    { key:'_prodStatus', label:'Prod. Status', width:'68px', align:'center', type:'vpill', pill:'prodStatus', pcTag:'BASE' },
    { key:'_brandStatus', label:'Brand Status', width:'68px', align:'center', type:'vpill', pill:'brandStatus', pcTag:'BASE' },
    { key:'_brandFocus', label:'Brand Focus', width:'68px', align:'center', type:'vpill', pill:'brandFocus', pcTag:'BASE' }
  ];
  const getActiveColumns = () => { const p = dsState.multiFilters.pc, h26 = p.has('2026'), h27 = p.has('2027'); return (h26 && !h27) ? ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2026') : (h27 && !h26) ? ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2027') : ALL_STOCK_COLUMNS; };

  function formatVirtualPillHtml(val, kind) {
    const s = String(val || '-').trim(); if (!s || s === '-') return '<span class="text-slate-300">-</span>';
    const u = s.toUpperCase(), cls = kind === 'prodStatus' ? (u === 'NPL' ? 'bg-amber-50 text-amber-800 border-amber-400' : 'bg-white text-slate-700 border-slate-300') : kind === 'brandStatus' ? (u === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border-emerald-400' : 'bg-slate-100 text-slate-600 border-slate-300') : kind === 'brandFocus' ? (u === 'HIGH' ? 'bg-rose-50 text-rose-700 border-rose-300' : u === 'MEDIUM' ? 'bg-amber-50 text-amber-700 border-amber-300' : 'bg-sky-50 text-sky-700 border-sky-300') : 'bg-slate-50 text-slate-700 border-slate-300';
    return `<span style="font-size:9.5px;line-height:1.15;" class="inline-block px-1 py-[1px] rounded-xs border font-bold whitespace-nowrap ${cls}">${esc(s)}</span>`;
  }
  function sortBrandsByFastMoving(list) {
    const bBio = {}, bPack = {}, bStk = {};
    Object.keys(dsState.runRateMap || {}).forEach(k => { const [w, b] = k.split('||'); if (!b || isExcludedKaWarehouse(w)) return; const rr = dsState.runRateMap[k] || {}; bBio[b] = (bBio[b] || 0) + (+rr.avgBioPerWd || 0); bPack[b] = (bPack[b] || 0) + (+rr.avgPackPerWd || 0); });
    (dsState.rawRecords || []).forEach(r => { if (!isExcludedKaWarehouse(r['Wh'])) { const b = normalizeBrandKey(r['Brand']); bStk[b] = (bStk[b] || 0) + (+r['Total Bio'] || 0); } });
    return [...list].sort((a, b) => { const ka = normalizeBrandKey(a), kb = normalizeBrandKey(b), d1 = (bBio[kb] || 0) - (bBio[ka] || 0); if (Math.abs(d1) > 0.0001) return d1; const d2 = (bPack[kb] || 0) - (bPack[ka] || 0); if (Math.abs(d2) > 0.01) return d2; const d3 = (bStk[kb] || 0) - (bStk[ka] || 0); if (Math.abs(d3) > 0.01) return d3; return String(a).localeCompare(String(b)); });
  }
  function enrichAndSortStockRecords(records) {
    const sp = dsState.multiFilters.pc, o26 = sp.has('2026') && !sp.has('2027'), o27 = sp.has('2027') && !sp.has('2026');
    return records.map(r => {
      const bk = normalizeBrandKey(r['Brand']), pm = dsState.productMetaByBrand[bk] || {}, rr = dsState.runRateMap[`${normalizeWhKey(r['Wh'])}||${bk}`] || { avgBioPerWd:0, avgPackPerWd:0 };
      const b26 = +r['Bio PC 2026'] || 0, b27 = +r['Bio PC 2027'] || 0, totB = (+r['Total Bio'] || 0) > 0 ? +r['Total Bio'] : (b26 + b27);
      const p26 = +r['Stock Pack PC 2026'] || 0, p27 = +r['Stock Pack PC 2027'] || 0, totP = (+r['Total Stock Pack'] || 0) > 0 ? +r['Total Stock Pack'] : (p26 + p27);
      const aB = o26 ? b26 : (o27 ? b27 : totB), aP = o26 ? p26 : (o27 ? p27 : totP), abw = rr.avgBioPerWd || 0, apw = rr.avgPackPerWd || 0, cv = abw > 0 ? (aB / abw) : (aB > 0 ? 999 : 0);
      const st = aB <= 0 ? 'EMPTY' : abw <= 0 ? 'NO SALES' : cv <= 3 ? 'CRITICAL' : cv <= 7 ? 'LOW' : cv >= 18 ? 'OVERSTOCK' : 'SAFE';
      return { ...r, 'Total Bio':totB, 'Total Stock Pack':totP, _activeBio:aB, _activePack:aP, _packPerBioRatio:aB > 0 ? (aP / aB) : 500, _avgBioWd:abw, _avgPackWd:apw, _coverDays:cv, _riskStatus:st, _manualPlans:[], _prodStatus:pm.prodStatus || '-', _brandStatus:pm.brandStatus || '-', _brandFocus:pm.brandFocus || '-' };
    }).sort((a, b) => compareWh(a['Wh'], b['Wh']) || (Math.abs(b._avgBioWd - a._avgBioWd) > 0.0001 ? b._avgBioWd - a._avgBioWd : (Math.abs(b._avgPackWd - a._avgPackWd) > 0.01 ? b._avgPackWd - a._avgPackWd : b._activeBio - a._activeBio)));
  }

  function formatCoverBadgeHtml(r) {
    const st = r._riskStatus, d = r._coverDays, disp = d > 99 ? '>99 WD' : `${d.toFixed(1).replace('.', ',')} WD`, fs = 'style="font-size:9.5px;line-height:1.15;"';
    if (st === 'EMPTY') return `<span ${fs} class="px-1 py-[1px] rounded-xs bg-rose-100 text-rose-700 border border-rose-300 font-bold">0,0 WD (HABIS)</span>`;
    if (st === 'CRITICAL') return `<span ${fs} class="px-1 py-[1px] rounded-xs bg-rose-600 text-white font-bold">${d.toFixed(1).replace('.', ',')} WD (CRIT)</span>`;
    if (st === 'LOW') return `<span ${fs} class="px-1 py-[1px] rounded-xs bg-amber-100 text-amber-800 border border-amber-400 font-bold">${d.toFixed(1).replace('.', ',')} WD (LOW)</span>`;
    if (st === 'NO SALES') return `<span ${fs} class="px-1 py-[1px] rounded-xs bg-slate-100 text-slate-600 border border-slate-300 font-semibold">No Sales</span>`;
    if (st === 'OVERSTOCK') return `<span ${fs} class="px-1 py-[1px] rounded-xs bg-indigo-50 text-indigo-700 border border-indigo-300 font-bold">${disp} (OVER)</span>`;
    return `<span ${fs} class="px-1 py-[1px] rounded-xs bg-emerald-50 text-emerald-700 border border-emerald-300 font-bold">${disp} (SAFE)</span>`;
  }
  const formatMutationPlainText = r => (isExcludedKaWarehouse(r['Wh']) || !(r._manualPlans?.length)) ? '-' : r._manualPlans.map(e => `[PC${e.pc || ''}] ${e.dir === 'OUT' ? '-' : '+'}${e.bio.toFixed(2).replace('.', ',')} Box ${e.dir === 'OUT' ? 'to' : 'from'} ${e.targetWh}`).join(' | ');
  const formatMutationBadgeHtml = r => (isExcludedKaWarehouse(r['Wh']) || !(r._manualPlans?.length)) ? '<span class="text-slate-300">-</span>' : r._manualPlans.map(e => `<div style="font-size:9.5px;line-height:1.15;" class="font-bold ${e.dir==='OUT'?'text-sky-800 bg-sky-50 border-sky-200':'text-emerald-800 bg-emerald-50 border-emerald-200'} border rounded-xs px-1 mt-[1px]">[PC${esc(e.pc || '')}] ${e.dir === 'OUT' ? '-' : '+'}${e.bio.toFixed(2).replace('.', ',')} Box ${e.dir === 'OUT' ? '→' : '←'} ${esc(e.targetWh)}</div>`).join('');
  const formatCellDisplay = (col, r) => col.type === 'cover' ? formatCoverBadgeHtml(r) : col.type === 'mutation' ? formatMutationBadgeHtml(r) : col.type === 'vpill' ? formatVirtualPillHtml(r[col.key], col.pill) : col.type === 'date' ? formatDateDisplay(r[col.key]) : col.type === 'int' ? fmtNum(r[col.key]) : col.type === 'bio' ? fmtBio(r[col.key]) : (r[col.key] !== undefined && r[col.key] !== null && r[col.key] !== '' ? esc(String(r[col.key])) : '-');

  function computeStockIntelligence(allRows, filteredRows) {
    const vAll = (allRows?.length ? allRows : filteredRows).filter(r => !isExcludedKaWarehouse(r['Wh']));
    const byBrand = {}, mutations = [], rowMan = {}, selPc = dsState.multiFilters.pc;
    const activePcFilter = (selPc.has('2026') && !selPc.has('2027')) ? '2026' : ((selPc.has('2027') && !selPc.has('2026')) ? '2027' : 'ALL');
    vAll.forEach(r => { const bk = normalizeBrandKey(r['Brand']); (byBrand[bk] || (byBrand[bk] = [])).push(r); });
    const pushMan = (w, b, e) => { const k = `${normalizeWhKey(w)}||${normalizeBrandKey(b)}`; (rowMan[k] || (rowMan[k] = [])).push(e); };
    Object.keys(byBrand).forEach(bk => {
      const items = byBrand[bk], defs = items.filter(x => x._avgBioWd > 0 && x._coverDays <= 7).map(x => ({ row:x, neededBio:Math.max(0.05, x._avgBioWd * 10 - x._activeBio) })).sort((a, b) => a.row._coverDays - b.row._coverDays);
      const dons = items.filter(x => (x._avgBioWd > 0 && x._coverDays > 14) || (x._avgBioWd <= 0 && x._activeBio >= 0.5)).map(x => ({ row:x, excessBio:Math.max(0, x._activeBio - (x._avgBioWd > 0 ? x._avgBioWd * 11 : 0)) })).filter(d => d.excessBio >= 0.05).sort((a, b) => b.excessBio - a.excessBio);
      defs.forEach(def => { for (const don of dons) { if (def.neededBio <= 0.05) break; if (don.excessBio <= 0.05 || normalizeWhKey(don.row['Wh']) === normalizeWhKey(def.row['Wh'])) continue; const tb = Math.min(def.neededBio, don.excessBio); if (tb < 0.05) continue; mutations.push({ brand:def.row['Brand'], fromWh:don.row['Wh'], toWh:def.row['Wh'], toCover:`${def.row._coverDays.toFixed(1)} WD`, transferBio:tb, transferPack:Math.round(tb * (don.row._packPerBioRatio || 500)), urgencyScore:(10 - Math.min(10, def.row._coverDays)) * (def.row._avgBioWd || 0.1) }); don.excessBio -= tb; def.neededBio -= tb; } });
    });
    (dsState.mutationPlans || []).forEach(p => { if (activePcFilter !== 'ALL' && p.pc && p.pc !== activePcFilter) return; const bio = Number(p.bio) || 0; if (!p.brand || !p.fromWh || !p.toWh || bio <= 0) return; pushMan(p.fromWh, p.brand, { dir:'OUT', bio, targetWh:p.toWh, pc:p.pc }); pushMan(p.toWh, p.brand, { dir:'IN', bio, targetWh:p.fromWh, pc:p.pc }); });
    mutations.sort((a, b) => b.urgencyScore - a.urgencyScore);
    [allRows, filteredRows].forEach(arr => Array.isArray(arr) && arr.forEach(r => { r._manualPlans = isExcludedKaWarehouse(r['Wh']) ? [] : (rowMan[`${normalizeWhKey(r['Wh'])}||${normalizeBrandKey(r['Brand'])}`] || []); }));
    return { mutations };
  }

  function matchesMutationFilter(r) {
    const sel = dsState.multiFilters.mutation; if (!sel || !sel.size) return true;
    const e = isExcludedKaWarehouse(r['Wh']) ? [] : (r._manualPlans || []);
    for (const m of sel) { if (m === 'Ada Plan (+ / -)' && e.length > 0) return true; if (m === 'Plan Masuk (+ In)' && e.some(x => x.dir === 'IN')) return true; if (m === 'Plan Keluar (- Out)' && e.some(x => x.dir === 'OUT')) return true; if (m === 'Tanpa Plan (-)' && e.length === 0) return true; }
    return false;
  }
  function applyAllFiltersAndRefreshView() {
    const acc = getUserWarehouseAccess(), mf = dsState.multiFilters;
    const base = enrichAndSortStockRecords(dsState.rawRecords.filter(r => acc.isTopMgr || !acc.assignedWh || normalizeWhKey(r['Wh']) === normalizeWhKey(acc.assignedWh)));
    computeStockIntelligence(base, base);
    const matched = base.filter(r => (!mf.wh.size || mf.wh.has(String(r['Wh'] || '').trim())) && (!mf.brand.size || mf.brand.has(String(r['Brand'] || '').trim())) && (!mf.prodStatus.size || mf.prodStatus.has(String(r._prodStatus || '').trim())) && (!mf.brandStatus.size || mf.brandStatus.has(String(r._brandStatus || '').trim())) && (!mf.brandFocus.size || mf.brandFocus.has(String(r._brandFocus || '').trim())) && matchesMutationFilter(r));
    dsState.allAccessibleEnriched = base; dsState.filteredRecords = matched; dsState.intelligence = computeStockIntelligence(base, matched);
    setActionBtnsEnabled(dsState.hasQueried && matched.length > 0);
  }

  const buildMultiSelectHtml = (k, lbl, hi = false) => `<div class="flex items-center gap-1 relative min-w-0" data-ds-ms-wrap="${k}"><label class="w-auto min-w-[36px] text-right font-semibold text-slate-700 shrink-0 whitespace-nowrap text-[10px]">${lbl}</label><div class="relative flex-1 min-w-0"><button type="button" id="dsMsBtn_${k}" onclick="toggleDsMultiDropdown('${k}',event)" class="w-full px-1.5 py-0.5 ${hi?'bg-[#FFF9DB] border-amber-400 font-bold':'bg-white border-slate-300'} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate text-[10px]"><span id="dsMsLabel_${k}" class="truncate">ALL</span><span id="dsMsArrow_${k}" class="text-[8px] text-slate-500 shrink-0">▾</span></button><div id="dsMsPanel_${k}" onclick="event.stopPropagation()" class="hidden absolute left-0 mt-0.5 w-56 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]"><div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1"><input type="text" id="dsMsSearch_${k}" oninput="renderDsMultiOptions('${k}')" placeholder="Cari ${lbl}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500"/><div class="flex items-center justify-between gap-1 text-[9.5px] font-bold"><button type="button" onclick="selectAllDsMulti('${k}',true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button><button type="button" onclick="selectAllDsMulti('${k}',false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button></div></div><div id="dsMsList_${k}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div></div></div></div>`;
  function applyRoleWarehouseLockUi() {
    const acc = getUserWarehouseAccess(), btn = document.getElementById('dsMsBtn_wh'), lbl = document.getElementById('dsMsLabel_wh'), arr = document.getElementById('dsMsArrow_wh');
    if (!acc.isTopMgr && acc.assignedWh) {
      dsState.multiFilters.wh.clear(); dsState.multiFilters.wh.add(acc.assignedWh);
      if (btn) { btn.disabled = true; btn.className = 'w-full px-1.5 py-0.5 bg-slate-200 border border-slate-300 rounded-xs text-left text-slate-700 font-extrabold flex items-center justify-between gap-1 cursor-not-allowed truncate text-[10px]'; }
      if (lbl) lbl.textContent = `🔒 ${acc.assignedWh}`; if (arr) arr.textContent = '';
    } else {
      if (btn) { btn.disabled = false; btn.className = 'w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 font-bold rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate text-[10px]'; }
      if (arr) arr.textContent = '▾'; updateDsMultiLabel('wh');
    }
  }
  window.toggleDsMultiDropdown = (k, e) => { e?.stopPropagation(); if (k === 'wh') { const a = getUserWarehouseAccess(); if (!a.isTopMgr && a.assignedWh) return; } const p = document.getElementById(`dsMsPanel_${k}`), open = p?.classList.contains('hidden'); document.querySelectorAll('[id^="dsMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); if (open && p) { p.classList.remove('hidden'); p.classList.add('flex'); window.renderDsMultiOptions(k); setTimeout(() => document.getElementById(`dsMsSearch_${k}`)?.focus(), 40); } };
  document.addEventListener('click', e => { if (!e.target.closest('[data-ds-ms-wrap]')) document.querySelectorAll('[id^="dsMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (document.getElementById('dsUploadPwdModal')?.style.display === 'flex') return window.closeDsUploadPwdModal(); if (document.getElementById('dsInlineMutPopup')?.style.display === 'flex') return window.closeDsInlineMutPopup(); if (document.getElementById('dsSummarizeModal')?.style.display === 'flex') window.closeDepStockSummarizeModal(); });
  const updateDsMultiLabel = k => { const l = document.getElementById(`dsMsLabel_${k}`); if (!l) return; const s = [...(dsState.multiFilters[k] || [])]; l.textContent = !s.length ? 'ALL' : s.length === 1 ? (k === 'pc' ? `PC ${s[0]}` : s[0]) : (k === 'pc' ? 'ALL (PC 2026 & 2027)' : `${s.length} dipilih`); };
  const refreshTableInstant = () => { if (!dsState.hasQueried) return; applyAllFiltersAndRefreshView(); renderDepStockTableHeader(); const sw = document.getElementById('dsTableScrollWrap'); if (sw) sw.scrollTop = 0; renderVirtualTableWindow(true); updateSummaryBadge(); const sm = document.getElementById('dsSummarizeModal'); if (sm && sm.style.display === 'flex') renderDsSummarizeMatrix(); };
  window.toggleDsMultiOption = (k, v, c) => { const s = dsState.multiFilters[k]; if (s) { c ? s.add(v) : s.delete(v); updateDsMultiLabel(k); refreshTableInstant(); } };
  window.selectAllDsMulti = (k, all) => { if (k === 'wh') { const a = getUserWarehouseAccess(); if (!a.isTopMgr && a.assignedWh) return; } const s = dsState.multiFilters[k]; if (s) { s.clear(); if (all) (dsState.optionsCache[k] || []).forEach(v => s.add(v)); updateDsMultiLabel(k); window.renderDsMultiOptions(k); refreshTableInstant(); } };
  window.renderDsMultiOptions = k => {
    const el = document.getElementById(`dsMsList_${k}`); if (!el) return;
    const q = (document.getElementById(`dsMsSearch_${k}`)?.value || '').trim().toLowerCase();
    let opts = dsState.optionsCache[k] || [];
    if (k === 'brand' && dsState.multiFilters.wh.size) { const wk = new Set([...dsState.multiFilters.wh].map(normalizeWhKey)), br = {}; Object.keys(dsState.runRateMap || {}).forEach(rk => { const [w, b] = rk.split('||'); if (wk.has(w)) br[b] = (br[b] || 0) + (+dsState.runRateMap[rk]?.avgBioPerWd || 0); }); opts = [...opts].sort((a, b) => (br[normalizeBrandKey(b)] || 0) - (br[normalizeBrandKey(a)] || 0)); }
    opts = opts.filter(v => !q || v.toLowerCase().includes(q)); const sel = dsState.multiFilters[k] || new Set();
    el.innerHTML = opts.length ? opts.map(v => { const ev = v.replace(/"/g, '&quot;'), dl = k === 'pc' ? `PC ${ev}` : ev; return `<label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none"><input type="checkbox" ${sel.has(v)?'checked':''} onchange="toggleDsMultiOption('${k}',this.value,this.checked)" value="${ev}" class="rounded-xs accent-[#3A5F85]"/><span class="truncate text-slate-700 font-semibold" title="${dl}">${dl}</span></label>`; }).join('') : '<div class="py-2 text-center text-slate-400">Tidak ada opsi tersedia</div>';
  };

  // =========================================================================
  // DIRECT EXCEL UPLOAD -> D1 dep_stock_status (REPLACE ALL + PASSWORD MODAL)
  // =========================================================================
  function ensureUploadPwdModal() {
    if (document.getElementById('dsUploadPwdModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="dsUploadPwdModal" onclick="closeDsUploadPwdModal()" style="display:none;position:fixed;inset:0;z-index:100030;background:rgba(2,6,23,0.45);align-items:center;justify-content:center;padding:12px;font-family:'Segoe UI',system-ui,Arial,sans-serif;"><div onclick="event.stopPropagation()" style="width:100%;max-width:340px;background:#fff;border:1px solid #94a3b8;border-radius:8px;box-shadow:0 18px 40px rgba(15,23,42,.3);overflow:hidden;"><div style="background:#1E3A5F;color:#fff;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;"><span style="font-weight:800;font-size:12px;">Konfirmasi Upload Dep. Stock</span><button type="button" onclick="closeDsUploadPwdModal()" style="background:rgba(255,255,255,.18);border:none;color:#fff;width:22px;height:22px;border-radius:4px;cursor:pointer;font-weight:700;">✕</button></div><div style="padding:12px;display:flex;flex-direction:column;gap:8px;font-size:11px;color:#1e293b;"><div id="dsUpdSummary" style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:4px;padding:6px 8px;font-size:10px;line-height:1.35;"></div><label style="display:flex;flex-direction:column;gap:3px;font-weight:700;font-size:10px;color:#475569;">Masukkan Password Upload<input id="dsUpdPwdInput" name="ds_upload_confirm_pwd" type="password" autocomplete="new-password" readonly onfocus="this.removeAttribute('readonly')" oninput="onDsUpdPwdInput()" onkeydown="if(event.key==='Enter')submitDsUploadWithPwd()" placeholder="Password..." style="padding:5px 8px;border:1px solid #94a3b8;border-radius:4px;font-size:12px;color:#0f172a;outline:none;"/></label><div id="dsUpdPwdErr" style="display:none;font-size:10px;font-weight:700;color:#dc2626;background:#fef2f2;border:1px solid #fecaca;padding:4px 6px;border-radius:4px;"></div><div style="display:flex;justify-content:flex-end;gap:6px;padding-top:6px;border-top:1px solid #e2e8f0;"><button type="button" id="dsUpdSaveBtn" disabled onclick="submitDsUploadWithPwd()" style="padding:5px 14px;background:#94a3b8;color:#fff;border:none;border-radius:4px;font-size:10.5px;font-weight:700;cursor:not-allowed;">Save</button><button type="button" onclick="closeDsUploadPwdModal()" style="padding:5px 12px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:4px;font-size:10.5px;font-weight:700;cursor:pointer;">Cancel</button></div></div></div></div>`);
  }
  const resetUploadSaveBtn = () => { const btn = document.getElementById('dsUpdSaveBtn'); if (btn) { btn.textContent = 'Save'; btn.disabled = true; btn.style.background = '#94a3b8'; btn.style.cursor = 'not-allowed'; } };
  window.triggerDepStockUpload = () => { const inp = document.getElementById('dsUploadFileInput'); if (inp) { inp.value = ''; inp.click(); } };
  window.closeDsUploadPwdModal = () => { const m = document.getElementById('dsUploadPwdModal'); if (m) m.style.display = 'none'; dsState.pendingUploadRows = []; dsState.pendingUploadFile = ''; resetUploadSaveBtn(); };
  window.onDsUpdPwdInput = () => {
    const val = (document.getElementById('dsUpdPwdInput')?.value || '').trim(), btn = document.getElementById('dsUpdSaveBtn'), err = document.getElementById('dsUpdPwdErr');
    if (err) err.style.display = 'none';
    if (btn) { btn.textContent = 'Save'; btn.disabled = !val; btn.style.background = val ? '#2563EB' : '#94a3b8'; btn.style.cursor = val ? 'pointer' : 'not-allowed'; }
  };
  window.onDepStockFileSelected = async (evt) => {
    const file = evt?.target?.files?.[0]; if (!file) return;
    try {
      const XLSX = await ensureXlsxLib(), wb = XLSX.read(await file.arrayBuffer(), { type:'array' });
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, defval:'' });
      const todayIso = getTodayIsoWita(), nowSql = getNowWitaSql(), rows = [];
      for (let i = 2; i < raw.length; i++) {
        const r = raw[i]; if (!Array.isArray(r) || r.every(c => String(c ?? '').trim() === '')) continue;
        if (String(r[0] ?? '').trim().toLowerCase() === 'total' || r.some(c => /inquired\s*\/\s*total\s*count/i.test(String(c ?? '')))) break;
        rows.push({ ws_code:String(r[0]??'').trim(), wh:String(r[1]??'').trim(), prod_code:String(r[2]??'').trim(), batch_no:String(r[3]??'').trim(), prod_name:String(r[4]??'').trim(), packs_per_box:parseNumericSafe(r[5]), ret_prod:parseNumericSafe(r[6]), sales_qty:parseNumericSafe(r[7]), stock_out_trans:parseNumericSafe(r[8]), ws_stock:parseNumericSafe(r[9]), box_qty:parseNumericSafe(r[10]), pack_qty:parseNumericSafe(r[11]), total_pack_num:parseNumericSafe(r[12]), avail_qty:parseNumericSafe(r[13]), disuse_qty:parseNumericSafe(r[14]), updated_at:nowSql, date:todayIso });
      }
      if (!rows.length) throw new Error('Tidak ada baris data valid antara Row 3 dan baris Total.');
      dsState.pendingUploadRows = rows; dsState.pendingUploadFile = file.name; ensureUploadPwdModal();
      document.getElementById('dsUpdSummary').innerHTML = `File: <b>${esc(file.name)}</b><br>Jumlah Data: <b>${rows.length} baris</b> (mulai row 3 s/d sebelum Total)<br>Tanggal Upload (kolom <b>date</b>): <b>${todayIso}</b><br><span style="color:#b91c1c;font-weight:700;">Data lama di D1 dep_stock_status akan dihapus & diganti.</span>`;
      const pInp = document.getElementById('dsUpdPwdInput');
      if (pInp) { pInp.value = ''; pInp.setAttribute('readonly', 'readonly'); }
      resetUploadSaveBtn(); document.getElementById('dsUploadPwdModal').style.display = 'flex';
      setTimeout(() => { if (pInp) { pInp.value = ''; window.onDsUpdPwdInput(); } }, 60);
    } catch (e) { typeof showToast === 'function' && showToast('Gagal baca Excel: ' + e.message, 'error'); }
  };
  window.submitDsUploadWithPwd = async () => {
    const pwd = (document.getElementById('dsUpdPwdInput')?.value || '').trim(), err = document.getElementById('dsUpdPwdErr'), btn = document.getElementById('dsUpdSaveBtn');
    if (!pwd) return;
    if (pwd !== UPLOAD_PASSWORD) { err.style.display = 'block'; err.textContent = 'Password salah. Upload dibatalkan.'; return; }
    btn.disabled = true; btn.textContent = 'Uploading...'; btn.style.background = '#94a3b8';
    try {
      const resp = await fetch(DEP_STOCK_API_URL, { method:'PUT', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ replace_all:true, rows:dsState.pendingUploadRows }) });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || json.success === false || json.ok === false) throw new Error(json.message || json.error || `HTTP ${resp.status}`);
      const cnt = dsState.pendingUploadRows.length; window.closeDsUploadPwdModal();
      typeof showToast === 'function' && showToast(`Sukses replace ${cnt} baris ke D1 dep_stock_status!`, 'success');
      await window.runDepStockInquiry();
    } catch (e) { err.style.display = 'block'; err.textContent = 'Gagal upload: ' + e.message; btn.disabled = false; btn.textContent = 'Save'; btn.style.background = '#2563EB'; btn.style.cursor = 'pointer'; }
  };

  // =========================================================================
  // SUMMARIZE MATRIX FULLSCREEN + INLINE CELL "+" MUTATION POPUP (CLOUDFLARE)
  // =========================================================================
  const coverCellStyle = (days, stock) => (stock <= 0 && days <= 0) ? 'background:#FCA5A5;color:#7F1D1D;' : days <= 0 ? 'background:#F8FAFC;color:#94A3B8;' : days < 3 ? 'background:#FCA5A5;color:#7F1D1D;' : days < 7 ? 'background:#FDE68A;color:#78350F;' : days < 15 ? 'background:#FEF3C7;color:#78350F;' : days < 30 ? 'background:#ECFCCB;color:#365314;' : 'background:#BBF7D0;color:#14532D;';
  const totalSoftStyle = val => val <= 0 ? 'background:#FEE2E2;color:#991B1B;' : 'background:#DCFCE7;color:#166534;';

  function ensureSummarizeModal() {
    if (document.getElementById('dsSummarizeModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="dsSummarizeModal" style="display:none;position:fixed;inset:0;z-index:99999;background:#F8FAFC;flex-direction:column;width:100vw;height:100vh;overflow:hidden;font-family:'Segoe UI',system-ui,Arial,sans-serif;"><div style="background:#0B2545;color:#ffffff;padding:5px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0;border-bottom:1px solid #1e3a5f;"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;"><span style="font-weight:800;font-size:12px;">Σ Dep. Stock Summarize</span><label style="display:flex;align-items:center;gap:5px;font-size:10px;font-weight:700;color:#bae6fd;">PC:<select id="dsSumPcSel" onchange="onDsSumFilterChange()" style="padding:1px 6px;background:#fff;color:#0f172a;border-radius:3px;font-weight:800;cursor:pointer;font-size:10px;"><option value="2026" selected>2026</option><option value="2027">2027</option><option value="ALL">ALL</option></select></label><label style="display:flex;align-items:center;gap:5px;font-size:10px;font-weight:700;color:#bae6fd;">UNIT:<select id="dsSumUnitSel" onchange="onDsSumFilterChange()" style="padding:1px 6px;background:#fff;color:#0f172a;border-radius:3px;font-weight:800;cursor:pointer;font-size:10px;"><option value="BIO" selected>BOX</option><option value="PACK">PACK</option></select></label></div><div style="display:flex;align-items:center;gap:6px;"><button type="button" onclick="exportDepStockSummaryCsv()" style="padding:3px 10px;background:#ffffff;color:#1e293b;border:1px solid #cbd5e1;border-radius:3px;font-size:10px;font-weight:700;cursor:pointer;">Excel</button><button type="button" onclick="closeDepStockSummarizeModal()" style="padding:3px 10px;background:#d96b6b;color:#fff;border:none;border-radius:3px;font-size:10px;font-weight:700;cursor:pointer;">Close</button></div></div><div id="dsSummarizeBodyWrap" style="flex:1;min-height:0;overflow:auto;padding:4px 6px;background:#f8fafc;display:flex;flex-direction:column;"></div></div>`);
  }
  function ensureInlineMutationPopup() {
    if (document.getElementById('dsInlineMutPopup')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="dsInlineMutPopup" onclick="closeDsInlineMutPopup()" style="display:none;position:fixed;inset:0;z-index:100020;background:rgba(2,6,23,0.45);align-items:center;justify-content:center;padding:12px;font-family:'Segoe UI',system-ui,Arial,sans-serif;"><div onclick="event.stopPropagation()" style="width:100%;max-width:340px;background:#fff;border:1px solid #94a3b8;border-radius:8px;box-shadow:0 18px 40px rgba(15,23,42,.3);overflow:hidden;"><div style="background:#0047AB;color:#fff;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;"><span id="dsImpTitle" style="font-weight:800;font-size:12px;">+ Mutasi Stock</span><button type="button" onclick="closeDsInlineMutPopup()" style="background:rgba(255,255,255,.18);border:none;color:#fff;width:22px;height:22px;border-radius:4px;cursor:pointer;font-weight:700;">✕</button></div><div style="padding:12px;display:flex;flex-direction:column;gap:8px;font-size:11px;color:#1e293b;"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #e2e8f0;padding-bottom:4px;"><span id="dsImpBrandLbl" style="font-weight:800;color:#0B2545;font-size:11.5px;"></span><select id="dsImpPcSel" onchange="onDsImpPcChange()" style="display:none;padding:2px 6px;border:1px solid #94a3b8;border-radius:4px;font-weight:800;font-size:10px;color:#0B2545;background:#f8fafc;cursor:pointer;"><option value="2026">PC 2026</option><option value="2027">PC 2027</option></select></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><label style="display:flex;flex-direction:column;gap:3px;font-weight:700;font-size:10px;color:#475569;">From Wh (Asal)<select id="dsImpFromWh" onchange="onDsImpFromChange()" style="padding:4px 6px;border:1px solid #94a3b8;border-radius:4px;font-weight:700;color:#0f172a;background:#fff;cursor:pointer;"><option value="BJM">Banjarmasin_WH</option><option value="BTL">Batulicin_WH</option><option value="HLS">Hulu Sungai_WH</option></select></label><label style="display:flex;flex-direction:column;gap:3px;font-weight:700;font-size:10px;color:#475569;">To Wh (Tujuan)<select id="dsImpToWh" onchange="onDsImpToChange()" style="padding:4px 6px;border:1px solid #94a3b8;border-radius:4px;font-weight:700;color:#0f172a;background:#fff;cursor:pointer;"><option value="BJM">Banjarmasin_WH</option><option value="BTL">Batulicin_WH</option><option value="HLS">Hulu Sungai_WH</option></select></label></div><label style="display:flex;flex-direction:column;gap:3px;font-weight:700;font-size:10px;color:#475569;"><span id="dsImpQtyLabel">Qty Mutasi</span><input id="dsImpQty" type="number" min="0" step="any" oninput="validateDsImpQty()" style="padding:5px 8px;border:1px solid #0047AB;border-radius:4px;font-weight:800;font-size:12px;text-align:right;color:#0f172a;"/></label><div id="dsImpMaxInfo" style="font-size:10px;font-weight:600;color:#0f766e;"></div><div id="dsImpErr" style="display:none;font-size:10px;font-weight:700;color:#dc2626;background:#fef2f2;border:1px solid #fecaca;padding:4px 6px;border-radius:4px;"></div><div id="dsImpRecBox" style="display:none;font-size:9.5px;line-height:1.35;color:#78350f;background:#fffbeb;border:1px solid #fcd34d;padding:5px 7px;border-radius:4px;"></div><div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:6px;border-top:1px solid #e2e8f0;"><button type="button" id="dsImpDelBtn" onclick="deleteDsInlineMutation()" style="display:none;padding:4px 10px;background:#dc2626;color:#fff;border:none;border-radius:4px;font-size:10.5px;font-weight:700;cursor:pointer;">Delete</button><div style="display:flex;gap:6px;margin-left:auto;"><button type="button" onclick="closeDsInlineMutPopup()" style="padding:4px 10px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:4px;font-size:10.5px;font-weight:700;cursor:pointer;">Cancel</button><button type="button" id="dsImpSaveBtn" onclick="saveDsInlineMutation()" style="padding:4px 12px;background:#0047AB;color:#fff;border:none;border-radius:4px;font-size:10.5px;font-weight:700;cursor:pointer;">Save</button></div></div></div></div></div>`);
  }

  function getWhStockForBrandAndPc(bk, pc, unit) {
    const isPack = unit === 'PACK', stk = { BJM:0, BTL:0, HLS:0 };
    (dsState.allAccessibleEnriched.length ? dsState.allAccessibleEnriched : dsState.rawRecords).forEach(r => { if (normalizeBrandKey(r['Brand']) !== bk) return; const wb = whBucket(r['Wh']); if (!wb || wb === 'KA') return; stk[wb] += pc === '2026' ? (isPack ? (+r['Stock Pack PC 2026'] || 0) : (+r['Bio PC 2026'] || 0)) : (isPack ? (+r['Stock Pack PC 2027'] || 0) : (+r['Bio PC 2027'] || 0)); });
    return stk;
  }
  function buildBrandMatrixData() {
    const pc = dsState.sumPc || '2026', unit = dsState.sumUnit || 'BIO', isPack = unit === 'PACK', map = {};
    const getVal = r => pc === '2026' ? (isPack ? (+r['Stock Pack PC 2026'] || 0) : (+r['Bio PC 2026'] || 0)) : pc === '2027' ? (isPack ? (+r['Stock Pack PC 2027'] || 0) : (+r['Bio PC 2027'] || 0)) : (isPack ? (+r['Total Stock Pack'] || 0) : (+r['Total Bio'] || 0));
    const getRate = (wk, bk) => { const rr = dsState.runRateMap[`${wk}||${bk}`] || {}; return isPack ? (+rr.avgPackPerWd || 0) : (+rr.avgBioPerWd || 0); };
    const ensure = brand => { const bk = normalizeBrandKey(brand); if (!map[bk]) { const pm = dsState.productMetaByBrand[bk] || {}; map[bk] = { bk, brand, prodStatus:pm.prodStatus || '-', brandStatus:pm.brandStatus || '-', brandFocus:pm.brandFocus || '-', stk:{ BJM:0, BTL:0, HLS:0, KA:0 }, rate:{ BJM:0, BTL:0, HLS:0 }, allocIn:{ BJM:0, BTL:0, HLS:0 }, allocOut:{ BJM:0, BTL:0, HLS:0 }, ratio:500 }; } return map[bk]; };
    (dsState.allAccessibleEnriched.length ? dsState.allAccessibleEnriched : dsState.rawRecords).forEach(r => { const wb = whBucket(r['Wh']); if (!wb) return; const g = ensure(r['Brand']); g.stk[wb] += getVal(r); if (wb !== 'KA') g.rate[wb] = getRate(normalizeWhKey(r['Wh']), g.bk); if (r._packPerBioRatio > 0) g.ratio = r._packPerBioRatio; });
    (dsState.mutationPlans || []).forEach(p => { if (pc !== 'ALL' && p.pc && p.pc !== pc) return; const bk = normalizeBrandKey(p.brand); if (!map[bk]) return; const g = map[bk], qty = isPack ? ((+p.pack > 0 ? +p.pack : (+p.bio || 0) * (g.ratio || 500))) : (+p.bio || (+p.pack || 0) / (g.ratio || 500)), fb = whBucket(p.fromWh), tb = whBucket(p.toWh); if (fb && fb !== 'KA') g.allocOut[fb] += qty; if (tb && tb !== 'KA') g.allocIn[tb] += qty; });
    const rows = Object.values(map).map(g => {
      const actTot = g.stk.BJM + g.stk.BTL + g.stk.HLS, allTot = actTot + g.stk.KA, rateTot = g.rate.BJM + g.rate.BTL + g.rate.HLS, allocTot = g.allocIn.BJM + g.allocIn.BTL + g.allocIn.HLS;
      const rem = { BJM:g.stk.BJM+g.allocIn.BJM-g.allocOut.BJM, BTL:g.stk.BTL+g.allocIn.BTL-g.allocOut.BTL, HLS:g.stk.HLS+g.allocIn.HLS-g.allocOut.HLS }, remTot = rem.BJM + rem.BTL + rem.HLS;
      return { ...g, actTot, allTot, rateTot, allocTot, rem, remTot, cov:{ BJM:g.rate.BJM>0?Math.max(0,rem.BJM)/g.rate.BJM:0, BTL:g.rate.BTL>0?Math.max(0,rem.BTL)/g.rate.BTL:0, HLS:g.rate.HLS>0?Math.max(0,rem.HLS)/g.rate.HLS:0, TOT:rateTot>0?Math.max(0,remTot)/rateTot:0 } };
    }).sort((a, b) => (b.rateTot - a.rateTot) || (b.allTot - a.allTot) || a.brand.localeCompare(b.brand));
    const gt = { BJM:0, BTL:0, HLS:0, actTot:0, KA:0, allTot:0, rBJM:0, rBTL:0, rHLS:0, rTot:0, aBJM:0, aBTL:0, aHLS:0, aTot:0, remBJM:0, remBTL:0, remHLS:0, remTot:0 };
    rows.forEach(r => { gt.BJM+=r.stk.BJM; gt.BTL+=r.stk.BTL; gt.HLS+=r.stk.HLS; gt.actTot+=r.actTot; gt.KA+=r.stk.KA; gt.allTot+=r.allTot; gt.rBJM+=r.rate.BJM; gt.rBTL+=r.rate.BTL; gt.rHLS+=r.rate.HLS; gt.rTot+=r.rateTot; gt.aBJM+=r.allocIn.BJM; gt.aBTL+=r.allocIn.BTL; gt.aHLS+=r.allocIn.HLS; gt.aTot+=r.allocTot; gt.remBJM+=r.rem.BJM; gt.remBTL+=r.rem.BTL; gt.remHLS+=r.rem.HLS; gt.remTot+=r.remTot; });
    gt.cov = { BJM:gt.rBJM>0?Math.max(0,gt.remBJM)/gt.rBJM:0, BTL:gt.rBTL>0?Math.max(0,gt.remBTL)/gt.rBTL:0, HLS:gt.rHLS>0?Math.max(0,gt.remHLS)/gt.rHLS:0, TOT:gt.rTot>0?Math.max(0,gt.remTot)/gt.rTot:0 };
    return { rows, gt, pc, unit };
  }

  function renderDsSummarizeMatrix() {
    const wrap = document.getElementById('dsSummarizeBodyWrap'); if (!wrap) return;
    const { rows, gt, pc, unit } = buildBrandMatrixData(), pcLbl = pc === 'ALL' ? 'ALL' : pc, isPack = unit === 'PACK';
    const f = isPack ? fmtNum : fmtDec1, fRem = isPack ? fmtNum : v => (Number(v) || 0).toFixed(2), fAlloc = v => v > 0 ? (isPack ? fmtNum(v) : (Number.isInteger(v) ? String(v) : v.toFixed(1))) : '', fAvg = v => v > 0 ? (isPack ? fmtNum(v) : (Number(v) || 0).toFixed(2)) : '';
    const spTh = '<th style="width:6px;min-width:6px;background:#f8fafc;border:none;padding:0;"></th>', spTd = '<td style="width:6px;min-width:6px;background:#f8fafc;border:none;padding:0;"></td>';
    const cTd = 'padding:1px 3px;border:1px solid #cbd5e1;text-align:center;line-height:1.15;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:9.5px;', cTh = 'padding:2px 3px;border:1px solid #64748b;text-align:center;line-height:1.15;white-space:nowrap;font-size:9.5px;', numW = 'width:40px;min-width:36px;';
    const mutCell = (r, wb) => `<td style="${cTd}background:#fff;color:#0f172a;width:48px;min-width:44px;padding:1px 2px;"><div style="display:flex;align-items:center;justify-content:space-between;gap:2px;"><span style="flex:1;text-align:center;font-weight:${r.allocIn[wb]>0?'700':'400'};color:${r.allocIn[wb]>0?'#0047AB':'#94a3b8'};">${fAlloc(r.allocIn[wb]||0)}</span><button type="button" data-brand="${esc(r.brand)}" data-to="${wb}" onclick="openDsInlineMutPopup(this.dataset.brand,this.dataset.to)" title="Tambah / Edit Mutasi ke ${wb}" style="width:13px;height:13px;line-height:11px;font-size:9.5px;font-weight:900;background:#e0ecff;color:#0047AB;border:1px solid #93c5fd;border-radius:2px;cursor:pointer;padding:0;flex-shrink:0;">+</button></div></td>`;
    wrap.innerHTML = `<table style="width:100%;height:100%;border-collapse:collapse;background:#fff;font-family:'Segoe UI',system-ui,Arial,sans-serif;"><thead style="position:sticky;top:0;z-index:10;user-select:none;"><tr style="font-weight:800;color:#fff;height:21px;"><th colspan="4" style="${cTh}background:#0B2545;">Grand Total</th><th style="${cTh}${numW}background:#0B2545;">${fmtNum(gt.BJM)}</th><th style="${cTh}${numW}background:#0B2545;">${fmtNum(gt.BTL)}</th><th style="${cTh}${numW}background:#0B2545;">${fmtNum(gt.HLS)}</th><th style="${cTh}${numW}background:#0B2545;">${fmtNum(gt.actTot)}</th><th style="${cTh}${numW}background:#0B2545;">${fmtNum(gt.KA)}</th><th style="${cTh}${numW}background:#0B2545;">${fmtNum(gt.allTot)}</th>${spTh}<th style="${cTh}${numW}background:#0047AB;color:#fff;">${fmtNum(gt.aBJM)}</th><th style="${cTh}${numW}background:#0047AB;color:#fff;">${fmtNum(gt.aBTL)}</th><th style="${cTh}${numW}background:#0047AB;color:#fff;">${fmtNum(gt.aHLS)}</th><th style="${cTh}${numW}background:#0047AB;color:#fff;">${fmtNum(gt.aTot)}</th>${spTh}<th style="${cTh}${numW}background:#7030A0;">${fmtNum(gt.remBJM)}</th><th style="${cTh}${numW}background:#7030A0;">${fmtNum(gt.remBTL)}</th><th style="${cTh}${numW}background:#7030A0;">${fmtNum(gt.remHLS)}</th>${spTh}<th style="${cTh}${numW}background:#215921;">${Math.round(gt.cov.BJM)}</th><th style="${cTh}${numW}background:#215921;">${Math.round(gt.cov.BTL)}</th><th style="${cTh}${numW}background:#215921;">${Math.round(gt.cov.HLS)}</th><th style="${cTh}${numW}background:#215921;">${Math.round(gt.cov.TOT)}</th>${spTh}<th style="${cTh}${numW}background:#0F766E;">${fAvg(gt.rBJM)}</th><th style="${cTh}${numW}background:#0F766E;">${fAvg(gt.rBTL)}</th><th style="${cTh}${numW}background:#0F766E;">${fAvg(gt.rHLS)}</th><th style="${cTh}${numW}background:#0F766E;">${fAvg(gt.rTot)}</th></tr><tr style="font-weight:800;color:#fff;height:18px;"><th rowspan="2" style="${cTh}background:#0B2545;width:1%;">Prod. St</th><th rowspan="2" style="${cTh}background:#0B2545;width:1%;">Brand St</th><th rowspan="2" style="${cTh}background:#0B2545;width:1%;">Focus</th><th rowspan="2" style="${cTh}background:#0B2545;width:1%;padding-left:6px;padding-right:6px;">Brand</th><th colspan="3" style="${cTh}background:#0B2545;">ACT STOCK ${pcLbl}</th><th colspan="3" style="${cTh}background:#0B2545;">TOTAL STOCK ${pcLbl}</th>${spTh}<th colspan="4" style="${cTh}background:#0047AB;color:#fff;">MUTATION STOCK PC ${pcLbl}</th>${spTh}<th colspan="3" style="${cTh}background:#7030A0;">REMAINING + ALLOCATION</th>${spTh}<th colspan="4" style="${cTh}background:#215921;">STOCK COVER DAY</th>${spTh}<th colspan="4" style="${cTh}background:#0F766E;">AVG VOL / DAY (L3M)</th></tr><tr style="font-weight:700;color:#fff;height:17px;"><th style="${cTh}background:#0B2545;">BJM</th><th style="${cTh}background:#0B2545;">BTL</th><th style="${cTh}background:#0B2545;">HLS</th><th style="${cTh}background:#0B2545;">TOTAL GT</th><th style="${cTh}background:#0B2545;">KA</th><th style="${cTh}background:#0B2545;">TOTAL KA</th>${spTh}<th style="${cTh}background:#0047AB;color:#fff;">BJM</th><th style="${cTh}background:#0047AB;color:#fff;">BTL</th><th style="${cTh}background:#0047AB;color:#fff;">HLS</th><th style="${cTh}background:#0047AB;color:#fff;">TOTAL</th>${spTh}<th style="${cTh}background:#7030A0;">BJM</th><th style="${cTh}background:#7030A0;">BTL</th><th style="${cTh}background:#7030A0;">HLS</th>${spTh}<th style="${cTh}background:#215921;">BJM</th><th style="${cTh}background:#215921;">BTL</th><th style="${cTh}background:#215921;">HLS</th><th style="${cTh}background:#215921;">TOTAL</th>${spTh}<th style="${cTh}background:#0F766E;">BJM</th><th style="${cTh}background:#0F766E;">BTL</th><th style="${cTh}background:#0F766E;">HLS</th><th style="${cTh}background:#0F766E;">TOTAL</th></tr></thead><tbody>${rows.map(r => `<tr style="font-weight:600;"><td style="${cTd}background:#fff;width:1%;">${formatVirtualPillHtml(r.prodStatus,'prodStatus')}</td><td style="${cTd}background:#fff;width:1%;">${formatVirtualPillHtml(r.brandStatus,'brandStatus')}</td><td style="${cTd}background:#fff;width:1%;">${formatVirtualPillHtml(r.brandFocus,'brandFocus')}</td><td style="${cTd}text-align:left;padding:1px 6px;width:1%;font-weight:700;background:#fff;color:#0f172a;">${esc(r.brand)}</td><td style="${cTd}background:#fff;color:#0f172a;">${f(r.stk.BJM)}</td><td style="${cTd}background:#fff;color:#0f172a;">${f(r.stk.BTL)}</td><td style="${cTd}background:#fff;color:#0f172a;">${f(r.stk.HLS)}</td><td style="${cTd}font-weight:700;${totalSoftStyle(r.actTot)}">${f(r.actTot)}</td><td style="${cTd}background:#fff;color:#0f172a;">${r.stk.KA>0?f(r.stk.KA):''}</td><td style="${cTd}font-weight:700;${totalSoftStyle(r.allTot)}">${f(r.allTot)}</td>${spTd}${mutCell(r,'BJM')}${mutCell(r,'BTL')}${mutCell(r,'HLS')}<td style="${cTd}font-weight:700;${r.allocTot>0?'background:#DBEAFE;color:#1E3A8A;':'background:#F1F5F9;color:#94A3B8;'}">${fAlloc(r.allocTot)}</td>${spTd}<td style="${cTd}background:#fff;color:#0f172a;">${fRem(r.rem.BJM)}</td><td style="${cTd}background:#fff;color:#0f172a;">${fRem(r.rem.BTL)}</td><td style="${cTd}background:#fff;color:#0f172a;">${fRem(r.rem.HLS)}</td>${spTd}<td style="${cTd}${coverCellStyle(r.cov.BJM,r.rem.BJM)}">${r.rate.BJM>0?fmtDec1(r.cov.BJM):''}</td><td style="${cTd}${coverCellStyle(r.cov.BTL,r.rem.BTL)}">${r.rate.BTL>0?fmtDec1(r.cov.BTL):''}</td><td style="${cTd}${coverCellStyle(r.cov.HLS,r.rem.HLS)}">${r.rate.HLS>0?fmtDec1(r.cov.HLS):''}</td><td style="${cTd}font-weight:700;${coverCellStyle(r.cov.TOT,r.remTot)}">${r.rateTot>0?fmtDec1(r.cov.TOT):''}</td>${spTd}<td style="${cTd}background:#fff;color:#0f172a;">${fAvg(r.rate.BJM)}</td><td style="${cTd}background:#fff;color:#0f172a;">${fAvg(r.rate.BTL)}</td><td style="${cTd}background:#fff;color:#0f172a;">${fAvg(r.rate.HLS)}</td><td style="${cTd}font-weight:700;background:#CCFBF1;color:#115E59;">${fAvg(r.rateTot)}</td></tr>`).join('')}</tbody></table>`;
  }

  function syncPopupFieldsForTarget() {
    const ctx = dsState.activePopupCtx; if (!ctx) return;
    const pcVal = ctx.pc, isPack = ctx.unit === 'PACK', ex = dsState.mutationPlans.find(p => normalizeBrandKey(p.brand) === ctx.bk && p.pc === pcVal && whBucket(p.toWh) === ctx.toCode);
    ctx.hasExisting = Boolean(ex); ctx.stk = getWhStockForBrandAndPc(ctx.bk, pcVal, ctx.unit);
    const fromCandidates = WH_BUCKETS.filter(w => w !== ctx.toCode), defFrom = ex ? whBucket(ex.fromWh) : (fromCandidates.includes('BJM') ? 'BJM' : fromCandidates[0]);
    document.getElementById('dsImpTitle').textContent = `${ex ? 'Edit' : '+ Add'} Mutasi Stock (PC ${pcVal})`;
    document.getElementById('dsImpFromWh').value = defFrom; document.getElementById('dsImpToWh').value = ctx.toCode;
    document.getElementById('dsImpQty').step = isPack ? '1' : '0.01';
    document.getElementById('dsImpQty').value = ex ? (isPack ? Math.round(ex.pack || ex.bio * ctx.ratio) : Number(ex.bio).toFixed(2)) : '';
    document.getElementById('dsImpDelBtn').style.display = ex ? 'inline-block' : 'none';
    const recBox = document.getElementById('dsImpRecBox');
    if (recBox) { const recs = (dsState.intelligence?.mutations || []).filter(m => normalizeBrandKey(m.brand) === ctx.bk); if (recs.length) { recBox.style.display = 'block'; recBox.innerHTML = `<div style="font-weight:800;margin-bottom:2px;">💡 Recommendation Mutation:</div>` + recs.map(m => `<div>• ${esc(m.fromWh)} → <b>${esc(m.toWh)}</b>: <b>${isPack ? `${fmtNum(m.transferPack)} Pack` : `${fmtBio(m.transferBio)} Box`}</b> <span style="color:#92400e;">(${esc(m.toCover)})</span></div>`).join(''); } else { recBox.style.display = 'none'; recBox.innerHTML = ''; } }
    window.onDsImpFromChange();
  }
  window.openDsInlineMutPopup = (brand, toCode) => { ensureInlineMutationPopup(); const { rows, pc, unit } = buildBrandMatrixData(), row = rows.find(x => normalizeBrandKey(x.brand) === normalizeBrandKey(brand)); if (!row) return; const targetPc = pc === 'ALL' ? '2026' : pc; dsState.activePopupCtx = { brand:row.brand, bk:row.bk, toCode, pc:targetPc, unit, ratio:row.ratio || 500, stk:getWhStockForBrandAndPc(row.bk, targetPc, unit), hasExisting:false }; document.getElementById('dsImpBrandLbl').textContent = row.brand; const pcSel = document.getElementById('dsImpPcSel'); pcSel.style.display = pc === 'ALL' ? 'inline-block' : 'none'; pcSel.value = targetPc; document.getElementById('dsImpQtyLabel').textContent = `Qty Mutasi (${unitLabel(unit)})`; syncPopupFieldsForTarget(); document.getElementById('dsInlineMutPopup').style.display = 'flex'; setTimeout(() => document.getElementById('dsImpQty')?.focus(), 40); };
  window.closeDsInlineMutPopup = () => { const m = document.getElementById('dsInlineMutPopup'); if (m) m.style.display = 'none'; dsState.activePopupCtx = null; };
  window.onDsImpPcChange = () => { if (!dsState.activePopupCtx) return; dsState.activePopupCtx.pc = document.getElementById('dsImpPcSel')?.value || '2026'; syncPopupFieldsForTarget(); };
  window.onDsImpToChange = () => { const ctx = dsState.activePopupCtx; if (!ctx) return; ctx.toCode = document.getElementById('dsImpToWh')?.value || 'BTL'; const fSel = document.getElementById('dsImpFromWh'); if (fSel && fSel.value === ctx.toCode) fSel.value = ctx.toCode === 'BJM' ? 'BTL' : 'BJM'; syncPopupFieldsForTarget(); };
  window.onDsImpFromChange = () => { const ctx = dsState.activePopupCtx; if (!ctx) return; const fw = document.getElementById('dsImpFromWh')?.value || '', max = ctx.stk[fw] || 0; document.getElementById('dsImpMaxInfo').textContent = `Maks. dari ${WH_CODE_TO_LABEL[fw] || fw}: ${ctx.unit === 'PACK' ? fmtNum(max) : fmtBio(max)} ${unitLabel(ctx.unit)}`; window.validateDsImpQty(); };
  window.validateDsImpQty = () => { const ctx = dsState.activePopupCtx; if (!ctx) return false; const fw = document.getElementById('dsImpFromWh')?.value || '', tw = document.getElementById('dsImpToWh')?.value || '', max = ctx.stk[fw] || 0, val = Number(document.getElementById('dsImpQty')?.value || 0), err = document.getElementById('dsImpErr'), btn = document.getElementById('dsImpSaveBtn'), msg = fw === tw ? 'From Wh dan To Wh tidak boleh sama.' : val < 0 ? 'Qty tidak boleh negatif.' : val > max + 1e-6 ? `Melebihi stok ${WH_CODE_TO_LABEL[fw] || fw}! Maksimal ${ctx.unit === 'PACK' ? fmtNum(max) : fmtBio(max)} ${unitLabel(ctx.unit)}.` : ''; err.style.display = msg ? 'block' : 'none'; err.textContent = msg; const ok = !msg && val > 0; btn.disabled = !ok; btn.style.background = ok ? '#0047AB' : '#cbd5e1'; btn.style.cursor = ok ? 'pointer' : 'not-allowed'; return ok; };
  window.saveDsInlineMutation = async () => { const ctx = dsState.activePopupCtx; if (!ctx || !window.validateDsImpQty()) return; const fw = document.getElementById('dsImpFromWh').value, tw = document.getElementById('dsImpToWh').value, rawQ = Number(document.getElementById('dsImpQty').value || 0), bio = ctx.unit === 'PACK' ? (rawQ / (ctx.ratio || 500)) : rawQ, pack = ctx.unit === 'PACK' ? Math.round(rawQ) : Math.round(rawQ * (ctx.ratio || 500)), btn = document.getElementById('dsImpSaveBtn'), prev = [...dsState.mutationPlans]; btn.disabled = true; btn.textContent = 'Saving...'; dsState.mutationPlans = dsState.mutationPlans.filter(p => !(normalizeBrandKey(p.brand) === ctx.bk && p.pc === ctx.pc && whBucket(p.toWh) === tw)); dsState.mutationPlans.push({ pc:ctx.pc, brand:ctx.brand, fromWh:WH_CODE_TO_LABEL[fw], toWh:WH_CODE_TO_LABEL[tw], bio:Number(bio.toFixed(4)), pack }); try { await saveMutationPlansToCloudflare(ctx.pc); window.closeDsInlineMutPopup(); refreshTableInstant(); typeof showToast === 'function' && showToast(`Mutasi ${ctx.brand} [PC ${ctx.pc}] (${fw} → ${tw}) tersimpan!`, 'success'); } catch (e) { dsState.mutationPlans = prev; typeof showToast === 'function' && showToast('Gagal menyimpan: ' + e.message, 'error'); } finally { btn.textContent = 'Save'; btn.disabled = false; } };
  window.deleteDsInlineMutation = async () => { const ctx = dsState.activePopupCtx; if (!ctx) return; const tw = document.getElementById('dsImpToWh')?.value || ctx.toCode, prev = [...dsState.mutationPlans]; dsState.mutationPlans = dsState.mutationPlans.filter(p => !(normalizeBrandKey(p.brand) === ctx.bk && p.pc === ctx.pc && whBucket(p.toWh) === tw)); try { await saveMutationPlansToCloudflare(ctx.pc); window.closeDsInlineMutPopup(); refreshTableInstant(); typeof showToast === 'function' && showToast(`Mutasi ${ctx.brand} [PC ${ctx.pc}] ke ${tw} dihapus.`, 'info'); } catch (e) { dsState.mutationPlans = prev; typeof showToast === 'function' && showToast('Gagal menghapus: ' + e.message, 'error'); } };
  window.onDsSumFilterChange = () => { dsState.sumPc = document.getElementById('dsSumPcSel')?.value || '2026'; dsState.sumUnit = document.getElementById('dsSumUnitSel')?.value || 'BIO'; renderDsSummarizeMatrix(); };
  window.openDepStockSummarizeModal = () => { if (!dsState.hasQueried || !dsState.filteredRecords.length) return; ensureSummarizeModal(); const pcS = document.getElementById('dsSumPcSel'), uS = document.getElementById('dsSumUnitSel'); if (pcS) pcS.value = dsState.sumPc || '2026'; if (uS) uS.value = dsState.sumUnit === 'PACK' ? 'PACK' : 'BIO'; renderDsSummarizeMatrix(); const m = document.getElementById('dsSummarizeModal'); if (m) { m.classList.remove('hidden'); m.style.display = 'flex'; } };
  window.closeDepStockSummarizeModal = () => { window.closeDsInlineMutPopup(); const m = document.getElementById('dsSummarizeModal'); if (m) { m.classList.add('hidden'); m.style.display = 'none'; } };
  window.exportDepStockSummaryCsv = () => { const { rows, pc, unit } = buildBrandMatrixData(), isP = unit === 'PACK', fx = v => isP ? Math.round(v) : (Number(v) || 0).toFixed(2), lines = [`Prod. Status,Brand Status,Brand Focus,Brand,ACT BJM,ACT BTL,ACT HLS,TOTAL GT,KA,TOTAL KA,MUT BJM,MUT BTL,MUT HLS,MUT TOTAL,REM+ALLOC BJM,REM+ALLOC BTL,REM+ALLOC HLS,COV BJM,COV BTL,COV HLS,COV TOT,AVG VOL/DAY (L3M) BJM,AVG VOL/DAY (L3M) BTL,AVG VOL/DAY (L3M) HLS,AVG VOL/DAY (L3M) TOT`, ...rows.map(r => [`"${r.prodStatus}"`,`"${r.brandStatus}"`,`"${r.brandFocus}"`,`"${r.brand}"`,fx(r.stk.BJM),fx(r.stk.BTL),fx(r.stk.HLS),fx(r.actTot),fx(r.stk.KA),fx(r.allTot),fx(r.allocIn.BJM),fx(r.allocIn.BTL),fx(r.allocIn.HLS),fx(r.allocTot),fx(r.rem.BJM),fx(r.rem.BTL),fx(r.rem.HLS),r.cov.BJM.toFixed(1),r.cov.BTL.toFixed(1),r.cov.HLS.toFixed(1),r.cov.TOT.toFixed(1),fx(r.rate.BJM),fx(r.rate.BTL),fx(r.rate.HLS),fx(r.rateTot)].join(','))]; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' })); a.download = `Dep_Stock_Summarize_PC${pc}_${unitLabel(unit)}_${new Date().toISOString().slice(0,10)}.csv`; a.click(); };

  function injectDepStockSection() {
    if (document.getElementById('tab-depstock')) return;
    const mainEl = document.querySelector('#appShell main') || document.body, sec = document.createElement('section');
    sec.id = 'tab-depstock'; sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]';
    sec.innerHTML = `<input type="file" id="dsUploadFileInput" accept=".xlsx,.xls,.csv" onchange="onDepStockFileSelected(event)" class="hidden"/><div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0"><div class="flex flex-wrap items-center gap-2"><span class="text-[11px] font-extrabold text-[#2B547E]">▸ Dep. Stock Status</span><span id="dsShowingLabel" class="text-[10px] font-semibold text-slate-600">(0 / 0 rows loaded)</span><span id="dsSyncBadge" class="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-slate-100 text-slate-600 border-slate-300">● Ready</span></div><div class="flex items-center gap-1.5"><button type="button" id="dsInquiryBtn" onclick="runDepStockInquiry()" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs"><span id="dsInquiryLabel">Refresh</span></button><button type="button" id="dsSummarizeBtn" disabled onclick="openDepStockSummarizeModal()" class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed"><span>Σ</span><span>Summarize</span></button><button type="button" id="dsUploadBtn" onclick="triggerDepStockUpload()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Upload</button><button type="button" id="dsExcelBtn" disabled onclick="exportDepStockCsv()" class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed">Excel</button><button type="button" onclick="resetDepStockViewState();switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button></div></div><div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-2.5 gap-y-1 text-[10px] shrink-0">${buildMultiSelectHtml('wh','Wh',true)}${buildMultiSelectHtml('brand','Brand',false)}${buildMultiSelectHtml('pc','Pita Cukai',true)}${buildMultiSelectHtml('mutation','Mut. Plan',true)}${buildMultiSelectHtml('prodStatus','Prod. Status',false)}${buildMultiSelectHtml('brandStatus','Brand Status',false)}${buildMultiSelectHtml('brandFocus','Brand Focus',false)}</div><div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] shrink-0"><span id="dsRunRateBasisInfo" class="text-[9.5px] font-semibold text-blue-700">※ Basis Avg/WD: L3M Sales Detail (R2)</span><div id="dsSummaryPill" class="px-2.5 py-0.5 bg-white border border-slate-300 rounded-xs font-mono font-bold text-[10px] text-slate-700 shrink-0">Stock Date: - • Total Pack: 0 • Total Box: 0,00</div></div><div style="position:relative;flex:1;min-height:220px;" class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs"><div id="dsLoadingOverlay" style="display:none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-3 px-4"><img src="assets/inquiry.gif" alt="Waiting..." class="w-32 h-32 object-contain"/><span class="text-[12px] font-extrabold text-[#2B547E]">waiting progress ...</span></div><div id="dsEmptyStateOverlay" style="display:flex;" class="absolute inset-0 z-20 bg-white flex-col items-center justify-center gap-3 px-4"><img src="assets/inquiry.gif" alt="Inquiry" class="w-32 h-32 object-contain"/><span class="text-[12px] font-extrabold text-[#2B547E]">Click Refresh Data Button</span></div><div id="dsTableScrollWrap" onscroll="onDsVirtualTableScroll()" class="w-full h-full overflow-x-auto overflow-y-auto"><table class="w-full table-fixed border-collapse text-[9.5px]"><thead id="dsTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead><tbody id="dsTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody></table></div></div>`;
    mainEl.appendChild(sec); renderDepStockTableHeader();
  }

  function renderDepStockTableHeader() { const th = document.getElementById('dsTableHead'); if (th) th.innerHTML = `<tr>${getActiveColumns().map(c => `<th style="width:${c.width};min-width:${c.width};text-align:center;font-size:9.5px;" class="px-1 py-1.5 border-r border-slate-300 whitespace-normal leading-tight ${c.pill==='prodStatus'?'bg-amber-100/80 text-amber-900':c.pill==='brandStatus'?'bg-emerald-100/80 text-emerald-900':c.pill==='brandFocus'?'bg-sky-100/80 text-sky-900':''}">${c.label}</th>`).join('')}</tr>`; }
  function renderVirtualTableWindow(reset = false) {
    const tb = document.getElementById('dsTableBody'), sw = document.getElementById('dsTableScrollWrap'); if (!tb || !sw) return;
    const cols = getActiveColumns(), tot = dsState.filteredRecords.length;
    setOverlay('dsEmptyStateOverlay', !dsState.hasQueried);
    if (!tot) {
      dsState.lastVRange = { start:-1, end:-1, total:0 };
      tb.innerHTML = dsState.hasQueried ? `<tr><td colspan="${cols.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data stok sesuai filter yang dipilih.</td></tr>` : '';
      return;
    }
    const s = Math.max(0, Math.floor((sw.scrollTop || 0) / ROW_HEIGHT_PX) - 12), e = Math.min(tot, Math.ceil(((sw.scrollTop || 0) + (sw.clientHeight || 420)) / ROW_HEIGHT_PX) + 12);
    if (!reset && dsState.lastVRange.start === s && dsState.lastVRange.end === e && dsState.lastVRange.total === tot) return;
    dsState.lastVRange = { start:s, end:e, total:tot };
    let html = s > 0 ? `<tr style="height:${s * ROW_HEIGHT_PX}px;"><td colspan="${cols.length}" style="padding:0;border:none;"></td></tr>` : '';
    for (let i = s; i < e; i++) { const r = dsState.filteredRecords[i], bg = (r._riskStatus === 'CRITICAL' || r._riskStatus === 'EMPTY') ? 'bg-rose-50/55' : (r._riskStatus === 'OVERSTOCK' ? 'bg-indigo-50/40' : (i % 2 ? 'bg-slate-50/70' : 'bg-white')); html += `<tr style="height:${ROW_HEIGHT_PX}px;" class="${bg} hover:bg-blue-50/70">${cols.map(c => `<td style="width:${c.width};min-width:${c.width};text-align:${c.align};height:${ROW_HEIGHT_PX}px;font-size:9.5px;line-height:1.15;" class="px-1 py-0.5 border-r border-slate-200 ${c.wrap?'whitespace-normal break-words':'truncate whitespace-nowrap'} ${c.key.startsWith('Total')?'font-bold text-slate-900':''}">${formatCellDisplay(c, r)}</td>`).join('')}</tr>`; }
    if (e < tot) html += `<tr style="height:${(tot - e) * ROW_HEIGHT_PX}px;"><td colspan="${cols.length}" style="padding:0;border:none;"></td></tr>`;
    tb.innerHTML = html;
  }
  window.onDsVirtualTableScroll = () => { if (!dsState.vScrollRaf) dsState.vScrollRaf = requestAnimationFrame(() => { dsState.vScrollRaf = null; renderVirtualTableWindow(false); }); };

  function updateSummaryBadge() {
    const se = document.getElementById('dsShowingLabel'), pe = document.getElementById('dsSummaryPill'), rows = dsState.filteredRecords;
    if (se) se.textContent = `(${rows.length.toLocaleString('id-ID')} / ${dsState.rawRecords.length.toLocaleString('id-ID')} rows loaded)`;
    const sp = dsState.multiFilters.pc, o26 = sp.has('2026') && !sp.has('2027'), o27 = sp.has('2027') && !sp.has('2026');
    let sP = 0, sB = 0, lDate = '-';
    rows.forEach(r => { const d = formatDateDisplay(r['Stock Date']); if (d !== '-' && lDate === '-') lDate = d; sP += o26 ? (+r['Stock Pack PC 2026'] || 0) : (o27 ? (+r['Stock Pack PC 2027'] || 0) : (+r['Total Stock Pack'] || 0)); sB += o26 ? (+r['Bio PC 2026'] || 0) : (o27 ? (+r['Bio PC 2027'] || 0) : (+r['Total Bio'] || 0)); });
    if (pe) pe.textContent = `Stock Date: ${lDate} • [${o26?'PC 2026':o27?'PC 2027':'ALL PC'}] Total Pack: ${fmtNum(sP)} • Total Box: ${fmtBio(sB)}`;
  }

  async function loadProductMetaFromServer(force = false) {
    if (!force && Object.keys(dsState.productMetaByCode).length) return dsState.productMetaByCode;
    const byCode = {}, byBrand = {}, psS = new Set(), bsS = new Set(), bfS = new Set();
    try {
      const r = await fetch(`${PRODUCT_API_URL}?_t=${Date.now()}`, { cache:'no-store' });
      if (r.ok) {
        const raw = await r.json(), arr = Array.isArray(raw) ? raw : (raw?.rows || raw?.data || raw?.records || raw?.items || []);
        arr.forEach((p, idx) => {
          const code = String(getFieldLoose(p, ['Prod. Code','prod_code'], '')).trim().toUpperCase(), brand = String(getFieldLoose(p, ['Prod. Name','prod_name','Brand','brand'], '')).trim();
          const stick = Number(String(getFieldLoose(p, ['Stick','stick','sticks'], '0')).replace(/,/g, '').trim()) || 0, prodStatus = String(getFieldLoose(p, ['Prod. Status','prod_status','ProdStatus'], '-')).trim() || '-', brandStatus = String(getFieldLoose(p, ['Brand Status','brand_status','BrandStatus'], '-')).trim() || '-', brandFocus = String(getFieldLoose(p, ['Brand Focus','brand_focus','BrandFocus'], '-')).trim() || '-';
          const meta = { brand, stick, prodStatus, brandStatus, brandFocus, order:idx }; if (code) byCode[code] = meta; if (brand && !byBrand[normalizeBrandKey(brand)]) byBrand[normalizeBrandKey(brand)] = meta;
          if (prodStatus !== '-') psS.add(prodStatus); if (brandStatus !== '-') bsS.add(brandStatus); if (brandFocus !== '-') bfS.add(brandFocus);
        });
      }
    } catch (_) {}
    dsState.productMetaByCode = byCode; dsState.productMetaByBrand = byBrand;
    dsState.optionsCache.prodStatus = [...psS].sort(); dsState.optionsCache.brandStatus = [...bsS].sort(); dsState.optionsCache.brandFocus = [...bfS].sort(); return byCode;
  }

  async function loadLatestSalesRunRateMap(force = false) {
    if (!force && Object.keys(dsState.runRateMap).length > 0) return dsState.runRateMap;
    dsState.runRateMap = {}; const acc = {};
    try {
      const curYm = getCurrentYmWita(), arRes = await fetch(R2_ARCHIVES_URL, { cache:'no-store' }); if (!arRes.ok) return dsState.runRateMap;
      const closed = ((await arRes.json())?.files || []).map(f => String(f.ym || '').trim()).filter(ym => /^\d{4}-\d{2}$/.test(ym) && ym < curYm).sort(), l3m = closed.slice(-3); if (!l3m.length) return dsState.runRateMap;
      const prodMap = await loadProductMetaFromServer(false), payloads = await Promise.all(l3m.map(async ym => { try { const r = await fetch(`${R2_ARCHIVE_ITEM_URL}${encodeURIComponent(ym)}`, { cache:'no-store' }); if (!r.ok) return []; const j = await r.json(); return Array.isArray(j?.rows) ? j.rows : (Array.isArray(j) ? j : []); } catch (_) { return []; } }));
      let totalWd = 0;
      l3m.forEach((ym, idx) => { const rows = payloads[idx]; if (!rows.length) return; const [y, m] = ym.split('-').map(Number); totalWd += countWorkingDaysMonToSat(y, m, null).wdCount; for (let i = 0; i < rows.length; i++) { const r = rows[i] || {}, wh = getFieldLoose(r, ['Ws. Name','ws_name','Wh','Warehouse','WH'], ''), pm = prodMap[String(getFieldLoose(r, ['Prod. Code','prod_code'], '')).trim().toUpperCase()] || null, brd = String(pm?.brand || getFieldLoose(r, ['Brand','Prod. Name','prod_name','SKU','Product'], '')).trim(), qty = parseNumericSafe(getFieldLoose(r, ['Sales Qty.','sales_qty','Qty'], 0)), rawBio = r.BIO !== undefined ? r.BIO : (r.Bio !== undefined ? r.Bio : getFieldLoose(r, ['Total Bio'], '')), bio = rawBio !== '' ? parseNumericSafe(rawBio) : ((qty * (pm?.stick || 0)) / 10000); if (wh && brd) { const k = `${normalizeWhKey(wh)}||${normalizeBrandKey(brd)}`; if (!acc[k]) acc[k] = { bio:0, pack:0 }; acc[k].bio += bio; acc[k].pack += qty; } } });
      if (Object.keys(acc).length && totalWd > 0) { Object.keys(acc).forEach(k => { dsState.runRateMap[k] = { avgBioPerWd:acc[k].bio / totalWd, avgPackPerWd:acc[k].pack / totalWd, mtdBio:acc[k].bio, elapsedWd:totalWd }; }); dsState.runRatePeriodLabel = `L3M: ${l3m[0]} s/d ${l3m.at(-1)} (${totalWd} WD)`; }
    } catch (_) {}
    return dsState.runRateMap;
  }

  async function fetchDepStockFromD1() {
    const res = await fetch(`${DEP_STOCK_API_URL}?limit=100000&_t=${Date.now()}`, { cache:'no-store' }); if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json(); if (!json?.ok && !json?.success) throw new Error(json?.error || json?.message || 'Gagal membaca /api/dep_stock_status');
    const rawRows = Array.isArray(json?.rows) ? json.rows : [], prodMap = dsState.productMetaByCode || {}, todayIso = getTodayIsoWita(), aggMap = new Map();
    let latestDate = '';
    for (const r of rawRows) {
      const wh = mapDepStockWh(getFieldLoose(r, ['Wh','wh','Warehouse'], '')); if (!wh) continue;
      const prodCode = String(getFieldLoose(r, ['Prod. Code','prod_code'], '')).trim().toUpperCase(), brand = String(prodMap[prodCode]?.brand || '').trim(); if (!brand) continue;
      const batch = String(getFieldLoose(r, ['Batch','batch_no'], '')).trim(), avail = parseNumericSafe(getFieldLoose(r, ['Avail Qty.','avail_qty'], 0)), ppb = parseNumericSafe(getFieldLoose(r, ['Packs per Box','packs_per_box'], 0));
      const p26 = batch.startsWith('26') ? avail : 0, p27 = batch.startsWith('27') ? avail : 0, b26 = ppb > 0 ? (p26 / ppb) : 0, b27 = ppb > 0 ? (p27 / ppb) : 0;
      const dVal = String(getFieldLoose(r, ['date','Date','Stock Date','stock_date','updated_at'], '')).trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dVal) && dVal > latestDate) latestDate = dVal;
      const key = `${wh}||${normalizeBrandKey(brand)}`; let g = aggMap.get(key);
      if (!g) { g = { 'Wh':wh, 'Stock Date':dVal || todayIso, 'Brand':brand, 'Stock Pack PC 2026':0, 'Stock Pack PC 2027':0, 'Total Stock Pack':0, 'Bio PC 2026':0, 'Bio PC 2027':0, 'Total Bio':0 }; aggMap.set(key, g); }
      g['Stock Pack PC 2026'] += p26; g['Stock Pack PC 2027'] += p27; g['Total Stock Pack'] += (p26 + p27); g['Bio PC 2026'] += b26; g['Bio PC 2027'] += b27; g['Total Bio'] += (b26 + b27);
    }
    const finalDate = latestDate || todayIso; return [...aggMap.values()].map(g => ({ ...g, 'Stock Date': finalDate }));
  }

  async function loadDepStockData(forceRefresh = false) {
    if (!forceRefresh && dsState.rawRecords.length) return dsState.rawRecords;
    const parsed = await fetchDepStockFromD1(); dsState.rawRecords = parsed;
    const acc = getUserWarehouseAccess(), whS = new Set(), bS = new Set();
    parsed.forEach(r => { const w = String(r['Wh'] || '').trim(), b = String(r['Brand'] || '').trim(); if (w && w !== '-' && (acc.isTopMgr || !acc.assignedWh || normalizeWhKey(w) === normalizeWhKey(acc.assignedWh))) whS.add(w); if (b && b !== '-') bS.add(b); });
    dsState.optionsCache.wh = [...whS].sort(compareWh); dsState.optionsCache.brand = sortBrandsByFastMoving([...bS]); return parsed;
  }

  window.runDepStockInquiry = async () => {
    injectDepStockSection(); applyRoleWarehouseLockUi(); setActionBtnsEnabled(false); setSyncBadge('⟳ Memuat qmaps-server...', 'bg-sky-50 text-sky-700 border-sky-300');
    setOverlay('dsEmptyStateOverlay', false); setOverlay('dsLoadingOverlay', true);
    const btn = document.getElementById('dsInquiryBtn'), lbl = document.getElementById('dsInquiryLabel');
    if (btn) btn.disabled = true; if (lbl) lbl.textContent = 'Loading...';
    try {
      await loadProductMetaFromServer(true); await Promise.all([loadDepStockData(true), loadLatestSalesRunRateMap(true), loadMutationPlansFromCloudflare()]);
      dsState.hasQueried = true; applyAllFiltersAndRefreshView();
      const be = document.getElementById('dsRunRateBasisInfo'); if (be) be.textContent = `※ Basis Avg/WD: ${dsState.runRatePeriodLabel}`;
      renderDepStockTableHeader(); const sw = document.getElementById('dsTableScrollWrap'); if (sw) sw.scrollTop = 0; renderVirtualTableWindow(true); updateSummaryBadge();
      setSyncBadge('✓ Synced qmaps-server (Real-Time)', 'bg-emerald-50 text-emerald-700 border-emerald-300');
    } catch (err) { setActionBtnsEnabled(false); setSyncBadge('! Gagal Muat qmaps-server', 'bg-rose-50 text-rose-700 border-rose-300'); setOverlay('dsEmptyStateOverlay', !dsState.hasQueried); typeof showToast === 'function' && showToast('Gagal memuat Dep. Stock Status: ' + err.message, 'error'); }
    finally { setOverlay('dsLoadingOverlay', false); if (btn) btn.disabled = false; if (lbl) lbl.textContent = 'Refresh'; }
  };
  window.resetDepStockViewState = () => {
    window.closeDepStockSummarizeModal(); window.closeDsUploadPwdModal();
    dsState.allAccessibleEnriched = []; dsState.filteredRecords = []; dsState.intelligence = null; dsState.hasQueried = false; dsState.lastVRange = { start:-1, end:-1, total:-1 };
    setActionBtnsEnabled(false); setSyncBadge('● Ready', 'bg-slate-100 text-slate-600 border-slate-300');
    Object.keys(dsState.multiFilters).forEach(k => { dsState.multiFilters[k].clear(); updateDsMultiLabel(k); });
    applyRoleWarehouseLockUi(); renderDepStockTableHeader(); renderVirtualTableWindow(true); updateSummaryBadge();
  };
  window.exportDepStockCsv = () => {
    if (!dsState.hasQueried || !dsState.filteredRecords.length) return typeof showToast === 'function' && showToast('Tidak ada data untuk di-export.', 'warning');
    const cols = getActiveColumns(), lines = [cols.map(c => c.label).join(','), ...dsState.filteredRecords.map(r => cols.map(c => c.type === 'cover' ? `"${r._riskStatus === 'NO SALES' ? 'No Sales' : r._coverDays.toFixed(1) + ' WD (' + r._riskStatus + ')'}"` : c.type === 'mutation' ? `"${formatMutationPlainText(r).replace(/"/g, '""')}"` : c.type === 'vpill' ? `"${String(r[c.key] || '-').replace(/"/g, '""')}"` : `"${String(formatCellDisplay(c, r)).replace(/"/g, '""')}"`).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' })); a.download = `Dep_Stock_Status_${new Date().toISOString().slice(0,10)}.csv`; a.click();
  };
  window.__mountDepStockStatusImpl = () => {
    injectDepStockSection();
    const mainEl = document.querySelector('#appShell main'); if (mainEl) { mainEl.classList.remove('overflow-y-auto'); mainEl.classList.add('overflow-hidden','relative'); }
    ['utama','profile','salesreport'].forEach(t => { const el = document.getElementById(`tab-${t}`); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    ['tab-mymenu-viewer','tab-database','tab-salesdetail','tab-distdetail','tab-org-chart','tab-org-table'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    const sec = document.getElementById('tab-depstock'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = 'Dep. Sales MNT. > Dep. Stock Status';
    window.resetDepStockViewState();
  };
})();