// =========================================================================
// QMAPS MODULE: DEP. STOCK WEEKLY (#tab-dep-stock-weekly) — STANDALONE D1
// File: qmaps/js/dep-stock-weekly-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_DEP_STOCK_WEEKLY_LOADED__) return;
  window.__QMAPS_DEP_STOCK_WEEKLY_LOADED__ = true;

  const API_URL = '/api/dep_stock_weekly';
  let dswRows = [];
  let dswFiltered = [];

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
    { key: 'status', label: 'Status', width: '70px', align: 'center', badge: 'status' },
    { key: 'balance', label: 'Balance', width: '56px', align: 'center', badge: 'balance' },
    { key: 'input_status', label: 'Input Status', width: '56px', align: 'center', badge: 'balance' }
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

  function populateSelect(id, values, sortDesc = false) {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value || 'ALL';
    const uniq = Array.from(new Set(values.map(x => String(x || '').trim()).filter(Boolean)));
    uniq.sort((a, b) => sortDesc ? b.localeCompare(a) : a.localeCompare(b));
    sel.innerHTML = '<option value="ALL">ALL</option>' + uniq.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    if (uniq.includes(prev)) sel.value = prev;
  }

  function badgeHtml(val, type) {
    const s = String(val || '-').trim();
    const u = s.toUpperCase();
    if (type === 'status') {
      const ok = u.includes('AVAILABLE') || u.includes('BALANCE') || u.includes('MATCH');
      return `<span class="px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-rose-100 text-rose-700 border-rose-300'} border text-[9px] font-bold">${esc(s)}</span>`;
    }
    const ok = u === 'MATCH';
    return `<span class="px-1.5 py-0.5 rounded-xs ${ok ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-amber-100 text-amber-800 border-amber-300'} border text-[9px] font-bold">${esc(s)}</span>`;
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
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="loadDepStockWeeklyData(true)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer">🔍 Inquiry</button>
          <button type="button" onclick="exportDepStockWeeklyExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Excel</button>
          <button type="button" onclick="printDepStockWeeklyPdf()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer">Pdf / Print</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
        </div>
      </div>

      <!-- Filter Bar 2 baris x 5 kolom -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Amo</label><select id="dswF_amo" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Region</label><select id="dswF_region" disabled title="Tidak tersedia di tabel Weekly" class="w-full px-1 py-0.5 bg-slate-100 border border-slate-300 rounded-xs text-slate-400"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Program Name</label><select id="dswF_program" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Start Date</label><input id="dswF_startDate" type="date" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Week</label><select id="dswF_week" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>

        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">Wh</label><select id="dswF_wh" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Leader Name</label><select id="dswF_leader" disabled title="Tidak tersedia di tabel Weekly" class="w-full px-1 py-0.5 bg-slate-100 border border-slate-300 rounded-xs text-slate-400"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-20 text-right font-semibold shrink-0">Gimmick Name</label><select id="dswF_gimmick" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1"><label class="w-16 text-right font-semibold shrink-0">End Date</label><input id="dswF_endDate" type="date" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold" /></div>
        <div class="flex items-center gap-1"><label class="w-12 text-right font-semibold shrink-0">Month</label><select id="dswF_month" onchange="applyDepStockWeeklyFilters()" class="w-full px-1 py-0.5 bg-white border border-slate-300 rounded-xs"><option value="ALL">ALL</option></select></div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Weekly</span>
          <span id="dswCountLabel" class="font-semibold text-slate-600">(0 rows)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Urut: tanggal terbaru paling atas</span>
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
    `;
    mainEl.appendChild(sec);
  }

  window.loadDepStockWeeklyData = async function (showNotif = false) {
    const ov = document.getElementById('dswLoadingOverlay');
    if (ov) ov.classList.remove('hidden');
    try {
      const resp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      if (!json || !json.success) throw new Error(json?.message || 'Gagal mengambil data.');
      dswRows = Array.isArray(json.rows) ? json.rows : [];
      populateSelect('dswF_amo', dswRows.map(r => r.amo));
      populateSelect('dswF_wh', dswRows.map(r => r.wh));
      populateSelect('dswF_program', dswRows.map(r => r.program_name));
      populateSelect('dswF_gimmick', dswRows.map(r => r.gimmick_name));
      populateSelect('dswF_week', dswRows.map(r => r.week));
      populateSelect('dswF_month', dswRows.map(r => (r.ym || normDate(r.date).slice(0, 7))), true);
      window.applyDepStockWeeklyFilters();
      if (showNotif && typeof showToast === 'function') {
        showToast(`Berhasil memuat ${dswRows.length.toLocaleString('id-ID')} baris Dep. Stock Weekly.`, 'success');
      }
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
      const cmp = normDate(b.date).localeCompare(normDate(a.date));
      if (cmp !== 0) return cmp;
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
      <tr class="${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'} hover:bg-blue-50/80">
        <td class="border-r border-slate-200 px-1 py-1 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600 align-middle">${i + 1}</td>
        ${COLUMNS.map(c => {
          const raw = r[c.key];
          const content = c.badge ? badgeHtml(raw, c.badge) : (c.isNum ? fmtNum(raw) : esc(raw || '-'));
          const wCls = c.wrap ? 'whitespace-normal break-words leading-tight' : 'whitespace-nowrap';
          return `<td class="border-r border-slate-200 px-1 py-1 text-${c.align} align-middle ${wCls}" title="${esc(raw ?? '-')}">${content}</td>`;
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
    const trs = dswFiltered.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td>${COLUMNS.map(c => `<td style="text-align:${c.align};">${c.isNum ? fmtNum(r[c.key]) : esc(r[c.key] || '-')}</td>`).join('')}</tr>`).join('');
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