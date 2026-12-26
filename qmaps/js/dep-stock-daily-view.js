// =========================================================================
// QMAPS MODULE: DEP. STOCK DAILY (#tab-dep-stock-daily) — STANDALONE qmaps-server
// File: qmaps/js/dep-stock-daily-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_DEP_STOCK_DAILY_LOADED__) return;
  window.__QMAPS_DEP_STOCK_DAILY_LOADED__ = true;

  const API_URL = '/api/dep_stock_daily';
  const WEEKLY_API_URL = '/api/dep_stock_weekly';
  const ORG_API_URL = '/api/org-structure';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';

  // Style seragam: Hijau (bisa diedit/dipilih) vs Abu-abu (otomatis/readonly/locked)
  const EDITABLE_INPUT_CLS = 'bg-emerald-50 border border-emerald-500 text-emerald-950 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-600';
  const READONLY_INPUT_CLS = 'bg-slate-100 border border-slate-300 text-slate-600 cursor-not-allowed';

  const DSD_RENDER_BATCH = 50;
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const EDITABLE_IDS = [
    'dsdM_date',
    'dsdM_week',
    'dsdM_amo',
    'dsdM_wh',
    'dsdM_region',
    'dsdM_program_name',
    'dsdM_gimmick_name',
    'dsdM_request',
    'dsdM_return_qty'
  ];

  let dsdRows = [];
  let dsdFiltered = [];
  let dsdOrgUsers = [];
  let dsdWeeklyRows = [];
  let dsdEditingId = null;
  let dsdInitialSnapshot = '';
  let dsdActiveWeeklyLimit = null;
  let dsdIsPrevWeekLocked = false;
  let dsdBulkCandidates = [];
  let dsdProgressTimer = null;
  let dsdCurrentPct = 0;
  let dsdHasInquired = false;
  let dsdLatestWeekNum = 0;

  // State Lazy Load 50 baris
  let dsdRenderedCount = 0;
  let dsdScrollBound = false;

  // State Summarize
  let dsdSumWeekOptions = [];
  let dsdSumSelectedWeek = '';

  function getTodayYm() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function formatMonthYearLabel(ym) {
    const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    if (!match) return ym;
    const mIdx = parseInt(match[2], 10) - 1;
    const mName = (mIdx >= 0 && mIdx < 12) ? MONTH_NAMES[mIdx] : match[2];
    return `${mName} ${match[1]}`;
  }

  const todayYm = getTodayYm();

  // State dropdown checklist multi-select dengan search manual (Month/Year default ALL)
  const DSD_MULTI_FILTERS = {
    amo: { id: 'dsdF_amo', label: 'Amo', options: [], selected: new Set(), search: '' },
    wh: { id: 'dsdF_wh', label: 'Wh', options: [], selected: new Set(), search: '' },
    region: { id: 'dsdF_region', label: 'Region', options: [], selected: new Set(), search: '' },
    leader: { id: 'dsdF_leader', label: 'Leader', options: [], selected: new Set(), search: '' },
    program: { id: 'dsdF_program', label: 'Program', options: [], selected: new Set(), search: '' },
    gimmick: { id: 'dsdF_gimmick', label: 'Gimmick', options: [], selected: new Set(), search: '' },
    week: { id: 'dsdF_week', label: 'Week', options: [], selected: new Set(), search: '' },
    monthYear: { id: 'dsdF_monthYear', label: 'Month/Year', options: [], selected: new Set(), search: '' }
  };

  const COLUMNS = [
    { key: 'date', label: 'Date', width: '74px', align: 'center' },
    { key: 'week', label: 'Week', width: '40px', align: 'center' },
    { key: 'amo', label: 'Amo', width: '72px', align: 'left', wrap: true },
    { key: 'wh', label: 'Wh', width: '82px', align: 'left', wrap: true },
    { key: 'region', label: 'Region', width: '52px', align: 'center' },
    { key: 'sr_name', label: 'Sr Name', width: '105px', align: 'left', wrap: true },
    { key: 'leader_name', label: 'Leader Name', width: '95px', align: 'left', wrap: true },
    { key: 'program_name', label: 'Program Name', width: '125px', align: 'left', wrap: true },
    { key: 'gimmick_name', label: 'Gimmick Name', width: '115px', align: 'left', wrap: true },
    { key: 'request', label: 'Request', width: '56px', align: 'right', isNum: true },
    { key: 'realization', label: 'Realization', width: '60px', align: 'right', isNum: true },
    { key: 'remaining', label: 'Remaining', width: '58px', align: 'right', isNum: true },
    { key: 'return_qty', label: 'Return', width: '52px', align: 'right', isNum: true },
    { key: 'gap', label: 'Gap', width: '48px', align: 'right', isNum: true },
    { key: 'status', label: 'Status', width: '68px', align: 'center', badge: 'status' }
  ];

  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function normKey(v) {
    return String(v || '').trim().toUpperCase();
  }

  function toProperWh(v) {
    return String(v || '')
      .trim()
      .toLowerCase()
      .replace(/(^|[\s_\-\/])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
  }

  function getUniqueProperWhList(values) {
    const map = new Map();
    for (const raw of values || []) {
      const clean = toProperWh(raw);
      if (!clean) continue;
      const key = normKey(clean);
      if (!map.has(key)) map.set(key, clean);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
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

  function getCurrentWeekNumber() {
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function makeUniqueKey(reg, week, prog, gim) {
    return `${normKey(reg)}||${String(Number(String(week || '').trim()) || String(week || '').trim())}||${normKey(prog)}||${normKey(gim)}`;
  }

  function badgeHtml(val, type) {
    const s = String(val || '-').trim();
    const u = s.toUpperCase();
    if (type === 'status') {
      const ok = u === 'BALANCE' || u === 'MATCH' || u === 'AVAILABLE';
      return `<span class="inline-block px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-rose-100 text-rose-700 border-rose-300'} border text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
    }
    return esc(s);
  }

  function setDsdEmptyStateVisible(show) {
    const emptyEl = document.getElementById('dsdEmptyState');
    const scrollBox = document.getElementById('dsdScrollContainer');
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
    const cfg = DSD_MULTI_FILTERS[filterKey];
    return `
      <div class="relative w-full" data-dsd-ms="${filterKey}">
        <button type="button" id="${cfg.id}_btn" onclick="toggleDsdMultiDropdown('${filterKey}', event)"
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
            oninput="filterDsdMultiOptions('${filterKey}', this.value)"
            class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500" />
          <div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold">
            <button type="button" onclick="selectAllDsdMulti('${filterKey}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button>
            <button type="button" onclick="clearDsdMulti('${filterKey}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button>
          </div>
          <div id="${cfg.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div>
        </div>
      </div>
    `;
  }

  function updateDsdMultiLabel(filterKey) {
    const cfg = DSD_MULTI_FILTERS[filterKey];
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

  function renderDsdMultiOptions(filterKey) {
    const cfg = DSD_MULTI_FILTERS[filterKey];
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
          <input type="checkbox" ${checked} onchange="onDsdMultiCheckChange('${filterKey}', '${esc(o.key)}', this.checked)" class="cursor-pointer shrink-0" />
          <span class="truncate" title="${esc(o.label)}">${esc(o.label)}</span>
        </label>
      `;
    }).join('');
  }

  function populateMultiFilter(filterKey, entries, sortMode = 'asc') {
    const cfg = DSD_MULTI_FILTERS[filterKey];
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
      arr.sort((a, b) => b.key.localeCompare(a.key));
    } else {
      arr.sort((a, b) => a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }));
    }

    cfg.options = arr;
    for (const k of [...cfg.selected]) {
      if (!map.has(k)) cfg.selected.delete(k);
    }

    updateDsdMultiLabel(filterKey);
    renderDsdMultiOptions(filterKey);
  }

  function refreshAllDsdFilterOptions() {
    populateMultiFilter('amo', dsdRows.map(r => r.amo));
    populateMultiFilter('wh', getUniqueProperWhList(dsdRows.map(r => r.wh)));
    populateMultiFilter('region', dsdRows.map(r => r.region));
    populateMultiFilter('leader', dsdRows.map(r => r.leader_name));
    populateMultiFilter('program', dsdRows.map(r => r.program_name));
    populateMultiFilter('gimmick', dsdRows.map(r => r.gimmick_name));
    populateMultiFilter('week', dsdRows.map(r => String(Number(r.week) || '')).filter(x => x && x !== '0'), 'num');

    const ymSet = new Set([todayYm, ...dsdRows.map(r => (r.ym || normDate(r.date).slice(0, 7))).filter(Boolean)]);
    populateMultiFilter('monthYear', [...ymSet].map(ym => ({ key: ym, label: formatMonthYearLabel(ym) })), 'desc');
  }

  window.closeAllDsdMultiDropdowns = function () {
    Object.values(DSD_MULTI_FILTERS).forEach(cfg => {
      const panel = document.getElementById(`${cfg.id}_panel`);
      if (panel) panel.classList.add('hidden');
    });
  };

  window.toggleDsdMultiDropdown = function (filterKey, evt) {
    if (evt) evt.stopPropagation();
    const cfg = DSD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const panel = document.getElementById(`${cfg.id}_panel`);
    if (!panel) return;
    const isHidden = panel.classList.contains('hidden');
    window.closeAllDsdMultiDropdowns();
    if (isHidden) {
      panel.classList.remove('hidden');
      const srch = document.getElementById(`${cfg.id}_search`);
      if (srch) srch.focus();
    }
  };

  window.filterDsdMultiOptions = function (filterKey, text) {
    const cfg = DSD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.search = String(text || '');
    updateDsdMultiLabel(filterKey);
    renderDsdMultiOptions(filterKey);
    if (dsdHasInquired) window.applyDepStockDailyFilters();
  };

  window.onDsdMultiCheckChange = function (filterKey, key, checked) {
    const cfg = DSD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    if (checked) cfg.selected.add(key);
    else cfg.selected.delete(key);
    updateDsdMultiLabel(filterKey);
    if (dsdHasInquired) window.applyDepStockDailyFilters();
  };

  window.selectAllDsdMulti = function (filterKey) {
    const cfg = DSD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const q = String(cfg.search || '').trim().toUpperCase();
    const targets = q
      ? cfg.options.filter(o => o.label.toUpperCase().includes(q) || o.key.toUpperCase().includes(q))
      : cfg.options;
    targets.forEach(o => cfg.selected.add(o.key));
    updateDsdMultiLabel(filterKey);
    renderDsdMultiOptions(filterKey);
    if (dsdHasInquired) window.applyDepStockDailyFilters();
  };

  window.clearDsdMulti = function (filterKey) {
    const cfg = DSD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.selected.clear();
    cfg.search = '';
    const srch = document.getElementById(`${cfg.id}_search`);
    if (srch) srch.value = '';
    updateDsdMultiLabel(filterKey);
    renderDsdMultiOptions(filterKey);
    if (dsdHasInquired) window.applyDepStockDailyFilters();
  };

  document.addEventListener('click', () => {
    window.closeAllDsdMultiDropdowns();
  });

  function matchMulti(filterKey, rawVal, caseInsensitive = false) {
    const cfg = DSD_MULTI_FILTERS[filterKey];
    const valStr = String(rawVal ?? '').trim();
    if (cfg.selected.size > 0) {
      if (caseInsensitive) {
        const up = normKey(valStr);
        return [...cfg.selected].some(s => normKey(s) === up);
      }
      return cfg.selected.has(valStr);
    }
    const q = String(cfg.search || '').trim().toUpperCase();
    if (q) return valStr.toUpperCase().includes(q);
    return true;
  }

  // =========================================================================
  // KUNCI FULL READ-ONLY UNTUK WEEK YANG SUDAH LEWAT (< WEEK BERJALAN)
  // =========================================================================
  function applyDsdPrevWeekLock(isLocked) {
    dsdIsPrevWeekLocked = Boolean(isLocked);

    const fieldConfigs = [
      { id: 'dsdM_date', lblId: 'dsdLbl_date', base: 'w-full px-2 py-1 rounded-xs font-semibold ', normalTxt: 'Date', lockedTxt: 'Date (Locked)', isSelect: false },
      { id: 'dsdM_week', lblId: 'dsdLbl_week', base: 'w-full px-2 py-1 rounded-xs font-bold ', normalTxt: 'Week <span class="text-rose-600">*</span>', lockedTxt: 'Week (Locked)', isSelect: false },
      { id: 'dsdM_amo', lblId: 'dsdLbl_amo', base: 'w-full px-2 py-1 rounded-xs font-semibold ', normalTxt: 'Amo', lockedTxt: 'Amo (Locked)', isSelect: false },
      { id: 'dsdM_wh', lblId: 'dsdLbl_wh', base: 'w-full px-2 py-1 rounded-xs font-bold ', normalTxt: 'Wh <span class="text-rose-600">*</span>', lockedTxt: 'Wh (Locked)', isSelect: true },
      { id: 'dsdM_region', lblId: 'dsdLbl_region', base: 'w-full px-2 py-1 rounded-xs font-bold ', normalTxt: 'Region <span class="text-rose-600">*</span>', lockedTxt: 'Region (Locked)', isSelect: true },
      { id: 'dsdM_program_name', lblId: 'dsdLbl_program_name', base: 'w-full px-2 py-1 rounded-xs font-semibold ', normalTxt: 'Program Name <span class="text-rose-600">*</span>', lockedTxt: 'Program Name (Locked)', isSelect: true },
      { id: 'dsdM_gimmick_name', lblId: 'dsdLbl_gimmick_name', base: 'w-full px-2 py-1 rounded-xs font-semibold ', normalTxt: 'Gimmick Name <span class="text-rose-600">*</span>', lockedTxt: 'Gimmick Name (Locked)', isSelect: true },
      { id: 'dsdM_request', lblId: 'dsdLbl_request', base: 'w-full px-2 py-1 rounded-xs font-extrabold ', normalTxt: 'Request <span class="text-rose-600">*</span>', lockedTxt: 'Request (Locked)', isSelect: false },
      { id: 'dsdM_return_qty', lblId: 'dsdLbl_return_qty', base: 'w-full px-2 py-1 rounded-xs font-extrabold ', normalTxt: 'Return (Manual)', lockedTxt: 'Return (Locked)', isSelect: false }
    ];

    for (const cfg of fieldConfigs) {
      const el = document.getElementById(cfg.id);
      const lbl = document.getElementById(cfg.lblId);

      if (el) {
        if (!cfg.isSelect) el.readOnly = dsdIsPrevWeekLocked;
        el.disabled = dsdIsPrevWeekLocked;
        el.className = cfg.base + (dsdIsPrevWeekLocked ? READONLY_INPUT_CLS : EDITABLE_INPUT_CLS);
      }
      if (lbl) {
        lbl.innerHTML = dsdIsPrevWeekLocked ? cfg.lockedTxt : cfg.normalTxt;
        lbl.className = 'block font-bold mb-0.5 ' + (dsdIsPrevWeekLocked ? 'text-slate-600' : 'text-emerald-800');
      }
    }

    const lockBanner = document.getElementById('dsdLockBanner');
    if (lockBanner) {
      if (dsdIsPrevWeekLocked) {
        const wkVal = document.getElementById('dsdM_week')?.value || '';
        lockBanner.classList.remove('hidden');
        lockBanner.innerHTML = `🔒 <b>Week ${esc(wkVal)} (Week Sudah Lewat):</b> Seluruh kolom dikunci otomatis (<b>read-only</b>) dan data tidak dapat diubah atau dihapus.`;
      } else {
        lockBanner.classList.add('hidden');
      }
    }

    const delBtn = document.getElementById('dsdDeleteBtn');
    if (delBtn) {
      const showDel = Boolean(dsdEditingId) && !dsdIsPrevWeekLocked;
      delBtn.classList.toggle('hidden', !showDel);
      delBtn.disabled = !showDel;
    }

    const titleEl = document.getElementById('dsdModalTitle');
    if (titleEl && dsdEditingId) {
      titleEl.textContent = dsdIsPrevWeekLocked
        ? `🔒 View Dep. Stock Daily #${dsdEditingId} (Read-Only)`
        : `✏️ Edit Dep. Stock Daily #${dsdEditingId}`;
    }

    if (dsdIsPrevWeekLocked) setDsdSaveEnabled(false);
  }

  function ensureSelectHasValue(sel, value) {
    if (!sel || !value) return;
    const target = normKey(value);
    const exists = Array.from(sel.options).some(opt => normKey(opt.value) === target);
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      sel.appendChild(opt);
    }
    const matchedOpt = Array.from(sel.options).find(opt => normKey(opt.value) === target);
    if (matchedOpt) sel.value = matchedOpt.value;
  }

  // =========================================================================
  // PROGRESS BAR LOADING OVERLAY
  // =========================================================================
  function stopDsdProgressTimer() {
    if (dsdProgressTimer) {
      clearInterval(dsdProgressTimer);
      dsdProgressTimer = null;
    }
  }

  function dswStepText(pct) {
    return pct >= 75 ? 'Menyusun tabel...' : 'Sinkronisasi qmaps-server...';
  }

  function setDsdOverlayState(show, message = 'Memuat Dep. Stock Daily...', pct = null, subMessage = '') {
    const ov = document.getElementById('dsdLoadingOverlay');
    if (!ov) return;

    const titleEl = document.getElementById('dsdLoadingTitle');
    const subEl = document.getElementById('dsdLoadingSub');
    const stepEl = document.getElementById('dsdLoadingStep');
    const pctEl = document.getElementById('dsdLoadingPct');
    const barEl = document.getElementById('dsdLoadingBar');

    if (!show) {
      stopDsdProgressTimer();
      dsdCurrentPct = 0;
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
      dsdCurrentPct = Math.max(0, Math.min(100, Math.round(Number(pct))));
      if (barEl) barEl.style.width = `${dsdCurrentPct}%`;
      if (pctEl) pctEl.textContent = `${dsdCurrentPct}%`;
      if (stepEl) stepEl.textContent = dsdCurrentPct >= 100 ? 'Selesai!' : dswStepText(dsdCurrentPct);
    }
  }

  function animateDsdProgressTo(maxPct = 88) {
    stopDsdProgressTimer();
    dsdProgressTimer = setInterval(() => {
      if (dsdCurrentPct >= maxPct) return;
      const step = dsdCurrentPct < 45 ? 4 : (dsdCurrentPct < 70 ? 2 : 1);
      dsdCurrentPct = Math.min(maxPct, dsdCurrentPct + step);
      const pctEl = document.getElementById('dsdLoadingPct');
      const barEl = document.getElementById('dsdLoadingBar');
      const stepEl = document.getElementById('dsdLoadingStep');
      if (barEl) barEl.style.width = `${dsdCurrentPct}%`;
      if (pctEl) pctEl.textContent = `${dsdCurrentPct}%`;
      if (stepEl && dsdCurrentPct < 100) stepEl.textContent = dswStepText(dsdCurrentPct);
    }, 180);
  }

  function blankAndShowDsdLoading(message = 'Memuat data terbaru Dep. Stock Daily...', subMessage = 'Mohon tunggu, jangan tutup halaman ini...') {
    setDsdEmptyStateVisible(false);
    const tbody = document.getElementById('dsdTableBody');
    if (tbody) tbody.innerHTML = '';
    const cnt = document.getElementById('dsdCountLabel');
    if (cnt) cnt.textContent = '(loading...)';
    setDsdOverlayState(true, message, 8, subMessage);
    animateDsdProgressTo(85);
  }

  // =========================================================================
  // LOGIKA CASCADING SINGLE MODAL
  // =========================================================================
  function getAvailableWeeklyFor(whVal, wkVal) {
    const wh = normKey(whVal);
    const wk = String(Number(String(wkVal || '').trim()) || '');
    return dsdWeeklyRows.filter(w => {
      const wWh = normKey(w.wh);
      const wWk = String(Number(String(w.week || '').trim()) || '');
      const statusOk = normKey(w.status) === 'AVAILABLE' || ((Number(w.stock_opname) || 0) + (Number(w.weekly_remaining) || 0)) > 0;
      if (!statusOk) return false;
      if (wh && wWh !== wh) return false;
      if (wk && wWk !== wk) return false;
      return true;
    });
  }

  function getMaxAvailFromWeekly(w) {
    const weeklyRem = Number(w.weekly_remaining) || 0;
    const stockOpname = Number(w.stock_opname) || 0;
    return weeklyRem > 0 ? weeklyRem : Math.max(0, stockOpname);
  }

  window.onDsdWhChange = function (preserveRegion = false) {
    const whVal = normKey(document.getElementById('dsdM_wh')?.value);
    const regSel = document.getElementById('dsdM_region');
    if (!regSel) return;

    const prevReg = preserveRegion ? normKey(regSel.value) : '';
    const regionsInWh = Array.from(
      new Set(
        dsdOrgUsers
          .filter(u => !whVal || normKey(u.wh) === whVal)
          .map(u => String(u.region || '').trim().toUpperCase())
          .filter(Boolean)
      )
    ).sort();

    if (prevReg && !regionsInWh.includes(prevReg)) regionsInWh.unshift(prevReg);

    regSel.innerHTML = `<option value="">-- Pilih Region --</option>` +
      regionsInWh.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');

    regSel.value = (prevReg && regionsInWh.includes(prevReg)) ? prevReg : '';
    window.onDsdRegionChange();
    window.onDsdWeekOrWhRefreshPrograms(preserveRegion);
  };

  window.onDsdRegionChange = function () {
    const regVal = normKey(document.getElementById('dsdM_region')?.value);
    const whVal = normKey(document.getElementById('dsdM_wh')?.value);
    const srEl = document.getElementById('dsdM_sr_name');
    const leaderEl = document.getElementById('dsdM_leader_name');
    const amoEl = document.getElementById('dsdM_amo');

    if (!regVal) {
      if (srEl) srEl.value = '';
      if (leaderEl) leaderEl.value = '';
      window.validateDsdModalState();
      return;
    }

    const user = dsdOrgUsers.find(u =>
      normKey(u.region) === regVal && (!whVal || normKey(u.wh) === whVal)
    ) || dsdOrgUsers.find(u => normKey(u.region) === regVal);

    if (user) {
      if (srEl) srEl.value = user.name_sr || user.name || '';
      if (leaderEl) leaderEl.value = user.leader || '';
      if (amoEl && !amoEl.value && user.amo) amoEl.value = user.amo;
    } else {
      if (srEl) srEl.value = '';
      if (leaderEl) leaderEl.value = '';
    }

    window.validateDsdModalState();
  };

  window.onDsdWeekOrWhRefreshPrograms = function (preserveSelection = false) {
    const wkVal = Number(document.getElementById('dsdM_week')?.value || 0);
    const currentWeek = getCurrentWeekNumber();

    if (dsdEditingId && wkVal > 0 && wkVal < currentWeek) applyDsdPrevWeekLock(true);
    else if (dsdEditingId && wkVal >= currentWeek) applyDsdPrevWeekLock(false);

    const progSel = document.getElementById('dsdM_program_name');
    if (!progSel) return;

    const prevProg = preserveSelection ? String(progSel.value || '').trim() : '';
    const availRows = getAvailableWeeklyFor(
      document.getElementById('dsdM_wh')?.value,
      document.getElementById('dsdM_week')?.value
    );

    const uniqueProgs = Array.from(
      new Set(availRows.map(w => String(w.program_name || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    if (prevProg && !uniqueProgs.some(p => normKey(p) === normKey(prevProg))) uniqueProgs.unshift(prevProg);

    progSel.innerHTML = `<option value="">-- Pilih Program (Available) --</option>` +
      uniqueProgs.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');

    if (prevProg) ensureSelectHasValue(progSel, prevProg);
    else progSel.value = '';

    window.onDsdProgramChange(preserveSelection);
  };

  window.onDsdProgramChange = function (preserveSelection = false) {
    const progVal = normKey(document.getElementById('dsdM_program_name')?.value);
    const gimSel = document.getElementById('dsdM_gimmick_name');
    if (!gimSel) return;

    const prevGim = preserveSelection ? String(gimSel.value || '').trim() : '';
    const availRows = getAvailableWeeklyFor(
      document.getElementById('dsdM_wh')?.value,
      document.getElementById('dsdM_week')?.value
    ).filter(w => !progVal || normKey(w.program_name) === progVal);

    const uniqueGims = Array.from(
      new Set(availRows.map(w => String(w.gimmick_name || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    if (prevGim && !uniqueGims.some(g => normKey(g) === normKey(prevGim))) uniqueGims.unshift(prevGim);

    gimSel.innerHTML = `<option value="">-- Pilih Gimmick (Available) --</option>` +
      uniqueGims.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');

    if (prevGim) ensureSelectHasValue(gimSel, prevGim);
    else gimSel.value = '';

    window.onDsdGimmickChange();
  };

  window.onDsdGimmickChange = function () {
    const wh = normKey(document.getElementById('dsdM_wh')?.value);
    const wk = String(Number(String(document.getElementById('dsdM_week')?.value || '').trim()) || '');
    const prog = normKey(document.getElementById('dsdM_program_name')?.value);
    const gim = normKey(document.getElementById('dsdM_gimmick_name')?.value);
    const hintEl = document.getElementById('dsdM_reqHint');
    const reqInput = document.getElementById('dsdM_request');
    const banner = document.getElementById('dsdWeeklyBanner');

    dsdActiveWeeklyLimit = null;

    if (dsdIsPrevWeekLocked) {
      if (reqInput) reqInput.removeAttribute('max');
      if (banner) banner.classList.add('hidden');
      if (hintEl) hintEl.textContent = '';
      window.recalcDsdModal();
      window.validateDsdModalState();
      return;
    }

    if (wh && wk && prog && gim) {
      const match = dsdWeeklyRows.find(w =>
        normKey(w.wh) === wh &&
        String(Number(String(w.week || '').trim()) || '') === wk &&
        normKey(w.program_name) === prog &&
        normKey(w.gimmick_name) === gim
      );

      if (match) {
        const weeklyRem = Number(match.weekly_remaining) || 0;
        const stockOpname = Number(match.stock_opname) || 0;
        const maxAvail = getMaxAvailFromWeekly(match);
        dsdActiveWeeklyLimit = maxAvail;

        if (reqInput) reqInput.max = String(maxAvail);
        if (banner) {
          banner.classList.remove('hidden');
          banner.innerHTML = `📌 Referensi Dep. Stock Weekly W${wk}: <b>Weekly Remaining: ${fmtNum(weeklyRem)}</b> | Stock Opname: <b>${fmtNum(stockOpname)}</b> | Maks. Request: <b>${fmtNum(maxAvail)}</b>`;
        }
        if (hintEl) {
          hintEl.textContent = `Maks: ${fmtNum(maxAvail)} (sesuai stok Available)`;
          hintEl.className = 'text-[10px] font-semibold text-emerald-700 mt-0.5';
        }
      } else {
        if (reqInput) reqInput.removeAttribute('max');
        if (banner) banner.classList.add('hidden');
        if (hintEl) hintEl.textContent = '';
      }
    } else {
      if (reqInput) reqInput.removeAttribute('max');
      if (banner) banner.classList.add('hidden');
      if (hintEl) hintEl.textContent = '';
    }

    window.recalcDsdModal();
    window.validateDsdModalState();
  };

  window.recalcDsdModal = function () {
    const req = Number(document.getElementById('dsdM_request')?.value || 0);
    const real = Number(document.getElementById('dsdM_realization')?.value || 0);
    const ret = Number(document.getElementById('dsdM_return_qty')?.value || 0);
    const rem = req - real - ret;
    const gap = req - (real + rem + ret);
    const status = gap === 0 ? 'Balance' : 'Unbalance';

    const remEl = document.getElementById('dsdM_remaining');
    const gapEl = document.getElementById('dsdM_gap');
    const stEl = document.getElementById('dsdM_statusBadge');

    if (remEl) remEl.value = rem;
    if (gapEl) gapEl.value = gap;
    if (stEl) stEl.innerHTML = badgeHtml(status, 'status');
  };

  function getDsdFormSnapshot() {
    const snap = {};
    EDITABLE_IDS.forEach(id => {
      const el = document.getElementById(id);
      snap[id] = el ? String(el.value ?? '').trim() : '';
    });
    return JSON.stringify(snap);
  }

  function setDsdSaveEnabled(enabled) {
    const btn = document.getElementById('dsdSaveBtn');
    if (!btn) return;
    btn.disabled = !enabled;
    btn.className = enabled
      ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors'
      : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors';
  }

  function setDsdBulkSaveEnabled(enabled, count = 0) {
    const btn = document.getElementById('dsdBulkSaveBtn');
    if (!btn) return;
    btn.disabled = !enabled;
    btn.textContent = count > 0 ? `💾 Save (${count})` : '💾 Save';
    btn.className = enabled
      ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors'
      : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors';
  }

  window.validateDsdModalState = function () {
    if (dsdIsPrevWeekLocked) {
      setDsdSaveEnabled(false);
      return false;
    }

    const wh = String(document.getElementById('dsdM_wh')?.value || '').trim();
    const wk = String(document.getElementById('dsdM_week')?.value || '').trim();
    const reg = String(document.getElementById('dsdM_region')?.value || '').trim();
    const prog = String(document.getElementById('dsdM_program_name')?.value || '').trim();
    const gim = String(document.getElementById('dsdM_gimmick_name')?.value || '').trim();
    const reqRaw = String(document.getElementById('dsdM_request')?.value ?? '').trim();
    const reqVal = Number(reqRaw || 0);

    const requiredOk = Boolean(wh && wk && Number(wk) > 0 && reg && prog && gim && reqRaw !== '' && reqVal >= 0);
    const isDirty = dsdInitialSnapshot !== '' && getDsdFormSnapshot() !== dsdInitialSnapshot;

    const warnEl = document.getElementById('dsdValidationWarning');
    const hintEl = document.getElementById('dsdM_reqHint');
    let hasError = false;
    let warnMsg = '';

    const targetKey = makeUniqueKey(reg, wk, prog, gim);
    const duplicate = requiredOk && dsdRows.find(r =>
      makeUniqueKey(r.region, r.week, r.program_name, r.gimmick_name) === targetKey &&
      Number(r.id) !== Number(dsdEditingId || -1)
    );
    if (duplicate) {
      hasError = true;
      warnMsg = `⚠️ Duplikat: Region ${reg} | Week ${wk} | ${prog} | ${gim} sudah ada (baris #${duplicate.id}).`;
    }

    if (dsdActiveWeeklyLimit !== null && reqVal > dsdActiveWeeklyLimit) {
      hasError = true;
      warnMsg = `⚠️ Request (${fmtNum(reqVal)}) tidak boleh melebihi batas stok tersedia (${fmtNum(dsdActiveWeeklyLimit)}) di Dep. Stock Weekly!`;
      if (hintEl) {
        hintEl.textContent = `Melebihi batas! Maks: ${fmtNum(dsdActiveWeeklyLimit)}`;
        hintEl.className = 'text-[10px] font-bold text-rose-600 mt-0.5';
      }
    } else if (dsdActiveWeeklyLimit !== null && hintEl) {
      hintEl.textContent = `Maks: ${fmtNum(dsdActiveWeeklyLimit)} (sesuai stok Available)`;
      hintEl.className = 'text-[10px] font-semibold text-emerald-700 mt-0.5';
    }

    if (warnEl) {
      if (hasError) {
        warnEl.classList.remove('hidden');
        warnEl.textContent = warnMsg;
      } else {
        warnEl.classList.add('hidden');
        warnEl.textContent = '';
      }
    }

    const canSave = requiredOk && isDirty && !hasError;
    setDsdSaveEnabled(canSave);
    return canSave;
  };

  // =========================================================================
  // UI SECTION, FILTER BAR BARU, BULK ADD MODAL & SUMMARIZE MODAL
  // =========================================================================
  function injectSection() {
    if (document.getElementById('tab-dep-stock-daily')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    const sec = document.createElement('section');
    sec.id = 'tab-dep-stock-daily';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <!-- Header Toolbar: Inquiry, Summarize, Excel, Pdf, Close -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📦 Dep. Stock Daily (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadDepStockDailyData(true)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span>Inquiry</span>
          </button>
          <button type="button" onclick="openDsdSummarizeModal()"
            class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors">
            <span class="font-extrabold text-[11px] leading-none">Σ</span>
            <span>Summarize</span>
          </button>
          <button type="button" onclick="exportDepStockDailyExcel()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="printDepStockDailyPdf()"
            class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Pdf
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Bar (Putih Bersih, Urutan: Baris 1 = Amo | Region | Program | Week | Start Date, Baris 2 = Wh | Leader | Gimmick | Month/Year | End Date) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-1.5 text-[10px] shrink-0">
        <!-- Baris 1 -->
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Amo</label>${buildMultiSelectHtml('amo')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Region</label>${buildMultiSelectHtml('region')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Program</label>${buildMultiSelectHtml('program')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Week</label>${buildMultiSelectHtml('week')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Start Date</label><input id="dsdF_startDate" type="date" onchange="if(dsdHasInquired) applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800" /></div>

        <!-- Baris 2 -->
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Wh</label>${buildMultiSelectHtml('wh')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Leader</label>${buildMultiSelectHtml('leader')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Gimmick</label>${buildMultiSelectHtml('gimmick')}</div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Month/Year</label>${buildMultiSelectHtml('monthYear')}</div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">End Date</label><input id="dsdF_endDate" type="date" onchange="if(dsdHasInquired) applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800" /></div>
      </div>

      <!-- Bar Info + Tombol + Add Stock (gaya Excel) tepat di atas kolom Status (tanpa badge KPI) -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Daily</span>
          <span id="dsdCountLabel" class="font-semibold text-slate-600">(0 rows)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk View / Edit / Delete</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <button type="button" onclick="openDsdBulkAddModal()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs shrink-0">
            + Add Stock
          </button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <!-- Empty State Awal (Tunggu Inquiry) -->
        <div id="dsdEmptyState" class="flex w-full h-full items-center justify-center px-4 text-center">
          <div class="max-w-md space-y-2">
            <div class="text-[14px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</div>
            <p class="text-[11.5px] text-slate-500 leading-relaxed">
              Silakan tentukan <b>Start Date</b> / <b>End Date</b> atau <b>Month/Year</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel Dep. Stock Daily dari <b>qmaps-server</b>.
            </p>
          </div>
        </div>

        <div id="dsdLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/92 backdrop-blur-[2px] flex-col items-center justify-center gap-3 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <div class="text-center space-y-0.5">
            <div id="dsdLoadingTitle" class="text-[12px] font-extrabold text-[#1E3A5F]">Memuat Dep. Stock Daily...</div>
            <div id="dsdLoadingSub" class="text-[10px] font-semibold text-slate-500">Mohon tunggu, sistem sedang memproses...</div>
          </div>
          <div class="w-72 max-w-full space-y-1.5">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="dsdLoadingStep" class="text-slate-600">Sinkronisasi qmaps-server...</span>
              <span id="dsdLoadingPct" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300 shadow-inner">
              <div id="dsdLoadingBar" class="h-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#10B981] transition-all duration-300 ease-out" style="width:0%;"></div>
            </div>
          </div>
        </div>

        <div id="dsdScrollContainer" class="hidden w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[9.5px]">
            <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
              <tr>
                <th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">No</th>
                ${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}
              </tr>
            </thead>
            <tbody id="dsdTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
          </table>
        </div>
      </div>

      <!-- Modal Bulk Add Stock (Pilih Wh & Region -> Centang Item Available -> Isi Request / Return) -->
      <div id="dsdBulkModal" onclick="closeDsdBulkAddModal()" class="hidden fixed inset-0 z-[1410] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-5xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between shrink-0">
            <span class="text-[12px] font-extrabold">+ Add Stock — Bulk Checklist (Request / Return)</span>
            <button type="button" onclick="closeDsdBulkAddModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="px-3.5 py-2.5 bg-[#EDF2F7] border-b border-slate-300 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-[10.5px] shrink-0">
            <div>
              <label class="block font-bold text-emerald-800 mb-0.5">Date</label>
              <input id="dsdB_date" type="date" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" />
            </div>
            <div>
              <label class="block font-bold text-emerald-800 mb-0.5">Week <span class="text-rose-600">*</span></label>
              <input id="dsdB_week" type="number" min="1" oninput="refreshDsdBulkTable()" onchange="refreshDsdBulkTable()" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold text-center" />
            </div>
            <div>
              <label class="block font-bold text-emerald-800 mb-0.5">Wh <span class="text-rose-600">*</span></label>
              <select id="dsdB_wh" onchange="onDsdBulkWhChange()" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Wh --</option></select>
            </div>
            <div>
              <label class="block font-bold text-emerald-800 mb-0.5">Region <span class="text-rose-600">*</span></label>
              <select id="dsdB_region" onchange="onDsdBulkRegionChange()" class="w-full px-1.5 py-0.5 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Region --</option></select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-0.5">Sr Name (Auto)</label>
              <input id="dsdB_sr_name" type="text" readonly class="w-full px-1.5 py-0.5 ${READONLY_INPUT_CLS} rounded-xs font-semibold" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-0.5">Leader (Auto)</label>
              <input id="dsdB_leader_name" type="text" readonly class="w-full px-1.5 py-0.5 ${READONLY_INPUT_CLS} rounded-xs font-semibold" />
            </div>
          </div>
          <div class="px-3.5 py-1.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] shrink-0">
            <span id="dsdB_info" class="font-semibold text-slate-600">Pilih <b>Wh</b> dan <b>Region</b> untuk menampilkan daftar stok <b>Available</b> dari Dep. Stock Weekly.</span>
            <button type="button" onclick="switchDsdBulkToManualAdd()" class="px-2.5 py-0.5 bg-white hover:bg-slate-100 text-[#2B547E] border border-slate-300 rounded-xs font-bold cursor-pointer">
              + Input Manual 1 Item
            </button>
          </div>
          <div class="p-3 bg-[#F8FAFC] flex-1 overflow-auto">
            <div class="border border-slate-300 rounded-xs bg-white overflow-x-auto">
              <table class="w-full border-collapse text-[10px]">
                <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
                  <tr>
                    <th class="w-9 px-2 py-1.5 text-center border-r border-slate-300">
                      <input id="dsdB_checkAll" type="checkbox" onchange="toggleDsdBulkCheckAll(this.checked)" class="cursor-pointer" title="Centang / Batal semua" />
                    </th>
                    <th class="w-9 px-1.5 py-1.5 text-center border-r border-slate-300">No</th>
                    <th class="px-2 py-1.5 text-left border-r border-slate-300">Program Name</th>
                    <th class="px-2 py-1.5 text-left border-r border-slate-300">Gimmick Name</th>
                    <th class="px-2 py-1.5 text-right border-r border-slate-300">Weekly Rem.</th>
                    <th class="px-2 py-1.5 text-right border-r border-slate-300">Stock Opname</th>
                    <th class="px-2 py-1.5 text-right border-r border-slate-300">Maks. Req</th>
                    <th class="w-28 px-2 py-1.5 text-right border-r border-slate-300">Request <span class="text-rose-600">*</span></th>
                    <th class="w-24 px-2 py-1.5 text-right">Return</th>
                  </tr>
                </thead>
                <tbody id="dsdBulkTableBody" class="divide-y divide-slate-200 text-slate-700">
                  <tr><td colspan="9" class="py-8 text-center text-slate-400">Silakan pilih <b>Wh</b> dan <b>Region</b> di atas terlebih dahulu.</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span id="dsdBulkSummary" class="text-[10.5px] font-semibold text-slate-600">Pilih Wh &amp; Region lalu centang minimal 1 baris.</span>
            <div class="flex items-center gap-2">
              <button type="button" onclick="closeDsdBulkAddModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="dsdBulkSaveBtn" disabled onclick="saveDsdBulkSelection()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal Edit / Manual Single Dep. Stock Daily -->
      <div id="dsdModal" onclick="closeDsdModal()" class="hidden fixed inset-0 z-[1420] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between">
            <span id="dsdModalTitle" class="text-[12px] font-extrabold">+ Add Stock</span>
            <button type="button" onclick="closeDsdModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="p-3.5 bg-[#F8FAFC] space-y-2.5 max-h-[75vh] overflow-y-auto text-[11px]">
            <div id="dsdLockBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-amber-50 border border-amber-300 text-amber-900 font-semibold text-[10px]"></div>
            <div id="dsdWeeklyBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-900 font-semibold text-[10px]"></div>
            <div id="dsdValidationWarning" class="hidden px-2.5 py-1.5 rounded-xs bg-rose-50 border border-rose-300 text-rose-700 font-bold text-[10px]"></div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label id="dsdLbl_date" class="block font-bold text-emerald-800 mb-0.5">Date</label><input id="dsdM_date" type="date" oninput="validateDsdModalState()" onchange="validateDsdModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" /></div>
              <div><label id="dsdLbl_week" class="block font-bold text-emerald-800 mb-0.5">Week <span class="text-rose-600">*</span></label><input id="dsdM_week" type="number" min="1" oninput="onDsdWeekOrWhRefreshPrograms(true)" onchange="onDsdWeekOrWhRefreshPrograms(true)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold" /></div>
              <div><label id="dsdLbl_amo" class="block font-bold text-emerald-800 mb-0.5">Amo</label><input id="dsdM_amo" type="text" oninput="validateDsdModalState()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold" /></div>
              <div><label id="dsdLbl_wh" class="block font-bold text-emerald-800 mb-0.5">Wh <span class="text-rose-600">*</span></label><select id="dsdM_wh" onchange="onDsdWhChange(false)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Wh --</option></select></div>
              <div><label id="dsdLbl_region" class="block font-bold text-emerald-800 mb-0.5">Region <span class="text-rose-600">*</span></label><select id="dsdM_region" onchange="onDsdRegionChange()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-bold"><option value="">-- Pilih Region --</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Sr Name (Auto User Mgmt)</label><input id="dsdM_sr_name" type="text" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs font-semibold" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Leader Name (Auto User Mgmt)</label><input id="dsdM_leader_name" type="text" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs font-semibold" /></div>
              <div><label id="dsdLbl_program_name" class="block font-bold text-emerald-800 mb-0.5">Program Name <span class="text-rose-600">*</span></label><select id="dsdM_program_name" onchange="onDsdProgramChange(false)" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"><option value="">-- Pilih Program (Available) --</option></select></div>
              <div><label id="dsdLbl_gimmick_name" class="block font-bold text-emerald-800 mb-0.5">Gimmick Name <span class="text-rose-600">*</span></label><select id="dsdM_gimmick_name" onchange="onDsdGimmickChange()" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-semibold"><option value="">-- Pilih Gimmick (Available) --</option></select></div>
              <div>
                <label id="dsdLbl_request" class="block font-bold text-emerald-800 mb-0.5">Request <span class="text-rose-600">*</span></label>
                <input id="dsdM_request" type="number" min="0" step="any" oninput="recalcDsdModal(); validateDsdModalState();" onchange="recalcDsdModal(); validateDsdModalState();" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold" />
                <div id="dsdM_reqHint" class="text-[10px] font-semibold text-emerald-700 mt-0.5"></div>
              </div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Realization (Auto)</label><input id="dsdM_realization" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div><label id="dsdLbl_return_qty" class="block font-bold text-emerald-800 mb-0.5">Return (Manual)</label><input id="dsdM_return_qty" type="number" min="0" step="any" oninput="recalcDsdModal(); validateDsdModalState();" onchange="recalcDsdModal(); validateDsdModalState();" class="w-full px-2 py-1 ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Remaining (Auto)</label><input id="dsdM_remaining" type="number" readonly class="w-full px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" /></div>
              <div>
                <label class="block font-bold text-slate-600 mb-0.5">Gap (Auto) / Status</label>
                <div class="flex items-center gap-2">
                  <input id="dsdM_gap" type="number" readonly class="w-28 px-2 py-1 ${READONLY_INPUT_CLS} rounded-xs" />
                  <span id="dsdM_statusBadge">${badgeHtml('Balance', 'status')}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2.5 text-[10px] font-semibold text-slate-600">
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-500"></span>Dapat diedit</span>
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-400"></span>Otomatis / Locked</span>
              <span><span class="text-rose-600 font-bold">*</span> Wajib diisi &amp; ada perubahan</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" id="dsdDeleteBtn" onclick="deleteDsdRow()" class="hidden px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors">🗑️ Delete</button>
              <button type="button" onclick="closeDsdModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="dsdSaveBtn" disabled onclick="saveDsdForm()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal Summarize FULLSCREEN Dep. Stock Daily (By WH, By Leader, By Region) -->
      <div id="dsdSummarizeModal" class="hidden fixed inset-0 z-[1430] bg-white overflow-hidden flex-col w-screen h-screen">
        <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-[12.5px] font-extrabold">Σ Dep. Stock Daily — Summarize (qmaps-server)</span>
            <span id="dsdSumMetaLabel" class="text-[10px] font-semibold text-sky-200"></span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="exportDsdSummarizeExcel()"
              class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">
              Excel
            </button>
            <button type="button" onclick="closeDsdSummarizeModal()"
              class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">
              Close
            </button>
          </div>
        </div>

        <div class="px-3 py-2 bg-[#EDF2F7] border-b border-slate-300 flex flex-wrap items-center gap-3 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Month/Year</label>
            <select id="dsdSum_ym" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[110px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Wh</label>
            <select id="dsdSum_wh" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Leader</label>
            <select id="dsdSum_leader" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[125px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Region</label>
            <select id="dsdSum_region" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[90px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Program</label>
            <select id="dsdSum_program" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[140px]"></select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="font-bold text-slate-700">Status</label>
            <select id="dsdSum_status" onchange="renderDsdSummarizeMatrix()" class="px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 min-w-[105px]">
              <option value="ALL">ALL</option>
              <option value="BALANCE">BALANCE</option>
              <option value="UNBALANCE">UNBALANCE</option>
            </select>
          </div>
        </div>

        <div class="relative flex-1 min-h-0 bg-[#F8FAFC]">
          <div id="dsdSumLoading" class="hidden absolute inset-0 z-30 bg-white/90 items-center justify-center gap-2">
            <div class="w-7 h-7 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
            <span class="text-[11px] font-bold text-[#1E3A5F]">Menyusun Summarize dari qmaps-server...</span>
          </div>
          <div id="dsdSummarizeWrap" class="w-full h-full overflow-x-scroll overflow-y-scroll p-2 space-y-5"></div>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // BULK ADD STOCK MODAL (PILIH WH & REGION -> CENTANG -> REQUEST / RETURN)
  // =========================================================================
  async function refreshDsdReferences() {
    try {
      const [oResp, wResp] = await Promise.all([
        fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      if (oResp.ok) {
        const oJson = await oResp.json();
        if (Array.isArray(oJson.users)) dsdOrgUsers = oJson.users;
      }
      if (wResp.ok) {
        const wJson = await wResp.json();
        if (Array.isArray(wJson.rows)) dsdWeeklyRows = wJson.rows;
      }
    } catch (_) {}
  }

  window.openDsdBulkAddModal = async function () {
    const dtEl = document.getElementById('dsdB_date');
    const wkEl = document.getElementById('dsdB_week');
    const srEl = document.getElementById('dsdB_sr_name');
    const ldEl = document.getElementById('dsdB_leader_name');
    if (dtEl) dtEl.value = new Date().toISOString().slice(0, 10);
    if (wkEl) wkEl.value = getCurrentWeekNumber();
    if (srEl) srEl.value = '';
    if (ldEl) ldEl.value = '';

    const tbody = document.getElementById('dsdBulkTableBody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="py-8 text-center text-slate-400">Menyinkronkan referensi User Management &amp; Dep. Stock Weekly...</td></tr>`;

    const m = document.getElementById('dsdBulkModal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }

    await refreshDsdReferences();

    const whList = getUniqueProperWhList([
      ...dsdOrgUsers.map(u => u.wh),
      ...dsdWeeklyRows.map(w => w.wh)
    ]);

    const whSel = document.getElementById('dsdB_wh');
    if (whSel) {
      whSel.innerHTML = `<option value="">-- Pilih Wh --</option>` +
        whList.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
      whSel.value = '';
    }

    const regSel = document.getElementById('dsdB_region');
    if (regSel) {
      regSel.innerHTML = `<option value="">-- Pilih Region --</option>`;
      regSel.value = '';
    }

    dsdBulkCandidates = [];
    window.refreshDsdBulkTable();
  };

  window.closeDsdBulkAddModal = function () {
    const m = document.getElementById('dsdBulkModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.switchDsdBulkToManualAdd = function () {
    window.closeDsdBulkAddModal();
    window.openDsdModal(null);
  };

  window.onDsdBulkWhChange = function () {
    const whVal = normKey(document.getElementById('dsdB_wh')?.value);
    const regSel = document.getElementById('dsdB_region');
    const srEl = document.getElementById('dsdB_sr_name');
    const ldEl = document.getElementById('dsdB_leader_name');

    if (srEl) srEl.value = '';
    if (ldEl) ldEl.value = '';

    if (regSel) {
      const regionsInWh = Array.from(
        new Set(
          dsdOrgUsers
            .filter(u => !whVal || normKey(u.wh) === whVal)
            .map(u => String(u.region || '').trim().toUpperCase())
            .filter(Boolean)
        )
      ).sort();
      regSel.innerHTML = `<option value="">-- Pilih Region --</option>` +
        regionsInWh.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
      regSel.value = '';
    }

    window.refreshDsdBulkTable();
  };

  window.onDsdBulkRegionChange = function () {
    const whVal = normKey(document.getElementById('dsdB_wh')?.value);
    const regVal = normKey(document.getElementById('dsdB_region')?.value);
    const srEl = document.getElementById('dsdB_sr_name');
    const ldEl = document.getElementById('dsdB_leader_name');

    const user = regVal
      ? (dsdOrgUsers.find(u => normKey(u.region) === regVal && (!whVal || normKey(u.wh) === whVal)) ||
         dsdOrgUsers.find(u => normKey(u.region) === regVal))
      : null;

    if (srEl) srEl.value = user ? (user.name_sr || user.name || '') : '';
    if (ldEl) ldEl.value = user ? (user.leader || '') : '';

    window.refreshDsdBulkTable();
  };

  window.refreshDsdBulkTable = function () {
    const whVal = toProperWh(document.getElementById('dsdB_wh')?.value || '');
    const regVal = String(document.getElementById('dsdB_region')?.value || '').trim().toUpperCase();
    const wkVal = String(document.getElementById('dsdB_week')?.value || '').trim();
    const infoEl = document.getElementById('dsdB_info');
    const chkAll = document.getElementById('dsdB_checkAll');
    const tbody = document.getElementById('dsdBulkTableBody');

    if (chkAll) chkAll.checked = false;

    if (!whVal || !regVal || !wkVal || Number(wkVal) <= 0) {
      dsdBulkCandidates = [];
      if (infoEl) infoEl.innerHTML = `Pilih <b>Wh</b> dan <b>Region</b> untuk menampilkan daftar stok <b>Available</b> dari Dep. Stock Weekly.`;
      if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="py-8 text-center text-slate-400">Silakan pilih <b>Week</b>, <b>Wh</b>, dan <b>Region</b> di atas terlebih dahulu.</td></tr>`;
      window.updateDsdBulkSummary();
      return;
    }

    const existingKeys = new Set(
      dsdRows
        .filter(r => normKey(r.region) === normKey(regVal) && String(Number(String(r.week || '').trim()) || '') === String(Number(wkVal) || ''))
        .map(r => makeUniqueKey(r.region, r.week, r.program_name, r.gimmick_name))
    );

    const availRows = getAvailableWeeklyFor(whVal, wkVal);
    dsdBulkCandidates = [];

    for (const w of availRows) {
      const uKey = makeUniqueKey(regVal, wkVal, w.program_name, w.gimmick_name);
      if (existingKeys.has(uKey)) continue;

      const weeklyRem = Number(w.weekly_remaining) || 0;
      const stockOpname = Number(w.stock_opname) || 0;
      const maxAvail = getMaxAvailFromWeekly(w);

      dsdBulkCandidates.push({
        amo: String(w.amo || 'Banjarmasin').trim(),
        wh: whVal,
        program_name: String(w.program_name || '').trim(),
        gimmick_name: String(w.gimmick_name || '').trim(),
        weekly_remaining: weeklyRem,
        stock_opname: stockOpname,
        max_request: maxAvail,
        request: 0,
        return_qty: 0,
        checked: false
      });
    }

    dsdBulkCandidates.sort((a, b) => {
      const pCmp = a.program_name.localeCompare(b.program_name, 'id', { sensitivity: 'base' });
      return pCmp !== 0 ? pCmp : a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity: 'base' });
    });

    if (infoEl) {
      infoEl.innerHTML = `Wh: <b>${esc(whVal)}</b> | Region: <b>${esc(regVal)}</b> | Week: <b>${esc(wkVal)}</b> — ditemukan <b>${dsdBulkCandidates.length}</b> item <b>Available</b> yang belum diinput.`;
    }

    if (!tbody) return;
    if (!dsdBulkCandidates.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="py-8 text-center text-slate-500">Tidak ada item <b>Available</b> tersisa di Dep. Stock Weekly untuk <b>${esc(whVal)}</b> Week <b>${esc(wkVal)}</b> (atau semua sudah tercatat di Region <b>${esc(regVal)}</b>).</td></tr>`;
      window.updateDsdBulkSummary();
      return;
    }

    tbody.innerHTML = dsdBulkCandidates.map((item, idx) => `
      <tr class="${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/70">
        <td class="px-2 py-1 text-center border-r border-slate-200">
          <input type="checkbox" class="dsdB_rowChk cursor-pointer" data-idx="${idx}" onchange="onDsdBulkRowCheck(${idx}, this.checked)" />
        </td>
        <td class="px-1.5 py-1 text-center border-r border-slate-200 font-bold text-slate-500">${idx + 1}</td>
        <td class="px-2 py-1 border-r border-slate-200 font-semibold">${esc(item.program_name)}</td>
        <td class="px-2 py-1 border-r border-slate-200">${esc(item.gimmick_name)}</td>
        <td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-slate-600">${fmtNum(item.weekly_remaining)}</td>
        <td class="px-2 py-1 text-right border-r border-slate-200 font-semibold text-slate-600">${fmtNum(item.stock_opname)}</td>
        <td class="px-2 py-1 text-right border-r border-slate-200 font-extrabold text-emerald-700">${fmtNum(item.max_request)}</td>
        <td class="px-1.5 py-1 text-right border-r border-slate-200">
          <input type="number" min="0" max="${item.max_request}" step="any" value="0"
            oninput="onDsdBulkQtyChange(${idx}, 'request', this.value)"
            id="dsdB_req_${idx}"
            class="w-full px-1.5 py-0.5 text-right ${EDITABLE_INPUT_CLS} rounded-xs font-extrabold" />
        </td>
        <td class="px-1.5 py-1 text-right">
          <input type="number" min="0" step="any" value="0"
            oninput="onDsdBulkQtyChange(${idx}, 'return_qty', this.value)"
            class="w-full px-1.5 py-0.5 text-right ${EDITABLE_INPUT_CLS} rounded-xs font-bold" />
        </td>
      </tr>
    `).join('');

    window.updateDsdBulkSummary();
  };

  window.onDsdBulkRowCheck = function (idx, checked) {
    if (dsdBulkCandidates[idx]) dsdBulkCandidates[idx].checked = Boolean(checked);
    const allChecked = dsdBulkCandidates.length > 0 && dsdBulkCandidates.every(x => x.checked);
    const chkAll = document.getElementById('dsdB_checkAll');
    if (chkAll) chkAll.checked = allChecked;
    window.updateDsdBulkSummary();
  };

  window.toggleDsdBulkCheckAll = function (checked) {
    dsdBulkCandidates.forEach(item => { item.checked = Boolean(checked); });
    document.querySelectorAll('.dsdB_rowChk').forEach(el => { el.checked = Boolean(checked); });
    window.updateDsdBulkSummary();
  };

  window.onDsdBulkQtyChange = function (idx, field, rawVal) {
    const val = Number(rawVal) || 0;
    const item = dsdBulkCandidates[idx];
    if (!item) return;

    item[field] = val;
    if (!item.checked) {
      item.checked = true;
      const chk = document.querySelector(`.dsdB_rowChk[data-idx="${idx}"]`);
      if (chk) chk.checked = true;
    }

    if (field === 'request') {
      const inp = document.getElementById(`dsdB_req_${idx}`);
      if (inp) {
        const over = val > item.max_request;
        inp.classList.toggle('border-rose-600', over);
        inp.classList.toggle('bg-rose-50', over);
        inp.classList.toggle('text-rose-700', over);
      }
    }

    window.updateDsdBulkSummary();
  };

  window.updateDsdBulkSummary = function () {
    const selected = dsdBulkCandidates.filter(x => x.checked);
    const overItems = selected.filter(x => (Number(x.request) || 0) > x.max_request);
    const totalReq = selected.reduce((a, b) => a + (Number(b.request) || 0), 0);
    const totalRet = selected.reduce((a, b) => a + (Number(b.return_qty) || 0), 0);
    const sumEl = document.getElementById('dsdBulkSummary');

    if (overItems.length > 0) {
      if (sumEl) sumEl.innerHTML = `<span class="text-rose-600 font-bold">⚠️ ${overItems.length} item melebihi batas Maks. Request! Harap sesuaikan angka Request.</span>`;
      setDsdBulkSaveEnabled(false, selected.length);
      return;
    }

    if (selected.length > 0) {
      if (sumEl) sumEl.innerHTML = `Dipilih: <b>${selected.length}</b> item | Total Request: <b>${fmtNum(totalReq)}</b> | Total Return: <b>${fmtNum(totalRet)}</b>`;
      setDsdBulkSaveEnabled(true, selected.length);
    } else {
      if (sumEl) sumEl.textContent = 'Centang minimal 1 baris untuk mengaktifkan tombol Save.';
      setDsdBulkSaveEnabled(false, 0);
    }
  };

  window.saveDsdBulkSelection = async function () {
    const dt = String(document.getElementById('dsdB_date')?.value || new Date().toISOString().slice(0, 10)).trim();
    const wk = String(document.getElementById('dsdB_week')?.value || '').trim();
    const wh = toProperWh(document.getElementById('dsdB_wh')?.value || '');
    const reg = String(document.getElementById('dsdB_region')?.value || '').trim().toUpperCase();
    const srName = String(document.getElementById('dsdB_sr_name')?.value || '').trim();
    const leaderName = String(document.getElementById('dsdB_leader_name')?.value || '').trim();
    const selected = dsdBulkCandidates.filter(x => x.checked).map(x => ({ ...x }));

    if (!wh || !reg || !wk || selected.length === 0) return;
    if (selected.some(x => (Number(x.request) || 0) > x.max_request)) return;

    setDsdBulkSaveEnabled(false, 0);
    window.closeDsdBulkAddModal();
    blankAndShowDsdLoading(`Menyimpan ${selected.length} item & memuat data terbaru...`, 'Mengirim ke qmaps-server & menyinkronkan stok...');

    let saved = 0;
    let skipped = 0;
    const errors = [];

    try {
      for (const item of selected) {
        const idxNow = saved + skipped + 1;
        const pctNow = Math.round(10 + ((idxNow - 1) / selected.length) * 60);
        setDsdOverlayState(true, `Menyimpan ${idxNow} / ${selected.length} item...`, pctNow, 'Mengirim ke qmaps-server & menyinkronkan stok...');

        const payload = {
          date: dt,
          week: wk,
          amo: item.amo || 'Banjarmasin',
          wh,
          region: reg,
          sr_name: srName,
          leader_name: leaderName,
          program_name: item.program_name,
          gimmick_name: item.gimmick_name,
          request: Number(item.request) || 0,
          realization: 0,
          return_qty: Number(item.return_qty) || 0
        };

        try {
          const resp = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SYNC_TOKEN}` },
            body: JSON.stringify(payload)
          });
          let res = null;
          try { res = await resp.json(); } catch (_) { res = {}; }

          if (resp.status === 409) skipped++;
          else if (!resp.ok || !res?.success) errors.push(`${item.program_name}: ${res?.message || resp.status}`);
          else saved++;
        } catch (err) {
          errors.push(`${item.program_name}: ${err.message}`);
        }
      }
    } finally {
      setDsdOverlayState(true, 'Memuat data terbaru Dep. Stock Daily...', 78, 'Mengambil pembaruan tabel dari qmaps-server...');
      animateDsdProgressTo(95);
      await window.loadDepStockDailyData(false);

      window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail: { week: wk, saved } }));
      if (typeof showToast === 'function') {
        if (errors.length > 0) showToast(`Tersimpan ${saved}, dilewati ${skipped}, gagal ${errors.length}.`, 'warning');
        else if (saved > 0) showToast(`Berhasil menambahkan ${saved} item ke Dep. Stock Daily & tersinkron!`, 'success');
        else if (skipped > 0) showToast(`${skipped} item sudah tercatat sebelumnya. Tabel diperbarui.`, 'info');
      }
    }
  };

  // =========================================================================
  // SINGLE EDIT / MANUAL ADD / DELETE MODAL
  // =========================================================================
  window.openDsdModal = async function (id) {
    dsdEditingId = id || null;
    const row = dsdEditingId ? dsdRows.find(r => Number(r.id) === Number(dsdEditingId)) : null;
    document.getElementById('dsdModalTitle').textContent = row ? `✏️ Edit Dep. Stock Daily #${row.id}` : '+ Add Stock';

    await refreshDsdReferences();

    const whList = getUniqueProperWhList([
      ...dsdOrgUsers.map(u => u.wh),
      ...dsdWeeklyRows.map(w => w.wh)
    ]);

    const whSel = document.getElementById('dsdM_wh');
    if (whSel) {
      whSel.innerHTML = `<option value="">-- Pilih Wh --</option>` +
        whList.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
    }

    const currentWeek = getCurrentWeekNumber();
    const def = row || {
      date: new Date().toISOString().slice(0, 10),
      week: currentWeek,
      amo: 'Banjarmasin',
      wh: '',
      region: '',
      sr_name: '',
      leader_name: '',
      program_name: '',
      gimmick_name: '',
      request: 0,
      realization: 0,
      return_qty: 0
    };

    const properDefWh = toProperWh(def.wh);
    document.getElementById('dsdM_date').value = normDate(def.date);
    document.getElementById('dsdM_week').value = def.week ?? '';
    document.getElementById('dsdM_amo').value = def.amo ?? '';
    if (properDefWh) ensureSelectHasValue(whSel, properDefWh);
    else if (whSel) whSel.value = '';
    document.getElementById('dsdM_request').value = def.request ?? 0;
    document.getElementById('dsdM_realization').value = def.realization ?? 0;
    document.getElementById('dsdM_return_qty').value = def.return_qty ?? 0;

    window.onDsdWhChange(false);
    if (row) {
      const regSel = document.getElementById('dsdM_region');
      if (regSel && row.region) ensureSelectHasValue(regSel, String(row.region).trim().toUpperCase());
      window.onDsdRegionChange();

      const progSel = document.getElementById('dsdM_program_name');
      if (progSel && row.program_name) ensureSelectHasValue(progSel, String(row.program_name).trim());
      window.onDsdProgramChange(true);

      const gimSel = document.getElementById('dsdM_gimmick_name');
      if (gimSel && row.gimmick_name) ensureSelectHasValue(gimSel, String(row.gimmick_name).trim());
      window.onDsdGimmickChange();
    }

    const rowWeekNum = Number(String(def.week || '').trim()) || currentWeek;
    applyDsdPrevWeekLock(Boolean(row) && rowWeekNum < currentWeek);

    window.recalcDsdModal();
    dsdInitialSnapshot = getDsdFormSnapshot();
    setDsdSaveEnabled(false);

    const m = document.getElementById('dsdModal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };

  window.closeDsdModal = function () {
    dsdInitialSnapshot = '';
    dsdEditingId = null;
    dsdActiveWeeklyLimit = null;
    applyDsdPrevWeekLock(false);
    setDsdSaveEnabled(false);
    const delBtn = document.getElementById('dsdDeleteBtn');
    if (delBtn) delBtn.classList.add('hidden');
    const m = document.getElementById('dsdModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.deleteDsdRow = async function () {
    if (!dsdEditingId || dsdIsPrevWeekLocked) return;
    const row = dsdRows.find(r => Number(r.id) === Number(dsdEditingId));
    const label = row
      ? `${row.region} | Week ${row.week} | ${row.program_name} | ${row.gimmick_name}`
      : `#${dsdEditingId}`;

    if (!window.confirm(`Hapus data ini?\n\n${label}\n\nData yang dihapus dapat diinput ulang melalui + Add Stock.`)) return;

    const targetId = dsdEditingId;
    let errorMsg = '';

    window.closeDsdModal();
    blankAndShowDsdLoading(`Menghapus data #${targetId} & memuat data terbaru...`, 'Menghapus dari qmaps-server & menyinkronkan stok...');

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
      setDsdOverlayState(true, 'Memuat data terbaru Dep. Stock Daily...', Math.max(dsdCurrentPct, 75), 'Mengambil pembaruan tabel dari qmaps-server...');
      animateDsdProgressTo(95);
      await window.loadDepStockDailyData(false);

      window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail: { deletedId: targetId } }));
      if (typeof showToast === 'function') {
        if (errorMsg) showToast('Gagal menghapus: ' + errorMsg, 'error');
        else showToast(`Data #${targetId} berhasil dihapus & tabel tersinkron!`, 'success');
      }
    }
  };

  window.saveDsdForm = async function () {
    if (dsdIsPrevWeekLocked) return;
    if (!window.validateDsdModalState()) {
      if (typeof showToast === 'function') {
        showToast('Pastikan data wajib terisi, ada perubahan, tidak duplikat, dan Request tidak melebihi batas stok.', 'warning');
      }
      return;
    }

    const payload = {
      date: document.getElementById('dsdM_date').value,
      week: document.getElementById('dsdM_week').value,
      amo: document.getElementById('dsdM_amo').value.trim(),
      wh: toProperWh(document.getElementById('dsdM_wh').value),
      region: document.getElementById('dsdM_region').value.trim().toUpperCase(),
      sr_name: document.getElementById('dsdM_sr_name').value.trim(),
      leader_name: document.getElementById('dsdM_leader_name').value.trim(),
      program_name: document.getElementById('dsdM_program_name').value.trim(),
      gimmick_name: document.getElementById('dsdM_gimmick_name').value.trim(),
      request: Number(document.getElementById('dsdM_request').value || 0),
      realization: Number(document.getElementById('dsdM_realization').value || 0),
      return_qty: Number(document.getElementById('dsdM_return_qty').value || 0)
    };

    const targetId = dsdEditingId;
    const wasEdit = Boolean(targetId);
    let errorMsg = '';

    window.closeDsdModal();
    blankAndShowDsdLoading(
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
      setDsdOverlayState(true, 'Memuat data terbaru Dep. Stock Daily...', Math.max(dsdCurrentPct, 75), 'Mengambil pembaruan tabel dari qmaps-server...');
      animateDsdProgressTo(95);
      await window.loadDepStockDailyData(false);

      window.dispatchEvent(new CustomEvent('qmaps:dep-stock-weekly-updated', { detail: { week: payload.week } }));
      if (typeof showToast === 'function') {
        if (errorMsg) showToast('Gagal menyimpan: ' + errorMsg, 'error');
        else showToast(wasEdit ? 'Dep. Stock Daily diperbarui & tersinkron!' : 'Dep. Stock Daily ditambahkan & tersinkron!', 'success');
      }
    }
  };

  // =========================================================================
  // SUMMARIZE MODAL FULLSCREEN (BY WH, BY LEADER, BY REGION)
  // =========================================================================
  function getLatestDailyWeek() {
    const weeks = dsdRows.map(r => Number(r.week) || 0).filter(n => n > 0);
    return weeks.length ? String(Math.max(...weeks)) : '';
  }

  function getDateForDailyWeek(wkNum) {
    const pool = wkNum > 0
      ? dsdRows.filter(r => (Number(r.week) || 0) === wkNum && normDate(r.date))
      : dsdRows.filter(r => normDate(r.date));
    if (!pool.length) return '-';
    const dates = pool.map(r => normDate(r.date)).sort();
    return formatDateDisplay(wkNum > 0 ? dates[0] : dates[dates.length - 1]);
  }

  window.onDsdSumWeekChange = function (val) {
    dsdSumSelectedWeek = String(val || '').trim();
    window.renderDsdSummarizeMatrix();
  };

  window.openDsdSummarizeModal = async function () {
    const modal = document.getElementById('dsdSummarizeModal');
    const loadEl = document.getElementById('dsdSumLoading');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
    if (loadEl) { loadEl.classList.remove('hidden'); loadEl.classList.add('flex'); }

    try {
      if (!dsdRows.length) {
        const dResp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
        if (dResp.ok) {
          const dJson = await dResp.json();
          dsdRows = Array.isArray(dJson.rows) ? dJson.rows : [];
        }
      }

      const weekSet = new Set(dsdRows.map(r => String(Number(r.week) || '')).filter(x => x && x !== '0'));
      dsdSumWeekOptions = [...weekSet].sort((a, b) => (Number(b) || 0) - (Number(a) || 0));
      dsdSumSelectedWeek = getLatestDailyWeek();

      const ymSet = new Set([todayYm, ...dsdRows.map(r => (r.ym || normDate(r.date).slice(0, 7))).filter(Boolean)]);
      const ymList = [...ymSet].sort((a, b) => b.localeCompare(a));
      const ymSel = document.getElementById('dsdSum_ym');
      if (ymSel) {
        ymSel.innerHTML = `<option value="ALL">ALL</option>` + ymList.map(ym => `<option value="${esc(ym)}">${esc(formatMonthYearLabel(ym))}</option>`).join('');
        ymSel.value = 'ALL';
      }

      const whList = getUniqueProperWhList(dsdRows.map(r => r.wh));
      const whSel = document.getElementById('dsdSum_wh');
      if (whSel) whSel.innerHTML = `<option value="ALL">ALL</option>` + whList.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');

      const leaderList = Array.from(new Set(dsdRows.map(r => String(r.leader_name || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
      const ldSel = document.getElementById('dsdSum_leader');
      if (ldSel) ldSel.innerHTML = `<option value="ALL">ALL</option>` + leaderList.map(l => `<option value="${esc(l)}">${esc(l)}</option>`).join('');

      const regList = Array.from(new Set(dsdRows.map(r => String(r.region || '').trim().toUpperCase()).filter(Boolean))).sort();
      const regSel = document.getElementById('dsdSum_region');
      if (regSel) regSel.innerHTML = `<option value="ALL">ALL</option>` + regList.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');

      const progList = Array.from(new Set(dsdRows.map(r => String(r.program_name || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
      const prSel = document.getElementById('dsdSum_program');
      if (prSel) prSel.innerHTML = `<option value="ALL">ALL</option>` + progList.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');

      const stSel = document.getElementById('dsdSum_status');
      if (stSel) stSel.value = 'ALL';

      window.renderDsdSummarizeMatrix();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Summarize: ' + err.message, 'error');
    } finally {
      if (loadEl) { loadEl.classList.add('hidden'); loadEl.classList.remove('flex'); }
    }
  };

  window.closeDsdSummarizeModal = function () {
    const modal = document.getElementById('dsdSummarizeModal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
  };

  function buildDsdSummarizeSection(filtered, dimGetter, dimLabelGetter) {
    const dimLabelMap = new Map();
    const groupMap = new Map();

    for (const r of filtered) {
      const dimRaw = String(dimGetter(r) || '-').trim() || '-';
      const dimKey = normKey(dimRaw);
      const dimLabel = dimLabelGetter ? dimLabelGetter(dimRaw) : dimRaw;
      if (!dimLabelMap.has(dimKey)) dimLabelMap.set(dimKey, dimLabel);

      const pgKey = `${normKey(r.program_name)}||${normKey(r.gimmick_name)}`;
      if (!groupMap.has(pgKey)) {
        groupMap.set(pgKey, {
          key: pgKey,
          program_name: String(r.program_name || '').trim(),
          gimmick_name: String(r.gimmick_name || '').trim(),
          byDim: new Map(),
          totals: { req: 0, real: 0, rem: 0, ret: 0, gap: 0 }
        });
      }
      const g = groupMap.get(pgKey);
      const c = g.byDim.get(dimKey) || { req: 0, real: 0, rem: 0, ret: 0, gap: 0 };
      const req = Number(r.request) || 0;
      const real = Number(r.realization) || 0;
      const rem = Number(r.remaining) || 0;
      const ret = Number(r.return_qty) || 0;
      const gap = Number(r.gap) || 0;

      c.req += req; c.real += real; c.rem += rem; c.ret += ret; c.gap += gap;
      g.byDim.set(dimKey, c);

      g.totals.req += req; g.totals.real += real; g.totals.rem += rem; g.totals.ret += ret; g.totals.gap += gap;
    }

    const selStatus = document.getElementById('dsdSum_status')?.value || 'ALL';
    let groups = Array.from(groupMap.values());
    if (selStatus === 'BALANCE') groups = groups.filter(g => g.totals.gap === 0);
    else if (selStatus === 'UNBALANCE') groups = groups.filter(g => g.totals.gap !== 0);

    groups.sort((a, b) => {
      const aGap = a.totals.gap !== 0 ? 0 : 1;
      const bGap = b.totals.gap !== 0 ? 0 : 1;
      if (aGap !== bGap) return aGap - bGap;
      const pCmp = a.program_name.localeCompare(b.program_name, 'id', { sensitivity: 'base' });
      return pCmp !== 0 ? pCmp : a.gimmick_name.localeCompare(b.gimmick_name, 'id', { sensitivity: 'base' });
    });

    const dimEntries = Array.from(dimLabelMap.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }));

    return { dimEntries, groups };
  }

  function renderDsdMatrixTableHtml({ title, rowHeaderTitle, dimEntries, groups, wkNum, wkLabel, showWeekSelector }) {
    const subHeaders = ['Request', 'Realization', 'Remaining', 'Return', 'Gap'];
    const colKeys = ['req', 'real', 'rem', 'ret', 'gap'];

    const balRow = groups.map(g => {
      const isBal = g.totals.gap === 0;
      return `<th colspan="5" class="border border-slate-400 ${isBal ? 'bg-[#22C55E] text-slate-900' : 'bg-rose-600 text-white'} text-[9.5px] font-extrabold py-0.5">${isBal ? 'BALANCE' : 'UNBALANCE'}</th>`;
    }).join('');

    const progRow = groups.map(g => `<th colspan="5" class="border border-slate-400 bg-[#0B2545] text-white text-[10px] font-extrabold px-2 py-1 whitespace-nowrap">${esc(g.program_name)}</th>`).join('');
    const gimRow = groups.map(g => `<th colspan="5" class="border border-slate-400 bg-[#133C55] text-yellow-300 text-[9.5px] font-bold px-2 py-0.5 whitespace-nowrap">${esc(g.gimmick_name)}</th>`).join('');
    const subHeadRow = groups.map(() => subHeaders.map(sh => `<th class="border border-slate-400 bg-[#1D3557] text-amber-200 text-[8.5px] font-bold px-1 py-1 min-w-[60px] whitespace-normal leading-tight">${esc(sh)}</th>`).join('')).join('');

    const bodyRows = dimEntries.map((dim, rIdx) => {
      const cells = groups.map(g => {
        const d = g.byDim.get(dim.key) || {};
        return colKeys.map(ck => {
          const val = Number(d[ck]) || 0;
          const isGap = ck === 'gap' && val !== 0;
          return `<td class="border border-slate-300 px-1.5 py-1 text-right tabular-nums whitespace-nowrap ${isGap ? 'font-bold text-rose-700' : 'text-slate-900'}">${fmtSumNum(val)}</td>`;
        }).join('');
      }).join('');
      return `
        <tr class="${rIdx % 2 === 1 ? 'bg-[#60A5FA]/50' : 'bg-[#93C5FD]/55'} hover:bg-sky-200 text-[9.5px]">
          <td class="sticky left-0 z-10 border border-slate-400 bg-[#E2E8F0] px-2 py-1 font-bold text-slate-900 whitespace-nowrap">${esc(dim.label)}</td>
          ${cells}
        </tr>
      `;
    }).join('');

    const totCells = groups.map(g => colKeys.map(ck => `<td class="border border-slate-400 px-1.5 py-1 text-right font-extrabold tabular-nums text-white whitespace-nowrap">${fmtSumNum(g.totals[ck])}</td>`).join('')).join('');

    const topLeftCell = showWeekSelector
      ? `<th rowspan="1" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-1.5 min-w-[135px] align-middle">
          <div class="text-[9px] text-sky-200 font-bold tracking-wide">WEEK</div>
          <div class="my-1">
            <select id="dsdSum_week" onchange="onDsdSumWeekChange(this.value)"
              class="w-full px-2 py-0.5 bg-yellow-300 hover:bg-yellow-200 text-slate-900 font-extrabold text-[13px] rounded-xs text-center cursor-pointer border border-yellow-500 focus:outline-none">
              <option value="" ${wkNum === 0 ? 'selected' : ''}>ALL</option>
              ${dsdSumWeekOptions.map(w => `<option value="${esc(w)}" ${String(wkNum) === String(w) ? 'selected' : ''}>${esc(w)}</option>`).join('')}
            </select>
          </div>
          <div class="text-[8.5px] text-slate-200 font-semibold">${esc(getDateForDailyWeek(wkNum))}</div>
        </th>`
      : `<th rowspan="1" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-sky-200 px-2.5 py-1.5 min-w-[135px] text-[9.5px] font-bold align-middle">
          ${esc(wkLabel)}
        </th>`;

    return `
      <div class="space-y-1.5">
        <div class="sticky left-0 inline-flex items-center gap-2 px-2 py-0.5 bg-[#E9EEF4] border border-slate-300 rounded-xs text-[10.5px] font-extrabold text-[#1E3A5F]">
          <span>${esc(title)}</span>
          <span class="font-semibold text-slate-600">(${dimEntries.length} ${esc(rowHeaderTitle)})</span>
        </div>
        <table class="border-collapse text-[9.5px] bg-white shadow-sm w-max min-w-full">
          <thead class="sticky top-0 z-20">
            <tr>
              ${topLeftCell}
              ${balRow}
            </tr>
            <tr>
              <th rowspan="3" class="sticky left-0 z-30 border border-slate-500 bg-[#0B2545] text-white px-2.5 py-2 text-[10px] font-extrabold align-middle">${esc(rowHeaderTitle)}</th>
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
      </div>
    `;
  }

  function buildAllDsdSummarizeData() {
    const wkNum = Number(dsdSumSelectedWeek) || 0;
    const selYm = document.getElementById('dsdSum_ym')?.value || 'ALL';
    const selWh = document.getElementById('dsdSum_wh')?.value || 'ALL';
    const selLeader = document.getElementById('dsdSum_leader')?.value || 'ALL';
    const selReg = document.getElementById('dsdSum_region')?.value || 'ALL';
    const selProg = document.getElementById('dsdSum_program')?.value || 'ALL';

    const filtered = dsdRows.filter(r => {
      const ym = r.ym || normDate(r.date).slice(0, 7);
      if (wkNum > 0 && (Number(r.week) || 0) !== wkNum) return false;
      if (selYm !== 'ALL' && ym !== selYm) return false;
      if (selWh !== 'ALL' && normKey(r.wh) !== normKey(selWh)) return false;
      if (selLeader !== 'ALL' && normKey(r.leader_name) !== normKey(selLeader)) return false;
      if (selReg !== 'ALL' && normKey(r.region) !== normKey(selReg)) return false;
      if (selProg !== 'ALL' && normKey(r.program_name) !== normKey(selProg)) return false;
      return true;
    });

    const byWh = buildDsdSummarizeSection(filtered, r => r.wh, v => toProperWh(v) || '-');
    const byLeader = buildDsdSummarizeSection(filtered, r => r.leader_name, v => String(v || '-').trim().toUpperCase());
    const byRegion = buildDsdSummarizeSection(filtered, r => r.region, v => String(v || '-').trim().toUpperCase());

    return {
      filtered,
      byWh,
      byLeader,
      byRegion,
      wkNum,
      wkLabel: wkNum > 0 ? `Wk-${wkNum}` : 'All'
    };
  }

  window.renderDsdSummarizeMatrix = function () {
    const wrap = document.getElementById('dsdSummarizeWrap');
    const metaLbl = document.getElementById('dsdSumMetaLabel');
    if (!wrap) return;

    const { byWh, byLeader, byRegion, wkNum, wkLabel } = buildAllDsdSummarizeData();
    if (metaLbl) {
      metaLbl.textContent = `(${byWh.groups.length} Program/Gimmick • ${byWh.dimEntries.length} WH • ${byLeader.dimEntries.length} Leader • ${byRegion.dimEntries.length} Region • ${wkLabel})`;
    }

    if (!byWh.groups.length) {
      wrap.innerHTML = `<div class="py-12 text-center text-slate-400 text-[11px] font-semibold">Tidak ada data Dep. Stock Daily untuk kombinasi filter tersebut.</div>`;
      return;
    }

    const whTable = renderDsdMatrixTableHtml({
      title: '1. Summarize by WH',
      rowHeaderTitle: 'WH NAME',
      dimEntries: byWh.dimEntries,
      groups: byWh.groups,
      wkNum,
      wkLabel,
      showWeekSelector: true
    });

    const leaderTable = renderDsdMatrixTableHtml({
      title: '2. Summarize by Leader',
      rowHeaderTitle: 'LEADER NAME',
      dimEntries: byLeader.dimEntries,
      groups: byLeader.groups,
      wkNum,
      wkLabel,
      showWeekSelector: false
    });

    const regionTable = renderDsdMatrixTableHtml({
      title: '3. Summarize by Region',
      rowHeaderTitle: 'REGION',
      dimEntries: byRegion.dimEntries,
      groups: byRegion.groups,
      wkNum,
      wkLabel,
      showWeekSelector: false
    });

    const issues = [];
    for (const g of byRegion.groups) {
      for (const dim of byRegion.dimEntries) {
        const d = g.byDim.get(dim.key);
        if (d && (Number(d.gap) || 0) !== 0) {
          issues.push({ region: dim.label, program: g.program_name, gimmick: g.gimmick_name, gap: d.gap });
        }
      }
    }
    const noteHtml = !issues.length
      ? `<div class="sticky left-0 max-w-4xl px-3 py-2 rounded-xs bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-semibold"><b>Note :</b> Seluruh data pada <b>${esc(wkLabel)}</b> sudah <b>BALANCE</b> (tidak ada selisih / gap).</div>`
      : `<div class="sticky left-0 max-w-5xl rounded-xs bg-amber-50 border border-amber-400 text-amber-950 p-2.5 text-[10.5px]">
          <div class="font-extrabold text-rose-700 mb-1">Note : Ditemukan ${issues.length} item dengan Gap / Unbalance pada ${esc(wkLabel)}</div>
          <ul class="list-disc pl-5 space-y-0.5 text-[10px]">
            ${issues.map(it => `<li><b>Region ${esc(it.region)}</b> — ${esc(it.program)} (${esc(it.gimmick)}) : Gap <b class="text-rose-700">${fmtNum(it.gap)}</b></li>`).join('')}
          </ul>
        </div>`;

    wrap.innerHTML = `${whTable}${leaderTable}${regionTable}${noteHtml}`;
  };

  function buildExcelSheetFromSection(sec, rowHeaderTitle) {
    const subHeaders = ['Request', 'Realization', 'Remaining', 'Return', 'Gap'];
    const colKeys = ['req', 'real', 'rem', 'ret', 'gap'];
    const rowProg = [rowHeaderTitle], rowGim = [''], rowSub = [''];
    sec.groups.forEach(g => subHeaders.forEach((sh, i) => {
      rowProg.push(i === 0 ? g.program_name : '');
      rowGim.push(i === 0 ? g.gimmick_name : '');
      rowSub.push(sh);
    }));
    const dataRows = sec.dimEntries.map(dim => {
      const r = [dim.label];
      sec.groups.forEach(g => {
        const d = g.byDim.get(dim.key) || {};
        colKeys.forEach(ck => r.push(Number(d[ck]) || 0));
      });
      return r;
    });
    const totRow = ['TOTAL'];
    sec.groups.forEach(g => colKeys.forEach(ck => totRow.push(Number(g.totals[ck]) || 0)));
    return XLSX.utils.aoa_to_sheet([rowProg, rowGim, rowSub, ...dataRows, totRow]);
  }

  window.exportDsdSummarizeExcel = async function () {
    const { byWh, byLeader, byRegion, wkLabel } = buildAllDsdSummarizeData();
    if (!byWh.groups.length) return;
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, buildExcelSheetFromSection(byWh, 'WH NAME'), 'By_WH');
    XLSX.utils.book_append_sheet(wb, buildExcelSheetFromSection(byLeader, 'LEADER NAME'), 'By_Leader');
    XLSX.utils.book_append_sheet(wb, buildExcelSheetFromSection(byRegion, 'REGION'), 'By_Region');
    XLSX.writeFile(wb, `Dep_Stock_Daily_Summarize_${wkLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // =========================================================================
  // LAZY LOAD RENDER PER 50 BARIS (WEEK TERBARU: HIJAU | LAINNYA: ABU-ABU)
  // =========================================================================
  function buildDsdRowHtml(r, i, prevRow) {
    const wkNum = Number(r.week) || 0;
    const isLatestWeek = dsdLatestWeekNum > 0 && wkNum === dsdLatestWeekNum;
    const prevWkNum = prevRow ? (Number(prevRow.week) || 0) : wkNum;
    const isNewWeekGroup = i > 0 && wkNum !== prevWkNum;

    const rowBgCls = isLatestWeek ? 'bg-emerald-50/90' : 'bg-slate-100/80';
    const noBgCls = isLatestWeek ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700';
    const dividerCls = isNewWeekGroup ? 'border-t-2 border-slate-400' : '';

    return `
      <tr ondblclick="openDsdModal(${Number(r.id)})" class="${rowBgCls} ${dividerCls} hover:bg-blue-100/70 cursor-pointer" title="Double-click untuk View / Edit / Delete">
        <td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 ${noBgCls} font-bold align-middle">${i + 1}</td>
        ${COLUMNS.map(c => {
          const raw = r[c.key];
          const content = c.badge
            ? badgeHtml(raw, c.badge)
            : (c.isNum ? fmtNum(raw) : (c.key === 'wh' ? esc(toProperWh(raw) || '-') : esc(raw || '-')));
          const wCls = c.wrap ? 'whitespace-normal break-words leading-tight' : 'whitespace-nowrap';
          return `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${wCls}" title="${esc(c.key === 'wh' ? (toProperWh(raw) || '-') : (raw ?? '-'))}">${content}</td>`;
        }).join('')}
      </tr>
    `;
  }

  function updateDsdLazyCountLabel() {
    const cnt = document.getElementById('dsdCountLabel');
    if (!cnt) return;
    const totalFiltered = dsdFiltered.length;
    if (dsdRenderedCount < totalFiltered) {
      cnt.textContent = `(tampil ${dsdRenderedCount.toLocaleString('id-ID')} / ${totalFiltered.toLocaleString('id-ID')} rows • scroll ke bawah untuk muat 50 baris berikutnya)`;
    } else {
      cnt.textContent = `(${totalFiltered.toLocaleString('id-ID')} / ${dsdRows.length.toLocaleString('id-ID')} rows)`;
    }
  }

  function appendNextDsdRows(batchSize = DSD_RENDER_BATCH) {
    const tbody = document.getElementById('dsdTableBody');
    if (!tbody || dsdRenderedCount >= dsdFiltered.length) return;

    const oldSentinel = document.getElementById('dsdLazySentinel');
    if (oldSentinel) oldSentinel.remove();

    const endIdx = Math.min(dsdFiltered.length, dsdRenderedCount + batchSize);
    let html = '';
    for (let i = dsdRenderedCount; i < endIdx; i++) {
      const prevRow = i > 0 ? dsdFiltered[i - 1] : null;
      html += buildDsdRowHtml(dsdFiltered[i], i, prevRow);
    }
    dsdRenderedCount = endIdx;

    if (html) tbody.insertAdjacentHTML('beforeend', html);

    if (dsdRenderedCount < dsdFiltered.length) {
      tbody.insertAdjacentHTML('beforeend', `
        <tr id="dsdLazySentinel">
          <td colspan="${COLUMNS.length + 1}" class="py-2 text-center text-[10px] font-semibold text-slate-500 bg-slate-50">
            Scroll ke bawah untuk memuat 50 baris berikutnya (${(dsdFiltered.length - dsdRenderedCount).toLocaleString('id-ID')} baris tersisa)...
          </td>
        </tr>
      `);
    }

    updateDsdLazyCountLabel();
  }

  function bindDsdScrollLazyLoad() {
    if (dsdScrollBound) return;
    const scrollWrap = document.getElementById('dsdScrollContainer');
    if (!scrollWrap) return;

    scrollWrap.addEventListener('scroll', () => {
      if (dsdRenderedCount >= dsdFiltered.length) return;
      const nearBottom = scrollWrap.scrollTop + scrollWrap.clientHeight >= scrollWrap.scrollHeight - 160;
      if (nearBottom) appendNextDsdRows(DSD_RENDER_BATCH);
    }, { passive: true });
    dsdScrollBound = true;
  }

  // =========================================================================
  // PRELOAD OPSI FILTER (TANPA MENGGAMBAR TABEL SEBELUM INQUIRY)
  // =========================================================================
  async function preloadDsdFilterOptions() {
    try {
      const [dResp, wResp, oResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      if (dResp.ok) {
        const dJson = await dResp.json();
        dsdRows = Array.isArray(dJson.rows) ? dJson.rows : [];
        dsdLatestWeekNum = dsdRows.reduce((max, r) => Math.max(max, Number(r.week) || 0), 0);
      }
      if (wResp.ok) {
        const wJson = await wResp.json();
        dsdWeeklyRows = Array.isArray(wJson.rows) ? wJson.rows : [];
      }
      if (oResp.ok) {
        const oJson = await oResp.json();
        dsdOrgUsers = Array.isArray(oJson.users) ? oJson.users : [];
      }
      refreshAllDsdFilterOptions();
    } catch (_) {}
  }

  // =========================================================================
  // LOAD & FILTER DATA (INQUIRY)
  // =========================================================================
  window.loadDepStockDailyData = async function (showNotif = false) {
    window.closeAllDsdMultiDropdowns();
    dsdHasInquired = true;
    setDsdEmptyStateVisible(false);
    setDsdOverlayState(true, 'Memuat Dep. Stock Daily...', Math.max(dsdCurrentPct, 25), 'Menarik data Daily, Weekly & User Management dari qmaps-server...');
    animateDsdProgressTo(92);
    try {
      const [dResp, wResp, oResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      const dJson = await dResp.json();
      const wJson = wResp.ok ? await wResp.json() : { rows: [] };
      const oJson = oResp.ok ? await oResp.json() : { users: [] };

      dsdRows = Array.isArray(dJson.rows) ? dJson.rows : [];
      dsdWeeklyRows = Array.isArray(wJson.rows) ? wJson.rows : [];
      dsdOrgUsers = Array.isArray(oJson.users) ? oJson.users : [];
      dsdLatestWeekNum = dsdRows.reduce((max, r) => Math.max(max, Number(r.week) || 0), 0);

      refreshAllDsdFilterOptions();
      window.applyDepStockDailyFilters();
      if (showNotif && typeof showToast === 'function') {
        showToast(`Berhasil memuat ${dsdRows.length.toLocaleString('id-ID')} baris Dep. Stock Daily.`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error Daily: ' + err.message, 'error');
    } finally {
      stopDsdProgressTimer();
      setDsdOverlayState(true, 'Data siap ditampilkan!', 100, 'Sinkronisasi selesai.');
      await new Promise(r => setTimeout(r, 160));
      setDsdOverlayState(false);
    }
  };

  window.applyDepStockDailyFilters = function () {
    const startD = (document.getElementById('dsdF_startDate')?.value || '').trim();
    const endD = (document.getElementById('dsdF_endDate')?.value || '').trim();

    dsdFiltered = dsdRows.filter(r => {
      const dt = normDate(r.date);
      const ym = r.ym || dt.slice(0, 7);
      const wkStr = String(Number(r.week) || '');

      if (!matchMulti('amo', r.amo)) return false;
      if (!matchMulti('wh', r.wh, true)) return false;
      if (!matchMulti('region', r.region, true)) return false;
      if (!matchMulti('leader', r.leader_name, true)) return false;
      if (!matchMulti('program', r.program_name, true)) return false;
      if (!matchMulti('gimmick', r.gimmick_name, true)) return false;
      if (DSD_MULTI_FILTERS.week.selected.size > 0 && !DSD_MULTI_FILTERS.week.selected.has(wkStr)) return false;
      if (DSD_MULTI_FILTERS.monthYear.selected.size > 0 && ym && !DSD_MULTI_FILTERS.monthYear.selected.has(ym)) return false;
      if (startD && dt < startD) return false;
      if (endD && dt > endD) return false;
      return true;
    }).sort((a, b) => {
      const wkDiff = (Number(b.week) || 0) - (Number(a.week) || 0);
      if (wkDiff !== 0) return wkDiff;
      const whCmp = String(a.wh || '').localeCompare(String(b.wh || ''), 'id', { sensitivity: 'base' });
      if (whCmp !== 0) return whCmp;
      return String(a.region || '').localeCompare(String(b.region || ''), 'id', { sensitivity: 'base' });
    });

    const tbody = document.getElementById('dsdTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    dsdRenderedCount = 0;

    if (!dsdFiltered.length) {
      tbody.innerHTML = `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Dep. Stock Daily yang cocok.</td></tr>`;
      updateDsdLazyCountLabel();
      return;
    }

    const scrollWrap = document.getElementById('dsdScrollContainer');
    if (scrollWrap) scrollWrap.scrollTop = 0;
    bindDsdScrollLazyLoad();
    appendNextDsdRows(DSD_RENDER_BATCH);
  };

  window.exportDepStockDailyExcel = async function () {
    if (!dsdFiltered.length) return;
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;
    const sheetData = [['No', ...COLUMNS.map(c => c.label)], ...dsdFiltered.map((r, i) => [i + 1, ...COLUMNS.map(c => c.key === 'wh' ? toProperWh(r[c.key]) : (r[c.key] ?? ''))])];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Dep_Stock_Daily');
    XLSX.writeFile(wb, `Dep_Stock_Daily_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  window.printDepStockDailyPdf = function () {
    if (!dsdFiltered.length) return;
    const win = window.open('', '_blank', 'width=1200,height=800');
    if (!win) return;
    const ths = ['No', ...COLUMNS.map(c => c.label)].map(h => `<th>${esc(h)}</th>`).join('');
    const trs = dsdFiltered.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td>${COLUMNS.map(c => {
      const val = c.isNum ? fmtNum(r[c.key]) : (c.key === 'wh' ? esc(toProperWh(r[c.key]) || '-') : esc(r[c.key] || '-'));
      return `<td style="text-align:${c.align};">${val}</td>`;
    }).join('')}</tr>`).join('');
    win.document.write(`<!doctype html><html><head><title>Dep. Stock Daily</title><style>@page{size:landscape;margin:8mm;}body{font-family:Arial,sans-serif;font-size:8.5px;}h2{margin:0 0 6px;color:#1E3A5F;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #999;padding:3px 4px;}th{background:#1E3A5F;color:#fff;}tr:nth-child(even) td{background:#f3f6fa;}</style></head><body><h2>Q-MAPS — Dep. Stock Daily</h2><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>`);
    win.document.close();
  };

  window.mountDepStockDailyView = async function () {
    injectSection();
    const sec = document.getElementById('tab-dep-stock-daily');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[SMSRA002M1] Master Program MNT. > Dep. Stock Daily';

    setDsdEmptyStateVisible(!dsdHasInquired);
    await preloadDsdFilterOptions();
  };
})();