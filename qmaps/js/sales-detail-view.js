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
    isLoaded: false,
    hasQueried: false,
    multiFilters: {
      amo: new Set(),
      region: new Set(),
      prodName: new Set(),
      wh: new Set(),
      channelMid: new Set(),
      channelLow: new Set()
    },
    optionsCache: {
      amo: [],
      region: [],
      prodName: [],
      wh: [],
      channelMid: [],
      channelLow: []
    }
  };

  // Helper fleksibel membaca nama field dari JSON agar tahan terhadap variasi penamaan header
  function pickField(row, candidates, fallback = '-') {
    if (!row || typeof row !== 'object') return fallback;
    for (const key of candidates) {
      if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
        return row[key];
      }
    }
    const lowerMap = {};
    Object.keys(row).forEach(k => { lowerMap[k.toLowerCase().trim()] = row[k]; });
    for (const key of candidates) {
      const val = lowerMap[key.toLowerCase().trim()];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return val;
      }
    }
    return fallback;
  }

  function formatSalesDateDisplay(row) {
    const raw = String(pickField(row, [
      'Sales Date', 'sales_date', 'Date', 'date', 'Tanggal', 'tanggal', 'Trx Date', 'Bulan'
    ], '')).trim();
    if (!raw) return '-';

    // Jika format YYYY-MM-DD atau ISO timestamp
    const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
    }

    // Jika format DD/MM/YYYY atau DD-MM-YYYY
    const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      return `${dmyMatch[1].padStart(2, '0')}/${dmyMatch[2].padStart(2, '0')}/${dmyMatch[3]}`;
    }

    // Fallback jika sumber data hanya menyediakan YYYY-MM (Bulan)
    const ymMatch = raw.match(/^(\d{4})[-/](\d{1,2})$/);
    if (ymMatch) {
      return `01/${ymMatch[2].padStart(2, '0')}/${ymMatch[1]}`;
    }

    return raw;
  }

  function toIsoDateComparable(row) {
    const disp = formatSalesDateDisplay(row);
    const m = disp.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
  }

  function formatSalesTimeDisplay(row) {
    const rawTime = String(pickField(row, [
      'Sales Time', 'sales_time', 'Time', 'time', 'Jam', 'jam', 'Created Time'
    ], '')).trim();
    if (rawTime) return rawTime;

    // Cek jika jam menempel pada kolom Sales Date / Timestamp
    const rawDate = String(pickField(row, ['Sales Date', 'sales_date', 'Date', 'Tanggal'], '')).trim();
    const timeMatch = rawDate.match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
    return timeMatch ? timeMatch[1] : '-';
  }

  function getTodayIsoString() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function formatIsoToSlash(isoStr) {
    if (!isoStr || !isoStr.includes('-')) return '-';
    const [y, m, d] = isoStr.split('-');
    return `${d}/${m}/${y}`;
  }

  const TABLE_COLUMNS = [
    { label: 'Date', width: '92px', align: 'center', getVal: r => formatSalesDateDisplay(r) },
    { label: 'Sales Time', width: '85px', align: 'center', getVal: r => formatSalesTimeDisplay(r) },
    { label: 'AMO / Org.', width: '115px', align: 'left', getVal: r => pickField(r, ['Org. Name', 'AMO', 'amo']) },
    { label: 'From W/H', width: '90px', align: 'center', getVal: r => pickField(r, ['From W/H', 'from_wh', 'WH Code']) },
    { label: 'WH Name', width: '130px', align: 'left', getVal: r => pickField(r, ['Ws. Name', 'WH Name', 'wh_name', 'WH']) },
    { label: 'Region', width: '75px', align: 'center', getVal: r => pickField(r, ['Region', 'REG', 'region']) },
    { label: 'Customer', width: '105px', align: 'center', getVal: r => pickField(r, ['Customer', 'Customer Code', 'Cust. Code', 'Cust Code', 'customer_code', 'cust_id', 'Id']) },
    { label: 'Company', width: '175px', align: 'left', getVal: r => pickField(r, ['Company', 'Customer Name', 'Cust. Name', 'Cust Name', 'customer_name', 'cust_name']) },
    { label: 'Virtual Customer', width: '115px', align: 'center', getVal: r => pickField(r, ['Virtual Customer', 'Virtual Cust.', 'Virtual Cust', 'virtual_customer', 'Virtual_Customer']) },
    { label: 'Virtual Customer Name', width: '175px', align: 'left', getVal: r => pickField(r, ['Virtual Customer Name', 'Virtual Cust. Name', 'Virtual Cust Name', 'virtual_customer_name']) },
    { label: 'Channel(High)', width: '115px', align: 'left', getVal: r => pickField(r, ['Channel(High)', 'Channel High', 'channel_high']) },
    { label: 'Channel(Mid)', width: '110px', align: 'left', getVal: r => pickField(r, ['Channel(Mid)', 'Channel Mid', 'channel_mid']) },
    { label: 'Channel(Low)', width: '115px', align: 'left', getVal: r => pickField(r, ['Channel(Low)', 'Channel Low', 'channel_low']) },
    { label: 'Prod. Code', width: '105px', align: 'center', getVal: r => pickField(r, ['Prod. Code', 'Prod Code', 'prod_code', 'Product Code']) },
    { label: 'Prod. Name', width: '205px', align: 'left', getVal: r => pickField(r, ['Prod. Name', 'Prod Name', 'prod_name', 'Product Name']) },
    { label: 'Total Qty', width: '90px', align: 'right', isNum: true, getVal: r => Number(pickField(r, ['total_qty', 'Total Qty', 'Qty', 'Volume'], 0)) || 0 },
    { label: 'Total Amount (Rp)', width: '140px', align: 'right', isCurrency: true, getVal: r => Number(pickField(r, ['total_amount', 'Total Amount', 'Amount'], 0)) || 0 },
    { label: 'Remark', width: '170px', align: 'left', getVal: r => pickField(r, ['Remark', 'remark', 'Remarks', 'Note', 'Keterangan']) }
  ];

  // =========================================================================
  // KOMPONEN MULTI-SELECT CHECKLIST DROPDOWN
  // =========================================================================
  function buildMultiSelectHtml(filterKey, label, isHighlight = false) {
    const bgCls = isHighlight ? 'bg-[#FFF9DB] border-amber-400 font-bold' : 'bg-white border-slate-300';
    return `
      <div class="flex items-center gap-1.5 relative" data-ms-wrap="${filterKey}">
        <label class="w-20 text-right font-semibold text-slate-700 shrink-0 truncate" title="${label}">${label}</label>
        <div class="relative w-full">
          <button type="button" id="srMsBtn_${filterKey}" onclick="toggleSrMultiDropdown('${filterKey}', event)"
            class="w-full px-1.5 py-0.5 ${bgCls} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate">
            <span id="srMsLabel_${filterKey}" class="truncate">ALL</span>
            <span class="text-[8px] text-slate-500 shrink-0">▾</span>
          </button>

          <div id="srMsPanel_${filterKey}" onclick="event.stopPropagation()"
            class="hidden absolute left-0 mt-0.5 w-56 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
            <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1">
              <input type="text" id="srMsSearch_${filterKey}" oninput="renderSrMultiOptions('${filterKey}')"
                placeholder="Cari ${label}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
              <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                <button type="button" onclick="selectAllSrMulti('${filterKey}', true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
                <button type="button" onclick="selectAllSrMulti('${filterKey}', false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button>
              </div>
            </div>
            <div id="srMsList_${filterKey}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div>
          </div>
        </div>
      </div>
    `;
  }

  window.toggleSrMultiDropdown = function (filterKey, e) {
    if (e) e.stopPropagation();
    const targetPanel = document.getElementById(`srMsPanel_${filterKey}`);
    const willOpen = targetPanel && targetPanel.classList.contains('hidden');

    document.querySelectorAll('[id^="srMsPanel_"]').forEach(p => {
      p.classList.add('hidden');
      p.classList.remove('flex');
    });

    if (willOpen && targetPanel) {
      targetPanel.classList.remove('hidden');
      targetPanel.classList.add('flex');
      window.renderSrMultiOptions(filterKey);
      setTimeout(() => document.getElementById(`srMsSearch_${filterKey}`)?.focus(), 40);
    }
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ms-wrap]')) {
      document.querySelectorAll('[id^="srMsPanel_"]').forEach(p => {
        p.classList.add('hidden');
        p.classList.remove('flex');
      });
    }
  });

  function updateSrMultiButtonLabel(filterKey) {
    const lblEl = document.getElementById(`srMsLabel_${filterKey}`);
    if (!lblEl) return;
    const selected = Array.from(srState.multiFilters[filterKey] || []);
    if (selected.length === 0) {
      lblEl.textContent = 'ALL';
    } else if (selected.length === 1) {
      lblEl.textContent = selected[0];
    } else {
      lblEl.textContent = `${selected.length} dipilih (${selected[0]}...)`;
    }
  }

  window.toggleSrMultiOption = function (filterKey, val, checked) {
    const set = srState.multiFilters[filterKey];
    if (!set) return;
    if (checked) set.add(val);
    else set.delete(val);
    updateSrMultiButtonLabel(filterKey);
  };

  window.selectAllSrMulti = function (filterKey, selectAll) {
    const set = srState.multiFilters[filterKey];
    if (!set) return;
    set.clear();
    if (selectAll) {
      (srState.optionsCache[filterKey] || []).forEach(v => set.add(v));
    }
    updateSrMultiButtonLabel(filterKey);
    window.renderSrMultiOptions(filterKey);
  };

  window.renderSrMultiOptions = function (filterKey) {
    const listEl = document.getElementById(`srMsList_${filterKey}`);
    if (!listEl) return;
    const q = (document.getElementById(`srMsSearch_${filterKey}`)?.value || '').trim().toLowerCase();
    const opts = (srState.optionsCache[filterKey] || []).filter(v => !q || v.toLowerCase().includes(q));
    const selectedSet = srState.multiFilters[filterKey] || new Set();

    if (opts.length === 0) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Tidak ada opsi</div>`;
      return;
    }

    listEl.innerHTML = opts.map(v => {
      const checkedAttr = selectedSet.has(v) ? 'checked' : '';
      const escapedVal = v.replace(/"/g, '&quot;');
      return `
        <label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none">
          <input type="checkbox" ${checkedAttr} onchange="toggleSrMultiOption('${filterKey}', this.value, this.checked)" value="${escapedVal}" class="rounded-xs accent-[#3A5F85]" />
          <span class="truncate text-slate-700" title="${escapedVal}">${escapedVal}</span>
        </label>
      `;
    }).join('');
  };

  // =========================================================================
  // INJECT & RESET TAMPILAN
  // =========================================================================
  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    const todayStr = getTodayIsoString();
    const section = document.createElement('section');
    section.id = 'tab-salesreport';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] font-extrabold text-[#2B547E]">📈 Salesman Sales Detail View</span>
        </div>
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
          <button type="button" onclick="resetSalesDetailViewState(); switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box 2 Baris x 5 Kolom (Semua Dropdown Multi-Select Checklist) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <!-- Baris 1 -->
        ${buildMultiSelectHtml('amo', 'AMO', true)}
        ${buildMultiSelectHtml('region', 'REGION', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label>
          <input type="text" id="srRepFilterCust" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Customer Code..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        ${buildMultiSelectHtml('prodName', 'Prod. Name', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label>
          <input type="date" id="srRepFilterDateFrom" value="${todayStr}" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
        </div>

        <!-- Baris 2 -->
        ${buildMultiSelectHtml('wh', 'WH', true)}
        ${buildMultiSelectHtml('channelMid', 'Channel(Mid)', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label>
          <input type="text" id="srRepFilterCompany" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Customer Name..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        ${buildMultiSelectHtml('channelLow', 'Channel(Low)', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label>
          <input type="date" id="srRepFilterDateTo" value="${todayStr}" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
        </div>
      </div>

      <!-- Summary KPI Bar (4 Kolom Sesuai Permintaan) -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2 text-[10.5px] shrink-0">
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between">
          <span class="font-bold text-slate-500">TOTAL VOLUME</span>
          <span id="srRepKpiVolume" class="font-mono font-extrabold text-blue-700">0</span>
        </div>
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between">
          <span class="font-bold text-slate-500">TOTAL AMOUNT</span>
          <span id="srRepKpiAmt" class="font-mono font-extrabold text-emerald-700">Rp 0</span>
        </div>
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between gap-1">
          <span class="font-bold text-slate-500 shrink-0">TRANSACTION PERIOD</span>
          <span id="srRepKpiPeriod" class="font-mono font-extrabold text-slate-800 truncate">-</span>
        </div>
        <div class="bg-white border border-slate-300 rounded-xs px-2.5 py-1 flex items-center justify-between">
          <span class="font-bold text-slate-500">COUNT OF PRODUCT (UNIQUE)</span>
          <span id="srRepKpiProdUnique" class="font-mono font-extrabold text-indigo-700">0</span>
        </div>
      </div>

      <!-- Header Bar & Additional Inquiry -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Salesman Sales Detail</span>
          <span id="srRepShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-blue-700">
            ※ Data is retrieved upto 5,000 rows. Click "Add Inquiry" if total count is more than 5,000 rows.
          </span>
          <button type="button" id="srRepAddInquiryBtn" disabled onclick="runSalesReportInquiry(true)"
            class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">
            Additional Inquiry (+5,000)
          </button>
        </div>
      </div>

      <!-- Frame Tabel Utama -->
      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srRepLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Memuat summary_sales.json...</span>
        </div>
        <div class="w-full h-full overflow-x-scroll overflow-y-scroll">
          <table class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="srRepTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="srRepTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td colspan="${TABLE_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td>
              </tr>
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

  // Reset total saat user membuka menu atau berpindah ke menu lain
  window.resetSalesDetailViewState = function () {
    srState.filteredRecords = [];
    srState.loadedCount = 0;
    srState.hasQueried = false;

    Object.keys(srState.multiFilters).forEach(k => {
      srState.multiFilters[k].clear();
      updateSrMultiButtonLabel(k);
    });

    const todayStr = getTodayIsoString();
    const df = document.getElementById('srRepFilterDateFrom');
    const dt = document.getElementById('srRepFilterDateTo');
    if (df) df.value = todayStr;
    if (dt) dt.value = todayStr;

    const custInp = document.getElementById('srRepFilterCust');
    const compInp = document.getElementById('srRepFilterCompany');
    if (custInp) custInp.value = '';
    if (compInp) compInp.value = '';

    const kpiVol = document.getElementById('srRepKpiVolume');
    const kpiAmt = document.getElementById('srRepKpiAmt');
    const kpiPer = document.getElementById('srRepKpiPeriod');
    const kpiProd = document.getElementById('srRepKpiProdUnique');
    if (kpiVol) kpiVol.textContent = '0';
    if (kpiAmt) kpiAmt.textContent = 'Rp 0';
    if (kpiPer) kpiPer.textContent = `${formatIsoToSlash(todayStr)} - ${formatIsoToSlash(todayStr)}`;
    if (kpiProd) kpiProd.textContent = '0';

    const showingEl = document.getElementById('srRepShowingLabel');
    if (showingEl) showingEl.textContent = '(0 / 0 rows loaded)';

    const addBtn = document.getElementById('srRepAddInquiryBtn');
    if (addBtn) {
      addBtn.disabled = true;
      addBtn.className = 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }

    const tbody = document.getElementById('srRepTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td></tr>`;
    }
  };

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

      const uniqueSorted = (arr) => Array.from(new Set(arr.map(v => String(v || '').trim()).filter(v => v && v !== '-'))).sort();
      srState.optionsCache.amo = uniqueSorted(srState.rawRecords.map(r => pickField(r, ['Org. Name', 'AMO', 'amo'], '')));
      srState.optionsCache.region = uniqueSorted(srState.rawRecords.map(r => pickField(r, ['Region', 'REG', 'region'], '')));
      srState.optionsCache.prodName = uniqueSorted(srState.rawRecords.map(r => pickField(r, ['Prod. Name', 'Prod Name', 'prod_name'], '')));
      srState.optionsCache.wh = uniqueSorted(srState.rawRecords.map(r => pickField(r, ['Ws. Name', 'WH Name', 'wh_name'], '')));
      srState.optionsCache.channelMid = uniqueSorted(srState.rawRecords.map(r => pickField(r, ['Channel(Mid)', 'Channel Mid', 'channel_mid'], '')));
      srState.optionsCache.channelLow = uniqueSorted(srState.rawRecords.map(r => pickField(r, ['Channel(Low)', 'Channel Low', 'channel_low'], '')));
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
      tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data sesuai filter pada periode tanggal tersebut.</td></tr>`;
      return;
    }

    tbody.innerHTML = slice.map((r, idx) => {
      const rowBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
      const cells = TABLE_COLUMNS.map(col => {
        let val = col.getVal(r);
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

    srState.hasQueried = true;

    const selAmo = srState.multiFilters.amo;
    const selReg = srState.multiFilters.region;
    const selProd = srState.multiFilters.prodName;
    const selWh = srState.multiFilters.wh;
    const selChMid = srState.multiFilters.channelMid;
    const selChLow = srState.multiFilters.channelLow;

    const custQ = (document.getElementById('srRepFilterCust')?.value || '').trim().toLowerCase();
    const compQ = (document.getElementById('srRepFilterCompany')?.value || '').trim().toLowerCase();
    const dateFrom = (document.getElementById('srRepFilterDateFrom')?.value || '').trim();
    const dateTo = (document.getElementById('srRepFilterDateTo')?.value || '').trim();

    const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
    const pos = String(u.position || '').toUpperCase().trim();
    const isTopMgr = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
    const allowedRegs = Array.isArray(state.allowedRegions) ? state.allowedRegions.map(x => String(x).toUpperCase()) : [];

    let sumVolume = 0;
    let sumAmt = 0;
    const uniqueProductSet = new Set();
    let minIsoDate = '';
    let maxIsoDate = '';

    srState.filteredRecords = srState.rawRecords.filter(r => {
      const rReg = String(pickField(r, ['Region', 'REG', 'region'], '')).toUpperCase().trim();
      if (!isTopMgr && allowedRegs.length > 0 && !allowedRegs.includes(rReg)) return false;

      const rAmo = String(pickField(r, ['Org. Name', 'AMO', 'amo'], '')).trim();
      const rWh = String(pickField(r, ['Ws. Name', 'WH Name', 'wh_name'], '')).trim();
      const rProd = String(pickField(r, ['Prod. Name', 'Prod Name', 'prod_name'], '')).trim();
      const rChMid = String(pickField(r, ['Channel(Mid)', 'Channel Mid', 'channel_mid'], '')).trim();
      const rChLow = String(pickField(r, ['Channel(Low)', 'Channel Low', 'channel_low'], '')).trim();

      if (selAmo.size > 0 && !selAmo.has(rAmo)) return false;
      if (selReg.size > 0 && !selReg.has(rReg)) return false;
      if (selProd.size > 0 && !selProd.has(rProd)) return false;
      if (selWh.size > 0 && !selWh.has(rWh)) return false;
      if (selChMid.size > 0 && !selChMid.has(rChMid)) return false;
      if (selChLow.size > 0 && !selChLow.has(rChLow)) return false;

      const rowIsoDate = toIsoDateComparable(r);
      if (dateFrom && rowIsoDate && rowIsoDate < dateFrom) return false;
      if (dateTo && rowIsoDate && rowIsoDate > dateTo) return false;

      const custCodeVal = String(pickField(r, ['Customer', 'Customer Code', 'Cust. Code', 'Cust Code', 'customer_code', 'cust_id', 'Id'], '')).toLowerCase();
      const compNameVal = String(pickField(r, ['Company', 'Customer Name', 'Cust. Name', 'Cust Name', 'customer_name', 'cust_name'], '')).toLowerCase();

      if (custQ && !custCodeVal.includes(custQ)) return false;
      if (compQ && !compNameVal.includes(compQ)) return false;

      const vol = Number(pickField(r, ['total_qty', 'Total Qty', 'Qty', 'Volume'], 0)) || 0;
      const amt = Number(pickField(r, ['total_amount', 'Total Amount', 'Amount'], 0)) || 0;
      const pCode = String(pickField(r, ['Prod. Code', 'Prod Code', 'prod_code'], rProd)).trim();

      sumVolume += vol;
      sumAmt += amt;
      if (pCode && pCode !== '-') uniqueProductSet.add(pCode);
      if (rowIsoDate) {
        if (!minIsoDate || rowIsoDate < minIsoDate) minIsoDate = rowIsoDate;
        if (!maxIsoDate || rowIsoDate > maxIsoDate) maxIsoDate = rowIsoDate;
      }
      return true;
    });

    document.getElementById('srRepKpiVolume').textContent = sumVolume.toLocaleString('id-ID');
    document.getElementById('srRepKpiAmt').textContent = 'Rp ' + sumAmt.toLocaleString('id-ID');
    document.getElementById('srRepKpiProdUnique').textContent = uniqueProductSet.size.toLocaleString('id-ID');

    const periodText = (minIsoDate && maxIsoDate)
      ? `${formatIsoToSlash(minIsoDate)} - ${formatIsoToSlash(maxIsoDate)}`
      : `${formatIsoToSlash(dateFrom)} - ${formatIsoToSlash(dateTo)}`;
    document.getElementById('srRepKpiPeriod').textContent = periodText;

    srState.loadedCount = Math.min(srState.filteredRecords.length, srState.pageSize);
    renderTableRows();
  };

  window.exportSalesReportCsv = function () {
    if (!srState.hasQueried || !srState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }
    const headers = TABLE_COLUMNS.map(c => c.label);
    const lines = [
      headers.join(','),
      ...srState.filteredRecords.map(row =>
        TABLE_COLUMNS.map(col => `"${String(col.getVal(row) ?? '').replace(/"/g, '""')}"`).join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Salesman_Sales_Detail_${getTodayIsoString()}.csv`;
    a.click();
  };

  window.openSalesmanSalesDetailView = async function () {
    injectSalesReportSection();
    // Pastikan selalu mulai dalam keadaan kosong (belum Inquiry) & tanggal default today()
    window.resetSalesDetailViewState();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden');
    }

    ['utama', 'profile'].forEach(t => {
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
      breadcrumb.textContent = '[RMUM20107A] Report MNT. > Salesman Detail View';
    }

    // Muat daftar opsi checklist di background tanpa menampilkan isi tabel
    await ensureSalesJsonLoaded();
  };
})();
