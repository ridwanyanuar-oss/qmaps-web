// =========================================================================
// QMAPS MODULE: DEP. STOCK WEEKLY (#tab-dep-stock-weekly) — STANDALONE qmaps-server
// File: qmaps/js/dep-stock-weekly-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_DEP_STOCK_WEEKLY_LOADED__) return;
  window.__QMAPS_DEP_STOCK_WEEKLY_LOADED__ = true;

  const API_URL = '/api/dep_stock_weekly';
  const RES_API_URL = '/api/stock_reservation';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';

  const EDITABLE_IDS = [
    'dswM_date',
    'dswM_week',
    'dswM_amo',
    'dswM_wh',
    'dswM_program_name',
    'dswM_gimmick_name',
    'dswM_open_stock',
    'dswM_closing_stock'
  ];

  // Style seragam untuk kolom yang dapat diedit (Hijau) vs otomatis/readonly (Abu-abu)
  const EDITABLE_INPUT_CLS = 'bg-emerald-50 border border-emerald-500 text-emerald-950 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-600';
  const READONLY_INPUT_CLS = 'bg-slate-100 border border-slate-300 text-slate-600 cursor-not-allowed';

  // Konfigurasi Lazy Load per 50 baris
  const DSW_RENDER_BATCH = 50;
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  let dswRows = [];
  let dswFiltered = [];
  let dswMasterRef = [];
  let dswEditingId = null;
  let dswInitialSnapshot = '';
  let dswBulkCandidates = [];
  let dswLastResCheckAt = 0;
  let dswProgressTimer = null;
  let dswCurrentPct = 0;
  let dswHasInquired = false;
  let dswLatestWeekNum = 0;

  // State Lazy Load 50 baris
  let dswRenderedCount = 0;
  let dswScrollBound = false;

  // State Summarize
  let dswSumWeekOptions = [];
  let dswSumSelectedWeek = '';

  // State dropdown checklist multi-select dengan search manual
  const currentYearStr = String(new Date().getFullYear());
  const DSW_MULTI_FILTERS = {
    amo: { id: 'dswF_amo', label: 'Amo', options: [], selected: new Set(), search: '' },
    wh: { id: 'dswF_wh', label: 'Wh', options: [], selected: new Set(), search: '' },
    program: { id: 'dswF_program', label: 'Program Name', options: [], selected: new Set(), search: '' },
    gimmick: { id: 'dswF_gimmick', label: 'Gimmick Name', options: [], selected: new Set(), search: '' },
    week: { id: 'dswF_week', label: 'Week', options: [], selected: new Set(), search: '' },
    month: { id: 'dswF_month', label: 'Month', options: [], selected: new Set(), search: '' },
    year: { id: 'dswF_year', label: 'Year', options: [{ key: currentYearStr, label: currentYearStr }], selected: new Set([currentYearStr]), search: '' }
  };

  const COLUMNS = [
    { key: 'date', label: 'DATE', width: '74px', align: 'center' },
    { key: 'week', label: 'Week', width: '40px', align: 'center' },
    { key: 'amo', label: 'Amo', width: '68px', align: 'left', wrap: true },
    { key: 'wh', label: 'Wh', width: '78px', align: 'left', wrap: true },
    { key: 'program_name', label: 'Program Name', width: '125px', align: 'left', wrap: true },
    { key: 'gimmick_name', label: 'Gimmick Name', width: '120px', align: 'left', wrap: true },
    { key: 'open_stock', label: 'Open Stock', width: '58px', align: 'right', isNum: true },
    { key: 'weekly_request', label: 'Weekly Request', width: '58px', align: 'right', isNum: true },
    { key: 'stock_opname', label: 'Stock Opname', width: '58px', align: 'right', isNum: true },
    { key: 'weekly_realization', label: 'Weekly Realization', width: '64px', align: 'right', isNum: true },
    { key: 'weekly_remaining', label: 'Weekly Remaining', width: '60px', align: 'right', isNum: true },
    { key: 'weekly_return', label: 'Weekly Return', width: '54px', align: 'right', isNum: true },
    { key: 'weekly_gap', label: 'Weekly Gap', width: '50px', align: 'right', isNum: true },
    { key: 'closing_stock', label: 'Closing Stock', width: '58px', align: 'right', isNum: true },
    { key: 'status', label: 'Status', width: '70px', align: 'center', badge: 'status' },
    { key: 'balance', label: 'Balance', width: '74px', align: 'center', badge: 'balance' },
    { key: 'input_status', label: 'Input Status', width: '66px', align: 'center', badge: 'balance' }
  ];

  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function normKey(v) {
    return String(v || '').trim().toUpperCase();
  }

  function fmtNum(v) {
    return (Number(v) || 0).toLocaleString('id-ID');
  }

  function fmtSumNum(v) {
    const n = Number(v) || 0;
    return n === 0 ? '-' : n.toLocaleString('id-ID');
  }

  function normDate(v) {
    const s = String(v || '').trim().split(' ')[0];
    if (!s || s === '-') return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    return s;
  }

  function formatDateDisplay(isoDate) {
    const clean = normDate(isoDate);
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (clean || '-');
  }

  function monthLabel(mm) {
    const idx = parseInt(mm, 10) - 1;
    return (idx >= 0 && idx < 12) ? `${mm} - ${MONTH_NAMES[idx]}` : mm;
  }

  function makeUniqueKey(wh, week, prog, gim) {
    return `${normKey(wh)}||${String(week || '').trim()}||${normKey(prog)}||${normKey(gim)}`;
  }

  function getCurrentWeekNumber() {
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function getLatestOpenStockWeek() {
    const openWeeks = dswRows
      .filter(w => (Number(w.open_stock) || 0) > 0 && (Number(w.week) || 0) > 0)
      .map(w => Number(w.week) || 0);
    if (openWeeks.length > 0) return String(Math.max(...openWeeks));
    const allWeeks = dswRows.map(w => Number(w.week) || 0).filter(n => n > 0);
    if (allWeeks.length > 0) return String(Math.max(...allWeeks));
    return dswSumWeekOptions[0] || '';
  }

  function getOpenStockDateForWeek(wkNum) {
    if (!dswRows.length) return '-';
    const targetRows = wkNum > 0
      ? dswRows.filter(w => (Number(w.week) || 0) === wkNum)
      : dswRows;
    if (!targetRows.length) return '-';
    const withOpen = targetRows.filter(w => (Number(w.open_stock) || 0) > 0 && normDate(w.date));
    const pool = withOpen.length ? withOpen : targetRows.filter(w => normDate(w.date));
    if (!pool.length) return '-';
    const dates = pool.map(w => normDate(w.date)).sort();
    return formatDateDisplay(wkNum > 0 ? dates[0] : dates[dates.length - 1]);
  }

  function setDswEmptyStateVisible(show) {
    const emptyEl = document.getElementById('dswEmptyState');
    const scrollBox = document.getElementById('dswScrollContainer');
    if (emptyEl) {
      emptyEl.classList.toggle('hidden', !show);
      emptyEl.classList.toggle('flex', show);
    }
    if (scrollBox) {
      scrollBox.classList.toggle('hidden', show);
    }
  }

  // =========================================================================
  // DROPDOWN CHECKLIST + SEARCH MANUAL (PUTIH BERSIH TANPA WARNA KUNING)
  // =========================================================================
  function buildMultiSelectHtml(filterKey) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
    return `
      <div class="relative w-full" data-dsw-ms="${filterKey}">
        <button type="button" id="${cfg.id}_btn" onclick="toggleDswMultiDropdown('${filterKey}', event)"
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
            oninput="filterDswMultiOptions('${filterKey}', this.value)"
            class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500" />
          <div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold">
            <button type="button" onclick="selectAllDswMulti('${filterKey}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button>
            <button type="button" onclick="clearDswMulti('${filterKey}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button>
          </div>
          <div id="${cfg.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div>
        </div>
      </div>
    `;
  }

  function updateDswMultiLabel(filterKey) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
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

  function renderDswMultiOptions(filterKey) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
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
          <input type="checkbox" ${checked} onchange="onDswMultiCheckChange('${filterKey}', '${esc(o.key)}', this.checked)" class="cursor-pointer shrink-0" />
          <span class="truncate" title="${esc(o.label)}">${esc(o.label)}</span>
        </label>
      `;
    }).join('');
  }

  function populateMultiFilter(filterKey, entries, sortMode = 'asc') {
    const cfg = DSW_MULTI_FILTERS[filterKey];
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

    updateDswMultiLabel(filterKey);
    renderDswMultiOptions(filterKey);
  }

  function refreshAllDswFilterOptions() {
    populateMultiFilter('amo', dswRows.map(r => r.amo));
    populateMultiFilter('wh', dswRows.map(r => r.wh));
    populateMultiFilter('program', dswRows.map(r => r.program_name));
    populateMultiFilter('gimmick', dswRows.map(r => r.gimmick_name));
    populateMultiFilter('week', dswRows.map(r => String(Number(r.week) || '')).filter(x => x && x !== '0'), 'num');

    const months = Array.from(new Set(dswRows.map(r => normDate(r.date).slice(5, 7)).filter(Boolean))).sort();
    populateMultiFilter('month', months.map(mm => ({ key: mm, label: monthLabel(mm) })));

    const yearsSet = new Set([currentYearStr, ...dswRows.map(r => normDate(r.date).slice(0, 4)).filter(Boolean)]);
    populateMultiFilter('year', [...yearsSet], 'desc');
  }

  window.closeAllDswMultiDropdowns = function () {
    Object.values(DSW_MULTI_FILTERS).forEach(cfg => {
      const panel = document.getElementById(`${cfg.id}_panel`);
      if (panel) panel.classList.add('hidden');
    });
  };

  window.toggleDswMultiDropdown = function (filterKey, evt) {
    if (evt) evt.stopPropagation();
    const cfg = DSW_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const panel = document.getElementById(`${cfg.id}_panel`);
    if (!panel) return;
    const isHidden = panel.classList.contains('hidden');
    window.closeAllDswMultiDropdowns();
    if (isHidden) {
      panel.classList.remove('hidden');
      const srch = document.getElementById(`${cfg.id}_search`);
      if (srch) srch.focus();
    }
  };

  window.filterDswMultiOptions = function (filterKey, text) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.search = String(text || '');
    updateDswMultiLabel(filterKey);
    renderDswMultiOptions(filterKey);
    if (dswHasInquired) window.applyDepStockWeeklyFilters();
  };

  window.onDswMultiCheckChange = function (filterKey, key, checked) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    if (checked) cfg.selected.add(key);
    else cfg.selected.delete(key);
    updateDswMultiLabel(filterKey);
    if (dswHasInquired) window.applyDepStockWeeklyFilters();
  };

  window.selectAllDswMulti = function (filterKey) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const q = String(cfg.search || '').trim().toUpperCase();
    const targets = q
      ? cfg.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q))
      : cfg.options;
    targets.forEach(o => cfg.selected.add(o.key));
    updateDswMultiLabel(filterKey);
    renderDswMultiOptions(filterKey);
    if (dswHasInquired) window.applyDepStockWeeklyFilters();
  };

  window.clearDswMulti = function (filterKey) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.selected.clear();
    cfg.search = '';
    const srch = document.getElementById(`${cfg.id}_search`);
    if (srch) srch.value = '';
    updateDswMultiLabel(filterKey);
    renderDswMultiOptions(filterKey);
    if (dswHasInquired) window.applyDepStockWeeklyFilters();
  };

  document.addEventListener('click', () => {
    window.closeAllDswMultiDropdowns();
  });

  // =========================================================================
  // PROGRESS BAR LOADING OVERLAY
  // =========================================================================
  function stopDswProgressTimer() {
    if (dswProgressTimer) {
      clearInterval(dswProgressTimer);
      dswProgressTimer = null;
    }
  }

  function setDswOverlayState(show, message = 'Memuat Dep. Stock Weekly...', pct = null, subMessage = '') {
    const ov = document.getElementById('dswLoadingOverlay');
    if (!ov) return;

    const titleEl = document.getElementById('dswLoadingTitle');
    const subEl = document.getElementById('dswLoadingSub');
    const stepEl = document.getElementById('dswLoadingStep');
    const pctEl = document.getElementById('dswLoadingPct');
    const barEl = document.getElementById('dswLoadingBar');

    if (!show) {
      stopDswProgressTimer();
      dswCurrentPct = 0;
      if (barEl) barEl.style.width = '0%';
      if (pctEl) pctEl.textContent = '0%';
      ov.classList.add('hidden');
      ov.classList.remove('flex');
      return;
    }

    ov.classList.remove('hidden');
    ov.classList.add('flex');

    if (titleEl && message) titleEl.textContent = message;
    if (subEl && subMessage) subEl.textContent = subMessage;

    if (pct !== null && Number.isFinite(Number(pct))) {
      dswCurrentPct = Math.max(0, Math.min(100, Math.round(Number(pct))));
      if (barEl) barEl.style.width = `${dswCurrentPct}%`;
      if (pctEl) pctEl.textContent = `${dswCurrentPct}%`;
      if (stepEl) {
        stepEl.textContent = dswCurrentPct >= 100 ? 'Selesai!' : (dswCurrentPct >= 75 ? 'Menyusun tabel...' : 'Sinkronisasi qmaps-server...');
      }
    }
  }

  function animateDswProgressTo(maxPct = 88) {
    stopDswProgressTimer();
    dswProgressTimer = setInterval(() => {
      if (dswCurrentPct >= maxPct) return;
      const step = dswCurrentPct < 45 ? 4 : (dswCurrentPct < 70 ? 2 : 1);
      dswCurrentPct = Math.min(maxPct, dswCurrentPct + step);
      const pctEl = document.getElementById('dswLoadingPct');
      const barEl = document.getElementById('dswLoadingBar');
      const stepEl = document.getElementById('dswLoadingStep');
      if (barEl) barEl.style.width = `${dswCurrentPct}%`;
      if (pctEl) pctEl.textContent = `${dswCurrentPct}%`;
      if (stepEl && dswCurrentPct < 100) {
        stepEl.textContent = dswCurrentPct >= 75 ? 'Menyusun tabel...' : 'Sinkronisasi qmaps-server...';
      }
    }, 180);
  }

  function blankAndShowDswLoading(message = 'Memuat data terbaru Dep. Stock Weekly...', subMessage = 'Mohon tunggu, jangan tutup halaman ini...') {
    setDswEmptyStateVisible(false);
    const tbody = document.getElementById('dswTableBody');
    if (tbody) tbody.innerHTML = '';
    const cnt = document.getElementById('dswCountLabel');
    if (cnt) cnt.textContent = '(loading...)';
    setDswOverlayState(true, message, 8, subMessage);
    animateDswProgressTo(85);
  }

  // =========================================================================
  // KANDIDAT BULK ADD STOCK
  // =========================================================================
  function buildBulkCandidates(targetWeek) {
    const wkNum = Number(targetWeek) || getCurrentWeekNumber();
    const prevWkNum = wkNum - 1;
    const wkStr = String(wkNum);

    const existingInTarget = new Set(
      dswRows
        .filter(r => String(r.week || '').trim() === wkStr)
        .map(r => makeUniqueKey(r.wh, r.week, r.program_name, r.gimmick_name))
    );

    const candidateMap = new Map();

    // Sumber 1: Closing Stock minggu sebelumnya (week - 1) yang > 0
    for (const r of dswRows) {
      const rWk = Number(String(r.week || '').trim()) || 0;
      const closingVal = Number(r.closing_stock) || 0;
      if (rWk !== prevWkNum || closingVal <= 0) continue;

      const uKey = makeUniqueKey(r.wh, wkStr, r.program_name, r.gimmick_name);
      if (existingInTarget.has(uKey)) continue;

      const itemKey = `${normKey(r.wh)}||${normKey(r.program_name)}||${normKey(r.gimmick_name)}`;
      if (!candidateMap.has(itemKey)) {
        candidateMap.set(itemKey, {
          key: itemKey,
          amo: String(r.amo || 'Banjarmasin').trim() || 'Banjarmasin',
          wh: String(r.wh || '').trim(),
          program_name: String(r.program_name || '').trim(),
          gimmick_name: String(r.gimmick_name || '').trim(),
          prev_week: prevWkNum,
          prev_closing: closingVal,
          res_remaining: 0,
          open_stock: closingVal,
          source: `Closing W${prevWkNum}`,
          is_new_res: false,
          checked: false
        });
      }
    }

    // Sumber 2: Item baru / Available dari Stock Reservation yang belum ada di week target
    for (const m of dswMasterRef) {
      const remVal = Number(m.remaining_budget) || 0;
      const isAvail = normKey(m.status) === 'AVAILABLE' || remVal > 0;
      const itemKey = `${normKey(m.wh)}||${normKey(m.program_name)}||${normKey(m.gimmick_name)}`;

      if (candidateMap.has(itemKey)) {
        candidateMap.get(itemKey).res_remaining = remVal;
        continue;
      }

      if (!isAvail) continue;

      const uKey = makeUniqueKey(m.wh, wkStr, m.program_name, m.gimmick_name);
      if (existingInTarget.has(uKey)) continue;

      candidateMap.set(itemKey, {
        key: itemKey,
        amo: String(m.amo || 'Banjarmasin').trim() || 'Banjarmasin',
        wh: String(m.wh || '').trim(),
        program_name: String(m.program_name || '').trim(),
        gimmick_name: String(m.gimmick_name || '').trim(),
        prev_week: prevWkNum,
        prev_closing: 0,
        res_remaining: remVal,
        open_stock: remVal,
        source: 'New • Reservation',
        is_new_res: true,
        checked: false
      });
    }

    return Array.from(candidateMap.values()).sort((a, b) => {
      const whCmp = a.wh.localeCompare(b.wh, 'id', { sensitivity: 'base' });
      if (whCmp !== 0) return whCmp;
      if (a.is_new_res !== b.is_new_res) return a.is_new_res ? -1 : 1;
      const pCmp = a.program_name.localeCompare(b.program_name, 'id', { sensitivity: 'base' });
      if (pCmp !== 0) return pCmp;
      return a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity: 'base' });
    });
  }

  function updateAddStockButtonVisibility() {
    const btn = document.getElementById('dswAddStockBtn');
    if (!btn) return;

    const currentWeek = getCurrentWeekNumber();
    const weekRows = dswRows.filter(r => String(r.week || '').trim() === String(currentWeek));
    const hasOpenStockInCurrentWeek = weekRows.some(r => (Number(r.open_stock) || 0) > 0);
    const candidates = buildBulkCandidates(currentWeek);
    const newResCount = candidates.filter(c => c.is_new_res).length;

    const shouldShow = !hasOpenStockInCurrentWeek || candidates.length > 0;
    btn.classList.toggle('hidden', !shouldShow);

    if (shouldShow) {
      if (newResCount > 0) {
        btn.innerHTML = `+ Add Stock <span class="ml-1 px-1 py-0.2 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xs text-[9px] font-extrabold">${newResCount} Baru</span>`;
        btn.title = `Ada ${newResCount} item baru dari Stock Reservation yang belum ditambahkan ke Week ${currentWeek}`;
      } else if (candidates.length > 0) {
        btn.textContent = `+ Add Stock (${candidates.length})`;
        btn.title = `Ada ${candidates.length} item tersedia untuk Open Stock Week ${currentWeek}`;
      } else {
        btn.textContent = '+ Add Stock';
        btn.title = `Belum ada Open Stock aktif di Week ${currentWeek}`;
      }
    }
  }

  window.refreshDswAddStockStatus = async function (force = false) {
    const now = Date.now();
    if (!force && now - dswLastResCheckAt < 5000) return;
    dswLastResCheckAt = now;
    try {
      const rResp = await fetch(`${RES_API_URL}?_t=${now}`, { cache: 'no-store' });
      if (!rResp.ok) return;
      const rJson = await rResp.json();
      if (rJson && Array.isArray(rJson.rows)) {
        dswMasterRef = rJson.rows;
        updateAddStockButtonVisibility();
        const bulkModal = document.getElementById('dswBulkModal');
        if (bulkModal && !bulkModal.classList.contains('hidden')) {
          window.refreshDswBulkTable();
        }
      }
    } catch (_) {}
  };

  function updateDswModalGapColor(gapVal) {
    const el = document.getElementById('dswM_weekly_gap');
    if (!el) return;
    const isNonZero = (Number(gapVal) || 0) !== 0;
    el.classList.toggle('text-rose-600', isNonZero);
    el.classList.toggle('font-extrabold', isNonZero);
    el.classList.toggle('text-slate-600', !isNonZero);
  }

  function getDswFormSnapshot() {
    const snap = {};
    EDITABLE_IDS.forEach(id => {
      const el = document.getElementById(id);
      snap[id] = el ? String(el.value ?? '').trim() : '';
    });
    return JSON.stringify(snap);
  }

  function setDswSaveEnabled(enabled) {
    const btn = document.getElementById('dswSaveBtn');
    if (!btn) return;
    btn.disabled = !enabled;
    btn.className = enabled
      ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors'
      : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors';
  }

  function setDswBulkSaveEnabled(enabled, count = 0) {
    const btn = document.getElementById('dswBulkSaveBtn');
    if (!btn) return;
    btn.disabled = !enabled;
    btn.textContent = count > 0 ? `💾 Save (${count})` : '💾 Save';
    btn.className = enabled
      ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors'
      : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors';
  }

  window.validateDswModalState = function () {
    const wh = String(document.getElementById('dswM_wh')?.value || '').trim();
    const wk = String(document.getElementById('dswM_week')?.value || '').trim();
    const prog = String(document.getElementById('dswM_program_name')?.value || '').trim();
    const gim = String(document.getElementById('dswM_gimmick_name')?.value || '').trim();

    const requiredOk = Boolean(wh && wk && Number(wk) > 0 && prog && gim);
    const isDirty = dswInitialSnapshot !== '' && getDswFormSnapshot() !== dswInitialSnapshot;

    const targetKey = makeUniqueKey(wh, wk, prog, gim);
    const duplicate = requiredOk && dswRows.find(r =>
      makeUniqueKey(r.wh, r.week, r.program_name, r.gimmick_name) === targetKey &&
      Number(r.id) !== Number(dswEditingId || -1)
    );

    const dupWarn = document.getElementById('dswDupWarning');
    if (dupWarn) {
      if (duplicate) {
        dupWarn.classList.remove('hidden');
        dupWarn.textContent = `⚠️ Duplikat: ${wh} | Week ${wk} | ${prog} | ${gim} sudah ada (baris #${duplicate.id}).`;
      } else {
        dupWarn.classList.add('hidden');
        dupWarn.textContent = '';
      }
    }

    const canSave = requiredOk && isDirty && !duplicate;
    setDswSaveEnabled(canSave);
    return canSave;
  };

  function badgeHtml(val, type) {
    const s = String(val || '-').trim();
    const u = s.toUpperCase();
    if (type === 'status') {
      const ok = u.includes('AVAILABLE') || u.includes('BALANCE') || u.includes('MATCH');
      return `<span class="inline-block px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-rose-100 text-rose-700 border-rose-300'} border text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
    }
    const ok = u === 'MATCH';
    return `<span class="inline-block px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-amber-100 text-amber-800 border-amber-300'} border text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
  }

  function injectSection() {
    if (document.getElementById('tab-dep-stock-weekly')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    const sec = document.createElement('section');
    sec.id = 'tab-dep-stock-weekly';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <!-- Header Toolbar (style sesuai referensi: Inquiry, Σ Summarize, Excel, Pdf, Close) -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📅 Dep. Stock Weekly (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadDepStockWeeklyData(true)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span>Inquiry</span>
          </button>
          <button type="button" onclick="openDswSummarizeModal()"
            class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors">
            <span class="font-extrabold text-[11px] leading-none">Σ</span>
            <span>Summarize</span>
          </button>
          <button type="button" onclick="exportDepStockWeeklyExcel()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="printDepStockWeeklyPdf()"
            class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Pdf
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Bar (Putih Bersih, Tanpa Region & Leader Name, Tambah Year Default Tahun Ini) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Amo</label>${buildMultiSelectHtml('amo')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Program Name</label>${buildMultiSelectHtml('program')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Start Date</label><input id="dswF_startDate" type="date" onchange="if(dswHasInquired) applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Week</label>${buildMultiSelectHtml('week')}</div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Year</label>${buildMultiSelectHtml('year')}</div>

        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Wh</label>${buildMultiSelectHtml('wh')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Gimmick Name</label>${buildMultiSelectHtml('gimmick')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">End Date</label><input id="dswF_endDate" type="date" onchange="if(dswHasInquired) applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Month</label>${buildMultiSelectHtml('month')}</div>
        <div class="flex items-center justify-end gap-1"></div>
      </div>

      <!-- Bar Info + KPI + Tombol Add Stock (gaya Excel) tepat di atas kolom Input Status -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Weekly</span>
          <span id="dswCountLabel" class="font-semibold text-slate-600">(0 rows)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit / Delete</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <div id="dswKpiWrap" class="flex items-center gap-1.5 text-[10px] font-bold"></div>
          <button type="button" id="dswAddStockBtn" onclick="openDswBulkAddModal()"
            class="hidden px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs shrink-0">
            + Add Stock
          </button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <!-- Empty State Awal (Tunggu Inquiry) -->
        <div id="dswEmptyState" class="flex w-full h-full items-center justify-center px-4 text-center">
          <div class="max-w-md space-y-2">
            <div class="text-[14px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</div>
            <p class="text-[11.5px] text-slate-500 leading-relaxed">
              Silakan tentukan <b>Start Date</b> / <b>End Date</b> atau filter lainnya terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel Dep. Stock Weekly dari <b>qmaps-server</b>.
            </p>
          </div>
        </div>

        <div id="dswLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/92 backdrop-blur-[2px] flex-col items-center justify-center gap-3 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <div class="text-center space-y-0.5">
            <div id="dswLoadingTitle" class="text-[12px] font-extrabold text-[#1E3A5F]">Memuat Dep. Stock Weekly...</div>
            <div id="dswLoadingSub" class="text-[10px] font-semibold text-slate-500">Mohon tunggu, sistem sedang memproses...</div>
          </div>
          <div class="w-72 max-w-full space-y-1.5">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="dswLoadingStep" class="text-slate-600">Proses</span>
              <span id="dswLoadingPct" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300 shadow-inner">
              <div id="dswLoadingBar"
                class="h-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#10B981] transition-all duration-300 ease-out"
                style="width:0%;"></div>
            </div>
          </div>
        </div>

        <div id="dswScrollContainer" class="hidden w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[9.5px]">
            <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
              <tr>
                <th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] whitespace-normal leading-tight align-middle">No</th>
                ${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}
              </tr>
            </thead>
            <tbody id="dswTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
          </table>
        </div>
      </div>

      <!-- Modal Bulk Add Stock (Checklist dari Closing Stock Minggu Sebelumnya & Stock Reservation) -->
      <div id="dswBulkModal" onclick="closeDswBulkAddModal()" class="hidden fixed inset-0 z-[1400] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-5xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between shrink-0">
            <span class="text-[12px] font-extrabold">+ Add Stock — Pilih &amp; Sesuaikan Open Stock</span>
            <button type="button" onclick="closeDswBulkAddModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="px-3.5 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
            <div class="flex flex-wrap items-center gap-3">
              <div class="flex items-center gap-1.5">
                <label class="font-bold text-slate-700">Date</label>
                <input id="dswB_date" type="date" class="px-2 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" />
              </div>
              <div class="flex items-center gap-1.5">
                <label class="font-bold text-slate-700">Week <span class="text-rose-600">*</span></label>
                <input id="dswB_week" type="number" min="1" onchange="refreshDswBulkTable()" oninput="refreshDswBulkTable()" class="w-20 px-2 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold text-center" />
              </div>
              <span id="dswB_info" class="text-[10px] font-semibold text-slate-600"></span>
            </div>
            <button type="button" onclick="switchBulkToManualAdd()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-[#2B547E] border border-slate-300 rounded-xs text-[10px] font-bold cursor-pointer">
              + Input Manual 1 Item
            </button>
          </div>
          <div class="p-3 bg-[#F8FAFC] flex-1 overflow-auto">
            <div class="border border-slate-300 rounded-xs bg-white overflow-x-auto">
              <table class="w-full border-collapse text-[10px]">
                <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                  <tr>
                    <th class="w-9 px-2 py-1.5 text-center border-r border-slate-300">
                      <input id="dswB_checkAll" type="checkbox" onchange="toggleDswBulkCheckAll(this.checked)" class="cursor-pointer" title="Centang / Batal semua" />
                    </th>
                    <th class="w-9 px-1.5 py-1.5 text-center border-r border-slate-300">No</th>
                    <th class="px-2 py-1.5 text-left border-r border-slate-300">Amo</th>
                    <th class="px-2 py-1.5 text-left border-r border-slate-300">Wh</th>
                    <th class="px-2 py-1.5 text-left border-r border-slate-300">Program Name</th>
                    <th class="px-2 py-1.5 text-left border-r border-slate-300">Gimmick Name</th>
                    <th class="px-2 py-1.5 text-center border-r border-slate-300">Sumber</th>
                    <th class="px-2 py-1.5 text-right border-r border-slate-300">Closing Lalu</th>
                    <th class="px-2 py-1.5 text-right border-r border-slate-300">Rem. Res.</th>
                    <th class="w-28 px-2 py-1.5 text-right border-r border-slate-300">Open Stock (Edit)</th>
                    <th class="px-2 py-1.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody id="dswBulkTableBody" class="divide-y divide-slate-200 text-slate-700">
                  <tr><td colspan="11" class="py-8 text-center text-slate-400">Memuat daftar stok tersedia...</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-between gap-2 shrink-0">
            <span id="dswBulkSummary" class="text-[10.5px] font-semibold text-slate-600">Centang minimal 1 baris untuk mengaktifkan tombol Save.</span>
            <div class="flex items-center gap-2">
              <button type="button" onclick="closeDswBulkAddModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="dswBulkSaveBtn" disabled onclick="saveDswBulkSelection()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal Edit / Manual Single Dep. Stock Weekly -->
      <div id="dswModal" onclick="closeDswModal()" class="hidden fixed inset-0 z-[1410] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between">
            <span id="dswModalTitle" class="text-[12px] font-extrabold">+ Add Dep. Stock Weekly</span>
            <button type="button" onclick="closeDswModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="p-3.5 bg-[#F8FAFC] space-y-2.5 max-h-[75vh] overflow-y-auto text-[11px]">
            <div id="dswRefBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-900 font-semibold text-[10px]"></div>
            <div id="dswDupWarning" class="hidden px-2.5 py-1.5 rounded-xs bg-rose-50 border border-rose-300 text-rose-700 font-bold text-[10px]"></div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="block font-bold text-emerald-800 mb-0.5">Date</label><input id="dswM_date" type="date" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" /></div>
              <div><label class="block font-bold text-emerald-800 mb-0.5">Week <span class="text-rose-600">*</span></label><input id="dswM_week" type="number" min="1" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold" placeholder="Contoh: 52" /></div>
              <div><label class="block font-bold text-emerald-800 mb-0.5">Amo</label><input id="dswM_amo" type="text" oninput="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" /></div>
              <div><label class="block font-bold text-emerald-800 mb-0.5">Wh <span class="text-rose-600">*</span></label><input id="dswM_wh" list="dswListWh" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold" /><datalist id="dswListWh"></datalist></div>
              <div><label class="block font-bold text-emerald-800 mb-0.5">Program Name <span class="text-rose-600">*</span></label><input id="dswM_program_name" list="dswListProg" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" /><datalist id="dswListProg"></datalist></div>
              <div><label class="block font-bold text-emerald-800 mb-0.5">Gimmick Name <span class="text-rose-600">*</span></label><input id="dswM_gimmick_name" list="dswListGim" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" /><datalist id="dswListGim"></datalist></div>
              <div><label class="block font-bold text-emerald-800 mb-0.5">Open Stock</label><input id="dswM_open_stock" type="number" step="any" oninput="recalcDswModal(); validateDswModalState();" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Request (Auto Daily)</label><input id="dswM_weekly_request" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Realization (Auto Program)</label><input id="dswM_weekly_realization" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Return (Auto Daily)</label><input id="dswM_weekly_return" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Stock Opname (Auto)</label><input id="dswM_stock_opname" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Remaining (Auto)</label><input id="dswM_weekly_remaining" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Weekly Gap (Auto)</label><input id="dswM_weekly_gap" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div><label class="block font-bold text-emerald-800 mb-0.5">Closing Stock (Manual)</label><input id="dswM_closing_stock" type="number" step="any" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold" /></div>
              <div class="sm:col-span-2"><label class="block font-bold text-slate-600 mb-0.5">Status / Balance / Input Status (Auto)</label><div id="dswM_badges" class="px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-[10px]">-</div></div>
            </div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2.5 text-[10px] font-semibold text-slate-600">
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-500"></span>Dapat diedit</span>
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-400"></span>Otomatis</span>
              <span><span class="text-rose-600 font-bold">*</span> Wajib diisi &amp; ada perubahan</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" id="dswDeleteBtn" onclick="deleteDswRow()" class="hidden px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors">🗑️ Delete</button>
              <button type="button" onclick="closeDswModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="dswSaveBtn" disabled onclick="saveDswForm()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal Summarize FULLSCREEN Dep. Stock Weekly -->
      <div id="dswSummarizeModal" class="hidden fixed inset-0 z-[1430] bg-white overflow-hidden flex-col w-screen h-screen">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-[12.5px] font-extrabold">Σ Dep. Stock Weekly — Summarize (qmaps-server)</span>
            <span id="dswSumMetaLabel" class="text-[10px] font-semibold text-sky-200"></span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="exportDswSummarizeExcel()"
              class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">
              Excel
            </button>
            <button type="button" onclick="closeDswSummarizeModal()"
              class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              Close
            </button>
          </div>
        </div>

        <div class="px-3 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center gap-3 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Month</label>
            <select id="dswSum_month" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[100px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Year</label>
            <select id="dswSum_year" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[78px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Wh</label>
            <select id="dswSum_wh" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Program</label>
            <select id="dswSum_program" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[140px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Status</label>
            <select id="dswSum_status" onchange="renderDswSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[105px]">
              <option value="ALL">ALL</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="OUT OF STOCK">OUT OF STOCK</option>
            </select>
          </div>
        </div>

        <div class="relative flex-1 min-h-0 bg-[#F8FAFC]">
          <div id="dswSumLoading" class="hidden absolute inset-0 z-30 bg-white/90 items-center justify-center gap-2">
            <div class="w-7 h-7 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
            <span class="text-[11px] font-bold text-[#1E3A5F]">Menyusun Summarize dari qmaps-server...</span>
          </div>
          <div id="dswSummarizeWrap" class="w-full h-full overflow-x-scroll overflow-y-scroll p-2 space-y-3"></div>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // BULK ADD STOCK MODAL (CENTANG 1 PER 1 ATAU BULK)
  // =========================================================================
  window.openDswBulkAddModal = async function () {
    const currentWeek = getCurrentWeekNumber();
    const dtEl = document.getElementById('dswB_date');
    const wkEl = document.getElementById('dswB_week');
    if (dtEl) dtEl.value = new Date().toISOString().slice(0, 10);
    if (wkEl) wkEl.value = currentWeek;

    const tbody = document.getElementById('dswBulkTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="11" class="py-8 text-center text-slate-400">Menyinkronkan item terbaru dari Stock Reservation...</td></tr>`;
    }

    const m = document.getElementById('dswBulkModal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }

    await window.refreshDswAddStockStatus(true);
    window.refreshDswBulkTable();
  };

  window.closeDswBulkAddModal = function () {
    const m = document.getElementById('dswBulkModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.switchBulkToManualAdd = function () {
    window.closeDswBulkAddModal();
    window.openDswModal(null);
  };

  window.refreshDswBulkTable = function () {
    const wkNum = Number(document.getElementById('dswB_week')?.value || getCurrentWeekNumber());
    dswBulkCandidates = buildBulkCandidates(wkNum);

    const newResCount = dswBulkCandidates.filter(x => x.is_new_res).length;
    const info = document.getElementById('dswB_info');
    if (info) {
      info.innerHTML = `Sumber: <b>Closing Stock W${wkNum - 1}</b> &amp; <b>Stock Reservation</b> (${dswBulkCandidates.length} item tersedia${newResCount > 0 ? ` • <span class="text-indigo-700">${newResCount} item baru</span>` : ''})`;
    }

    const chkAll = document.getElementById('dswB_checkAll');
    if (chkAll) chkAll.checked = false;

    const tbody = document.getElementById('dswBulkTableBody');
    if (!tbody) return;

    if (!dswBulkCandidates.length) {
      tbody.innerHTML = `<tr><td colspan="11" class="py-8 text-center text-slate-500">Semua stok <b>Available</b> dari Week ${wkNum - 1} &amp; Stock Reservation sudah ada di Week ${wkNum}. Gunakan tombol <b>+ Input Manual 1 Item</b> jika perlu menambah baru.</td></tr>`;
      window.updateDswBulkSummary();
      return;
    }

    tbody.innerHTML = dswBulkCandidates.map((item, idx) => {
      const stLabel = (Number(item.open_stock) || 0) > 0 ? 'Available' : 'Out Of Stock';
      return `
        <tr class="${item.is_new_res ? 'bg-indigo-50/40' : (idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white')} hover:bg-blue-50/70">
          <td class="px-2 py-1 text-center border-r border-slate-200">
            <input type="checkbox" class="dswB_rowChk cursor-pointer" data-idx="${idx}" onchange="onDswBulkRowCheck(${idx}, this.checked)" />
          </td>
          <td class="px-1.5 py-1 text-center border-r border-slate-200 font-bold text-slate-500">${idx + 1}</td>
          <td class="px-2 py-1 border-r border-slate-200">${esc(item.amo)}</td>
          <td class="px-2 py-1 border-r border-slate-200 font-bold text-slate-800">${esc(item.wh)}</td>
          <td class="px-2 py-1 border-r border-slate-200">${esc(item.program_name)}</td>
          <td class="px-2 py-1 border-r border-slate-200">${esc(item.gimmick_name)}</td>
          <td class="px-2 py-1 text-center border-r border-slate-200 whitespace-nowrap">
            <span class="px-1.5 py-0.5 rounded-xs ${item.is_new_res ? 'bg-indigo-100 text-indigo-800 border-indigo-300' : 'bg-sky-100 text-sky-800 border-sky-300'} border text-[9px] font-bold">${esc(item.source)}</span>
          </td>
          <td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-slate-600">${fmtNum(item.prev_closing)}</td>
          <td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-indigo-700">${fmtNum(item.res_remaining)}</td>
          <td class="px-1.5 py-1 text-right border-r border-slate-200">
            <input type="number" step="any" min="0" value="${item.open_stock}"
              oninput="onDswBulkOpenStockChange(${idx}, this.value)"
              class="w-full px-1.5 py-0.5 text-right ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold" />
          </td>
          <td id="dswB_status_${idx}" class="px-2 py-1 text-center">${badgeHtml(stLabel, 'status')}</td>
        </tr>
      `;
    }).join('');

    window.updateDswBulkSummary();
  };

  window.onDswBulkRowCheck = function (idx, checked) {
    if (dswBulkCandidates[idx]) dswBulkCandidates[idx].checked = Boolean(checked);
    const allChecked = dswBulkCandidates.length > 0 && dswBulkCandidates.every(x => x.checked);
    const chkAll = document.getElementById('dswB_checkAll');
    if (chkAll) chkAll.checked = allChecked;
    window.updateDswBulkSummary();
  };

  window.toggleDswBulkCheckAll = function (checked) {
    dswBulkCandidates.forEach(item => { item.checked = Boolean(checked); });
    document.querySelectorAll('.dswB_rowChk').forEach(el => { el.checked = Boolean(checked); });
    window.updateDswBulkSummary();
  };

  window.onDswBulkOpenStockChange = function (idx, rawVal) {
    const val = Number(rawVal) || 0;
    if (dswBulkCandidates[idx]) {
      dswBulkCandidates[idx].open_stock = val;
      if (!dswBulkCandidates[idx].checked) {
        dswBulkCandidates[idx].checked = true;
        const chk = document.querySelector(`.dswB_rowChk[data-idx="${idx}"]`);
        if (chk) chk.checked = true;
      }
    }
    const stEl = document.getElementById(`dswB_status_${idx}`);
    if (stEl) stEl.innerHTML = badgeHtml(val > 0 ? 'Available' : 'Out Of Stock', 'status');
    window.updateDswBulkSummary();
  };

  window.updateDswBulkSummary = function () {
    const wkNum = Number(document.getElementById('dswB_week')?.value || 0);
    const selected = dswBulkCandidates.filter(x => x.checked);
    const totalOpen = selected.reduce((a, b) => a + (Number(b.open_stock) || 0), 0);
    const sumEl = document.getElementById('dswBulkSummary');
    if (sumEl) {
      sumEl.innerHTML = selected.length > 0
        ? `Dipilih: <b>${selected.length}</b> item | Total Open Stock: <b>${fmtNum(totalOpen)}</b>`
        : 'Centang minimal 1 baris untuk mengaktifkan tombol Save.';
    }
    setDswBulkSaveEnabled(selected.length > 0 && wkNum > 0, selected.length);
  };

  window.saveDswBulkSelection = async function () {
    const dt = String(document.getElementById('dswB_date')?.value || new Date().toISOString().slice(0, 10)).trim();
    const wk = String(document.getElementById('dswB_week')?.value || '').trim();
    const selected = dswBulkCandidates.filter(x => x.checked).map(x => ({ ...x }));

    if (!wk || Number(wk) <= 0 || selected.length === 0) return;

    setDswBulkSaveEnabled(false, 0);
    window.closeDswBulkAddModal();
    blankAndShowDswLoading(`Menyimpan ${selected.length} item & memuat data terbaru...`, 'Mengirim ke qmaps-server & menyinkronkan stok...');

    let saved = 0;
    let skipped = 0;
    const errors = [];

    try {
      for (const item of selected) {
        const idxNow = saved + skipped + 1;
        const pctNow = Math.round(10 + ((idxNow - 1) / selected.length) * 60);
        setDswOverlayState(true, `Menyimpan ${idxNow} / ${selected.length} item...`, pctNow, 'Mengirim ke qmaps-server & menyinkronkan stok...');

        const payload = {
          date: dt,
          week: wk,
          amo: item.amo || 'Banjarmasin',
          wh: item.wh,
          program_name: item.program_name,
          gimmick_name: item.gimmick_name,
          open_stock: Number(item.open_stock) || 0,
          closing_stock: 0
        };
        try {
          const resp = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SYNC_TOKEN}` },
            body: JSON.stringify(payload)
          });
          let res = null;
          try { res = await resp.json(); } catch (_) { res = {}; }

          if (resp.status === 409) {
            skipped++;
          } else if (!resp.ok || !res?.success) {
            errors.push(`${item.wh} - ${item.program_name}: ${res?.message || resp.status}`);
          } else {
            saved++;
          }
        } catch (err) {
          errors.push(`${item.wh} - ${item.program_name}: ${err.message}`);
        }
      }
    } finally {
      setDswOverlayState(true, 'Memuat data terbaru Dep. Stock Weekly...', 78, 'Mengambil pembaruan tabel dari qmaps-server...');
      animateDswProgressTo(95);
      await window.loadDepStockWeeklyData(false);

      const scrollWrap = document.getElementById('dswScrollContainer');
      if (scrollWrap) scrollWrap.scrollTop = 0;

      window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail: { week: wk, saved } }));
      window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated'));

      if (typeof showToast === 'function') {
        if (errors.length > 0) showToast(`Tersimpan ${saved}, dilewati ${skipped}, gagal ${errors.length}.`, 'warning');
        else if (saved > 0) showToast(`Berhasil menambahkan ${saved} item Open Stock ke Week ${wk} & tabel tersinkron!`, 'success');
        else if (skipped > 0) showToast(`${skipped} item sudah ada di Week ${wk}. Tabel diperbarui.`, 'info');
      }
    }
  };

  // =========================================================================
  // SINGLE EDIT / MANUAL ADD / DELETE MODAL
  // =========================================================================
  window.syncDswMasterRef = function (autoFillOpen = false) {
    const wh = normKey(document.getElementById('dswM_wh')?.value);
    const prog = normKey(document.getElementById('dswM_program_name')?.value);
    const gim = normKey(document.getElementById('dswM_gimmick_name')?.value);
    const banner = document.getElementById('dswRefBanner');
    const match = dswMasterRef.find(r =>
      normKey(r.wh) === wh &&
      normKey(r.program_name) === prog &&
      normKey(r.gimmick_name) === gim
    );
    if (match && banner) {
      banner.classList.remove('hidden');
      banner.innerHTML = `📌 Referensi Stock Reservation: Reservation <b>${fmtNum(match.reservation)}</b> | Realization <b>${fmtNum(match.realization_total)}</b> | <b>Remaining Budget: ${fmtNum(match.remaining_budget)}</b>`;
      if (autoFillOpen && !dswEditingId) {
        document.getElementById('dswM_amo').value = match.amo || 'Banjarmasin';
        document.getElementById('dswM_open_stock').value = Number(match.remaining_budget) || 0;
      }
    } else if (banner) {
      banner.classList.add('hidden');
    }
    window.recalcDswModal();
    window.validateDswModalState();
  };

  window.recalcDswModal = function () {
    const open = Number(document.getElementById('dswM_open_stock')?.value || 0);
    const req = Number(document.getElementById('dswM_weekly_request')?.value || 0);
    const real = Number(document.getElementById('dswM_weekly_realization')?.value || 0);
    const ret = Number(document.getElementById('dswM_weekly_return')?.value || 0);

    const opname = (open - req) + ret;
    const rem = req - real;
    const gap = ret === 0
      ? (req - (real + rem + ret))
      : (ret - rem);

    const st = (opname + rem) > 0 ? 'Available' : 'Out Of Stock';
    const bal = gap === 0 ? 'Match' : 'Need Balance';
    const inpSt = gap === 0 ? 'Match' : (gap < 0 ? 'Less Input' : 'Over Input');

    document.getElementById('dswM_stock_opname').value = opname;
    document.getElementById('dswM_weekly_remaining').value = rem;
    document.getElementById('dswM_weekly_gap').value = gap;
    updateDswModalGapColor(gap);

    const bEl = document.getElementById('dswM_badges');
    if (bEl) bEl.innerHTML = `${badgeHtml(st, 'status')} ${badgeHtml(bal, 'balance')} ${badgeHtml(inpSt, 'balance')}`;
  };

  window.openDswModal = function (id) {
    dswEditingId = id || null;
    const row = dswEditingId ? dswRows.find(r => Number(r.id) === Number(dswEditingId)) : null;
    document.getElementById('dswModalTitle').textContent = row ? `✏️ Edit Dep. Stock Weekly #${row.id}` : '+ Add Manual Dep. Stock Weekly';

    const delBtn = document.getElementById('dswDeleteBtn');
    if (delBtn) {
      delBtn.classList.toggle('hidden', !row);
      delBtn.disabled = false;
    }

    const currentWeek = getCurrentWeekNumber();
    const fillList = (idEl, arr) => {
      const dl = document.getElementById(idEl);
      if (!dl) return;
      dl.innerHTML = Array.from(new Set(arr.filter(Boolean))).sort().map(v => `<option value="${esc(v)}"></option>`).join('');
    };
    fillList('dswListWh', dswMasterRef.map(r => r.wh));
    fillList('dswListProg', dswMasterRef.map(r => r.program_name));
    fillList('dswListGim', dswMasterRef.map(r => r.gimmick_name));

    const def = row || {
      date: new Date().toISOString().slice(0, 10),
      week: currentWeek,
      amo: 'Banjarmasin',
      wh: '',
      program_name: '',
      gimmick_name: '',
      open_stock: 0,
      weekly_request: 0,
      weekly_realization: 0,
      weekly_return: 0,
      closing_stock: 0
    };

    document.getElementById('dswM_date').value = normDate(def.date);
    document.getElementById('dswM_week').value = def.week ?? '';
    document.getElementById('dswM_amo').value = def.amo ?? '';
    document.getElementById('dswM_wh').value = def.wh ?? '';
    document.getElementById('dswM_program_name').value = def.program_name ?? '';
    document.getElementById('dswM_gimmick_name').value = def.gimmick_name ?? '';
    document.getElementById('dswM_open_stock').value = def.open_stock ?? 0;
    document.getElementById('dswM_weekly_request').value = def.weekly_request ?? 0;
    document.getElementById('dswM_weekly_realization').value = def.weekly_realization ?? 0;
    document.getElementById('dswM_weekly_return').value = def.weekly_return ?? 0;
    document.getElementById('dswM_closing_stock').value = def.closing_stock ?? 0;

    window.syncDswMasterRef(false);

    dswInitialSnapshot = getDswFormSnapshot();
    setDswSaveEnabled(false);

    const m = document.getElementById('dswModal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };

  window.closeDswModal = function () {
    dswInitialSnapshot = '';
    dswEditingId = null;
    setDswSaveEnabled(false);
    const delBtn = document.getElementById('dswDeleteBtn');
    if (delBtn) delBtn.classList.add('hidden');
    const m = document.getElementById('dswModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.deleteDswRow = async function () {
    if (!dswEditingId) return;
    const row = dswRows.find(r => Number(r.id) === Number(dswEditingId));
    const label = row
      ? `${row.wh} | Week ${row.week} | ${row.program_name} | ${row.gimmick_name}`
      : `#${dswEditingId}`;

    if (!window.confirm(`Hapus data ini?\n\n${label}\n\nData yang dihapus dapat diinput ulang melalui + Add Stock.`)) {
      return;
    }

    const targetId = dswEditingId;
    let errorMsg = '';

    window.closeDswModal();
    blankAndShowDswLoading(`Menghapus data #${targetId} & memuat data terbaru...`, 'Menghapus dari qmaps-server & menyinkronkan stok...');

    try {
      const resp = await fetch(`${API_URL}/${targetId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${SYNC_TOKEN}` }
      });
      let res = null;
      try { res = await resp.json(); } catch (_) { res = {}; }
      if (!resp.ok || !res?.success) errorMsg = res?.message || `HTTP ${resp.status}`;
    } catch (err) {
      errorMsg = err.message;
    } finally {
      setDswOverlayState(true, 'Memuat data terbaru Dep. Stock Weekly...', Math.max(dswCurrentPct, 75), 'Mengambil pembaruan tabel dari qmaps-server...');
      animateDswProgressTo(95);
      await window.loadDepStockWeeklyData(false);

      window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail: { deletedId: targetId } }));
      window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated'));

      if (typeof showToast === 'function') {
        if (errorMsg) showToast('Gagal menghapus: ' + errorMsg, 'error');
        else showToast(`Data #${targetId} berhasil dihapus & tabel tersinkron!`, 'success');
      }
    }
  };

  window.saveDswForm = async function () {
    if (!window.validateDswModalState()) {
      if (typeof showToast === 'function') {
        showToast('Pastikan field wajib terisi, tidak duplikat, dan ada perubahan data sebelum Save.', 'warning');
      }
      return;
    }

    const payload = {
      date: document.getElementById('dswM_date').value,
      week: document.getElementById('dswM_week').value,
      amo: document.getElementById('dswM_amo').value.trim(),
      wh: document.getElementById('dswM_wh').value.trim(),
      program_name: document.getElementById('dswM_program_name').value.trim(),
      gimmick_name: document.getElementById('dswM_gimmick_name').value.trim(),
      open_stock: Number(document.getElementById('dswM_open_stock').value || 0),
      closing_stock: Number(document.getElementById('dswM_closing_stock').value || 0)
    };

    const targetId = dswEditingId;
    const wasEdit = Boolean(targetId);
    let errorMsg = '';

    window.closeDswModal();
    blankAndShowDswLoading(
      wasEdit ? 'Menyimpan perubahan & memuat data terbaru...' : 'Menambahkan data & memuat data terbaru...',
      'Mengirim ke qmaps-server & menyinkronkan stok...'
    );

    try {
      const resp = await fetch(wasEdit ? `${API_URL}/${targetId}` : API_URL, {
        method: wasEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SYNC_TOKEN}` },
        body: JSON.stringify(payload)
      });
      let res = null;
      try { res = await resp.json(); } catch (_) { res = {}; }
      if (!resp.ok || !res?.success) errorMsg = res?.message || `HTTP ${resp.status}`;
    } catch (err) {
      errorMsg = err.message;
    } finally {
      setDswOverlayState(true, 'Memuat data terbaru Dep. Stock Weekly...', Math.max(dswCurrentPct, 75), 'Mengambil pembaruan tabel dari qmaps-server...');
      animateDswProgressTo(95);
      await window.loadDepStockWeeklyData(false);

      if (!wasEdit) {
        const scrollWrap = document.getElementById('dswScrollContainer');
        if (scrollWrap) scrollWrap.scrollTop = 0;
      }

      window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail: { week: payload.week } }));
      window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated'));

      if (typeof showToast === 'function') {
        if (errorMsg) showToast('Gagal menyimpan: ' + errorMsg, 'error');
        else showToast(wasEdit ? 'Weekly diperbarui & Stock Reservation tersinkron!' : 'Weekly ditambahkan & Stock Reservation tersinkron!', 'success');
      }
    }
  };

  // =========================================================================
  // SUMMARIZE MODAL FULLSCREEN (DEP. STOCK WEEKLY)
  // =========================================================================
  window.onDswSumWeekChange = function (val) {
    dswSumSelectedWeek = String(val || '').trim();
    window.renderDswSummarizeMatrix();
  };

  window.openDswSummarizeModal = async function () {
    const modal = document.getElementById('dswSummarizeModal');
    const loadEl = document.getElementById('dswSumLoading');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
    if (loadEl) { loadEl.classList.remove('hidden'); loadEl.classList.add('flex'); }

    try {
      if (!dswRows.length) {
        const wResp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
        if (wResp.ok) {
          const wJson = await wResp.json();
          dswRows = Array.isArray(wJson.rows) ? wJson.rows : [];
        }
      }

      const weekSet = new Set(dswRows.map(w => String(Number(w.week) || '')).filter(x => x && x !== '0'));
      dswSumWeekOptions = [...weekSet].sort((a, b) => (Number(b) || 0) - (Number(a) || 0));
      dswSumSelectedWeek = getLatestOpenStockWeek();

      const months = Array.from(new Set(dswRows.map(w => normDate(w.date).slice(5, 7)).filter(Boolean))).sort();
      const moSel = document.getElementById('dswSum_month');
      if (moSel) {
        moSel.innerHTML = `<option value="ALL">ALL</option>` + months.map(mm => `<option value="${esc(mm)}">${esc(monthLabel(mm))}</option>`).join('');
        moSel.value = 'ALL';
      }

      const years = Array.from(new Set([currentYearStr, ...dswRows.map(w => normDate(w.date).slice(0, 4)).filter(Boolean)])).sort((a, b) => b.localeCompare(a));
      const yrSel = document.getElementById('dswSum_year');
      if (yrSel) {
        yrSel.innerHTML = `<option value="ALL">ALL</option>` + years.map(y => `<option value="${esc(y)}">${esc(y)}</option>`).join('');
        yrSel.value = years.includes(currentYearStr) ? currentYearStr : 'ALL';
      }

      const whList = Array.from(new Set(dswRows.map(w => String(w.wh || '').trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
      const whSel = document.getElementById('dswSum_wh');
      if (whSel) whSel.innerHTML = `<option value="ALL">ALL</option>` + whList.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');

      const progList = Array.from(new Set(dswRows.map(w => String(w.program_name || '').trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
      const prSel = document.getElementById('dswSum_program');
      if (prSel) prSel.innerHTML = `<option value="ALL">ALL</option>` + progList.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');

      const stSel = document.getElementById('dswSum_status');
      if (stSel) stSel.value = 'ALL';

      window.renderDswSummarizeMatrix();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Summarize: ' + err.message, 'error');
    } finally {
      if (loadEl) { loadEl.classList.add('hidden'); loadEl.classList.remove('flex'); }
    }
  };

  window.closeDswSummarizeModal = function () {
    const modal = document.getElementById('dswSummarizeModal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
  };

  function buildDswSummarizeData() {
    const wkNum = Number(dswSumSelectedWeek) || 0;
    const selMonth = document.getElementById('dswSum_month')?.value || 'ALL';
    const selYear = document.getElementById('dswSum_year')?.value || 'ALL';
    const selWh = document.getElementById('dswSum_wh')?.value || 'ALL';
    const selProg = document.getElementById('dswSum_program')?.value || 'ALL';
    const selStatus = document.getElementById('dswSum_status')?.value || 'ALL';

    const filtered = dswRows.filter(w => {
      const dt = normDate(w.date);
      if (wkNum > 0 && (Number(w.week) || 0) !== wkNum) return false;
      if (selMonth !== 'ALL' && dt.slice(5, 7) !== selMonth) return false;
      if (selYear !== 'ALL' && dt.slice(0, 4) !== selYear) return false;
      if (selWh !== 'ALL' && normKey(w.wh) !== normKey(selWh)) return false;
      if (selProg !== 'ALL' && normKey(w.program_name) !== normKey(selProg)) return false;
      return true;
    });

    const whList = Array.from(new Set(filtered.map(w => String(w.wh || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));

    const groupMap = new Map();
    for (const w of filtered) {
      const pgKey = `${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
      if (!groupMap.has(pgKey)) {
        groupMap.set(pgKey, {
          key: pgKey,
          program_name: String(w.program_name || '').trim(),
          gimmick_name: String(w.gimmick_name || '').trim(),
          byWh: new Map(),
          totals: { open: 0, req: 0, opname: 0, real: 0, rem: 0, ret: 0, gap: 0, closing: 0 }
        });
      }
      const g = groupMap.get(pgKey);
      const whKey = normKey(w.wh);
      const c = g.byWh.get(whKey) || { open: 0, req: 0, opname: 0, real: 0, rem: 0, ret: 0, gap: 0, closing: 0 };
      const open = Number(w.open_stock) || 0;
      const req = Number(w.weekly_request) || 0;
      const opname = Number(w.stock_opname) || 0;
      const real = Number(w.weekly_realization) || 0;
      const rem = Number(w.weekly_remaining) || 0;
      const ret = Number(w.weekly_return) || 0;
      const gap = Number(w.weekly_gap) || 0;
      const closing = Number(w.closing_stock) || 0;

      c.open += open; c.req += req; c.opname += opname; c.real += real;
      c.rem += rem; c.ret += ret; c.gap += gap; c.closing += closing;
      g.byWh.set(whKey, c);

      g.totals.open += open; g.totals.req += req; g.totals.opname += opname; g.totals.real += real;
      g.totals.rem += rem; g.totals.ret += ret; g.totals.gap += gap; g.totals.closing += closing;
    }

    let groups = Array.from(groupMap.values());
    if (selStatus === 'AVAILABLE') groups = groups.filter(g => (g.totals.opname + g.totals.rem) > 0);
    else if (selStatus === 'OUT OF STOCK') groups = groups.filter(g => (g.totals.opname + g.totals.rem) <= 0);

    // Selalu urutkan Available dulu
    groups.sort((a, b) => {
      const aAv = (a.totals.opname + a.totals.rem) > 0 ? 0 : 1;
      const bAv = (b.totals.opname + b.totals.rem) > 0 ? 0 : 1;
      if (aAv !== bAv) return aAv - bAv;
      const pCmp = a.program_name.localeCompare(b.program_name, 'id', { sensitivity: 'base' });
      return pCmp !== 0 ? pCmp : a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity: 'base' });
    });

    return { whList, groups, wkNum, wkLabel: wkNum > 0 ? `Wk-${wkNum}` : 'All' };
  }

  window.renderDswSummarizeMatrix = function () {
    const wrap = document.getElementById('dswSummarizeWrap');
    const metaLbl = document.getElementById('dswSumMetaLabel');
    if (!wrap) return;

    const { whList, groups, wkNum, wkLabel } = buildDswSummarizeData();
    const availCnt = groups.filter(g => (g.totals.opname + g.totals.rem) > 0).length;
    if (metaLbl) metaLbl.textContent = `(${availCnt} Available • ${groups.length} Program/Gimmick • ${whList.length} WH • ${wkLabel})`;

    if (!groups.length) {
      wrap.innerHTML = `<div class="py-12 text-center text-slate-400 text-[11px] font-semibold">Tidak ada data Dep. Stock Weekly untuk kombinasi filter tersebut.</div>`;
      return;
    }

    const subHeaders = ['Open Stock', 'Request', 'Stock Opname', 'Realization', 'Remaining', 'Return', 'Gap', 'Closing'];
    const colKeys = ['open', 'req', 'opname', 'real', 'rem', 'ret', 'gap', 'closing'];

    const statusRow = groups.map(g => {
      const isAvail = (g.totals.opname + g.totals.rem) > 0;
      return `<th colspan="8" class="border border-slate-400 ${isAvail ? 'bg-sky-700 text-white' : 'bg-[#166534] text-yellow-200'} text-[9.5px] font-extrabold py-0.5">${isAvail ? 'AVAILABLE' : 'OUT OF STOCK'}</th>`;
    }).join('');

    const balRow = groups.map(g => {
      const isMatch = g.totals.gap === 0;
      return `<th colspan="8" class="border border-slate-400 ${isMatch ? 'bg-[#22C55E] text-slate-900' : 'bg-amber-400 text-slate-900'} text-[9.5px] font-extrabold py-0.5">${isMatch ? 'MATCH' : 'NEED BALANCE'}</th>`;
    }).join('');

    const progRow = groups.map(g => `<th colspan="8" class="border border-slate-400 bg-[#0B2545] text-white text-[10px] font-extrabold px-2 py-1 whitespace-nowrap">${esc(g.program_name)}</th>`).join('');
    const gimRow = groups.map(g => `<th colspan="8" class="border border-slate-400 bg-[#133C55] text-yellow-300 text-[9.5px] font-bold px-2 py-0.5 whitespace-nowrap">${esc(g.gimmick_name)}</th>`).join('');
    const subHeadRow = groups.map(() => subHeaders.map(sh => `<th class="border border-slate-400 bg-[#1D3557] text-amber-200 text-[8.5px] font-bold px-1 py-1 min-w-[58px] whitespace-normal leading-tight">${esc(sh)}</th>`).join('')).join('');

    const bodyRows = whList.map((whName, rIdx) => {
      const whKey = normKey(whName);
      const cells = groups.map(g => {
        const d = g.byWh.get(whKey) || {};
        return colKeys.map(ck => {
          const val = Number(d[ck]) || 0;
          const isGap = ck === 'gap' && val !== 0;
          return `<td class="border border-slate-300 px-1.5 py-1 text-right tabular-nums whitespace-nowrap ${isGap ? 'font-bold text-rose-700' : 'text-slate-900'}">${fmtSumNum(val)}</td>`;
        }).join('');
      }).join('');
      return `
        <tr class="${rIdx % 2 === 1 ? 'bg-[#60A5FA]/50' : 'bg-[#93C5FD]/55'} hover:bg-sky-200 text-[9.5px]">
          <td class="sticky left-0 z-10 border border-slate-400 bg-[#E2E8F0] px-2 py-1 font-bold text-slate-900 whitespace-nowrap">${esc(whName)}</td>
          ${cells}
        </tr>
      `;
    }).join('');

    const totCells = groups.map(g => colKeys.map(ck => `<td class="border border-slate-400 px-1.5 py-1 text-right font-extrabold tabular-nums text-white whitespace-nowrap">${fmtSumNum(g.totals[ck])}</td>`).join('')).join('');

    const issues = [];
    for (const g of groups) {
      for (const whName of whList) {
        const d = g.byWh.get(normKey(whName));
        if (d && (Number(d.gap) || 0) !== 0) {
          issues.push({ wh: whName, program: g.program_name, gimmick: g.gimmick_name, gap: d.gap });
        }
      }
    }
    const noteHtml = !issues.length
      ? `<div class="sticky left-0 max-w-4xl px-3 py-2 rounded-xs bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-semibold"><b>Note :</b> Seluruh data pada <b>${esc(wkLabel)}</b> sudah <b>MATCH</b> (tidak ada selisih / gap).</div>`
      : `<div class="sticky left-0 max-w-5xl rounded-xs bg-amber-50 border border-amber-400 text-amber-950 p-2.5 text-[10.5px]">
          <div class="font-extrabold text-rose-700 mb-1">Note : Ditemukan ${issues.length} item dengan Gap pada ${esc(wkLabel)}</div>
          <ul class="list-disc pl-5 space-y-0.5 text-[10px]">
            ${issues.map(it => `<li><b>${esc(it.wh)}</b> — ${esc(it.program)} (${esc(it.gimmick)}) : Gap <b class="text-rose-700">${fmtNum(it.gap)}</b></li>`).join('')}
          </ul>
        </div>`;

    wrap.innerHTML = `
      <table class="border-collapse text-[9.5px] bg-white shadow-sm w-max min-w-full">
        <thead class="sticky top-0 z-20">
          <tr>
            <th rowspan="2" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-1.5 min-w-[125px] align-middle">
              <div class="text-[9px] text-sky-200 font-bold tracking-wide">WEEK</div>
              <div class="my-1">
                <select id="dswSum_week" onchange="onDswSumWeekChange(this.value)"
                  class="w-full px-2 py-0.5 bg-yellow-300 hover:bg-yellow-200 text-slate-900 font-extrabold text-[13px] rounded-xs text-center cursor-pointer border border-yellow-500 focus:outline-none">
                  <option value="" ${wkNum === 0 ? 'selected' : ''}>ALL</option>
                  ${dswSumWeekOptions.map(w => `<option value="${esc(w)}" ${String(wkNum) === String(w) ? 'selected' : ''}>${esc(w)}</option>`).join('')}
                </select>
              </div>
              <div class="text-[8.5px] text-slate-200 font-semibold">${esc(getOpenStockDateForWeek(wkNum))}</div>
            </th>
            ${statusRow}
          </tr>
          <tr>${balRow}</tr>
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
            ${totCells}
          </tr>
        </tbody>
      </table>
      ${noteHtml}
    `;
  };

  window.exportDswSummarizeExcel = async function () {
    const { whList, groups, wkLabel } = buildDswSummarizeData();
    if (!groups.length) return;
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;
    const subHeaders = ['Open Stock', 'Request', 'Stock Opname', 'Realization', 'Remaining', 'Return', 'Gap', 'Closing'];
    const colKeys = ['open', 'req', 'opname', 'real', 'rem', 'ret', 'gap', 'closing'];
    const rowProg = ['WH NAME'], rowGim = [''], rowSub = [''];
    groups.forEach(g => subHeaders.forEach((sh, i) => { rowProg.push(i === 0 ? g.program_name : ''); rowGim.push(i === 0 ? g.gimmick_name : ''); rowSub.push(sh); }));
    const dataRows = whList.map(whName => {
      const r = [whName];
      groups.forEach(g => { const d = g.byWh.get(normKey(whName)) || {}; colKeys.forEach(ck => r.push(Number(d[ck]) || 0)); });
      return r;
    });
    const totRow = ['TOTAL'];
    groups.forEach(g => colKeys.forEach(ck => totRow.push(Number(g.totals[ck]) || 0)));
    const ws = XLSX.utils.aoa_to_sheet([rowProg, rowGim, rowSub, ...dataRows, totRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Summarize_Weekly');
    XLSX.writeFile(wb, `Dep_Stock_Weekly_Summarize_${wkLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // =========================================================================
  // LAZY LOAD RENDER PER 50 BARIS (WEEK TERBARU: HIJAU | LAINNYA: ABU-ABU)
  // =========================================================================
  function buildDswRowHtml(r, i, prevRow) {
    const wkNum = Number(r.week) || 0;
    const isLatestWeek = dswLatestWeekNum > 0 && wkNum === dswLatestWeekNum;
    const prevWkNum = prevRow ? (Number(prevRow.week) || 0) : wkNum;
    const isNewWeekGroup = i > 0 && wkNum !== prevWkNum;

    const rowBgCls = isLatestWeek ? 'bg-emerald-50/90' : 'bg-slate-100/80';
    const noBgCls = isLatestWeek ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700';
    const dividerCls = isNewWeekGroup ? 'border-t-2 border-slate-400' : '';

    return `
      <tr ondblclick="openDswModal(${Number(r.id)})" class="${rowBgCls} ${dividerCls} hover:bg-blue-100/70 cursor-pointer" title="Double-click untuk Edit / Delete">
        <td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 ${noBgCls} font-bold align-middle">${i + 1}</td>
        ${COLUMNS.map(c => {
          const raw = r[c.key];
          const content = c.badge ? badgeHtml(raw, c.badge) : (c.isNum ? fmtNum(raw) : esc(raw || '-'));
          const wCls = c.wrap ? 'whitespace-normal break-words leading-tight' : 'whitespace-nowrap';
          const gapCls = (c.key === 'weekly_gap' && (Number(raw) || 0) !== 0)
            ? 'text-rose-600 font-extrabold'
            : '';
          return `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${wCls} ${gapCls}" title="${esc(raw ?? '-')}">${content}</td>`;
        }).join('')}
      </tr>
    `;
  }

  function updateDswLazyCountLabel() {
    const cnt = document.getElementById('dswCountLabel');
    if (!cnt) return;
    const totalFiltered = dswFiltered.length;
    if (dswRenderedCount < totalFiltered) {
      cnt.textContent = `(tampil ${dswRenderedCount.toLocaleString('id-ID')} / ${totalFiltered.toLocaleString('id-ID')} rows • scroll ke bawah untuk muat 50 baris berikutnya)`;
    } else {
      cnt.textContent = `(${totalFiltered.toLocaleString('id-ID')} / ${dswRows.length.toLocaleString('id-ID')} rows)`;
    }
  }

  function appendNextDswRows(batchSize = DSW_RENDER_BATCH) {
    const tbody = document.getElementById('dswTableBody');
    if (!tbody || dswRenderedCount >= dswFiltered.length) return;

    const oldSentinel = document.getElementById('dswLazySentinel');
    if (oldSentinel) oldSentinel.remove();

    const endIdx = Math.min(dswFiltered.length, dswRenderedCount + batchSize);
    let html = '';
    for (let i = dswRenderedCount; i < endIdx; i++) {
      const prevRow = i > 0 ? dswFiltered[i - 1] : null;
      html += buildDswRowHtml(dswFiltered[i], i, prevRow);
    }
    dswRenderedCount = endIdx;

    if (html) tbody.insertAdjacentHTML('beforeend', html);

    if (dswRenderedCount < dswFiltered.length) {
      tbody.insertAdjacentHTML('beforeend', `
        <tr id="dswLazySentinel">
          <td colspan="${COLUMNS.length + 1}" class="py-2 text-center text-[10px] font-semibold text-slate-500 bg-slate-50">
            Scroll ke bawah untuk memuat 50 baris berikutnya (${(dswFiltered.length - dswRenderedCount).toLocaleString('id-ID')} baris tersisa)...
          </td>
        </tr>
      `);
    }

    updateDswLazyCountLabel();
  }

  function bindDswScrollLazyLoad() {
    if (dswScrollBound) return;
    const scrollWrap = document.getElementById('dswScrollContainer');
    if (!scrollWrap) return;

    scrollWrap.addEventListener('scroll', () => {
      if (dswRenderedCount >= dswFiltered.length) return;
      const nearBottom = scrollWrap.scrollTop + scrollWrap.clientHeight >= scrollWrap.scrollHeight - 160;
      if (nearBottom) {
        appendNextDswRows(DSW_RENDER_BATCH);
      }
    }, { passive: true });
    dswScrollBound = true;
  }

  // =========================================================================
  // PRELOAD OPSI FILTER (TANPA MENGGAMBAR TABEL SEBELUM INQUIRY)
  // =========================================================================
  async function preloadDswFilterOptions() {
    try {
      const [wResp, rResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${RES_API_URL}?_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      if (wResp.ok) {
        const wJson = await wResp.json();
        dswRows = Array.isArray(wJson.rows) ? wJson.rows : [];
        dswLatestWeekNum = dswRows.reduce((max, r) => Math.max(max, Number(r.week) || 0), 0);
      }
      if (rResp.ok) {
        const rJson = await rResp.json();
        dswMasterRef = Array.isArray(rJson.rows) ? rJson.rows : [];
      }
      dswLastResCheckAt = Date.now();
      updateAddStockButtonVisibility();
      refreshAllDswFilterOptions();
    } catch (_) {}
  }

  function matchMulti(filterKey, rawVal) {
    const cfg = DSW_MULTI_FILTERS[filterKey];
    const valStr = String(rawVal ?? '').trim();
    if (cfg.selected.size > 0) return cfg.selected.has(valStr);
    const q = String(cfg.search || '').trim().toUpperCase();
    if (q) return valStr.toUpperCase().includes(q);
    return true;
  }

  // =========================================================================
  // LOAD & FILTER DATA (INQUIRY)
  // =========================================================================
  window.loadDepStockWeeklyData = async function (showNotif = false) {
    window.closeAllDswMultiDropdowns();
    dswHasInquired = true;
    setDswEmptyStateVisible(false);
    setDswOverlayState(true, 'Memuat Dep. Stock Weekly...', Math.max(dswCurrentPct, 25), 'Menarik data dari qmaps-server...');
    animateDswProgressTo(92);
    try {
      const [wResp, rResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${RES_API_URL}?_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      const wJson = await wResp.json();
      const rJson = rResp.ok ? await rResp.json() : { rows: [] };
      dswRows = Array.isArray(wJson.rows) ? wJson.rows : [];
      dswMasterRef = Array.isArray(rJson.rows) ? rJson.rows : [];
      dswLatestWeekNum = dswRows.reduce((max, r) => Math.max(max, Number(r.week) || 0), 0);
      dswLastResCheckAt = Date.now();

      updateAddStockButtonVisibility();
      refreshAllDswFilterOptions();
      window.applyDepStockWeeklyFilters();
      if (showNotif && typeof showToast === 'function') {
        showToast(`Berhasil memuat ${dswRows.length.toLocaleString('id-ID')} baris Dep. Stock Weekly.`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error Weekly: ' + err.message, 'error');
    } finally {
      stopDswProgressTimer();
      setDswOverlayState(true, 'Data siap ditampilkan!', 100, 'Sinkronisasi selesai.');
      await new Promise(r => setTimeout(r, 160));
      setDswOverlayState(false);
    }
  };

  window.applyDepStockWeeklyFilters = function () {
    const startD = (document.getElementById('dswF_startDate')?.value || '').trim();
    const endD = (document.getElementById('dswF_endDate')?.value || '').trim();

    dswFiltered = dswRows.filter(r => {
      const dt = normDate(r.date);
      const yr = dt.slice(0, 4);
      const mo = dt.slice(5, 7);
      const wkStr = String(Number(r.week) || '');

      if (!matchMulti('amo', r.amo)) return false;
      if (!matchMulti('wh', r.wh)) return false;
      if (!matchMulti('program', r.program_name)) return false;
      if (!matchMulti('gimmick', r.gimmick_name)) return false;
      if (DSW_MULTI_FILTERS.week.selected.size > 0 && !DSW_MULTI_FILTERS.week.selected.has(wkStr)) return false;
      if (DSW_MULTI_FILTERS.month.selected.size > 0 && !DSW_MULTI_FILTERS.month.selected.has(mo)) return false;
      if (DSW_MULTI_FILTERS.year.selected.size > 0 && yr && !DSW_MULTI_FILTERS.year.selected.has(yr)) return false;
      if (startD && dt < startD) return false;
      if (endD && dt > endD) return false;
      return true;
    }).sort((a, b) => {
      const wkDiff = (Number(b.week) || 0) - (Number(a.week) || 0);
      if (wkDiff !== 0) return wkDiff;
      const whCmp = String(a.wh || '').localeCompare(String(b.wh || ''), 'id', { sensitivity: 'base' });
      if (whCmp !== 0) return whCmp;
      const statusCmp = String(a.status || '').localeCompare(String(b.status || ''), 'id', { sensitivity: 'base' });
      if (statusCmp !== 0) return statusCmp;
      const dateCmp = normDate(b.date).localeCompare(normDate(a.date));
      if (dateCmp !== 0) return dateCmp;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });

    const kpi = document.getElementById('dswKpiWrap');
    if (kpi) {
      const req = dswFiltered.reduce((a, b) => a + (Number(b.weekly_request) || 0), 0);
      const real = dswFiltered.reduce((a, b) => a + (Number(b.weekly_realization) || 0), 0);
      const rem = dswFiltered.reduce((a, b) => a + (Number(b.weekly_remaining) || 0), 0);
      kpi.innerHTML = `
        <span class="px-2 py-0.5 rounded-xs bg-sky-100 text-sky-800 border border-sky-300">Req: ${fmtNum(req)}</span>
        <span class="px-2 py-0.5 rounded-xs bg-indigo-100 text-indigo-800 border border-indigo-300">Real: ${fmtNum(real)}</span>
        <span class="px-2 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-300">Rem: ${fmtNum(rem)}</span>
      `;
    }

    const tbody = document.getElementById('dswTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    dswRenderedCount = 0;

    if (!dswFiltered.length) {
      tbody.innerHTML = `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Dep. Stock Weekly yang cocok.</td></tr>`;
      updateDswLazyCountLabel();
      return;
    }

    const scrollWrap = document.getElementById('dswScrollContainer');
    if (scrollWrap) scrollWrap.scrollTop = 0;
    bindDswScrollLazyLoad();
    appendNextDswRows(DSW_RENDER_BATCH);
  };

  window.exportDepStockWeeklyExcel = async function () {
    if (!dswFiltered.length) return;
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;
    const sheetData = [['No', ...COLUMNS.map(c => c.label)], ...dswFiltered.map((r, i) => [i + 1, ...COLUMNS.map(c => r[c.key] ?? '')])];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Dep_Stock_Weekly');
    XLSX.writeFile(wb, `Dep_Stock_Weekly_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  window.printDepStockWeeklyPdf = function () {
    if (!dswFiltered.length) return;
    const win = window.open('', '_blank', 'width=1200,height=800');
    if (!win) return;
    const ths = ['No', ...COLUMNS.map(c => c.label)].map(h => `<th>${esc(h)}</th>`).join('');
    const trs = dswFiltered.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td>${COLUMNS.map(c => {
      const styleExtra = (c.key === 'weekly_gap' && (Number(r[c.key]) || 0) !== 0) ? 'color:#e11d48;font-weight:bold;' : '';
      return `<td style="text-align:${c.align};${styleExtra}">${c.isNum ? fmtNum(r[c.key]) : esc(r[c.key] || '-')}</td>`;
    }).join('')}</tr>`).join('');
    win.document.write(`<!doctype html><html><head><title>Dep. Stock Weekly</title><style>@page{size:landscape;margin:8mm;}body{font-family:Arial,sans-serif;font-size:8.5px;}h2{margin:0 0 6px;color:#1E3A5F;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #999;padding:3px 4px;}th{background:#1E3A5F;color:#fff;}tr:nth-child(even) td{background:#f3f6fa;}</style></head><body><h2>Q-MAPS — Dep. Stock Weekly</h2><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>`);
    win.document.close();
  };

  window.addEventListener('qmaps:stock-reservation-updated', () => {
    window.refreshDswAddStockStatus(true);
  });
  window.addEventListener('focus', () => {
    const sec = document.getElementById('tab-dep-stock-weekly');
    if (sec && !sec.classList.contains('hidden')) {
      window.refreshDswAddStockStatus(false);
    }
  });

  window.mountDepStockWeeklyView = async function () {
    injectSection();
    const sec = document.getElementById('tab-dep-stock-weekly');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[SMSRA002M2] Master Program MNT. > Dep. Stock Weekly';

    // Default tampilan awal menunggu tombol Inquiry diklik
    setDswEmptyStateVisible(!dswHasInquired);
    await preloadDswFilterOptions();
  };
})();