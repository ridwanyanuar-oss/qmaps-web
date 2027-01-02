// =========================================================================
// QMAPS MODULE: STOCK RESERVATION (#tab-stock-reservation) — STANDALONE qmaps-server
// File: qmaps/js/stock-reservation-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_STOCK_RESERVATION_LOADED__) return;
  window.__QMAPS_STOCK_RESERVATION_LOADED__ = true;

  const API_URL = '/api/stock_reservation', WEEKLY_API_URL = '/api/dep_stock_weekly';
  const DAILY_API_URL = '/api/dep_stock_daily', PD_API_URL = '/api/program_detail';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';
  const DEFAULT_AMOS = ['Banjarmasin'], DEFAULT_WHS = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];
  const EDITABLE_KEYS = ['amo', 'wh', 'program_name', 'gimmick_name', 'reservation', 'expired_date', 'reservation_date'];
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  let srsvRows = [], srsvWeeklyRows = [], srsvDailyRows = [], srsvPdRows = [], srsvPdHeaders = [];
  let srsvFiltered = [], srsvEditingId = null, srsvInitialSnapshot = '';
  let srsvSumWeekOptions = [], srsvSumSelectedWeek = '';

  const SRSV_MULTI_FILTERS = {
    amo: { id: 'srsvFilterAmo', label: 'Amo', options: [], selected: new Set(), search: '' },
    wh: { id: 'srsvFilterWh', label: 'Wh', options: [], selected: new Set(), search: '' },
    program: { id: 'srsvFilterProgram', label: 'Program Name', options: [], selected: new Set(), search: '' },
    gimmick: { id: 'srsvFilterGimmick', label: 'Gimmick Name', options: [], selected: new Set(), search: '' },
    status: { id: 'srsvFilterStatus', label: 'Status', options: [], selected: new Set(), search: '' },
    balance: { id: 'srsvFilterBalance', label: 'Balance', options: [], selected: new Set(), search: '' },
    inputStatus: { id: 'srsvFilterInputStatus', label: 'Input Status', options: [], selected: new Set(), search: '' },
    expiredDate: { id: 'srsvFilterExpiredDate', label: 'Expired Date', options: [], selected: new Set(), search: '' }
  };

  const COLUMNS = [
    { key: 'amo', label: 'Amo', width: '66px', align: 'left', wrap: true },
    { key: 'wh', label: 'Wh', width: '78px', align: 'left', wrap: true },
    { key: 'program_name', label: 'Program Name', width: '125px', align: 'left', wrap: true },
    { key: 'gimmick_name', label: 'Gimmick Name', width: '115px', align: 'left', wrap: true },
    { key: 'reservation', label: 'Resevation', width: '56px', align: 'right', isNum: true },
    { key: 'open_stock', label: 'Open Stock', width: '48px', align: 'right', isNum: true },
    { key: 'realization_total', label: 'Realization Total', width: '60px', align: 'right', isNum: true },
    { key: 'remaining_budget', label: 'Remaining Budget', width: '60px', align: 'right', isNum: true },
    { key: 'gap_input', label: 'Gap Input', width: '46px', align: 'right', isNum: true },
    { key: 'status', label: 'Status', width: '74px', align: 'center', badge: 'status' },
    { key: 'balance', label: 'Balance', width: '78px', align: 'center', badge: 'balance' },
    { key: 'input_status', label: 'Input Status', width: '66px', align: 'center', badge: 'balance' },
    { key: 'expired_date', label: 'Expired Date', width: '70px', align: 'center', isDate: true },
    { key: 'last_week_update', label: 'Last Week Update', width: '52px', align: 'right', isNum: true },
    { key: 'reservation_date', label: 'Reservation Date', width: '70px', align: 'center', isDate: true }
  ];

  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const normKey = v => String(v || '').trim().toUpperCase();
  const normHeader = h => String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const toNum = v => { if (v === undefined || v === null || v === '') return 0; if (typeof v === 'number') return Number.isFinite(v) ? v : 0; const n = Number(String(v).trim().replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  const fmtNum = v => (Number(v) || 0).toLocaleString('id-ID');
  const fmtSumNum = v => { const n = Number(v) || 0; return n === 0 ? '-' : n.toLocaleString('id-ID'); };
  const normalizeDateVal = v => {
    const s = String(v || '').trim().split(' ')[0]; if (!s || s === '-') return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    return dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : s;
  };
  const getIsoWeekFromDate = ds => {
    const m = normalizeDateVal(ds).match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return 0;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    return Math.ceil((((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1) / 7);
  };
  const monthLabel = mm => { const i = parseInt(mm, 10) - 1; return (i >= 0 && i < 12) ? `${mm} - ${MONTH_NAMES[i]}` : mm; };
  const getLatestOpenStockWeek = () => {
    const open = srsvWeeklyRows.filter(w => (Number(w.open_stock) || 0) > 0 && (Number(w.week) || 0) > 0).map(w => Number(w.week));
    if (open.length) return String(Math.max(...open));
    const all = srsvWeeklyRows.map(w => Number(w.week) || 0).filter(n => n > 0);
    return all.length ? String(Math.max(...all)) : (srsvSumWeekOptions[0] || '');
  };

  function buildMultiSelectHtml(k) {
    const c = SRSV_MULTI_FILTERS[k];
    return `<div class="relative w-full" data-srsv-ms="${k}">
      <button type="button" id="${c.id}_btn" onclick="toggleSrsvMultiDropdown('${k}', event)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800 flex items-center justify-between gap-1 text-left cursor-pointer">
        <span id="${c.id}_label" class="truncate">ALL</span>
        <svg class="w-3 h-3 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" /></svg>
      </button>
      <div id="${c.id}_panel" onclick="event.stopPropagation()" class="hidden absolute left-0 right-0 top-full mt-0.5 z-[1200] bg-white border border-slate-400 rounded-xs shadow-lg p-1.5 min-w-[185px]">
        <input type="text" id="${c.id}_search" placeholder="Cari ${esc(c.label)}..." oninput="filterSrsvMultiOptions('${k}', this.value)" class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500" />
        <div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold">
          <button type="button" onclick="selectAllSrsvMulti('${k}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button>
          <button type="button" onclick="clearSrsvMulti('${k}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button>
        </div>
        <div id="${c.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div>
      </div>
    </div>`;
  }

  function updateSrsvMultiLabel(k) {
    const c = SRSV_MULTI_FILTERS[k], lbl = document.getElementById(`${c.id}_label`); if (!lbl) return;
    if (!c.selected.size) { const q = String(c.search || '').trim(); lbl.textContent = q ? `"${q}"` : 'ALL'; lbl.title = q ? `Pencarian manual: ${q}` : 'ALL'; }
    else if (c.selected.size === 1) { const ok = [...c.selected][0], f = c.options.find(o => o.key === ok); lbl.textContent = lbl.title = f ? f.label : ok; }
    else { lbl.textContent = `${c.selected.size} dipilih`; lbl.title = c.options.filter(o => c.selected.has(o.key)).map(o => o.label).join(', '); }
  }

  function renderSrsvMultiOptions(k) {
    const c = SRSV_MULTI_FILTERS[k], el = document.getElementById(`${c.id}_list`); if (!el) return;
    const q = String(c.search || '').trim().toUpperCase();
    const vis = q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q)) : c.options;
    el.innerHTML = vis.length
      ? vis.map(o => `<label class="flex items-center gap-1.5 px-1 py-0.5 rounded-xs hover:bg-slate-100 cursor-pointer select-none"><input type="checkbox" ${c.selected.has(o.key) ? 'checked' : ''} onchange="onSrsvMultiCheckChange('${k}', '${esc(o.key)}', this.checked)" class="cursor-pointer shrink-0" /><span class="truncate" title="${esc(o.label)}">${esc(o.label)}</span></label>`).join('')
      : `<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>`;
  }

  function populateMultiFilter(k, entries, sortMode = 'asc') {
    const c = SRSV_MULTI_FILTERS[k]; if (!c) return;
    const map = new Map();
    (entries || []).forEach(it => {
      const key = typeof it === 'object' ? String(it.key ?? '') : String(it ?? '').trim();
      const label = typeof it === 'object' ? String(it.label ?? key) : String(it ?? '').trim();
      if (key && !map.has(key)) map.set(key, label || key);
    });
    const arr = [...map.entries()].map(([key, label]) => ({ key, label }));
    arr.sort(sortMode === 'num' ? (a, b) => (Number(a.key) || 0) - (Number(b.key) || 0) : sortMode === 'desc' ? (a, b) => b.label.localeCompare(a.label) : (a, b) => a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }));
    c.options = arr;
    for (const x of [...c.selected]) if (!map.has(x)) c.selected.delete(x);
    updateSrsvMultiLabel(k); renderSrsvMultiOptions(k);
  }

  window.closeAllSrsvMultiDropdowns = () => Object.values(SRSV_MULTI_FILTERS).forEach(c => document.getElementById(`${c.id}_panel`)?.classList.add('hidden'));
  window.toggleSrsvMultiDropdown = (k, e) => {
    e?.stopPropagation(); const c = SRSV_MULTI_FILTERS[k], p = c && document.getElementById(`${c.id}_panel`); if (!p) return;
    const open = p.classList.contains('hidden'); window.closeAllSrsvMultiDropdowns();
    if (open) { p.classList.remove('hidden'); document.getElementById(`${c.id}_search`)?.focus(); }
  };
  window.filterSrsvMultiOptions = (k, txt) => { const c = SRSV_MULTI_FILTERS[k]; if (!c) return; c.search = String(txt || ''); updateSrsvMultiLabel(k); renderSrsvMultiOptions(k); window.applyStockReservationFilters(); };
  window.onSrsvMultiCheckChange = (k, key, chk) => { const c = SRSV_MULTI_FILTERS[k]; if (!c) return; chk ? c.selected.add(key) : c.selected.delete(key); updateSrsvMultiLabel(k); window.applyStockReservationFilters(); };
  window.selectAllSrsvMulti = k => {
    const c = SRSV_MULTI_FILTERS[k]; if (!c) return; const q = String(c.search || '').trim().toUpperCase();
    (q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q)) : c.options).forEach(o => c.selected.add(o.key));
    updateSrsvMultiLabel(k); renderSrsvMultiOptions(k); window.applyStockReservationFilters();
  };
  window.clearSrsvMulti = k => {
    const c = SRSV_MULTI_FILTERS[k]; if (!c) return; c.selected.clear(); c.search = '';
    const s = document.getElementById(`${c.id}_search`); if (s) s.value = '';
    updateSrsvMultiLabel(k); renderSrsvMultiOptions(k); window.applyStockReservationFilters();
  };
  document.addEventListener('click', () => window.closeAllSrsvMultiDropdowns());

  function populateFormSelect(id, vals, selVal, ph) {
    const sel = document.getElementById(id); if (!sel) return;
    const uniq = [...new Set([...vals, ...(selVal ? [selVal] : [])].map(x => String(x || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    sel.innerHTML = `<option value="">-- ${esc(ph)} --</option>` + uniq.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    sel.value = selVal && uniq.includes(selVal) ? selVal : '';
  }

  function updateModalGapColor(gapVal) {
    const el = document.getElementById('srsvF_gap_input'); if (!el) return;
    const nz = Number(gapVal || 0) !== 0;
    el.classList.toggle('text-rose-600', nz); el.classList.toggle('font-extrabold', nz); el.classList.toggle('text-slate-600', !nz);
  }

  const getSrsvFormSnapshot = () => JSON.stringify(Object.fromEntries(EDITABLE_KEYS.map(k => [k, String(document.getElementById(`srsvF_${k}`)?.value ?? '').trim()])));
  const setSaveButtonEnabled = ok => {
    const btn = document.getElementById('srsvSaveBtn'); if (!btn) return;
    btn.disabled = !ok;
    btn.className = ok ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors' : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors';
  };

  window.validateSrsvModalRequired = () => {
    const g = id => String(document.getElementById(id)?.value ?? '').trim();
    const resRaw = g('srsvF_reservation'), resNum = Number(resRaw);
    const valid = Boolean(g('srsvF_amo') && g('srsvF_wh') && g('srsvF_program_name') && g('srsvF_gimmick_name') && resRaw !== '' && Number.isFinite(resNum) && resNum > 0);
    const ok = valid && srsvInitialSnapshot !== '' && getSrsvFormSnapshot() !== srsvInitialSnapshot;
    setSaveButtonEnabled(ok); return ok;
  };

  const sortStockReservationRows = list => list.slice().sort((a, b) => {
    const av = (String(a.status || '').trim().toUpperCase() === 'AVAILABLE' ? 0 : 1) - (String(b.status || '').trim().toUpperCase() === 'AVAILABLE' ? 0 : 1);
    if (av) return av;
    const wh = String(a.wh || '').localeCompare(String(b.wh || ''), 'id', { sensitivity: 'base' }); if (wh) return wh;
    const rem = (Number(b.remaining_budget) || 0) - (Number(a.remaining_budget) || 0); if (rem) return rem;
    const ae = normalizeDateVal(a.expired_date), be = normalizeDateVal(b.expired_date);
    if (ae !== be) return !ae ? 1 : !be ? -1 : ae.localeCompare(be);
    return String(a.program_name || '').localeCompare(String(b.program_name || ''), 'id', { sensitivity: 'base' }) || String(a.gimmick_name || '').localeCompare(String(b.gimmick_name || ''), 'id', { sensitivity: 'base' });
  });

  function injectSection() {
    if (document.getElementById('tab-stock-reservation')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    const sec = document.createElement('section');
    sec.id = 'tab-stock-reservation';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📦 Stock Reservation (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadStockReservationData(true)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg><span>Inquiry</span></button>
          <button type="button" onclick="openSrsvSummarizeModal()" class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs"><span class="font-extrabold text-[11px] leading-none">Σ</span><span>Summarize</span></button>
          <button type="button" onclick="exportStockReservationExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
          <button type="button" onclick="printStockReservationPdf()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Pdf</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Amo</label>${buildMultiSelectHtml('amo')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-700 shrink-0">Program Name</label>${buildMultiSelectHtml('program')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Status</label>${buildMultiSelectHtml('status')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-700 shrink-0">Input Status</label>${buildMultiSelectHtml('inputStatus')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Wh</label>${buildMultiSelectHtml('wh')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-700 shrink-0">Gimmick Name</label>${buildMultiSelectHtml('gimmick')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Balance</label>${buildMultiSelectHtml('balance')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-700 shrink-0">Expired Date</label>${buildMultiSelectHtml('expiredDate')}</div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Stock Reservation</span><span id="srsvCountLabel" class="font-semibold text-slate-600">(0 rows)</span><span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit</span></div>
        <div class="flex items-center gap-2 ml-auto"><div id="srsvKpiWrap" class="flex items-center gap-1.5 text-[10px] font-bold"></div><button type="button" onclick="openStockReservationModal(null)" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs shrink-0">+ Add Stock</button></div>
      </div>
      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srsvLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2"><div class="w-6 h-6 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span class="text-[11px] font-bold text-[#2B547E]">Memuat Stock Reservation dari qmaps-server...</span></div>
        <div class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[9.5px]">
            <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
              <tr><th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] whitespace-normal leading-tight align-middle">No</th>${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}</tr>
            </thead>
            <tbody id="srsvTableBody" class="divide-y divide-slate-200 text-slate-700"><tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Klik <b>Inquiry</b> untuk memuat data...</td></tr></tbody>
          </table>
        </div>
      </div>
      <div id="srsvModal" onclick="closeStockReservationModal()" class="hidden fixed inset-0 z-[1400] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between"><span id="srsvModalTitle" class="text-[12px] font-extrabold">+ Add Stock Reservation</span><button type="button" onclick="closeStockReservationModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button></div>
          <div class="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] bg-[#F8FAFC] max-h-[75vh] overflow-y-auto">
            <div><label class="block font-bold text-slate-700 mb-0.5">Amo <span class="text-rose-600">*</span></label><select id="srsvF_amo" required onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800"></select></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Wh <span class="text-rose-600">*</span></label><select id="srsvF_wh" required onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800"></select></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Program Name <span class="text-rose-600">*</span></label><input id="srsvF_program_name" type="text" required oninput="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Gimmick Name <span class="text-rose-600">*</span></label><input id="srsvF_gimmick_name" type="text" required oninput="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Reservation <span class="text-rose-600">*</span></label><input id="srsvF_reservation" type="number" min="1" step="any" required oninput="recalcSrsvModalFields(); validateSrsvModalRequired();" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-bold" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Open Stock (Auto Weekly)</label><input id="srsvF_open_stock" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Realization Total (Auto Program)</label><input id="srsvF_realization_total" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Remaining Budget (Auto)</label><input id="srsvF_remaining_budget" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Gap Input (Auto)</label><input id="srsvF_gap_input" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Status (Auto)</label><input id="srsvF_status" type="text" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Balance (Auto)</label><input id="srsvF_balance" type="text" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Input Status (Auto)</label><input id="srsvF_input_status" type="text" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Expired Date</label><div class="flex items-center gap-1"><input id="srsvF_expired_date" type="date" oninput="validateSrsvModalRequired()" onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold" /><button type="button" onclick="document.getElementById('srsvF_expired_date').value=''; validateSrsvModalRequired();" title="Kosongkan Expired Date" class="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xs text-[10px] font-bold cursor-pointer">Clear</button></div></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Last Week Update (Auto)</label><input id="srsvF_last_week_update" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-0.5">Reservation Date</label><input id="srsvF_reservation_date" type="date" oninput="validateSrsvModalRequired()" onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-between gap-2">
            <span class="text-[10px] text-slate-500 font-semibold"><span class="text-rose-600 font-bold">*</span> Wajib diisi &amp; ada perubahan data sebelum Save</span>
            <div class="flex items-center gap-2">
              <button type="button" id="srsvDeleteBtn" onclick="deleteStockReservationForm()" class="hidden px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors">🗑️ Hapus</button>
              <button type="button" onclick="closeStockReservationModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="srsvSaveBtn" disabled onclick="saveStockReservationForm()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>
      <div id="srsvSummarizeModal" class="hidden fixed inset-0 z-[1430] bg-white overflow-hidden flex-col w-screen h-screen">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2"><span class="text-[12.5px] font-extrabold">Σ Stock Reservation — Summarize (qmaps-server)</span><span id="srsvSumMetaLabel" class="text-[10px] font-semibold text-sky-200"></span></div>
          <div class="flex items-center gap-1.5"><button type="button" onclick="exportSrsvSummarizeExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button><button type="button" onclick="closeSrsvSummarizeModal()" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button></div>
        </div>
        <div class="px-3 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center gap-3 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Month</label><select id="srsvSum_month" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[100px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Year</label><select id="srsvSum_year" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[78px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Wh</label><select id="srsvSum_wh" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Program</label><select id="srsvSum_program" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[140px]"></select></div>
          <div class="flex items-center gap-1.5"><label class="font-bold text-slate-700">Status</label><select id="srsvSum_status" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[105px]"><option value="ALL">ALL</option><option value="AVAILABLE">AVAILABLE</option><option value="HABIS">HABIS</option></select></div>
        </div>
        <div class="relative flex-1 min-h-0 bg-[#F8FAFC]">
          <div id="srsvSumLoading" class="hidden absolute inset-0 z-30 bg-white/90 items-center justify-center gap-2"><div class="w-7 h-7 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span class="text-[11px] font-bold text-[#1E3A5F]">Menyinkronkan 4 pilar data dari qmaps-server...</span></div>
          <div id="srsvSummarizeWrap" class="w-full h-full overflow-x-scroll overflow-y-scroll p-2 space-y-3"></div>
        </div>
      </div>`;
    mainEl.appendChild(sec);
  }

  function badgeHtml(val, type) {
    const s = String(val || '-').trim(), u = s.toUpperCase();
    if (type === 'status') return `<span class="inline-block px-1.5 py-0.5 rounded-xs ${(u.includes('OUT OF STOCK') || u.includes('HABIS')) ? 'bg-rose-100 text-rose-700 border border-rose-300' : 'bg-emerald-100 text-emerald-700 border border-emerald-300'} text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
    if (type === 'balance') return `<span class="inline-block px-1.5 py-0.5 rounded-xs ${u === 'MATCH' ? 'bg-emerald-100 text-emerald-700 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'} text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
    return esc(s);
  }

  window.recalcSrsvModalFields = () => {
    const res = Number(document.getElementById('srsvF_reservation')?.value || 0);
    const open = Number(document.getElementById('srsvF_open_stock')?.value || 0);
    const real = Number(document.getElementById('srsvF_realization_total')?.value || 0);
    const remain = res - real, gap = res - (open + real);
    document.getElementById('srsvF_remaining_budget').value = remain;
    document.getElementById('srsvF_gap_input').value = gap;
    document.getElementById('srsvF_status').value = remain > 0 ? 'Available' : 'Out Of Stock';
    document.getElementById('srsvF_balance').value = gap === 0 ? 'Match' : 'Need Balance';
    document.getElementById('srsvF_input_status').value = gap === 0 ? 'Match' : gap > 0 ? 'Less Input' : 'Over Input';
    updateModalGapColor(gap);
  };

  function refreshAllSrsvFilterOptions() {
    populateMultiFilter('amo', srsvRows.map(r => r.amo));
    populateMultiFilter('wh', srsvRows.map(r => r.wh));
    populateMultiFilter('program', srsvRows.map(r => r.program_name));
    populateMultiFilter('gimmick', srsvRows.map(r => r.gimmick_name));
    populateMultiFilter('status', srsvRows.map(r => r.status));
    populateMultiFilter('balance', srsvRows.map(r => r.balance));
    populateMultiFilter('inputStatus', srsvRows.map(r => r.input_status));
    const exp = srsvRows.map(r => normalizeDateVal(r.expired_date)).filter(Boolean);
    if (srsvRows.some(r => !normalizeDateVal(r.expired_date))) exp.push({ key: '__EMPTY__', label: '(Kosong / Belum Diisi)' });
    populateMultiFilter('expiredDate', exp);
  }

  window.loadStockReservationData = async (showNotif = false) => {
    const ov = document.getElementById('srsvLoadingOverlay');
    if (ov) { ov.classList.remove('hidden'); ov.classList.add('flex'); }
    try {
      const resp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      if (!json?.success) throw new Error(json?.message || 'Gagal mengambil data.');
      srsvRows = Array.isArray(json.rows) ? json.rows : [];
      refreshAllSrsvFilterOptions(); window.applyStockReservationFilters();
      if (showNotif && typeof showToast === 'function') showToast(`Berhasil memuat ${srsvRows.length.toLocaleString('id-ID')} baris Stock Reservation.`, 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error Stock Reservation: ' + err.message, 'error');
    } finally { if (ov) { ov.classList.add('hidden'); ov.classList.remove('flex'); } }
  };

  const matchMulti = (k, raw) => {
    const c = SRSV_MULTI_FILTERS[k], v = String(raw ?? '').trim();
    if (c.selected.size) return c.selected.has(v);
    const q = String(c.search || '').trim().toUpperCase();
    return q ? v.toUpperCase().includes(q) : true;
  };

  window.applyStockReservationFilters = () => {
    srsvFiltered = sortStockReservationRows(srsvRows.filter(r => {
      if (!matchMulti('amo', r.amo) || !matchMulti('wh', r.wh) || !matchMulti('program', r.program_name) || !matchMulti('gimmick', r.gimmick_name) || !matchMulti('status', r.status) || !matchMulti('balance', r.balance) || !matchMulti('inputStatus', r.input_status)) return false;
      const expVal = normalizeDateVal(r.expired_date) || '__EMPTY__';
      if (SRSV_MULTI_FILTERS.expiredDate.selected.size) return SRSV_MULTI_FILTERS.expiredDate.selected.has(expVal);
      const qExp = String(SRSV_MULTI_FILTERS.expiredDate.search || '').trim().toUpperCase();
      return qExp ? expVal.toUpperCase().includes(qExp) : true;
    }));
    const cnt = document.getElementById('srsvCountLabel');
    if (cnt) cnt.textContent = `(${srsvFiltered.length.toLocaleString('id-ID')} / ${srsvRows.length.toLocaleString('id-ID')} rows)`;
    const sum = k => srsvFiltered.reduce((a, b) => a + (Number(b[k]) || 0), 0);
    const kpi = document.getElementById('srsvKpiWrap');
    if (kpi) kpi.innerHTML = `<span class="px-2 py-0.5 rounded-xs bg-sky-100 text-sky-800 border border-sky-300">Res: ${fmtNum(sum('reservation'))}</span><span class="px-2 py-0.5 rounded-xs bg-emerald-100 text-emerald-800 border border-emerald-300">Open: ${fmtNum(sum('open_stock'))}</span><span class="px-2 py-0.5 rounded-xs bg-indigo-100 text-indigo-800 border border-indigo-300">Real: ${fmtNum(sum('realization_total'))}</span><span class="px-2 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-300">Rem: ${fmtNum(sum('remaining_budget'))}</span>`;
    const tbody = document.getElementById('srsvTableBody'); if (!tbody) return;
    tbody.innerHTML = srsvFiltered.length
      ? srsvFiltered.map((row, idx) => `<tr ondblclick="openStockReservationModal(${Number(row.id)})" class="${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/80 cursor-pointer" title="Double-click untuk edit"><td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600 align-middle">${idx + 1}</td>${COLUMNS.map(c => { const raw = row[c.key]; return `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${c.wrap ? 'whitespace-normal break-words leading-tight' : 'whitespace-nowrap'} ${(c.key === 'gap_input' && (Number(raw) || 0) !== 0) ? 'text-rose-600 font-extrabold' : ''}" title="${esc(raw ?? '-')}">${c.badge ? badgeHtml(raw, c.badge) : (c.isNum ? fmtNum(raw) : esc(raw || '-'))}</td>`; }).join('')}</tr>`).join('')
      : `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Stock Reservation yang cocok.</td></tr>`;
  };

  const formatDateDisplay = iso => { const c = normalizeDateVal(iso), m = c.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (c || '-'); };
  const getOpenStockDateForWeek = wkNum => {
    const t = wkNum > 0 ? srsvWeeklyRows.filter(w => (Number(w.week) || 0) === wkNum) : srsvWeeklyRows;
    if (!t.length) return '-';
    const withO = t.filter(w => (Number(w.open_stock) || 0) > 0 && normalizeDateVal(w.date));
    const pool = withO.length ? withO : t.filter(w => normalizeDateVal(w.date));
    if (!pool.length) return '-';
    const ds = pool.map(w => normalizeDateVal(w.date)).sort();
    return formatDateDisplay(wkNum > 0 ? ds[0] : ds[ds.length - 1]);
  };
  window.onSrsvSumWeekChange = val => { srsvSumSelectedWeek = String(val || '').trim(); window.renderSrsvSummarizeMatrix(); };
  const findPdHeaderIdx = cands => srsvPdHeaders.findIndex(h => cands.includes(normHeader(h)));
  const getPdQtyIdx = () => {
    let i = srsvPdHeaders.findIndex(h => { const k = normHeader(h); return k === 'QTYGIMMICKPK' || k === 'QTYGIMMICK' || k.includes('QTYGIMMICK'); });
    if (i === -1) i = srsvPdHeaders.findIndex(h => normHeader(h).includes('QTY'));
    return i >= 0 ? i : 11;
  };

  function buildSummarizeGroupsData() {
    const selWeek = srsvSumSelectedWeek, selMonth = document.getElementById('srsvSum_month')?.value || 'ALL';
    const selYear = document.getElementById('srsvSum_year')?.value || 'ALL', selWh = document.getElementById('srsvSum_wh')?.value || 'ALL';
    const selProg = document.getElementById('srsvSum_program')?.value || 'ALL', selStatus = document.getElementById('srsvSum_status')?.value || 'ALL';
    const wkNum = Number(selWeek) || 0, hasPeriod = wkNum > 0 || selMonth !== 'ALL' || selYear !== 'ALL';
    const activePg = new Set(), startWkMap = new Map(), weeklyMap = new Map(), dailyMap = new Map(), pdMap = new Map();

    for (const w of srsvWeeklyRows) {
      const wWk = Number(w.week) || 0, dt = normalizeDateVal(w.date), pg = `${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
      if (wWk > 0 && (!startWkMap.get(pg) || wWk < startWkMap.get(pg))) startWkMap.set(pg, wWk);
      if ((selWh !== 'ALL' && normKey(w.wh) !== normKey(selWh)) || (selProg !== 'ALL' && normKey(w.program_name) !== normKey(selProg)) || (selYear !== 'ALL' && dt.slice(0, 4) !== selYear) || (selMonth !== 'ALL' && dt.slice(5, 7) !== selMonth) || (wkNum > 0 && wWk !== wkNum)) continue;
      activePg.add(pg);
      const fk = `${normKey(w.wh)}||${pg}`, cur = weeklyMap.get(fk) || { open_stock: 0, stock_opname: 0, wk_req: 0, wk_ret: 0, wk_real: 0 };
      cur.open_stock += toNum(w.open_stock); cur.stock_opname += toNum(w.stock_opname); cur.wk_req += toNum(w.weekly_request); cur.wk_ret += toNum(w.weekly_return); cur.wk_real += toNum(w.weekly_realization);
      weeklyMap.set(fk, cur);
    }
    for (const d of srsvDailyRows) {
      const dWk = Number(d.week) || 0, dt = normalizeDateVal(d.date), pg = `${normKey(d.program_name)}||${normKey(d.gimmick_name)}`;
      if ((selWh !== 'ALL' && normKey(d.wh) !== normKey(selWh)) || (selProg !== 'ALL' && normKey(d.program_name) !== normKey(selProg)) || (selYear !== 'ALL' && dt.slice(0, 4) !== selYear) || (selMonth !== 'ALL' && dt.slice(5, 7) !== selMonth) || (wkNum > 0 && dWk !== wkNum)) continue;
      activePg.add(pg);
      const fk = `${normKey(d.wh)}||${pg}`, cur = dailyMap.get(fk) || { req: 0, ret: 0 };
      cur.req += toNum(d.request); cur.ret += toNum(d.return_qty); dailyMap.set(fk, cur);
    }
    const pdDt = findPdHeaderIdx(['DATE', 'TANGGAL', 'SALESDATE']), pdWh = findPdHeaderIdx(['WH', 'WAREHOUSE']);
    const pdPr = findPdHeaderIdx(['PROGRAMNAME', 'PROGRAM']), pdGm = findPdHeaderIdx(['GIMMICKNAME', 'REWARD', 'LOYALTY']), pdQt = getPdQtyIdx();
    for (const r of srsvPdRows) {
      const dt = normalizeDateVal(pdDt >= 0 ? r[pdDt] : ''), pWh = normKey(pdWh >= 0 ? r[pdWh] : ''), pPr = normKey(pdPr >= 0 ? r[pdPr] : ''), pGm = normKey(pdGm >= 0 ? r[pdGm] : '');
      if (!pWh && !pPr) continue;
      const pg = `${pPr}||${pGm}`;
      if ((selWh !== 'ALL' && pWh !== normKey(selWh)) || (selProg !== 'ALL' && pPr !== normKey(selProg)) || (selYear !== 'ALL' && dt.slice(0, 4) !== selYear) || (selMonth !== 'ALL' && dt.slice(5, 7) !== selMonth) || (wkNum > 0 && getIsoWeekFromDate(dt) !== wkNum)) continue;
      activePg.add(pg); pdMap.set(`${pWh}||${pg}`, (pdMap.get(`${pWh}||${pg}`) || 0) + toNum(r[pdQt]));
    }

    const baseRes = srsvRows.filter(r => (selWh === 'ALL' || normKey(r.wh) === normKey(selWh)) && (selProg === 'ALL' || normKey(r.program_name) === normKey(selProg)));
    const whList = [...new Set([...DEFAULT_WHS, ...baseRes.map(r => String(r.wh || '').trim()).filter(Boolean)])].filter(w => selWh === 'ALL' || normKey(w) === normKey(selWh)).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
    const zero = () => ({ budget: 0, reservasi: 0, real_total: 0, rem_total: 0, gap_total: 0, wk_open: 0, wk_req: 0, wk_real: 0, wk_rem: 0, wk_ret: 0, wk_gap_inp: 0, wk_gap_ret: 0, wk_opname: 0 });
    const groupMap = new Map();

    for (const r of baseRes) {
      const pg = `${normKey(r.program_name)}||${normKey(r.gimmick_name)}`;
      if (hasPeriod && !activePg.has(pg)) continue;
      if (!groupMap.has(pg)) groupMap.set(pg, { key: pg, program_name: String(r.program_name || '').trim(), gimmick_name: String(r.gimmick_name || '').trim(), starting_week: startWkMap.get(pg) || 0, byWh: new Map(), totals: zero() });
      const g = groupMap.get(pg), whKey = normKey(r.wh), fk = `${whKey}||${pg}`;
      const wd = weeklyMap.get(fk) || {}, dd = dailyMap.get(fk) || {}, pdR = pdMap.has(fk) ? toNum(pdMap.get(fk)) : null;
      const wkOpen = toNum(wd.open_stock), wkReq = dd.req !== undefined ? toNum(dd.req) : toNum(wd.wk_req), wkRet = dd.ret !== undefined ? toNum(dd.ret) : toNum(wd.wk_ret);
      const wkReal = pdR !== null ? pdR : toNum(wd.wk_real), wkRem = wkReq - wkReal;
      const vals = { budget: toNum(r.reservation), reservasi: toNum(r.reservation), real_total: toNum(r.realization_total), rem_total: toNum(r.remaining_budget), gap_total: toNum(r.gap_input), wk_open: wkOpen, wk_req: wkReq, wk_real: wkReal, wk_rem: wkRem, wk_ret: wkRet, wk_gap_inp: wkRet === 0 ? (wkReq - (wkReal + wkRem + wkRet)) : (wkRet - wkRem), wk_gap_ret: wkRet === 0 ? 0 : (wkRet - wkRem), wk_opname: (wkOpen - wkReq) + wkRet };
      const cell = g.byWh.get(whKey) || zero();
      Object.keys(vals).forEach(k => { cell[k] += vals[k]; g.totals[k] += vals[k]; });
      g.byWh.set(whKey, cell);
    }

    let groups = [...groupMap.values()];
    if (selStatus === 'AVAILABLE') groups = groups.filter(g => g.totals.rem_total > 0);
    else if (selStatus === 'HABIS') groups = groups.filter(g => g.totals.rem_total <= 0);
    groups.sort((a, b) => ((a.totals.rem_total > 0 ? 0 : 1) - (b.totals.rem_total > 0 ? 0 : 1)) || (b.totals.rem_total - a.totals.rem_total) || a.program_name.localeCompare(b.program_name, 'id', { sensitivity: 'base' }) || a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity: 'base' }));
    return { whList, groups, wkLabel: wkNum > 0 ? `Wk-${wkNum}` : 'All', selWeek: wkNum, selMonth, selYear };
  }

  function buildGapNotesHtml(whList, groups, wkLabel) {
    const issues = [];
    for (const g of groups) for (const wh of whList) {
      const d = g.byWh.get(normKey(wh)); if (!d) continue;
      const gt = Number(d.gap_total) || 0, gwi = Number(d.wk_gap_inp) || 0, gwr = Number(d.wk_gap_ret) || 0;
      if (gt || gwi || gwr) {
        const dt = [];
        if (gt) dt.push(`Gap Input Total: <b>${fmtNum(gt)}</b> (${gt > 0 ? 'Less Input' : 'Over Input'})`);
        if (gwi) dt.push(`Gap Input ${wkLabel}: <b>${fmtNum(gwi)}</b> (${gwi < 0 ? 'Less Input' : 'Over Input'})`);
        if (gwr) dt.push(`Gap Return ${wkLabel}: <b>${fmtNum(gwr)}</b>`);
        issues.push({ wh, program: g.program_name, gimmick: g.gimmick_name, text: dt.join(' • ') });
      }
    }
    if (!issues.length) return `<div class="sticky left-0 max-w-4xl px-3 py-2 rounded-xs bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-semibold"><b>Note :</b> Seluruh data Program / Gimmick pada periode <b>${esc(wkLabel)}</b> sudah <b>MATCH</b> (tidak ada selisih / gap).</div>`;
    return `<div class="sticky left-0 max-w-5xl rounded-xs bg-amber-50 border border-amber-400 text-amber-950 p-2.5 text-[10.5px] shadow-2xs"><div class="font-extrabold text-rose-700 mb-1.5">Note : Ditemukan ${issues.length} item yang belum Match / memiliki Gap pada periode ${esc(wkLabel)}</div><ul class="list-disc pl-5 space-y-1 text-[10px] leading-snug">${issues.map(it => `<li><span class="font-bold text-slate-900">${esc(it.wh)}</span> — <span class="font-bold text-[#1E3A5F]">${esc(it.program)}</span> (<span class="font-semibold text-slate-700">${esc(it.gimmick)}</span>) : <span class="text-rose-700">${it.text}</span></li>`).join('')}</ul></div>`;
  }

  window.openSrsvSummarizeModal = async () => {
    const modal = document.getElementById('srsvSummarizeModal'), loadEl = document.getElementById('srsvSumLoading');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
    if (loadEl) { loadEl.classList.remove('hidden'); loadEl.classList.add('flex'); }
    try {
      const [sr, wk, dy, pd] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${DAILY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${PD_API_URL}?offset=0&limit=5000&_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      if (sr.ok) srsvRows = (await sr.json()).rows || [];
      if (wk.ok) srsvWeeklyRows = (await wk.json()).rows || [];
      if (dy.ok) srsvDailyRows = (await dy.json()).rows || [];
      if (pd.ok) { const j = await pd.json(); srsvPdHeaders = j.headers || []; srsvPdRows = j.rows || []; }

      srsvSumWeekOptions = [...new Set([...srsvWeeklyRows.map(w => String(Number(w.week) || '')), ...srsvDailyRows.map(d => String(Number(d.week) || '')), ...srsvRows.map(r => String(Number(r.last_week_update) || ''))].filter(x => x && x !== '0'))].sort((a, b) => (Number(b) || 0) - (Number(a) || 0));
      srsvSumSelectedWeek = getLatestOpenStockWeek();

      const pdDt = findPdHeaderIdx(['DATE', 'TANGGAL', 'SALESDATE']);
      const fill = (id, vals, mapFn = v => v) => { const el = document.getElementById(id); if (el) { el.innerHTML = `<option value="ALL">ALL</option>` + vals.map(v => `<option value="${esc(v)}">${esc(mapFn(v))}</option>`).join(''); el.value = 'ALL'; } };
      fill('srsvSum_month', [...new Set([...srsvWeeklyRows.map(w => normalizeDateVal(w.date).slice(5, 7)), ...srsvDailyRows.map(d => normalizeDateVal(d.date).slice(5, 7)), ...srsvPdRows.map(r => normalizeDateVal(pdDt >= 0 ? r[pdDt] : '').slice(5, 7))].filter(Boolean))].sort(), monthLabel);
      fill('srsvSum_year', [...new Set([...srsvWeeklyRows.map(w => normalizeDateVal(w.date).slice(0, 4)), ...srsvDailyRows.map(d => normalizeDateVal(d.date).slice(0, 4)), ...srsvPdRows.map(r => normalizeDateVal(pdDt >= 0 ? r[pdDt] : '').slice(0, 4))].filter(Boolean))].sort((a, b) => b.localeCompare(a)));
      fill('srsvSum_wh', [...new Set([...DEFAULT_WHS, ...srsvRows.map(r => String(r.wh || '').trim()).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' })));
      fill('srsvSum_program', [...new Set(srsvRows.map(r => String(r.program_name || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' })));
      const st = document.getElementById('srsvSum_status'); if (st) st.value = 'ALL';
      window.renderSrsvSummarizeMatrix();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Summarize: ' + err.message, 'error');
    } finally { if (loadEl) { loadEl.classList.add('hidden'); loadEl.classList.remove('flex'); } }
  };

  window.closeSrsvSummarizeModal = () => { const m = document.getElementById('srsvSummarizeModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };

  window.renderSrsvSummarizeMatrix = () => {
    const wrap = document.getElementById('srsvSummarizeWrap'), meta = document.getElementById('srsvSumMetaLabel'); if (!wrap) return;
    const { whList, groups, wkLabel, selWeek } = buildSummarizeGroupsData();
    if (meta) meta.textContent = `(${groups.filter(g => g.totals.rem_total > 0).length} Available • ${groups.length} Program/Gimmick • ${whList.length} WH • ${wkLabel})`;
    if (!groups.length) { wrap.innerHTML = `<div class="py-12 text-center text-slate-400 text-[11px] font-semibold">Tidak ada data aktivitas pada 4 pilar untuk kombinasi filter tersebut.</div>`; return; }
    const subH = ['Budget Total', 'Reservasi Total', 'Realization Total', 'Remaining Total', 'Gap Input Total', `Open Stock ${wkLabel}`, `Request ${wkLabel}`, `Realization ${wkLabel}`, `Remaining ${wkLabel}`, `Return ${wkLabel}`, `Gap Input ${wkLabel}`, `Gap Return ${wkLabel}`, `Stock Opname ${wkLabel}`];
    const colK = ['budget', 'reservasi', 'real_total', 'rem_total', 'gap_total', 'wk_open', 'wk_req', 'wk_real', 'wk_rem', 'wk_ret', 'wk_gap_inp', 'wk_gap_ret', 'wk_opname'];

    wrap.innerHTML = `<table class="border-collapse text-[9.5px] bg-white shadow-sm w-max min-w-full">
      <thead class="sticky top-0 z-20">
        <tr>
          <th rowspan="3" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-1.5 min-w-[125px] align-middle">
            <div class="text-[9px] text-sky-200 font-bold tracking-wide">WEEK</div>
            <div class="my-1"><select id="srsvSum_week" onchange="onSrsvSumWeekChange(this.value)" class="w-full px-2 py-0.5 bg-yellow-300 hover:bg-yellow-200 text-slate-900 font-extrabold text-[13px] rounded-xs text-center cursor-pointer border border-yellow-500 focus:outline-none"><option value="" ${selWeek === 0 ? 'selected' : ''}>ALL</option>${srsvSumWeekOptions.map(w => `<option value="${esc(w)}" ${String(selWeek) === String(w) ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></div>
            <div class="text-[8.5px] text-slate-200 font-semibold">${esc(getOpenStockDateForWeek(selWeek))}</div>
          </th>
          ${groups.map(g => { const pct = g.totals.budget > 0 ? Math.min(100, Math.round((g.totals.real_total / g.totals.budget) * 100)) : 0; return `<th colspan="13" class="border border-slate-400 bg-white px-2 py-1"><div class="flex items-center justify-between gap-2 text-[9.5px]"><span class="px-2 py-0.5 bg-[#0B2545] text-white font-bold rounded-xs">Starting Week ${g.starting_week || '-'}</span><span class="px-2 py-0.5 ${pct >= 100 ? 'bg-lime-400' : 'bg-amber-300'} text-slate-900 font-extrabold rounded-xs border border-slate-600">${pct}%</span></div></th>`; }).join('')}
        </tr>
        <tr>${groups.map(g => `<th colspan="13" class="border border-slate-400 ${g.totals.rem_total <= 0 ? 'bg-[#166534] text-yellow-200' : 'bg-sky-700 text-white'} text-[9.5px] font-extrabold py-0.5 tracking-wide">${g.totals.rem_total <= 0 ? 'HABIS' : 'AVAILABLE'}</th>`).join('')}</tr>
        <tr>${groups.map(g => `<th colspan="13" class="border border-slate-400 ${g.totals.gap_total === 0 ? 'bg-[#22C55E]' : 'bg-amber-400'} text-slate-900 text-[9.5px] font-extrabold py-0.5 tracking-wide">${g.totals.gap_total === 0 ? 'MATCH' : 'NEED BALANCE'}</th>`).join('')}</tr>
        <tr><th rowspan="3" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-2 text-[10px] font-extrabold align-middle">WH NAME</th>${groups.map(g => `<th colspan="13" class="border border-slate-400 bg-[#0B2545] text-white text-[10px] font-extrabold px-2 py-1 whitespace-nowrap">${esc(g.program_name)}</th>`).join('')}</tr>
        <tr>${groups.map(g => `<th colspan="13" class="border border-slate-400 bg-[#133C55] text-yellow-300 text-[9.5px] font-bold px-2 py-0.5 whitespace-nowrap">${esc(g.gimmick_name)}</th>`).join('')}</tr>
        <tr>${groups.map(() => subH.map(sh => `<th class="border border-slate-400 bg-[#1D3557] text-amber-200 text-[8.5px] font-bold px-1 py-1 min-w-[58px] whitespace-normal leading-tight align-middle">${esc(sh)}</th>`).join('')).join('')}</tr>
      </thead>
      <tbody>
        ${whList.map((wh, ri) => `<tr class="${ri % 2 === 1 ? 'bg-[#60A5FA]/60' : 'bg-[#93C5FD]/65'} hover:bg-sky-200 text-[9.5px]"><td class="sticky left-0 z-10 border border-slate-400 bg-[#E2E8F0] px-2 py-1 font-bold text-slate-900 whitespace-nowrap">${esc(wh)}</td>${groups.map(g => { const d = g.byWh.get(normKey(wh)) || {}; return colK.map(ck => { const v = Number(d[ck]) || 0; return `<td class="border border-slate-300 px-1.5 py-1 text-right tabular-nums whitespace-nowrap ${(ck === 'gap_total' || ck === 'wk_gap_inp' || ck === 'wk_gap_ret' || ck === 'rem_total') && v !== 0 ? 'font-bold text-rose-800' : 'text-slate-900'}">${fmtSumNum(v)}</td>`; }).join(''); }).join('')}</tr>`).join('')}
        <tr class="bg-[#0B2545] text-white text-[9.5px]"><td class="sticky left-0 z-10 border border-slate-500 bg-[#0B2545] px-2 py-1 font-extrabold">TOTAL</td>${groups.map(g => colK.map(ck => `<td class="border border-slate-400 px-1.5 py-1 text-right font-extrabold tabular-nums text-white whitespace-nowrap">${fmtSumNum(Number(g.totals[ck]) || 0)}</td>`).join('')).join('')}</tr>
      </tbody>
    </table>${buildGapNotesHtml(whList, groups, wkLabel)}`;
  };

  window.exportSrsvSummarizeExcel = async () => {
    const { whList, groups, wkLabel } = buildSummarizeGroupsData(); if (!groups.length) return;
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    if (typeof XLSX === 'undefined') return;
    const subH = ['Budget Total', 'Reservasi Total', 'Realization Total', 'Remaining Total', 'Gap Input Total', `Open Stock ${wkLabel}`, `Request ${wkLabel}`, `Realization ${wkLabel}`, `Remaining ${wkLabel}`, `Return ${wkLabel}`, `Gap Input ${wkLabel}`, `Gap Return ${wkLabel}`, `Stock Opname ${wkLabel}`];
    const colK = ['budget', 'reservasi', 'real_total', 'rem_total', 'gap_total', 'wk_open', 'wk_req', 'wk_real', 'wk_rem', 'wk_ret', 'wk_gap_inp', 'wk_gap_ret', 'wk_opname'];
    const rP = ['WH NAME'], rG = [''], rS = [''];
    groups.forEach(g => subH.forEach((sh, i) => { rP.push(i === 0 ? g.program_name : ''); rG.push(i === 0 ? g.gimmick_name : ''); rS.push(sh); }));
    const dRows = whList.map(wh => { const wk = normKey(wh), r = [wh]; groups.forEach(g => { const d = g.byWh.get(wk) || {}; colK.forEach(ck => r.push(Number(d[ck]) || 0)); }); return r; });
    const tRow = ['TOTAL']; groups.forEach(g => colK.forEach(ck => tRow.push(Number(g.totals[ck]) || 0)));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([rP, rG, rS, ...dRows, tRow]), 'Summarize');
    XLSX.writeFile(wb, `Stock_Reservation_Summarize_${wkLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  window.openStockReservationModal = id => {
    srsvEditingId = id || null;
    const modal = document.getElementById('srsvModal'), title = document.getElementById('srsvModalTitle'), delBtn = document.getElementById('srsvDeleteBtn');
    const row = srsvEditingId ? srsvRows.find(r => Number(r.id) === Number(srsvEditingId)) : null;
    if (title) title.textContent = row ? `✏️ Edit Stock Reservation #${row.id}` : '+ Add Stock Reservation';
    if (delBtn) delBtn.classList.toggle('hidden', !row);
    const d = row || { amo: 'Banjarmasin', wh: '', program_name: '', gimmick_name: '', reservation: '', open_stock: 0, realization_total: 0, remaining_budget: 0, gap_input: 0, status: 'Out Of Stock', balance: 'Match', input_status: 'Match', expired_date: '', last_week_update: 0, reservation_date: new Date().toISOString().slice(0, 10) };
    populateFormSelect('srsvF_amo', [...DEFAULT_AMOS, ...srsvRows.map(r => r.amo)], d.amo, 'Pilih Amo');
    populateFormSelect('srsvF_wh', [...DEFAULT_WHS, ...srsvRows.map(r => r.wh)], d.wh, 'Pilih Wh');
    COLUMNS.forEach(c => { if (c.key === 'amo' || c.key === 'wh') return; const el = document.getElementById(`srsvF_${c.key}`); if (el) el.value = c.isDate ? normalizeDateVal(d[c.key]) : (d[c.key] ?? ''); });
    updateModalGapColor(d.gap_input); srsvInitialSnapshot = getSrsvFormSnapshot(); setSaveButtonEnabled(false);
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
  };

  window.closeStockReservationModal = () => {
    srsvInitialSnapshot = ''; setSaveButtonEnabled(false);
    const m = document.getElementById('srsvModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.saveStockReservationForm = async () => {
    if (!window.validateSrsvModalRequired()) return typeof showToast === 'function' && showToast('Pastikan field wajib terisi (Reservation > 0) dan ada perubahan data sebelum Save.', 'warning');
    const payload = Object.fromEntries(COLUMNS.map(c => { const v = document.getElementById(`srsvF_${c.key}`)?.value ?? ''; return [c.key, c.isNum ? (Number(v) || 0) : String(v).trim()]; }));
    setSaveButtonEnabled(false);
    try {
      const resp = await fetch(srsvEditingId ? `${API_URL}/${srsvEditingId}` : API_URL, { method: srsvEditingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SYNC_TOKEN}` }, body: JSON.stringify(payload) });
      const res = await resp.json();
      if (!resp.ok || !res.success) throw new Error(res.message || `HTTP ${resp.status}`);
      window.closeStockReservationModal();
      if (typeof showToast === 'function') showToast(srsvEditingId ? 'Data Stock Reservation diperbarui.' : 'Stock Reservation baru ditambahkan.', 'success');
      await window.loadStockReservationData(false);
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menyimpan: ' + err.message, 'error');
      window.validateSrsvModalRequired();
    }
  };

  window.deleteStockReservationForm = async () => {
    if (!srsvEditingId) return;
    const row = srsvRows.find(r => Number(r.id) === Number(srsvEditingId));
    if (!confirm(`Yakin ingin menghapus Stock Reservation "${row ? `${row.wh} - ${row.program_name} (${row.gimmick_name})` : `#${srsvEditingId}`}"?`)) return;
    const delBtn = document.getElementById('srsvDeleteBtn');
    if (delBtn) { delBtn.disabled = true; delBtn.textContent = 'Menghapus...'; }
    setSaveButtonEnabled(false);
    try {
      const resp = await fetch(`${API_URL}/${srsvEditingId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${SYNC_TOKEN}` } });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
      window.closeStockReservationModal();
      if (typeof showToast === 'function') showToast('Data Stock Reservation berhasil dihapus.', 'success');
      await window.loadStockReservationData(false);
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menghapus: ' + err.message, 'error');
      window.validateSrsvModalRequired();
    } finally { if (delBtn) { delBtn.disabled = false; delBtn.textContent = '🗑️ Hapus'; } }
  };

  window.exportStockReservationExcel = async () => {
    if (!srsvFiltered.length) return typeof showToast === 'function' && showToast('Tidak ada data untuk di-export.', 'warning');
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    if (typeof XLSX === 'undefined') return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No', ...COLUMNS.map(c => c.label)], ...srsvFiltered.map((r, i) => [i + 1, ...COLUMNS.map(c => r[c.key] ?? '')])]), 'Stock_Reservation');
    XLSX.writeFile(wb, `Stock_Reservation_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  window.printStockReservationPdf = () => {
    if (!srsvFiltered.length) return typeof showToast === 'function' && showToast('Tidak ada data untuk dicetak.', 'warning');
    const win = window.open('', '_blank', 'width=1200,height=800');
    if (!win) return typeof showToast === 'function' && showToast('Izinkan popup browser untuk mencetak PDF.', 'warning');
    win.document.write(`<!doctype html><html><head><title>Stock Reservation - ${new Date().toISOString().slice(0, 10)}</title><style>@page{size:landscape;margin:10mm;}body{font-family:Arial,sans-serif;font-size:9px;color:#111;}h2{margin:0 0 6px;font-size:14px;color:#1E3A5F;}.meta{margin-bottom:8px;color:#555;font-size:9px;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #999;padding:3px 5px;}th{background:#1E3A5F;color:#fff;font-weight:bold;}tr:nth-child(even) td{background:#f3f6fa;}</style></head><body><h2>Q-MAPS — Stock Reservation Report</h2><div class="meta">Dicetak: ${new Date().toLocaleString('id-ID')} | Total: ${srsvFiltered.length} baris</div><table><thead><tr>${['No', ...COLUMNS.map(c => c.label)].map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${srsvFiltered.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td>${COLUMNS.map(c => `<td style="text-align:${c.align};${(c.key === 'gap_input' && (Number(r[c.key]) || 0) !== 0) ? 'color:#e11d48;font-weight:bold;' : ''}">${c.isNum ? fmtNum(r[c.key]) : esc(r[c.key] || '-')}</td>`).join('')}</tr>`).join('')}</tbody></table><script>window.onload=function(){window.print();};<\/script></body></html>`);
    win.document.close();
  };

  window.mountStockReservationView = async () => {
    injectSection();
    const sec = document.getElementById('tab-stock-reservation'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SMSRA002M1] Master Program MNT. > Stock Reservation';
    await window.loadStockReservationData(false);
  };
})();