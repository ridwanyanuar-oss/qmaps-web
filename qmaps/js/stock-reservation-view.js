// =========================================================================
// QMAPS MODULE: STOCK RESERVATION (#tab-stock-reservation) — STANDALONE D1
// File: qmaps/js/stock-reservation-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_STOCK_RESERVATION_LOADED__) return;
  window.__QMAPS_STOCK_RESERVATION_LOADED__ = true;

  const API_URL = '/api/stock_reservation';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';

  const DEFAULT_AMOS = ['Banjarmasin'];
  const DEFAULT_WHS = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];
  const EDITABLE_KEYS = ['amo', 'wh', 'program_name', 'gimmick_name', 'reservation', 'expired_date', 'reservation_date'];

  let srsvRows = [];
  let srsvFiltered = [];
  let srsvEditingId = null;
  let srsvInitialSnapshot = '';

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

  function fmtNum(v) {
    const n = Number(v) || 0;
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

  function populateSelect(id, values, isDateList = false) {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value || 'ALL';
    const cleaned = values
      .map(x => isDateList ? normalizeDateVal(x) : String(x || '').trim())
      .filter(Boolean);
    const uniq = Array.from(new Set(cleaned)).sort((a, b) => a.localeCompare(b));
    let html = '<option value="ALL">ALL</option>';
    if (isDateList && values.some(x => !normalizeDateVal(x))) {
      html += '<option value="__EMPTY__">(Kosong / Belum Diisi)</option>';
    }
    html += uniq.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    sel.innerHTML = html;
    if (prev === '__EMPTY__' || uniq.includes(prev)) sel.value = prev;
  }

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
      // 1. Status: Available dulu
      const aAvail = String(a.status || '').trim().toUpperCase() === 'AVAILABLE' ? 0 : 1;
      const bAvail = String(b.status || '').trim().toUpperCase() === 'AVAILABLE' ? 0 : 1;
      if (aAvail !== bAvail) return aAvail - bAvail;

      // 2. WH (A-Z)
      const whCmp = String(a.wh || '').localeCompare(String(b.wh || ''), 'id', { sensitivity: 'base' });
      if (whCmp !== 0) return whCmp;

      // 3. Remaining Budget terbesar dulu
      const remDiff = (Number(b.remaining_budget) || 0) - (Number(a.remaining_budget) || 0);
      if (remDiff !== 0) return remDiff;

      // 4. Expired Date terdekat dulu (kosong ditaruh paling bawah)
      const aExp = normalizeDateVal(a.expired_date);
      const bExp = normalizeDateVal(b.expired_date);
      if (aExp !== bExp) {
        if (!aExp) return 1;
        if (!bExp) return -1;
        return aExp.localeCompare(bExp);
      }

      // 5. Tie-breaker: Program Name -> Gimmick Name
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
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📦 Stock Reservation (Cloudflare D1)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadStockReservationData(true)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            🔍 Inquiry
          </button>
          <button type="button" onclick="openStockReservationModal(null)"
            class="px-2.5 py-1 bg-[#0284C7] hover:bg-sky-700 text-white border border-sky-700 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            + Add Stock
          </button>
          <button type="button" onclick="exportStockReservationExcel()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="printStockReservationPdf()"
            class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Pdf / Print
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Bar (2 baris x 4 kolom) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <!-- Baris 1 -->
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Amo</label>
          <select id="srsvFilterAmo" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Program Name</label>
          <select id="srsvFilterProgram" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Status</label>
          <select id="srsvFilterStatus" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Input Status</label>
          <select id="srsvFilterInputStatus" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select>
        </div>

        <!-- Baris 2 -->
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Wh</label>
          <select id="srsvFilterWh" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Gimmick Name</label>
          <select id="srsvFilterGimmick" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Balance</label>
          <select id="srsvFilterBalance" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-24 text-right font-semibold text-slate-700 shrink-0">Expired Date</label>
          <select id="srsvFilterExpiredDate" onchange="applyStockReservationFilters()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800"><option value="ALL">ALL</option></select>
        </div>
      </div>

      <!-- Summary KPI Mini Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Stock Reservation</span>
          <span id="srsvCountLabel" class="font-semibold text-slate-600">(0 rows)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit</span>
        </div>
        <div id="srsvKpiWrap" class="flex items-center gap-2 text-[10px] font-bold"></div>
      </div>

      <!-- Table -->
      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srsvLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2">
          <div class="w-6 h-6 rounded-full border-3 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-bold text-[#2B547E]">Memuat Stock Reservation...</span>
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
                <input id="srsvF_expired_date" type="date" oninput="validateSrsvModalRequired()" onchange="validateSrsvModalRequired()" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" />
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

  window.loadStockReservationData = async function (showNotif = false) {
    const overlay = document.getElementById('srsvLoadingOverlay');
    if (overlay) overlay.classList.remove('hidden');
    try {
      const resp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      if (!json || !json.success) throw new Error(json?.message || 'Gagal mengambil data.');
      srsvRows = Array.isArray(json.rows) ? json.rows : [];
      populateSelect('srsvFilterAmo', srsvRows.map(r => r.amo));
      populateSelect('srsvFilterWh', srsvRows.map(r => r.wh));
      populateSelect('srsvFilterProgram', srsvRows.map(r => r.program_name));
      populateSelect('srsvFilterGimmick', srsvRows.map(r => r.gimmick_name));
      populateSelect('srsvFilterStatus', srsvRows.map(r => r.status));
      populateSelect('srsvFilterBalance', srsvRows.map(r => r.balance));
      populateSelect('srsvFilterInputStatus', srsvRows.map(r => r.input_status));
      populateSelect('srsvFilterExpiredDate', srsvRows.map(r => r.expired_date), true);
      window.applyStockReservationFilters();
      if (showNotif && typeof showToast === 'function') {
        showToast(`Berhasil memuat ${srsvRows.length.toLocaleString('id-ID')} baris Stock Reservation.`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error Stock Reservation: ' + err.message, 'error');
    } finally {
      if (overlay) overlay.classList.add('hidden');
    }
  };

  window.applyStockReservationFilters = function () {
    const amo = document.getElementById('srsvFilterAmo')?.value || 'ALL';
    const wh = document.getElementById('srsvFilterWh')?.value || 'ALL';
    const prog = document.getElementById('srsvFilterProgram')?.value || 'ALL';
    const gim = document.getElementById('srsvFilterGimmick')?.value || 'ALL';
    const st = document.getElementById('srsvFilterStatus')?.value || 'ALL';
    const bal = document.getElementById('srsvFilterBalance')?.value || 'ALL';
    const inpSt = document.getElementById('srsvFilterInputStatus')?.value || 'ALL';
    const expDate = document.getElementById('srsvFilterExpiredDate')?.value || 'ALL';

    const matched = srsvRows.filter(r => {
      if (amo !== 'ALL' && String(r.amo || '') !== amo) return false;
      if (wh !== 'ALL' && String(r.wh || '') !== wh) return false;
      if (prog !== 'ALL' && String(r.program_name || '') !== prog) return false;
      if (gim !== 'ALL' && String(r.gimmick_name || '') !== gim) return false;
      if (st !== 'ALL' && String(r.status || '') !== st) return false;
      if (bal !== 'ALL' && String(r.balance || '') !== bal) return false;
      if (inpSt !== 'ALL' && String(r.input_status || '') !== inpSt) return false;
      if (expDate === '__EMPTY__') {
        if (normalizeDateVal(r.expired_date) !== '') return false;
      } else if (expDate !== 'ALL') {
        if (normalizeDateVal(r.expired_date) !== expDate) return false;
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

    // Simpan snapshot awal & pastikan tombol Save selalu abu-abu saat modal baru dibuka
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