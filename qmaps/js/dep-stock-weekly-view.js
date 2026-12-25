// =========================================================================
// QMAPS MODULE: DEP. STOCK WEEKLY (#tab-dep-stock-weekly) — STANDALONE D1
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
    'dswM_weekly_request',
    'dswM_weekly_realization',
    'dswM_weekly_return',
    'dswM_closing_stock'
  ];

  let dswRows = [];
  let dswFiltered = [];
  let dswMasterRef = [];
  let dswEditingId = null;
  let dswInitialSnapshot = '';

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
    { key: 'balance', label: 'Balance', width: '56px', align: 'center', badge: 'balance' },
    { key: 'input_status', label: 'Input Status', width: '56px', align: 'center', badge: 'balance' }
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

  function normDate(v) {
    const s = String(v || '').trim().split(' ')[0];
    if (!s || s === '-') return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    return s;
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

  function getMissingAvailableFromMaster(weekNum) {
    const wk = String(weekNum || '').trim();
    const existingKeys = new Set(
      dswRows.map(r => makeUniqueKey(r.wh, r.week, r.program_name, r.gimmick_name))
    );
    return dswMasterRef.filter(m => {
      const isAvail = normKey(m.status) === 'AVAILABLE' || (Number(m.remaining_budget) || 0) > 0;
      if (!isAvail) return false;
      const k = makeUniqueKey(m.wh, wk, m.program_name, m.gimmick_name);
      return !existingKeys.has(k);
    });
  }

  function updateAddStockButtonVisibility() {
    const btn = document.getElementById('dswAddStockBtn');
    if (!btn) return;

    const currentWeek = getCurrentWeekNumber();
    const weekRows = dswRows.filter(r => String(r.week || '').trim() === String(currentWeek));
    const hasOpenStockInCurrentWeek = weekRows.some(r => (Number(r.open_stock) || 0) > 0);
    const missingAvailable = getMissingAvailableFromMaster(currentWeek);

    const shouldShow = !hasOpenStockInCurrentWeek || missingAvailable.length > 0;
    btn.classList.toggle('hidden', !shouldShow);

    if (shouldShow) {
      if (missingAvailable.length > 0) {
        btn.title = `Ada ${missingAvailable.length} item Available di Stock Reservation yang belum muncul di Week ${currentWeek}`;
      } else {
        btn.title = `Belum ada Open Stock aktif di Week ${currentWeek}`;
      }
    }
  }

  function updateDswModalGapColor(gapVal) {
    const el = document.getElementById('dswM_weekly_gap');
    if (!el) return;
    const isNonZero = (Number(gapVal) || 0) !== 0;
    el.classList.toggle('text-rose-600', isNonZero);
    el.classList.toggle('font-extrabold', isNonZero);
    el.classList.toggle('text-slate-700', !isNonZero);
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

  function populateSelect(id, values, mode = 'asc') {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value || 'ALL';
    const uniq = Array.from(new Set(values.map(x => String(x || '').trim()).filter(Boolean)));
    if (mode === 'num') {
      uniq.sort((a, b) => (Number(a) || 0) - (Number(b) || 0));
    } else if (mode === 'desc') {
      uniq.sort((a, b) => b.localeCompare(a));
    } else {
      uniq.sort((a, b) => a.localeCompare(b));
    }
    sel.innerHTML = '<option value="ALL">ALL</option>' + uniq.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    if (uniq.includes(prev)) sel.value = prev;
  }

  function badgeHtml(val, type) {
    const s = String(val || '-').trim();
    const u = s.toUpperCase();
    if (type === 'status') {
      const ok = u.includes('AVAILABLE') || u.includes('BALANCE') || u.includes('MATCH');
      return `<span class="px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-rose-100 text-rose-700 border-rose-300'} border text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
    }
    const ok = u === 'MATCH';
    return `<span class="px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-amber-100 text-amber-800 border-amber-300'} border text-[9px] font-bold whitespace-nowrap">${esc(s)}</span>`;
  }

  function injectSection() {
    if (document.getElementById('tab-dep-stock-weekly')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    const sec = document.createElement('section');
    sec.id = 'tab-dep-stock-weekly';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📅 Dep. Stock Weekly (Cloudflare D1)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadDepStockWeeklyData(true)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer">🔍 Inquiry</button>
          <button type="button" id="dswAddStockBtn" onclick="openDswModal(null)" class="hidden px-2.5 py-1 bg-[#0284C7] hover:bg-sky-700 text-white border border-sky-700 text-[10px] font-bold rounded-xs cursor-pointer">+ Add Stock</button>
          <button type="button" onclick="exportDepStockWeeklyExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button>
          <button type="button" onclick="printDepStockWeeklyPdf()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Pdf / Print</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
        </div>
      </div>

      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Amo</label><select id="dswF_amo" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Region</label><select id="dswF_region" disabled class="w-full px-1 py-0.5 bg-slate-100 border border-slate-300 rounded-xs text-slate-400"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Program Name</label><select id="dswF_program" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Start Date</label><input id="dswF_startDate" type="date" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Week</label><select id="dswF_week" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>

        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Wh</label><select id="dswF_wh" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Leader Name</label><select id="dswF_leader" disabled class="w-full px-1 py-0.5 bg-slate-100 border border-slate-300 rounded-xs text-slate-400"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Gimmick Name</label><select id="dswF_gimmick" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">End Date</label><input id="dswF_endDate" type="date" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Month</label><select id="dswF_month" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Weekly</span>
          <span id="dswCountLabel" class="font-semibold text-slate-600">(0 rows)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit</span>
        </div>
        <div id="dswKpiWrap" class="flex items-center gap-2 text-[10px] font-bold"></div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dswLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2">
          <div class="w-6 h-6 rounded-full border-3 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-bold text-[#2B547E]">Memuat Dep. Stock Weekly...</span>
        </div>
        <div class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[9.5px]">
            <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
              <tr>
                <th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] whitespace-normal leading-tight align-middle">No</th>
                ${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}
              </tr>
            </thead>
            <tbody id="dswTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Klik <b>Inquiry</b> untuk memuat data...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal Add / Edit Dep. Stock Weekly -->
      <div id="dswModal" onclick="closeDswModal()" class="hidden fixed inset-0 z-[1400] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between">
            <span id="dswModalTitle" class="text-[12px] font-extrabold">+ Add Dep. Stock Weekly</span>
            <button type="button" onclick="closeDswModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="p-3.5 bg-[#F8FAFC] space-y-2.5 max-h-[75vh] overflow-y-auto text-[11px]">
            <div id="dswRefBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-900 font-semibold text-[10px]"></div>
            <div id="dswDupWarning" class="hidden px-2.5 py-1.5 rounded-xs bg-rose-50 border border-rose-300 text-rose-700 font-bold text-[10px]"></div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="block font-bold text-slate-700 mb-0.5">Date</label><input id="dswM_date" type="date" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Week <span class="text-rose-600">*</span></label><input id="dswM_week" type="number" min="1" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs font-bold" placeholder="Contoh: 52" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Amo</label><input id="dswM_amo" type="text" oninput="validateDswModalState()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Wh <span class="text-rose-600">*</span></label><input id="dswM_wh" list="dswListWh" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold" /><datalist id="dswListWh"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Program Name <span class="text-rose-600">*</span></label><input id="dswM_program_name" list="dswListProg" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /><datalist id="dswListProg"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Gimmick Name <span class="text-rose-600">*</span></label><input id="dswM_gimmick_name" list="dswListGim" oninput="validateDswModalState()" onchange="syncDswMasterRef(true)" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /><datalist id="dswListGim"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Open Stock (Default: Remaining Budget)</label><input id="dswM_open_stock" type="number" step="any" oninput="recalcDswModal(); validateDswModalState();" class="w-full px-2 py-1 bg-white border border-sky-400 rounded-xs font-bold" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Weekly Request</label><input id="dswM_weekly_request" type="number" step="any" oninput="recalcDswModal(); validateDswModalState();" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Weekly Realization</label><input id="dswM_weekly_realization" type="number" step="any" oninput="recalcDswModal(); validateDswModalState();" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Weekly Return</label><input id="dswM_weekly_return" type="number" step="any" oninput="recalcDswModal(); validateDswModalState();" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Stock Opname (Auto)</label><input id="dswM_stock_opname" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Weekly Remaining (Auto)</label><input id="dswM_weekly_remaining" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Weekly Gap (Auto)</label><input id="dswM_weekly_gap" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs text-slate-700" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Closing Stock (Manual)</label><input id="dswM_closing_stock" type="number" step="any" oninput="validateDswModalState()" onchange="validateDswModalState()" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800" /></div>
              <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-0.5">Status / Balance / Input Status</label><div id="dswM_badges" class="px-2 py-1 bg-white border border-slate-300 rounded-xs text-[10px]">-</div></div>
            </div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-between gap-2">
            <span class="text-[10px] text-slate-500 font-semibold"><span class="text-rose-600 font-bold">*</span> Wajib diisi &amp; ada perubahan data sebelum Save</span>
            <div class="flex items-center gap-2">
              <button type="button" onclick="closeDswModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="dswSaveBtn" disabled onclick="saveDswForm()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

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
    const opname = open - real + ret;
    const rem = req - real - ret;
    const gap = req - (real + rem + ret);
    const st = opname > 0 ? 'Available' : 'Out Of Stock';
    const bal = gap === 0 ? 'Match' : 'Unmatch';
    document.getElementById('dswM_stock_opname').value = opname;
    document.getElementById('dswM_weekly_remaining').value = rem;
    document.getElementById('dswM_weekly_gap').value = gap;
    updateDswModalGapColor(gap);
    const bEl = document.getElementById('dswM_badges');
    if (bEl) bEl.innerHTML = `${badgeHtml(st, 'status')} ${badgeHtml(bal, 'balance')} ${badgeHtml(bal, 'balance')}`;
  };

  window.openDswModal = function (id) {
    dswEditingId = id || null;
    const row = dswEditingId ? dswRows.find(r => Number(r.id) === Number(dswEditingId)) : null;
    document.getElementById('dswModalTitle').textContent = row ? `✏️ Edit Dep. Stock Weekly #${row.id}` : '+ Add Dep. Stock Weekly';

    const currentWeek = getCurrentWeekNumber();
    const missingAvail = !row ? getMissingAvailableFromMaster(currentWeek) : [];
    const sourceForList = missingAvail.length > 0 ? missingAvail : dswMasterRef;

    const fillList = (idEl, arr) => {
      const dl = document.getElementById(idEl);
      if (!dl) return;
      dl.innerHTML = Array.from(new Set(arr.filter(Boolean))).sort().map(v => `<option value="${esc(v)}"></option>`).join('');
    };
    fillList('dswListWh', sourceForList.map(r => r.wh));
    fillList('dswListProg', sourceForList.map(r => r.program_name));
    fillList('dswListGim', sourceForList.map(r => r.gimmick_name));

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

    // Simpan snapshot awal & pastikan tombol Save selalu abu-abu saat modal baru dibuka
    dswInitialSnapshot = getDswFormSnapshot();
    setDswSaveEnabled(false);

    const m = document.getElementById('dswModal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };

  window.closeDswModal = function () {
    dswInitialSnapshot = '';
    setDswSaveEnabled(false);
    const m = document.getElementById('dswModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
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
      weekly_request: Number(document.getElementById('dswM_weekly_request').value || 0),
      weekly_realization: Number(document.getElementById('dswM_weekly_realization').value || 0),
      weekly_return: Number(document.getElementById('dswM_weekly_return').value || 0),
      closing_stock: Number(document.getElementById('dswM_closing_stock').value || 0)
    };

    setDswSaveEnabled(false);
    try {
      const resp = await fetch(dswEditingId ? `${API_URL}/${dswEditingId}` : API_URL, {
        method: dswEditingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SYNC_TOKEN}` },
        body: JSON.stringify(payload)
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) throw new Error(res.message || `HTTP ${resp.status}`);
      window.closeDswModal();
      if (typeof showToast === 'function') {
        showToast(dswEditingId ? 'Weekly diperbarui & Stock Reservation tersinkron!' : 'Weekly ditambahkan & Stock Reservation tersinkron!', 'success');
      }
      await window.loadDepStockWeeklyData(false);
    } catch (err) {
      if (typeof showToast === 'function') showToast(err.message, 'error');
      window.validateDswModalState();
    }
  };

  window.loadDepStockWeeklyData = async function (showNotif = false) {
    const ov = document.getElementById('dswLoadingOverlay');
    if (ov) ov.classList.remove('hidden');
    try {
      const [wResp, rResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${RES_API_URL}?_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      const wJson = await wResp.json();
      const rJson = rResp.ok ? await rResp.json() : { rows: [] };
      dswRows = Array.isArray(wJson.rows) ? wJson.rows : [];
      dswMasterRef = Array.isArray(rJson.rows) ? rJson.rows : [];

      updateAddStockButtonVisibility();

      populateSelect('dswF_amo', dswRows.map(r => r.amo));
      populateSelect('dswF_wh', dswRows.map(r => r.wh));
      populateSelect('dswF_program', dswRows.map(r => r.program_name));
      populateSelect('dswF_gimmick', dswRows.map(r => r.gimmick_name));
      populateSelect('dswF_week', dswRows.map(r => r.week), 'num');
      populateSelect('dswF_month', dswRows.map(r => (r.ym || normDate(r.date).slice(0, 7))), 'desc');
      window.applyDepStockWeeklyFilters();
      if (showNotif && typeof showToast === 'function') showToast(`Berhasil memuat ${dswRows.length.toLocaleString('id-ID')} baris Dep. Stock Weekly.`, 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error Weekly: ' + err.message, 'error');
    } finally {
      if (ov) ov.classList.add('hidden');
    }
  };

  window.applyDepStockWeeklyFilters = function () {
    const amo = document.getElementById('dswF_amo')?.value || 'ALL';
    const wh = document.getElementById('dswF_wh')?.value || 'ALL';
    const prog = document.getElementById('dswF_program')?.value || 'ALL';
    const gim = document.getElementById('dswF_gimmick')?.value || 'ALL';
    const wk = document.getElementById('dswF_week')?.value || 'ALL';
    const mo = document.getElementById('dswF_month')?.value || 'ALL';
    const startD = (document.getElementById('dswF_startDate')?.value || '').trim();
    const endD = (document.getElementById('dswF_endDate')?.value || '').trim();

    dswFiltered = dswRows.filter(r => {
      const dt = normDate(r.date);
      const ym = r.ym || dt.slice(0, 7);
      if (amo !== 'ALL' && String(r.amo || '') !== amo) return false;
      if (wh !== 'ALL' && String(r.wh || '') !== wh) return false;
      if (prog !== 'ALL' && String(r.program_name || '') !== prog) return false;
      if (gim !== 'ALL' && String(r.gimmick_name || '') !== gim) return false;
      if (wk !== 'ALL' && String(r.week || '') !== wk) return false;
      if (mo !== 'ALL' && ym !== mo) return false;
      if (startD && dt < startD) return false;
      if (endD && dt > endD) return false;
      return true;
    }).sort((a, b) => {
      // 1. PRIORITAS UTAMA: Week terbaru / terbesar selalu paling atas (52, 51, 50, ...)
      const wkDiff = (Number(b.week) || 0) - (Number(a.week) || 0);
      if (wkDiff !== 0) return wkDiff;

      // 2. Di dalam Week yang sama, urut Wh (A–Z)
      const whCmp = String(a.wh || '').localeCompare(String(b.wh || ''), 'id', { sensitivity: 'base' });
      if (whCmp !== 0) return whCmp;

      // 3. Di dalam Wh yang sama, urut Status (A–Z) -> Available dulu baru Out Of Stock
      const statusCmp = String(a.status || '').localeCompare(String(b.status || ''), 'id', { sensitivity: 'base' });
      if (statusCmp !== 0) return statusCmp;

      // 4. Tie-breaker: tanggal terbaru lalu id terbaru
      const dateCmp = normDate(b.date).localeCompare(normDate(a.date));
      if (dateCmp !== 0) return dateCmp;

      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });

    const cnt = document.getElementById('dswCountLabel');
    if (cnt) cnt.textContent = `(${dswFiltered.length.toLocaleString('id-ID')} / ${dswRows.length.toLocaleString('id-ID')} rows)`;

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
    if (!dswFiltered.length) {
      tbody.innerHTML = `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Dep. Stock Weekly yang cocok.</td></tr>`;
      return;
    }

    tbody.innerHTML = dswFiltered.map((r, i) => `
      <tr ondblclick="openDswModal(${Number(r.id)})" class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/80 cursor-pointer" title="Double-click untuk Edit">
        <td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600 align-middle">${i + 1}</td>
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
    `).join('');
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

  window.mountDepStockWeeklyView = async function () {
    injectSection();
    const sec = document.getElementById('tab-dep-stock-weekly');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[SMSRA002M2] Master Program MNT. > Dep. Stock Weekly';
    await window.loadDepStockWeeklyData(false);
  };
})();