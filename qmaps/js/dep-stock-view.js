// =========================================================================
// QMAPS MODULE: DEP. SALES MNT. -> DEP. STOCK STATUS
// File: qmaps/js/dep-stock-view.js
// Data Source: qmaps/data/dep_stock.json
// =========================================================================
(function () {
  window.__QMAPS_DEP_STOCK_VIEW_LOADED__ = true;

  const ROW_HEIGHT_PX = 24;

  const dsState = {
    rawRecords: [],
    filteredRecords: [],
    hasQueried: false,
    vScrollRaf: null,
    lastVRange: { start: -1, end: -1, total: -1 },
    multiFilters: {
      wh: new Set(),
      brand: new Set(),
      pc: new Set() // Opsi: '2026', '2027'
    },
    optionsCache: {
      wh: [],
      brand: [],
      pc: ['2026', '2027']
    }
  };

  const DEFAULT_HEADERS = [
    'Wh',
    'Stock Date',
    'Brand',
    'Stock Pack PC 2026',
    'Stock Pack PC 2027',
    'Total Stock Pack',
    'Bio PC 2026',
    'Bio PC 2027',
    'Total Bio'
  ];

  // =========================================================================
  // 1. DEFINISI KOLOM DINAMIS BERDASARKAN PILIHAN PITA CUKAI / PC
  // =========================================================================
  const ALL_STOCK_COLUMNS = [
    { key: 'Wh', label: 'Wh', width: '145px', align: 'left', type: 'text', pcTag: 'BASE' },
    { key: 'Stock Date', label: 'Stock Date', width: '105px', align: 'center', type: 'date', pcTag: 'BASE' },
    { key: 'Brand', label: 'Brand', width: '210px', align: 'left', type: 'text', pcTag: 'BASE' },
    { key: 'Stock Pack PC 2026', label: 'Stock Pack PC 2026', width: '145px', align: 'right', type: 'int', pcTag: '2026' },
    { key: 'Stock Pack PC 2027', label: 'Stock Pack PC 2027', width: '145px', align: 'right', type: 'int', pcTag: '2027' },
    { key: 'Total Stock Pack', label: 'Total Stock Pack', width: '135px', align: 'right', type: 'int', pcTag: 'TOTAL' },
    { key: 'Bio PC 2026', label: 'Bio PC 2026', width: '125px', align: 'right', type: 'bio', pcTag: '2026' },
    { key: 'Bio PC 2027', label: 'Bio PC 2027', width: '125px', align: 'right', type: 'bio', pcTag: '2027' },
    { key: 'Total Bio', label: 'Total Bio', width: '120px', align: 'right', type: 'bio', pcTag: 'TOTAL' }
  ];

  function getActiveColumns() {
    const selPc = dsState.multiFilters.pc;
    const has2026 = selPc.has('2026');
    const has2027 = selPc.has('2027');

    // Jika hanya 2026 dipilih -> tampilkan kolom base + kolom yang mengandung PC 2026
    if (has2026 && !has2027) {
      return ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2026');
    }
    // Jika hanya 2027 dipilih -> tampilkan kolom base + kolom yang mengandung PC 2027
    if (has2027 && !has2026) {
      return ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2027');
    }
    // Jika ALL (kosong atau keduanya dipilih) -> tampilkan semua kolom
    return ALL_STOCK_COLUMNS;
  }

  // =========================================================================
  // 2. FORMATTER & NORMALISASI DATA
  // =========================================================================
  function formatDateDisplay(raw) {
    const s = String(raw || '').trim();
    if (!s) return '-';
    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
    }
    return s;
  }

  function formatCellDisplay(col, row) {
    const raw = row[col.key];
    if (col.type === 'date') return formatDateDisplay(raw);
    if (col.type === 'int') {
      const n = Number(raw) || 0;
      return Math.round(n).toLocaleString('id-ID');
    }
    if (col.type === 'bio') {
      const n = Number(raw) || 0;
      return n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return raw !== undefined && raw !== null && raw !== '' ? String(raw) : '-';
  }

  function normalizeStockRow(raw, headersRef = DEFAULT_HEADERS) {
    if (!raw) return null;
    if (Array.isArray(raw)) {
      const obj = {};
      for (let i = 0; i < headersRef.length; i++) {
        obj[headersRef[i]] = raw[i];
      }
      return obj;
    }
    return raw;
  }

  // =========================================================================
  // 3. INJECT MENU SIDEBAR TEPAT DI BAWAH "Cust Detail Inquiry"
  // =========================================================================
  function injectDepSalesSidebarMenu() {
    if (document.getElementById('qmapsMenuDepSalesWrap')) return true;

    const candidates = Array.from(document.querySelectorAll('aside button, aside a, aside li, aside div, nav button, nav a, nav div'));
    const custEl = candidates.find(el => {
      const txt = (el.textContent || '').trim();
      return el.children.length <= 3 && /^Cust\s*Detail\s*Inquiry$/i.test(txt);
    });

    if (!custEl) return false;

    // Cari elemen pembungkus baris item menu Cust Detail Inquiry
    const itemContainer = custEl.closest('li') || custEl.closest('button') || custEl.closest('a') || custEl;
    const parentList = itemContainer.parentElement;
    if (!parentList) return false;

    const menuWrapper = document.createElement('div');
    menuWrapper.id = 'qmapsMenuDepSalesWrap';
    menuWrapper.className = 'mt-1 select-none';
    menuWrapper.innerHTML = `
      <button type="button" id="qmapsDepSalesParentBtn"
        onclick="const sub=document.getElementById('qmapsDepSalesSubList'); const arr=document.getElementById('qmapsDepSalesArrow'); const open=sub.classList.toggle('hidden'); arr.textContent=open?'▸':'▾';"
        class="w-full px-2.5 py-1.5 text-left text-[11px] font-extrabold text-[#1E3A5F] hover:bg-sky-100/80 rounded-xs flex items-center justify-between gap-1.5 cursor-pointer transition-colors">
        <span class="flex items-center gap-1.5 truncate">
          <span>📦</span>
          <span class="truncate">Dep. Sales MNT.</span>
        </span>
        <span id="qmapsDepSalesArrow" class="text-[10px] text-slate-500">▾</span>
      </button>
      <div id="qmapsDepSalesSubList" class="pl-4 pr-1 py-0.5 space-y-0.5">
        <button type="button" id="qmapsSubMenuDepStockBtn" onclick="openDepStockStatusView()"
          class="w-full px-2.5 py-1 text-left text-[10.5px] font-bold text-slate-700 hover:text-[#0284C7] hover:bg-sky-50 rounded-xs flex items-center gap-1.5 cursor-pointer transition-colors">
          <span class="text-[9px] text-sky-600">•</span>
          <span class="truncate">Dep. Stock Status</span>
        </button>
      </div>
    `;

    // Sisipkan tepat setelah elemen pembungkus menu induk Cust Detail Inquiry (jika berada dalam sub-list)
    const outerSubContainer = itemContainer.parentElement;
    if (outerSubContainer && outerSubContainer.parentElement && /report\s*mnt/i.test(outerSubContainer.parentElement.textContent || '')) {
      outerSubContainer.parentElement.insertAdjacentElement('afterend', menuWrapper);
    } else {
      itemContainer.insertAdjacentElement('afterend', menuWrapper);
    }

    return true;
  }

  function startSidebarMenuWatcher() {
    if (injectDepSalesSidebarMenu()) return;
    const observer = new MutationObserver(() => {
      if (injectDepSalesSidebarMenu()) {
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 15000);
  }

  // =========================================================================
  // 4. KOMPONEN MULTI-SELECT CHECKLIST DROPDOWN (WH, BRAND, PITA CUKAI / PC)
  // =========================================================================
  function buildMultiSelectHtml(filterKey, label, isHighlight = false) {
    const bgCls = isHighlight ? 'bg-[#FFF9DB] border-amber-400 font-bold' : 'bg-white border-slate-300';
    return `
      <div class="flex items-center gap-2 relative" data-ds-ms-wrap="${filterKey}">
        <label class="w-28 text-right font-semibold text-slate-700 shrink-0 truncate" title="${label}">${label}</label>
        <div class="relative w-full">
          <button type="button" id="dsMsBtn_${filterKey}" onclick="toggleDsMultiDropdown('${filterKey}', event)"
            class="w-full px-2 py-1 ${bgCls} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate">
            <span id="dsMsLabel_${filterKey}" class="truncate">ALL</span>
            <span class="text-[8px] text-slate-500 shrink-0">▾</span>
          </button>

          <div id="dsMsPanel_${filterKey}" onclick="event.stopPropagation()"
            class="hidden absolute left-0 mt-0.5 w-60 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
            <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1">
              <input type="text" id="dsMsSearch_${filterKey}" oninput="renderDsMultiOptions('${filterKey}')"
                placeholder="Cari ${label}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
              <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                <button type="button" onclick="selectAllDsMulti('${filterKey}', true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
                <button type="button" onclick="selectAllDsMulti('${filterKey}', false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button>
              </div>
            </div>
            <div id="dsMsList_${filterKey}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div>
          </div>
        </div>
      </div>
    `;
  }

  window.toggleDsMultiDropdown = function (filterKey, e) {
    if (e) e.stopPropagation();
    const targetPanel = document.getElementById(`dsMsPanel_${filterKey}`);
    const willOpen = targetPanel && targetPanel.classList.contains('hidden');

    document.querySelectorAll('[id^="dsMsPanel_"]').forEach(p => {
      p.classList.add('hidden');
      p.classList.remove('flex');
    });

    if (willOpen && targetPanel) {
      targetPanel.classList.remove('hidden');
      targetPanel.classList.add('flex');
      window.renderDsMultiOptions(filterKey);
      setTimeout(() => document.getElementById(`dsMsSearch_${filterKey}`)?.focus(), 40);
    }
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ds-ms-wrap]')) {
      document.querySelectorAll('[id^="dsMsPanel_"]').forEach(p => {
        p.classList.add('hidden');
        p.classList.remove('flex');
      });
    }
  });

  function updateDsMultiButtonLabel(filterKey) {
    const lblEl = document.getElementById(`dsMsLabel_${filterKey}`);
    if (!lblEl) return;
    const selected = Array.from(dsState.multiFilters[filterKey] || []);
    if (selected.length === 0) {
      lblEl.textContent = 'ALL';
    } else if (selected.length === 1) {
      lblEl.textContent = filterKey === 'pc' ? `PC ${selected[0]}` : selected[0];
    } else {
      lblEl.textContent = filterKey === 'pc'
        ? 'ALL (PC 2026 & 2027)'
        : `${selected.length} dipilih (${selected[0]}...)`;
    }
  }

  window.toggleDsMultiOption = function (filterKey, val, checked) {
    const set = dsState.multiFilters[filterKey];
    if (!set) return;
    if (checked) set.add(val);
    else set.delete(val);
    updateDsMultiButtonLabel(filterKey);

    // Jika filter Pita Cukai / PC diubah dan data sudah tampil, langsung perbarui kolom tabel
    if (filterKey === 'pc' && dsState.hasQueried) {
      renderDepStockTableHeader();
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    }
  };

  window.selectAllDsMulti = function (filterKey, selectAll) {
    const set = dsState.multiFilters[filterKey];
    if (!set) return;
    set.clear();
    if (selectAll) {
      (dsState.optionsCache[filterKey] || []).forEach(v => set.add(v));
    }
    updateDsMultiButtonLabel(filterKey);
    window.renderDsMultiOptions(filterKey);

    if (filterKey === 'pc' && dsState.hasQueried) {
      renderDepStockTableHeader();
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    }
  };

  window.renderDsMultiOptions = function (filterKey) {
    const listEl = document.getElementById(`dsMsList_${filterKey}`);
    if (!listEl) return;
    const q = (document.getElementById(`dsMsSearch_${filterKey}`)?.value || '').trim().toLowerCase();
    const opts = (dsState.optionsCache[filterKey] || []).filter(v => !q || v.toLowerCase().includes(q));
    const selectedSet = dsState.multiFilters[filterKey] || new Set();

    if (opts.length === 0) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Tidak ada opsi tersedia</div>`;
      return;
    }

    listEl.innerHTML = opts.map(v => {
      const checkedAttr = selectedSet.has(v) ? 'checked' : '';
      const escapedVal = v.replace(/"/g, '&quot;');
      const dispLabel = filterKey === 'pc' ? `PC ${escapedVal}` : escapedVal;
      return `
        <label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none">
          <input type="checkbox" ${checkedAttr} onchange="toggleDsMultiOption('${filterKey}', this.value, this.checked)" value="${escapedVal}" class="rounded-xs accent-[#3A5F85]" />
          <span class="truncate text-slate-700 font-semibold" title="${dispLabel}">${dispLabel}</span>
        </label>
      `;
    }).join('');
  };

  // =========================================================================
  // 5. INJECT TAMPILAN WORKSPACE: DEP. STOCK STATUS
  // =========================================================================
  function injectDepStockSection() {
    if (document.getElementById('tab-depstock')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-depstock';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] font-extrabold text-[#2B547E]">📦 Dep. Stock Status</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="dsInquiryBtn" onclick="runDepStockInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="dsInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="exportDepStockCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="resetDepStockViewState(); switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box: Hanya Wh, Brand, dan Pita Cukai / PC -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-1.5 text-[10.5px] shrink-0">
        ${buildMultiSelectHtml('wh', 'Wh', true)}
        ${buildMultiSelectHtml('brand', 'Brand', false)}
        ${buildMultiSelectHtml('pc', 'Pita Cukai / PC', true)}
      </div>

      <!-- Header Bar & Summary Ringkas -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Status</span>
          <span id="dsShowingLabel" class="ml-2 font-semibold text-slate-600">(0 rows loaded)</span>
        </div>
        <div id="dsSummaryPill" class="px-2.5 py-0.5 bg-white border border-slate-300 rounded-xs font-mono font-bold text-[10px] text-slate-700">
          Stock Date: - • Total Pack: 0 • Total Bio: 0,00
        </div>
      </div>

      <!-- Frame Tabel Utama (Virtual Scrolling) -->
      <div class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dsLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Loading Dep. Stock Status...</span>
        </div>

        <div id="dsTableScrollWrap" onscroll="onDsVirtualTableScroll()" class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="dsTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="dsTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td colspan="${ALL_STOCK_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data stok...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(section);
    renderDepStockTableHeader();
  }

  function renderDepStockTableHeader() {
    const thead = document.getElementById('dsTableHead');
    if (!thead) return;
    const cols = getActiveColumns();
    thead.innerHTML = `<tr>${cols.map(col =>
      `<th style="width:${col.width};min-width:${col.width};text-align:${col.align};" class="px-2.5 py-1.5 border-r border-slate-300">${col.label}</th>`
    ).join('')}</tr>`;
  }

  // =========================================================================
  // 6. VIRTUAL SCROLL TABLE ENGINE
  // =========================================================================
  function buildStockRowHtml(r, idx, cols) {
    const rowBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
    let cells = '';
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      const val = formatCellDisplay(col, r);
      const boldCls = col.key.startsWith('Total') ? 'font-bold text-slate-900' : '';
      cells += `<td style="width:${col.width};min-width:${col.width};text-align:${col.align};height:${ROW_HEIGHT_PX}px;" class="px-2.5 py-0.5 border-r border-slate-200 truncate ${boldCls}" title="${val}">${val}</td>`;
    }
    return `<tr style="height:${ROW_HEIGHT_PX}px;" class="${rowBg} hover:bg-blue-50/70">${cells}</tr>`;
  }

  function renderVirtualTableWindow(forceReset = false) {
    const tbody = document.getElementById('dsTableBody');
    const scrollWrap = document.getElementById('dsTableScrollWrap');
    if (!tbody || !scrollWrap) return;

    const cols = getActiveColumns();
    const total = dsState.filteredRecords.length;

    if (total <= 0) {
      dsState.lastVRange = { start: -1, end: -1, total: 0 };
      tbody.innerHTML = !dsState.hasQueried
        ? `<tr><td colspan="${cols.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data stok...</td></tr>`
        : `<tr><td colspan="${cols.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data stok sesuai filter Wh / Brand yang dipilih.</td></tr>`;
      return;
    }

    const scrollTop = scrollWrap.scrollTop || 0;
    const viewportH = scrollWrap.clientHeight || 420;
    const bufferRows = 12;

    const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - bufferRows);
    const endIdx = Math.min(total, Math.ceil((scrollTop + viewportH) / ROW_HEIGHT_PX) + bufferRows);

    if (!forceReset &&
        dsState.lastVRange.start === startIdx &&
        dsState.lastVRange.end === endIdx &&
        dsState.lastVRange.total === total) {
      return;
    }

    dsState.lastVRange = { start: startIdx, end: endIdx, total };

    const topPadPx = startIdx * ROW_HEIGHT_PX;
    const bottomPadPx = (total - endIdx) * ROW_HEIGHT_PX;

    let html = '';
    if (topPadPx > 0) {
      html += `<tr style="height:${topPadPx}px;"><td colspan="${cols.length}" style="padding:0;border:none;"></td></tr>`;
    }
    for (let i = startIdx; i < endIdx; i++) {
      html += buildStockRowHtml(dsState.filteredRecords[i], i, cols);
    }
    if (bottomPadPx > 0) {
      html += `<tr style="height:${bottomPadPx}px;"><td colspan="${cols.length}" style="padding:0;border:none;"></td></tr>`;
    }

    tbody.innerHTML = html;
  }

  window.onDsVirtualTableScroll = function () {
    if (dsState.vScrollRaf) return;
    dsState.vScrollRaf = requestAnimationFrame(() => {
      dsState.vScrollRaf = null;
      renderVirtualTableWindow(false);
    });
  };

  function updateSummaryBadge() {
    const showingEl = document.getElementById('dsShowingLabel');
    const summaryEl = document.getElementById('dsSummaryPill');
    const rows = dsState.filteredRecords;

    if (showingEl) {
      showingEl.textContent = `(${rows.length.toLocaleString('id-ID')} rows loaded)`;
    }

    const selPc = dsState.multiFilters.pc;
    const only2026 = selPc.has('2026') && !selPc.has('2027');
    const only2027 = selPc.has('2027') && !selPc.has('2026');

    let sumPack = 0;
    let sumBio = 0;
    let latestDate = '-';

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const dStr = formatDateDisplay(r);
      if (dStr !== '-' && latestDate === '-') latestDate = dStr;

      if (only2026) {
        sumPack += Number(r['Stock Pack PC 2026']) || 0;
        sumBio += Number(r['Bio PC 2026']) || 0;
      } else if (only2027) {
        sumPack += Number(r['Stock Pack PC 2027']) || 0;
        sumBio += Number(r['Bio PC 2027']) || 0;
      } else {
        sumPack += Number(r['Total Stock Pack']) || 0;
        sumBio += Number(r['Total Bio']) || 0;
      }
    }

    const pcTag = only2026 ? 'PC 2026' : (only2027 ? 'PC 2027' : 'ALL PC');
    if (summaryEl) {
      summaryEl.textContent = `Stock Date: ${latestDate} • [${pcTag}] Total Pack: ${Math.round(sumPack).toLocaleString('id-ID')} • Total Bio: ${sumBio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
  }

  // =========================================================================
  // 7. FETCH DATA dep_stock.json & EKSEKUSI INQUIRY
  // =========================================================================
  async function loadDepStockJson(forceRefresh = false) {
    if (!forceRefresh && dsState.rawRecords.length > 0) return dsState.rawRecords;

    const urls = ['data/dep_stock.json', './data/dep_stock.json', '/qmaps/data/dep_stock.json'];
    let parsedRows = [];

    for (const u of urls) {
      try {
        const res = await fetch(`${u}?_t=${Date.now()}`);
        if (res.ok) {
          const json = await res.json();
          const headersRef = Array.isArray(json.headers) ? json.headers : DEFAULT_HEADERS;
          const rawArr = Array.isArray(json)
            ? json
            : (Array.isArray(json.records) ? json.records : (Array.isArray(json.rows) ? json.rows : (Array.isArray(json.data) ? json.data : [])));
          parsedRows = rawArr.map(item => normalizeStockRow(item, headersRef)).filter(Boolean);
          break;
        }
      } catch (_) {}
    }

    dsState.rawRecords = parsedRows;

    const whSet = new Set();
    const brandSet = new Set();
    parsedRows.forEach(r => {
      const w = String(r['Wh'] || '').trim();
      const b = String(r['Brand'] || '').trim();
      if (w && w !== '-') whSet.add(w);
      if (b && b !== '-') brandSet.add(b);
    });

    dsState.optionsCache.wh = Array.from(whSet).sort();
    dsState.optionsCache.brand = Array.from(brandSet).sort();
    return parsedRows;
  }

  window.runDepStockInquiry = async function () {
    injectDepStockSection();
    const overlay = document.getElementById('dsLoadingOverlay');
    const inqBtn = document.getElementById('dsInquiryBtn');
    const inqLbl = document.getElementById('dsInquiryLabel');

    if (overlay) { overlay.classList.remove('hidden'); overlay.style.display = 'flex'; }
    if (inqBtn) inqBtn.disabled = true;
    if (inqLbl) inqLbl.textContent = 'Retrieving...';

    try {
      const allRows = await loadDepStockJson(false);
      dsState.hasQueried = true;

      const selWh = dsState.multiFilters.wh;
      const selBrand = dsState.multiFilters.brand;

      dsState.filteredRecords = allRows.filter(r => {
        if (selWh.size > 0 && !selWh.has(String(r['Wh'] || '').trim())) return false;
        if (selBrand.size > 0 && !selBrand.has(String(r['Brand'] || '').trim())) return false;
        return true;
      });

      renderDepStockTableHeader();
      const scrollWrap = document.getElementById('dsTableScrollWrap');
      if (scrollWrap) scrollWrap.scrollTop = 0;
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat dep_stock.json: ' + err.message, 'error');
    } finally {
      if (overlay) { overlay.classList.add('hidden'); overlay.style.display = 'none'; }
      if (inqBtn) inqBtn.disabled = false;
      if (inqLbl) inqLbl.textContent = 'Inquiry';
    }
  };

  window.resetDepStockViewState = function () {
    dsState.filteredRecords = [];
    dsState.hasQueried = false;
    dsState.lastVRange = { start: -1, end: -1, total: -1 };

    Object.keys(dsState.multiFilters).forEach(k => {
      dsState.multiFilters[k].clear();
      updateDsMultiButtonLabel(k);
    });

    renderDepStockTableHeader();
    renderVirtualTableWindow(true);
    updateSummaryBadge();
  };

  window.exportDepStockCsv = function () {
    if (!dsState.hasQueried || !dsState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }
    const cols = getActiveColumns();
    const headers = cols.map(c => c.label);
    const lines = [
      headers.join(','),
      ...dsState.filteredRecords.map(row =>
        cols.map(col => `"${String(formatCellDisplay(col, row)).replace(/"/g, '""')}"`).join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Dep_Stock_Status_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  window.openDepStockStatusView = async function () {
    injectDepStockSection();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden', 'relative');
    }

    ['utama', 'profile', 'salesreport'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-org-chart', 'tab-org-table'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });

    const sec = document.getElementById('tab-depstock');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = 'Dep. Sales MNT. > Dep. Stock Status';
    }

    window.resetDepStockViewState();
    await loadDepStockJson(true);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startSidebarMenuWatcher);
  } else {
    startSidebarMenuWatcher();
  }


  // =========================================================================
  // 8. AUTO-CLOSE TAB SAAT PINDAH KE MENU LAIN
  // =========================================================================
  function closeDepStockTabSilently() {
    const sec = document.getElementById('tab-depstock');
    if (sec && !sec.classList.contains('hidden')) {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    }
    const subBtn = document.getElementById('qmapsSubMenuDepStockBtn');
    if (subBtn) {
      subBtn.classList.remove('bg-sky-100', 'text-[#0284C7]');
    }
  }

  function installAutoCloseHooks() {
    if (window.__DEP_STOCK_AUTOCLOSE_INSTALLED__) return;
    window.__DEP_STOCK_AUTOCLOSE_INSTALLED__ = true;

    // 1. Hook ke window.switchTab (saat pindah ke tab Utama / Profile)
    if (typeof window.switchTab === 'function') {
      const origSwitchTab = window.switchTab;
      window.switchTab = function (tabName, ...args) {
        if (tabName !== 'depstock') closeDepStockTabSilently();
        return origSwitchTab.apply(this, [tabName, ...args]);
      };
    }

    // 2. Hook ke window.hideAllWorkspaceSections (saat pindah ke sub-menu Report / System MNT.)
    if (typeof window.hideAllWorkspaceSections === 'function') {
      const origHideAll = window.hideAllWorkspaceSections;
      window.hideAllWorkspaceSections = function (...args) {
        closeDepStockTabSilently();
        return origHideAll.apply(this, args);
      };
    }

    // 3. Listener klik untuk semua tombol menu lain di sidebar & header
    document.addEventListener('click', (e) => {
      const clickedNav = e.target.closest('[data-sidebar-leaf], [onclick*="switchTab"], [onclick*="openSalesmanSalesDetailView"], [onclick*="openOrgChartModule"], [onclick*="openUserManagementModule"]');
      if (clickedNav && !clickedNav.closest('#qmapsMenuDepSalesWrap')) {
        closeDepStockTabSilently();
      }
    }, true);
  }

  // Jalankan pemasangan hook saat modul dimuat & saat menu dibuka
  installAutoCloseHooks();
  const _origOpenDepStock = window.openDepStockStatusView;
  window.openDepStockStatusView = async function (...args) {
    installAutoCloseHooks();
    if (typeof window.hideAllWorkspaceSections === 'function') {
      window.hideAllWorkspaceSections();
    }
    const subBtn = document.getElementById('qmapsSubMenuDepStockBtn');
    if (subBtn) subBtn.classList.add('bg-sky-100', 'text-[#0284C7]');
    return _origOpenDepStock.apply(this, args);
  };
})();
