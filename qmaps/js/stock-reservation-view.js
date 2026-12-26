// =========================================================================
// QMAPS MODULE: STOCK RESERVATION (#tab-stock-reservation) — STANDALONE qmaps-server
// File: qmaps/js/stock-reservation-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_STOCK_RESERVATION_LOADED__) return;
  window.__QMAPS_STOCK_RESERVATION_LOADED__ = true;

  const API_URL = '/api/stock_reservation';
  const WEEKLY_API_URL = '/api/dep_stock_weekly';
  const DAILY_API_URL = '/api/dep_stock_daily';
  const PD_API_URL = '/api/program_detail';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';

  const DEFAULT_AMOS = ['Banjarmasin'];
  const DEFAULT_WHS = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];
  const EDITABLE_KEYS = ['amo', 'wh', 'program_name', 'gimmick_name', 'reservation', 'expired_date', 'reservation_date'];

  // 4 Pilar Data
  let srsvRows = [];
  let srsvWeeklyRows = [];
  let srsvDailyRows = [];
  let srsvPdRows = [];
  let srsvPdHeaders = [];

  let srsvFiltered = [];
  let srsvEditingId = null;
  let srsvInitialSnapshot = '';

  // State Filter Week di dalam kotak kuning Summarize
  let srsvSumWeekOptions = [];
  let srsvSumSelectedWeek = ''; // default: week terbaru open stock di dep_stock_weekly

  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  // State dropdown checklist multi-select dengan search manual untuk filter bar utama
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

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normKey(val) {
    return String(val || '').trim().toUpperCase();
  }

  function normHeader(h) {
    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function toNum(v) {
    if (v === undefined || v === null || v === '') return 0;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    const cleaned = String(v).trim().replace(/,/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtNum(v) {
    return (Number(v) || 0).toLocaleString('id-ID');
  }

  function fmtSumNum(v) {
    const n = Number(v) || 0;
    if (n === 0) return '-';
    return n.toLocaleString('id-ID');
  }

  function normalizeDateVal(v) {
    const s = String(v || '').trim().split(' ')[0];
    if (!s || s === '-') return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    return s;
  }

  function getIsoWeekFromDate(dateStr) {
    const iso = normalizeDateVal(dateStr);
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return 0;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function monthLabel(mm) {
    const idx = parseInt(mm, 10) - 1;
    return (idx >= 0 && idx < 12) ? `${mm} - ${MONTH_NAMES[idx]}` : mm;
  }

  // Ambil week terbaru yang memiliki open_stock > 0 di dep_stock_weekly
  function getLatestOpenStockWeek() {
    const openWeeks = srsvWeeklyRows
      .filter(w => (Number(w.open_stock) || 0) > 0 && (Number(w.week) || 0) > 0)
      .map(w => Number(w.week) || 0);
    if (openWeeks.length > 0) {
      return String(Math.max(...openWeeks));
    }
    const allWeeks = srsvWeeklyRows
      .map(w => Number(w.week) || 0)
      .filter(n => n > 0);
    if (allWeeks.length > 0) {
      return String(Math.max(...allWeeks));
    }
    return srsvSumWeekOptions[0] || '';
  }

  // =========================================================================
  // DROPDOWN CHECKLIST + SEARCH MANUAL (PUTIH BERSIH TANPA WARNA KUNING)
  // =========================================================================
  function buildMultiSelectHtml(filterKey) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    return `
      <div class="relative w-full" data-srsv-ms="${filterKey}">
        <button type="button" id="${cfg.id}_btn" onclick="toggleSrsvMultiDropdown('${filterKey}', event)"
          class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800 flex items-center justify-between gap-1 text-left cursor-pointer">
          <span id="${cfg.id}_label" class="truncate">ALL</span>
          <svg class="w-3 h-3 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" />
          </svg>
        </button>
        <div id="${cfg.id}_panel" onclick="event.stopPropagation()"
          class="hidden absolute left-0 right-0 top-full mt-0.5 z-[1200] bg-white border border-slate-400 rounded-xs shadow-lg p-1.5 min-w-[185px]">
          <input type="text" id="${cfg.id}_search"
            placeholder="Cari ${esc(cfg.label)}..."
            oninput="filterSrsvMultiOptions('${filterKey}', this.value)"
            class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500" />
          <div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold">
            <button type="button" onclick="selectAllSrsvMulti('${filterKey}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button>
            <button type="button" onclick="clearSrsvMulti('${filterKey}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button>
          </div>
          <div id="${cfg.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div>
        </div>
      </div>
    `;
  }

  function updateSrsvMultiLabel(filterKey) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    const lbl = document.getElementById(`${cfg.id}_label`);
    if (!lbl) return;
    const count = cfg.selected.size;
    if (count === 0) {
      const q = String(cfg.search || '').trim();
      lbl.textContent = q ? `"${q}"` : 'ALL';
      lbl.title = q ? `Pencarian manual: ${q}` : 'ALL';
    } else if (count === 1) {
      const onlyKey = [...cfg.selected][0];
      const found = cfg.options.find(o => o.key === onlyKey);
      const text = found ? found.label : onlyKey;
      lbl.textContent = text;
      lbl.title = text;
    } else {
      lbl.textContent = `${count} dipilih`;
      lbl.title = cfg.options.filter(o => cfg.selected.has(o.key)).map(o => o.label).join(', ');
    }
  }

  function renderSrsvMultiOptions(filterKey) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    const listEl = document.getElementById(`${cfg.id}_list`);
    if (!listEl) return;

    const q = String(cfg.search || '').trim().toUpperCase();
    const visible = q
      ? cfg.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q))
      : cfg.options;

    if (!visible.length) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>`;
      return;
    }

    listEl.innerHTML = visible.map(o => {
      const checked = cfg.selected.has(o.key) ? 'checked' : '';
      return `
        <label class="flex items-center gap-1.5 px-1 py-0.5 rounded-xs hover:bg-slate-100 cursor-pointer select-none">
          <input type="checkbox" ${checked} onchange="onSrsvMultiCheckChange('${filterKey}', '${esc(o.key)}', this.checked)" class="cursor-pointer shrink-0" />
          <span class="truncate" title="${esc(o.label)}">${esc(o.label)}</span>
        </label>
      `;
    }).join('');
  }

  function populateMultiFilter(filterKey, entries, sortMode = 'asc') {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    if (!cfg) return;

    const map = new Map();
    (entries || []).forEach(item => {
      const key = typeof item === 'object' ? String(item.key ?? '') : String(item ?? '').trim();
      const label = typeof item === 'object' ? String(item.label ?? key) : String(item ?? '').trim();
      if (!key) return;
      if (!map.has(key)) map.set(key, label || key);
    });

    const arr = [...map.entries()].map(([key, label]) => ({ key, label }));
    if (sortMode === 'num') {
      arr.sort((a, b) => (Number(a.key) || 0) - (Number(b.key) || 0));
    } else if (sortMode === 'desc') {
      arr.sort((a, b) => b.label.localeCompare(a.label));
    } else {
      arr.sort((a, b) => a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }));
    }

    cfg.options = arr;
    for (const k of [...cfg.selected]) {
      if (!map.has(k)) cfg.selected.delete(k);
    }

    updateSrsvMultiLabel(filterKey);
    renderSrsvMultiOptions(filterKey);
  }

  window.closeAllSrsvMultiDropdowns = function () {
    Object.values(SRSV_MULTI_FILTERS).forEach(cfg => {
      const panel = document.getElementById(`${cfg.id}_panel`);
      if (panel) panel.classList.add('hidden');
    });
  };

  window.toggleSrsvMultiDropdown = function (filterKey, evt) {
    if (evt) evt.stopPropagation();
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const panel = document.getElementById(`${cfg.id}_panel`);
    if (!panel) return;
    const isHidden = panel.classList.contains('hidden');
    window.closeAllSrsvMultiDropdowns();
    if (isHidden) {
      panel.classList.remove('hidden');
      const srch = document.getElementById(`${cfg.id}_search`);
      if (srch) srch.focus();
    }
  };

  window.filterSrsvMultiOptions = function (filterKey, text) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.search = String(text || '');
    updateSrsvMultiLabel(filterKey);
    renderSrsvMultiOptions(filterKey);
    window.applyStockReservationFilters();
  };

  window.onSrsvMultiCheckChange = function (filterKey, key, checked) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    if (checked) cfg.selected.add(key);
    else cfg.selected.delete(key);
    updateSrsvMultiLabel(filterKey);
    window.applyStockReservationFilters();
  };

  window.selectAllSrsvMulti = function (filterKey) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const q = String(cfg.search || '').trim().toUpperCase();
    const targets = q
      ? cfg.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q))
      : cfg.options;
    targets.forEach(o => cfg.selected.add(o.key));
    updateSrsvMultiLabel(filterKey);
    renderSrsvMultiOptions(filterKey);
    window.applyStockReservationFilters();
  };

  window.clearSrsvMulti = function (filterKey) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.selected.clear();
    cfg.search = '';
    const srch = document.getElementById(`${cfg.id}_search`);
    if (srch) srch.value = '';
    updateSrsvMultiLabel(filterKey);
    renderSrsvMultiOptions(filterKey);
    window.applyStockReservationFilters();
  };

  document.addEventListener('click', () => {
    window.closeAllSrsvMultiDropdowns();
  });

  function populateFormSelect(id, values, selectedVal, placeholderLabel) {
    const sel = document.getElementById(id);
    if (!sel) return;
    const merged = [...values];
    if (selectedVal) merged.push(selectedVal);
    const uniq = Array.from(new Set(merged.map(x => String(x || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
    sel.innerHTML =
      `<option value="">-- ${esc(placeholderLabel)} --</option>` +
      uniq.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    sel.value = selectedVal && uniq.includes(selectedVal) ? selectedVal : '';
  }

  function updateModalGapColor(gapVal) {
    const el = document.getElementById('srsvF_gap_input');
    if (!el) return;
    const isNonZero = Number(gapVal || 0) !== 0;
    el.classList.toggle('text-rose-600', isNonZero);
    el.classList.toggle('font-extrabold', isNonZero);
    el.classList.toggle('text-slate-600', !isNonZero);
  }

  function getSrsvFormSnapshot() {
    const snap = {};
    EDITABLE_KEYS.forEach(k => {
      const el = document.getElementById(`srsvF_${k}`);
      snap[k] = el ? String(el.value ?? '').trim() : '';
    });
    return JSON.stringify(snap);
  }

  function setSaveButtonEnabled(enabled) {
    const btn = document.getElementById('srsvSaveBtn');
    if (!btn) return;
    btn.disabled = !enabled;
    btn.className = enabled
      ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors'
      : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors';
  }

  window.validateSrsvModalRequired = function () {
    const amo = String(document.getElementById('srsvF_amo')?.value || '').trim();
    const wh = String(document.getElementById('srsvF_wh')?.value || '').trim();
    const prog = String(document.getElementById('srsvF_program_name')?.value || '').trim();
    const gim = String(document.getElementById('srsvF_gimmick_name')?.value || '').trim();
    const resRaw = String(document.getElementById('srsvF_reservation')?.value ?? '').trim();
    const resNum = Number(resRaw);

    const isRequiredValid = Boolean(amo && wh && prog && gim && resRaw !== '' && Number.isFinite(resNum) && resNum > 0);
    const isDirty = srsvInitialSnapshot !== '' && getSrsvFormSnapshot() !== srsvInitialSnapshot;
    const canSave = isRequiredValid && isDirty;

    setSaveButtonEnabled(canSave);
    return canSave;
  };

  function sortStockReservationRows(list) {
    return list.slice().sort((a, b) => {
      const aAvail = String(a.status || '').trim().toUpperCase() === 'AVAILABLE' ? 0 : 1;
      const bAvail = String(b.status || '').trim().toUpperCase() === 'AVAILABLE' ? 0 : 1;
      if (aAvail !== bAvail) return aAvail - bAvail;

      const whCmp = String(a.wh || '').localeCompare(String(b.wh || ''), 'id', { sensitivity: 'base' });
      if (whCmp !== 0) return whCmp;

      const remDiff = (Number(b.remaining_budget) || 0) - (Number(a.remaining_budget) || 0);
      if (remDiff !== 0) return remDiff;

      const aExp = normalizeDateVal(a.expired_date);
      const bExp = normalizeDateVal(b.expired_date);
      if (aExp !== bExp) {
        if (!aExp) return 1;
        if (!bExp) return -1;
        return aExp.localeCompare(bExp);
      }

      const progCmp = String(a.program_name || '').localeCompare(String(b.program_name || ''), 'id', { sensitivity: 'base' });
      if (progCmp !== 0) return progCmp;
      return String(a.gimmick_name || '').localeCompare(String(b.gimmick_name || ''), 'id', { sensitivity: 'base' });
    });
  }

  function injectSection() {
    if (document.getElementById('tab-stock-reservation')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const sec = document.createElement('section');
    sec.id = 'tab-stock-reservation';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <!-- Header Toolbar: Inquiry, Summarize, Excel, Pdf, Close -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📦 Stock Reservation (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadStockReservationData(true)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span>Inquiry</span>
          </button>
          <button type="button" onclick="openSrsvSummarizeModal()"
            class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors">
            <span class="font-extrabold text-[11px] leading-none">Σ</span>
            <span>Summarize</span>
          </button>
          <button type="button" onclick="exportStockReservationExcel()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="printStockReservationPdf()"
            class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Pdf
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Bar Utama (2 baris x 4 kolom, Putih Bersih, Tanpa Week/Month/Year) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Amo</label>
          ${buildMultiSelectHtml('amo')}
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Program Name</label>
          ${buildMultiSelectHtml('program')}
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Status</label>
          ${buildMultiSelectHtml('status')}
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Input Status</label>
          ${buildMultiSelectHtml('inputStatus')}
        </div>

        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Wh</label>
          ${buildMultiSelectHtml('wh')}
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Gimmick Name</label>
          ${buildMultiSelectHtml('gimmick')}
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Balance</label>
          ${buildMultiSelectHtml('balance')}
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Expired Date</label>
          ${buildMultiSelectHtml('expiredDate')}
        </div>
      </div>

      <!-- Summary KPI Mini Bar + Tombol + Add Stock (gaya Excel) di atas kolom Reservation Date -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Stock Reservation</span>
          <span id="srsvCountLabel" class="font-semibold text-slate-600">(0 rows)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <div id="srsvKpiWrap" class="flex items-center gap-1.5 text-[10px] font-bold"></div>
          <button type="button" onclick="openStockReservationModal(null)"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs shrink-0">
            + Add Stock
          </button>
        </div>
      </div>

      <!-- Table -->
      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srsvLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2">
          <div class="w-6 h-6 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-bold text-[#2B547E]">Memuat Stock Reservation dari qmaps-server...</span>
        </div>
        <div class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[9.5px]">
            <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
              <tr>
                <th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] whitespace-normal leading-tight align-middle">No</th>
                ${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}
              </tr>
            </thead>
            <tbody id="srsvTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Klik <b>Inquiry</b> untuk memuat data...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal Add / Edit Stock -->
      <div id="srsvModal" onclick="closeStockReservationModal()" class="hidden fixed inset-0 z-[1400] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between">
            <span id="srsvModalTitle" class="text-[12px] font-extrabold">+ Add Stock Reservation</span>
            <button type="button" onclick="closeStockReservationModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] bg-[#F8FAFC] max-h-[75vh] overflow-y-auto">
            <div>
              <label class="block font-bold text-slate-700 mb-0.5">Amo <span class="text-rose-600">*</span></label>
              <select id="srsvF_amo" required onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800"></select>
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-0.5">Wh <span class="text-rose-600">*</span></label>
              <select id="srsvF_wh" required onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800"></select>
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-0.5">Program Name <span class="text-rose-600">*</span></label>
              <input id="srsvF_program_name" type="text" required oninput="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-0.5">Gimmick Name <span class="text-rose-600">*</span></label>
              <input id="srsvF_gimmick_name" type="text" required oninput="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-0.5">Reservation <span class="text-rose-600">*</span></label>
              <input id="srsvF_reservation" type="number" min="1" step="any" required oninput="recalcSrsvModalFields(); validateSrsvModalRequired();" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-bold" />
            </div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Open Stock (Auto Weekly)</label><input id="srsvF_open_stock" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Realization Total (Auto Program)</label><input id="srsvF_realization_total" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Remaining Budget (Auto)</label><input id="srsvF_remaining_budget" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Gap Input (Auto)</label><input id="srsvF_gap_input" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Status (Auto)</label><input id="srsvF_status" type="text" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Balance (Auto)</label><input id="srsvF_balance" type="text" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Input Status (Auto)</label><input id="srsvF_input_status" type="text" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div>
              <label class="block font-bold text-slate-700 mb-0.5">Expired Date</label>
              <div class="flex items-center gap-1">
                <input id="srsvF_expired_date" type="date" oninput="validateSrsvModalRequired()" onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-semibold" />
                <button type="button" onclick="document.getElementById('srsvF_expired_date').value=''; validateSrsvModalRequired();" title="Kosongkan Expired Date" class="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xs text-[10px] font-bold cursor-pointer">Clear</button>
              </div>
            </div>
            <div><label class="block font-bold text-slate-700 mb-0.5">Last Week Update (Auto)</label><input id="srsvF_last_week_update" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-600" /></div>
            <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-0.5">Reservation Date</label><input id="srsvF_reservation_date" type="date" oninput="validateSrsvModalRequired()" onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-between gap-2">
            <span class="text-[10px] text-slate-500 font-semibold"><span class="text-rose-600 font-bold">*</span> Wajib diisi &amp; ada perubahan data sebelum Save</span>
            <div class="flex items-center gap-2">
              <button type="button" onclick="closeStockReservationModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="srsvSaveBtn" disabled onclick="saveStockReservationForm()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal Summarize FULLSCREEN dengan Scroll Bar Horizontal & Vertikal -->
      <div id="srsvSummarizeModal" class="hidden fixed inset-0 z-[1430] bg-white overflow-hidden flex-col w-screen h-screen">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-[12.5px] font-extrabold">Σ Stock Reservation — Summarize (qmaps-server)</span>
            <span id="srsvSumMetaLabel" class="text-[10px] font-semibold text-sky-200"></span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="exportSrsvSummarizeExcel()"
              class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">
              Excel
            </button>
            <button type="button" onclick="closeSrsvSummarizeModal()"
              class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              Close
            </button>
          </div>
        </div>

        <!-- Filter Bar khusus Summarize (Month, Year, Wh, Program, Status) — Week ada di kotak kuning tabel -->
        <div class="px-3 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center gap-3 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Month</label>
            <select id="srsvSum_month" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[100px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Year</label>
            <select id="srsvSum_year" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[78px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Wh</label>
            <select id="srsvSum_wh" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Program</label>
            <select id="srsvSum_program" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[140px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Status</label>
            <select id="srsvSum_status" onchange="renderSrsvSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[105px]">
              <option value="ALL">ALL</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="HABIS">HABIS</option>
            </select>
          </div>
        </div>

        <!-- Area Matrix Horizontal & Vertikal Fullscreen dengan Scroll Bar + Note di bawah tabel -->
        <div class="relative flex-1 min-h-0 bg-[#F8FAFC]">
          <div id="srsvSumLoading" class="hidden absolute inset-0 z-30 bg-white/90 items-center justify-center gap-2">
            <div class="w-7 h-7 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
            <span class="text-[11px] font-bold text-[#1E3A5F]">Menyinkronkan 4 pilar data dari qmaps-server...</span>
          </div>
          <div id="srsvSummarizeWrap" class="w-full h-full overflow-x-scroll overflow-y-scroll p-2 space-y-3"></div>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  function badgeHtml(val, type) {
    const s = String(val || '-').trim();
    const u = s.toUpperCase();
    if (type === 'status') {
      if (u.includes('OUT OF STOCK') || u.includes('HABIS')) {
        return `<span class="inline-block px-1.5 py-0.5 rounded-xs bg-rose-100 text-rose-700 border border-rose-300 text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
      }
      return `<span class="inline-block px-1.5 py-0.5 rounded-xs bg-emerald-100 text-emerald-700 border border-emerald-300 text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
    }
    if (type === 'balance') {
      if (u === 'MATCH') {
        return `<span class="inline-block px-1.5 py-0.5 rounded-xs bg-emerald-100 text-emerald-700 border border-emerald-300 text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
      }
      return `<span class="inline-block px-1.5 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
    }
    return esc(s);
  }

  window.recalcSrsvModalFields = function () {
    const res = Number(document.getElementById('srsvF_reservation')?.value || 0);
    const open = Number(document.getElementById('srsvF_open_stock')?.value || 0);
    const real = Number(document.getElementById('srsvF_realization_total')?.value || 0);
    const remain = res - real;
    const gap = res - (open + real);
    document.getElementById('srsvF_remaining_budget').value = remain;
    document.getElementById('srsvF_gap_input').value = gap;
    document.getElementById('srsvF_status').value = remain > 0 ? 'Available' : 'Out Of Stock';
    document.getElementById('srsvF_balance').value = gap === 0 ? 'Match' : 'Need Balance';
    document.getElementById('srsvF_input_status').value =
      gap === 0 ? 'Match' : gap > 0 ? 'Less Input' : 'Over Input';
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

    const expEntries = srsvRows.map(r => normalizeDateVal(r.expired_date)).filter(Boolean);
    if (srsvRows.some(r => !normalizeDateVal(r.expired_date))) {
      expEntries.push({ key: '__EMPTY__', label: '(Kosong / Belum Diisi)' });
    }
    populateMultiFilter('expiredDate', expEntries);
  }

  window.loadStockReservationData = async function (showNotif = false) {
    const overlay = document.getElementById('srsvLoadingOverlay');
    if (overlay) { overlay.classList.remove('hidden'); overlay.classList.add('flex'); }
    try {
      const resp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      if (!json || !json.success) throw new Error(json?.message || 'Gagal mengambil data.');
      srsvRows = Array.isArray(json.rows) ? json.rows : [];

      refreshAllSrsvFilterOptions();
      window.applyStockReservationFilters();
      if (showNotif && typeof showToast === 'function') {
        showToast(`Berhasil memuat ${srsvRows.length.toLocaleString('id-ID')} baris Stock Reservation.`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error Stock Reservation: ' + err.message, 'error');
    } finally {
      if (overlay) { overlay.classList.add('hidden'); overlay.classList.remove('flex'); }
    }
  };

  function matchMulti(filterKey, rawVal) {
    const cfg = SRSV_MULTI_FILTERS[filterKey];
    const valStr = String(rawVal ?? '').trim();
    if (cfg.selected.size > 0) return cfg.selected.has(valStr);
    const q = String(cfg.search || '').trim().toUpperCase();
    if (q) return valStr.toUpperCase().includes(q);
    return true;
  }

  window.applyStockReservationFilters = function () {
    const matched = srsvRows.filter(r => {
      if (!matchMulti('amo', r.amo)) return false;
      if (!matchMulti('wh', r.wh)) return false;
      if (!matchMulti('program', r.program_name)) return false;
      if (!matchMulti('gimmick', r.gimmick_name)) return false;
      if (!matchMulti('status', r.status)) return false;
      if (!matchMulti('balance', r.balance)) return false;
      if (!matchMulti('inputStatus', r.input_status)) return false;

      const expVal = normalizeDateVal(r.expired_date) || '__EMPTY__';
      if (SRSV_MULTI_FILTERS.expiredDate.selected.size > 0) {
        if (!SRSV_MULTI_FILTERS.expiredDate.selected.has(expVal)) return false;
      } else {
        const qExp = String(SRSV_MULTI_FILTERS.expiredDate.search || '').trim().toUpperCase();
        if (qExp && !expVal.toUpperCase().includes(qExp)) return false;
      }

      return true;
    });

    srsvFiltered = sortStockReservationRows(matched);

    const cntEl = document.getElementById('srsvCountLabel');
    if (cntEl) cntEl.textContent = `(${srsvFiltered.length.toLocaleString('id-ID')} / ${srsvRows.length.toLocaleString('id-ID')} rows)`;

    const totRes = srsvFiltered.reduce((a, b) => a + (Number(b.reservation) || 0), 0);
    const totOpen = srsvFiltered.reduce((a, b) => a + (Number(b.open_stock) || 0), 0);
    const totReal = srsvFiltered.reduce((a, b) => a + (Number(b.realization_total) || 0), 0);
    const totRem = srsvFiltered.reduce((a, b) => a + (Number(b.remaining_budget) || 0), 0);
    const kpi = document.getElementById('srsvKpiWrap');
    if (kpi) {
      kpi.innerHTML = `
        <span class="px-2 py-0.5 rounded-xs bg-sky-100 text-sky-800 border border-sky-300">Res: ${fmtNum(totRes)}</span>
        <span class="px-2 py-0.5 rounded-xs bg-emerald-100 text-emerald-800 border border-emerald-300">Open: ${fmtNum(totOpen)}</span>
        <span class="px-2 py-0.5 rounded-xs bg-indigo-100 text-indigo-800 border border-indigo-300">Real: ${fmtNum(totReal)}</span>
        <span class="px-2 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-300">Rem: ${fmtNum(totRem)}</span>
      `;
    }

    const tbody = document.getElementById('srsvTableBody');
    if (!tbody) return;
    if (srsvFiltered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Stock Reservation yang cocok.</td></tr>`;
      return;
    }

    tbody.innerHTML = srsvFiltered.map((row, idx) => {
      const cells = COLUMNS.map(c => {
        const raw = row[c.key];
        const content = c.badge
          ? badgeHtml(raw, c.badge)
          : (c.isNum ? fmtNum(raw) : esc(raw || '-'));
        const wrapCls = c.wrap
          ? 'whitespace-normal break-words leading-tight'
          : 'whitespace-nowrap';
        const gapCls = (c.key === 'gap_input' && (Number(raw) || 0) !== 0)
          ? 'text-rose-600 font-extrabold'
          : '';
        return `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${wrapCls} ${gapCls}" title="${esc(raw ?? '-')}">${content}</td>`;
      }).join('');
      return `
        <tr ondblclick="openStockReservationModal(${Number(row.id)})" class="${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/80 cursor-pointer" title="Double-click untuk edit">
          <td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600 align-middle">${idx + 1}</td>
          ${cells}
        </tr>
      `;
    }).join('');
  };

  // =========================================================================
  // SUMMARIZE VIEW FULLSCREEN (4 PILAR DATA + DEFAULT WEEK OPEN STOCK TERBARU + NOTE GAP)
  // =========================================================================
  function formatDateDisplay(isoDate) {
    const clean = normalizeDateVal(isoDate);
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (clean || '-');
  }

  function getOpenStockDateForWeek(wkNum) {
    if (!srsvWeeklyRows.length) return '-';

    const targetRows = wkNum > 0
      ? srsvWeeklyRows.filter(w => (Number(w.week) || 0) === wkNum)
      : srsvWeeklyRows;

    if (!targetRows.length) return '-';

    const withOpen = targetRows.filter(w => (Number(w.open_stock) || 0) > 0 && normalizeDateVal(w.date));
    const pool = withOpen.length ? withOpen : targetRows.filter(w => normalizeDateVal(w.date));
    if (!pool.length) return '-';

    const dates = pool.map(w => normalizeDateVal(w.date)).sort();
    return formatDateDisplay(wkNum > 0 ? dates[0] : dates[dates.length - 1]);
  }

  window.onSrsvSumWeekChange = function (val) {
    srsvSumSelectedWeek = String(val || '').trim();
    window.renderSrsvSummarizeMatrix();
  };

  function findPdHeaderIdx(candidates) {
    return srsvPdHeaders.findIndex(h => candidates.includes(normHeader(h)));
  }

  function getPdQtyIdx() {
    let idx = srsvPdHeaders.findIndex(h => {
      const k = normHeader(h);
      return k === 'QTYGIMMICKPK' || k === 'QTYGIMMICK' || k.includes('QTYGIMMICK');
    });
    if (idx === -1) idx = srsvPdHeaders.findIndex(h => normHeader(h).includes('QTY'));
    return idx >= 0 ? idx : 11;
  }

  function buildSummarizeGroupsData() {
    const selWeek = srsvSumSelectedWeek;
    const selMonth = document.getElementById('srsvSum_month')?.value || 'ALL';
    const selYear = document.getElementById('srsvSum_year')?.value || 'ALL';
    const selWh = document.getElementById('srsvSum_wh')?.value || 'ALL';
    const selProg = document.getElementById('srsvSum_program')?.value || 'ALL';
    const selStatus = document.getElementById('srsvSum_status')?.value || 'ALL';

    const wkNum = Number(selWeek) || 0;
    const hasPeriodFilter = wkNum > 0 || selMonth !== 'ALL' || selYear !== 'ALL';

    const activePgInPeriod = new Set();

    // Pilar 2: Dep. Stock Weekly -> Starting Week, Open Stock, Stock Opname
    const startingWeekMap = new Map();
    const weeklyByKey = new Map();

    for (const w of srsvWeeklyRows) {
      const wWk = Number(w.week) || 0;
      const dt = normalizeDateVal(w.date);
      const wYr = dt.slice(0, 4);
      const wMo = dt.slice(5, 7);
      const pgKey = `${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;

      if (wWk > 0) {
        const curStart = startingWeekMap.get(pgKey);
        if (!curStart || wWk < curStart) startingWeekMap.set(pgKey, wWk);
      }

      if (selWh !== 'ALL' && normKey(w.wh) !== normKey(selWh)) continue;
      if (selProg !== 'ALL' && normKey(w.program_name) !== normKey(selProg)) continue;
      if (selYear !== 'ALL' && wYr !== selYear) continue;
      if (selMonth !== 'ALL' && wMo !== selMonth) continue;
      if (wkNum > 0 && wWk !== wkNum) continue;

      activePgInPeriod.add(pgKey);
      const fullKey = `${normKey(w.wh)}||${pgKey}`;
      const cur = weeklyByKey.get(fullKey) || { open_stock: 0, stock_opname: 0, wk_req: 0, wk_ret: 0, wk_real: 0 };
      cur.open_stock += toNum(w.open_stock);
      cur.stock_opname += toNum(w.stock_opname);
      cur.wk_req += toNum(w.weekly_request);
      cur.wk_ret += toNum(w.weekly_return);
      cur.wk_real += toNum(w.weekly_realization);
      weeklyByKey.set(fullKey, cur);
    }

    // Pilar 3: Dep. Stock Daily -> Request & Return
    const dailyByKey = new Map();
    for (const d of srsvDailyRows) {
      const dWk = Number(d.week) || 0;
      const dt = normalizeDateVal(d.date);
      const dYr = dt.slice(0, 4);
      const dMo = dt.slice(5, 7);
      const pgKey = `${normKey(d.program_name)}||${normKey(d.gimmick_name)}`;

      if (selWh !== 'ALL' && normKey(d.wh) !== normKey(selWh)) continue;
      if (selProg !== 'ALL' && normKey(d.program_name) !== normKey(selProg)) continue;
      if (selYear !== 'ALL' && dYr !== selYear) continue;
      if (selMonth !== 'ALL' && dMo !== selMonth) continue;
      if (wkNum > 0 && dWk !== wkNum) continue;

      activePgInPeriod.add(pgKey);
      const fullKey = `${normKey(d.wh)}||${pgKey}`;
      const cur = dailyByKey.get(fullKey) || { req: 0, ret: 0 };
      cur.req += toNum(d.request);
      cur.ret += toNum(d.return_qty);
      dailyByKey.set(fullKey, cur);
    }

    // Pilar 4: Program Detail View -> Realization
    const pdDateIdx = findPdHeaderIdx(['DATE', 'TANGGAL', 'SALESDATE']);
    const pdWhIdx = findPdHeaderIdx(['WH', 'WAREHOUSE']);
    const pdProgIdx = findPdHeaderIdx(['PROGRAMNAME', 'PROGRAM']);
    const pdGimIdx = findPdHeaderIdx(['GIMMICKNAME', 'REWARD', 'LOYALTY']);
    const pdQtyIdx = getPdQtyIdx();

    const pdByKey = new Map();
    for (const row of srsvPdRows) {
      const dt = normalizeDateVal(pdDateIdx >= 0 ? row[pdDateIdx] : '');
      const pYr = dt.slice(0, 4);
      const pMo = dt.slice(5, 7);
      const pWk = getIsoWeekFromDate(dt);
      const pWh = normKey(pdWhIdx >= 0 ? row[pdWhIdx] : '');
      const pProg = normKey(pdProgIdx >= 0 ? row[pdProgIdx] : '');
      const pGim = normKey(pdGimIdx >= 0 ? row[pdGimIdx] : '');
      const qty = toNum(row[pdQtyIdx]);
      if (!pWh && !pProg) continue;

      const pgKey = `${pProg}||${pGim}`;
      if (selWh !== 'ALL' && pWh !== normKey(selWh)) continue;
      if (selProg !== 'ALL' && pProg !== normKey(selProg)) continue;
      if (selYear !== 'ALL' && pYr !== selYear) continue;
      if (selMonth !== 'ALL' && pMo !== selMonth) continue;
      if (wkNum > 0 && pWk !== wkNum) continue;

      activePgInPeriod.add(pgKey);
      const fullKey = `${pWh}||${pgKey}`;
      pdByKey.set(fullKey, (pdByKey.get(fullKey) || 0) + qty);
    }

    // Pilar 1: Stock Reservation sebagai basis Budget / Reservasi Total
    const baseRes = srsvRows.filter(r => {
      if (selWh !== 'ALL' && normKey(r.wh) !== normKey(selWh)) return false;
      if (selProg !== 'ALL' && normKey(r.program_name) !== normKey(selProg)) return false;
      return true;
    });

    const whList = Array.from(new Set([
      ...DEFAULT_WHS,
      ...baseRes.map(r => String(r.wh || '').trim()).filter(Boolean)
    ])).filter(w => selWh === 'ALL' || normKey(w) === normKey(selWh))
      .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));

    const groupMap = new Map();
    for (const r of baseRes) {
      const pgKey = `${normKey(r.program_name)}||${normKey(r.gimmick_name)}`;

      if (hasPeriodFilter && !activePgInPeriod.has(pgKey)) continue;

      if (!groupMap.has(pgKey)) {
        groupMap.set(pgKey, {
          key: pgKey,
          program_name: String(r.program_name || '').trim(),
          gimmick_name: String(r.gimmick_name || '').trim(),
          starting_week: startingWeekMap.get(pgKey) || 0,
          byWh: new Map(),
          totals: {
            budget: 0, reservasi: 0, real_total: 0, rem_total: 0, gap_total: 0,
            wk_open: 0, wk_req: 0, wk_real: 0, wk_rem: 0, wk_ret: 0,
            wk_gap_inp: 0, wk_gap_ret: 0, wk_opname: 0
          }
        });
      }

      const g = groupMap.get(pgKey);
      const whKey = normKey(r.wh);
      const fullKey = `${whKey}||${pgKey}`;

      const wData = weeklyByKey.get(fullKey) || {};
      const dData = dailyByKey.get(fullKey) || {};
      const pdReal = pdByKey.has(fullKey) ? toNum(pdByKey.get(fullKey)) : null;

      const budget = toNum(r.reservation);
      const reservasi = toNum(r.reservation);
      const realTotal = toNum(r.realization_total);
      const remTotal = toNum(r.remaining_budget);
      const gapTotal = toNum(r.gap_input);

      const wkOpen = toNum(wData.open_stock);
      const wkReq = dData.req !== undefined ? toNum(dData.req) : toNum(wData.wk_req);
      const wkRet = dData.ret !== undefined ? toNum(dData.ret) : toNum(wData.wk_ret);
      const wkReal = pdReal !== null ? pdReal : toNum(wData.wk_real);
      const wkRem = wkReq - wkReal;
      const wkGapInp = wkRet === 0 ? (wkReq - (wkReal + wkRem + wkRet)) : (wkRet - wkRem);
      const wkGapRet = wkRet === 0 ? 0 : (wkRet - wkRem);
      const wkOpname = (wkOpen - wkReq) + wkRet;

      const cell = g.byWh.get(whKey) || {
        budget: 0, reservasi: 0, real_total: 0, rem_total: 0, gap_total: 0,
        wk_open: 0, wk_req: 0, wk_real: 0, wk_rem: 0, wk_ret: 0,
        wk_gap_inp: 0, wk_gap_ret: 0, wk_opname: 0
      };
      cell.budget += budget;
      cell.reservasi += reservasi;
      cell.real_total += realTotal;
      cell.rem_total += remTotal;
      cell.gap_total += gapTotal;
      cell.wk_open += wkOpen;
      cell.wk_req += wkReq;
      cell.wk_real += wkReal;
      cell.wk_rem += wkRem;
      cell.wk_ret += wkRet;
      cell.wk_gap_inp += wkGapInp;
      cell.wk_gap_ret += wkGapRet;
      cell.wk_opname += wkOpname;
      g.byWh.set(whKey, cell);

      g.totals.budget += budget;
      g.totals.reservasi += reservasi;
      g.totals.real_total += realTotal;
      g.totals.rem_total += remTotal;
      g.totals.gap_total += gapTotal;
      g.totals.wk_open += wkOpen;
      g.totals.wk_req += wkReq;
      g.totals.wk_real += wkReal;
      g.totals.wk_rem += wkRem;
      g.totals.wk_ret += wkRet;
      g.totals.wk_gap_inp += wkGapInp;
      g.totals.wk_gap_ret += wkGapRet;
      g.totals.wk_opname += wkOpname;
    }

    let groups = Array.from(groupMap.values());

    if (selStatus === 'AVAILABLE') {
      groups = groups.filter(g => g.totals.rem_total > 0);
    } else if (selStatus === 'HABIS') {
      groups = groups.filter(g => g.totals.rem_total <= 0);
    }

    // SELALU URUTKAN DARI YANG STOCK AVAILABLE DULU, lalu sisa stok terbesar -> A-Z
    groups.sort((a, b) => {
      const aAvail = a.totals.rem_total > 0 ? 0 : 1;
      const bAvail = b.totals.rem_total > 0 ? 0 : 1;
      if (aAvail !== bAvail) return aAvail - bAvail;

      const remDiff = b.totals.rem_total - a.totals.rem_total;
      if (remDiff !== 0) return remDiff;

      const pCmp = a.program_name.localeCompare(b.program_name, 'id', { sensitivity: 'base' });
      return pCmp !== 0 ? pCmp : a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity: 'base' });
    });

    return {
      whList,
      groups,
      wkLabel: wkNum > 0 ? `Wk-${wkNum}` : 'All',
      selWeek: wkNum,
      selMonth,
      selYear
    };
  }

  function buildGapNotesHtml(whList, groups, wkLabel) {
    const issues = [];

    for (const g of groups) {
      for (const whName of whList) {
        const d = g.byWh.get(normKey(whName));
        if (!d) continue;

        const gapTotal = Number(d.gap_total) || 0;
        const gapWkInp = Number(d.wk_gap_inp) || 0;
        const gapWkRet = Number(d.wk_gap_ret) || 0;

        if (gapTotal !== 0 || gapWkInp !== 0 || gapWkRet !== 0) {
          const details = [];
          if (gapTotal !== 0) {
            const label = gapTotal > 0 ? 'Less Input' : 'Over Input';
            details.push(`Gap Input Total: <b>${fmtNum(gapTotal)}</b> (${label})`);
          }
          if (gapWkInp !== 0) {
            const label = gapWkInp < 0 ? 'Less Input' : 'Over Input';
            details.push(`Gap Input ${wkLabel}: <b>${fmtNum(gapWkInp)}</b> (${label})`);
          }
          if (gapWkRet !== 0) {
            details.push(`Gap Return ${wkLabel}: <b>${fmtNum(gapWkRet)}</b>`);
          }
          issues.push({
            wh: whName,
            program: g.program_name,
            gimmick: g.gimmick_name,
            text: details.join(' • ')
          });
        }
      }
    }

    if (!issues.length) {
      return `
        <div class="sticky left-0 max-w-4xl px-3 py-2 rounded-xs bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-semibold">
          <b>Note :</b> Seluruh data Program / Gimmick pada periode <b>${esc(wkLabel)}</b> sudah <b>MATCH</b> (tidak ada selisih / gap).
        </div>
      `;
    }

    return `
      <div class="sticky left-0 max-w-5xl rounded-xs bg-amber-50 border border-amber-400 text-amber-950 p-2.5 text-[10.5px] shadow-2xs">
        <div class="font-extrabold text-rose-700 mb-1.5">
          Note : Ditemukan ${issues.length} item yang belum Match / memiliki Gap pada periode ${esc(wkLabel)}
        </div>
        <ul class="list-disc pl-5 space-y-1 text-[10px] leading-snug">
          ${issues.map(it => `
            <li>
              <span class="font-bold text-slate-900">${esc(it.wh)}</span> —
              <span class="font-bold text-[#1E3A5F]">${esc(it.program)}</span>
              (<span class="font-semibold text-slate-700">${esc(it.gimmick)}</span>) :
              <span class="text-rose-700">${it.text}</span>
            </li>
          `).join('')}
        </ul>
      </div>
    `;
  }

  window.openSrsvSummarizeModal = async function () {
    const modal = document.getElementById('srsvSummarizeModal');
    const loadEl = document.getElementById('srsvSumLoading');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
    if (loadEl) { loadEl.classList.remove('hidden'); loadEl.classList.add('flex'); }

    try {
      const [srResp, wkResp, dyResp, pdResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${DAILY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${PD_API_URL}?offset=0&limit=5000&_t=${Date.now()}`, { cache: 'no-store' })
      ]);

      if (srResp.ok) {
        const j = await srResp.json();
        srsvRows = Array.isArray(j.rows) ? j.rows : [];
      }
      if (wkResp.ok) {
        const j = await wkResp.json();
        srsvWeeklyRows = Array.isArray(j.rows) ? j.rows : [];
      }
      if (dyResp.ok) {
        const j = await dyResp.json();
        srsvDailyRows = Array.isArray(j.rows) ? j.rows : [];
      }
      if (pdResp.ok) {
        const j = await pdResp.json();
        srsvPdHeaders = Array.isArray(j.headers) ? j.headers : [];
        srsvPdRows = Array.isArray(j.rows) ? j.rows : [];
      }

      // Isi opsi Week & DEFAULT ke week terbaru yang memiliki Open Stock di dep_stock_weekly
      const weekSet = new Set([
        ...srsvWeeklyRows.map(w => String(Number(w.week) || '')).filter(x => x && x !== '0'),
        ...srsvDailyRows.map(d => String(Number(d.week) || '')).filter(x => x && x !== '0'),
        ...srsvRows.map(r => String(Number(r.last_week_update) || '')).filter(x => x && x !== '0')
      ]);
      srsvSumWeekOptions = [...weekSet].sort((a, b) => (Number(b) || 0) - (Number(a) || 0));
      srsvSumSelectedWeek = getLatestOpenStockWeek();

      // Isi opsi filter Month dari 4 pilar
      const pdDateIdx = findPdHeaderIdx(['DATE', 'TANGGAL', 'SALESDATE']);
      const monthSet = new Set([
        ...srsvWeeklyRows.map(w => normalizeDateVal(w.date).slice(5, 7)).filter(Boolean),
        ...srsvDailyRows.map(d => normalizeDateVal(d.date).slice(5, 7)).filter(Boolean),
        ...srsvPdRows.map(r => normalizeDateVal(pdDateIdx >= 0 ? r[pdDateIdx] : '').slice(5, 7)).filter(Boolean)
      ]);
      const months = [...monthSet].sort();
      const moSel = document.getElementById('srsvSum_month');
      if (moSel) {
        moSel.innerHTML = `<option value="ALL">ALL</option>` + months.map(mm => `<option value="${esc(mm)}">${esc(monthLabel(mm))}</option>`).join('');
        moSel.value = 'ALL';
      }

      // Isi opsi filter Year dari 4 pilar
      const yearSet = new Set([
        ...srsvWeeklyRows.map(w => normalizeDateVal(w.date).slice(0, 4)).filter(Boolean),
        ...srsvDailyRows.map(d => normalizeDateVal(d.date).slice(0, 4)).filter(Boolean),
        ...srsvPdRows.map(r => normalizeDateVal(pdDateIdx >= 0 ? r[pdDateIdx] : '').slice(0, 4)).filter(Boolean)
      ]);
      const years = [...yearSet].sort((a, b) => b.localeCompare(a));
      const yrSel = document.getElementById('srsvSum_year');
      if (yrSel) {
        yrSel.innerHTML = `<option value="ALL">ALL</option>` + years.map(y => `<option value="${esc(y)}">${esc(y)}</option>`).join('');
        yrSel.value = 'ALL';
      }

      const whList = Array.from(new Set([
        ...DEFAULT_WHS,
        ...srsvRows.map(r => String(r.wh || '').trim()).filter(Boolean)
      ])).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
      const whSel = document.getElementById('srsvSum_wh');
      if (whSel) {
        whSel.innerHTML = `<option value="ALL">ALL</option>` + whList.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
      }

      const progList = Array.from(new Set(srsvRows.map(r => String(r.program_name || '').trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
      const prSel = document.getElementById('srsvSum_program');
      if (prSel) {
        prSel.innerHTML = `<option value="ALL">ALL</option>` + progList.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
      }

      const stSel = document.getElementById('srsvSum_status');
      if (stSel) stSel.value = 'ALL';

      window.renderSrsvSummarizeMatrix();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Summarize: ' + err.message, 'error');
    } finally {
      if (loadEl) { loadEl.classList.add('hidden'); loadEl.classList.remove('flex'); }
    }
  };

  window.closeSrsvSummarizeModal = function () {
    const modal = document.getElementById('srsvSummarizeModal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
  };

  window.renderSrsvSummarizeMatrix = function () {
    const wrap = document.getElementById('srsvSummarizeWrap');
    const metaLbl = document.getElementById('srsvSumMetaLabel');
    if (!wrap) return;

    const { whList, groups, wkLabel, selWeek } = buildSummarizeGroupsData();
    const availCount = groups.filter(g => g.totals.rem_total > 0).length;
    if (metaLbl) {
      metaLbl.textContent = `(${availCount} Available • ${groups.length} Program/Gimmick • ${whList.length} WH • ${wkLabel})`;
    }

    if (!groups.length) {
      wrap.innerHTML = `<div class="py-12 text-center text-slate-400 text-[11px] font-semibold">Tidak ada data aktivitas pada 4 pilar untuk kombinasi filter tersebut.</div>`;
      return;
    }

    const subHeaders = [
      'Budget Total', 'Reservasi Total', 'Realization Total', 'Remaining Total', 'Gap Input Total',
      `Open Stock ${wkLabel}`, `Request ${wkLabel}`, `Realization ${wkLabel}`, `Remaining ${wkLabel}`,
      `Return ${wkLabel}`, `Gap Input ${wkLabel}`, `Gap Return ${wkLabel}`, `Stock Opname ${wkLabel}`
    ];

    const colKeys = [
      'budget', 'reservasi', 'real_total', 'rem_total', 'gap_total',
      'wk_open', 'wk_req', 'wk_real', 'wk_rem', 'wk_ret', 'wk_gap_inp', 'wk_gap_ret', 'wk_opname'
    ];

    const startWeekRow = groups.map(g => {
      const pct = g.totals.budget > 0 ? Math.min(100, Math.round((g.totals.real_total / g.totals.budget) * 100)) : 0;
      const pctCls = pct >= 100 ? 'bg-lime-400 text-slate-900' : 'bg-amber-300 text-slate-900';
      return `
        <th colspan="13" class="border border-slate-400 bg-white px-2 py-1">
          <div class="flex items-center justify-between gap-2 text-[9.5px]">
            <span class="px-2 py-0.5 bg-[#0B2545] text-white font-bold rounded-xs">Starting Week ${g.starting_week || '-'}</span>
            <span class="px-2 py-0.5 ${pctCls} font-extrabold rounded-xs border border-slate-600">${pct}%</span>
          </div>
        </th>
      `;
    }).join('');

    const statusRow = groups.map(g => {
      const isOut = g.totals.rem_total <= 0;
      return `<th colspan="13" class="border border-slate-400 ${isOut ? 'bg-[#166534] text-yellow-200' : 'bg-sky-700 text-white'} text-[9.5px] font-extrabold py-0.5 tracking-wide">${isOut ? 'HABIS' : 'AVAILABLE'}</th>`;
    }).join('');

    const balanceRow = groups.map(g => {
      const isMatch = g.totals.gap_total === 0;
      return `<th colspan="13" class="border border-slate-400 ${isMatch ? 'bg-[#22C55E] text-slate-900' : 'bg-amber-400 text-slate-900'} text-[9.5px] font-extrabold py-0.5 tracking-wide">${isMatch ? 'MATCH' : 'NEED BALANCE'}</th>`;
    }).join('');

    const progRow = groups.map(g =>
      `<th colspan="13" class="border border-slate-400 bg-[#0B2545] text-white text-[10px] font-extrabold px-2 py-1 whitespace-nowrap">${esc(g.program_name)}</th>`
    ).join('');

    const gimRow = groups.map(g =>
      `<th colspan="13" class="border border-slate-400 bg-[#133C55] text-yellow-300 text-[9.5px] font-bold px-2 py-0.5 whitespace-nowrap">${esc(g.gimmick_name)}</th>`
    ).join('');

    const subHeadRow = groups.map(() =>
      subHeaders.map(sh =>
        `<th class="border border-slate-400 bg-[#1D3557] text-amber-200 text-[8.5px] font-bold px-1 py-1 min-w-[58px] whitespace-normal leading-tight align-middle">${esc(sh)}</th>`
      ).join('')
    ).join('');

    const bodyRows = whList.map((whName, rIdx) => {
      const whKey = normKey(whName);
      const cells = groups.map(g => {
        const d = g.byWh.get(whKey) || {};
        return colKeys.map(ck => {
          const val = Number(d[ck]) || 0;
          const isGapNeg = (ck === 'gap_total' || ck === 'wk_gap_inp' || ck === 'wk_gap_ret' || ck === 'rem_total') && val !== 0;
          return `<td class="border border-slate-300 px-1.5 py-1 text-right tabular-nums whitespace-nowrap ${isGapNeg ? 'font-bold text-rose-800' : 'text-slate-900'}">${fmtSumNum(val)}</td>`;
        }).join('');
      }).join('');

      const bgCls = rIdx % 2 === 1 ? 'bg-[#60A5FA]/60' : 'bg-[#93C5FD]/65';
      return `
        <tr class="${bgCls} hover:bg-sky-200 text-[9.5px]">
          <td class="sticky left-0 z-10 border border-slate-400 bg-[#E2E8F0] px-2 py-1 font-bold text-slate-900 whitespace-nowrap">${esc(whName)}</td>
          ${cells}
        </tr>
      `;
    }).join('');

    const totalCells = groups.map(g =>
      colKeys.map(ck => {
        const val = Number(g.totals[ck]) || 0;
        return `<td class="border border-slate-400 px-1.5 py-1 text-right font-extrabold tabular-nums text-white whitespace-nowrap">${fmtSumNum(val)}</td>`;
      }).join('')
    ).join('');

    const noteHtml = buildGapNotesHtml(whList, groups, wkLabel);

    wrap.innerHTML = `
      <table class="border-collapse text-[9.5px] bg-white shadow-sm w-max min-w-full">
        <thead class="sticky top-0 z-20">
          <tr>
            <th rowspan="3" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-1.5 min-w-[125px] align-middle">
              <div class="text-[9px] text-sky-200 font-bold tracking-wide">WEEK</div>
              <div class="my-1">
                <select id="srsvSum_week" onchange="onSrsvSumWeekChange(this.value)"
                  class="w-full px-2 py-0.5 bg-yellow-300 hover:bg-yellow-200 text-slate-900 font-extrabold text-[13px] rounded-xs text-center cursor-pointer border border-yellow-500 focus:outline-none">
                  <option value="" ${selWeek === 0 ? 'selected' : ''}>ALL</option>
                  ${srsvSumWeekOptions.map(w => `<option value="${esc(w)}" ${String(selWeek) === String(w) ? 'selected' : ''}>${esc(w)}</option>`).join('')}
                </select>
              </div>
              <div class="text-[8.5px] text-slate-200 font-semibold">${esc(getOpenStockDateForWeek(selWeek))}</div>
            </th>
            ${startWeekRow}
          </tr>
          <tr>${statusRow}</tr>
          <tr>${balanceRow}</tr>
          <tr>
            <th rowspan="3" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-2 text-[10px] font-extrabold align-middle">WH NAME</th>
            ${progRow}
          </tr>
          <tr>${gimRow}</tr>
          <tr>${subHeadRow}</tr>
        </thead>
        <tbody>
          ${bodyRows}
          <tr class="bg-[#0B2545] text-white text-[9.5px]">
            <td class="sticky left-0 z-10 border border-slate-500 bg-[#0B2545] px-2 py-1 font-extrabold">TOTAL</td>
            ${totalCells}
          </tr>
        </tbody>
      </table>
      ${noteHtml}
    `;
  };

  window.exportSrsvSummarizeExcel = async function () {
    const { whList, groups, wkLabel } = buildSummarizeGroupsData();
    if (!groups.length) return;
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;

    const subHeaders = [
      'Budget Total', 'Reservasi Total', 'Realization Total', 'Remaining Total', 'Gap Input Total',
      `Open Stock ${wkLabel}`, `Request ${wkLabel}`, `Realization ${wkLabel}`, `Remaining ${wkLabel}`,
      `Return ${wkLabel}`, `Gap Input ${wkLabel}`, `Gap Return ${wkLabel}`, `Stock Opname ${wkLabel}`
    ];
    const colKeys = [
      'budget', 'reservasi', 'real_total', 'rem_total', 'gap_total',
      'wk_open', 'wk_req', 'wk_real', 'wk_rem', 'wk_ret', 'wk_gap_inp', 'wk_gap_ret', 'wk_opname'
    ];

    const rowProg = ['WH NAME'];
    const rowGim = [''];
    const rowSub = [''];
    groups.forEach(g => {
      subHeaders.forEach((sh, idx) => {
        rowProg.push(idx === 0 ? g.program_name : '');
        rowGim.push(idx === 0 ? g.gimmick_name : '');
        rowSub.push(sh);
      });
    });

    const dataRows = whList.map(whName => {
      const whKey = normKey(whName);
      const r = [whName];
      groups.forEach(g => {
        const d = g.byWh.get(whKey) || {};
        colKeys.forEach(ck => r.push(Number(d[ck]) || 0));
      });
      return r;
    });

    const totRow = ['TOTAL'];
    groups.forEach(g => colKeys.forEach(ck => totRow.push(Number(g.totals[ck]) || 0)));

    const ws = XLSX.utils.aoa_to_sheet([rowProg, rowGim, rowSub, ...dataRows, totRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Summarize');
    XLSX.writeFile(wb, `Stock_Reservation_Summarize_${wkLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // =========================================================================
  // MODAL ADD / EDIT
  // =========================================================================
  window.openStockReservationModal = function (id) {
    srsvEditingId = id || null;
    const modal = document.getElementById('srsvModal');
    const title = document.getElementById('srsvModalTitle');
    const row = srsvEditingId ? srsvRows.find(r => Number(r.id) === Number(srsvEditingId)) : null;

    if (title) title.textContent = row ? `✏️ Edit Stock Reservation #${row.id}` : '+ Add Stock Reservation';

    const defaults = row || {
      amo: 'Banjarmasin',
      wh: '',
      program_name: '',
      gimmick_name: '',
      reservation: '',
      open_stock: 0,
      realization_total: 0,
      remaining_budget: 0,
      gap_input: 0,
      status: 'Out Of Stock',
      balance: 'Match',
      input_status: 'Match',
      expired_date: '',
      last_week_update: 0,
      reservation_date: new Date().toISOString().slice(0, 10)
    };

    populateFormSelect('srsvF_amo', [...DEFAULT_AMOS, ...srsvRows.map(r => r.amo)], defaults.amo, 'Pilih Amo');
    populateFormSelect('srsvF_wh', [...DEFAULT_WHS, ...srsvRows.map(r => r.wh)], defaults.wh, 'Pilih Wh');

    COLUMNS.forEach(c => {
      if (c.key === 'amo' || c.key === 'wh') return;
      const el = document.getElementById(`srsvF_${c.key}`);
      if (!el) return;
      el.value = c.isDate ? normalizeDateVal(defaults[c.key]) : (defaults[c.key] ?? '');
    });

    updateModalGapColor(defaults.gap_input);
    srsvInitialSnapshot = getSrsvFormSnapshot();
    setSaveButtonEnabled(false);

    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeStockReservationModal = function () {
    srsvInitialSnapshot = '';
    setSaveButtonEnabled(false);
    const modal = document.getElementById('srsvModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.saveStockReservationForm = async function () {
    if (!window.validateSrsvModalRequired()) {
      if (typeof showToast === 'function') {
        showToast('Pastikan field wajib terisi (Reservation > 0) dan ada perubahan data sebelum Save.', 'warning');
      }
      return;
    }

    const payload = {};
    COLUMNS.forEach(c => {
      const val = document.getElementById(`srsvF_${c.key}`)?.value ?? '';
      payload[c.key] = c.isNum ? (Number(val) || 0) : String(val).trim();
    });

    setSaveButtonEnabled(false);

    try {
      const url = srsvEditingId ? `${API_URL}/${srsvEditingId}` : API_URL;
      const method = srsvEditingId ? 'PUT' : 'POST';
      const resp = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SYNC_TOKEN}`
        },
        body: JSON.stringify(payload)
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) throw new Error(res.message || `HTTP ${resp.status}`);
      window.closeStockReservationModal();
      if (typeof showToast === 'function') {
        showToast(srsvEditingId ? 'Data Stock Reservation diperbarui.' : 'Stock Reservation baru ditambahkan.', 'success');
      }
      await window.loadStockReservationData(false);
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menyimpan: ' + err.message, 'error');
      window.validateSrsvModalRequired();
    }
  };

  window.exportStockReservationExcel = async function () {
    if (!srsvFiltered.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-export.', 'warning');
      return;
    }
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;
    const sheetData = [
      ['No', ...COLUMNS.map(c => c.label)],
      ...srsvFiltered.map((r, i) => [i + 1, ...COLUMNS.map(c => r[c.key] ?? '')])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stock_Reservation');
    XLSX.writeFile(wb, `Stock_Reservation_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  window.printStockReservationPdf = function () {
    if (!srsvFiltered.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk dicetak.', 'warning');
      return;
    }
    const win = window.open('', '_blank', 'width=1200,height=800');
    if (!win) {
      if (typeof showToast === 'function') showToast('Izinkan popup browser untuk mencetak PDF.', 'warning');
      return;
    }
    const headerRow = ['No', ...COLUMNS.map(c => c.label)].map(h => `<th>${esc(h)}</th>`).join('');
    const bodyRows = srsvFiltered.map((r, i) => {
      const tds = COLUMNS.map(c => {
        const v = c.isNum ? fmtNum(r[c.key]) : esc(r[c.key] || '-');
        const styleExtra = (c.key === 'gap_input' && (Number(r[c.key]) || 0) !== 0) ? 'color:#e11d48;font-weight:bold;' : '';
        return `<td style="text-align:${c.align};${styleExtra}">${v}</td>`;
      }).join('');
      return `<tr><td style="text-align:center;">${i + 1}</td>${tds}</tr>`;
    }).join('');
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Stock Reservation - ${new Date().toISOString().slice(0, 10)}</title>
          <style>
            @page { size: landscape; margin: 10mm; }
            body { font-family: Arial, sans-serif; font-size: 9px; color: #111; }
            h2 { margin: 0 0 6px; font-size: 14px; color: #1E3A5F; }
            .meta { margin-bottom: 8px; color: #555; font-size: 9px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #999; padding: 3px 5px; }
            th { background: #1E3A5F; color: #fff; font-weight: bold; }
            tr:nth-child(even) td { background: #f3f6fa; }
          </style>
        </head>
        <body>
          <h2>Q-MAPS — Stock Reservation Report</h2>
          <div class="meta">Dicetak: ${new Date().toLocaleString('id-ID')} | Total: ${srsvFiltered.length} baris</div>
          <table><thead><tr>${headerRow}</tr></thead><tbody>${bodyRows}</tbody></table>
          <script>window.onload = function(){ window.print(); };<\/script>
        </body>
      </html>
    `);
    win.document.close();
  };

  window.mountStockReservationView = async function () {
    injectSection();
    const sec = document.getElementById('tab-stock-reservation');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }
    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SMSRA002M1] Master Program MNT. > Stock Reservation';
    await window.loadStockReservationData(false);
  };
})();