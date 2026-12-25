// =========================================================================
// QMAPS MODULE: DEP. STOCK DAILY (#tab-dep-stock-daily) — STANDALONE D1
// File: qmaps/js/dep-stock-daily-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_DEP_STOCK_DAILY_LOADED__) return;
  window.__QMAPS_DEP_STOCK_DAILY_LOADED__ = true;

  const API_URL = '/api/dep_stock_daily';
  const WEEKLY_API_URL = '/api/dep_stock_weekly';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';

  let dsdRows = [];
  let dsdFiltered = [];
  let dsdWeeklyRef = [];
  let dsdEditingId = null;

  const COLUMNS = [
    { key: 'date', label: 'Date', width: '72px', align: 'center' },
    { key: 'week', label: 'Week', width: '38px', align: 'center' },
    { key: 'amo', label: 'Amo', width: '68px', align: 'left', wrap: true },
    { key: 'wh', label: 'Wh', width: '76px', align: 'left', wrap: true },
    { key: 'region', label: 'Region', width: '46px', align: 'center' },
    { key: 'sr_name', label: 'Sr Name', width: '105px', align: 'left', wrap: true },
    { key: 'program_name', label: 'Program Name', width: '115px', align: 'left', wrap: true },
    { key: 'gimmick_name', label: 'Gimmick Name', width: '115px', align: 'left', wrap: true },
    { key: 'request', label: 'Request', width: '50px', align: 'right', isNum: true },
    { key: 'realization', label: 'Realization', width: '56px', align: 'right', isNum: true },
    { key: 'remaining', label: 'Remaining', width: '54px', align: 'right', isNum: true },
    { key: 'return_qty', label: 'Return', width: '46px', align: 'right', isNum: true },
    { key: 'gap', label: 'Gap', width: '40px', align: 'right', isNum: true },
    { key: 'status', label: 'Status', width: '62px', align: 'center', badge: true },
    { key: 'leader_name', label: 'Leader Name', width: '100px', align: 'left', wrap: true }
  ];

  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtNum(v) { return (Number(v) || 0).toLocaleString('id-ID'); }
  function normDate(v) {
    const s = String(v || '').trim().split(' ')[0];
    if (!s || s === '-') return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    return s;
  }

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

  function badgeHtml(val) {
    const s = String(val || '-').trim();
    const ok = /BALANCE|MATCH|OK/i.test(s) && !/UNBALANCE|UNMATCH/i.test(s);
    return `<span class="px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-amber-100 text-amber-800 border-amber-300'} border text-[9px] font-bold">${esc(s)}</span>`;
  }

  function injectSection() {
    if (document.getElementById('tab-dep-stock-daily')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    const sec = document.createElement('section');
    sec.id = 'tab-dep-stock-daily';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📆 Dep. Stock Daily (Cloudflare D1)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="loadDepStockDailyData(true)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer">🔍 Inquiry</button>
          <button type="button" onclick="openDsdModal(null)" class="px-2.5 py-1 bg-[#0284C7] hover:bg-sky-700 text-white border border-sky-700 text-[10px] font-bold rounded-xs cursor-pointer">+ Add Stock</button>
          <button type="button" onclick="exportDepStockDailyExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button>
          <button type="button" onclick="printDepStockDailyPdf()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Pdf / Print</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
        </div>
      </div>

      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Amo</label><select id="dsdF_amo" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Region</label><select id="dsdF_region" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Program Name</label><select id="dsdF_program" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Start Date</label><input id="dsdF_startDate" type="date" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Week</label><select id="dsdF_week" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>

        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Wh</label><select id="dsdF_wh" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Leader Name</label><select id="dsdF_leader" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Gimmick Name</label><select id="dsdF_gimmick" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">End Date</label><input id="dsdF_endDate" type="date" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Month</label><select id="dsdF_month" onchange="applyDepStockDailyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Daily</span>
          <span id="dsdCountLabel" class="font-semibold text-slate-600">(0 rows)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit • Urut: terbaru paling atas</span>
        </div>
        <div id="dsdKpiWrap" class="flex items-center gap-2 text-[10px] font-bold"></div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dsdLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2">
          <div class="w-6 h-6 rounded-full border-3 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-bold text-[#2B547E]">Memuat Dep. Stock Daily...</span>
        </div>
        <div class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[9.5px]">
            <thead class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300">
              <tr>
                <th style="width:32px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] whitespace-normal leading-tight align-middle">No</th>
                ${COLUMNS.map(c => `<th style="width:${c.width};" class="border-r border-slate-300 px-1 py-1.5 text-${c.align} whitespace-normal leading-tight align-middle break-words">${esc(c.label)}</th>`).join('')}
              </tr>
            </thead>
            <tbody id="dsdTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Klik <b>Inquiry</b> untuk memuat data...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Modal Add / Edit Dep. Stock Daily -->
      <div id="dsdModal" onclick="closeDsdModal()" class="hidden fixed inset-0 z-[1400] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-2xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between">
            <span id="dsdModalTitle" class="text-[12px] font-extrabold">+ Add Dep. Stock Daily</span>
            <button type="button" onclick="closeDsdModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div class="p-3.5 bg-[#F8FAFC] space-y-2.5 max-h-[75vh] overflow-y-auto text-[11px]">
            <div id="dsdRefBanner" class="hidden px-2.5 py-1.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-900 font-semibold text-[10px]"></div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="block font-bold text-slate-700 mb-0.5">Date</label><input id="dsdM_date" type="date" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Week</label><input id="dsdM_week" type="number" min="1" onchange="syncDsdWeeklyRef()" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Amo</label><input id="dsdM_amo" type="text" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Wh</label><input id="dsdM_wh" list="dsdListWh" onchange="syncDsdWeeklyRef()" class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold" /><datalist id="dsdListWh"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Region</label><input id="dsdM_region" list="dsdListReg" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs uppercase font-bold" /><datalist id="dsdListReg"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Sr Name</label><input id="dsdM_sr_name" type="text" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Leader Name</label><input id="dsdM_leader_name" list="dsdListLdr" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /><datalist id="dsdListLdr"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Program Name</label><input id="dsdM_program_name" list="dsdListProg" onchange="syncDsdWeeklyRef()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /><datalist id="dsdListProg"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Gimmick Name</label><input id="dsdM_gimmick_name" list="dsdListGim" onchange="syncDsdWeeklyRef()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /><datalist id="dsdListGim"></datalist></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Request</label><input id="dsdM_request" type="number" step="any" oninput="recalcDsdModal()" class="w-full px-2 py-1 bg-white border border-sky-400 rounded-xs font-bold" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Realization</label><input id="dsdM_realization" type="number" step="any" oninput="recalcDsdModal()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Return</label><input id="dsdM_return_qty" type="number" step="any" oninput="recalcDsdModal()" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Remaining (Auto)</label><input id="dsdM_remaining" type="number" readonly class="w-full px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs" /></div>
              <div><label class="block font-bold text-slate-700 mb-0.5">Gap (Auto) / Status</label><div class="flex items-center gap-2"><input id="dsdM_gap" type="number" readonly class="w-20 px-2 py-1 bg-slate-100 border border-slate-300 rounded-xs" /><span id="dsdM_statusBadge">-</span></div></div>
            </div>
          </div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-end gap-2">
            <button type="button" onclick="closeDsdModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Batal</button>
            <button type="button" id="dsdSaveBtn" onclick="saveDsdForm()" class="px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer">💾 Simpan</button>
          </div>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  window.syncDsdWeeklyRef = function () {
    const wh = String(document.getElementById('dsdM_wh')?.value || '').trim().toUpperCase();
    const wk = String(document.getElementById('dsdM_week')?.value || '').trim();
    const prog = String(document.getElementById('dsdM_program_name')?.value || '').trim().toUpperCase();
    const gim = String(document.getElementById('dsdM_gimmick_name')?.value || '').trim().toUpperCase();
    const banner = document.getElementById('dsdRefBanner');
    const match = dsdWeeklyRef.find(r =>
      String(r.wh || '').trim().toUpperCase() === wh &&
      String(r.week || '').trim() === wk &&
      String(r.program_name || '').trim().toUpperCase() === prog &&
      String(r.gimmick_name || '').trim().toUpperCase() === gim
    );
    if (match && banner) {
      banner.classList.remove('hidden');
      banner.innerHTML = `📌 Referensi Dep. Stock Weekly (Week ${esc(match.week)}): Open Stock <b>${fmtNum(match.open_stock)}</b> | Weekly Request <b>${fmtNum(match.weekly_request)}</b> | <b>Weekly Remaining: ${fmtNum(match.weekly_remaining)}</b>`;
      if (!dsdEditingId && !document.getElementById('dsdM_amo').value) {
        document.getElementById('dsdM_amo').value = match.amo || 'Banjarmasin';
      }
    } else if (banner) {
      banner.classList.add('hidden');
    }
    window.recalcDsdModal();
  };

  window.recalcDsdModal = function () {
    const req = Number(document.getElementById('dsdM_request')?.value || 0);
    const real = Number(document.getElementById('dsdM_realization')?.value || 0);
    const ret = Number(document.getElementById('dsdM_return_qty')?.value || 0);
    const rem = req - real - ret;
    const gap = req - (real + rem + ret);
    document.getElementById('dsdM_remaining').value = rem;
    document.getElementById('dsdM_gap').value = gap;
    const sb = document.getElementById('dsdM_statusBadge');
    if (sb) sb.innerHTML = badgeHtml(gap === 0 ? 'Balance' : 'Unbalance');
  };

  window.openDsdModal = function (id) {
    dsdEditingId = id || null;
    const row = dsdEditingId ? dsdRows.find(r => Number(r.id) === Number(dsdEditingId)) : null;
    document.getElementById('dsdModalTitle').textContent = row ? `✏️ Edit Dep. Stock Daily #${row.id}` : '+ Add Dep. Stock Daily';

    const fillList = (idEl, arr) => {
      const dl = document.getElementById(idEl);
      if (!dl) return;
      dl.innerHTML = Array.from(new Set(arr.filter(Boolean))).sort().map(v => `<option value="${esc(v)}"></option>`).join('');
    };
    fillList('dsdListWh', dsdWeeklyRef.map(r => r.wh));
    fillList('dsdListProg', dsdWeeklyRef.map(r => r.program_name));
    fillList('dsdListGim', dsdWeeklyRef.map(r => r.gimmick_name));
    fillList('dsdListReg', dsdRows.map(r => r.region));
    fillList('dsdListLdr', dsdRows.map(r => r.leader_name));

    const def = row || {
      date: new Date().toISOString().slice(0, 10),
      week: Math.max(1, ...dsdWeeklyRef.map(x => Number(x.week) || 0)),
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
    document.getElementById('dsdM_date').value = normDate(def.date);
    document.getElementById('dsdM_week').value = def.week ?? '';
    document.getElementById('dsdM_amo').value = def.amo ?? '';
    document.getElementById('dsdM_wh').value = def.wh ?? '';
    document.getElementById('dsdM_region').value = def.region ?? '';
    document.getElementById('dsdM_sr_name').value = def.sr_name ?? '';
    document.getElementById('dsdM_leader_name').value = def.leader_name ?? '';
    document.getElementById('dsdM_program_name').value = def.program_name ?? '';
    document.getElementById('dsdM_gimmick_name').value = def.gimmick_name ?? '';
    document.getElementById('dsdM_request').value = def.request ?? 0;
    document.getElementById('dsdM_realization').value = def.realization ?? 0;
    document.getElementById('dsdM_return_qty').value = def.return_qty ?? 0;
    window.syncDsdWeeklyRef();

    const m = document.getElementById('dsdModal');
    if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };

  window.closeDsdModal = function () {
    const m = document.getElementById('dsdModal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  };

  window.saveDsdForm = async function () {
    const payload = {
      date: document.getElementById('dsdM_date').value,
      week: document.getElementById('dsdM_week').value,
      amo: document.getElementById('dsdM_amo').value.trim(),
      wh: document.getElementById('dsdM_wh').value.trim(),
      region: document.getElementById('dsdM_region').value.trim().toUpperCase(),
      sr_name: document.getElementById('dsdM_sr_name').value.trim(),
      leader_name: document.getElementById('dsdM_leader_name').value.trim(),
      program_name: document.getElementById('dsdM_program_name').value.trim(),
      gimmick_name: document.getElementById('dsdM_gimmick_name').value.trim(),
      request: Number(document.getElementById('dsdM_request').value || 0),
      realization: Number(document.getElementById('dsdM_realization').value || 0),
      return_qty: Number(document.getElementById('dsdM_return_qty').value || 0)
    };
    const btn = document.getElementById('dsdSaveBtn');
    if (btn) btn.disabled = true;
    try {
      const resp = await fetch(dsdEditingId ? `${API_URL}/${dsdEditingId}` : API_URL, {
        method: dsdEditingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SYNC_TOKEN}` },
        body: JSON.stringify(payload)
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) throw new Error(res.message || `HTTP ${resp.status}`);
      window.closeDsdModal();
      if (typeof showToast === 'function') showToast(dsdEditingId ? 'Daily diperbarui, Weekly & Reservation tersinkron!' : 'Daily ditambahkan, Weekly & Reservation tersinkron!', 'success');
      await window.loadDepStockDailyData(false);
    } catch (err) {
      if (typeof showToast === 'function') showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.loadDepStockDailyData = async function (showNotif = false) {
    const ov = document.getElementById('dsdLoadingOverlay');
    if (ov) ov.classList.remove('hidden');
    try {
      const [dResp, wResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${WEEKLY_API_URL}?_t=${Date.now()}`, { cache: 'no-store' })
      ]);
      const dJson = await dResp.json();
      const wJson = wResp.ok ? await wResp.json() : { rows: [] };
      dsdRows = Array.isArray(dJson.rows) ? dJson.rows : [];
      dsdWeeklyRef = Array.isArray(wJson.rows) ? wJson.rows : [];

      populateSelect('dsdF_amo', dsdRows.map(r => r.amo));
      populateSelect('dsdF_wh', dsdRows.map(r => r.wh));
      populateSelect('dsdF_region', dsdRows.map(r => r.region));
      populateSelect('dsdF_leader', dsdRows.map(r => r.leader_name));
      populateSelect('dsdF_program', dsdRows.map(r => r.program_name));
      populateSelect('dsdF_gimmick', dsdRows.map(r => r.gimmick_name));
      populateSelect('dsdF_week', dsdRows.map(r => r.week), 'num');
      populateSelect('dsdF_month', dsdRows.map(r => (r.ym || normDate(r.date).slice(0, 7))), 'desc');
      window.applyDepStockDailyFilters();
      if (showNotif && typeof showToast === 'function') showToast(`Berhasil memuat ${dsdRows.length.toLocaleString('id-ID')} baris Dep. Stock Daily.`, 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error Daily: ' + err.message, 'error');
    } finally {
      if (ov) ov.classList.add('hidden');
    }
  };

  window.applyDepStockDailyFilters = function () {
    const amo = document.getElementById('dsdF_amo')?.value || 'ALL';
    const wh = document.getElementById('dsdF_wh')?.value || 'ALL';
    const reg = document.getElementById('dsdF_region')?.value || 'ALL';
    const ldr = document.getElementById('dsdF_leader')?.value || 'ALL';
    const prog = document.getElementById('dsdF_program')?.value || 'ALL';
    const gim = document.getElementById('dsdF_gimmick')?.value || 'ALL';
    const wk = document.getElementById('dsdF_week')?.value || 'ALL';
    const mo = document.getElementById('dsdF_month')?.value || 'ALL';
    const startD = (document.getElementById('dsdF_startDate')?.value || '').trim();
    const endD = (document.getElementById('dsdF_endDate')?.value || '').trim();

    dsdFiltered = dsdRows.filter(r => {
      const dt = normDate(r.date);
      const ym = r.ym || dt.slice(0, 7);
      if (amo !== 'ALL' && String(r.amo || '') !== amo) return false;
      if (wh !== 'ALL' && String(r.wh || '') !== wh) return false;
      if (reg !== 'ALL' && String(r.region || '') !== reg) return false;
      if (ldr !== 'ALL' && String(r.leader_name || '') !== ldr) return false;
      if (prog !== 'ALL' && String(r.program_name || '') !== prog) return false;
      if (gim !== 'ALL' && String(r.gimmick_name || '') !== gim) return false;
      if (wk !== 'ALL' && String(r.week || '') !== wk) return false;
      if (mo !== 'ALL' && ym !== mo) return false;
      if (startD && dt < startD) return false;
      if (endD && dt > endD) return false;
      return true;
    }).sort((a, b) => {
      const cmp = normDate(b.date).localeCompare(normDate(a.date));
      if (cmp !== 0) return cmp;
      const wCmp = (Number(a.week) || 0) - (Number(b.week) || 0);
      if (wCmp !== 0) return wCmp;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });

    const cnt = document.getElementById('dsdCountLabel');
    if (cnt) cnt.textContent = `(${dsdFiltered.length.toLocaleString('id-ID')} / ${dsdRows.length.toLocaleString('id-ID')} rows)`;

    const kpi = document.getElementById('dsdKpiWrap');
    if (kpi) {
      const req = dsdFiltered.reduce((a, b) => a + (Number(b.request) || 0), 0);
      const real = dsdFiltered.reduce((a, b) => a + (Number(b.realization) || 0), 0);
      const rem = dsdFiltered.reduce((a, b) => a + (Number(b.remaining) || 0), 0);
      kpi.innerHTML = `
        <span class="px-2 py-0.5 rounded-xs bg-sky-100 text-sky-800 border border-sky-300">Req: ${fmtNum(req)}</span>
        <span class="px-2 py-0.5 rounded-xs bg-indigo-100 text-indigo-800 border border-indigo-300">Real: ${fmtNum(real)}</span>
        <span class="px-2 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-300">Rem: ${fmtNum(rem)}</span>
      `;
    }

    const tbody = document.getElementById('dsdTableBody');
    if (!tbody) return;
    if (!dsdFiltered.length) {
      tbody.innerHTML = `<tr><td colspan="${COLUMNS.length + 1}" class="py-10 text-center text-slate-400">Tidak ada data Dep. Stock Daily yang cocok.</td></tr>`;
      return;
    }

    tbody.innerHTML = dsdFiltered.map((r, i) => `
      <tr ondblclick="openDsdModal(${Number(r.id)})" class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/80 cursor-pointer" title="Double-click untuk Edit">
        <td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600 align-middle">${i + 1}</td>
        ${COLUMNS.map(c => {
          const raw = r[c.key];
          const content = c.badge ? badgeHtml(raw) : (c.isNum ? fmtNum(raw) : esc(raw || '-'));
          const wCls = c.wrap ? 'whitespace-normal break-words leading-tight' : 'whitespace-nowrap';
          return `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${wCls}" title="${esc(raw ?? '-')}">${content}</td>`;
        }).join('')}
      </tr>
    `).join('');
  };

  window.exportDepStockDailyExcel = async function () {
    if (!dsdFiltered.length) return;
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;
    const sheetData = [['No', ...COLUMNS.map(c => c.label)], ...dsdFiltered.map((r, i) => [i + 1, ...COLUMNS.map(c => r[c.key] ?? '')])];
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
    const trs = dsdFiltered.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td>${COLUMNS.map(c => `<td style="text-align:${c.align};">${c.isNum ? fmtNum(r[c.key]) : esc(r[c.key] || '-')}</td>`).join('')}</tr>`).join('');
    win.document.write(`<!doctype html><html><head><title>Dep. Stock Daily</title><style>@page{size:landscape;margin:8mm;}body{font-family:Arial,sans-serif;font-size:8.5px;}h2{margin:0 0 6px;color:#1E3A5F;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #999;padding:3px 4px;}th{background:#1E3A5F;color:#fff;}tr:nth-child(even) td{background:#f3f6fa;}</style></head><body><h2>Q-MAPS — Dep. Stock Daily</h2><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>`);
    win.document.close();
  };

  window.mountDepStockDailyView = async function () {
    injectSection();
    const sec = document.getElementById('tab-dep-stock-daily');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[SMSRA002M3] Master Program MNT. > Dep. Stock Daily';
    await window.loadDepStockDailyData(false);
  };
})();