// =========================================================================
// QMAPS MODULE: REPORT MNT. -> CM EC REPORT (LIVE GOOGLE SHEET)
// File: qmaps/js/cm-ec-report-view.js
// Data Source: Spreadsheet CM EC Report (Tab: Sheet1)
// =========================================================================
(function () {
  window.__QMAPS_CM_EC_REPORT_LOADED__ = true;

  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const CM_EC_TAB_NAME = 'Sheet1';
  const ROW_HEIGHT_PX = 28;

  const cmState = {
    rawRecords: [],
    filteredRecords: [],
    hasQueried: false,
    vScrollRaf: null,
    lastVRange: { start: -1, end: -1, total: -1 }
  };

  const CM_EC_COLUMNS = [
    { key: 'Sales Date', label: 'Sales Date', width: '78px', align: 'center', type: 'date' },
    { key: 'Org. Code', label: 'Org. Code', width: '68px', align: 'center', type: 'text' },
    { key: 'Org. Name', label: 'Org. Name', width: '92px', align: 'left', type: 'text' },
    { key: 'Region Code', label: 'Reg', width: '48px', align: 'center', type: 'text' },
    { key: 'Employee ID', label: 'Emp. ID', width: '74px', align: 'center', type: 'text' },
    { key: 'Employee Name', label: 'Employee Name', width: '148px', align: 'left', type: 'text' },
    { key: 'Tetap outlet', label: 'Tetap', width: '54px', align: 'right', type: 'int' },
    { key: 'CM(Tetap)(1)', label: 'CM Tetap(1)', width: '68px', align: 'right', type: 'int' },
    { key: 'EC(Tetap)(2)', label: 'EC Tetap(2)', width: '68px', align: 'right', type: 'int' },
    { key: 'CM(Dummy)(3)', label: 'CM Dummy(3)', width: '72px', align: 'right', type: 'int' },
    { key: 'EC(Dummy)(4)', label: 'EC Dummy(4)', width: '72px', align: 'right', type: 'int' },
    { key: 'CM Total (1+3)', label: 'CM Total', width: '64px', align: 'right', type: 'int', bold: true },
    { key: 'EC Total (2+4)', label: 'EC Total', width: '64px', align: 'right', type: 'int', bold: true },
    { key: '_strikeRate', label: 'EC/CM %', width: '64px', align: 'center', type: 'pct' },
    { key: 'Channel(High)', label: 'Ch. High', width: '62px', align: 'center', type: 'text' },
    { key: 'Channel(Mid)', label: 'Ch. Mid', width: '78px', align: 'left', type: 'text' },
    { key: 'Channel(Low)', label: 'Ch. Low', width: '78px', align: 'left', type: 'text' },
    { key: 'Sales Qty.', label: 'Sales Qty', width: '72px', align: 'right', type: 'int', bold: true },
    { key: 'Sales Price', label: 'Sales Price', width: '96px', align: 'right', type: 'int', bold: true }
  ];

  function parseNum(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const s = String(val ?? '').trim();
    if (!s) return 0;
    const cleaned = /,\d{1,4}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function normalizeDateParts(raw) {
    const s = String(raw || '').trim();
    if (!s) return { display: '-', iso: '' };

    const gvizMatch = s.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)/i);
    if (gvizMatch) {
      const y = gvizMatch[1];
      const m = String(Number(gvizMatch[2]) + 1).padStart(2, '0');
      const d = String(Number(gvizMatch[3])).padStart(2, '0');
      return { display: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}` };
    }

    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const y = isoMatch[1];
      const m = isoMatch[2].padStart(2, '0');
      const d = isoMatch[3].padStart(2, '0');
      return { display: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}` };
    }

    // Format Google Sheets US M/D/YYYY (misal 1/2/2026 = 2 Jan 2026)
    const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (slashMatch) {
      const m = slashMatch[1].padStart(2, '0');
      const d = slashMatch[2].padStart(2, '0');
      const y = slashMatch[3];
      return { display: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}` };
    }

    return { display: s, iso: '' };
  }

  function injectCmEcSection() {
    if (document.getElementById('tab-cmecreport')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-cmecreport';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] font-extrabold text-[#2B547E]">📊 CM EC Report</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="cmEcInquiryBtn" onclick="runCmEcReportInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="cmEcInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="exportCmEcReportCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="resetCmEcReportState(); switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Org.</label>
          <select id="cmEcFilterOrg" onchange="filterCmEcReportRows()" class="w-full px-1.5 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800">
            <option value="ALL">ALL</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Region</label>
          <select id="cmEcFilterReg" onchange="filterCmEcReportRows()" class="w-full px-1.5 py-1 bg-white border border-slate-300 rounded-xs text-slate-800">
            <option value="ALL">ALL</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Channel</label>
          <select id="cmEcFilterCh" onchange="filterCmEcReportRows()" class="w-full px-1.5 py-1 bg-white border border-slate-300 rounded-xs text-slate-800">
            <option value="ALL">ALL</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Date From</label>
          <input type="date" id="cmEcFilterDateFrom" onchange="filterCmEcReportRows()" class="w-full px-1.5 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Date To</label>
          <input type="date" id="cmEcFilterDateTo" onchange="filterCmEcReportRows()" class="w-full px-1.5 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Salesman</label>
          <input type="text" id="cmEcFilterEmp" oninput="filterCmEcReportRows()" placeholder="NIK / Nama..." class="w-full px-1.5 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
      </div>

      <!-- Baris Summary KPI -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>CM EC Report</span>
          <span id="cmEcShowingLabel" class="ml-1 font-semibold text-slate-600">(0 rows loaded)</span>
        </div>
        <div id="cmEcSummaryPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-700">
          Tetap: 0 • CM Total: 0 • EC Total: 0 • Qty: 0 • Sales Price: 0
        </div>
      </div>

      <!-- Frame Tabel Utama -->
      <div class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="cmEcLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Loading CM EC Report from Google Sheet...</span>
        </div>

        <div id="cmEcTableScrollWrap" onscroll="onCmEcVirtualScroll()" class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[10px]">
            <thead id="cmEcTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="cmEcTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td colspan="${CM_EC_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data CM EC Report...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(section);

    const thead = document.getElementById('cmEcTableHead');
    if (thead) {
      thead.innerHTML = `<tr>${CM_EC_COLUMNS.map(col =>
        `<th style="width:${col.width};min-width:${col.width};text-align:${col.align};" class="px-1 py-1.5 border-r border-slate-300 whitespace-normal leading-tight">${col.label}</th>`
      ).join('')}</tr>`;
    }
  }

  async function fetchCmEcFromGoogleSheet() {
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${CM_EC_SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(CM_EC_TAB_NAME)}&headers=1&_t=${Date.now()}`;
    const res = await fetch(gvizUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);

    const txt = await res.text();
    const match = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
    if (!match) {
      throw new Error('Spreadsheet CM EC Report belum dibuka akses Viewer (Anyone with the link).');
    }

    const parsed = JSON.parse(match[1]);
    if (parsed.status === 'error') {
      throw new Error((parsed.errors?.[0]?.detailed_message) || 'Gagal membaca tab Sheet1');
    }

    const rows = parsed.table?.rows || [];
    const results = [];

    for (let i = 0; i < rows.length; i++) {
      const c = rows[i].c || [];
      const val = (idx) => (c[idx] ? (c[idx].f ?? c[idx].v ?? '') : '');
      const rawDate = val(0);
      const orgName = String(val(2) || '').trim();
      if (!rawDate && !orgName) continue;

      const dt = normalizeDateParts(rawDate);
      const cmTot = parseNum(val(11));
      const ecTot = parseNum(val(12));
      const strikePct = cmTot > 0 ? Math.round((ecTot / cmTot) * 100) : 0;

      results.push({
        'Sales Date': dt.display,
        '_isoDate': dt.iso,
        'Org. Code': String(val(1) || '').trim(),
        'Org. Name': orgName,
        'Region Code': String(val(3) || '').trim(),
        'Employee ID': String(val(4) || '').trim(),
        'Employee Name': String(val(5) || '').trim(),
        'Tetap outlet': parseNum(val(6)),
        'CM(Tetap)(1)': parseNum(val(7)),
        'EC(Tetap)(2)': parseNum(val(8)),
        'CM(Dummy)(3)': parseNum(val(9)),
        'EC(Dummy)(4)': parseNum(val(10)),
        'CM Total (1+3)': cmTot,
        'EC Total (2+4)': ecTot,
        '_strikeRate': strikePct,
        'Channel(High)': String(val(13) || '').trim(),
        'Channel(Mid)': String(val(14) || '').trim(),
        'Channel(Low)': String(val(15) || '').trim(),
        'Sales Qty.': parseNum(val(16)),
        'Sales Price': parseNum(val(17))
      });
    }

    cmState.rawRecords = results;
    populateCmEcFilters(results);
    return results;
  }

  function populateCmEcFilters(rows) {
    const orgSet = new Set();
    const regSet = new Set();
    const chSet = new Set();

    rows.forEach(r => {
      if (r['Org. Name']) orgSet.add(r['Org. Name']);
      if (r['Region Code']) regSet.add(r['Region Code']);
      if (r['Channel(Mid)']) chSet.add(r['Channel(Mid)']);
    });

    const fillSelect = (id, set) => {
      const el = document.getElementById(id);
      if (!el) return;
      const cur = el.value;
      el.innerHTML = `<option value="ALL">ALL</option>` +
        Array.from(set).sort().map(v => `<option value="${v}">${v}</option>`).join('');
      if (Array.from(set).includes(cur)) el.value = cur;
    };

    fillSelect('cmEcFilterOrg', orgSet);
    fillSelect('cmEcFilterReg', regSet);
    fillSelect('cmEcFilterCh', chSet);
  }

  window.filterCmEcReportRows = function () {
    const fOrg = document.getElementById('cmEcFilterOrg')?.value || 'ALL';
    const fReg = document.getElementById('cmEcFilterReg')?.value || 'ALL';
    const fCh = document.getElementById('cmEcFilterCh')?.value || 'ALL';
    const fFrom = document.getElementById('cmEcFilterDateFrom')?.value || '';
    const fTo = document.getElementById('cmEcFilterDateTo')?.value || '';
    const fEmp = (document.getElementById('cmEcFilterEmp')?.value || '').trim().toUpperCase();

    cmState.filteredRecords = cmState.rawRecords.filter(r => {
      if (fOrg !== 'ALL' && r['Org. Name'] !== fOrg) return false;
      if (fReg !== 'ALL' && r['Region Code'] !== fReg) return false;
      if (fCh !== 'ALL' && r['Channel(Mid)'] !== fCh) return false;
      if (fFrom && r._isoDate && r._isoDate < fFrom) return false;
      if (fTo && r._isoDate && r._isoDate > fTo) return false;
      if (fEmp) {
        const blob = `${r['Employee ID']} ${r['Employee Name']}`.toUpperCase();
        if (!blob.includes(fEmp)) return false;
      }
      return true;
    });

    cmState.lastVRange = { start: -1, end: -1, total: -1 };
    const wrap = document.getElementById('cmEcTableScrollWrap');
    if (wrap) wrap.scrollTop = 0;
    renderCmEcVirtualTable(true);
    updateCmEcSummary();
  };

  function formatCmCell(col, row) {
    const val = row[col.key];
    if (col.type === 'pct') {
      const pct = Number(val) || 0;
      const cls = pct >= 85
        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
        : (pct >= 65 ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-rose-50 text-rose-700 border-rose-300');
      return `<span class="px-1 py-0.5 rounded-xs border font-bold text-[8.5px] ${cls}">${pct}%</span>`;
    }
    if (col.type === 'int') {
      return Math.round(Number(val) || 0).toLocaleString('id-ID');
    }
    return val !== undefined && val !== null && val !== '' ? String(val) : '-';
  }

  function renderCmEcVirtualTable(forceReset = false) {
    const tbody = document.getElementById('cmEcTableBody');
    const scrollWrap = document.getElementById('cmEcTableScrollWrap');
    if (!tbody || !scrollWrap) return;

    const total = cmState.filteredRecords.length;
    if (total <= 0) {
      cmState.lastVRange = { start: -1, end: -1, total: 0 };
      tbody.innerHTML = !cmState.hasQueried
        ? `<tr><td colspan="${CM_EC_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data CM EC Report...</td></tr>`
        : `<tr><td colspan="${CM_EC_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data sesuai filter yang dipilih.</td></tr>`;
      return;
    }

    const scrollTop = scrollWrap.scrollTop || 0;
    const viewportH = scrollWrap.clientHeight || 420;
    const buffer = 12;
    const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - buffer);
    const endIdx = Math.min(total, Math.ceil((scrollTop + viewportH) / ROW_HEIGHT_PX) + buffer);

    if (!forceReset && cmState.lastVRange.start === startIdx && cmState.lastVRange.end === endIdx && cmState.lastVRange.total === total) {
      return;
    }
    cmState.lastVRange = { start: startIdx, end: endIdx, total };

    let html = '';
    if (startIdx > 0) {
      html += `<tr style="height:${startIdx * ROW_HEIGHT_PX}px;"><td colspan="${CM_EC_COLUMNS.length}" style="padding:0;border:none;"></td></tr>`;
    }
    for (let i = startIdx; i < endIdx; i++) {
      const r = cmState.filteredRecords[i];
      const bg = i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
      const cells = CM_EC_COLUMNS.map(col => {
        const boldCls = col.bold ? 'font-bold text-slate-900' : '';
        return `<td style="width:${col.width};min-width:${col.width};text-align:${col.align};height:${ROW_HEIGHT_PX}px;" class="px-1 py-0.5 border-r border-slate-200 truncate whitespace-nowrap ${boldCls}">${formatCmCell(col, r)}</td>`;
      }).join('');
      html += `<tr style="height:${ROW_HEIGHT_PX}px;" class="${bg} hover:bg-blue-50/70">${cells}</tr>`;
    }
    if (endIdx < total) {
      html += `<tr style="height:${(total - endIdx) * ROW_HEIGHT_PX}px;"><td colspan="${CM_EC_COLUMNS.length}" style="padding:0;border:none;"></td></tr>`;
    }
    tbody.innerHTML = html;
  }

  window.onCmEcVirtualScroll = function () {
    if (cmState.vScrollRaf) return;
    cmState.vScrollRaf = requestAnimationFrame(() => {
      cmState.vScrollRaf = null;
      renderCmEcVirtualTable(false);
    });
  };

  function updateCmEcSummary() {
    const rows = cmState.filteredRecords;
    const showEl = document.getElementById('cmEcShowingLabel');
    const pillEl = document.getElementById('cmEcSummaryPill');

    if (showEl) showEl.textContent = `(${rows.length.toLocaleString('id-ID')} rows loaded)`;

    let sumTetap = 0, sumCm = 0, sumEc = 0, sumQty = 0, sumPrice = 0;
    for (let i = 0; i < rows.length; i++) {
      sumTetap += rows[i]['Tetap outlet'] || 0;
      sumCm += rows[i]['CM Total (1+3)'] || 0;
      sumEc += rows[i]['EC Total (2+4)'] || 0;
      sumQty += rows[i]['Sales Qty.'] || 0;
      sumPrice += rows[i]['Sales Price'] || 0;
    }

    const ratio = sumCm > 0 ? Math.round((sumEc / sumCm) * 100) : 0;
    if (pillEl) {
      pillEl.textContent = `Tetap: ${sumTetap.toLocaleString('id-ID')} • CM: ${sumCm.toLocaleString('id-ID')} • EC: ${sumEc.toLocaleString('id-ID')} (${ratio}%) • Qty: ${sumQty.toLocaleString('id-ID')} • Price: Rp ${sumPrice.toLocaleString('id-ID')}`;
    }
  }

  window.runCmEcReportInquiry = async function () {
    injectCmEcSection();
    const overlay = document.getElementById('cmEcLoadingOverlay');
    const btn = document.getElementById('cmEcInquiryBtn');
    const lbl = document.getElementById('cmEcInquiryLabel');

    if (overlay) { overlay.classList.remove('hidden'); overlay.style.display = 'flex'; }
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Retrieving...';

    try {
      await fetchCmEcFromGoogleSheet();
      cmState.hasQueried = true;
      window.filterCmEcReportRows();
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Gagal memuat CM EC Report: ' + err.message, 'error');
      }
    } finally {
      if (overlay) { overlay.classList.add('hidden'); overlay.style.display = 'none'; }
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = 'Inquiry';
    }
  };

  window.resetCmEcReportState = function () {
    cmState.filteredRecords = [];
    cmState.hasQueried = false;
    cmState.lastVRange = { start: -1, end: -1, total: -1 };
    ['cmEcFilterOrg', 'cmEcFilterReg', 'cmEcFilterCh'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = 'ALL';
    });
    ['cmEcFilterDateFrom', 'cmEcFilterDateTo', 'cmEcFilterEmp'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    renderCmEcVirtualTable(true);
    updateCmEcSummary();
  };

  window.exportCmEcReportCsv = function () {
    if (!cmState.hasQueried || !cmState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }
    const headers = CM_EC_COLUMNS.map(c => c.label);
    const lines = [
      headers.join(','),
      ...cmState.filteredRecords.map(r =>
        CM_EC_COLUMNS.map(c => `"${String(c.type === 'pct' ? r._strikeRate + '%' : (r[c.key] ?? '')).replace(/"/g, '""')}"`).join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `CM_EC_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  window.mountCmEcReportView = async function () {
    injectCmEcSection();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden', 'relative');
    }

    document.querySelectorAll('#appShell main > section').forEach(sec => {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    });

    const sec = document.getElementById('tab-cmecreport');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = 'Report MNT. > CM EC Report';
    }

    window.resetCmEcReportState();
    await window.runCmEcReportInquiry();
  };
})();
