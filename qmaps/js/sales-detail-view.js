
// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SALESMAN SALES DETAIL VIEW (summary_sales.json)
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;

  const srState = {
    rawRecords: [],
    filteredRecords: [],
    loadedCount: 0,
    pageSize: 5000,
    isLoaded: false
  };

  const TABLE_COLUMNS = [
    { key: 'Tahun', label: 'Tahun', width: '70px', align: 'center' },
    { key: 'Bulan', label: 'Bulan', width: '85px', align: 'center' },
    { key: 'Org. Name', label: 'AMO / Org.', width: '120px', align: 'left' },
    { key: 'From W/H', label: 'From W/H', width: '95px', align: 'center' },
    { key: 'Ws. Name', label: 'WH Name', width: '135px', align: 'left' },
    { key: 'Region', label: 'Region', width: '75px', align: 'center' },
    { key: 'Channel(High)', label: 'Channel(High)', width: '125px', align: 'left' },
    { key: 'Channel(Mid)', label: 'Channel(Mid)', width: '115px', align: 'left' },
    { key: 'Channel(Low)', label: 'Channel(Low)', width: '125px', align: 'left' },
    { key: 'Prod. Code', label: 'Prod. Code', width: '110px', align: 'center' },
    { key: 'Prod. Name', label: 'Prod. Name', width: '210px', align: 'left' },
    { key: 'total_qty', label: 'Total Qty', width: '95px', align: 'right', isNum: true },
    { key: 'total_amount', label: 'Total Amount (Rp)', width: '140px', align: 'right', isCurrency: true },
    { key: 'total_trx', label: 'Total Trx', width: '85px', align: 'right', isNum: true },
    { key: 'unique_customers', label: 'Unique Cust', width: '95px', align: 'right', isNum: true },
    { key: 'unique_salesman', label: 'Unique SR', width: '85px', align: 'right', isNum: true }
  ];

  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    const section = document.createElement('section');
    section.id = 'tab-salesreport';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    section.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📈 Salesman Sales Detail View</span>
        <div class="flex items-center gap-1.5">
          <button type="button" id="srRepInquiryBtn" onclick="runSalesReportInquiry(false)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="srRepInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="exportSalesReportCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box 2 Baris x 5 Kolom (PROGRAM -> Prod. Name, LOYALTY -> Channel(Low)) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">AMO</label><select id="srRepFilterAmo" onchange="runSalesReportInquiry(false)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">REGION</label><select id="srRepFilterRegion" onchange="runSalesReportInquiry(false)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label><input type="text" id="srRepFilterCust" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Prod. Code / W/H..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Prod. Name</label><select id="srRepFilterProdName" onchange="runSalesReportInquiry(false)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="srRepFilterDateFrom" onchange="runSalesReportInquiry(false)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>

        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">WH</label><select id="srRepFilterWh" onchange="runSalesReportInquiry(false)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">SALESMAN</label><input type="text" id="srRepFilterSalesMan" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Channel(High)..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label><input type="text" id="srRepFilterCompany" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Channel(Mid)..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Channel(Low)</label><select id="srRepFilterChannelLow" onchange="runSalesReportInquiry(false)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="srRepFilterDateTo" onchange="runSalesReportInquiry(false)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>
      </div>

      <!-- KPI Summary -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2 text-[10.5px] shrink-0">
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between"><span class="font-bold text-slate-500">TOTAL QTY</span><span id="srRepKpiQty" class="font-mono font-extrabold text-blue-700">0</span></div>
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between"><span class="font-bold text-slate-500">TOTAL AMOUNT</span><span id="srRepKpiAmt" class="font-mono font-extrabold text-emerald-700">Rp 0</span></div>
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between"><span class="font-bold text-slate-500">TOTAL TRX</span><span id="srRepKpiTrx" class="font-mono font-extrabold text-slate-800">0</span></div>
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between"><span class="font-bold text-slate-500">UNIQUE CUST</span><span id="srRepKpiCust" class="font-mono font-extrabold text-indigo-700">0</span></div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Salesman Sales Detail</span>
          <span id="srRepShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 5,000 rows. Click "Add Inquiry" if total count is more than 5,000 rows.</span>
          <button type="button" id="srRepAddInquiryBtn" disabled onclick="runSalesReportInquiry(true)" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">Additional Inquiry (+5,000)</button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srRepLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Memuat summary_sales.json...</span>
        </div>
        <div class="w-full h-full overflow-x-scroll overflow-y-scroll">
          <table class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="srRepTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="srRepTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr><td class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(section);
    renderTableHeader();
  }

  function renderTableHeader() {
    const thead = document.getElementById('srRepTableHead');
    if (!thead) return;
    thead.innerHTML = `<tr>${TABLE_COLUMNS.map(col =>
      `<th style="width:${col.width};min-width:${col.width};text-align:${col.align};" class="px-2 py-1.5 border-r border-slate-300">${col.label}</th>`
    ).join('')}</tr>`;
  }

  function fillSelectOptions(id, list) {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value || 'ALL';
    const sorted = Array.from(new Set(list.map(v => String(v || '').trim()).filter(Boolean))).sort();
    el.innerHTML = '<option value="ALL">ALL</option>' + sorted.map(v => `<option value="${v}">${v}</option>`).join('');
    if (sorted.includes(prev)) el.value = prev;
  }

  async function ensureSalesJsonLoaded() {
    if (srState.isLoaded && srState.rawRecords.length > 0) return;
    const overlay = document.getElementById('srRepLoadingOverlay');
    if (overlay) overlay.classList.remove('hidden');

    try {
      const urls = ['data/summary_sales.json', './data/summary_sales.json', '/qmaps/data/summary_sales.json'];
      let payload = null;
      for (const u of urls) {
        try {
          const res = await fetch(`${u}?_t=${Date.now()}`);
          if (res.ok) {
            payload = await res.json();
            break;
          }
        } catch (_) {}
      }
      if (!payload || !Array.isArray(payload.records)) {
        throw new Error('File data/summary_sales.json tidak ditemukan.');
      }

      srState.rawRecords = payload.records;
      srState.isLoaded = true;

      fillSelectOptions('srRepFilterAmo', srState.rawRecords.map(r => r['Org. Name']));
      fillSelectOptions('srRepFilterWh', srState.rawRecords.map(r => r['Ws. Name']));
      fillSelectOptions('srRepFilterRegion', srState.rawRecords.map(r => r.Region));
      fillSelectOptions('srRepFilterProdName', srState.rawRecords.map(r => r['Prod. Name']));
      fillSelectOptions('srRepFilterChannelLow', srState.rawRecords.map(r => r['Channel(Low)']));
    } finally {
      if (overlay) overlay.classList.add('hidden');
    }
  }

  function renderTableRows() {
    const tbody = document.getElementById('srRepTableBody');
    const showingEl = document.getElementById('srRepShowingLabel');
    const addBtn = document.getElementById('srRepAddInquiryBtn');
    if (!tbody) return;

    const total = srState.filteredRecords.length;
    const slice = srState.filteredRecords.slice(0, srState.loadedCount);

    if (showingEl) showingEl.textContent = `(${slice.length.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;

    if (addBtn) {
      const hasMore = slice.length < total;
      addBtn.disabled = !hasMore;
      addBtn.className = hasMore
        ? 'px-2.5 py-0.5 bg-[#3A5F85] hover:bg-[#2B547E] text-white border border-[#3A5F85] text-[10px] font-bold rounded-xs cursor-pointer transition-colors shrink-0'
        : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }

    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data sesuai filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = slice.map((r, idx) => {
      const rowBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
      const cells = TABLE_COLUMNS.map(col => {
        let val = r[col.key] ?? '-';
        if (col.isCurrency) val = 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
        else if (col.isNum) val = (Number(val) || 0).toLocaleString('id-ID');
        return `<td style="width:${col.width};min-width:${col.width};text-align:${col.align};" class="px-2 py-1 border-r border-slate-200 truncate" title="${val}">${val}</td>`;
      }).join('');
      return `<tr class="${rowBg} hover:bg-blue-50/70">${cells}</tr>`;
    }).join('');
  }

  window.runSalesReportInquiry = async function (appendMore = false) {
    injectSalesReportSection();
    await ensureSalesJsonLoaded();

    if (appendMore) {
      srState.loadedCount = Math.min(srState.filteredRecords.length, srState.loadedCount + srState.pageSize);
      renderTableRows();
      return;
    }

    const amoVal = document.getElementById('srRepFilterAmo')?.value || 'ALL';
    const whVal = document.getElementById('srRepFilterWh')?.value || 'ALL';
    const regVal = document.getElementById('srRepFilterRegion')?.value || 'ALL';
    const prodNameVal = document.getElementById('srRepFilterProdName')?.value || 'ALL';
    const channelLowVal = document.getElementById('srRepFilterChannelLow')?.value || 'ALL';
    const custQ = (document.getElementById('srRepFilterCust')?.value || '').trim().toLowerCase();
    const salesQ = (document.getElementById('srRepFilterSalesMan')?.value || '').trim().toLowerCase();
    const compQ = (document.getElementById('srRepFilterCompany')?.value || '').trim().toLowerCase();
    const dateFrom = (document.getElementById('srRepFilterDateFrom')?.value || '').slice(0, 7);
    const dateTo = (document.getElementById('srRepFilterDateTo')?.value || '').slice(0, 7);

    const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
    const pos = String(u.position || '').toUpperCase().trim();
    const isTopMgr = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
    const allowedRegs = Array.isArray(state.allowedRegions) ? state.allowedRegions.map(x => String(x).toUpperCase()) : [];

    let sumQty = 0, sumAmt = 0, sumTrx = 0, sumCust = 0;

    srState.filteredRecords = srState.rawRecords.filter(r => {
      const rReg = String(r.Region || '').toUpperCase().trim();
      if (!isTopMgr && allowedRegs.length > 0 && !allowedRegs.includes(rReg)) return false;

      if (amoVal !== 'ALL' && String(r['Org. Name'] || '') !== amoVal) return false;
      if (whVal !== 'ALL' && String(r['Ws. Name'] || '') !== whVal) return false;
      if (regVal !== 'ALL' && String(r.Region || '') !== regVal) return false;
      if (prodNameVal !== 'ALL' && String(r['Prod. Name'] || '') !== prodNameVal) return false;
      if (channelLowVal !== 'ALL' && String(r['Channel(Low)'] || '') !== channelLowVal) return false;

      const bln = String(r.Bulan || '').trim();
      if (dateFrom && bln && bln < dateFrom) return false;
      if (dateTo && bln && bln > dateTo) return false;

      if (custQ && !`${r['Prod. Code']} ${r['From W/H']}`.toLowerCase().includes(custQ)) return false;
      if (salesQ && !String(r['Channel(High)'] || '').toLowerCase().includes(salesQ)) return false;
      if (compQ && !String(r['Channel(Mid)'] || '').toLowerCase().includes(compQ)) return false;

      sumQty += Number(r.total_qty) || 0;
      sumAmt += Number(r.total_amount) || 0;
      sumTrx += Number(r.total_trx) || 0;
      sumCust += Number(r.unique_customers) || 0;
      return true;
    });

    document.getElementById('srRepKpiQty').textContent = sumQty.toLocaleString('id-ID');
    document.getElementById('srRepKpiAmt').textContent = 'Rp ' + sumAmt.toLocaleString('id-ID');
    document.getElementById('srRepKpiTrx').textContent = sumTrx.toLocaleString('id-ID');
    document.getElementById('srRepKpiCust').textContent = sumCust.toLocaleString('id-ID');

    srState.loadedCount = Math.min(srState.filteredRecords.length, srState.pageSize);
    renderTableRows();
  };

  window.exportSalesReportCsv = function () {
    if (!srState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }
    const headers = TABLE_COLUMNS.map(c => c.key);
    const lines = [
      headers.join(','),
      ...srState.filteredRecords.map(row =>
        headers.map(h => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Salesman_Sales_Detail_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  window.openSalesmanSalesDetailView = async function () {
    injectSalesReportSection();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden');
    }

    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      document.getElementById(`tab-${t}`)?.classList.add('hidden');
    });
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-org-chart', 'tab-org-table'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });

    const sec = document.getElementById('tab-salesreport');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = '[RMUM20107A] Report MNT. > Salesman Sales Detail View';
    }

    await runSalesReportInquiry(false);
  };
})();
