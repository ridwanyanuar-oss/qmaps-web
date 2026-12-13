// =========================================================================
// QMAPS MODULE: DEP. SALES MNT. -> DEP. STOCK STATUS (COMPLETE FIXED)
// File: qmaps/js/dep-stock-view.js
// Data Source: qmaps/data/dep_stock.json & qmaps/data/sales_YYYY-MM.json
// =========================================================================
(function () {
  window.__QMAPS_DEP_STOCK_VIEW_LOADED__ = true;

  const ROW_HEIGHT_PX = 26;

  const dsState = {
    rawRecords: [],
    filteredRecords: [],
    runRateMap: {},          // Key: "WH||BRAND" -> { avgBioPerWd, avgPackPerWd, mtdBio, elapsedWd }
    runRatePeriodLabel: '-',
    hasQueried: false,
    isAssistantOpen: false,
    vScrollRaf: null,
    lastVRange: { start: -1, end: -1, total: -1 },
    multiFilters: {
      wh: new Set(),
      brand: new Set(),
      pc: new Set() // '2026', '2027'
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

  const SALES_FALLBACK_HEADERS = [
    'Ws. Name', 'CH', 'Region', 'Sales Date', 'Customer Code',
    'Customer Name', 'Brand', 'Sales Qty.', 'Sales Price', 'Bio',
    'FACTORY', 'FAM'
  ];

  // =========================================================================
  // 1. HELPER NORMALISASI FIELD, GUDANG & ANGKA
  // =========================================================================
  function getFieldLoose(obj, candidates, fallback = '') {
    if (!obj || typeof obj !== 'object') return fallback;
    for (let i = 0; i < candidates.length; i++) {
      const k = candidates[i];
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    }
    const normTargets = candidates.map(c => c.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const nk = keys[i].toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normTargets.includes(nk) && obj[keys[i]] !== undefined && obj[keys[i]] !== null && obj[keys[i]] !== '') {
        return obj[keys[i]];
      }
    }
    return fallback;
  }

  function normalizeWhKey(whRaw) {
    return String(whRaw || '')
      .toUpperCase()
      .replace(/^AMO[\s_-]+/i, '')
      .replace(/[_\s-]+WH$/i, '')
      .replace(/[^A-Z0-9]/g, '')
      .trim();
  }

  function normalizeBrandKey(brdRaw) {
    return String(brdRaw || '')
      .toUpperCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseNumericSafe(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const str = String(val ?? '').trim();
    if (!str) return 0;
    const cleaned = /,\d{1,4}$/.test(str) && !str.includes('.')
      ? str.replace(',', '.')
      : str.replace(/,/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
  }

  function formatDateDisplay(raw) {
    if (raw && typeof raw === 'object') {
      raw = getFieldLoose(raw, ['Stock Date', 'stock_date', 'Date'], '');
    }
    const s = String(raw || '').trim();
    if (!s) return '-';
    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
    }
    return s;
  }

  function normalizeStockRow(raw, headersRef = DEFAULT_HEADERS) {
    if (!raw) return null;
    let src = raw;
    if (Array.isArray(raw)) {
      src = {};
      for (let i = 0; i < headersRef.length; i++) {
        src[headersRef[i]] = raw[i];
      }
    }

    const whVal = String(getFieldLoose(src, ['Wh', 'Ws. Name', 'Warehouse', 'WH'], '-')).trim();
    const dtVal = getFieldLoose(src, ['Stock Date', 'Date', 'Sales Date'], '-');
    const brdVal = String(getFieldLoose(src, ['Brand', 'SKU', 'Product'], '-')).trim();

    const p26 = parseNumericSafe(getFieldLoose(src, ['Stock Pack PC 2026', 'Pack PC 2026'], 0));
    const p27 = parseNumericSafe(getFieldLoose(src, ['Stock Pack PC 2027', 'Pack PC 2027'], 0));
    const rawTotPack = parseNumericSafe(getFieldLoose(src, ['Total Stock Pack', 'Total Pack'], 0));
    const totPack = rawTotPack > 0 ? rawTotPack : (p26 + p27);

    const b26 = parseNumericSafe(getFieldLoose(src, ['Bio PC 2026'], 0));
    const b27 = parseNumericSafe(getFieldLoose(src, ['Bio PC 2027'], 0));
    const rawTotBio = parseNumericSafe(getFieldLoose(src, ['Total Bio', 'Total_Bio', 'Bio'], 0));
    const totBio = rawTotBio > 0 ? rawTotBio : (b26 + b27);

    return {
      'Wh': whVal,
      'Stock Date': dtVal,
      'Brand': brdVal,
      'Stock Pack PC 2026': p26,
      'Stock Pack PC 2027': p27,
      'Total Stock Pack': totPack,
      'Bio PC 2026': b26,
      'Bio PC 2027': b27,
      'Total Bio': totBio
    };
  }

  // =========================================================================
  // 2. ROLE-BASED ACCESS CONTROL (WH LOCK) & WORKING DAY HELPER
  // =========================================================================
  function getUserWarehouseAccess() {
    const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
    const pos = String(u.position || '').toUpperCase().trim();
    const isTopMgr = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
    const assignedWh = String(u.wh || '').trim();
    return {
      isTopMgr,
      assignedWh: assignedWh && assignedWh !== '-' ? assignedWh : '',
      position: pos
    };
  }

  function countWorkingDaysMonToSat(year, month1Based, upToDay = null) {
    const daysInMonth = new Date(year, month1Based, 0).getDate();
    const limitDay = upToDay !== null ? Math.min(daysInMonth, Math.max(1, upToDay)) : daysInMonth;
    let wdCount = 0;
    for (let d = 1; d <= limitDay; d++) {
      const dow = new Date(year, month1Based - 1, d).getDay();
      if (dow !== 0) wdCount++;
    }
    return { wdCount, daysInMonth };
  }

  // =========================================================================
  // 3. DEFINISI KOLOM DINAMIS (PC 2026 / PC 2027 + STOCK COVER WD)
  // =========================================================================
  const ALL_STOCK_COLUMNS = [
    { key: 'Wh', label: 'Wh', width: '135px', align: 'left', type: 'text', pcTag: 'BASE' },
    { key: 'Stock Date', label: 'Stock Date', width: '95px', align: 'center', type: 'date', pcTag: 'BASE' },
    { key: 'Brand', label: 'Brand', width: '195px', align: 'left', type: 'text', pcTag: 'BASE' },
    { key: 'Stock Pack PC 2026', label: 'Stock Pack PC 2026', width: '135px', align: 'right', type: 'int', pcTag: '2026' },
    { key: 'Stock Pack PC 2027', label: 'Stock Pack PC 2027', width: '135px', align: 'right', type: 'int', pcTag: '2027' },
    { key: 'Total Stock Pack', label: 'Total Stock Pack', width: '125px', align: 'right', type: 'int', pcTag: 'TOTAL' },
    { key: 'Bio PC 2026', label: 'Bio PC 2026', width: '110px', align: 'right', type: 'bio', pcTag: '2026' },
    { key: 'Bio PC 2027', label: 'Bio PC 2027', width: '110px', align: 'right', type: 'bio', pcTag: '2027' },
    { key: 'Total Bio', label: 'Total Bio', width: '105px', align: 'right', type: 'bio', pcTag: 'TOTAL' },
    { key: '_avgBioWd', label: 'Avg Bio/WD', width: '100px', align: 'right', type: 'bio', pcTag: 'BASE' },
    { key: '_coverWd', label: 'Stock Cover (WD)', width: '135px', align: 'center', type: 'cover', pcTag: 'BASE' }
  ];

  function getActiveColumns() {
    const selPc = dsState.multiFilters.pc;
    const has2026 = selPc.has('2026');
    const has2027 = selPc.has('2027');

    if (has2026 && !has2027) {
      return ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2026');
    }
    if (has2027 && !has2026) {
      return ALL_STOCK_COLUMNS.filter(c => c.pcTag === 'BASE' || c.pcTag === '2027');
    }
    return ALL_STOCK_COLUMNS;
  }

  function enrichRecordsWithStockCover(records) {
    const selPc = dsState.multiFilters.pc;
    const only2026 = selPc.has('2026') && !selPc.has('2027');
    const only2027 = selPc.has('2027') && !selPc.has('2026');

    return records.map(r => {
      const whKey = normalizeWhKey(r['Wh']);
      const brdKey = normalizeBrandKey(r['Brand']);
      const rr = dsState.runRateMap[`${whKey}||${brdKey}`] || { avgBioPerWd: 0, avgPackPerWd: 0 };

      const b26 = Number(r['Bio PC 2026']) || 0;
      const b27 = Number(r['Bio PC 2027']) || 0;
      const totBio = (Number(r['Total Bio']) || 0) > 0 ? Number(r['Total Bio']) : (b26 + b27);

      const activeBio = only2026 ? b26 : (only2027 ? b27 : totBio);
      const avgBioWd = rr.avgBioPerWd || 0;
      const coverDays = avgBioWd > 0 ? (activeBio / avgBioWd) : (activeBio > 0 ? 999 : 0);

      let riskStatus = 'SAFE';
      if (activeBio <= 0) riskStatus = 'EMPTY';
      else if (avgBioWd <= 0) riskStatus = 'NO SALES';
      else if (coverDays <= 3) riskStatus = 'CRITICAL';
      else if (coverDays <= 7) riskStatus = 'LOW';

      return {
        ...r,
        'Total Bio': totBio,
        _activeBio: activeBio,
        _avgBioWd: avgBioWd,
        _coverDays: coverDays,
        _riskStatus: riskStatus
      };
    });
  }

  function formatCoverBadgeHtml(row) {
    const st = row._riskStatus;
    const d = row._coverDays;
    if (st === 'EMPTY') {
      return `<span class="px-1.5 py-0.5 rounded-xs bg-rose-100 text-rose-700 border border-rose-300 font-extrabold text-[9.5px]">0,0 WD (HABIS)</span>`;
    }
    if (st === 'CRITICAL') {
      return `<span class="px-1.5 py-0.5 rounded-xs bg-rose-600 text-white font-extrabold text-[9.5px]">${d.toFixed(1).replace('.', ',')} WD (CRITICAL)</span>`;
    }
    if (st === 'LOW') {
      return `<span class="px-1.5 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-400 font-extrabold text-[9.5px]">${d.toFixed(1).replace('.', ',')} WD (LOW)</span>`;
    }
    if (st === 'NO SALES') {
      return `<span class="px-1.5 py-0.5 rounded-xs bg-slate-100 text-slate-600 border border-slate-300 font-semibold text-[9.5px]">No Sales Run-Rate</span>`;
    }
    const disp = d > 99 ? '>99 WD' : `${d.toFixed(1).replace('.', ',')} WD`;
    return `<span class="px-1.5 py-0.5 rounded-xs bg-emerald-50 text-emerald-700 border border-emerald-300 font-bold text-[9.5px]">${disp} (SAFE)</span>`;
  }

  function formatCellDisplay(col, row) {
    if (col.type === 'cover') return formatCoverBadgeHtml(row);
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

  // =========================================================================
  // 4. INJECT FOLDER MENU "Dep. Sales MNT." -> "Dep. Stock Status" (TREE)
  // =========================================================================
  function replaceExactTextNode(rootEl, targetRegex, replacementText) {
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (targetRegex.test(node.nodeValue.trim())) {
        node.nodeValue = node.nodeValue.replace(targetRegex, replacementText);
        return true;
      }
    }
    return false;
  }

  function injectDepSalesSidebarMenu() {
    if (document.getElementById('qmapsMenuDepSalesWrap')) return true;

    const searchRoot = document.getElementById('leftSidebarSelectPanel') || document.getElementById('appShell') || document.body;
    const allNodes = Array.from(searchRoot.querySelectorAll('*'));

    const custFolderTextEl = allNodes.find(el => {
      if (el.children.length > 0) return false;
      return /^Customer\s*Data\s*MNT\.$/i.test((el.textContent || '').trim());
    });

    if (!custFolderTextEl) return false;

    const customerDataLi = custFolderTextEl.closest('li');
    if (!customerDataLi || !customerDataLi.parentElement) return false;

    const clonedFolderLi = customerDataLi.cloneNode(true);
    clonedFolderLi.id = 'qmapsMenuDepSalesWrap';

    const headerRow = clonedFolderLi.firstElementChild;
    const subUl = clonedFolderLi.querySelector('ul');
    if (headerRow && subUl) {
      subUl.id = 'qmapsDepSalesSubList';
      subUl.classList.remove('hidden');

      const iconSpan = headerRow.querySelector('[id]');
      if (iconSpan) {
        iconSpan.id = 'qmapsDepSalesIcon';
        iconSpan.textContent = '−';
      }
      headerRow.setAttribute('onclick', "toggleSidebarMenuGroup('qmapsDepSalesSubList', 'qmapsDepSalesIcon', this)");
      replaceExactTextNode(headerRow, /Customer\s*Data\s*MNT\./i, 'Dep. Sales MNT.');
    }

    if (subUl) {
      while (subUl.children.length > 1) {
        subUl.removeChild(subUl.lastElementChild);
      }
      const leafBtn = subUl.querySelector('[data-sidebar-leaf], button, a') || subUl.firstElementChild;
      if (leafBtn) {
        leafBtn.id = 'qmapsSubMenuDepStockBtn';
        leafBtn.setAttribute('data-sidebar-leaf', 'dep-stock');
        leafBtn.classList.remove('is-active', 'bg-sky-100', 'text-[#0284C7]');
        leafBtn.setAttribute('onclick', 'selectSidebarLeaf(this); openDepStockStatusView();');
        replaceExactTextNode(leafBtn, /Cust\s*Detail\s*Inquiry/i, 'Dep. Stock Status');
      }
    }

    customerDataLi.insertAdjacentElement('afterend', clonedFolderLi);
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

    let attempts = 0;
    const pollTimer = setInterval(() => {
      attempts += 1;
      if (injectDepSalesSidebarMenu() || attempts >= 35) {
        clearInterval(pollTimer);
        observer.disconnect();
      }
    }, 300);
  }

  // =========================================================================
  // 5. KOMPONEN MULTI-SELECT CHECKLIST DROPDOWN (WH, BRAND, PITA CUKAI / PC)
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
            <span id="dsMsArrow_${filterKey}" class="text-[8px] text-slate-500 shrink-0">▾</span>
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

  function applyRoleWarehouseLockUi() {
    const access = getUserWarehouseAccess();
    const whBtn = document.getElementById('dsMsBtn_wh');
    const whLbl = document.getElementById('dsMsLabel_wh');
    const whArrow = document.getElementById('dsMsArrow_wh');

    if (!access.isTopMgr && access.assignedWh) {
      dsState.multiFilters.wh.clear();
      dsState.multiFilters.wh.add(access.assignedWh);
      if (whBtn) {
        whBtn.disabled = true;
        whBtn.className = 'w-full px-2 py-1 bg-slate-200 border border-slate-300 rounded-xs text-left text-slate-700 font-extrabold flex items-center justify-between gap-1 cursor-not-allowed truncate';
        whBtn.title = `Terkunci otomatis sesuai gudang penugasan (${access.position}: ${access.assignedWh})`;
      }
      if (whLbl) whLbl.textContent = `🔒 ${access.assignedWh}`;
      if (whArrow) whArrow.textContent = '';
    } else {
      if (whBtn) {
        whBtn.disabled = false;
        whBtn.className = 'w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 font-bold rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate';
        whBtn.title = '';
      }
      if (whArrow) whArrow.textContent = '▾';
      updateDsMultiButtonLabel('wh');
    }
  }

  window.toggleDsMultiDropdown = function (filterKey, e) {
    if (e) e.stopPropagation();
    if (filterKey === 'wh') {
      const access = getUserWarehouseAccess();
      if (!access.isTopMgr && access.assignedWh) return;
    }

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
    if (!e.target.closest('#dsAssistantWaWrap')) {
      document.getElementById('dsAssistantWaMenu')?.classList.add('hidden');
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

    if (filterKey === 'pc' && dsState.hasQueried) {
      dsState.filteredRecords = enrichRecordsWithStockCover(dsState.filteredRecords);
      renderDepStockTableHeader();
      renderVirtualTableWindow(true);
      updateSummaryBadge();
    }
  };

  window.selectAllDsMulti = function (filterKey, selectAll) {
    if (filterKey === 'wh') {
      const access = getUserWarehouseAccess();
      if (!access.isTopMgr && access.assignedWh) return;
    }
    const set = dsState.multiFilters[filterKey];
    if (!set) return;
    set.clear();
    if (selectAll) {
      (dsState.optionsCache[filterKey] || []).forEach(v => set.add(v));
    }
    updateDsMultiButtonLabel(filterKey);
    window.renderDsMultiOptions(filterKey);

    if (filterKey === 'pc' && dsState.hasQueried) {
      dsState.filteredRecords = enrichRecordsWithStockCover(dsState.filteredRecords);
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
  // 6. ANALYTICAL ASSISTANT HOLOGRAM UNTUK DEP. STOCK STATUS
  // =========================================================================
  function setStockAssistantPlayEnabled(enabled) {
    const btn = document.getElementById('dsAssistantPlayBtn');
    if (!btn) return;
    const ok = Boolean(enabled);
    btn.disabled = !ok;
    btn.className = ok
      ? 'px-2.5 py-0.5 bg-gradient-to-r from-[#2B547E] to-[#0284C7] hover:opacity-95 text-white border border-sky-700 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs'
      : 'px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0';
  }

  function ensureStockAssistantOverlay() {
    if (document.getElementById('dsStockHoloOverlay')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    if (mainEl) mainEl.classList.add('relative');

    mainEl.insertAdjacentHTML('beforeend', `
      <div id="dsStockHoloOverlay" style="display:none; background: radial-gradient(ellipse 80% 35% at 50% 100%, rgba(56, 189, 248, 0.25) 0%, rgba(6, 14, 28, 0.88) 100%); backdrop-filter: blur(3px);"
        class="absolute inset-0 z-50 flex-col justify-between p-3 text-slate-100 overflow-hidden">
        <div class="bg-slate-950/90 border border-cyan-400/45 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/60 text-cyan-200 font-extrabold text-[9.5px] tracking-widest uppercase">
              STOCK INTELLIGENCE
            </span>
            <span class="text-[13px] font-extrabold text-white uppercase">ANALYTICAL ASSISTANT • DEP. STOCK STATUS</span>
            <span id="dsHoloScopePill" class="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 font-semibold text-[9.5px]">Scope: ALL</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="startStockVoiceNarration()"
              class="px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
              <span>▶</span><span>Replay Voice</span>
            </button>
            <button type="button" onclick="stopStockVoiceNarration()"
              class="px-2.5 py-1 bg-rose-600/90 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer">
              <span>⏹</span><span>Stop</span>
            </button>
            <div id="dsAssistantWaWrap" class="relative">
              <button type="button" onclick="document.getElementById('dsAssistantWaMenu').classList.toggle('hidden')"
                class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/70 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
                <span>📲</span><span>Share WA</span>
              </button>
              <div id="dsAssistantWaMenu" class="hidden absolute right-0 mt-1 w-44 bg-slate-900 border border-emerald-400/60 rounded-lg shadow-xl z-50 overflow-hidden text-[10.5px]">
                <button type="button" onclick="shareStockSummaryToWhatsApp()"
                  class="w-full px-3 py-2 text-left text-white hover:bg-emerald-600/30 flex items-center gap-2 cursor-pointer">
                  <span>📲</span><span>Kirim Ringkasan Stok</span>
                </button>
              </div>
            </div>
            <button type="button" onclick="closeDepStockAssistantOverlay()"
              class="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-extrabold rounded-full cursor-pointer">
              ✕ BACK
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 my-2 shrink-0">
          <div class="bg-slate-950/85 border border-cyan-400/40 rounded-xl p-3">
            <div class="text-[10px] font-bold text-cyan-200 uppercase">TOTAL STOCK BIO</div>
            <div id="dsHoloBioVal" class="text-[21px] font-extrabold text-white mt-0.5">0,00</div>
            <div id="dsHoloBioSub" class="text-[10px] text-emerald-300 font-semibold">PC 2026 &amp; PC 2027</div>
          </div>
          <div class="bg-slate-950/85 border border-sky-400/40 rounded-xl p-3">
            <div class="text-[10px] font-bold text-sky-200 uppercase">TOTAL STOCK PACK</div>
            <div id="dsHoloPackVal" class="text-[21px] font-extrabold text-sky-300 mt-0.5">0</div>
            <div id="dsHoloSkuSub" class="text-[10px] text-slate-300 font-semibold">0 SKU Aktif</div>
          </div>
          <div class="bg-slate-950/85 border border-amber-400/40 rounded-xl p-3">
            <div class="text-[10px] font-bold text-amber-200 uppercase">KOMPOSISI PC 2026 VS 2027</div>
            <div id="dsHoloPcSplitVal" class="text-[15px] font-extrabold text-amber-300 mt-1">2026: 0% • 2027: 0%</div>
            <div id="dsHoloPcSplitSub" class="text-[10px] text-slate-300 font-semibold">-</div>
          </div>
          <div class="bg-slate-950/85 border border-rose-400/45 rounded-xl p-3">
            <div class="text-[10px] font-bold text-rose-300 uppercase">EARLY WARNING (≤ 7 WD)</div>
            <div id="dsHoloRiskVal" class="text-[21px] font-extrabold text-rose-400 mt-0.5">0 SKU</div>
            <div id="dsHoloRiskSub" class="text-[10px] text-rose-200 font-semibold">Berisiko Out-of-Stock</div>
          </div>
        </div>

        <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 min-h-0 overflow-hidden">
          <div class="lg:col-span-6 bg-slate-950/85 border border-cyan-400/40 rounded-xl p-3 flex flex-col min-h-0 overflow-hidden">
            <div class="text-[11px] font-extrabold text-cyan-200 uppercase pb-1.5 border-b border-cyan-400/25 shrink-0">
              STOCK SUMMARY PER WAREHOUSE (PC 2026 &amp; PC 2027)
            </div>
            <div id="dsHoloWhListBox" class="flex-1 overflow-y-auto space-y-2 mt-2 pr-1 text-[11px]"></div>
          </div>

          <div class="lg:col-span-6 bg-slate-950/85 border border-rose-400/40 rounded-xl p-3 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1.5 border-b border-rose-400/25 shrink-0">
              <span class="text-[11px] font-extrabold text-rose-300 uppercase">PRIORITAS REPLENISHMENT (STOCK COVER TERENDAH)</span>
              <span id="dsHoloRunRateTag" class="text-[9.5px] font-bold text-cyan-200">Basis: Avg/WD</span>
            </div>
            <div id="dsHoloCriticalListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-2 pr-1 text-[10.5px]"></div>
          </div>
        </div>
      </div>
    `);
  }

  function renderStockAssistantPanels() {
    ensureStockAssistantOverlay();
    const rows = dsState.filteredRecords;
    const selPc = dsState.multiFilters.pc;
    const only2026 = selPc.has('2026') && !selPc.has('2027');
    const only2027 = selPc.has('2027') && !selPc.has('2026');

    let totBio = 0;
    let totPack = 0;
    let bio2026 = 0;
    let bio2027 = 0;
    const whMap = {};

    rows.forEach(r => {
      const b26 = Number(r['Bio PC 2026']) || 0;
      const b27 = Number(r['Bio PC 2027']) || 0;
      const p26 = Number(r['Stock Pack PC 2026']) || 0;
      const p27 = Number(r['Stock Pack PC 2027']) || 0;

      const rowBio = only2026 ? b26 : (only2027 ? b27 : (Number(r['Total Bio']) || (b26 + b27)));
      const rowPack = only2026 ? p26 : (only2027 ? p27 : (Number(r['Total Stock Pack']) || (p26 + p27)));

      totBio += rowBio;
      totPack += rowPack;
      bio2026 += b26;
      bio2027 += b27;

      const w = String(r['Wh'] || '-').trim();
      if (!whMap[w]) whMap[w] = { name: w, bio: 0, pack: 0, bio26: 0, bio27: 0 };
      whMap[w].bio += rowBio;
      whMap[w].pack += rowPack;
      whMap[w].bio26 += b26;
      whMap[w].bio27 += b27;
    });

    const criticalRows = rows
      .filter(r => ['EMPTY', 'CRITICAL', 'LOW'].includes(r._riskStatus))
      .sort((a, b) => a._coverDays - b._coverDays);

    const pcScopeLabel = only2026 ? 'PC 2026 Only' : (only2027 ? 'PC 2027 Only' : 'PC 2026 & 2027');
    document.getElementById('dsHoloScopePill').textContent = `Scope: ${pcScopeLabel}`;
    document.getElementById('dsHoloBioVal').textContent = `${totBio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bio`;
    document.getElementById('dsHoloBioSub').textContent = pcScopeLabel;
    document.getElementById('dsHoloPackVal').textContent = `${Math.round(totPack).toLocaleString('id-ID')} Pack`;
    document.getElementById('dsHoloSkuSub').textContent = `${rows.length} Baris SKU • ${Object.keys(whMap).length} Gudang`;

    const totAllPc = (bio2026 + bio2027) || 1;
    const pct26 = (bio2026 / totAllPc) * 100;
    const pct27 = (bio2027 / totAllPc) * 100;
    document.getElementById('dsHoloPcSplitVal').textContent = `2026: ${pct26.toFixed(1)}% • 2027: ${pct27.toFixed(1)}%`;
    document.getElementById('dsHoloPcSplitSub').textContent = `2026: ${bio2026.toFixed(2)} Bio | 2027: ${bio2027.toFixed(2)} Bio`;

    document.getElementById('dsHoloRiskVal').textContent = `${criticalRows.length} SKU`;
    document.getElementById('dsHoloRiskSub').textContent = criticalRows.length > 0
      ? `Terendah: ${criticalRows[0].Brand} (${criticalRows[0].Wh})`
      : 'Semua SKU dalam batas aman';
    document.getElementById('dsHoloRunRateTag').textContent = `Basis Sales: ${dsState.runRatePeriodLabel}`;

    const whList = Object.values(whMap).sort((a, b) => b.bio - a.bio);
    const safeTotBio = totBio || 1;
    document.getElementById('dsHoloWhListBox').innerHTML = whList.map((w, i) => {
      const share = (w.bio / safeTotBio) * 100;
      return `
        <div class="bg-slate-900/80 border border-cyan-500/25 rounded-lg p-2.5">
          <div class="flex items-center justify-between font-extrabold">
            <span class="text-white">#${i + 1} ${w.name}</span>
            <span class="text-amber-300">${w.bio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bio (${share.toFixed(1)}%)</span>
          </div>
          <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden my-1.5">
            <div class="h-full bg-gradient-to-r from-cyan-400 to-amber-300" style="width:${Math.min(100, share).toFixed(1)}%"></div>
          </div>
          <div class="flex items-center justify-between text-[10px] text-slate-300">
            <span>Pack: <b class="text-white">${Math.round(w.pack).toLocaleString('id-ID')}</b></span>
            <span>PC 2026: <b class="text-cyan-300">${w.bio26.toFixed(2)}</b> • PC 2027: <b class="text-amber-300">${w.bio27.toFixed(2)}</b></span>
          </div>
        </div>
      `;
    }).join('');

    document.getElementById('dsHoloCriticalListBox').innerHTML = (criticalRows.length > 0 ? criticalRows : rows.slice(0, 12)).map(r => `
      <div class="bg-slate-900/80 border border-slate-800 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="font-extrabold text-white truncate">${r.Brand}</div>
          <div class="text-[9.5px] text-slate-400">${r.Wh} • Stok: ${r._activeBio.toFixed(2)} Bio • Avg: ${r._avgBioWd.toFixed(2)} Bio/WD</div>
        </div>
        <div class="shrink-0">${formatCoverBadgeHtml(r)}</div>
      </div>
    `).join('');
  }

  window.startStockVoiceNarration = function () {
    window.stopStockVoiceNarration();
    if (!('speechSynthesis' in window) || !dsState.filteredRecords.length) return;

    const rows = dsState.filteredRecords;
    const totBio = rows.reduce((a, b) => a + b._activeBio, 0);
    const crit = rows.filter(r => ['EMPTY', 'CRITICAL', 'LOW'].includes(r._riskStatus)).sort((a, b) => a._coverDays - b._coverDays);

    let text = `Analisis status stok gudang menunjukkan total ketersediaan sebesar ${totBio.toFixed(2).replace('.', ',')} bio dari ${rows.length} item produk. `;
    if (crit.length > 0) {
      const topCrit = crit[0];
      text += `Terdapat ${crit.length} item dengan ketahanan stok di bawah tujuh hari kerja. Prioritas pengiriman segera diperlukan untuk ${topCrit.Brand} di gudang ${topCrit.Wh} dengan sisa ketahanan ${topCrit._coverDays.toFixed(1).replace('.', ',')} hari kerja.`;
    } else {
      text += `Seluruh item memiliki ketahanan stok yang aman berdasarkan rata-rata penjualan harian.`;
    }

    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'id-ID';
    u.rate = 1.1;
    const voices = window.speechSynthesis.getVoices();
    const idVoice = voices.find(v => /id[-_]ID/i.test(v.lang));
    if (idVoice) u.voice = idVoice;
    window.speechSynthesis.speak(u);
  };

  window.stopStockVoiceNarration = function () {
    try { window.speechSynthesis?.cancel(); } catch (_) {}
  };

  window.openDepStockAssistantOverlay = function () {
    if (!dsState.hasQueried || !dsState.filteredRecords.length) return;
    renderStockAssistantPanels();
    const el = document.getElementById('dsStockHoloOverlay');
    if (el) {
      el.classList.remove('hidden');
      el.style.display = 'flex';
    }
    dsState.isAssistantOpen = true;
    window.startStockVoiceNarration();
  };

  window.closeDepStockAssistantOverlay = function () {
    window.stopStockVoiceNarration();
    const el = document.getElementById('dsStockHoloOverlay');
    if (el) {
      el.classList.add('hidden');
      el.style.display = 'none';
    }
    dsState.isAssistantOpen = false;
  };

  window.shareStockSummaryToWhatsApp = function () {
    document.getElementById('dsAssistantWaMenu')?.classList.add('hidden');
    const rows = dsState.filteredRecords;
    const totBio = rows.reduce((a, b) => a + b._activeBio, 0);
    const crit = rows.filter(r => ['EMPTY', 'CRITICAL', 'LOW'].includes(r._riskStatus));
    const msg = `*DEP. STOCK STATUS SUMMARY*\n` +
      `• Total Bio Tersedia: *${totBio.toFixed(2)} Bio*\n` +
      `• Jumlah SKU Aktif: *${rows.length} SKU*\n` +
      `• SKU Critical/Low (≤7 WD): *${crit.length} SKU*\n` +
      (crit[0] ? `⚠️ Prioritas Kirim: *${crit[0].Brand}* (${crit[0].Wh} - ${crit[0]._coverDays.toFixed(1)} WD)` : '');
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  // =========================================================================
  // 7. INJECT TAMPILAN WORKSPACE: DEP. STOCK STATUS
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

      <!-- Baris Polos Trigger ANALYTICAL ASSISTANT -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="dsAssistantPlayBtn" disabled onclick="openDepStockAssistantOverlay()"
            title="Klik Inquiry terlebih dahulu untuk mengaktifkan Analytical Assistant"
            class="px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0">
            <span>▼</span>
            <span>PLAY</span>
          </button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
            ANALYTICAL ASSISTANT (STOCK COVER &amp; EARLY WARNING)
          </span>
        </div>

        <div id="dsSummaryPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-700 shrink-0">
          Stock Date: - • Total Pack: 0 • Total Bio: 0,00
        </div>
      </div>

      <!-- Header Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Dep. Stock Status</span>
          <span id="dsShowingLabel" class="ml-2 font-semibold text-slate-600">(0 rows loaded)</span>
        </div>
        <span id="dsRunRateBasisInfo" class="text-[10px] font-semibold text-blue-700">
          ※ Stock Cover (WD) dihitung otomatis dari rata-rata penjualan harian bulan aktif.
        </span>
      </div>

      <!-- Frame Tabel Utama (Virtual Scrolling) -->
      <div class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dsLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Loading Dep. Stock Status &amp; Calculating Stock Cover...</span>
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
  // 8. VIRTUAL SCROLL TABLE ENGINE
  // =========================================================================
  function buildStockRowHtml(r, idx, cols) {
    const rowBg = r._riskStatus === 'CRITICAL' || r._riskStatus === 'EMPTY'
      ? 'bg-rose-50/55'
      : (idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white');
    let cells = '';
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      const val = formatCellDisplay(col, r);
      const boldCls = col.key.startsWith('Total') ? 'font-bold text-slate-900' : '';
      cells += `<td style="width:${col.width};min-width:${col.width};text-align:${col.align};height:${ROW_HEIGHT_PX}px;" class="px-2.5 py-0.5 border-r border-slate-200 truncate ${boldCls}">${val}</td>`;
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
      const dStr = formatDateDisplay(r['Stock Date']);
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
  // 9. FETCH dep_stock.json & HITUNG RUN-RATE PENJUALAN BULAN TERBARU
  // =========================================================================
  async function loadLatestSalesRunRateMap() {
    if (Object.keys(dsState.runRateMap).length > 0) return dsState.runRateMap;

    try {
      const candidateMonths = [];

      // 1. Ekstrak semua pola YYYY-MM dari sales_manifest.json
      for (const u of ['data/sales_manifest.json', './data/sales_manifest.json', '/qmaps/data/sales_manifest.json']) {
        try {
          const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const rawText = await res.text();
            const matches = rawText.match(/20\d{2}-(?:0[1-9]|1[0-2])/g);
            if (matches && matches.length > 0) {
              Array.from(new Set(matches)).sort().reverse().forEach(m => candidateMonths.push(m));
              break;
            }
          }
        } catch (_) {}
      }

      // 2. Tambahkan fallback bulan berjalan (2026-12) & 2 bulan sebelumnya
      const now = new Date();
      for (let offset = 0; offset <= 2; offset++) {
        const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!candidateMonths.includes(ym)) candidateMonths.push(ym);
      }

      // 3. Muat file penjualan bulanan terbaru yang memiliki baris transaksi > 0
      for (const ym of candidateMonths) {
        let loadedJson = null;
        for (const u of [`data/sales_${ym}.json`, `./data/sales_${ym}.json`, `/qmaps/data/sales_${ym}.json`]) {
          try {
            const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) {
              loadedJson = await res.json();
              break;
            }
          } catch (_) {}
        }

        if (!loadedJson) continue;

        const headers = Array.isArray(loadedJson.headers) ? loadedJson.headers : SALES_FALLBACK_HEADERS;
        const rows = Array.isArray(loadedJson)
          ? loadedJson
          : (loadedJson.records || loadedJson.rows || loadedJson.data || []);

        if (!Array.isArray(rows) || rows.length === 0) continue;

        const acc = {};
        let maxDay = 1;

        for (let i = 0; i < rows.length; i++) {
          let r = rows[i];
          if (Array.isArray(r)) {
            const mapped = {};
            for (let h = 0; h < headers.length; h++) mapped[headers[h]] = r[h];
            r = mapped;
          }

          const wh = getFieldLoose(r, ['Ws. Name', 'Wh', 'Warehouse', 'WH'], '');
          const brd = getFieldLoose(r, ['Brand', 'SKU', 'Product'], '');
          const bio = parseNumericSafe(getFieldLoose(r, ['Bio', 'Total Bio'], 0));
          const qty = parseNumericSafe(getFieldLoose(r, ['Sales Qty.', 'Qty'], 0));
          const dtRaw = String(getFieldLoose(r, ['Sales Date', 'Date'], '')).trim();

          const dMatchIso = dtRaw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
          const dMatchSlash = dtRaw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
          if (dMatchIso) {
            const dNum = Number(dMatchIso[3]);
            if (dNum > maxDay) maxDay = dNum;
          } else if (dMatchSlash) {
            const p1 = Number(dMatchSlash[1]);
            const p2 = Number(dMatchSlash[2]);
            const dNum = p1 > 12 ? p1 : p2;
            if (dNum > maxDay) maxDay = dNum;
          }

          if (wh && brd) {
            const key = `${normalizeWhKey(wh)}||${normalizeBrandKey(brd)}`;
            if (!acc[key]) acc[key] = { bio: 0, pack: 0 };
            acc[key].bio += bio;
            acc[key].pack += qty;
          }
        }

        const [yrNum, moNum] = ym.split('-').map(Number);
        const { wdCount } = countWorkingDaysMonToSat(yrNum, moNum, maxDay);
        const safeWd = Math.max(1, wdCount);

        Object.keys(acc).forEach(k => {
          dsState.runRateMap[k] = {
            avgBioPerWd: acc[k].bio / safeWd,
            avgPackPerWd: acc[k].pack / safeWd,
            mtdBio: acc[k].bio,
            elapsedWd: safeWd
          };
        });

        dsState.runRatePeriodLabel = `${ym} (${safeWd} WD • ${Object.keys(acc).length} SKU)`;
        break;
      }
    } catch (_) {}

    return dsState.runRateMap;
  }

  async function loadDepStockJson(forceRefresh = false) {
    if (!forceRefresh && dsState.rawRecords.length > 0) return dsState.rawRecords;

    const urls = ['data/dep_stock.json', './data/dep_stock.json', '/qmaps/data/dep_stock.json'];
    let parsedRows = [];

    for (const u of urls) {
      try {
        const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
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

    const access = getUserWarehouseAccess();
    const whSet = new Set();
    const brandSet = new Set();
    parsedRows.forEach(r => {
      const w = String(r['Wh'] || '').trim();
      const b = String(r['Brand'] || '').trim();
      if (w && w !== '-') {
        if (access.isTopMgr || !access.assignedWh || normalizeWhKey(w) === normalizeWhKey(access.assignedWh)) {
          whSet.add(w);
        }
      }
      if (b && b !== '-') brandSet.add(b);
    });

    dsState.optionsCache.wh = Array.from(whSet).sort();
    dsState.optionsCache.brand = Array.from(brandSet).sort();
    return parsedRows;
  }

  window.runDepStockInquiry = async function () {
    injectDepStockSection();
    applyRoleWarehouseLockUi();

    const overlay = document.getElementById('dsLoadingOverlay');
    const inqBtn = document.getElementById('dsInquiryBtn');
    const inqLbl = document.getElementById('dsInquiryLabel');

    if (overlay) { overlay.classList.remove('hidden'); overlay.style.display = 'flex'; }
    if (inqBtn) inqBtn.disabled = true;
    if (inqLbl) inqLbl.textContent = 'Retrieving...';

    try {
      const [allRows] = await Promise.all([
        loadDepStockJson(true),
        loadLatestSalesRunRateMap()
      ]);

      dsState.hasQueried = true;
      const access = getUserWarehouseAccess();
      const selWh = dsState.multiFilters.wh;
      const selBrand = dsState.multiFilters.brand;

      const matched = allRows.filter(r => {
        const rowWh = String(r['Wh'] || '').trim();
        if (!access.isTopMgr && access.assignedWh && normalizeWhKey(rowWh) !== normalizeWhKey(access.assignedWh)) {
          return false;
        }
        if (selWh.size > 0 && !selWh.has(rowWh)) return false;
        if (selBrand.size > 0 && !selBrand.has(String(r['Brand'] || '').trim())) return false;
        return true;
      });

      dsState.filteredRecords = enrichRecordsWithStockCover(matched);

      const basisEl = document.getElementById('dsRunRateBasisInfo');
      if (basisEl && dsState.runRatePeriodLabel !== '-') {
        basisEl.textContent = `※ Stock Cover (WD) dihitung dari rata-rata penjualan harian ${dsState.runRatePeriodLabel}.`;
      }

      setStockAssistantPlayEnabled(dsState.filteredRecords.length > 0);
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
    window.closeDepStockAssistantOverlay();
    dsState.filteredRecords = [];
    dsState.hasQueried = false;
    dsState.lastVRange = { start: -1, end: -1, total: -1 };
    setStockAssistantPlayEnabled(false);

    Object.keys(dsState.multiFilters).forEach(k => {
      dsState.multiFilters[k].clear();
      updateDsMultiButtonLabel(k);
    });

    applyRoleWarehouseLockUi();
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
        cols.map(col => {
          if (col.type === 'cover') {
            return `"${row._riskStatus === 'NO SALES' ? 'No Sales' : row._coverDays.toFixed(1) + ' WD (' + row._riskStatus + ')'}"`;
          }
          return `"${String(formatCellDisplay(col, row)).replace(/"/g, '""')}"`;
        }).join(',')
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

  // =========================================================================
  // 10. AUTO-CLOSE TAB SAAT PINDAH KE MENU LAIN
  // =========================================================================
  function closeDepStockTabSilently() {
    window.closeDepStockAssistantOverlay();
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

    if (typeof window.switchTab === 'function') {
      const origSwitchTab = window.switchTab;
      window.switchTab = function (tabName, ...args) {
        if (tabName !== 'depstock') closeDepStockTabSilently();
        return origSwitchTab.apply(this, [tabName, ...args]);
      };
    }

    if (typeof window.hideAllWorkspaceSections === 'function') {
      const origHideAll = window.hideAllWorkspaceSections;
      window.hideAllWorkspaceSections = function (...args) {
        closeDepStockTabSilently();
        return origHideAll.apply(this, args);
      };
    }

    document.addEventListener('click', (e) => {
      const clickedNav = e.target.closest('[data-sidebar-leaf], [onclick*="switchTab"], [onclick*="openSalesmanSalesDetailView"], [onclick*="openOrgChartModule"], [onclick*="openUserManagementModule"]');
      if (clickedNav && !clickedNav.closest('#qmapsMenuDepSalesWrap')) {
        closeDepStockTabSilently();
      }
    }, true);
  }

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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startSidebarMenuWatcher);
  } else {
    startSidebarMenuWatcher();
  }
})();
