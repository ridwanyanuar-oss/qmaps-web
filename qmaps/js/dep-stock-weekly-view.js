// =========================================================================
// QMAPS MODULE: DEP. STOCK WEEKLY (#tab-dep-stock-weekly) — STANDALONE qmaps-server
// File: qmaps/js/dep-stock-weekly-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_DEP_STOCK_WEEKLY_LOADED__) return;
  window.__QMAPS_DEP_STOCK_WEEKLY_LOADED__ = true;

  const API_URL = '/api/dep_stock_weekly', RES_API_URL = '/api/stock_reservation', SYNC_TOKEN = 'QMAPS_SYNC_2027';
  const EDITABLE_IDS = ['dswM_date','dswM_week','dswM_amo','dswM_wh','dswM_program_name','dswM_gimmick_name','dswM_open_stock','dswM_closing_stock'];
  const EDITABLE_INPUT_CLS = 'bg-emerald-50 border border-emerald-500 text-emerald-950 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-600';
  const READONLY_INPUT_CLS = 'bg-slate-100 border border-slate-300 text-slate-600 cursor-not-allowed';
  const DSW_RENDER_BATCH = 50, MONTH_NAMES = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const currentYearStr = String(new Date().getFullYear());

  let dswRows = [], dswFiltered = [], dswMasterRef = [], dswEditingId = null, dswInitialSnapshot = '', dswBulkCandidates = [];
  let dswLastResCheckAt = 0, dswProgressTimer = null, dswCurrentPct = 0, dswHasInquired = false, dswLatestWeekNum = 0;
  let dswRenderedCount = 0, dswScrollBound = false, dswSumWeekOptions = [], dswSumSelectedWeek = '';

  const DSW_MULTI_FILTERS = {
    amo: { id:'dswF_amo', label:'Amo', options:[], selected:new Set(), search:'' },
    wh: { id:'dswF_wh', label:'Wh', options:[], selected:new Set(), search:'' },
    program: { id:'dswF_program', label:'Program Name', options:[], selected:new Set(), search:'' },
    gimmick: { id:'dswF_gimmick', label:'Gimmick Name', options:[], selected:new Set(), search:'' },
    week: { id:'dswF_week', label:'Week', options:[], selected:new Set(), search:'' },
    month: { id:'dswF_month', label:'Month', options:[], selected:new Set(), search:'' },
    year: { id:'dswF_year', label:'Year', options:[{ key:currentYearStr, label:currentYearStr }], selected:new Set([currentYearStr]), search:'' }
  };

  const COLUMNS = [
    { key:'date', label:'DATE', width:'74px', align:'center' }, { key:'week', label:'Week', width:'40px', align:'center' },
    { key:'amo', label:'Amo', width:'68px', align:'left', wrap:true }, { key:'wh', label:'Wh', width:'78px', align:'left', wrap:true },
    { key:'program_name', label:'Program Name', width:'125px', align:'left', wrap:true }, { key:'gimmick_name', label:'Gimmick Name', width:'120px', align:'left', wrap:true },
    { key:'open_stock', label:'Open Stock', width:'58px', align:'right', isNum:true }, { key:'weekly_request', label:'Weekly Request', width:'58px', align:'right', isNum:true },
    { key:'stock_opname', label:'Stock Opname', width:'58px', align:'right', isNum:true }, { key:'weekly_realization', label:'Weekly Realization', width:'64px', align:'right', isNum:true },
    { key:'weekly_remaining', label:'Weekly Remaining', width:'60px', align:'right', isNum:true }, { key:'weekly_return', label:'Weekly Return', width:'54px', align:'right', isNum:true },
    { key:'weekly_gap', label:'Weekly Gap', width:'50px', align:'right', isNum:true }, { key:'closing_stock', label:'Closing Stock', width:'58px', align:'right', isNum:true },
    { key:'status', label:'Status', width:'70px', align:'center', badge:'status' }, { key:'balance', label:'Balance', width:'74px', align:'center', badge:'balance' },
    { key:'input_status', label:'Input Status', width:'66px', align:'center', badge:'balance' }
  ];

  const esc = v => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const normKey = v => String(v || '').trim().toUpperCase();
  const fmtNum = v => (Number(v) || 0).toLocaleString('id-ID');
  const fmtSumNum = v => { const n = Number(v) || 0; return n === 0 ? '-' : n.toLocaleString('id-ID'); };
  const normDate = v => { const s = String(v || '').trim().split(' ')[0]; if (!s || s === '-') return ''; if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}` : s; };
  const formatDateDisplay = iso => { const m = normDate(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (normDate(iso) || '-'); };
  const monthLabel = mm => { const i = parseInt(mm, 10) - 1; return i >= 0 && i < 12 ? `${mm} - ${MONTH_NAMES[i]}` : mm; };
  const makeUniqueKey = (wh, wk, p, g) => `${normKey(wh)}||${String(wk || '').trim()}||${normKey(p)}||${normKey(g)}`;
  const getCurrentWeekNumber = () => { const n = new Date(), d = new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); const ys = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.ceil((((d - ys) / 86400000) + 1) / 7); };
  const getLatestOpenStockWeek = () => { const o = dswRows.filter(w => (+w.open_stock || 0) > 0 && (+w.week || 0) > 0).map(w => +w.week); if (o.length) return String(Math.max(...o)); const a = dswRows.map(w => +w.week || 0).filter(n => n > 0); return a.length ? String(Math.max(...a)) : (dswSumWeekOptions[0] || ''); };
  const getOpenStockDateForWeek = wk => { const t = wk > 0 ? dswRows.filter(w => (+w.week || 0) === wk) : dswRows, o = t.filter(w => (+w.open_stock || 0) > 0 && normDate(w.date)), p = (o.length ? o : t.filter(w => normDate(w.date))).map(w => normDate(w.date)).sort(); return p.length ? formatDateDisplay(wk > 0 ? p[0] : p[p.length - 1]) : '-'; };
  const badgeHtml = (val, type) => { const s = String(val || '-').trim(), u = s.toUpperCase(); const ok = type === 'status' ? (u.includes('AVAILABLE') || u.includes('BALANCE') || u.includes('MATCH')) : u === 'MATCH'; return `<span class="inline-block px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : (type === 'status' ? 'bg-rose-100 text-rose-700 border-rose-300' : 'bg-amber-100 text-amber-800 border-amber-300')} border text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`; };

  function setDswEmptyStateVisible(show) {
    const em = document.getElementById('dswEmptyState'), sb = document.getElementById('dswScrollContainer');
    if (em) { em.classList.toggle('hidden', !show); em.style.display = show ? 'flex' : 'none'; }
    if (sb) sb.classList.toggle('hidden', show);
  }

  // Dropdown Multi-Select Searchable
  const buildMultiSelectHtml = k => {
    const c = DSW_MULTI_FILTERS[k];
    return `<div class="relative w-full" data-dsw-ms="${k}"><button type="button" id="${c.id}_btn" onclick="toggleDswMultiDropdown('${k}',event)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800 flex items-center justify-between gap-1 text-left cursor-pointer"><span id="${c.id}_label" class="truncate">ALL</span><svg class="w-3 h-3 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg></button><div id="${c.id}_panel" onclick="event.stopPropagation()" class="hidden absolute left-0 right-0 top-full mt-0.5 z-[1200] bg-white border border-slate-400 rounded-xs shadow-lg p-1.5 min-w-[185px]"><input type="text" id="${c.id}_search" placeholder="Cari ${esc(c.label)}..." oninput="filterDswMultiOptions('${k}',this.value)" class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500"/><div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold"><button type="button" onclick="selectAllDswMulti('${k}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button><button type="button" onclick="clearDswMulti('${k}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button></div><div id="${c.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div></div></div>`;
  };
  function updateDswMultiLabel(k) {
    const c = DSW_MULTI_FILTERS[k], l = document.getElementById(`${c.id}_label`); if (!l) return;
    if (!c.selected.size) { const q = String(c.search || '').trim(); l.textContent = q ? `"${q}"` : 'ALL'; l.title = q ? `Pencarian manual: ${q}` : 'ALL'; }
    else if (c.selected.size === 1) { const ok = [...c.selected][0], t = c.options.find(o => o.key === ok)?.label || ok; l.textContent = t; l.title = t; }
    else { l.textContent = `${c.selected.size} dipilih`; l.title = c.options.filter(o => c.selected.has(o.key)).map(o => o.label).join(', '); }
  }
  function renderDswMultiOptions(k) {
    const c = DSW_MULTI_FILTERS[k], le = document.getElementById(`${c.id}_list`); if (!le) return;
    const q = String(c.search || '').trim().toUpperCase(), vis = q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q)) : c.options;
    le.innerHTML = vis.length ? vis.map(o => `<label class="flex items-center gap-1.5 px-1 py-0.5 rounded-xs hover:bg-slate-100 cursor-pointer select-none"><input type="checkbox" ${c.selected.has(o.key)?'checked':''} onchange="onDswMultiCheckChange('${k}','${esc(o.key)}',this.checked)" class="cursor-pointer shrink-0"/><span class="truncate" title="${esc(o.label)}">${esc(o.label)}</span></label>`).join('') : '<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>';
  }
  function populateMultiFilter(k, entries, mode = 'asc') {
    const c = DSW_MULTI_FILTERS[k]; if (!c) return;
    const m = new Map(); (entries || []).forEach(it => { const key = typeof it === 'object' ? String(it.key ?? '') : String(it ?? '').trim(), lbl = typeof it === 'object' ? String(it.label ?? key) : String(it ?? '').trim(); if (key && !m.has(key)) m.set(key, lbl || key); });
    const arr = [...m.entries()].map(([key, label]) => ({ key, label }));
    if (mode === 'num') arr.sort((a, b) => (Number(a.key) || 0) - (Number(b.key) || 0));
    else if (mode === 'desc') arr.sort((a, b) => b.label.localeCompare(a.label));
    else arr.sort((a, b) => a.label.localeCompare(b.label, 'id', { sensitivity:'base' }));
    c.options = arr; for (const key of [...c.selected]) if (!m.has(key)) c.selected.delete(key);
    updateDswMultiLabel(k); renderDswMultiOptions(k);
  }
  function refreshAllDswFilterOptions() {
    populateMultiFilter('amo', dswRows.map(r => r.amo));
    populateMultiFilter('wh', dswRows.map(r => r.wh));
    populateMultiFilter('program', dswRows.map(r => r.program_name));
    populateMultiFilter('gimmick', dswRows.map(r => r.gimmick_name));
    populateMultiFilter('week', dswRows.map(r => String(Number(r.week) || '')).filter(x => x && x !== '0'), 'num');
    populateMultiFilter('month', [...new Set(dswRows.map(r => normDate(r.date).slice(5, 7)).filter(Boolean))].sort().map(mm => ({ key:mm, label:monthLabel(mm) })));
    populateMultiFilter('year', [...new Set([currentYearStr, ...dswRows.map(r => normDate(r.date).slice(0, 4)).filter(Boolean)])], 'desc');
  }
  window.closeAllDswMultiDropdowns = () => Object.values(DSW_MULTI_FILTERS).forEach(c => document.getElementById(`${c.id}_panel`)?.classList.add('hidden'));
  window.toggleDswMultiDropdown = (k, e) => { e?.stopPropagation(); const c = DSW_MULTI_FILTERS[k], p = c && document.getElementById(`${c.id}_panel`); if (!p) return; const h = p.classList.contains('hidden'); window.closeAllDswMultiDropdowns(); if (h) { p.classList.remove('hidden'); document.getElementById(`${c.id}_search`)?.focus(); } };
  window.filterDswMultiOptions = (k, t) => { const c = DSW_MULTI_FILTERS[k]; if (c) { c.search = String(t || ''); updateDswMultiLabel(k); renderDswMultiOptions(k); if (dswHasInquired) window.applyDepStockWeeklyFilters(); } };
  window.onDswMultiCheckChange = (k, key, chk) => { const c = DSW_MULTI_FILTERS[k]; if (c) { chk ? c.selected.add(key) : c.selected.delete(key); updateDswMultiLabel(k); if (dswHasInquired) window.applyDepStockWeeklyFilters(); } };
  window.selectAllDswMulti = k => { const c = DSW_MULTI_FILTERS[k]; if (!c) return; const q = String(c.search || '').trim().toUpperCase(); (q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q)) : c.options).forEach(o => c.selected.add(o.key)); updateDswMultiLabel(k); renderDswMultiOptions(k); if (dswHasInquired) window.applyDepStockWeeklyFilters(); };
  window.clearDswMulti = k => { const c = DSW_MULTI_FILTERS[k]; if (!c) return; c.selected.clear(); c.search = ''; const s = document.getElementById(`${c.id}_search`); if (s) s.value = ''; updateDswMultiLabel(k); renderDswMultiOptions(k); if (dswHasInquired) window.applyDepStockWeeklyFilters(); };
  document.addEventListener('click', () => window.closeAllDswMultiDropdowns());
  const matchMulti = (k, raw) => { const c = DSW_MULTI_FILTERS[k], s = String(raw ?? '').trim(); if (c.selected.size > 0) return c.selected.has(s); const q = String(c.search || '').trim().toUpperCase(); return !q || s.toUpperCase().includes(q); };

  // Loading Progress Overlay
  const stopDswProgressTimer = () => { if (dswProgressTimer) { clearInterval(dswProgressTimer); dswProgressTimer = null; } };
  function setDswOverlayState(show, msg = 'Memuat Dep. Stock Weekly...', pct = null, sub = '') {
    const ov = document.getElementById('dswLoadingOverlay'); if (!ov) return;
    const te = document.getElementById('dswLoadingTitle'), se = document.getElementById('dswLoadingSub'), st = document.getElementById('dswLoadingStep'), pe = document.getElementById('dswLoadingPct'), be = document.getElementById('dswLoadingBar');
    if (!show) { stopDswProgressTimer(); dswCurrentPct = 0; if (be) be.style.width = '0%'; if (pe) pe.textContent = '0%'; ov.classList.add('hidden'); ov.classList.remove('flex'); return; }
    ov.classList.remove('hidden'); ov.classList.add('flex');
    if (te && msg) te.textContent = msg; if (se && sub) se.textContent = sub;
    if (pct !== null && Number.isFinite(+pct)) { dswCurrentPct = Math.max(0, Math.min(100, Math.round(+pct))); if (be) be.style.width = `${dswCurrentPct}%`; if (pe) pe.textContent = `${dswCurrentPct}%`; if (st) st.textContent = dswCurrentPct >= 100 ? 'Selesai!' : (dswCurrentPct >= 75 ? 'Menyusun tabel...' : 'Sinkronisasi qmaps-server...'); }
  }
  function animateDswProgressTo(max = 88) {
    stopDswProgressTimer();
    dswProgressTimer = setInterval(() => {
      if (dswCurrentPct >= max) return; dswCurrentPct = Math.min(max, dswCurrentPct + (dswCurrentPct < 45 ? 4 : dswCurrentPct < 70 ? 2 : 1));
      const pe = document.getElementById('dswLoadingPct'), be = document.getElementById('dswLoadingBar'), st = document.getElementById('dswLoadingStep');
      if (be) be.style.width = `${dswCurrentPct}%`; if (pe) pe.textContent = `${dswCurrentPct}%`; if (st && dswCurrentPct < 100) st.textContent = dswCurrentPct >= 75 ? 'Menyusun tabel...' : 'Sinkronisasi qmaps-server...';
    }, 180);
  }
  function blankAndShowDswLoading(msg = 'Memuat data terbaru Dep. Stock Weekly...', sub = 'Mohon tunggu, jangan tutup halaman ini...') {
    setDswEmptyStateVisible(false); const tb = document.getElementById('dswTableBody'), c = document.getElementById('dswCountLabel');
    if (tb) tb.innerHTML = ''; if (c) c.textContent = '(loading...)'; setDswOverlayState(true, msg, 8, sub); animateDswProgressTo(85);
  }

  // Kandidat Bulk Add Stock
  function buildBulkCandidates(targetWeek) {
    const wkNum = Number(targetWeek) || getCurrentWeekNumber(), prevWk = wkNum - 1, wkStr = String(wkNum);
    const exists = new Set(dswRows.filter(r => String(r.week || '').trim() === wkStr).map(r => makeUniqueKey(r.wh, r.week, r.program_name, r.gimmick_name)));
    const map = new Map();
    dswRows.forEach(r => {
      const cl = Number(r.closing_stock) || 0; if ((Number(String(r.week || '').trim()) || 0) !== prevWk || cl <= 0 || exists.has(makeUniqueKey(r.wh, wkStr, r.program_name, r.gimmick_name))) return;
      const ik = `${normKey(r.wh)}||${normKey(r.program_name)}||${normKey(r.gimmick_name)}`;
      if (!map.has(ik)) map.set(ik, { key:ik, amo:String(r.amo||'Banjarmasin').trim()||'Banjarmasin', wh:String(r.wh||'').trim(), program_name:String(r.program_name||'').trim(), gimmick_name:String(r.gimmick_name||'').trim(), prev_week:prevWk, prev_closing:cl, res_remaining:0, open_stock:cl, source:`Closing W${prevWk}`, is_new_res:false, checked:false });
    });
    dswMasterRef.forEach(m => {
      const rem = Number(m.remaining_budget) || 0, ik = `${normKey(m.wh)}||${normKey(m.program_name)}||${normKey(m.gimmick_name)}`;
      if (map.has(ik)) { map.get(ik).res_remaining = rem; return; }
      if (!(normKey(m.status) === 'AVAILABLE' || rem > 0) || exists.has(makeUniqueKey(m.wh, wkStr, m.program_name, m.gimmick_name))) return;
      map.set(ik, { key:ik, amo:String(m.amo||'Banjarmasin').trim()||'Banjarmasin', wh:String(m.wh||'').trim(), program_name:String(m.program_name||'').trim(), gimmick_name:String(m.gimmick_name||'').trim(), prev_week:prevWk, prev_closing:0, res_remaining:rem, open_stock:rem, source:'New • Reservation', is_new_res:true, checked:false });
    });
    return [...map.values()].sort((a, b) => a.wh.localeCompare(b.wh, 'id', { sensitivity:'base' }) || (a.is_new_res === b.is_new_res ? 0 : a.is_new_res ? -1 : 1) || a.program_name.localeCompare(b.program_name, 'id', { sensitivity:'base' }) || a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity:'base' }));
  }

  function updateAddStockButtonVisibility() {
    const btn = document.getElementById('dswAddStockBtn'); if (!btn) return;
    const cw = getCurrentWeekNumber(), hasOpen = dswRows.filter(r => String(r.week || '').trim() === String(cw)).some(r => (+r.open_stock || 0) > 0);
    const cands = buildBulkCandidates(cw), newCnt = cands.filter(c => c.is_new_res).length, show = !hasOpen || cands.length > 0;
    btn.classList.toggle('hidden', !show);
    if (show) {
      btn.innerHTML = newCnt > 0 ? `+ Add Stock <span class="ml-1 px-1 py-0.2 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xs text-[9px] font-extrabold">${newCnt} Baru</span>` : (cands.length > 0 ? `+ Add Stock (${cands.length})` : '+ Add Stock');
      btn.title = newCnt > 0 ? `Ada ${newCnt} item baru dari Stock Reservation untuk Week ${cw}` : (cands.length > 0 ? `Ada ${cands.length} item tersedia untuk Open Stock Week ${cw}` : `Belum ada Open Stock aktif di Week ${cw}`);
    }
  }

  window.refreshDswAddStockStatus = async (force = false) => {
    const now = Date.now(); if (!force && now - dswLastResCheckAt < 5000) return; dswLastResCheckAt = now;
    try {
      const r = await fetch(`${RES_API_URL}?_t=${now}`, { cache:'no-store' }); if (!r.ok) return;
      const j = await r.json(); if (Array.isArray(j?.rows)) { dswMasterRef = j.rows; updateAddStockButtonVisibility(); const bm = document.getElementById('dswBulkModal'); if (bm && !bm.classList.contains('hidden')) window.refreshDswBulkTable(); }
    } catch (_) {}
  };

  const updateDswModalGapColor = g => { const el = document.getElementById('dswM_weekly_gap'); if (!el) return; const nz = (Number(g) || 0) !== 0; el.classList.toggle('text-rose-600', nz); el.classList.toggle('font-extrabold', nz); el.classList.toggle('text-slate-600', !nz); };
  const getDswFormSnapshot = () => JSON.stringify(Object.fromEntries(EDITABLE_IDS.map(id => [id, String(document.getElementById(id)?.value ?? '').trim()])));
  const setDswSaveEnabled = on => { const b = document.getElementById('dswSaveBtn'); if (b) { b.disabled = !on; b.className = on ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors' : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors'; } };
  const setDswBulkSaveEnabled = (on, cnt = 0) => { const b = document.getElementById('dswBulkSaveBtn'); if (b) { b.disabled = !on; b.textContent = cnt > 0 ? `💾 Save (${cnt})` : '💾 Save'; b.className = on ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors' : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors'; } };

  window.validateDswModalState = () => {
    const g = id => String(document.getElementById(id)?.value ?? '').trim();
    const wh = g('dswM_wh'), wk = g('dswM_week'), prog = g('dswM_program_name'), gim = g('dswM_gimmick_name');
    const reqOk = Boolean(wh && wk && +wk > 0 && prog && gim), dirty = dswInitialSnapshot !== '' && getDswFormSnapshot() !== dswInitialSnapshot;
    const dup = reqOk && dswRows.find(r => makeUniqueKey(r.wh, r.week, r.program_name, r.gimmick_name) === makeUniqueKey(wh, wk, prog, gim) && +r.id !== +(dswEditingId || -1));
    const dw = document.getElementById('dswDupWarning'); if (dw) { dw.classList.toggle('hidden', !dup); dw.textContent = dup ? `⚠️ Duplikat: ${wh} | Week ${wk} | ${prog} | ${gim} sudah ada (baris #${dup.id}).` : ''; }
    const ok = reqOk && dirty && !dup; setDswSaveEnabled(ok); return ok;
  };

  function injectSection() {
    if (document.getElementById('tab-dep-stock-weekly')) return;
    const sec = document.createElement('section'); sec.id = 'tab-dep-stock-weekly';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📅 Dep. Stock Weekly (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadDepStockWeeklyData(true)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg><span>Inquiry</span></button>
          <button type="button" onclick="openDswSummarizeModal()" class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors"><span class="font-extrabold text-[11px] leading-none">Σ</span><span>Summarize</span></button>
          <button type="button" onclick="exportDepStockWeeklyExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
          <button type="button" onclick="printDepStockWeeklyPdf()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Pdf</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Amo</label>${buildMultiSelectHtml('amo')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Program Name</label>${buildMultiSelectHtml('program')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Start Date</label><input id="dswF_startDate" type="date" onchange="if(dswHasInquired)applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800"/></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Week</label>${buildMultiSelectHtml('week')}</div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Year</label>${buildMultiSelectHtml('year')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Wh</label>${buildMultiSelectHtml('wh')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Gimmick Name</label>${buildMultiSelectHtml('gimmick')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">End Date</label><input id="dswF_endDate" type="date" onchange="if(dswHasInquired)applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800"/></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Month</label>${buildMultiSelectHtml('month')}</div>
        <div class="flex items-center justify-end gap-1"></div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Dep. Stock Weekly</span><span id="dswCountLabel" class="font-semibold text-slate-600">(0 rows)</span><span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit / Delete</span></div>
        <div class="flex items-center gap-2 ml-auto"><button type="button" id="dswAddStockBtn" onclick="openDswBulkAddModal()" class="hidden px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs shrink-0">+ Add Stock</button></div>
      </div>
      <div style="position:relative;flex:1;min-height:260px;" class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dswEmptyState" style="position:absolute;top:0;left:0;right:0;bottom:0;z-index:15;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#ffffff;pointer-events:none;user-select:none;text-align:center;padding:16px;">
          <img src="assets/inquiry.gif" alt="Inquiry" onerror="if(!this.dataset.f){this.dataset.f='1';this.src='/assets/inquiry.gif';}else if(this.dataset.f==='1'){this.dataset.f='2';this.src='qmaps/assets/inquiry.gif';}" style="width:150px;max-width:45vw;height:auto;object-fit:contain;margin:0 auto 10px auto;display:block;"/>
          <div style="font-size:13px;font-weight:800;color:#2B547E;margin-bottom:4px;">📅 Filter Periode Wajib Dipilih</div>
          <p style="font-size:11px;color:#64748b;max-width:420px;line-height:1.45;margin:0;">Silakan tentukan <b>Start Date</b> / <b>End Date</b> atau filter lainnya terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel Dep. Stock Weekly dari <b>qmaps-server</b>.</p>
        </div>
        <div id="dswLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/92 backdrop-blur-[2px] flex-col items-center justify-center gap-3 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <div class="text-center space-y-0.5"><div id="dswLoadingTitle" class="text-[12px] font-extrabold text-[#1E3A5F]">Memuat Dep. Stock Weekly...</div><div id="dswLoadingSub" class="text-[10px] font-semibold text-slate-500">Mohon tunggu, sistem sedang memproses...</div></div>
          <div class="w-72 max-w-full space-y-1.5"><div class="flex items-center justify-between text-[10px] font-mono font-extrabold"><span id="dswLoadingStep" class="text-slate-600">Proses</span><span id="dswLoadingPct" class="text-[#0284C7]">0%</span></div><div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300 shadow-inner"><div id="dswLoadingBar" class="h-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#10B981] transition-all duration-300 ease-out" style="width:0%;"></div></div></div>
        </div>
        <div id="dswScrollContainer" class="hidden w-full h-full overflow-x-auto overflow-y-auto"><table class="w-full table-fixed border-collapse text-[9.5px]"><thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"><tr><th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] whitespace-normal leading-tight align-middle">No</th>${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}</tr></thead><tbody id="dswTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody></table></div>
      </div>
      <div id="dsdBulkSpacer" class="hidden"></div>
      <div id="dswBulkModal" onclick="closeDswBulkAddModal()" class="hidden fixed inset-0 z-[1400] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4"><div onclick="event.stopPropagation()" class="w-full max-w-5xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between shrink-0"><span class="text-[12px] font-extrabold">+ Add Stock — Pilih &amp; Sesuaikan Open Stock</span><button type="button" onclick="closeDswBulkAddModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button></div>
        <div class="px-3.5 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <div class="flex flex-wrap items-center gap-3"><div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Date</label><input id="dswB_date" type="date" class="px-2 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/></div><div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Week <span class="text-rose-600">*</span></label><input id="dswB_week" type="number" min="1" onchange="refreshDswBulkTable()" oninput="refreshDswBulkTable()" class="w-20 px-2 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold text-center"/></div><span id="dswB_info" class="text-[10px] font-semibold text-slate-600"></span></div>
          <button type="button" onclick="switchBulkToManualAdd()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-[#2B547E] border border-slate-300 rounded-xs text-[10px] font-bold cursor-pointer">+ Input Manual 1 Item</button>
        </div>
        <div class="p-3 bg-[#F8FAFC] flex-1 overflow-auto"><div class="border border-slate-300 rounded-xs bg-white overflow-x-auto"><table class="w-full border-collapse text-[10px]"><thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"><tr><th class="w-9 px-2 py-1.5 text-center border-r border-slate-300"><input id="dswB_checkAll" type="checkbox" onchange="toggleDswBulkCheckAll(this.checked)" class="cursor-pointer"/></th><th class="w-9 px-1.5 py-1.5 text-center border-r border-slate-300">No</th><th class="px-2 py-1.5 text-left border-r border-slate-300">Amo</th><th class="px-2 py-1.5 text-left border-r border-slate-300">Wh</th><th class="px-2 py-1.5 text-left border-r border-slate-300">Program Name</th><th class="px-2 py-1.5 text-left border-r border-slate-300">Gimmick Name</th><th class="px-2 py-1.5 text-center border-r border-slate-300">Sumber</th><th class="px-2 py-1.5 text-right border-r border-slate-300">Closing Lalu</th><th class="px-2 py-1.5 text-right border-r border-slate-300">Rem. Res.</th><th class="w-28 px-2 py-1.5 text-right border-r border-slate-300">Open Stock (Edit)</th><th class="px-2 py-1.5 text-center">Status</th></tr></thead><tbody id="dswBulkTableBody" class="divide-y divide-slate-200 text-slate-700"><tr><td colspan="11" class="py-8 text-center text-slate-400">Memuat daftar stok tersedia...</td></tr></tbody></table></div></div>
        <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-between gap-2 shrink-0"><span id="dswBulkSummary" class="text-[10.5px] font-semibold text-slate-600">Centang minimal 1 baris untuk mengaktifkan tombol Save.</span><div class="flex items-center gap-2"><button type="button" onclick="closeDswBulkAddModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button><button type="button" id="dswBulkSaveBtn" disabled onclick="saveDswBulkSelection()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button></div></div>
      </div></div>
      <div id="dswModal" onclick="closeDswModal()" class="hidden fixed inset-0 z-[1410] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4"><div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between"><span id="dswModalTitle" class="text-[12px] font-extrabold">+ Add Dep. Stock Weekly</span><button type="button" onclick="closeDswModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button></div>
        <div class="p-3.5 bg-[#F8FAFC] space-y-2.5 max-h-[75vh] overflow-y-auto text-[11px]">
          <div id="dswRefBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-900 font-semibold text-[10px]"></div>
          <div id="dswDupWarning" class="hidden px-2.5 py-1.5 rounded-xs bg-rose-50 border border-rose-300 text-rose-700 font-bold text-[10px]"></div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div><label class="block font-bold text-emerald-800 mb-0.5">Date</label><input id="dswM_date" type="date" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/></div>
            <div><label class="block font-bold text-emerald-800 mb-0.5">Week <span class="text-rose-600">*</span></label><input id="dswM_week" type="number" min="1" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold" placeholder="Contoh: 52"/></div>
            <div><label class="block font-bold text-emerald-800 mb-0.5">Amo</label><input id="dswM_amo" type="text" oninput="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/></div>
            <div><label class="block font-bold text-emerald-800 mb-0.5">Wh <span class="text-rose-600">*</span></label><input id="dswM_wh" list="dswListWh" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"/><datalist id="dswListWh"></datalist></div>
            <div><label class="block font-bold text-emerald-800 mb-0.5">Program Name <span class="text-rose-600">*</span></label><input id="dswM_program_name" list="dswListProg" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/><datalist id="dswListProg"></datalist></div>
            <div><label class="block font-bold text-emerald-800 mb-0.5">Gimmick Name <span class="text-rose-600">*</span></label><input id="dswM_gimmick_name" list="dswListGim" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/><datalist id="dswListGim"></datalist></div>
            <div><label class="block font-bold text-emerald-800 mb-0.5">Open Stock</label><input id="dswM_open_stock" type="number" step="any" oninput="recalcDswModal();validateDswModalState();" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Request (Auto Daily)</label><input id="dswM_weekly_request" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Realization (Auto Program)</label><input id="dswM_weekly_realization" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Return (Auto Daily)</label><input id="dswM_weekly_return" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Stock Opname (Auto)</label><input id="dswM_stock_opname" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Remaining (Auto)</label><input id="dswM_weekly_remaining" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Gap (Auto)</label><input id="dswM_weekly_gap" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label class="block font-bold text-emerald-800 mb-0.5">Closing Stock (Manual)</label><input id="dswM_closing_stock" type="number" step="any" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold"/></div>
            <div class="sm:col-span-2"><label class="block font-bold text-slate-600 mb-0.5">Status / Balance / Input Status (Auto)</label><div id="dswM_badges" class="px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-[10px]">-</div></div>
          </div>
        </div>
        <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2.5 text-[10px] font-semibold text-slate-600"><span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-500"></span>Dapat diedit</span><span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-400"></span>Otomatis</span><span><span class="text-rose-600 font-bold">*</span> Wajib diisi &amp; ada perubahan</span></div>
          <div class="flex items-center gap-2"><button type="button" id="dswDeleteBtn" onclick="deleteDswRow()" class="hidden px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xs text-[11px] font-bold cursor-pointer">🗑️ Delete</button><button type="button" onclick="closeDswModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button><button type="button" id="dswSaveBtn" disabled onclick="saveDswForm()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed">💾 Save</button></div>
        </div>
      </div></div>
      <div id="dswSummarizeModal" class="hidden fixed inset-0 z-[1430] bg-white overflow-hidden flex-col w-screen h-screen">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex flex-wrap items-center justify-between gap-2 shrink-0"><div class="flex items-center gap-2"><span class="text-[12.5px] font-extrabold">Σ Dep. Stock Weekly — Summarize (qmaps-server)</span><span id="dswSumMetaLabel" class="text-[10px] font-semibold text-sky-200"></span></div><div class="flex items-center gap-1.5"><button type="button" onclick="exportDswSummarizeExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button><button type="button" onclick="closeDswSummarizeModal()" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button></div></div>
        <div class="px-3 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center gap-3 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Month</label><select id="dswSum_month" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[100px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Year</label><select id="dswSum_year" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[78px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Wh</label><select id="dswSum_wh" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Program</label><select id="dswSum_program" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[140px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Status</label><select id="dswSum_status" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[105px]"><option value="ALL">ALL</option><option value="AVAILABLE">AVAILABLE</option><option value="OUT OF STOCK">OUT OF STOCK</option></select></div>
        </div>
        <div class="relative flex-1 min-h-0 bg-[#F8FAFC]"><div id="dswSumLoading" class="hidden absolute inset-0 z-30 bg-white/90 items-center justify-center gap-2"><div class="w-7 h-7 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span class="text-[11px] font-bold text-[#1E3A5F]">Menyusun Summarize dari qmaps-server...</span></div><div id="dswSummarizeWrap" class="w-full h-full overflow-x-scroll overflow-y-scroll p-2 space-y-3"></div></div>
      </div>`;
    (document.querySelector('#appShell main') || document.body).appendChild(sec);
  }

  // Bulk Add Stock Modal
  window.openDswBulkAddModal = async () => {
    const dt = document.getElementById('dswB_date'), wk = document.getElementById('dswB_week');
    if (dt) dt.value = new Date().toISOString().slice(0, 10); if (wk) wk.value = getCurrentWeekNumber();
    const tb = document.getElementById('dswBulkTableBody'); if (tb) tb.innerHTML = '<tr><td colspan="11" class="py-8 text-center text-slate-400">Menyinkronkan item terbaru dari Stock Reservation...</td></tr>';
    const m = document.getElementById('dswBulkModal'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
    await window.refreshDswAddStockStatus(true); window.refreshDswBulkTable();
  };
  window.closeDswBulkAddModal = () => { const m = document.getElementById('dswBulkModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.switchBulkToManualAdd = () => { window.closeDswBulkAddModal(); window.openDswModal(null); };
  window.refreshDswBulkTable = () => {
    const wk = Number(document.getElementById('dswB_week')?.value || getCurrentWeekNumber()); dswBulkCandidates = buildBulkCandidates(wk);
    const newCnt = dswBulkCandidates.filter(x => x.is_new_res).length, info = document.getElementById('dswB_info'), ca = document.getElementById('dswB_checkAll'), tb = document.getElementById('dswBulkTableBody');
    if (info) info.innerHTML = `Sumber: <b>Closing Stock W${wk - 1}</b> &amp; <b>Stock Reservation</b> (${dswBulkCandidates.length} item tersedia${newCnt > 0 ? ` • <span class="text-indigo-700">${newCnt} item baru</span>` : ''})`;
    if (ca) ca.checked = false; if (!tb) return;
    tb.innerHTML = dswBulkCandidates.length ? dswBulkCandidates.map((it, i) => `<tr class="${it.is_new_res?'bg-indigo-50/40':i%2?'bg-slate-50/70':'bg-white'} hover:bg-blue-50/70"><td class="px-2 py-1 text-center border-r border-slate-200"><input type="checkbox" class="dswB_rowChk cursor-pointer" data-idx="${i}" onchange="onDswBulkRowCheck(${i},this.checked)"/></td><td class="px-1.5 py-1 text-center border-r border-slate-200 font-bold text-slate-500">${i+1}</td><td class="px-2 py-1 border-r border-slate-200">${esc(it.amo)}</td><td class="px-2 py-1 border-r border-slate-200 font-bold text-slate-800">${esc(it.wh)}</td><td class="px-2 py-1 border-r border-slate-200">${esc(it.program_name)}</td><td class="px-2 py-1 border-r border-slate-200">${esc(it.gimmick_name)}</td><td class="px-2 py-1 text-center border-r border-slate-200 whitespace-nowrap"><span class="px-1.5 py-0.5 rounded-xs ${it.is_new_res?'bg-indigo-100 text-indigo-800 border-indigo-300':'bg-sky-100 text-sky-800 border-sky-300'} border text-[9px] font-bold">${esc(it.source)}</span></td><td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-slate-600">${fmtNum(it.prev_closing)}</td><td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-indigo-700">${fmtNum(it.res_remaining)}</td><td class="px-1.5 py-1 text-right border-r border-slate-200"><input type="number" step="any" min="0" value="${it.open_stock}" oninput="onDswBulkOpenStockChange(${i},this.value)" class="w-full px-1.5 py-0.5 text-right ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold"/></td><td id="dswB_status_${i}" class="px-2 py-1 text-center">${badgeHtml((+it.open_stock||0)>0?'Available':'Out Of Stock','status')}</td></tr>`).join('') : `<tr><td colspan="11" class="py-8 text-center text-slate-500">Semua stok <b>Available</b> dari Week ${wk - 1} &amp; Stock Reservation sudah ada di Week ${wk}. Gunakan tombol <b>+ Input Manual 1 Item</b> jika perlu menambah baru.</td></tr>`;
    window.updateDswBulkSummary();
  };
  window.onDswBulkRowCheck = (i, chk) => { if (dswBulkCandidates[i]) dswBulkCandidates[i].checked = Boolean(chk); const ca = document.getElementById('dswB_checkAll'); if (ca) ca.checked = dswBulkCandidates.length > 0 && dswBulkCandidates.every(x => x.checked); window.updateDswBulkSummary(); };
  window.toggleDswBulkCheckAll = chk => { dswBulkCandidates.forEach(x => { x.checked = Boolean(chk); }); document.querySelectorAll('.dswB_rowChk').forEach(el => { el.checked = Boolean(chk); }); window.updateDswBulkSummary(); };
  window.onDswBulkOpenStockChange = (i, raw) => { const v = +raw || 0; if (dswBulkCandidates[i]) { dswBulkCandidates[i].open_stock = v; if (!dswBulkCandidates[i].checked) { dswBulkCandidates[i].checked = true; const c = document.querySelector(`.dswB_rowChk[data-idx="${i}"]`); if (c) c.checked = true; } } const st = document.getElementById(`dswB_status_${i}`); if (st) st.innerHTML = badgeHtml(v > 0 ? 'Available' : 'Out Of Stock', 'status'); window.updateDswBulkSummary(); };
  window.updateDswBulkSummary = () => { const wk = +(document.getElementById('dswB_week')?.value || 0), sel = dswBulkCandidates.filter(x => x.checked), se = document.getElementById('dswBulkSummary'); if (se) se.innerHTML = sel.length ? `Dipilih: <b>${sel.length}</b> item | Total Open Stock: <b>${fmtNum(sel.reduce((a, b) => a + (+b.open_stock || 0), 0))}</b>` : 'Centang minimal 1 baris untuk mengaktifkan tombol Save.'; setDswBulkSaveEnabled(sel.length > 0 && wk > 0, sel.length); };
  window.saveDswBulkSelection = async () => {
    const dt = String(document.getElementById('dswB_date')?.value || new Date().toISOString().slice(0, 10)).trim(), wk = String(document.getElementById('dswB_week')?.value || '').trim();
    const sel = dswBulkCandidates.filter(x => x.checked).map(x => ({ ...x })); if (!wk || +wk <= 0 || !sel.length) return;
    setDswBulkSaveEnabled(false, 0); window.closeDswBulkAddModal(); blankAndShowDswLoading(`Menyimpan ${sel.length} item & memuat data terbaru...`, 'Mengirim ke qmaps-server & menyinkronkan stok...');
    let saved = 0, skipped = 0; const errs = [];
    try {
      for (const it of sel) {
        setDswOverlayState(true, `Menyimpan ${saved + skipped + 1} / ${sel.length} item...`, Math.round(10 + ((saved + skipped) / sel.length) * 60), 'Mengirim ke qmaps-server...');
        try {
          const r = await fetch(API_URL, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ date:dt, week:wk, amo:it.amo||'Banjarmasin', wh:it.wh, program_name:it.program_name, gimmick_name:it.gimmick_name, open_stock:+it.open_stock||0, closing_stock:0 }) });
          const j = await r.json().catch(() => ({})); if (r.status === 409) skipped++; else if (!r.ok || !j?.success) errs.push(it.program_name); else saved++;
        } catch (_) { errs.push(it.program_name); }
      }
    } finally {
      setDswOverlayState(true, 'Memuat data terbaru Dep. Stock Weekly...', 78, 'Mengambil pembaruan tabel...'); animateDswProgressTo(95); await window.loadDepStockWeeklyData(false);
      const sw = document.getElementById('dswScrollContainer'); if (sw) sw.scrollTop = 0;
      window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail:{ week:wk, saved } })); window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated'));
      typeof showToast === 'function' && showToast(errs.length ? `Tersimpan ${saved}, dilewati ${skipped}, gagal ${errs.length}.` : saved ? `Berhasil menambahkan ${saved} item Open Stock ke Week ${wk}!` : `${skipped} item sudah ada di Week ${wk}.`, errs.length ? 'warning' : saved ? 'success' : 'info');
    }
  };

  // Single Edit / Manual Add / Delete Modal
  window.syncDswMasterRef = (autoFill = false) => {
    const wh = normKey(document.getElementById('dswM_wh')?.value), pr = normKey(document.getElementById('dswM_program_name')?.value), gm = normKey(document.getElementById('dswM_gimmick_name')?.value), bn = document.getElementById('dswRefBanner');
    const m = dswMasterRef.find(r => normKey(r.wh) === wh && normKey(r.program_name) === pr && normKey(r.gimmick_name) === gm);
    if (m && bn) { bn.classList.remove('hidden'); bn.innerHTML = `📌 Referensi Stock Reservation: Reservation <b>${fmtNum(m.reservation)}</b> | Realization <b>${fmtNum(m.realization_total)}</b> | <b>Remaining Budget: ${fmtNum(m.remaining_budget)}</b>`; if (autoFill && !dswEditingId) { document.getElementById('dswM_amo').value = m.amo || 'Banjarmasin'; document.getElementById('dswM_open_stock').value = +m.remaining_budget || 0; } }
    else bn?.classList.add('hidden');
    window.recalcDswModal(); window.validateDswModalState();
  };
  window.recalcDswModal = () => {
    const open = +(document.getElementById('dswM_open_stock')?.value || 0), req = +(document.getElementById('dswM_weekly_request')?.value || 0), real = +(document.getElementById('dswM_weekly_realization')?.value || 0), ret = +(document.getElementById('dswM_weekly_return')?.value || 0);
    const opname = (open - req) + ret, rem = req - real, gap = ret === 0 ? (req - (real + rem + ret)) : (ret - rem);
    document.getElementById('dswM_stock_opname').value = opname; document.getElementById('dswM_weekly_remaining').value = rem; document.getElementById('dswM_weekly_gap').value = gap; updateDswModalGapColor(gap);
    const b = document.getElementById('dswM_badges'); if (b) b.innerHTML = `${badgeHtml((opname + rem) > 0 ? 'Available' : 'Out Of Stock', 'status')} ${badgeHtml(gap === 0 ? 'Match' : 'Need Balance', 'balance')} ${badgeHtml(gap === 0 ? 'Match' : (gap < 0 ? 'Less Input' : 'Over Input'), 'balance')}`;
  };
  window.openDswModal = id => {
    dswEditingId = id || null; const row = dswEditingId ? dswRows.find(r => +r.id === +dswEditingId) : null;
    document.getElementById('dswModalTitle').textContent = row ? `✏️ Edit Dep. Stock Weekly #${row.id}` : '+ Add Manual Dep. Stock Weekly';
    const db = document.getElementById('dswDeleteBtn'); if (db) { db.classList.toggle('hidden', !row); db.disabled = false; }
    const fill = (dlId, arr) => { const dl = document.getElementById(dlId); if (dl) dl.innerHTML = [...new Set(arr.filter(Boolean))].sort().map(v => `<option value="${esc(v)}"></option>`).join(''); };
    fill('dswListWh', dswMasterRef.map(r => r.wh)); fill('dswListProg', dswMasterRef.map(r => r.program_name)); fill('dswListGim', dswMasterRef.map(r => r.gimmick_name));
    const def = row || { date:new Date().toISOString().slice(0,10), week:getCurrentWeekNumber(), amo:'Banjarmasin', wh:'', program_name:'', gimmick_name:'', open_stock:0, weekly_request:0, weekly_realization:0, weekly_return:0, closing_stock:0 };
    document.getElementById('dswM_date').value = normDate(def.date); document.getElementById('dswM_week').value = def.week ?? ''; document.getElementById('dswM_amo').value = def.amo ?? '';
    document.getElementById('dswM_wh').value = def.wh ?? ''; document.getElementById('dswM_program_name').value = def.program_name ?? ''; document.getElementById('dswM_gimmick_name').value = def.gimmick_name ?? '';
    document.getElementById('dswM_open_stock').value = def.open_stock ?? 0; document.getElementById('dswM_weekly_request').value = def.weekly_request ?? 0;
    document.getElementById('dswM_weekly_realization').value = def.weekly_realization ?? 0; document.getElementById('dswM_weekly_return').value = def.weekly_return ?? 0; document.getElementById('dswM_closing_stock').value = def.closing_stock ?? 0;
    window.syncDswMasterRef(false); dswInitialSnapshot = getDswFormSnapshot(); setDswSaveEnabled(false);
    const m = document.getElementById('dswModal'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };
  window.closeDswModal = () => { dswInitialSnapshot = ''; dswEditingId = null; setDswSaveEnabled(false); document.getElementById('dswDeleteBtn')?.classList.add('hidden'); const m = document.getElementById('dswModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.deleteDswRow = async () => {
    if (!dswEditingId) return; const row = dswRows.find(r => +r.id === +dswEditingId), lbl = row ? `${row.wh} | Week ${row.week} | ${row.program_name} | ${row.gimmick_name}` : `#${dswEditingId}`;
    if (!confirm(`Hapus data ini?\n\n${lbl}\n\nData yang dihapus dapat diinput ulang melalui + Add Stock.`)) return;
    const tid = dswEditingId; let err = ''; window.closeDswModal(); blankAndShowDswLoading(`Menghapus data #${tid}...`, 'Menghapus dari qmaps-server...');
    try { const r = await fetch(`${API_URL}/${tid}`, { method:'DELETE', headers:{ Authorization:`Bearer ${SYNC_TOKEN}` } }); const j = await r.json().catch(() => ({})); if (!r.ok || !j?.success) err = j?.message || `HTTP ${r.status}`; }
    catch (e) { err = e.message; }
    finally { setDswOverlayState(true, 'Memuat data terbaru...', Math.max(dswCurrentPct, 75), 'Sinkronisasi...'); animateDswProgressTo(95); await window.loadDepStockWeeklyData(false); window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail:{ deletedId:tid } })); window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated')); typeof showToast === 'function' && showToast(err ? 'Gagal menghapus: ' + err : `Data #${tid} berhasil dihapus!`, err ? 'error' : 'success'); }
  };
  window.saveDswForm = async () => {
    if (!window.validateDswModalState()) return typeof showToast === 'function' && showToast('Pastikan field wajib terisi, tidak duplikat, dan ada perubahan data sebelum Save.', 'warning');
    const p = { date:document.getElementById('dswM_date').value, week:document.getElementById('dswM_week').value, amo:document.getElementById('dswM_amo').value.trim(), wh:document.getElementById('dswM_wh').value.trim(), program_name:document.getElementById('dswM_program_name').value.trim(), gimmick_name:document.getElementById('dswM_gimmick_name').value.trim(), open_stock:+document.getElementById('dswM_open_stock').value||0, closing_stock:+document.getElementById('dswM_closing_stock').value||0 };
    const tid = dswEditingId, isE = Boolean(tid); let err = ''; window.closeDswModal(); blankAndShowDswLoading(isE ? 'Menyimpan perubahan...' : 'Menambahkan data...', 'Mengirim ke qmaps-server...');
    try { const r = await fetch(isE ? `${API_URL}/${tid}` : API_URL, { method:isE?'PUT':'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify(p) }); const j = await r.json().catch(() => ({})); if (!r.ok || !j?.success) err = j?.message || `HTTP ${r.status}`; }
    catch (e) { err = e.message; }
    finally { setDswOverlayState(true, 'Memuat data terbaru...', Math.max(dswCurrentPct, 75), 'Sinkronisasi...'); animateDswProgressTo(95); await window.loadDepStockWeeklyData(false); if (!isE) { const sw = document.getElementById('dswScrollContainer'); if (sw) sw.scrollTop = 0; } window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail:{ week:p.week } })); window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated')); typeof showToast === 'function' && showToast(err ? 'Gagal menyimpan: ' + err : (isE ? 'Weekly diperbarui!' : 'Weekly ditambahkan!'), err ? 'error' : 'success'); }
  };

  // Summarize Modal Fullscreen
  window.onDswSumWeekChange = v => { dswSumSelectedWeek = String(v || '').trim(); window.renderDswSummarizeMatrix(); };
  window.openDswSummarizeModal = async () => {
    const m = document.getElementById('dswSummarizeModal'), ld = document.getElementById('dswSumLoading');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); } if (ld) { ld.classList.remove('hidden'); ld.classList.add('flex'); }
    try {
      if (!dswRows.length) { const r = await fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }); if (r.ok) { const j = await r.json(); dswRows = Array.isArray(j.rows) ? j.rows : []; } }
      dswSumWeekOptions = [...new Set(dswRows.map(w => String(+w.week || '')).filter(x => x && x !== '0'))].sort((a, b) => +b - +a);
      dswSumSelectedWeek = getLatestOpenStockWeek();
      const fill = (id, arr, def = 'ALL') => { const e = document.getElementById(id); if (e) { e.innerHTML = '<option value="ALL">ALL</option>' + arr.map(x => `<option value="${esc(x.k ?? x)}">${esc(x.l ?? x)}</option>`).join(''); e.value = def; } };
      fill('dswSum_month', [...new Set(dswRows.map(w => normDate(w.date).slice(5, 7)).filter(Boolean))].sort().map(mm => ({ k:mm, l:monthLabel(mm) })));
      const yrs = [...new Set([currentYearStr, ...dswRows.map(w => normDate(w.date).slice(0, 4)).filter(Boolean)])].sort((a, b) => b.localeCompare(a));
      fill('dswSum_year', yrs, yrs.includes(currentYearStr) ? currentYearStr : 'ALL');
      fill('dswSum_wh', [...new Set(dswRows.map(w => String(w.wh || '').trim()).filter(Boolean))].sort());
      fill('dswSum_program', [...new Set(dswRows.map(w => String(w.program_name || '').trim()).filter(Boolean))].sort());
      const st = document.getElementById('dswSum_status'); if (st) st.value = 'ALL';
      window.renderDswSummarizeMatrix();
    } catch (e) { typeof showToast === 'function' && showToast('Gagal memuat Summarize: ' + e.message, 'error'); }
    finally { if (ld) { ld.classList.add('hidden'); ld.classList.remove('flex'); } }
  };
  window.closeDswSummarizeModal = () => { const m = document.getElementById('dswSummarizeModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };

  function buildDswSummarizeData() {
    const wk = +dswSumSelectedWeek || 0, gv = id => document.getElementById(id)?.value || 'ALL';
    const sm = gv('dswSum_month'), sy = gv('dswSum_year'), sw = gv('dswSum_wh'), sp = gv('dswSum_program'), ss = gv('dswSum_status');
    const fil = dswRows.filter(w => { const dt = normDate(w.date); return (!wk || (+w.week||0)===wk) && (sm==='ALL'||dt.slice(5,7)===sm) && (sy==='ALL'||dt.slice(0,4)===sy) && (sw==='ALL'||normKey(w.wh)===normKey(sw)) && (sp==='ALL'||normKey(w.program_name)===normKey(sp)); });
    const whList = [...new Set(fil.map(w => String(w.wh || '').trim()).filter(Boolean))].sort(), gm = new Map();
    fil.forEach(w => {
      const pk = `${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
      if (!gm.has(pk)) gm.set(pk, { key:pk, program_name:String(w.program_name||'').trim(), gimmick_name:String(w.gimmick_name||'').trim(), byWh:new Map(), totals:{ open:0, req:0, opname:0, real:0, rem:0, ret:0, gap:0, closing:0 } });
      const g = gm.get(pk), wkK = normKey(w.wh), c = g.byWh.get(wkK) || { open:0, req:0, opname:0, real:0, rem:0, ret:0, gap:0, closing:0 };
      const vals = { open:+w.open_stock||0, req:+w.weekly_request||0, opname:+w.stock_opname||0, real:+w.weekly_realization||0, rem:+w.weekly_remaining||0, ret:+w.weekly_return||0, gap:+w.weekly_gap||0, closing:+w.closing_stock||0 };
      Object.keys(vals).forEach(k => { c[k] += vals[k]; g.totals[k] += vals[k]; }); g.byWh.set(wkK, c);
    });
    let groups = [...gm.values()];
    if (ss === 'AVAILABLE') groups = groups.filter(g => (g.totals.opname + g.totals.rem) > 0);
    else if (ss === 'OUT OF STOCK') groups = groups.filter(g => (g.totals.opname + g.totals.rem) <= 0);
    groups.sort((a, b) => ((a.totals.opname+a.totals.rem)>0?0:1) - ((b.totals.opname+b.totals.rem)>0?0:1) || a.program_name.localeCompare(b.program_name) || a.gimmick_name.localeCompare(b.gimmick_name));
    return { whList, groups, wkNum:wk, wkLabel:wk>0?`Wk-${wk}`:'All' };
  }
  window.renderDswSummarizeMatrix = () => {
    const wrap = document.getElementById('dswSummarizeWrap'), meta = document.getElementById('dswSumMetaLabel'); if (!wrap) return;
    const { whList, groups, wkNum, wkLabel } = buildDswSummarizeData();
    if (meta) meta.textContent = `(${groups.filter(g => (g.totals.opname+g.totals.rem)>0).length} Available • ${groups.length} Program/Gimmick • ${whList.length} WH • ${wkLabel})`;
    if (!groups.length) { wrap.innerHTML = '<div class="py-12 text-center text-slate-400 text-[11px] font-semibold">Tidak ada data Dep. Stock Weekly untuk kombinasi filter tersebut.</div>'; return; }
    const sh = ['Open Stock','Request','Stock Opname','Realization','Remaining','Return','Gap','Closing'], ck = ['open','req','opname','real','rem','ret','gap','closing'];
    const issues = []; groups.forEach(g => whList.forEach(w => { const d = g.byWh.get(normKey(w)); if (d && (+d.gap||0)!==0) issues.push({ wh:w, program:g.program_name, gimmick:g.gimmick_name, gap:d.gap }); }));
    const note = !issues.length ? `<div class="sticky left-0 max-w-4xl px-3 py-2 rounded-xs bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-semibold"><b>Note :</b> Seluruh data pada <b>${esc(wkLabel)}</b> sudah <b>MATCH</b>.</div>` : `<div class="sticky left-0 max-w-5xl rounded-xs bg-amber-50 border border-amber-400 text-amber-950 p-2.5 text-[10.5px]"><div class="font-extrabold text-rose-700 mb-1">Note : Ditemukan ${issues.length} item dengan Gap pada ${esc(wkLabel)}</div><ul class="list-disc pl-5 space-y-0.5 text-[10px]">${issues.map(it => `<li><b>${esc(it.wh)}</b> — ${esc(it.program)} (${esc(it.gimmick)}) : Gap <b class="text-rose-700">${fmtNum(it.gap)}</b></li>`).join('')}</ul></div>`;
    wrap.innerHTML = `<table class="border-collapse text-[9.5px] bg-white shadow-sm w-max min-w-full"><thead class="sticky top-0 z-20">
      <tr><th rowspan="2" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-1.5 min-w-[125px] align-middle"><div class="text-[9px] text-sky-200 font-bold">WEEK</div><div class="my-1"><select id="dswSum_week" onchange="onDswSumWeekChange(this.value)" class="w-full px-2 py-0.5 bg-yellow-300 text-slate-900 font-extrabold text-[13px] rounded-xs text-center cursor-pointer border border-yellow-500"><option value="" ${wkNum===0?'selected':''}>ALL</option>${dswSumWeekOptions.map(w => `<option value="${esc(w)}" ${String(wkNum)===String(w)?'selected':''}>${esc(w)}</option>`).join('')}</select></div><div class="text-[8.5px] text-slate-200 font-semibold">${esc(getOpenStockDateForWeek(wkNum))}</div></th>${groups.map(g => `<th colspan="8" class="border border-slate-400 ${(g.totals.opname+g.totals.rem)>0?'bg-sky-700 text-white':'bg-[#166534] text-yellow-200'} text-[9.5px] font-extrabold py-0.5">${(g.totals.opname+g.totals.rem)>0?'AVAILABLE':'OUT OF STOCK'}</th>`).join('')}</tr>
      <tr>${groups.map(g => `<th colspan="8" class="border border-slate-400 ${g.totals.gap===0?'bg-[#22C55E]':'bg-amber-400'} text-slate-900 text-[9.5px] font-extrabold py-0.5">${g.totals.gap===0?'MATCH':'NEED BALANCE'}</th>`).join('')}</tr>
      <tr><th rowspan="3" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-2 text-[10px] font-extrabold align-middle">WH NAME</th>${groups.map(g => `<th colspan="8" class="border border-slate-400 bg-[#0B2545] text-white text-[10px] font-extrabold px-2 py-1 whitespace-nowrap">${esc(g.program_name)}</th>`).join('')}</tr>
      <tr>${groups.map(g => `<th colspan="8" class="border border-slate-400 bg-[#133C55] text-yellow-300 text-[9.5px] font-bold px-2 py-0.5 whitespace-nowrap">${esc(g.gimmick_name)}</th>`).join('')}</tr>
      <tr>${groups.map(() => sh.map(x => `<th class="border border-slate-400 bg-[#1D3557] text-amber-200 text-[8.5px] font-bold px-1 py-1 min-w-[58px]">${x}</th>`).join('')).join('')}</tr>
    </thead><tbody>
      ${whList.map((w, i) => `<tr class="${i%2?'bg-[#60A5FA]/50':'bg-[#93C5FD]/55'} hover:bg-sky-200 text-[9.5px]"><td class="sticky left-0 z-10 border border-slate-400 bg-[#E2E8F0] px-2 py-1 font-bold text-slate-900 whitespace-nowrap">${esc(w)}</td>${groups.map(g => { const d = g.byWh.get(normKey(w)) || {}; return ck.map(k => `<td class="border border-slate-300 px-1.5 py-1 text-right tabular-nums whitespace-nowrap ${k==='gap'&&(d[k]||0)!==0?'font-bold text-rose-700':'text-slate-900'}">${fmtSumNum(d[k]||0)}</td>`).join(''); }).join('')}</tr>`).join('')}
      <tr class="bg-[#0B2545] text-white text-[9.5px]"><td class="sticky left-0 z-10 border border-slate-500 bg-[#0B2545] px-2 py-1 font-extrabold">TOTAL</td>${groups.map(g => ck.map(k => `<td class="border border-slate-400 px-1.5 py-1 text-right font-extrabold tabular-nums text-white whitespace-nowrap">${fmtSumNum(g.totals[k])}</td>`).join('')).join('')}</tr>
    </tbody></table>${note}`;
  };
  window.exportDswSummarizeExcel = async () => {
    const { whList, groups, wkLabel } = buildDswSummarizeData(); if (!groups.length) return;
    if (typeof XLSX === 'undefined') await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js'); if (typeof XLSX === 'undefined') return;
    const sh = ['Open Stock','Request','Stock Opname','Realization','Remaining','Return','Gap','Closing'], ck = ['open','req','opname','real','rem','ret','gap','closing'], rp = ['WH NAME'], rg = [''], rs = [''];
    groups.forEach(g => sh.forEach((s, i) => { rp.push(i===0?g.program_name:''); rg.push(i===0?g.gimmick_name:''); rs.push(s); }));
    const data = whList.map(w => [w, ...groups.flatMap(g => ck.map(k => +((g.byWh.get(normKey(w))||{})[k])||0))]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([rp, rg, rs, ...data, ['TOTAL', ...groups.flatMap(g => ck.map(k => +g.totals[k]||0))]]), 'Summarize_Weekly');
    XLSX.writeFile(wb, `Dep_Stock_Weekly_Summarize_${wkLabel}_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  // Lazy Load Render per 50 baris
  const buildDswRowHtml = (r, i, prev) => {
    const wk = +r.week||0, isL = dswLatestWeekNum > 0 && wk === dswLatestWeekNum, brd = (i > 0 && wk !== (+prev?.week||0)) ? 'border-t-2 border-slate-400' : '';
    return `<tr ondblclick="openDswModal(${+r.id})" class="${isL?'bg-emerald-50/90':'bg-slate-100/80'} ${brd} hover:bg-blue-100/70 cursor-pointer" title="Double-click untuk Edit / Delete"><td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 ${isL?'bg-emerald-100 text-emerald-900':'bg-slate-200 text-slate-700'} font-bold align-middle">${i+1}</td>${COLUMNS.map(c => `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${c.wrap?'whitespace-normal break-words leading-tight':'whitespace-nowrap'} ${c.key==='weekly_gap'&&(Number(r[c.key])||0)!==0?'text-rose-600 font-extrabold':''}" title="${esc(r[c.key]??'-')}">${c.badge?badgeHtml(r[c.key],c.badge):c.isNum?fmtNum(r[c.key]):esc(r[c.key]||'-')}</td>`).join('')}</tr>`;
  };
  const updateDswLazyCountLabel = () => { const c = document.getElementById('dswCountLabel'); if (c) c.textContent = dswRenderedCount < dswFiltered.length ? `(tampil ${dswRenderedCount.toLocaleString('id-ID')} / ${dswFiltered.length.toLocaleString('id-ID')} rows • scroll ke bawah untuk muat 50 baris berikutnya)` : `(${dswFiltered.length.toLocaleString('id-ID')} / ${dswRows.length.toLocaleString('id-ID')} rows)`; };
  function appendNextDswRows(batch = DSW_RENDER_BATCH) {
    const tb = document.getElementById('dswTableBody'); if (!tb || dswRenderedCount >= dswFiltered.length) return;
    document.getElementById('dswLazySentinel')?.remove();
    const end = Math.min(dswFiltered.length, dswRenderedCount + batch); let html = '';
    for (let i = dswRenderedCount; i < end; i++) html += buildDswRowHtml(dswFiltered[i], i, i > 0 ? dswFiltered[i - 1] : null);
    dswRenderedCount = end; if (html) tb.insertAdjacentHTML('beforeend', html);
    if (dswRenderedCount < dswFiltered.length) tb.insertAdjacentHTML('beforeend', `<tr id="dswLazySentinel"><td colspan="${COLUMNS.length + 1}" class="py-2 text-center text-[10px] font-semibold text-slate-500 bg-slate-50">Scroll ke bawah untuk memuat 50 baris berikutnya (${(dswFiltered.length - dswRenderedCount).toLocaleString('id-ID')} baris tersisa)...</td></tr>`);
    updateDswLazyCountLabel();
  }
  function bindDswScrollLazyLoad() {
    if (dswScrollBound) return; const w = document.getElementById('dswScrollContainer'); if (!w) return;
    w.addEventListener('scroll', () => { if (dswRenderedCount < dswFiltered.length && w.scrollTop + w.clientHeight >= w.scrollHeight - 160) appendNextDswRows(DSW_RENDER_BATCH); }, { passive:true }); dswScrollBound = true;
  }

  async function preloadDswFilterOptions() {
    try {
      const [wR, rR] = await Promise.all([fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${RES_API_URL}?_t=${Date.now()}`, { cache:'no-store' })]);
      if (wR.ok) { const j = await wR.json(); dswRows = Array.isArray(j.rows) ? j.rows : []; dswLatestWeekNum = dswRows.reduce((m, r) => Math.max(m, +r.week || 0), 0); }
      if (rR.ok) { const j = await rR.json(); dswMasterRef = Array.isArray(j.rows) ? j.rows : []; }
      dswLastResCheckAt = Date.now(); updateAddStockButtonVisibility(); refreshAllDswFilterOptions();
    } catch (_) {}
  }

  window.loadDepStockWeeklyData = async (showNotif = false) => {
    window.closeAllDswMultiDropdowns(); dswHasInquired = true; setDswEmptyStateVisible(false);
    setDswOverlayState(true, 'Memuat Dep. Stock Weekly...', Math.max(dswCurrentPct, 25), 'Menarik data dari qmaps-server...'); animateDswProgressTo(92);
    try {
      const [wR, rR] = await Promise.all([fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${RES_API_URL}?_t=${Date.now()}`, { cache:'no-store' })]);
      const wJ = await wR.json(), rJ = rR.ok ? await rR.json() : { rows:[] };
      dswRows = Array.isArray(wJ.rows) ? wJ.rows : []; dswMasterRef = Array.isArray(rJ.rows) ? rJ.rows : [];
      dswLatestWeekNum = dswRows.reduce((m, r) => Math.max(m, +r.week || 0), 0); dswLastResCheckAt = Date.now();
      updateAddStockButtonVisibility(); refreshAllDswFilterOptions(); window.applyDepStockWeeklyFilters();
      if (showNotif && typeof showToast === 'function') showToast(`Berhasil memuat ${dswRows.length.toLocaleString('id-ID')} baris Dep. Stock Weekly.`, 'success');
    } catch (e) { typeof showToast === 'function' && showToast('Error Weekly: ' + e.message, 'error'); }
    finally { stopDswProgressTimer(); setDswOverlayState(true, 'Data siap ditampilkan!', 100, 'Sinkronisasi selesai.'); await new Promise(r => setTimeout(r, 160)); setDswOverlayState(false); }
  };

  window.applyDepStockWeeklyFilters = () => {
    const sD = (document.getElementById('dswF_startDate')?.value || '').trim(), eD = (document.getElementById('dswF_endDate')?.value || '').trim();
    dswFiltered = dswRows.filter(r => {
      const dt = normDate(r.date), yr = dt.slice(0, 4), mo = dt.slice(5, 7), wk = String(+r.week || '');
      return matchMulti('amo', r.amo) && matchMulti('wh', r.wh) && matchMulti('program', r.program_name) && matchMulti('gimmick', r.gimmick_name) && (!DSW_MULTI_FILTERS.week.selected.size || DSW_MULTI_FILTERS.week.selected.has(wk)) && (!DSW_MULTI_FILTERS.month.selected.size || DSW_MULTI_FILTERS.month.selected.has(mo)) && (!DSW_MULTI_FILTERS.year.selected.size || !yr || DSW_MULTI_FILTERS.year.selected.has(yr)) && (!sD || dt >= sD) && (!eD || dt <= eD);
    }).sort((a, b) => ((+b.week||0) - (+a.week||0)) || String(a.wh||'').localeCompare(String(b.wh||''), 'id', { sensitivity:'base' }) || String(a.status||'').localeCompare(String(b.status||''), 'id', { sensitivity:'base' }) || normDate(b.date).localeCompare(normDate(a.date)) || ((+b.id||0) - (+a.id||0)));
    const tb = document.getElementById('dswTableBody'); if (!tb) return; tb.innerHTML = ''; dswRenderedCount = 0;
    if (!dswFiltered.length) { tb.innerHTML = `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Dep. Stock Weekly yang cocok.</td></tr>`; return updateDswLazyCountLabel(); }
    const w = document.getElementById('dswScrollContainer'); if (w) w.scrollTop = 0; bindDswScrollLazyLoad(); appendNextDswRows(DSW_RENDER_BATCH);
  };

  window.exportDepStockWeeklyExcel = async () => {
    if (!dswFiltered.length) return;
    if (typeof XLSX === 'undefined') await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js'); if (typeof XLSX === 'undefined') return;
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No', ...COLUMNS.map(c => c.label)], ...dswFiltered.map((r, i) => [i + 1, ...COLUMNS.map(c => r[c.key] ?? '')])]), 'Dep_Stock_Weekly');
    XLSX.writeFile(wb, `Dep_Stock_Weekly_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };
  window.printDepStockWeeklyPdf = () => {
    if (!dswFiltered.length) return; const w = window.open('', '_blank', 'width=1200,height=800'); if (!w) return;
    w.document.write(`<!doctype html><html><head><title>Dep. Stock Weekly</title><style>@page{size:landscape;margin:8mm;}body{font-family:Arial,sans-serif;font-size:8.5px;}h2{margin:0 0 6px;color:#1E3A5F;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #999;padding:3px 4px;}th{background:#1E3A5F;color:#fff;}tr:nth-child(even) td{background:#f3f6fa;}</style></head><body><h2>Q-MAPS — Dep. Stock Weekly</h2><table><thead><tr>${['No',...COLUMNS.map(c=>c.label)].map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${dswFiltered.map((r,i)=>`<tr><td style="text-align:center;">${i+1}</td>${COLUMNS.map(c=>`<td style="text-align:${c.align};${c.key==='weekly_gap'&&(Number(r[c.key])||0)!==0?'color:#e11d48;font-weight:bold;':''}">${c.isNum?fmtNum(r[c.key]):esc(r[c.key]||'-')}</td>`).join('')}</tr>`).join('')}</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>`);
    w.document.close();
  };
  window.addEventListener('qmaps:stock-reservation-updated', () => window.refreshDswAddStockStatus(true));
  window.addEventListener('focus', () => { const s = document.getElementById('tab-dep-stock-weekly'); if (s && !s.classList.contains('hidden')) window.refreshDswAddStockStatus(false); });
  window.mountDepStockWeeklyView = async () => {
    injectSection(); const sec = document.getElementById('tab-dep-stock-weekly'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SMSRA002M2] Master Program MNT. > Dep. Stock Weekly';
    setDswEmptyStateVisible(!dswHasInquired); await preloadDswFilterOptions();
  };
})();