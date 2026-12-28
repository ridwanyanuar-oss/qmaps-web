// =========================================================================
// QMAPS MODULE: DEP. STOCK DAILY (#tab-dep-stock-daily) — STANDALONE qmaps-server
// File: qmaps/js/dep-stock-daily-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_DEP_STOCK_DAILY_LOADED__) return;
  window.__QMAPS_DEP_STOCK_DAILY_LOADED__ = true;

  const API_URL = '/api/dep_stock_daily', WEEKLY_API_URL = '/api/dep_stock_weekly', ORG_API_URL = '/api/org-structure', SYNC_TOKEN = 'QMAPS_SYNC_2027';
  const EDITABLE_INPUT_CLS = 'bg-emerald-50 border border-emerald-500 text-emerald-950 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-600';
  const READONLY_INPUT_CLS = 'bg-slate-100 border border-slate-300 text-slate-600 cursor-not-allowed';
  const DSD_RENDER_BATCH = 50, MONTH_NAMES = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const EDITABLE_IDS = ['dsdM_date','dsdM_week','dsdM_amo','dsdM_wh','dsdM_region','dsdM_program_name','dsdM_gimmick_name','dsdM_request','dsdM_return_qty'];

  let dsdRows = [], dsdFiltered = [], dsdOrgUsers = [], dsdWeeklyRows = [], dsdEditingId = null, dsdInitialSnapshot = '', dsdActiveWeeklyLimit = null;
  let dsdIsPrevWeekLocked = false, dsdBulkCandidates = [], dsdProgressTimer = null, dsdCurrentPct = 0, dsdHasInquired = false, dsdLatestWeekNum = 0;
  let dsdRenderedCount = 0, dsdScrollBound = false, dsdSumWeekOptions = [], dsdSumSelectedWeek = '';

  const getTodayYm = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`; };
  const formatMonthYearLabel = ym => { const m = String(ym || '').match(/^(\d{4})-(\d{2})$/); if (!m) return ym; const i = +m[2] - 1; return `${i >= 0 && i < 12 ? MONTH_NAMES[i] : m[2]} ${m[1]}`; };
  const todayYm = getTodayYm();

  const DSD_MULTI_FILTERS = {
    amo: { id:'dsdF_amo', label:'Amo', options:[], selected:new Set(), search:'' },
    wh: { id:'dsdF_wh', label:'Wh', options:[], selected:new Set(), search:'' },
    region: { id:'dsdF_region', label:'Region', options:[], selected:new Set(), search:'' },
    leader: { id:'dsdF_leader', label:'Leader', options:[], selected:new Set(), search:'' },
    program: { id:'dsdF_program', label:'Program', options:[], selected:new Set(), search:'' },
    gimmick: { id:'dsdF_gimmick', label:'Gimmick', options:[], selected:new Set(), search:'' },
    week: { id:'dsdF_week', label:'Week', options:[], selected:new Set(), search:'' },
    monthYear: { id:'dsdF_monthYear', label:'Month/Year', options:[], selected:new Set(), search:'' }
  };

  const COLUMNS = [
    { key:'date', label:'Date', width:'74px', align:'center' }, { key:'week', label:'Week', width:'40px', align:'center' },
    { key:'amo', label:'Amo', width:'72px', align:'left', wrap:true }, { key:'wh', label:'Wh', width:'82px', align:'left', wrap:true },
    { key:'region', label:'Region', width:'52px', align:'center' }, { key:'sr_name', label:'Sr Name', width:'105px', align:'left', wrap:true },
    { key:'leader_name', label:'Leader Name', width:'95px', align:'left', wrap:true }, { key:'program_name', label:'Program Name', width:'125px', align:'left', wrap:true },
    { key:'gimmick_name', label:'Gimmick Name', width:'115px', align:'left', wrap:true }, { key:'request', label:'Request', width:'56px', align:'right', isNum:true },
    { key:'realization', label:'Realization', width:'60px', align:'right', isNum:true }, { key:'remaining', label:'Remaining', width:'58px', align:'right', isNum:true },
    { key:'return_qty', label:'Return', width:'52px', align:'right', isNum:true }, { key:'gap', label:'Gap', width:'48px', align:'right', isNum:true },
    { key:'status', label:'Status', width:'68px', align:'center', badge:'status' }
  ];

  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const normKey = v => String(v || '').trim().toUpperCase();
  const toProperWh = v => String(v || '').trim().toLowerCase().replace(/(^|[\s_\-\/])([a-z])/g, (_, s, c) => s + c.toUpperCase());
  const getUniqueProperWhList = vals => { const m = new Map(); (vals || []).forEach(r => { const c = toProperWh(r); if (c && !m.has(normKey(c))) m.set(normKey(c), c); }); return [...m.values()].sort((a, b) => a.localeCompare(b, 'id', { sensitivity:'base' })); };
  const fmtNum = v => (Number(v) || 0).toLocaleString('id-ID');
  const fmtSumNum = v => { const n = Number(v) || 0; return n === 0 ? '-' : n.toLocaleString('id-ID'); };
  const normDate = v => { const s = String(v || '').trim().split(' ')[0]; if (!s || s === '-') return ''; if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}` : s; };
  const formatDateDisplay = iso => { const m = normDate(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (normDate(iso) || '-'); };
  const getCurrentWeekNumber = () => { const n = new Date(), d = new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); const ys = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.ceil((((d - ys) / 86400000) + 1) / 7); };
  const makeUniqueKey = (reg, wk, prog, gim) => `${normKey(reg)}||${String(Number(String(wk || '').trim()) || String(wk || '').trim())}||${normKey(prog)}||${normKey(gim)}`;
  const badgeHtml = (val, type) => { const s = String(val || '-').trim(), u = s.toUpperCase(); if (type !== 'status') return esc(s); const ok = ['BALANCE','MATCH','AVAILABLE'].includes(u); return `<span class="inline-block px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-rose-100 text-rose-700 border-rose-300'} border text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`; };

  function setDsdEmptyStateVisible(show) {
    const em = document.getElementById('dsdEmptyState'), sb = document.getElementById('dsdScrollContainer');
    if (em) { em.classList.toggle('hidden', !show); em.style.display = show ? 'flex' : 'none'; }
    if (sb) sb.classList.toggle('hidden', show);
  }

  // Dropdown Multi-Select Searchable
  const buildMultiSelectHtml = k => {
    const c = DSD_MULTI_FILTERS[k];
    return `<div class="relative w-full" data-dsd-ms="${k}"><button type="button" id="${c.id}_btn" onclick="toggleDsdMultiDropdown('${k}',event)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800 flex items-center justify-between gap-1 text-left cursor-pointer"><span id="${c.id}_label" class="truncate">ALL</span><svg class="w-3 h-3 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg></button><div id="${c.id}_panel" onclick="event.stopPropagation()" class="hidden absolute left-0 right-0 top-full mt-0.5 z-[1200] bg-white border border-slate-400 rounded-xs shadow-lg p-1.5 min-w-[185px]"><input type="text" id="${c.id}_search" placeholder="Cari ${esc(c.label)}..." oninput="filterDsdMultiOptions('${k}',this.value)" class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500"/><div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold"><button type="button" onclick="selectAllDsdMulti('${k}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button><button type="button" onclick="clearDsdMulti('${k}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button></div><div id="${c.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div></div></div>`;
  };
  function updateDsdMultiLabel(k) {
    const c = DSD_MULTI_FILTERS[k], l = document.getElementById(`${c.id}_label`); if (!l) return;
    if (!c.selected.size) { const q = String(c.search || '').trim(); l.textContent = q ? `"${q}"` : 'ALL'; l.title = q ? `Pencarian manual: ${q}` : 'ALL'; }
    else if (c.selected.size === 1) { const ok = [...c.selected][0], t = c.options.find(o => o.key === ok)?.label || ok; l.textContent = t; l.title = t; }
    else { l.textContent = `${c.selected.size} dipilih`; l.title = c.options.filter(o => c.selected.has(o.key)).map(o => o.label).join(', '); }
  }
  function renderDsdMultiOptions(k) {
    const c = DSD_MULTI_FILTERS[k], le = document.getElementById(`${c.id}_list`); if (!le) return;
    const q = String(c.search || '').trim().toUpperCase(), vis = q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q)) : c.options;
    le.innerHTML = vis.length ? vis.map(o => `<label class="flex items-center gap-1.5 px-1 py-0.5 rounded-xs hover:bg-slate-100 cursor-pointer select-none"><input type="checkbox" ${c.selected.has(o.key)?'checked':''} onchange="onDsdMultiCheckChange('${k}','${esc(o.key)}',this.checked)" class="cursor-pointer shrink-0"/><span class="truncate" title="${esc(o.label)}">${esc(o.label)}</span></label>`).join('') : '<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>';
  }
  function populateMultiFilter(k, entries, mode = 'asc') {
    const c = DSD_MULTI_FILTERS[k]; if (!c) return;
    const m = new Map(); (entries || []).forEach(it => { const key = typeof it === 'object' ? String(it.key ?? '') : String(it ?? '').trim(), lbl = typeof it === 'object' ? String(it.label ?? key) : String(it ?? '').trim(); if (key && !m.has(key)) m.set(key, lbl || key); });
    const arr = [...m.entries()].map(([key, label]) => ({ key, label }));
    if (mode === 'num') arr.sort((a, b) => (Number(a.key) || 0) - (Number(b.key) || 0));
    else if (mode === 'desc') arr.sort((a, b) => b.key.localeCompare(a.key));
    else arr.sort((a, b) => a.label.localeCompare(b.label, 'id', { sensitivity:'base' }));
    c.options = arr; for (const key of [...c.selected]) if (!m.has(key)) c.selected.delete(key);
    updateDsdMultiLabel(k); renderDsdMultiOptions(k);
  }
  function refreshAllDsdFilterOptions() {
    populateMultiFilter('amo', dsdRows.map(r => r.amo));
    populateMultiFilter('wh', getUniqueProperWhList(dsdRows.map(r => r.wh)));
    populateMultiFilter('region', dsdRows.map(r => r.region));
    populateMultiFilter('leader', dsdRows.map(r => r.leader_name));
    populateMultiFilter('program', dsdRows.map(r => r.program_name));
    populateMultiFilter('gimmick', dsdRows.map(r => r.gimmick_name));
    populateMultiFilter('week', dsdRows.map(r => String(Number(r.week) || '')).filter(x => x && x !== '0'), 'num');
    populateMultiFilter('monthYear', [...new Set([todayYm, ...dsdRows.map(r => (r.ym || normDate(r.date).slice(0, 7))).filter(Boolean)])].map(ym => ({ key:ym, label:formatMonthYearLabel(ym) })), 'desc');
  }
  window.closeAllDsdMultiDropdowns = () => Object.values(DSD_MULTI_FILTERS).forEach(c => document.getElementById(`${c.id}_panel`)?.classList.add('hidden'));
  window.toggleDsdMultiDropdown = (k, e) => { e?.stopPropagation(); const c = DSD_MULTI_FILTERS[k], p = c && document.getElementById(`${c.id}_panel`); if (!p) return; const h = p.classList.contains('hidden'); window.closeAllDsdMultiDropdowns(); if (h) { p.classList.remove('hidden'); document.getElementById(`${c.id}_search`)?.focus(); } };
  window.filterDsdMultiOptions = (k, t) => { const c = DSD_MULTI_FILTERS[k]; if (c) { c.search = String(t || ''); updateDsdMultiLabel(k); renderDsdMultiOptions(k); if (dsdHasInquired) window.applyDepStockDailyFilters(); } };
  window.onDsdMultiCheckChange = (k, key, chk) => { const c = DSD_MULTI_FILTERS[k]; if (c) { chk ? c.selected.add(key) : c.selected.delete(key); updateDsdMultiLabel(k); if (dsdHasInquired) window.applyDepStockDailyFilters(); } };
  window.selectAllDsdMulti = k => { const c = DSD_MULTI_FILTERS[k]; if (!c) return; const q = String(c.search || '').trim().toUpperCase(); (q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q)) : c.options).forEach(o => c.selected.add(o.key)); updateDsdMultiLabel(k); renderDsdMultiOptions(k); if (dsdHasInquired) window.applyDepStockDailyFilters(); };
  window.clearDsdMulti = k => { const c = DSD_MULTI_FILTERS[k]; if (!c) return; c.selected.clear(); c.search = ''; const s = document.getElementById(`${c.id}_search`); if (s) s.value = ''; updateDsdMultiLabel(k); renderDsdMultiOptions(k); if (dsdHasInquired) window.applyDepStockDailyFilters(); };
  document.addEventListener('click', () => window.closeAllDsdMultiDropdowns());
  const matchMulti = (k, raw, ci = false) => { const c = DSD_MULTI_FILTERS[k], s = String(raw ?? '').trim(); if (c.selected.size > 0) return ci ? [...c.selected].some(x => normKey(x) === normKey(s)) : c.selected.has(s); const q = String(c.search || '').trim().toUpperCase(); return !q || s.toUpperCase().includes(q); };

  // Lock Read-Only Week Lampau
  function applyDsdPrevWeekLock(isLocked) {
    dsdIsPrevWeekLocked = Boolean(isLocked);
    const cfgs = [
      ['dsdM_date','dsdLbl_date','w-full px-2 py-1 rounded-xs font-semibold ','Date','Date (Locked)',false],
      ['dsdM_week','dsdLbl_week','w-full px-2 py-1 rounded-xs font-bold ','Week <span class="text-rose-600">*</span>','Week (Locked)',false],
      ['dsdM_amo','dsdLbl_amo','w-full px-2 py-1 rounded-xs font-semibold ','Amo','Amo (Locked)',false],
      ['dsdM_wh','dsdLbl_wh','w-full px-2 py-1 rounded-xs font-bold ','Wh <span class="text-rose-600">*</span>','Wh (Locked)',true],
      ['dsdM_region','dsdLbl_region','w-full px-2 py-1 rounded-xs font-bold ','Region <span class="text-rose-600">*</span>','Region (Locked)',true],
      ['dsdM_program_name','dsdLbl_program_name','w-full px-2 py-1 rounded-xs font-semibold ','Program Name <span class="text-rose-600">*</span>','Program Name (Locked)',true],
      ['dsdM_gimmick_name','dsdLbl_gimmick_name','w-full px-2 py-1 rounded-xs font-semibold ','Gimmick Name <span class="text-rose-600">*</span>','Gimmick Name (Locked)',true],
      ['dsdM_request','dsdLbl_request','w-full px-2 py-1 rounded-xs font-extrabold ','Request <span class="text-rose-600">*</span>','Request (Locked)',false],
      ['dsdM_return_qty','dsdLbl_return_qty','w-full px-2 py-1 rounded-xs font-extrabold ','Return (Manual)','Return (Locked)',false]
    ];
    cfgs.forEach(([id, lid, base, nTxt, lTxt, isSel]) => {
      const el = document.getElementById(id), lbl = document.getElementById(lid);
      if (el) { if (!isSel) el.readOnly = dsdIsPrevWeekLocked; el.disabled = dsdIsPrevWeekLocked; el.className = base + (dsdIsPrevWeekLocked ? READONLY_INPUT_CLS : EDITABLE_INPUT_CLS); }
      if (lbl) { lbl.innerHTML = dsdIsPrevWeekLocked ? lTxt : nTxt; lbl.className = 'block font-bold mb-0.5 ' + (dsdIsPrevWeekLocked ? 'text-slate-600' : 'text-emerald-800'); }
    });
    const lb = document.getElementById('dsdLockBanner'), db = document.getElementById('dsdDeleteBtn'), te = document.getElementById('dsdModalTitle');
    if (lb) { lb.classList.toggle('hidden', !dsdIsPrevWeekLocked); if (dsdIsPrevWeekLocked) lb.innerHTML = `🔒 <b>Week ${esc(document.getElementById('dsdM_week')?.value || '')} (Week Sudah Lewat):</b> Seluruh kolom dikunci otomatis (<b>read-only</b>) dan data tidak dapat diubah atau dihapus.`; }
    if (db) { const show = Boolean(dsdEditingId) && !dsdIsPrevWeekLocked; db.classList.toggle('hidden', !show); db.disabled = !show; }
    if (te && dsdEditingId) te.textContent = dsdIsPrevWeekLocked ? `🔒 View Dep. Stock Daily #${dsdEditingId} (Read-Only)` : `✏️ Edit Dep. Stock Daily #${dsdEditingId}`;
    if (dsdIsPrevWeekLocked) setDsdSaveEnabled(false);
  }
  function ensureSelectHasValue(sel, val) {
    if (!sel || !val) return; const t = normKey(val);
    if (![...sel.options].some(o => normKey(o.value) === t)) { const o = document.createElement('option'); o.value = val; o.textContent = val; sel.appendChild(o); }
    const m = [...sel.options].find(o => normKey(o.value) === t); if (m) sel.value = m.value;
  }

  // Loading Progress Overlay
  const stopDsdProgressTimer = () => { if (dsdProgressTimer) { clearInterval(dsdProgressTimer); dsdProgressTimer = null; } };
  const dswStepText = pct => pct >= 75 ? 'Menyusun tabel...' : 'Sinkronisasi qmaps-server...';
  function setDsdOverlayState(show, msg = 'Memuat Dep. Stock Daily...', pct = null, sub = '') {
    const ov = document.getElementById('dsdLoadingOverlay'); if (!ov) return;
    const te = document.getElementById('dsdLoadingTitle'), se = document.getElementById('dsdLoadingSub'), st = document.getElementById('dsdLoadingStep'), pe = document.getElementById('dsdLoadingPct'), be = document.getElementById('dsdLoadingBar');
    if (!show) { stopDsdProgressTimer(); dsdCurrentPct = 0; if (be) be.style.width = '0%'; if (pe) pe.textContent = '0%'; ov.classList.add('hidden'); ov.classList.remove('flex'); return; }
    ov.classList.remove('hidden'); ov.classList.add('flex');
    if (te && msg) te.textContent = msg; if (se && sub) se.textContent = sub;
    if (pct !== null && Number.isFinite(+pct)) { dsdCurrentPct = Math.max(0, Math.min(100, Math.round(+pct))); if (be) be.style.width = `${dsdCurrentPct}%`; if (pe) pe.textContent = `${dsdCurrentPct}%`; if (st) st.textContent = dsdCurrentPct >= 100 ? 'Selesai!' : dswStepText(dsdCurrentPct); }
  }
  function animateDsdProgressTo(max = 88) {
    stopDsdProgressTimer();
    dsdProgressTimer = setInterval(() => {
      if (dsdCurrentPct >= max) return; dsdCurrentPct = Math.min(max, dsdCurrentPct + (dsdCurrentPct < 45 ? 4 : dsdCurrentPct < 70 ? 2 : 1));
      const pe = document.getElementById('dsdLoadingPct'), be = document.getElementById('dsdLoadingBar'), st = document.getElementById('dsdLoadingStep');
      if (be) be.style.width = `${dsdCurrentPct}%`; if (pe) pe.textContent = `${dsdCurrentPct}%`; if (st && dsdCurrentPct < 100) st.textContent = dswStepText(dsdCurrentPct);
    }, 180);
  }
  function blankAndShowDsdLoading(msg = 'Memuat data terbaru Dep. Stock Daily...', sub = 'Mohon tunggu, jangan tutup halaman ini...') {
    setDsdEmptyStateVisible(false); const tb = document.getElementById('dsdTableBody'), c = document.getElementById('dsdCountLabel');
    if (tb) tb.innerHTML = ''; if (c) c.textContent = '(loading...)'; setDsdOverlayState(true, msg, 8, sub); animateDsdProgressTo(85);
  }

  // Cascading Logic Single Modal
  const getAvailableWeeklyFor = (whVal, wkVal) => {
    const wh = normKey(whVal), wk = String(Number(String(wkVal || '').trim()) || '');
    return dsdWeeklyRows.filter(w => { const ok = normKey(w.status) === 'AVAILABLE' || ((Number(w.stock_opname) || 0) + (Number(w.weekly_remaining) || 0)) > 0; return ok && (!wh || normKey(w.wh) === wh) && (!wk || String(Number(String(w.week || '').trim()) || '') === wk); });
  };
  const getMaxAvailFromWeekly = w => { const r = Number(w.weekly_remaining) || 0; return r > 0 ? r : Math.max(0, Number(w.stock_opname) || 0); };

  window.onDsdWhChange = (preserve = false) => {
    const wh = normKey(document.getElementById('dsdM_wh')?.value), rs = document.getElementById('dsdM_region'); if (!rs) return;
    const prev = preserve ? normKey(rs.value) : '', list = [...new Set(dsdOrgUsers.filter(u => !wh || normKey(u.wh) === wh).map(u => String(u.region || '').trim().toUpperCase()).filter(Boolean))].sort();
    if (prev && !list.includes(prev)) list.unshift(prev);
    rs.innerHTML = `<option value="">-- Pilih Region --</option>` + list.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
    rs.value = prev && list.includes(prev) ? prev : ''; window.onDsdRegionChange(); window.onDsdWeekOrWhRefreshPrograms(preserve);
  };
  window.onDsdRegionChange = () => {
    const rv = normKey(document.getElementById('dsdM_region')?.value), wv = normKey(document.getElementById('dsdM_wh')?.value);
    const sr = document.getElementById('dsdM_sr_name'), ld = document.getElementById('dsdM_leader_name'), am = document.getElementById('dsdM_amo');
    const u = rv ? (dsdOrgUsers.find(x => normKey(x.region) === rv && (!wv || normKey(x.wh) === wv)) || dsdOrgUsers.find(x => normKey(x.region) === rv)) : null;
    if (sr) sr.value = u ? (u.name_sr || u.name || '') : ''; if (ld) ld.value = u ? (u.leader || '') : ''; if (u && am && !am.value && u.amo) am.value = u.amo;
    window.validateDsdModalState();
  };
  window.onDsdWeekOrWhRefreshPrograms = (preserve = false) => {
    const wk = Number(document.getElementById('dsdM_week')?.value || 0), cw = getCurrentWeekNumber();
    if (dsdEditingId && wk > 0 && wk < cw) applyDsdPrevWeekLock(true); else if (dsdEditingId && wk >= cw) applyDsdPrevWeekLock(false);
    const ps = document.getElementById('dsdM_program_name'); if (!ps) return;
    const prev = preserve ? String(ps.value || '').trim() : '', progs = [...new Set(getAvailableWeeklyFor(document.getElementById('dsdM_wh')?.value, document.getElementById('dsdM_week')?.value).map(w => String(w.program_name || '').trim()).filter(Boolean))].sort();
    if (prev && !progs.some(p => normKey(p) === normKey(prev))) progs.unshift(prev);
    ps.innerHTML = `<option value="">-- Pilih Program (Available) --</option>` + progs.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
    prev ? ensureSelectHasValue(ps, prev) : (ps.value = ''); window.onDsdProgramChange(preserve);
  };
  window.onDsdProgramChange = (preserve = false) => {
    const pv = normKey(document.getElementById('dsdM_program_name')?.value), gs = document.getElementById('dsdM_gimmick_name'); if (!gs) return;
    const prev = preserve ? String(gs.value || '').trim() : '', gims = [...new Set(getAvailableWeeklyFor(document.getElementById('dsdM_wh')?.value, document.getElementById('dsdM_week')?.value).filter(w => !pv || normKey(w.program_name) === pv).map(w => String(w.gimmick_name || '').trim()).filter(Boolean))].sort();
    if (prev && !gims.some(g => normKey(g) === normKey(prev))) gims.unshift(prev);
    gs.innerHTML = `<option value="">-- Pilih Gimmick (Available) --</option>` + gims.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    prev ? ensureSelectHasValue(gs, prev) : (gs.value = ''); window.onDsdGimmickChange();
  };
  window.onDsdGimmickChange = () => {
    const wh = normKey(document.getElementById('dsdM_wh')?.value), wk = String(Number(String(document.getElementById('dsdM_week')?.value || '').trim()) || '');
    const prog = normKey(document.getElementById('dsdM_program_name')?.value), gim = normKey(document.getElementById('dsdM_gimmick_name')?.value);
    const h = document.getElementById('dsdM_reqHint'), ri = document.getElementById('dsdM_request'), bn = document.getElementById('dsdWeeklyBanner');
    dsdActiveWeeklyLimit = null;
    const m = (!dsdIsPrevWeekLocked && wh && wk && prog && gim) ? dsdWeeklyRows.find(w => normKey(w.wh) === wh && String(Number(String(w.week || '').trim()) || '') === wk && normKey(w.program_name) === prog && normKey(w.gimmick_name) === gim) : null;
    if (m) {
      const mx = getMaxAvailFromWeekly(m); dsdActiveWeeklyLimit = mx;
      if (ri) ri.max = String(mx);
      if (bn) { bn.classList.remove('hidden'); bn.innerHTML = `📌 Referensi Dep. Stock Weekly W${wk}: <b>Weekly Remaining: ${fmtNum(m.weekly_remaining)}</b> | Stock Opname: <b>${fmtNum(m.stock_opname)}</b> | Maks. Request: <b>${fmtNum(mx)}</b>`; }
      if (h) { h.textContent = `Maks: ${fmtNum(mx)} (sesuai stok Available)`; h.className = 'text-[10px] font-semibold text-emerald-700 mt-0.5'; }
    } else { if (ri) ri.removeAttribute('max'); bn?.classList.add('hidden'); if (h) h.textContent = ''; }
    window.recalcDsdModal(); window.validateDsdModalState();
  };
  window.recalcDsdModal = () => {
    const req = +(document.getElementById('dsdM_request')?.value || 0), real = +(document.getElementById('dsdM_realization')?.value || 0), ret = +(document.getElementById('dsdM_return_qty')?.value || 0);
    const rem = req - real - ret, gap = req - (real + rem + ret);
    const re = document.getElementById('dsdM_remaining'), ge = document.getElementById('dsdM_gap'), se = document.getElementById('dsdM_statusBadge');
    if (re) re.value = rem; if (ge) ge.value = gap; if (se) se.innerHTML = badgeHtml(gap === 0 ? 'Balance' : 'Unbalance', 'status');
  };
  const getDsdFormSnapshot = () => JSON.stringify(Object.fromEntries(EDITABLE_IDS.map(id => [id, String(document.getElementById(id)?.value ?? '').trim()])));
  const setDsdSaveEnabled = on => { const b = document.getElementById('dsdSaveBtn'); if (b) { b.disabled = !on; b.className = on ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors' : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors'; } };
  const setDsdBulkSaveEnabled = (on, cnt = 0) => { const b = document.getElementById('dsdBulkSaveBtn'); if (b) { b.disabled = !on; b.textContent = cnt > 0 ? `💾 Save (${cnt})` : '💾 Save'; b.className = on ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors' : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors'; } };

  window.validateDsdModalState = () => {
    if (dsdIsPrevWeekLocked) { setDsdSaveEnabled(false); return false; }
    const g = id => String(document.getElementById(id)?.value ?? '').trim();
    const wh = g('dsdM_wh'), wk = g('dsdM_week'), reg = g('dsdM_region'), prog = g('dsdM_program_name'), gim = g('dsdM_gimmick_name'), rqR = g('dsdM_request'), rq = Number(rqR || 0);
    const reqOk = Boolean(wh && wk && +wk > 0 && reg && prog && gim && rqR !== '' && rq >= 0), dirty = dsdInitialSnapshot !== '' && getDsdFormSnapshot() !== dsdInitialSnapshot;
    const we = document.getElementById('dsdValidationWarning'), h = document.getElementById('dsdM_reqHint');
    let err = false, msg = '';
    const dup = reqOk && dsdRows.find(r => makeUniqueKey(r.region, r.week, r.program_name, r.gimmick_name) === makeUniqueKey(reg, wk, prog, gim) && +r.id !== +(dsdEditingId || -1));
    if (dup) { err = true; msg = `⚠️ Duplikat: Region ${reg} | Week ${wk} | ${prog} | ${gim} sudah ada (baris #${dup.id}).`; }
    if (dsdActiveWeeklyLimit !== null && rq > dsdActiveWeeklyLimit) { err = true; msg = `⚠️ Request (${fmtNum(rq)}) tidak boleh melebihi batas stok tersedia (${fmtNum(dsdActiveWeeklyLimit)})!`; if (h) { h.textContent = `Melebihi batas! Maks: ${fmtNum(dsdActiveWeeklyLimit)}`; h.className = 'text-[10px] font-bold text-rose-600 mt-0.5'; } }
    else if (dsdActiveWeeklyLimit !== null && h) { h.textContent = `Maks: ${fmtNum(dsdActiveWeeklyLimit)} (sesuai stok Available)`; h.className = 'text-[10px] font-semibold text-emerald-700 mt-0.5'; }
    if (we) { we.classList.toggle('hidden', !err); we.textContent = err ? msg : ''; }
    const ok = reqOk && dirty && !err; setDsdSaveEnabled(ok); return ok;
  };

  function injectSection() {
    if (document.getElementById('tab-dep-stock-daily')) return;
    const sec = document.createElement('section'); sec.id = 'tab-dep-stock-daily';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📦 Dep. Stock Daily (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadDepStockDailyData(true)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg><span>Inquiry</span></button>
          <button type="button" onclick="openDsdSummarizeModal()" class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors"><span class="font-extrabold text-[11px] leading-none">Σ</span><span>Summarize</span></button>
          <button type="button" onclick="exportDepStockDailyExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
          <button type="button" onclick="printDepStockDailyPdf()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Pdf</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Amo</label>${buildMultiSelectHtml('amo')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Region</label>${buildMultiSelectHtml('region')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Program</label>${buildMultiSelectHtml('program')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Week</label>${buildMultiSelectHtml('week')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Start Date</label><input id="dsdF_startDate" type="date" onchange="if(dsdHasInquired)applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800"/></div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Wh</label>${buildMultiSelectHtml('wh')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Leader</label>${buildMultiSelectHtml('leader')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Gimmick</label>${buildMultiSelectHtml('gimmick')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Month/Year</label>${buildMultiSelectHtml('monthYear')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">End Date</label><input id="dsdF_endDate" type="date" onchange="if(dsdHasInquired)applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800"/></div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Dep. Stock Daily</span><span id="dsdCountLabel" class="font-semibold text-slate-600">(0 rows)</span><span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk View / Edit / Delete</span></div>
        <div class="flex items-center gap-2 ml-auto"><button type="button" onclick="openDsdBulkAddModal()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs shrink-0">+ Add Stock</button></div>
      </div>
      <div style="position:relative;flex:1;min-height:260px;" class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dsdEmptyState" style="position:absolute;top:0;left:0;right:0;bottom:0;z-index:15;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#ffffff;pointer-events:none;user-select:none;text-align:center;padding:16px;">
          <img src="assets/inquiry.gif" alt="Inquiry" onerror="if(!this.dataset.f){this.dataset.f='1';this.src='/assets/inquiry.gif';}else if(this.dataset.f==='1'){this.dataset.f='2';this.src='qmaps/assets/inquiry.gif';}" style="width:150px;max-width:45vw;height:auto;object-fit:contain;margin:0 auto 10px auto;display:block;"/>
          <div style="font-size:13px;font-weight:800;color:#2B547E;margin-bottom:4px;">📅 Filter Periode Wajib Dipilih</div>
          <p style="font-size:11px;color:#64748b;max-width:420px;line-height:1.45;margin:0;">Silakan tentukan <b>Start Date</b> / <b>End Date</b> atau <b>Month/Year</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel Dep. Stock Daily dari <b>qmaps-server</b>.</p>
        </div>
        <div id="dsdLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/92 backdrop-blur-[2px] flex-col items-center justify-center gap-3 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <div class="text-center space-y-0.5"><div id="dsdLoadingTitle" class="text-[12px] font-extrabold text-[#1E3A5F]">Memuat Dep. Stock Daily...</div><div id="dsdLoadingSub" class="text-[10px] font-semibold text-slate-500">Mohon tunggu, sistem sedang memproses...</div></div>
          <div class="w-72 max-w-full space-y-1.5"><div class="flex items-center justify-between text-[10px] font-mono font-extrabold"><span id="dsdLoadingStep" class="text-slate-600">Sinkronisasi qmaps-server...</span><span id="dsdLoadingPct" class="text-[#0284C7]">0%</span></div><div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300 shadow-inner"><div id="dsdLoadingBar" class="h-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#10B981] transition-all duration-300 ease-out" style="width:0%;"></div></div></div>
        </div>
        <div id="dsdScrollContainer" class="hidden w-full h-full overflow-x-auto overflow-y-auto"><table class="w-full table-fixed border-collapse text-[9.5px]"><thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"><tr><th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">No</th>${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}</tr></thead><tbody id="dsdTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody></table></div>
      </div>
      <div id="dsdBulkModal" onclick="closeDsdBulkAddModal()" class="hidden fixed inset-0 z-[1410] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4"><div onclick="event.stopPropagation()" class="w-full max-w-5xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between shrink-0"><span class="text-[12px] font-extrabold">+ Add Stock — Bulk Checklist (Request / Return)</span><button type="button" onclick="closeDsdBulkAddModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button></div>
        <div class="px-3.5 py-2.5 bg-[#EDF2F7] border-b border-slate-300 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-[10.5px] shrink-0">
          <div><label class="block font-bold text-emerald-800 mb-0.5">Date</label><input id="dsdB_date" type="date" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/></div>
          <div><label class="block font-bold text-emerald-800 mb-0.5">Week <span class="text-rose-600">*</span></label><input id="dsdB_week" type="number" min="1" oninput="refreshDsdBulkTable()" onchange="refreshDsdBulkTable()" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold text-center"/></div>
          <div><label class="block font-bold text-emerald-800 mb-0.5">Wh <span class="text-rose-600">*</span></label><select id="dsdB_wh" onchange="onDsdBulkWhChange()" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Wh --</option></select></div>
          <div><label class="block font-bold text-emerald-800 mb-0.5">Region <span class="text-rose-600">*</span></label><select id="dsdB_region" onchange="onDsdBulkRegionChange()" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Region --</option></select></div>
          <div><label class="block font-bold text-slate-600 mb-0.5">Sr Name (Auto)</label><input id="dsdB_sr_name" type="text" readonly class="w-full px-1.5 py-0.5 ${READONLY_INPUT_CLS} rounded-xs font-semibold"/></div>
          <div><label class="block font-bold text-slate-600 mb-0.5">Leader (Auto)</label><input id="dsdB_leader_name" type="text" readonly class="w-full px-1.5 py-0.5 ${READONLY_INPUT_CLS} rounded-xs font-semibold"/></div>
        </div>
        <div class="px-3.5 py-1.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] shrink-0"><span id="dsdB_info" class="font-semibold text-slate-600">Pilih <b>Wh</b> dan <b>Region</b> untuk menampilkan daftar stok <b>Available</b> dari Dep. Stock Weekly.</span><button type="button" onclick="switchDsdBulkToManualAdd()" class="px-2.5 py-0.5 bg-white hover:bg-slate-100 text-[#2B547E] border border-slate-300 rounded-xs font-bold cursor-pointer">+ Input Manual 1 Item</button></div>
        <div class="p-3 bg-[#F8FAFC] flex-1 overflow-auto"><div class="border border-slate-300 rounded-xs bg-white overflow-x-auto"><table class="w-full border-collapse text-[10px]"><thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"><tr><th class="w-9 px-2 py-1.5 text-center border-r border-slate-300"><input id="dsdB_checkAll" type="checkbox" onchange="toggleDsdBulkCheckAll(this.checked)" class="cursor-pointer"/></th><th class="w-9 px-1.5 py-1.5 text-center border-r border-slate-300">No</th><th class="px-2 py-1.5 text-left border-r border-slate-300">Program Name</th><th class="px-2 py-1.5 text-left border-r border-slate-300">Gimmick Name</th><th class="px-2 py-1.5 text-right border-r border-slate-300">Weekly Rem.</th><th class="px-2 py-1.5 text-right border-r border-slate-300">Stock Opname</th><th class="px-2 py-1.5 text-right border-r border-slate-300">Maks. Req</th><th class="w-28 px-2 py-1.5 text-right border-r border-slate-300">Request <span class="text-rose-600">*</span></th><th class="w-24 px-2 py-1.5 text-right">Return</th></tr></thead><tbody id="dsdBulkTableBody" class="divide-y divide-slate-200 text-slate-700"><tr><td colspan="9" class="py-8 text-center text-slate-400">Silakan pilih <b>Wh</b> dan <b>Region</b> di atas terlebih dahulu.</td></tr></tbody></table></div></div>
        <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 shrink-0"><span id="dsdBulkSummary" class="text-[10.5px] font-semibold text-slate-600">Pilih Wh &amp; Region lalu centang minimal 1 baris.</span><div class="flex items-center gap-2"><button type="button" onclick="closeDsdBulkAddModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button><button type="button" id="dsdBulkSaveBtn" disabled onclick="saveDsdBulkSelection()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button></div></div>
      </div></div>
      <div id="dsdModal" onclick="closeDsdModal()" class="hidden fixed inset-0 z-[1420] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4"><div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between"><span id="dsdModalTitle" class="text-[12px] font-extrabold">+ Add Stock</span><button type="button" onclick="closeDsdModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button></div>
        <div class="p-3.5 bg-[#F8FAFC] space-y-2.5 max-h-[75vh] overflow-y-auto text-[11px]">
          <div id="dsdLockBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-amber-50 border border-amber-300 text-amber-900 font-semibold text-[10px]"></div>
          <div id="dsdWeeklyBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-900 font-semibold text-[10px]"></div>
          <div id="dsdValidationWarning" class="hidden px-2.5 py-1.5 rounded-xs bg-rose-50 border border-rose-300 text-rose-700 font-bold text-[10px]"></div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div><label id="dsdLbl_date" class="block font-bold text-emerald-800 mb-0.5">Date</label><input id="dsdM_date" type="date" oninput="validateDsdModalState()" onchange="validateDsdModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/></div>
            <div><label id="dsdLbl_week" class="block font-bold text-emerald-800 mb-0.5">Week <span class="text-rose-600">*</span></label><input id="dsdM_week" type="number" min="1" oninput="onDsdWeekOrWhRefreshPrograms(true)" onchange="onDsdWeekOrWhRefreshPrograms(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"/></div>
            <div><label id="dsdLbl_amo" class="block font-bold text-emerald-800 mb-0.5">Amo</label><input id="dsdM_amo" type="text" oninput="validateDsdModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"/></div>
            <div><label id="dsdLbl_wh" class="block font-bold text-emerald-800 mb-0.5">Wh <span class="text-rose-600">*</span></label><select id="dsdM_wh" onchange="onDsdWhChange(false)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Wh --</option></select></div>
            <div><label id="dsdLbl_region" class="block font-bold text-emerald-800 mb-0.5">Region <span class="text-rose-600">*</span></label><select id="dsdM_region" onchange="onDsdRegionChange()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Region --</option></select></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Sr Name (Auto User Mgmt)</label><input id="dsdM_sr_name" type="text" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs font-semibold"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Leader Name (Auto User Mgmt)</label><input id="dsdM_leader_name" type="text" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs font-semibold"/></div>
            <div><label id="dsdLbl_program_name" class="block font-bold text-emerald-800 mb-0.5">Program Name <span class="text-rose-600">*</span></label><select id="dsdM_program_name" onchange="onDsdProgramChange(false)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"><option value="">-- Pilih Program (Available) --</option></select></div>
            <div><label id="dsdLbl_gimmick_name" class="block font-bold text-emerald-800 mb-0.5">Gimmick Name <span class="text-rose-600">*</span></label><select id="dsdM_gimmick_name" onchange="onDsdGimmickChange()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"><option value="">-- Pilih Gimmick (Available) --</option></select></div>
            <div><label id="dsdLbl_request" class="block font-bold text-emerald-800 mb-0.5">Request <span class="text-rose-600">*</span></label><input id="dsdM_request" type="number" min="0" step="any" oninput="recalcDsdModal();validateDsdModalState();" onchange="recalcDsdModal();validateDsdModalState();" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold"/><div id="dsdM_reqHint" class="text-[10px] font-semibold text-emerald-700 mt-0.5"></div></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Realization (Auto)</label><input id="dsdM_realization" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label id="dsdLbl_return_qty" class="block font-bold text-emerald-800 mb-0.5">Return (Manual)</label><input id="dsdM_return_qty" type="number" min="0" step="any" oninput="recalcDsdModal();validateDsdModalState();" onchange="recalcDsdModal();validateDsdModalState();" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Remaining (Auto)</label><input id="dsdM_remaining" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/></div>
            <div><label class="block font-bold text-slate-600 mb-0.5">Gap (Auto) / Status</label><div class="flex items-center gap-2"><input id="dsdM_gap" type="number" readonly class="w-28 px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs"/><span id="dsdM_statusBadge">${badgeHtml('Balance','status')}</span></div></div>
          </div>
        </div>
        <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2.5 text-[10px] font-semibold text-slate-600"><span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-500"></span>Dapat diedit</span><span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-400"></span>Otomatis / Locked</span><span><span class="text-rose-600 font-bold">*</span> Wajib diisi &amp; ada perubahan</span></div>
          <div class="flex items-center gap-2"><button type="button" id="dsdDeleteBtn" onclick="deleteDsdRow()" class="hidden px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xs text-[11px] font-bold cursor-pointer">🗑️ Delete</button><button type="button" onclick="closeDsdModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button><button type="button" id="dsdSaveBtn" disabled onclick="saveDsdForm()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed">💾 Save</button></div>
        </div>
      </div></div>
      <div id="dsdSummarizeModal" class="hidden fixed inset-0 z-[1430] bg-white overflow-hidden flex-col w-screen h-screen">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex flex-wrap items-center justify-between gap-2 shrink-0"><div class="flex items-center gap-2"><span class="text-[12.5px] font-extrabold">Σ Dep. Stock Daily — Summarize (qmaps-server)</span><span id="dsdSumMetaLabel" class="text-[10px] font-semibold text-sky-200"></span></div><div class="flex items-center gap-1.5"><button type="button" onclick="exportDsdSummarizeExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button><button type="button" onclick="closeDsdSummarizeModal()" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button></div></div>
        <div class="px-3 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center gap-3 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Month/Year</label><select id="dsdSum_ym" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[110px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Wh</label><select id="dsdSum_wh" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Leader</label><select id="dsdSum_leader" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Region</label><select id="dsdSum_region" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[90px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Program</label><select id="dsdSum_program" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[140px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Status</label><select id="dsdSum_status" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[105px]"><option value="ALL">ALL</option><option value="BALANCE">BALANCE</option><option value="UNBALANCE">UNBALANCE</option></select></div>
        </div>
        <div class="relative flex-1 min-h-0 bg-[#F8FAFC]"><div id="dsdSumLoading" class="hidden absolute inset-0 z-30 bg-white/90 items-center justify-center gap-2"><div class="w-7 h-7 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span class="text-[11px] font-bold text-[#1E3A5F]">Menyusun Summarize dari qmaps-server...</span></div><div id="dsdSummarizeWrap" class="w-full h-full overflow-x-scroll overflow-y-scroll p-2 space-y-5"></div></div>
      </div>`;
    (document.querySelector('#appShell main') || document.body).appendChild(sec);
  }

  async function refreshDsdReferences() {
    try {
      const [oR, wR] = await Promise.all([fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache:'no-store' })]);
      if (oR.ok) { const j = await oR.json(); if (Array.isArray(j.users)) dsdOrgUsers = j.users; }
      if (wR.ok) { const j = await wR.json(); if (Array.isArray(j.rows)) dsdWeeklyRows = j.rows; }
    } catch (_) {}
  }

  window.openDsdBulkAddModal = async () => {
    const dt = document.getElementById('dsdB_date'), wk = document.getElementById('dsdB_week');
    if (dt) dt.value = new Date().toISOString().slice(0, 10); if (wk) wk.value = getCurrentWeekNumber();
    ['dsdB_sr_name','dsdB_leader_name'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; });
    const tb = document.getElementById('dsdBulkTableBody'); if (tb) tb.innerHTML = '<tr><td colspan="9" class="py-8 text-center text-slate-400">Menyinkronkan referensi User Management &amp; Dep. Stock Weekly...</td></tr>';
    const m = document.getElementById('dsdBulkModal'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
    await refreshDsdReferences();
    const ws = document.getElementById('dsdB_wh'); if (ws) { ws.innerHTML = '<option value="">-- Pilih Wh --</option>' + getUniqueProperWhList([...dsdOrgUsers.map(u => u.wh), ...dsdWeeklyRows.map(w => w.wh)]).map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join(''); ws.value = ''; }
    const rs = document.getElementById('dsdB_region'); if (rs) { rs.innerHTML = '<option value="">-- Pilih Region --</option>'; rs.value = ''; }
    dsdBulkCandidates = []; window.refreshDsdBulkTable();
  };
  window.closeDsdBulkAddModal = () => { const m = document.getElementById('dsdBulkModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.switchDsdBulkToManualAdd = () => { window.closeDsdBulkAddModal(); window.openDsdModal(null); };
  window.onDsdBulkWhChange = () => {
    const wh = normKey(document.getElementById('dsdB_wh')?.value), rs = document.getElementById('dsdB_region');
    ['dsdB_sr_name','dsdB_leader_name'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; });
    if (rs) { rs.innerHTML = '<option value="">-- Pilih Region --</option>' + [...new Set(dsdOrgUsers.filter(u => !wh || normKey(u.wh) === wh).map(u => String(u.region || '').trim().toUpperCase()).filter(Boolean))].sort().map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join(''); rs.value = ''; }
    window.refreshDsdBulkTable();
  };
  window.onDsdBulkRegionChange = () => {
    const wh = normKey(document.getElementById('dsdB_wh')?.value), reg = normKey(document.getElementById('dsdB_region')?.value);
    const u = reg ? (dsdOrgUsers.find(x => normKey(x.region) === reg && (!wh || normKey(x.wh) === wh)) || dsdOrgUsers.find(x => normKey(x.region) === reg)) : null;
    const sr = document.getElementById('dsdB_sr_name'), ld = document.getElementById('dsdB_leader_name');
    if (sr) sr.value = u ? (u.name_sr || u.name || '') : ''; if (ld) ld.value = u ? (u.leader || '') : '';
    window.refreshDsdBulkTable();
  };
  window.refreshDsdBulkTable = () => {
    const wh = toProperWh(document.getElementById('dsdB_wh')?.value || ''), reg = String(document.getElementById('dsdB_region')?.value || '').trim().toUpperCase(), wk = String(document.getElementById('dsdB_week')?.value || '').trim();
    const info = document.getElementById('dsdB_info'), ca = document.getElementById('dsdB_checkAll'), tb = document.getElementById('dsdBulkTableBody');
    if (ca) ca.checked = false;
    if (!wh || !reg || !wk || +wk <= 0) { dsdBulkCandidates = []; if (info) info.innerHTML = 'Pilih <b>Wh</b> dan <b>Region</b> untuk menampilkan daftar stok <b>Available</b> dari Dep. Stock Weekly.'; if (tb) tb.innerHTML = '<tr><td colspan="9" class="py-8 text-center text-slate-400">Silakan pilih <b>Week</b>, <b>Wh</b>, dan <b>Region</b> di atas terlebih dahulu.</td></tr>'; return window.updateDsdBulkSummary(); }
    const exKeys = new Set(dsdRows.filter(r => normKey(r.region) === normKey(reg) && String(Number(String(r.week || '').trim()) || '') === String(+wk || '')).map(r => makeUniqueKey(r.region, r.week, r.program_name, r.gimmick_name)));
    dsdBulkCandidates = getAvailableWeeklyFor(wh, wk).filter(w => !exKeys.has(makeUniqueKey(reg, wk, w.program_name, w.gimmick_name))).map(w => ({ amo:String(w.amo || 'Banjarmasin').trim(), wh, program_name:String(w.program_name || '').trim(), gimmick_name:String(w.gimmick_name || '').trim(), weekly_remaining:+w.weekly_remaining || 0, stock_opname:+w.stock_opname || 0, max_request:getMaxAvailFromWeekly(w), request:0, return_qty:0, checked:false })).sort((a, b) => a.program_name.localeCompare(b.program_name, 'id', { sensitivity:'base' }) || a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity:'base' }));
    if (info) info.innerHTML = `Wh: <b>${esc(wh)}</b> | Region: <b>${esc(reg)}</b> | Week: <b>${esc(wk)}</b> — ditemukan <b>${dsdBulkCandidates.length}</b> item <b>Available</b> yang belum diinput.`;
    if (!tb) return;
    tb.innerHTML = dsdBulkCandidates.length ? dsdBulkCandidates.map((it, i) => `<tr class="${i % 2 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/70"><td class="px-2 py-1 text-center border-r border-slate-200"><input type="checkbox" class="dsdB_rowChk cursor-pointer" data-idx="${i}" onchange="onDsdBulkRowCheck(${i},this.checked)"/></td><td class="px-1.5 py-1 text-center border-r border-slate-200 font-bold text-slate-500">${i + 1}</td><td class="px-2 py-1 border-r border-slate-200 font-semibold">${esc(it.program_name)}</td><td class="px-2 py-1 border-r border-slate-200">${esc(it.gimmick_name)}</td><td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-slate-600">${fmtNum(it.weekly_remaining)}</td><td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-slate-600">${fmtNum(it.stock_opname)}</td><td class="px-2 py-1 text-right border-r border-slate-200 font-extrabold text-emerald-700">${fmtNum(it.max_request)}</td><td class="px-1.5 py-1 text-right border-r border-slate-200"><input type="number" min="0" max="${it.max_request}" step="any" value="0" id="dsdB_req_${i}" oninput="onDsdBulkQtyChange(${i},'request',this.value)" class="w-full px-1.5 py-0.5 text-right ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold"/></td><td class="px-1.5 py-1 text-right"><input type="number" min="0" step="any" value="0" oninput="onDsdBulkQtyChange(${i},'return_qty',this.value)" class="w-full px-1.5 py-0.5 text-right ${EDITABLE_INPUT_CLS} rounded-xs font-bold"/></td></tr>`).join('') : `<tr><td colspan="9" class="py-8 text-center text-slate-500">Tidak ada item <b>Available</b> tersisa di Dep. Stock Weekly untuk <b>${esc(wh)}</b> Week <b>${esc(wk)}</b>.</td></tr>`;
    window.updateDsdBulkSummary();
  };
  window.onDsdBulkRowCheck = (i, chk) => { if (dsdBulkCandidates[i]) dsdBulkCandidates[i].checked = Boolean(chk); const ca = document.getElementById('dsdB_checkAll'); if (ca) ca.checked = dsdBulkCandidates.length > 0 && dsdBulkCandidates.every(x => x.checked); window.updateDsdBulkSummary(); };
  window.toggleDsdBulkCheckAll = chk => { dsdBulkCandidates.forEach(x => { x.checked = Boolean(chk); }); document.querySelectorAll('.dsdB_rowChk').forEach(el => { el.checked = Boolean(chk); }); window.updateDsdBulkSummary(); };
  window.onDsdBulkQtyChange = (i, f, v) => { const n = +v || 0, it = dsdBulkCandidates[i]; if (!it) return; it[f] = n; if (!it.checked) { it.checked = true; const c = document.querySelector(`.dsdB_rowChk[data-idx="${i}"]`); if (c) c.checked = true; } if (f === 'request') { const inp = document.getElementById(`dsdB_req_${i}`); if (inp) { const ov = n > it.max_request; inp.classList.toggle('border-rose-600', ov); inp.classList.toggle('bg-rose-50', ov); inp.classList.toggle('text-rose-700', ov); } } window.updateDsdBulkSummary(); };
  window.updateDsdBulkSummary = () => {
    const sel = dsdBulkCandidates.filter(x => x.checked), ov = sel.filter(x => (+x.request || 0) > x.max_request), se = document.getElementById('dsdBulkSummary');
    if (ov.length) { if (se) se.innerHTML = `<span class="text-rose-600 font-bold">⚠️ ${ov.length} item melebihi batas Maks. Request!</span>`; return setDsdBulkSaveEnabled(false, sel.length); }
    if (sel.length) { if (se) se.innerHTML = `Dipilih: <b>${sel.length}</b> item | Total Request: <b>${fmtNum(sel.reduce((a, b) => a + (+b.request || 0), 0))}</b> | Total Return: <b>${fmtNum(sel.reduce((a, b) => a + (+b.return_qty || 0), 0))}</b>`; return setDsdBulkSaveEnabled(true, sel.length); }
    if (se) se.textContent = 'Centang minimal 1 baris untuk mengaktifkan tombol Save.'; setDsdBulkSaveEnabled(false, 0);
  };
  window.saveDsdBulkSelection = async () => {
    const dt = String(document.getElementById('dsdB_date')?.value || new Date().toISOString().slice(0, 10)).trim(), wk = String(document.getElementById('dsdB_week')?.value || '').trim();
    const wh = toProperWh(document.getElementById('dsdB_wh')?.value || ''), reg = String(document.getElementById('dsdB_region')?.value || '').trim().toUpperCase();
    const sr = String(document.getElementById('dsdB_sr_name')?.value || '').trim(), ld = String(document.getElementById('dsdB_leader_name')?.value || '').trim();
    const sel = dsdBulkCandidates.filter(x => x.checked).map(x => ({ ...x }));
    if (!wh || !reg || !wk || !sel.length || sel.some(x => (+x.request || 0) > x.max_request)) return;
    setDsdBulkSaveEnabled(false, 0); window.closeDsdBulkAddModal();
    blankAndShowDsdLoading(`Menyimpan ${sel.length} item & memuat data terbaru...`, 'Mengirim ke qmaps-server & menyinkronkan stok...');
    let saved = 0, skipped = 0; const errs = [];
    try {
      for (const it of sel) {
        setDsdOverlayState(true, `Menyimpan ${saved + skipped + 1} / ${sel.length} item...`, Math.round(10 + ((saved + skipped) / sel.length) * 60), 'Mengirim ke qmaps-server...');
        try {
          const r = await fetch(API_URL, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ date:dt, week:wk, amo:it.amo||'Banjarmasin', wh, region:reg, sr_name:sr, leader_name:ld, program_name:it.program_name, gimmick_name:it.gimmick_name, request:+it.request||0, realization:0, return_qty:+it.return_qty||0 }) });
          const j = await r.json().catch(() => ({})); if (r.status === 409) skipped++; else if (!r.ok || !j?.success) errs.push(it.program_name); else saved++;
        } catch (_) { errs.push(it.program_name); }
      }
    } finally {
      setDsdOverlayState(true, 'Memuat data terbaru Dep. Stock Daily...', 78, 'Mengambil pembaruan tabel...'); animateDsdProgressTo(95);
      await window.loadDepStockDailyData(false); window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail:{ week:wk, saved } }));
      typeof showToast === 'function' && showToast(errs.length ? `Tersimpan ${saved}, dilewati ${skipped}, gagal ${errs.length}.` : saved ? `Berhasil menambahkan ${saved} item ke Dep. Stock Daily!` : `${skipped} item sudah tercatat sebelumnya.`, errs.length ? 'warning' : saved ? 'success' : 'info');
    }
  };

  // Single Edit / Manual Add / Delete Modal
  window.openDsdModal = async id => {
    dsdEditingId = id || null; const row = dsdEditingId ? dsdRows.find(r => +r.id === +dsdEditingId) : null;
    document.getElementById('dsdModalTitle').textContent = row ? `✏️ Edit Dep. Stock Daily #${row.id}` : '+ Add Stock';
    await refreshDsdReferences();
    const ws = document.getElementById('dsdM_wh'); if (ws) ws.innerHTML = '<option value="">-- Pilih Wh --</option>' + getUniqueProperWhList([...dsdOrgUsers.map(u => u.wh), ...dsdWeeklyRows.map(w => w.wh)]).map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
    const cw = getCurrentWeekNumber(), def = row || { date:new Date().toISOString().slice(0,10), week:cw, amo:'Banjarmasin', wh:'', region:'', sr_name:'', leader_name:'', program_name:'', gimmick_name:'', request:0, realization:0, return_qty:0 };
    document.getElementById('dsdM_date').value = normDate(def.date); document.getElementById('dsdM_week').value = def.week ?? ''; document.getElementById('dsdM_amo').value = def.amo ?? '';
    const pw = toProperWh(def.wh); pw ? ensureSelectHasValue(ws, pw) : (ws && (ws.value = ''));
    document.getElementById('dsdM_request').value = def.request ?? 0; document.getElementById('dsdM_realization').value = def.realization ?? 0; document.getElementById('dsdM_return_qty').value = def.return_qty ?? 0;
    window.onDsdWhChange(false);
    if (row) {
      if (row.region) ensureSelectHasValue(document.getElementById('dsdM_region'), String(row.region).trim().toUpperCase()); window.onDsdRegionChange();
      if (row.program_name) ensureSelectHasValue(document.getElementById('dsdM_program_name'), String(row.program_name).trim()); window.onDsdProgramChange(true);
      if (row.gimmick_name) ensureSelectHasValue(document.getElementById('dsdM_gimmick_name'), String(row.gimmick_name).trim()); window.onDsdGimmickChange();
    }
    applyDsdPrevWeekLock(Boolean(row) && (Number(String(def.week || '').trim()) || cw) < cw);
    window.recalcDsdModal(); dsdInitialSnapshot = getDsdFormSnapshot(); setDsdSaveEnabled(false);
    const m = document.getElementById('dsdModal'); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };
  window.closeDsdModal = () => { dsdInitialSnapshot = ''; dsdEditingId = null; dsdActiveWeeklyLimit = null; applyDsdPrevWeekLock(false); setDsdSaveEnabled(false); document.getElementById('dsdDeleteBtn')?.classList.add('hidden'); const m = document.getElementById('dsdModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.deleteDsdRow = async () => {
    if (!dsdEditingId || dsdIsPrevWeekLocked) return;
    const row = dsdRows.find(r => +r.id === +dsdEditingId), lbl = row ? `${row.region} | Week ${row.week} | ${row.program_name} | ${row.gimmick_name}` : `#${dsdEditingId}`;
    if (!confirm(`Hapus data ini?\n\n${lbl}\n\nData yang dihapus dapat diinput ulang melalui + Add Stock.`)) return;
    const tid = dsdEditingId; let err = ''; window.closeDsdModal(); blankAndShowDsdLoading(`Menghapus data #${tid}...`, 'Menghapus dari qmaps-server...');
    try { const r = await fetch(`${API_URL}/${tid}`, { method:'DELETE', headers:{ Authorization:`Bearer ${SYNC_TOKEN}` } }); const j = await r.json().catch(() => ({})); if (!r.ok || !j?.success) err = j?.message || `HTTP ${r.status}`; }
    catch (e) { err = e.message; }
    finally { setDsdOverlayState(true, 'Memuat data terbaru...', Math.max(dsdCurrentPct, 75), 'Sinkronisasi...'); animateDsdProgressTo(95); await window.loadDepStockDailyData(false); window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail:{ deletedId:tid } })); typeof showToast === 'function' && showToast(err ? 'Gagal menghapus: ' + err : `Data #${tid} berhasil dihapus!`, err ? 'error' : 'success'); }
  };
  window.saveDsdForm = async () => {
    if (dsdIsPrevWeekLocked || !window.validateDsdModalState()) return typeof showToast === 'function' && showToast('Pastikan data wajib terisi, ada perubahan, tidak duplikat, dan Request sesuai batas stok.', 'warning');
    const p = { date:document.getElementById('dsdM_date').value, week:document.getElementById('dsdM_week').value, amo:document.getElementById('dsdM_amo').value.trim(), wh:toProperWh(document.getElementById('dsdM_wh').value), region:document.getElementById('dsdM_region').value.trim().toUpperCase(), sr_name:document.getElementById('dsdM_sr_name').value.trim(), leader_name:document.getElementById('dsdM_leader_name').value.trim(), program_name:document.getElementById('dsdM_program_name').value.trim(), gimmick_name:document.getElementById('dsdM_gimmick_name').value.trim(), request:+document.getElementById('dsdM_request').value||0, realization:+document.getElementById('dsdM_realization').value||0, return_qty:+document.getElementById('dsdM_return_qty').value||0 };
    const tid = dsdEditingId, isE = Boolean(tid); let err = ''; window.closeDsdModal(); blankAndShowDsdLoading(isE ? 'Menyimpan perubahan...' : 'Menambahkan data...', 'Mengirim ke qmaps-server...');
    try { const r = await fetch(isE ? `${API_URL}/${tid}` : API_URL, { method:isE?'PUT':'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify(p) }); const j = await r.json().catch(() => ({})); if (!r.ok || !j?.success) err = j?.message || `HTTP ${r.status}`; }
    catch (e) { err = e.message; }
    finally { setDsdOverlayState(true, 'Memuat data terbaru...', Math.max(dsdCurrentPct, 75), 'Sinkronisasi...'); animateDsdProgressTo(95); await window.loadDepStockDailyData(false); window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail:{ week:p.week } })); typeof showToast === 'function' && showToast(err ? 'Gagal menyimpan: ' + err : (isE ? 'Dep. Stock Daily diperbarui!' : 'Dep. Stock Daily ditambahkan!'), err ? 'error' : 'success'); }
  };

  // Summarize Modal Fullscreen
  const getLatestDailyWeek = () => { const w = dsdRows.map(r => +r.week || 0).filter(n => n > 0); return w.length ? String(Math.max(...w)) : ''; };
  const getDateForDailyWeek = wk => { const p = (wk > 0 ? dsdRows.filter(r => (+r.week || 0) === wk && normDate(r.date)) : dsdRows.filter(r => normDate(r.date))).map(r => normDate(r.date)).sort(); return p.length ? formatDateDisplay(wk > 0 ? p[0] : p[p.length - 1]) : '-'; };
  window.onDsdSumWeekChange = v => { dsdSumSelectedWeek = String(v || '').trim(); window.renderDsdSummarizeMatrix(); };
  window.openDsdSummarizeModal = async () => {
    const m = document.getElementById('dsdSummarizeModal'), ld = document.getElementById('dsdSumLoading');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); } if (ld) { ld.classList.remove('hidden'); ld.classList.add('flex'); }
    try {
      if (!dsdRows.length) { const r = await fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }); if (r.ok) dsdRows = Array.isArray((await r.json()).rows) ? (await r.json()).rows : dsdRows; }
      dsdSumWeekOptions = [...new Set(dsdRows.map(r => String(+r.week || '')).filter(x => x && x !== '0'))].sort((a, b) => +b - +a);
      dsdSumSelectedWeek = getLatestDailyWeek();
      const fill = (id, arr) => { const e = document.getElementById(id); if (e) { e.innerHTML = '<option value="ALL">ALL</option>' + arr.map(x => `<option value="${esc(x.k ?? x)}">${esc(x.l ?? x)}</option>`).join(''); e.value = 'ALL'; } };
      fill('dsdSum_ym', [...new Set([todayYm, ...dsdRows.map(r => r.ym || normDate(r.date).slice(0, 7)).filter(Boolean)])].sort((a, b) => b.localeCompare(a)).map(ym => ({ k:ym, l:formatMonthYearLabel(ym) })));
      fill('dsdSum_wh', getUniqueProperWhList(dsdRows.map(r => r.wh)));
      fill('dsdSum_leader', [...new Set(dsdRows.map(r => String(r.leader_name || '').trim()).filter(Boolean))].sort());
      fill('dsdSum_region', [...new Set(dsdRows.map(r => String(r.region || '').trim().toUpperCase()).filter(Boolean))].sort());
      fill('dsdSum_program', [...new Set(dsdRows.map(r => String(r.program_name || '').trim()).filter(Boolean))].sort());
      const st = document.getElementById('dsdSum_status'); if (st) st.value = 'ALL';
      window.renderDsdSummarizeMatrix();
    } catch (e) { typeof showToast === 'function' && showToast('Gagal memuat Summarize: ' + e.message, 'error'); }
    finally { if (ld) { ld.classList.add('hidden'); ld.classList.remove('flex'); } }
  };
  window.closeDsdSummarizeModal = () => { const m = document.getElementById('dsdSummarizeModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };

  function buildDsdSummarizeSection(filtered, dimGet, lblGet) {
    const dm = new Map(), gm = new Map(), selS = document.getElementById('dsdSum_status')?.value || 'ALL';
    filtered.forEach(r => {
      const dr = String(dimGet(r) || '-').trim() || '-', dk = normKey(dr); if (!dm.has(dk)) dm.set(dk, lblGet ? lblGet(dr) : dr);
      const pk = `${normKey(r.program_name)}||${normKey(r.gimmick_name)}`;
      if (!gm.has(pk)) gm.set(pk, { key:pk, program_name:String(r.program_name||'').trim(), gimmick_name:String(r.gimmick_name||'').trim(), byDim:new Map(), totals:{ req:0, real:0, rem:0, ret:0, gap:0 } });
      const g = gm.get(pk), c = g.byDim.get(dk) || { req:0, real:0, rem:0, ret:0, gap:0 };
      const req = +r.request||0, real = +r.realization||0, rem = +r.remaining||0, ret = +r.return_qty||0, gap = +r.gap||0;
      c.req+=req; c.real+=real; c.rem+=rem; c.ret+=ret; c.gap+=gap; g.byDim.set(dk, c);
      g.totals.req+=req; g.totals.real+=real; g.totals.rem+=rem; g.totals.ret+=ret; g.totals.gap+=gap;
    });
    let groups = [...gm.values()];
    if (selS === 'BALANCE') groups = groups.filter(g => g.totals.gap === 0); else if (selS === 'UNBALANCE') groups = groups.filter(g => g.totals.gap !== 0);
    groups.sort((a, b) => (a.totals.gap !== 0 ? 0 : 1) - (b.totals.gap !== 0 ? 0 : 1) || a.program_name.localeCompare(b.program_name) || a.gimmick_name.localeCompare(b.gimmick_name));
    return { dimEntries: [...dm.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label)), groups };
  }
  function renderDsdMatrixTableHtml({ title, rowHeaderTitle, dimEntries, groups, wkNum, wkLabel, showWeekSelector }) {
    const sh = ['Request','Realization','Remaining','Return','Gap'], ck = ['req','real','rem','ret','gap'];
    const tl = showWeekSelector ? `<th class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-1.5 min-w-[135px] align-middle"><div class="text-[9px] text-sky-200 font-bold">WEEK</div><div class="my-1"><select id="dsdSum_week" onchange="onDsdSumWeekChange(this.value)" class="w-full px-2 py-0.5 bg-yellow-300 text-slate-900 font-extrabold text-[13px] rounded-xs text-center cursor-pointer border border-yellow-500"><option value="" ${wkNum===0?'selected':''}>ALL</option>${dsdSumWeekOptions.map(w => `<option value="${esc(w)}" ${String(wkNum)===String(w)?'selected':''}>${esc(w)}</option>`).join('')}</select></div><div class="text-[8.5px] text-slate-200 font-semibold">${esc(getDateForDailyWeek(wkNum))}</div></th>` : `<th class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-sky-200 px-2.5 py-1.5 min-w-[135px] text-[9.5px] font-bold align-middle">${esc(wkLabel)}</th>`;
    return `<div class="space-y-1.5"><div class="sticky left-0 inline-flex items-center gap-2 px-2 py-0.5 bg-[#E9EEF4] border border-slate-300 rounded-xs text-[10.5px] font-extrabold text-[#1E3A5F]"><span>${esc(title)}</span><span class="font-semibold text-slate-600">(${dimEntries.length} ${esc(rowHeaderTitle)})</span></div>
      <table class="border-collapse text-[9.5px] bg-white shadow-sm w-max min-w-full"><thead class="sticky top-0 z-20">
        <tr>${tl}${groups.map(g => `<th colspan="5" class="border border-slate-400 ${g.totals.gap===0?'bg-[#22C55E] text-slate-900':'bg-rose-600 text-white'} text-[9.5px] font-extrabold py-0.5">${g.totals.gap===0?'BALANCE':'UNBALANCE'}</th>`).join('')}</tr>
        <tr><th rowspan="3" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-2 text-[10px] font-extrabold align-middle">${esc(rowHeaderTitle)}</th>${groups.map(g => `<th colspan="5" class="border border-slate-400 bg-[#0B2545] text-white text-[10px] font-extrabold px-2 py-1 whitespace-nowrap">${esc(g.program_name)}</th>`).join('')}</tr>
        <tr>${groups.map(g => `<th colspan="5" class="border border-slate-400 bg-[#133C55] text-yellow-300 text-[9.5px] font-bold px-2 py-0.5 whitespace-nowrap">${esc(g.gimmick_name)}</th>`).join('')}</tr>
        <tr>${groups.map(() => sh.map(x => `<th class="border border-slate-400 bg-[#1D3557] text-amber-200 text-[8.5px] font-bold px-1 py-1 min-w-[60px]">${x}</th>`).join('')).join('')}</tr>
      </thead><tbody>
        ${dimEntries.map((d, i) => `<tr class="${i%2?'bg-[#60A5FA]/50':'bg-[#93C5FD]/55'} hover:bg-sky-200 text-[9.5px]"><td class="sticky left-0 z-10 border border-slate-400 bg-[#E2E8F0] px-2 py-1 font-bold text-slate-900 whitespace-nowrap">${esc(d.label)}</td>${groups.map(g => { const v = g.byDim.get(d.key) || {}; return ck.map(k => `<td class="border border-slate-300 px-1.5 py-1 text-right tabular-nums whitespace-nowrap ${k==='gap'&&(v[k]||0)!==0?'font-bold text-rose-700':'text-slate-900'}">${fmtSumNum(v[k]||0)}</td>`).join(''); }).join('')}</tr>`).join('')}
        <tr class="bg-[#0B2545] text-white text-[9.5px]"><td class="sticky left-0 z-10 border border-slate-500 bg-[#0B2545] px-2 py-1 font-extrabold">TOTAL</td>${groups.map(g => ck.map(k => `<td class="border border-slate-400 px-1.5 py-1 text-right font-extrabold tabular-nums text-white whitespace-nowrap">${fmtSumNum(g.totals[k])}</td>`).join('')).join('')}</tr>
      </tbody></table></div>`;
  }
  function buildAllDsdSummarizeData() {
    const wk = +dsdSumSelectedWeek || 0, gv = id => document.getElementById(id)?.value || 'ALL';
    const ym = gv('dsdSum_ym'), wh = gv('dsdSum_wh'), ld = gv('dsdSum_leader'), rg = gv('dsdSum_region'), pr = gv('dsdSum_program');
    const fil = dsdRows.filter(r => (!wk || (+r.week||0)===wk) && (ym==='ALL'||(r.ym||normDate(r.date).slice(0,7))===ym) && (wh==='ALL'||normKey(r.wh)===normKey(wh)) && (ld==='ALL'||normKey(r.leader_name)===normKey(ld)) && (rg==='ALL'||normKey(r.region)===normKey(rg)) && (pr==='ALL'||normKey(r.program_name)===normKey(pr)));
    return { filtered:fil, byWh:buildDsdSummarizeSection(fil, r => r.wh, v => toProperWh(v)||'-'), byLeader:buildDsdSummarizeSection(fil, r => r.leader_name, v => String(v||'-').trim().toUpperCase()), byRegion:buildDsdSummarizeSection(fil, r => r.region, v => String(v||'-').trim().toUpperCase()), wkNum:wk, wkLabel:wk>0?`Wk-${wk}`:'All' };
  }
  window.renderDsdSummarizeMatrix = () => {
    const wrap = document.getElementById('dsdSummarizeWrap'), meta = document.getElementById('dsdSumMetaLabel'); if (!wrap) return;
    const { byWh, byLeader, byRegion, wkNum, wkLabel } = buildAllDsdSummarizeData();
    if (meta) meta.textContent = `(${byWh.groups.length} Program/Gimmick • ${byWh.dimEntries.length} WH • ${byLeader.dimEntries.length} Leader • ${byRegion.dimEntries.length} Region • ${wkLabel})`;
    if (!byWh.groups.length) { wrap.innerHTML = '<div class="py-12 text-center text-slate-400 text-[11px] font-semibold">Tidak ada data Dep. Stock Daily untuk kombinasi filter tersebut.</div>'; return; }
    const issues = []; byRegion.groups.forEach(g => byRegion.dimEntries.forEach(d => { const v = g.byDim.get(d.key); if (v && (+v.gap||0) !== 0) issues.push({ region:d.label, program:g.program_name, gimmick:g.gimmick_name, gap:v.gap }); }));
    const note = !issues.length ? `<div class="sticky left-0 max-w-4xl px-3 py-2 rounded-xs bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-semibold"><b>Note :</b> Seluruh data pada <b>${esc(wkLabel)}</b> sudah <b>BALANCE</b>.</div>` : `<div class="sticky left-0 max-w-5xl rounded-xs bg-amber-50 border border-amber-400 text-amber-950 p-2.5 text-[10.5px]"><div class="font-extrabold text-rose-700 mb-1">Note : Ditemukan ${issues.length} item dengan Gap pada ${esc(wkLabel)}</div><ul class="list-disc pl-5 space-y-0.5 text-[10px]">${issues.map(it => `<li><b>Region ${esc(it.region)}</b> — ${esc(it.program)} (${esc(it.gimmick)}) : Gap <b class="text-rose-700">${fmtNum(it.gap)}</b></li>`).join('')}</ul></div>`;
    wrap.innerHTML = renderDsdMatrixTableHtml({ title:'1. Summarize by WH', rowHeaderTitle:'WH NAME', ...byWh, wkNum, wkLabel, showWeekSelector:true }) + renderDsdMatrixTableHtml({ title:'2. Summarize by Leader', rowHeaderTitle:'LEADER NAME', ...byLeader, wkNum, wkLabel, showWeekSelector:false }) + renderDsdMatrixTableHtml({ title:'3. Summarize by Region', rowHeaderTitle:'REGION', ...byRegion, wkNum, wkLabel, showWeekSelector:false }) + note;
  };
  const buildSheet = (sec, hdr) => {
    const sh = ['Request','Realization','Remaining','Return','Gap'], ck = ['req','real','rem','ret','gap'], rp = [hdr], rg = [''], rs = [''];
    sec.groups.forEach(g => sh.forEach((s, i) => { rp.push(i===0?g.program_name:''); rg.push(i===0?g.gimmick_name:''); rs.push(s); }));
    const data = sec.dimEntries.map(d => [d.label, ...sec.groups.flatMap(g => ck.map(k => +((g.byDim.get(d.key)||{})[k])||0))]);
    return XLSX.utils.aoa_to_sheet([rp, rg, rs, ...data, ['TOTAL', ...sec.groups.flatMap(g => ck.map(k => +g.totals[k]||0))]]);
  };
  window.exportDsdSummarizeExcel = async () => {
    const { byWh, byLeader, byRegion, wkLabel } = buildAllDsdSummarizeData(); if (!byWh.groups.length) return;
    if (typeof XLSX === 'undefined') await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js'); if (typeof XLSX === 'undefined') return;
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, buildSheet(byWh, 'WH NAME'), 'By_WH'); XLSX.utils.book_append_sheet(wb, buildSheet(byLeader, 'LEADER NAME'), 'By_Leader'); XLSX.utils.book_append_sheet(wb, buildSheet(byRegion, 'REGION'), 'By_Region');
    XLSX.writeFile(wb, `Dep_Stock_Daily_Summarize_${wkLabel}_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  // Lazy Load Render per 50 baris
  const buildDsdRowHtml = (r, i, prev) => {
    const wk = +r.week||0, isL = dsdLatestWeekNum > 0 && wk === dsdLatestWeekNum, brd = (i > 0 && wk !== (+prev?.week||0)) ? 'border-t-2 border-slate-400' : '';
    return `<tr ondblclick="openDsdModal(${+r.id})" class="${isL?'bg-emerald-50/90':'bg-slate-100/80'} ${brd} hover:bg-blue-100/70 cursor-pointer" title="Double-click untuk View / Edit / Delete"><td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 ${isL?'bg-emerald-100 text-emerald-900':'bg-slate-200 text-slate-700'} font-bold align-middle">${i+1}</td>${COLUMNS.map(c => `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${c.wrap?'whitespace-normal break-words leading-tight':'whitespace-nowrap'}" title="${esc(c.key==='wh'?(toProperWh(r[c.key])||'-'):(r[c.key]??'-'))}">${c.badge?badgeHtml(r[c.key],c.badge):c.isNum?fmtNum(r[c.key]):c.key==='wh'?esc(toProperWh(r[c.key])||'-'):esc(r[c.key]||'-')}</td>`).join('')}</tr>`;
  };
  const updateDsdLazyCountLabel = () => { const c = document.getElementById('dsdCountLabel'); if (c) c.textContent = dsdRenderedCount < dsdFiltered.length ? `(tampil ${dsdRenderedCount.toLocaleString('id-ID')} / ${dsdFiltered.length.toLocaleString('id-ID')} rows • scroll ke bawah untuk muat 50 baris berikutnya)` : `(${dsdFiltered.length.toLocaleString('id-ID')} / ${dsdRows.length.toLocaleString('id-ID')} rows)`; };
  function appendNextDsdRows(batch = DSD_RENDER_BATCH) {
    const tb = document.getElementById('dsdTableBody'); if (!tb || dsdRenderedCount >= dsdFiltered.length) return;
    document.getElementById('dsdLazySentinel')?.remove();
    const end = Math.min(dsdFiltered.length, dsdRenderedCount + batch); let html = '';
    for (let i = dsdRenderedCount; i < end; i++) html += buildDsdRowHtml(dsdFiltered[i], i, i > 0 ? dsdFiltered[i - 1] : null);
    dsdRenderedCount = end; if (html) tb.insertAdjacentHTML('beforeend', html);
    if (dsdRenderedCount < dsdFiltered.length) tb.insertAdjacentHTML('beforeend', `<tr id="dsdLazySentinel"><td colspan="${COLUMNS.length + 1}" class="py-2 text-center text-[10px] font-semibold text-slate-500 bg-slate-50">Scroll ke bawah untuk memuat 50 baris berikutnya (${(dsdFiltered.length - dsdRenderedCount).toLocaleString('id-ID')} baris tersisa)...</td></tr>`);
    updateDsdLazyCountLabel();
  }
  function bindDsdScrollLazyLoad() {
    if (dsdScrollBound) return; const w = document.getElementById('dsdScrollContainer'); if (!w) return;
    w.addEventListener('scroll', () => { if (dsdRenderedCount < dsdFiltered.length && w.scrollTop + w.clientHeight >= w.scrollHeight - 160) appendNextDsdRows(DSD_RENDER_BATCH); }, { passive:true }); dsdScrollBound = true;
  }

  async function preloadDsdFilterOptions() {
    try {
      const [dR, wR, oR] = await Promise.all([fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache:'no-store' })]);
      if (dR.ok) { const j = await dR.json(); dsdRows = Array.isArray(j.rows) ? j.rows : []; dsdLatestWeekNum = dsdRows.reduce((m, r) => Math.max(m, +r.week || 0), 0); }
      if (wR.ok) dsdWeeklyRows = Array.isArray((await wR.json()).rows) ? dsdWeeklyRows : dsdWeeklyRows;
      if (oR.ok) { const j = await oR.json(); dsdOrgUsers = Array.isArray(j.users) ? j.users : []; }
      refreshAllDsdFilterOptions();
    } catch (_) {}
  }

  window.loadDepStockDailyData = async (showNotif = false) => {
    window.closeAllDsdMultiDropdowns(); dsdHasInquired = true; setDsdEmptyStateVisible(false);
    setDsdOverlayState(true, 'Memuat Dep. Stock Daily...', Math.max(dsdCurrentPct, 25), 'Menarik data dari qmaps-server...'); animateDsdProgressTo(92);
    try {
      const [dR, wR, oR] = await Promise.all([fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache:'no-store' })]);
      dsdRows = Array.isArray((await dR.json()).rows) ? (await dR.json()).rows : dsdRows;
    } catch (_) {}
    try {
      const [dR, wR, oR] = await Promise.all([fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache:'no-store' }), fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache:'no-store' })]);
      const dJ = await dR.json(), wJ = wR.ok ? await wR.json() : { rows:[] }, oJ = oR.ok ? await oR.json() : { users:[] };
      dsdRows = Array.isArray(dJ.rows) ? dJ.rows : []; dsdWeeklyRows = Array.isArray(wJ.rows) ? wJ.rows : []; dsdOrgUsers = Array.isArray(oJ.users) ? oJ.users : [];
      dsdLatestWeekNum = dsdRows.reduce((m, r) => Math.max(m, +r.week || 0), 0);
      refreshAllDsdFilterOptions(); window.applyDepStockDailyFilters();
      if (showNotif && typeof showToast === 'function') showToast(`Berhasil memuat ${dsdRows.length.toLocaleString('id-ID')} baris Dep. Stock Daily.`, 'success');
    } catch (e) { typeof showToast === 'function' && showToast('Error Daily: ' + e.message, 'error'); }
    finally { stopDsdProgressTimer(); setDsdOverlayState(true, 'Data siap ditampilkan!', 100, 'Sinkronisasi selesai.'); await new Promise(r => setTimeout(r, 160)); setDsdOverlayState(false); }
  };

  window.applyDepStockDailyFilters = () => {
    const sD = (document.getElementById('dsdF_startDate')?.value || '').trim(), eD = (document.getElementById('dsdF_endDate')?.value || '').trim();
    dsdFiltered = dsdRows.filter(r => {
      const dt = normDate(r.date), ym = r.ym || dt.slice(0, 7), wk = String(+r.week || '');
      return matchMulti('amo', r.amo) && matchMulti('wh', r.wh, true) && matchMulti('region', r.region, true) && matchMulti('leader', r.leader_name, true) && matchMulti('program', r.program_name, true) && matchMulti('gimmick', r.gimmick_name, true) && (!DSD_MULTI_FILTERS.week.selected.size || DSD_MULTI_FILTERS.week.selected.has(wk)) && (!DSD_MULTI_FILTERS.monthYear.selected.size || !ym || DSD_MULTI_FILTERS.monthYear.selected.has(ym)) && (!sD || dt >= sD) && (!eD || dt <= eD);
    }).sort((a, b) => ((+b.week||0) - (+a.week||0)) || String(a.wh||'').localeCompare(String(b.wh||''), 'id', { sensitivity:'base' }) || String(a.region||'').localeCompare(String(b.region||''), 'id', { sensitivity:'base' }));
    const tb = document.getElementById('dsdTableBody'); if (!tb) return; tb.innerHTML = ''; dsdRenderedCount = 0;
    if (!dsdFiltered.length) { tb.innerHTML = `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Dep. Stock Daily yang cocok.</td></tr>`; return updateDsdLazyCountLabel(); }
    const w = document.getElementById('dsdScrollContainer'); if (w) w.scrollTop = 0; bindDsdScrollLazyLoad(); appendNextDsdRows(DSD_RENDER_BATCH);
  };

  window.exportDepStockDailyExcel = async () => {
    if (!dsdFiltered.length) return;
    if (typeof XLSX === 'undefined') await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js'); if (typeof XLSX === 'undefined') return;
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No', ...COLUMNS.map(c => c.label)], ...dsdFiltered.map((r, i) => [i + 1, ...COLUMNS.map(c => c.key === 'wh' ? toProperWh(r[c.key]) : (r[c.key] ?? ''))])]), 'Dep_Stock_Daily');
    XLSX.writeFile(wb, `Dep_Stock_Daily_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };
  window.printDepStockDailyPdf = () => {
    if (!dsdFiltered.length) return; const w = window.open('', '_blank', 'width=1200,height=800'); if (!w) return;
    w.document.write(`<!doctype html><html><head><title>Dep. Stock Daily</title><style>@page{size:landscape;margin:8mm;}body{font-family:Arial,sans-serif;font-size:8.5px;}h2{margin:0 0 6px;color:#1E3A5F;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #999;padding:3px 4px;}th{background:#1E3A5F;color:#fff;}tr:nth-child(even) td{background:#f3f6fa;}</style></head><body><h2>Q-MAPS — Dep. Stock Daily</h2><table><thead><tr>${['No',...COLUMNS.map(c=>c.label)].map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${dsdFiltered.map((r,i)=>`<tr><td style="text-align:center;">${i+1}</td>${COLUMNS.map(c=>`<td style="text-align:${c.align};">${c.isNum?fmtNum(r[c.key]):c.key==='wh'?esc(toProperWh(r[c.key])||'-'):esc(r[c.key]||'-')}</td>`).join('')}</tr>`).join('')}</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>`);
    w.document.close();
  };
  window.mountDepStockDailyView = async () => {
    injectSection(); const sec = document.getElementById('tab-dep-stock-daily'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SMSRA002M1] Master Program MNT. > Dep. Stock Daily';
    setDsdEmptyStateVisible(!dsdHasInquired); await preloadDsdFilterOptions();
  };
})();