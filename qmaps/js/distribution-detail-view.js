// =========================================================================
// QMAPS MODULE: REPORT MNT. -> DISTRIBUTION DETAIL VIEW (NON-KA_WH + SUMMARY TOP)
// File: qmaps/js/distribution-detail-view.js
// Data Source: Master Customer API (Cust Detail Inquiry) + sales_YYYY-MM.json
// =========================================================================
(function () {
  window.__QMAPS_DISTRIBUTION_DETAIL_LOADED__ = true;

  const ROW_HEIGHT_PX = 28;

  const SALES_FALLBACK_HEADERS = [
    'Ws. Name', 'CH', 'Region', 'Sales Date', 'Customer Code',
    'Customer Name', 'Brand', 'Sales Qty.', 'Sales Price', 'Bio',
    'FACTORY', 'FAM'
  ];

  const distState = {
    masterOutlets: [],
    masterLoaded: false,
    manifestMonths: [],
    salesByMonthCache: {},       // { '2026-12': [normalizedRows...] }
    brandLaunchMeta: {},         // { 'BRAND_KEY': { brandName, firstDate, firstYm, ageDays, status: 'Existing'|'Npl' } }
    brandLaunchScanned: false,
    latestRefDate: null,
    summaryRows: [],             // [Grand Total, Banjarmasin_WH, Batulicin_WH, Hulu Sungai_WH]
    tableRows: [],
    activeBrandCols: [],         // [{ brandKey, brandName, status, firstYm, firstDate, totalPack }]
    intelligence: null,
    hasQueried: false,
    isAssistantOpen: false,
    vScrollRaf: null,
    lastVRange: { start: -1, end: -1, total: -1 },
    multiFilters: {
      wh: new Set(),
      region: new Set(),
      ch: new Set(),
      brand: new Set(),
      month: new Set(),
      week: new Set(),
      status: '' // '', 'Existing', 'Npl'
    },
    optionsCache: {
      wh: [],
      region: [],
      ch: [],
      brand: [],
      month: [],
      week: ['Week 1 (Tgl 1-7)', 'Week 2 (Tgl 8-14)', 'Week 3 (Tgl 15-21)', 'Week 4 (Tgl 22-28)', 'Week 5 (Tgl 29-31)']
    }
  };

  // =========================================================================
  // 1. HELPER NORMALISASI, PENGECUALIAN KA_WH & URUTAN WAREHOUSE BAKU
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

  // KA_WH / KA dikecualikan sepenuhnya dari Distribution Detail View
  function isExcludedKaWarehouse(whRaw) {
    const norm = normalizeWhKey(whRaw);
    return norm === 'KA' || norm === 'KAWH';
  }

  function formatWhDisplay(whRaw) {
    const k = normalizeWhKey(whRaw);
    if (k.includes('BANJARMASIN')) return 'Banjarmasin_WH';
    if (k.includes('BATULICIN')) return 'Batulicin_WH';
    if (k.includes('HULUSUNGAI')) return 'Hulu Sungai_WH';
    if (k === 'KA' || k === 'KAWH') return 'KA_WH';
    return String(whRaw || '-').trim();
  }

  function getWarehouseSortRank(whRaw) {
    const norm = normalizeWhKey(whRaw);
    if (norm.includes('BANJARMASIN')) return 1;
    if (norm.includes('BATULICIN')) return 2;
    if (norm.includes('HULUSUNGAI')) return 3;
    return 99;
  }

  function compareWarehousesByPriority(whA, whB) {
    const rA = getWarehouseSortRank(whA);
    const rB = getWarehouseSortRank(whB);
    if (rA !== rB) return rA - rB;
    return String(whA || '').localeCompare(String(whB || ''));
  }

  // CH selain WS otomatis menjadi NON WS
  function normalizeChKey(chRaw) {
    const clean = String(chRaw || '').toUpperCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return clean === 'WS' ? 'WS' : 'NON WS';
  }

  function normalizeBrandKey(brdRaw) {
    return String(brdRaw || '').toUpperCase().replace(/\s+/g, ' ').trim();
  }

  function normalizeCodeKey(codeRaw) {
    const s = String(codeRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
    if (/^\d+$/.test(s)) return String(Number(s));
    return s;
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

  function toIsoDateStr(raw, hintYm = '') {
    const s = String(raw || '').trim();
    if (!s) return hintYm ? `${hintYm}-01` : '';

    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) {
      const y = iso[1];
      const m = Number(iso[2]);
      const d = Number(iso[3]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }

    const slash = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (slash) {
      const p1 = Number(slash[1]);
      const p2 = Number(slash[2]);
      const y = slash[3];
      const hintMonth = hintYm ? Number(hintYm.slice(5, 7)) : 0;

      let month = p2;
      let day = p1;

      if (p1 > 12 && p2 <= 12) {
        day = p1;
        month = p2;
      } else if (p2 > 12 && p1 <= 12) {
        month = p1;
        day = p2;
      } else if (hintMonth >= 1 && hintMonth <= 12) {
        if (p1 === hintMonth && p2 !== hintMonth) {
          month = p1;
          day = p2;
        } else {
          day = p1;
          month = p2;
        }
      }

      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }

    return hintYm ? `${hintYm}-01` : '';
  }

  function getWeekLabelFromIsoDate(isoStr) {
    const day = Number((isoStr || '').slice(8, 10)) || 1;
    if (day <= 7) return 'Week 1 (Tgl 1-7)';
    if (day <= 14) return 'Week 2 (Tgl 8-14)';
    if (day <= 21) return 'Week 3 (Tgl 15-21)';
    if (day <= 28) return 'Week 4 (Tgl 22-28)';
    return 'Week 5 (Tgl 29-31)';
  }

  // =========================================================================
  // 2. INJECT SUB-MENU "Distribution Detail View" DI BAWAH "Sales Detail View"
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

  function injectDistributionSidebarMenu() {
    if (document.getElementById('qmapsSubMenuDistDetailBtn')) return true;

    const searchRoot = document.getElementById('leftSidebarSelectPanel') || document.getElementById('appShell') || document.body;
    const allNodes = Array.from(searchRoot.querySelectorAll('*'));

    const salesLeafText = allNodes.find(el => {
      if (el.children.length > 0) return false;
      return /^Sales\s*Detail\s*View$/i.test((el.textContent || '').trim());
    });

    if (!salesLeafText) return false;

    const salesLeafItem = salesLeafText.closest('li') || salesLeafText.closest('[data-sidebar-leaf], button, a') || salesLeafText.parentElement;
    if (!salesLeafItem || !salesLeafItem.parentElement) return false;

    const clonedItem = salesLeafItem.cloneNode(true);
    const btnEl = clonedItem.matches('[data-sidebar-leaf], button, a')
      ? clonedItem
      : (clonedItem.querySelector('[data-sidebar-leaf], button, a') || clonedItem);

    btnEl.id = 'qmapsSubMenuDistDetailBtn';
    btnEl.setAttribute('data-sidebar-leaf', 'distribution-detail');
    btnEl.classList.remove('is-active', 'bg-sky-100', 'text-[#0284C7]');
    btnEl.setAttribute('onclick', 'selectSidebarLeaf(this); openDistributionDetailView();');
    replaceExactTextNode(clonedItem, /Sales\s*Detail\s*View/i, 'Distribution Detail View');

    salesLeafItem.insertAdjacentElement('afterend', clonedItem);
    return true;
  }

  function startSidebarWatcher() {
    if (injectDistributionSidebarMenu()) return;
    const observer = new MutationObserver(() => {
      if (injectDistributionSidebarMenu()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      if (injectDistributionSidebarMenu() || tries >= 40) {
        clearInterval(timer);
        observer.disconnect();
      }
    }, 300);
  }

  // =========================================================================
  // 3. LOADER MASTER DATA OUTLET (NON-KA_WH) & SALES BULANAN
  // =========================================================================
  async function ensureMasterCustomersLoaded() {
    if (distState.masterLoaded && distState.masterOutlets.length > 0) return distState.masterOutlets;

    let rawList = [];
    if (typeof state !== 'undefined' && Array.isArray(state.outlets) && state.outlets.length > 0) {
      rawList = state.outlets;
    }

    try {
      const resp = await fetch('https://ktng.asia/api/customers?limit=25000&includeRaw=0&all=1');
      const json = await resp.json();
      if (json && json.success && Array.isArray(json.customers) && json.customers.length >= rawList.length) {
        rawList = json.customers;
      }
    } catch (_) {}

    const whSet = new Set();
    const regSet = new Set();
    const chSet = new Set();

    distState.masterOutlets = rawList.map(c => {
      const whRaw = getFieldLoose(c, ['wh', 'Wh', 'ws_name', 'Ws. Name', 'warehouse', 'amo'], '-');
      if (isExcludedKaWarehouse(whRaw)) return null;

      const whDisp = formatWhDisplay(whRaw);
      const chVal = normalizeChKey(getFieldLoose(c, ['ch', 'CH', 'channel', 'Channel', 'outlet_type'], 'NON WS'));
      const regVal = String(getFieldLoose(c, ['region', 'Region', 'reg', 'area'], '-')).trim().toUpperCase();
      const codeVal = normalizeCodeKey(getFieldLoose(c, ['cust_code', 'customer_code', 'Customer Code', 'code', 'id'], ''));

      if (whDisp && whDisp !== '-') whSet.add(whDisp);
      if (regVal && regVal !== '-') regSet.add(regVal);
      if (chVal) chSet.add(chVal);

      return {
        whKey: normalizeWhKey(whDisp),
        whDisp,
        ch: chVal,
        region: regVal || '-',
        custCode: codeVal
      };
    }).filter(x => x && (x.custCode || x.region !== '-'));

    distState.optionsCache.wh = Array.from(whSet).sort(compareWarehousesByPriority);
    distState.optionsCache.region = Array.from(regSet).sort();
    distState.optionsCache.ch = Array.from(chSet).sort();
    distState.masterLoaded = true;
    return distState.masterOutlets;
  }

  async function ensureSalesManifestAndBrandLaunchHistory() {
    if (distState.manifestMonths.length === 0) {
      for (const u of ['data/sales_manifest.json', './data/sales_manifest.json', '/qmaps/data/sales_manifest.json']) {
        try {
          const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const txt = await res.text();
            const matches = txt.match(/20\d{2}-(?:0[1-9]|1[0-2])/g);
            if (matches && matches.length > 0) {
              distState.manifestMonths = Array.from(new Set(matches)).sort();
              break;
            }
          }
        } catch (_) {}
      }
      if (distState.manifestMonths.length === 0) {
        distState.manifestMonths = ['2026-12'];
      }
      distState.optionsCache.month = [...distState.manifestMonths].reverse();
    }

    if (distState.brandLaunchScanned) return distState.brandLaunchMeta;

    const sortedMonths = [...distState.manifestMonths].sort();
    let globalMaxDate = '';
    const brandSet = new Set();

    for (const ym of sortedMonths) {
      const rows = await loadSingleSalesMonth(ym);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r.brandKey) continue;
        brandSet.add(r.brandName);
        if (r.isoDate && r.isoDate > globalMaxDate) globalMaxDate = r.isoDate;

        const existing = distState.brandLaunchMeta[r.brandKey];
        const candidateDate = r.isoDate || `${ym}-01`;
        if (!existing) {
          distState.brandLaunchMeta[r.brandKey] = {
            brandKey: r.brandKey,
            brandName: r.brandName,
            firstDate: candidateDate,
            firstYm: candidateDate.slice(0, 7)
          };
        } else if (candidateDate < existing.firstDate) {
          existing.firstDate = candidateDate;
          existing.firstYm = candidateDate.slice(0, 7);
        }
      }
    }

    const latestYm = sortedMonths[sortedMonths.length - 1] || '2026-12';
    const refIso = globalMaxDate || `${latestYm}-28`;
    distState.latestRefDate = refIso;

    const refDateObj = new Date(`${refIso}T00:00:00`);
    const refMs = Number.isFinite(refDateObj.getTime()) ? refDateObj.getTime() : Date.now();
    const [refY, refM] = refIso.split('-').map(Number);

    Object.values(distState.brandLaunchMeta).forEach(meta => {
      const firstDateObj = new Date(`${meta.firstDate}T00:00:00`);
      const [fY, fM] = (meta.firstYm || latestYm).split('-').map(Number);
      const monthSpan = ((refY - fY) * 12) + (refM - fM);

      let diffDays = monthSpan * 30;
      if (Number.isFinite(firstDateObj.getTime())) {
        diffDays = Math.max(0, Math.round((refMs - firstDateObj.getTime()) / (1000 * 60 * 60 * 24)));
      }

      // Lebih dari 3 bulan = Existing, belum 3 bulan = Npl
      meta.ageDays = diffDays;
      meta.status = (diffDays > 90 || monthSpan >= 3) ? 'Existing' : 'Npl';
    });

    distState.optionsCache.brand = Array.from(brandSet).sort();
    distState.brandLaunchScanned = true;
    return distState.brandLaunchMeta;
  }

  async function loadSingleSalesMonth(ym) {
    if (distState.salesByMonthCache[ym]) return distState.salesByMonthCache[ym];

    for (const u of [`data/sales_${ym}.json`, `./data/sales_${ym}.json`, `/qmaps/data/sales_${ym}.json`]) {
      try {
        const res = await fetch(u);
        if (res.ok) {
          const json = await res.json();
          const headers = Array.isArray(json.headers) ? json.headers : SALES_FALLBACK_HEADERS;
          const rawArr = Array.isArray(json)
            ? json
            : (json.records || json.rows || json.data || []);

          const normalized = rawArr.map(item => {
            let obj = item;
            if (Array.isArray(item)) {
              obj = {};
              for (let h = 0; h < headers.length; h++) obj[headers[h]] = item[h];
            }
            const whRaw = getFieldLoose(obj, ['Ws. Name', 'Wh', 'Warehouse'], '-');
            if (isExcludedKaWarehouse(whRaw)) return null;

            const whDisp = formatWhDisplay(whRaw);
            const chVal = normalizeChKey(getFieldLoose(obj, ['CH', 'Ch', 'Channel'], 'NON WS'));
            const regVal = String(getFieldLoose(obj, ['Region', 'Reg'], '-')).trim().toUpperCase();
            const isoDate = toIsoDateStr(getFieldLoose(obj, ['Sales Date', 'Date'], ''), ym);
            const custCode = normalizeCodeKey(getFieldLoose(obj, ['Customer Code', 'cust_code'], ''));
            const brandName = String(getFieldLoose(obj, ['Brand', 'SKU'], '')).trim();
            const qty = parseNumericSafe(getFieldLoose(obj, ['Sales Qty.', 'Qty'], 0));
            const bio = parseNumericSafe(getFieldLoose(obj, ['Bio', 'Total Bio'], 0));

            return {
              ym,
              whKey: normalizeWhKey(whDisp),
              whDisp,
              ch: chVal,
              region: regVal || '-',
              isoDate,
              weekLabel: getWeekLabelFromIsoDate(isoDate),
              custCode,
              brandName,
              brandKey: normalizeBrandKey(brandName),
              qty,
              bio
            };
          }).filter(Boolean);

          distState.salesByMonthCache[ym] = normalized;
          return normalized;
        }
      } catch (_) {}
    }

    distState.salesByMonthCache[ym] = [];
    return [];
  }

  // =========================================================================
  // 4. KOMPONEN FILTER MULTI-SELECT CHECKLIST DROPDOWN
  // =========================================================================
  function buildDistMultiSelectHtml(filterKey, label, isHighlight = false) {
    const bgCls = isHighlight ? 'bg-[#FFF9DB] border-amber-400 font-bold' : 'bg-white border-slate-300';
    return `
      <div class="flex items-center gap-1.5 relative" data-dist-ms-wrap="${filterKey}">
        <label class="w-16 text-right font-semibold text-slate-700 shrink-0 truncate" title="${label}">${label}</label>
        <div class="relative w-full min-w-0">
          <button type="button" id="distMsBtn_${filterKey}" onclick="toggleDistMultiDropdown('${filterKey}', event)"
            class="w-full px-2 py-1 ${bgCls} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate">
            <span id="distMsLabel_${filterKey}" class="truncate">ALL</span>
            <span class="text-[8px] text-slate-500 shrink-0">▾</span>
          </button>

          <div id="distMsPanel_${filterKey}" onclick="event.stopPropagation()"
            class="hidden absolute left-0 mt-0.5 w-60 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
            <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1">
              <input type="text" id="distMsSearch_${filterKey}" oninput="renderDistMultiOptions('${filterKey}')"
                placeholder="Cari ${label}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
              <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                <button type="button" onclick="selectAllDistMulti('${filterKey}', true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
                <button type="button" onclick="selectAllDistMulti('${filterKey}', false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button>
              </div>
            </div>
            <div id="distMsList_${filterKey}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div>
          </div>
        </div>
      </div>
    `;
  }

  window.toggleDistMultiDropdown = function (filterKey, e) {
    if (e) e.stopPropagation();
    const panel = document.getElementById(`distMsPanel_${filterKey}`);
    const willOpen = panel && panel.classList.contains('hidden');

    document.querySelectorAll('[id^="distMsPanel_"]').forEach(p => {
      p.classList.add('hidden');
      p.classList.remove('flex');
    });

    if (willOpen && panel) {
      panel.classList.remove('hidden');
      panel.classList.add('flex');
      window.renderDistMultiOptions(filterKey);
      setTimeout(() => document.getElementById(`distMsSearch_${filterKey}`)?.focus(), 40);
    }
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-dist-ms-wrap]')) {
      document.querySelectorAll('[id^="distMsPanel_"]').forEach(p => {
        p.classList.add('hidden');
        p.classList.remove('flex');
      });
    }
  });

  function updateDistMultiButtonLabel(filterKey) {
    const lbl = document.getElementById(`distMsLabel_${filterKey}`);
    if (!lbl) return;
    const selected = Array.from(distState.multiFilters[filterKey] || []);
    if (selected.length === 0) lbl.textContent = 'ALL';
    else if (selected.length === 1) lbl.textContent = selected[0];
    else lbl.textContent = `${selected.length} dipilih (${selected[0]}...)`;
  }

  window.toggleDistMultiOption = function (filterKey, val, checked) {
    const set = distState.multiFilters[filterKey];
    if (!set) return;
    if (checked) set.add(val);
    else set.delete(val);
    updateDistMultiButtonLabel(filterKey);
  };

  window.selectAllDistMulti = function (filterKey, selectAll) {
    const set = distState.multiFilters[filterKey];
    if (!set) return;
    set.clear();
    if (selectAll) {
      (distState.optionsCache[filterKey] || []).forEach(v => set.add(v));
    }
    updateDistMultiButtonLabel(filterKey);
    window.renderDistMultiOptions(filterKey);
  };

  window.renderDistMultiOptions = function (filterKey) {
    const listEl = document.getElementById(`distMsList_${filterKey}`);
    if (!listEl) return;
    const q = (document.getElementById(`distMsSearch_${filterKey}`)?.value || '').trim().toLowerCase();
    const opts = (distState.optionsCache[filterKey] || []).filter(v => !q || v.toLowerCase().includes(q));
    const selectedSet = distState.multiFilters[filterKey] || new Set();

    if (opts.length === 0) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Tidak ada opsi tersedia</div>`;
      return;
    }

    listEl.innerHTML = opts.map(v => {
      const checkedAttr = selectedSet.has(v) ? 'checked' : '';
      const escapedVal = v.replace(/"/g, '&quot;');
      return `
        <label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none">
          <input type="checkbox" ${checkedAttr} onchange="toggleDistMultiOption('${filterKey}', this.value, this.checked)" value="${escapedVal}" class="rounded-xs accent-[#3A5F85]" />
          <span class="truncate text-slate-700 font-semibold" title="${escapedVal}">${escapedVal}</span>
        </label>
      `;
    }).join('');
  };

  // =========================================================================
  // 5. ANALYTICAL ASSISTANT HOLOGRAM & SHARE WA IMAGE PNG (NON-KA_WH)
  // =========================================================================
  function setDistAssistantPlayEnabled(enabled) {
    const btn = document.getElementById('distAssistantPlayBtn');
    if (!btn) return;
    const ok = Boolean(enabled);
    btn.disabled = !ok;
    btn.className = ok
      ? 'px-2.5 py-0.5 bg-gradient-to-r from-[#2B547E] to-[#0284C7] hover:opacity-95 text-white border border-sky-700 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs'
      : 'px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0';
  }

  function computeDistributionIntelligence() {
    const rows = distState.tableRows || [];
    const brandCols = distState.activeBrandCols || [];
    const grandRow = distState.summaryRows.find(s => s.isGrandTotal);
    const whSummaryRows = distState.summaryRows.filter(s => !s.isGrandTotal);

    let totMaster = grandRow ? grandRow.masterOutletsCount : 0;
    let totActiveBuyers = grandRow ? grandRow.uniqueBuyersCount : 0;
    let totPackAll = grandRow ? grandRow.totalPackQty : 0;
    const overallActiveMonthlyPct = grandRow ? grandRow.pctOutletActiveMonthly : 0;
    const overallDropsizeMonthly = grandRow ? grandRow.dropsizePack : 0;

    const whChCounts = {};
    rows.forEach(r => {
      const w = r.whDisp;
      if (!whChCounts[w]) whChCounts[w] = { wsOutlets: 0, nonWsOutlets: 0 };
      if (r.ch === 'WS') whChCounts[w].wsOutlets += r.masterOutletsCount;
      else whChCounts[w].nonWsOutlets += r.masterOutletsCount;
    });

    const whList = whSummaryRows.map(w => ({
      name: w.whDisp,
      masterOutlets: w.masterOutletsCount,
      activePct: w.pctOutletActiveMonthly,
      avgDropsize: w.dropsizePack,
      totalPack: w.totalPackQty,
      wsOutlets: whChCounts[w.whDisp]?.wsOutlets || 0,
      nonWsOutlets: whChCounts[w.whDisp]?.nonWsOutlets || 0
    })).sort((a, b) => compareWarehousesByPriority(a.name, b.name));

    const brandSummary = brandCols.map(b => ({
      ...b,
      avgDistPct: grandRow ? (grandRow.brandDistMap[b.brandKey] || 0) : 0
    }));

    const existingBrands = brandSummary.filter(b => b.status === 'Existing');
    const nplBrands = brandSummary.filter(b => b.status === 'Npl');

    const focusOpportunities = rows
      .filter(r => r.masterOutletsCount >= 5)
      .sort((a, b) => a.pctOutletActiveMonthly - b.pctOutletActiveMonthly)
      .slice(0, 12);

    return {
      totMaster,
      totActiveBuyers,
      totPackAll,
      overallActiveMonthlyPct,
      overallDropsizeMonthly,
      whList,
      brandSummary,
      existingBrands,
      nplBrands,
      focusOpportunities
    };
  }

  function ensureDistAssistantOverlay() {
    if (document.getElementById('distHoloOverlay')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    if (mainEl) mainEl.classList.add('relative');

    mainEl.insertAdjacentHTML('beforeend', `
      <div id="distHoloOverlay" style="display:none; background: radial-gradient(ellipse 80% 35% at 50% 100%, rgba(56, 189, 248, 0.25) 0%, rgba(6, 14, 28, 0.90) 100%); backdrop-filter: blur(3px);"
        class="absolute inset-0 z-50 flex-col justify-between p-2.5 text-slate-100 overflow-hidden">
        <!-- Top Bar -->
        <div class="bg-slate-950/90 border border-cyan-400/45 rounded-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/60 text-cyan-200 font-extrabold text-[9.5px] tracking-widest uppercase">
              DISTRIBUTION INTELLIGENCE
            </span>
            <span class="text-[12.5px] font-extrabold text-white uppercase">ANALYTICAL ASSISTANT • DISTRIBUTION DETAIL VIEW</span>
            <span id="distHoloScopePill" class="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 font-semibold text-[9.5px]">Periode: ALL</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="startDistVoiceNarration()"
              class="px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
              <span>▶</span><span>Replay Voice</span>
            </button>
            <button type="button" onclick="stopDistVoiceNarration()"
              class="px-2.5 py-1 bg-rose-600/90 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer">
              <span>⏹</span><span>Stop</span>
            </button>
            <button type="button" id="distShareWaImgBtn" onclick="shareDistDashboardImageToWa()"
              class="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/70 text-[10px] font-extrabold rounded-full flex items-center gap-1.5 cursor-pointer shadow-sm">
              <span>🖼️</span><span id="distShareWaImgLabel">Share WA (Image)</span>
            </button>
            <button type="button" onclick="closeDistAssistantOverlay()"
              class="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-extrabold rounded-full cursor-pointer">
              ✕ BACK
            </button>
          </div>
        </div>

        <!-- 4 KPI Distribusi -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 my-1.5 shrink-0">
          <div class="bg-slate-950/85 border border-cyan-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-cyan-200 uppercase">% OUTLET ACTIVE MONTHLY</div>
            <div id="distHoloActiveVal" class="text-[19px] font-extrabold text-white mt-0.5">0,0%</div>
            <div id="distHoloActiveSub" class="text-[9.5px] text-emerald-300 font-semibold">0 Aktif dari 0 Master Outlet</div>
          </div>
          <div class="bg-slate-950/85 border border-sky-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-sky-200 uppercase">DROPSIZE MONTHLY</div>
            <div id="distHoloDropVal" class="text-[19px] font-extrabold text-sky-300 mt-0.5">0,0 Pack</div>
            <div id="distHoloDropSub" class="text-[9.5px] text-slate-300 font-semibold">Total Volume: 0 Pack</div>
          </div>
          <div class="bg-slate-950/85 border border-emerald-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-emerald-200 uppercase">TOP EXISTING (&gt; 3 BULAN)</div>
            <div id="distHoloExistVal" class="text-[16px] font-extrabold text-emerald-300 mt-1 truncate">-</div>
            <div id="distHoloExistSub" class="text-[9.5px] text-slate-300 font-semibold truncate">Distribusi: 0,0%</div>
          </div>
          <div class="bg-slate-950/85 border border-amber-400/45 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-amber-200 uppercase">TOP NPL (SEJAK LAUNCHING)</div>
            <div id="distHoloNplVal" class="text-[16px] font-extrabold text-amber-300 mt-1 truncate">-</div>
            <div id="distHoloNplSub" class="text-[9.5px] text-amber-100 font-semibold truncate">0 Brand Npl Terpantau</div>
          </div>
        </div>

        <!-- 3 Kolom Sejajar Fit-In-Frame -->
        <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 overflow-hidden">
          <!-- Kolom 1 (4 Cols): Outlet Active & Dropsize per Warehouse -->
          <div class="lg:col-span-4 bg-slate-950/85 border border-cyan-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-cyan-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase">1. ACTIVE &amp; DROPSIZE PER WH</span>
              <span class="text-[9px] text-cyan-300 font-semibold">Urutan Baku WH</span>
            </div>
            <div id="distHoloWhListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10.5px]"></div>
          </div>

          <!-- Kolom 2 (4 Cols): % Distribution Brand (Fast Moving -> Slow Moving) -->
          <div class="lg:col-span-4 bg-slate-950/85 border border-amber-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-amber-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-amber-300 uppercase">2. % DISTRIBUTION BRAND</span>
              <span class="text-[9px] font-bold text-cyan-200">Fast → Slow Moving</span>
            </div>
            <div id="distHoloBrandListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10px]"></div>
          </div>

          <!-- Kolom 3 (4 Cols): Fokus Pemerataan Outlet (Lowest Active %) -->
          <div class="lg:col-span-4 bg-slate-950/85 border border-rose-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-rose-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-rose-300 uppercase">3. FOKUS EKSPANSI OUTLET</span>
              <span class="text-[9px] font-bold text-rose-200">Active Monthly Terendah</span>
            </div>
            <div id="distHoloFocusListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10px]"></div>
          </div>
        </div>
      </div>
    `);
  }

  function renderDistAssistantPanels() {
    ensureDistAssistantOverlay();
    const intel = distState.intelligence || computeDistributionIntelligence();

    const selMonths = Array.from(distState.multiFilters.month);
    const scopeText = selMonths.length > 0 ? selMonths.join(', ') : (distState.manifestMonths[distState.manifestMonths.length - 1] || 'ALL');
    document.getElementById('distHoloScopePill').textContent = `Periode: ${scopeText}`;

    document.getElementById('distHoloActiveVal').textContent = `${intel.overallActiveMonthlyPct.toFixed(1).replace('.', ',')}%`;
    document.getElementById('distHoloActiveSub').textContent = `${intel.totActiveBuyers.toLocaleString('id-ID')} Aktif dari ${intel.totMaster.toLocaleString('id-ID')} Master Outlet`;

    document.getElementById('distHoloDropVal').textContent = `${intel.overallDropsizeMonthly.toFixed(1).replace('.', ',')} Pack`;
    document.getElementById('distHoloDropSub').textContent = `Total Volume: ${Math.round(intel.totPackAll).toLocaleString('id-ID')} Pack`;

    const topEx = intel.existingBrands[0];
    document.getElementById('distHoloExistVal').textContent = topEx ? topEx.brandName : '-';
    document.getElementById('distHoloExistSub').textContent = topEx
      ? `Distribusi Monthly: ${topEx.avgDistPct.toFixed(1).replace('.', ',')}%`
      : 'Tidak ada brand Existing';

    const topNpl = intel.nplBrands[0];
    document.getElementById('distHoloNplVal').textContent = topNpl ? topNpl.brandName : 'Belum ada Npl';
    document.getElementById('distHoloNplSub').textContent = topNpl
      ? `Sejak ${topNpl.firstYm}: ${topNpl.avgDistPct.toFixed(1).replace('.', ',')}% (${intel.nplBrands.length} Brand Npl)`
      : 'Seluruh brand berusia > 3 bulan';

    document.getElementById('distHoloWhListBox').innerHTML = intel.whList.map((w, i) => `
      <div class="bg-slate-900/85 border border-cyan-500/25 rounded-lg p-2">
        <div class="flex items-center justify-between font-extrabold">
          <span class="text-white">#${i + 1} ${w.name}</span>
          <span class="text-emerald-300">Active: ${w.activePct.toFixed(1).replace('.', ',')}%</span>
        </div>
        <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden my-1">
          <div class="h-full bg-gradient-to-r from-cyan-400 to-emerald-400" style="width:${Math.min(100, w.activePct).toFixed(1)}%"></div>
        </div>
        <div class="flex items-center justify-between text-[9.5px] text-slate-300">
          <span>Master: <b class="text-white">${w.masterOutlets.toLocaleString('id-ID')}</b> (WS: ${w.wsOutlets} | NON WS: ${w.nonWsOutlets})</span>
          <span class="text-amber-300 font-bold">Drop: ${w.avgDropsize.toFixed(1).replace('.', ',')} Pk</span>
        </div>
      </div>
    `).join('');

    document.getElementById('distHoloBrandListBox').innerHTML = intel.brandSummary.slice(0, 15).map((b, i) => {
      const badge = b.status === 'Npl'
        ? `<span class="px-1.5 py-0.2 rounded-xs bg-amber-500/25 text-amber-200 border border-amber-400/50 text-[8.5px] font-extrabold">Npl • Sejak ${b.firstYm}</span>`
        : `<span class="px-1.5 py-0.2 rounded-xs bg-slate-700 text-slate-200 text-[8.5px] font-bold">Existing</span>`;
      return `
        <div class="bg-slate-900/85 border border-slate-800 rounded-md px-2.5 py-1.5">
          <div class="flex items-center justify-between gap-1">
            <span class="font-extrabold text-white truncate">#${i + 1} ${b.brandName}</span>
            <span class="text-amber-300 font-extrabold shrink-0">${b.avgDistPct.toFixed(1).replace('.', ',')}%</span>
          </div>
          <div class="flex items-center justify-between text-[9px] text-slate-400 mt-0.5">
            <span>${badge}</span>
            <span>Vol: ${Math.round(b.totalPack).toLocaleString('id-ID')} Pack</span>
          </div>
        </div>
      `;
    }).join('');

    document.getElementById('distHoloFocusListBox').innerHTML = intel.focusOpportunities.length > 0
      ? intel.focusOpportunities.map(f => `
          <div class="bg-slate-900/85 border border-rose-500/30 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-extrabold text-white truncate">${f.whDisp} • ${f.region} (${f.ch})</div>
              <div class="text-[9px] text-slate-400">${f.uniqueBuyersCount} aktif / ${f.masterOutletsCount} master • Drop: ${f.dropsizePack.toFixed(1).replace('.', ',')} Pk</div>
            </div>
            <span class="px-1.5 py-0.5 rounded-xs bg-rose-500/25 border border-rose-400/50 text-rose-200 font-extrabold text-[9.5px] shrink-0">
              ${f.pctOutletActiveMonthly.toFixed(1).replace('.', ',')}%
            </span>
          </div>
        `).join('')
      : `<div class="text-emerald-300 text-center py-6">Seluruh region memiliki tingkat keaktifan outlet yang tinggi.</div>`;
  }

  window.startDistVoiceNarration = function () {
    window.stopDistVoiceNarration();
    if (!('speechSynthesis' in window) || !distState.tableRows.length) return;

    const intel = distState.intelligence || computeDistributionIntelligence();
    const topEx = intel.existingBrands[0];
    const topNpl = intel.nplBrands[0];
    const lowFocus = intel.focusOpportunities[0];

    let text = `Analisis distribusi outlet menunjukkan rata-rata keaktifan bulanan sebesar ${intel.overallActiveMonthlyPct.toFixed(1).replace('.', ',')} persen dengan rata-rata dropsize ${intel.overallDropsizeMonthly.toFixed(1).replace('.', ',')} pack per outlet. `;
    if (topEx) {
      text += `Untuk kategori Existing, penetrasi tertinggi dicapai oleh ${topEx.brandName} sebesar ${topEx.avgDistPct.toFixed(1).replace('.', ',')} persen. `;
    }
    if (topNpl) {
      text += `Untuk produk baru N P L, ${topNpl.brandName} mencapai penetrasi kumulatif ${topNpl.avgDistPct.toFixed(1).replace('.', ',')} persen sejak awal launching. `;
    }
    if (lowFocus) {
      text += `Perhatian khusus untuk pemerataan outlet diperlukan di ${lowFocus.whDisp} region ${lowFocus.region} channel ${lowFocus.ch} karena keaktifan outlet baru mencapai ${lowFocus.pctOutletActiveMonthly.toFixed(1).replace('.', ',')} persen.`;
    }

    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'id-ID';
    u.rate = 1.1;
    const voices = window.speechSynthesis.getVoices();
    const idVoice = voices.find(v => /id[-_]ID/i.test(v.lang));
    if (idVoice) u.voice = idVoice;
    window.speechSynthesis.speak(u);
  };

  window.stopDistVoiceNarration = function () {
    try { window.speechSynthesis?.cancel(); } catch (_) {}
  };

  window.openDistAssistantOverlay = function () {
    if (!distState.hasQueried || !distState.tableRows.length) return;
    renderDistAssistantPanels();
    const el = document.getElementById('distHoloOverlay');
    if (el) {
      el.classList.remove('hidden');
      el.style.display = 'flex';
    }
    distState.isAssistantOpen = true;
    window.startDistVoiceNarration();
  };

  window.closeDistAssistantOverlay = function () {
    window.stopDistVoiceNarration();
    const el = document.getElementById('distHoloOverlay');
    if (el) {
      el.classList.add('hidden');
      el.style.display = 'none';
    }
    distState.isAssistantOpen = false;
  };

  // =========================================================================
  // 6. GENERATOR GAMBAR PNG DASHBOARD DISTRIBUTION -> SHARE WHATSAPP
  // =========================================================================
  function drawDistRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function fitDistCanvasText(ctx, text, maxWidth) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxWidth) return str;
    let trimmed = str;
    while (trimmed.length > 3 && ctx.measureText(trimmed + '…').width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed + '…';
  }

  async function renderDistDashboardToPngBlob() {
    const intel = distState.intelligence || computeDistributionIntelligence();
    const selMonths = Array.from(distState.multiFilters.month);
    const scopeLabel = selMonths.length > 0 ? selMonths.join(', ') : (distState.manifestMonths[distState.manifestMonths.length - 1] || 'ALL');

    const W = 1600;
    const H = 900;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#071122');
    bgGrad.addColorStop(1, '#0b1c36');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const radGrad = ctx.createRadialGradient(W / 2, H, 40, W / 2, H, 760);
    radGrad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
    radGrad.addColorStop(1, 'rgba(6, 14, 28, 0)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, W, H);

    // Header Bar
    drawDistRoundedRect(ctx, 24, 20, W - 48, 56, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.stroke();

    drawDistRoundedRect(ctx, 40, 33, 225, 30, 15);
    ctx.fillStyle = 'rgba(6, 182, 212, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
    ctx.stroke();
    ctx.fillStyle = '#a5f3fc';
    ctx.font = '800 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText('DISTRIBUTION INTELLIGENCE', 54, 52);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px "Segoe UI", Arial, sans-serif';
    ctx.fillText('ANALYTICAL ASSISTANT • DISTRIBUTION DETAIL VIEW', 280, 55);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Periode: ${scopeLabel} • Q-MAPS`, W - 44, 53);
    ctx.textAlign = 'left';

    // 4 KPI Cards
    const kpiY = 92;
    const kpiH = 104;
    const kpiGap = 16;
    const kpiW = (W - 48 - kpiGap * 3) / 4;

    const topEx = intel.existingBrands[0];
    const topNpl = intel.nplBrands[0];

    const kpis = [
      {
        title: '% OUTLET ACTIVE MONTHLY',
        val: `${intel.overallActiveMonthlyPct.toFixed(1).replace('.', ',')}%`,
        sub: `${intel.totActiveBuyers.toLocaleString('id-ID')} Aktif / ${intel.totMaster.toLocaleString('id-ID')} Master Outlet`,
        border: 'rgba(34, 211, 238, 0.45)',
        titleClr: '#a5f3fc',
        valClr: '#ffffff',
        subClr: '#6ee7b7'
      },
      {
        title: 'DROPSIZE MONTHLY',
        val: `${intel.overallDropsizeMonthly.toFixed(1).replace('.', ',')} Pack`,
        sub: `Total Volume: ${Math.round(intel.totPackAll).toLocaleString('id-ID')} Pack`,
        border: 'rgba(56, 189, 248, 0.45)',
        titleClr: '#bae6fd',
        valClr: '#7dd3fc',
        subClr: '#cbd5e1'
      },
      {
        title: 'TOP EXISTING (> 3 BULAN)',
        val: topEx ? fitDistCanvasText(ctx, topEx.brandName, kpiW - 36) : '-',
        sub: topEx ? `Distribusi Monthly: ${topEx.avgDistPct.toFixed(1).replace('.', ',')}%` : 'Tidak ada data Existing',
        border: 'rgba(16, 185, 129, 0.45)',
        titleClr: '#a7f3d0',
        valClr: '#6ee7b7',
        subClr: '#cbd5e1'
      },
      {
        title: 'TOP NPL (SEJAK LAUNCHING)',
        val: topNpl ? fitDistCanvasText(ctx, topNpl.brandName, kpiW - 36) : 'Belum ada Npl',
        sub: topNpl ? `Sejak ${topNpl.firstYm}: ${topNpl.avgDistPct.toFixed(1).replace('.', ',')}% (${intel.nplBrands.length} Npl)` : 'Semua brand > 3 bulan',
        border: 'rgba(251, 191, 36, 0.5)',
        titleClr: '#fde68a',
        valClr: '#fcd34d',
        subClr: '#fef3c7'
      }
    ];

    kpis.forEach((k, idx) => {
      const kx = 24 + idx * (kpiW + kpiGap);
      drawDistRoundedRect(ctx, kx, kpiY, kpiW, kpiH, 14);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = k.border;
      ctx.stroke();

      ctx.fillStyle = k.titleClr;
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.title, kx + 18, kpiY + 28);

      ctx.fillStyle = k.valClr;
      ctx.font = idx >= 2 ? '800 22px "Segoe UI", Arial, sans-serif' : '800 28px "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.val, kx + 18, kpiY + 63);

      ctx.fillStyle = k.subClr;
      ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(fitDistCanvasText(ctx, k.sub, kpiW - 36), kx + 18, kpiY + 88);
    });

    // 3 Columns Main Body
    const colY = 212;
    const colH = H - colY - 22;
    const colGap = 16;
    const colW = (W - 48 - colGap * 2) / 3;

    // --- KOLOM 1: ACTIVE & DROPSIZE PER WH ---
    const c1X = 24;
    drawDistRoundedRect(ctx, c1X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#a5f3fc';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('1. ACTIVE & DROPSIZE PER WH', c1X + 18, colY + 28);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.beginPath();
    ctx.moveTo(c1X + 16, colY + 40);
    ctx.lineTo(c1X + colW - 16, colY + 40);
    ctx.stroke();

    intel.whList.slice(0, 3).forEach((w, i) => {
      const cardY = colY + 52 + i * 116;
      drawDistRoundedRect(ctx, c1X + 16, cardY, colW - 32, 104, 10);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.3)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`#${i + 1} ${w.name}`, c1X + 30, cardY + 25);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#6ee7b7';
      ctx.fillText(`Active: ${w.activePct.toFixed(1).replace('.', ',')}%`, c1X + colW - 30, cardY + 25);
      ctx.textAlign = 'left';

      drawDistRoundedRect(ctx, c1X + 30, cardY + 36, colW - 60, 8, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      const fillW = Math.max(8, ((colW - 60) * Math.min(100, w.activePct)) / 100);
      drawDistRoundedRect(ctx, c1X + 30, cardY + 36, fillW, 8, 4);
      const pGrad = ctx.createLinearGradient(c1X + 30, 0, c1X + 30 + fillW, 0);
      pGrad.addColorStop(0, '#22d3ee');
      pGrad.addColorStop(1, '#34d399');
      ctx.fillStyle = pGrad;
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Master Outlet: ${w.masterOutlets.toLocaleString('id-ID')}`, c1X + 30, cardY + 64);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#fcd34d';
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Dropsize: ${w.avgDropsize.toFixed(1).replace('.', ',')} Pack`, c1X + colW - 30, cardY + 64);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Channel: WS (${w.wsOutlets.toLocaleString('id-ID')}) • NON WS (${w.nonWsOutlets.toLocaleString('id-ID')})`, c1X + 30, cardY + 86);
    });

    // --- KOLOM 2: % DISTRIBUTION BRAND (FAST -> SLOW) ---
    const c2X = c1X + colW + colGap;
    drawDistRoundedRect(ctx, c2X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#fcd34d';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('2. % DISTRIBUTION BRAND (FAST → SLOW)', c2X + 18, colY + 28);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.beginPath();
    ctx.moveTo(c2X + 16, colY + 40);
    ctx.lineTo(c2X + colW - 16, colY + 40);
    ctx.stroke();

    intel.brandSummary.slice(0, 8).forEach((b, i) => {
      const cardY = colY + 50 + i * 75;
      drawDistRoundedRect(ctx, c2X + 16, cardY, colW - 32, 66, 9);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText(fitDistCanvasText(ctx, `#${i + 1} ${b.brandName}`, colW - 135), c2X + 28, cardY + 24);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#fcd34d';
      ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`${b.avgDistPct.toFixed(1).replace('.', ',')}%`, c2X + colW - 28, cardY + 24);
      ctx.textAlign = 'left';

      const isNpl = b.status === 'Npl';
      const pillTxt = isNpl ? `Npl • Sejak ${b.firstYm}` : 'Existing';
      drawDistRoundedRect(ctx, c2X + 28, cardY + 35, isNpl ? 128 : 68, 20, 4);
      ctx.fillStyle = isNpl ? 'rgba(245, 158, 11, 0.25)' : 'rgba(100, 116, 139, 0.35)';
      ctx.fill();
      ctx.fillStyle = isNpl ? '#fde68a' : '#e2e8f0';
      ctx.font = '700 10.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(pillTxt, c2X + 35, cardY + 49);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Vol: ${Math.round(b.totalPack).toLocaleString('id-ID')} Pack`, c2X + colW - 28, cardY + 49);
      ctx.textAlign = 'left';
    });

    // --- KOLOM 3: FOKUS EKSPANSI OUTLET ---
    const c3X = c2X + colW + colGap;
    drawDistRoundedRect(ctx, c3X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#fda4af';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('3. FOKUS EKSPANSI OUTLET (LOW ACTIVE)', c3X + 18, colY + 28);
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.25)';
    ctx.beginPath();
    ctx.moveTo(c3X + 16, colY + 40);
    ctx.lineTo(c3X + colW - 16, colY + 40);
    ctx.stroke();

    intel.focusOpportunities.slice(0, 8).forEach((f, i) => {
      const cardY = colY + 50 + i * 75;
      drawDistRoundedRect(ctx, c3X + 16, cardY, colW - 32, 66, 9);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.30)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText(fitDistCanvasText(ctx, `${f.whDisp} • ${f.region} (${f.ch})`, colW - 125), c3X + 28, cardY + 24);

      drawDistRoundedRect(ctx, c3X + colW - 96, cardY + 10, 68, 22, 5);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.5)';
      ctx.stroke();
      ctx.fillStyle = '#fecdd3';
      ctx.font = '800 11.5px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${f.pctOutletActiveMonthly.toFixed(1).replace('.', ',')}%`, c3X + colW - 35, cardY + 25);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`${f.uniqueBuyersCount} aktif / ${f.masterOutletsCount} master • Dropsize: ${f.dropsizePack.toFixed(1).replace('.', ',')} Pack`, c3X + 28, cardY + 49);
    });

    return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'));
  }

  window.shareDistDashboardImageToWa = async function () {
    if (!distState.tableRows.length) return;

    const btn = document.getElementById('distShareWaImgBtn');
    const lbl = document.getElementById('distShareWaImgLabel');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Rendering PNG...';

    try {
      const blob = await renderDistDashboardToPngBlob();
      if (!blob) return;

      const fileName = `Distribution_Detail_Intelligence_${new Date().toISOString().slice(0, 10)}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });
      const caption = 'Analytical Assistant • Distribution Detail View';

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'Distribution Detail View',
            text: caption
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      let copiedToClipboard = false;
      try {
        if (navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          copiedToClipboard = true;
        }
      } catch (_) {}

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      if (typeof showToast === 'function') {
        showToast(
          copiedToClipboard
            ? 'Gambar tersalin! Tekan Ctrl+V di WhatsApp Web untuk mengirim.'
            : 'Gambar distribusi terunduh! Silakan lampirkan di WhatsApp.',
          'success'
        );
      }

      window.open(`https://wa.me/?text=${encodeURIComponent(caption)}`, '_blank', 'noopener,noreferrer');
    } finally {
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = 'Share WA (Image)';
    }
  };

  // =========================================================================
  // 7. INJECT WORKSPACE SECTION: DISTRIBUTION DETAIL VIEW
  // =========================================================================
  function injectDistributionDetailSection() {
    if (document.getElementById('tab-distdetail')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-distdetail';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] font-extrabold text-[#2B547E]">📊 Distribution Detail View</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="distInquiryBtn" onclick="runDistributionDetailInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="distInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="exportDistributionDetailCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="resetDistributionDetailState(); switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box: Baris 1 (Wh, Ch, Month, Status, Start Date) | Baris 2 (Region tepat di bawah Wh, Brand, Week, Info, End Date) -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-2.5 gap-y-1.5 text-[10.5px] shrink-0">
        <!-- BARIS 1 -->
        ${buildDistMultiSelectHtml('wh', 'Wh', true)}
        ${buildDistMultiSelectHtml('ch', 'Ch', false)}
        ${buildDistMultiSelectHtml('month', 'Month', true)}
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Status</label>
          <select id="distStatusSelect" onchange="distStateStatusChanged(this.value)"
            class="w-full px-2 py-1 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800 cursor-pointer focus:outline-none">
            <option value="">ALL (Existing &amp; Npl)</option>
            <option value="Existing">Existing (&gt; 3 Bulan)</option>
            <option value="Npl">Npl (Belum 3 Bulan)</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Start Date</label>
          <input type="date" id="distStartDateInput"
            class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500" />
        </div>

        <!-- BARIS 2 (Region tepat di bawah Wh) -->
        ${buildDistMultiSelectHtml('region', 'Region', false)}
        ${buildDistMultiSelectHtml('brand', 'Brand', false)}
        ${buildDistMultiSelectHtml('week', 'Week', false)}
        <div class="flex items-center justify-end text-[9.5px] font-semibold text-slate-600 pr-1 truncate" title="Existing (> 3 bulan): % Distribution Monthly | Npl (Belum 3 bulan): % Distribution sejak awal launching">
          <span>ℹ️ Npl: Sejak Launching</span>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">End Date</label>
          <input type="date" id="distEndDateInput"
            class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500" />
        </div>
      </div>

      <!-- Baris Trigger ANALYTICAL ASSISTANT -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="distAssistantPlayBtn" disabled onclick="openDistAssistantOverlay()"
            title="Klik Inquiry terlebih dahulu untuk mengaktifkan Analytical Assistant"
            class="px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0">
            <span>▼</span>
            <span>PLAY</span>
          </button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
            ANALYTICAL ASSISTANT (OUTLET ACTIVE, DROPSIZE &amp; BRAND DISTRIBUTION)
          </span>
        </div>

        <div id="distSummaryPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-700 shrink-0">
          Master Outlet: 0 • Active Monthly: 0,0% • Dropsize Monthly: 0,0 Pack • Brand: 0 (Fast → Slow Moving)
        </div>
      </div>

      <!-- Header Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Distribution Detail View</span>
          <span id="distShowingLabel" class="ml-1.5 font-semibold text-slate-600">(0 rows loaded)</span>
        </div>
        <span class="text-[10px] font-semibold text-blue-700">
          ※ Urutan: Banjarmasin_WH → Batulicin_WH → Hulu Sungai_WH • CH selain WS = NON WS • Existing (&gt;3 bln) = Monthly • Npl (&lt;3 bln) = Sejak Launching
        </span>
      </div>

      <!-- Frame Tabel Utama (Sticky Summary Total & By WH di Atas Kolom + Detail Rows) -->
      <div class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="distLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Calculating Summary by WH, Outlet Active Monthly &amp; Brand Distribution...</span>
        </div>

        <div id="distTableScrollWrap" onscroll="onDistVirtualTableScroll()" class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="border-collapse text-[10px] whitespace-nowrap">
            <thead id="distTableHead" class="sticky top-0 z-20 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="distTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td colspan="6" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan analisa distribusi outlet &amp; brand...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(section);
    renderDistributionTableHeader();
  }

  window.distStateStatusChanged = function (val) {
    distState.multiFilters.status = String(val || '').trim();
  };

  // =========================================================================
  // 8. KALKULASI MATRIX + SUMMARY BY WH + SUMMARY GRAND TOTAL (NON-KA_WH)
  // =========================================================================
  function createAccumulatorBucket(whDisp, ch, region, isSummary = false, isGrandTotal = false) {
    return {
      whDisp,
      ch,
      region,
      isSummary,
      isGrandTotal,
      masterOutletSet: new Set(),
      monthlyActiveOutlets: {},
      monthlyPackQty: {},
      totalPeriodActiveOutlets: new Set(),
      totalPackQty: 0,
      totalBio: 0,
      brandPeriodOutlets: {},
      brandCumulativeNplOutlets: {},
      brandPeriodPack: {}
    };
  }

  function finalizeBucketMetrics(bucket, targetMonths, sortedBrandCols) {
    const activeMonthCount = Math.max(1, targetMonths.length);
    const masterCount = bucket.masterOutletSet.size > 0
      ? bucket.masterOutletSet.size
      : Math.max(bucket.totalPeriodActiveOutlets.size, 1);

    let sumMonthlyActivePct = 0;
    let sumMonthlyDropsize = 0;
    let monthsWithSales = 0;

    targetMonths.forEach(ym => {
      const activeInMo = bucket.monthlyActiveOutlets[ym] ? bucket.monthlyActiveOutlets[ym].size : 0;
      const packInMo = bucket.monthlyPackQty[ym] || 0;

      sumMonthlyActivePct += (activeInMo / masterCount) * 100;
      if (activeInMo > 0) {
        sumMonthlyDropsize += (packInMo / activeInMo);
        monthsWithSales += 1;
      }
    });

    const pctOutletActiveMonthly = Math.min(100, sumMonthlyActivePct / activeMonthCount);
    const dropsizeMonthly = monthsWithSales > 0 ? (sumMonthlyDropsize / monthsWithSales) : 0;

    const brandDistMap = {};
    sortedBrandCols.forEach(bCol => {
      if (bCol.status === 'Npl') {
        const cumSet = bucket.brandCumulativeNplOutlets[bCol.brandKey];
        const cumCount = cumSet ? cumSet.size : 0;
        brandDistMap[bCol.brandKey] = Math.min(100, (cumCount / masterCount) * 100);
      } else {
        const moObj = bucket.brandPeriodOutlets[bCol.brandKey] || {};
        let sumBrandPct = 0;
        targetMonths.forEach(ym => {
          const cnt = moObj[ym] ? moObj[ym].size : 0;
          sumBrandPct += (cnt / masterCount) * 100;
        });
        brandDistMap[bCol.brandKey] = Math.min(100, sumBrandPct / activeMonthCount);
      }
    });

    return {
      whDisp: bucket.whDisp,
      ch: bucket.ch,
      region: bucket.region,
      isSummary: bucket.isSummary,
      isGrandTotal: bucket.isGrandTotal,
      masterOutletsCount: bucket.masterOutletSet.size,
      uniqueBuyersCount: bucket.totalPeriodActiveOutlets.size,
      pctOutletActiveMonthly,
      dropsizePack: dropsizeMonthly,
      totalPackQty: bucket.totalPackQty,
      brandDistMap
    };
  }

  async function computeDistributionMatrix() {
    const [masterOutlets] = await Promise.all([
      ensureMasterCustomersLoaded(),
      ensureSalesManifestAndBrandLaunchHistory()
    ]);

    const selWh = distState.multiFilters.wh;
    const selReg = distState.multiFilters.region;
    const selCh = distState.multiFilters.ch;
    const selBrand = distState.multiFilters.brand;
    const selMonth = distState.multiFilters.month;
    const selWeek = distState.multiFilters.week;
    const selStatus = distState.multiFilters.status; // '', 'Existing', 'Npl'

    const startDate = (document.getElementById('distStartDateInput')?.value || '').trim();
    const endDate = (document.getElementById('distEndDateInput')?.value || '').trim();

    let targetMonths = [];
    if (selMonth.size > 0) {
      targetMonths = Array.from(selMonth).sort();
    } else if (startDate || endDate) {
      const sYm = startDate ? startDate.slice(0, 7) : '2025-01';
      const eYm = endDate ? endDate.slice(0, 7) : '2099-12';
      targetMonths = distState.manifestMonths.filter(m => m >= sYm && m <= eYm);
    } else {
      const latestYm = distState.manifestMonths[distState.manifestMonths.length - 1];
      targetMonths = latestYm ? [latestYm] : [];
    }

    const nplMonthsNeeded = new Set(targetMonths);
    Object.values(distState.brandLaunchMeta).forEach(meta => {
      if (meta.status === 'Npl') {
        distState.manifestMonths.forEach(m => {
          if (m >= meta.firstYm && (!endDate || m <= endDate.slice(0, 7))) {
            nplMonthsNeeded.add(m);
          }
        });
      }
    });

    const allMonthsToLoad = Array.from(nplMonthsNeeded).sort();
    await Promise.all(allMonthsToLoad.map(ym => loadSingleSalesMonth(ym)));

    const groupMap = {};
    const whSummaryMap = {};
    const grandBucket = createAccumulatorBucket('GRAND TOTAL', 'ALL', 'ALL WH', true, true);

    const ensureDetailGroup = (whDisp, ch, region) => {
      const key = `${normalizeWhKey(whDisp)}||${ch}||${region}`;
      if (!groupMap[key]) {
        groupMap[key] = createAccumulatorBucket(whDisp, ch, region, false, false);
      }
      return groupMap[key];
    };

    const ensureWhSummaryGroup = (whDisp) => {
      const wKey = normalizeWhKey(whDisp);
      if (!whSummaryMap[wKey]) {
        whSummaryMap[wKey] = createAccumulatorBucket(whDisp, 'ALL', 'SUMMARY WH', true, false);
      }
      return whSummaryMap[wKey];
    };

    // 1. Masukkan Master Outlet ke Detail Group, Summary WH, dan Grand Total (Non-KA_WH)
    masterOutlets.forEach(m => {
      if (isExcludedKaWarehouse(m.whDisp)) return;
      if (selWh.size > 0 && !selWh.has(m.whDisp)) return;
      if (selReg.size > 0 && !selReg.has(m.region)) return;
      if (selCh.size > 0 && !selCh.has(m.ch)) return;

      const grp = ensureDetailGroup(m.whDisp, m.ch, m.region);
      const whGrp = ensureWhSummaryGroup(m.whDisp);
      if (m.custCode) {
        grp.masterOutletSet.add(m.custCode);
        whGrp.masterOutletSet.add(m.custCode);
        grandBucket.masterOutletSet.add(m.custCode);
      }
    });

    // 2. Proses transaksi bulanan ke Detail Group, Summary WH, dan Grand Total
    const targetMonthSet = new Set(targetMonths);
    const brandGlobalTotalPack = {};
    const brandGlobalInfo = {};

    for (const ym of allMonthsToLoad) {
      const rows = distState.salesByMonthCache[ym] || [];
      const isInTargetMonth = targetMonthSet.has(ym);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r.brandKey || isExcludedKaWarehouse(r.whDisp)) continue;
        if (selWh.size > 0 && !selWh.has(r.whDisp)) continue;
        if (selReg.size > 0 && !selReg.has(r.region)) continue;
        if (selCh.size > 0 && !selCh.has(r.ch)) continue;

        const meta = distState.brandLaunchMeta[r.brandKey] || {
          brandKey: r.brandKey,
          brandName: r.brandName,
          firstDate: r.isoDate || `${ym}-01`,
          firstYm: ym,
          status: 'Existing'
        };

        const grp = ensureDetailGroup(r.whDisp, r.ch, r.region);
        const whGrp = ensureWhSummaryGroup(r.whDisp);

        // Akumulasi Npl sejak awal launching ke semua level bucket
        if (meta.status === 'Npl') {
          const afterLaunch = !meta.firstDate || !r.isoDate || r.isoDate >= meta.firstDate;
          const beforeEnd = !endDate || !r.isoDate || r.isoDate <= endDate;
          if (afterLaunch && beforeEnd && r.custCode) {
            [grp, whGrp, grandBucket].forEach(bkt => {
              if (!bkt.brandCumulativeNplOutlets[r.brandKey]) {
                bkt.brandCumulativeNplOutlets[r.brandKey] = new Set();
              }
              bkt.brandCumulativeNplOutlets[r.brandKey].add(r.custCode);
            });
          }
        }

        if (!isInTargetMonth) continue;
        if (selWeek.size > 0 && !selWeek.has(r.weekLabel)) continue;
        if (startDate && r.isoDate && r.isoDate < startDate) continue;
        if (endDate && r.isoDate && r.isoDate > endDate) continue;

        [grp, whGrp, grandBucket].forEach(bkt => {
          if (r.custCode) {
            if (!bkt.monthlyActiveOutlets[ym]) bkt.monthlyActiveOutlets[ym] = new Set();
            bkt.monthlyActiveOutlets[ym].add(r.custCode);
            bkt.totalPeriodActiveOutlets.add(r.custCode);
          }
          bkt.monthlyPackQty[ym] = (bkt.monthlyPackQty[ym] || 0) + r.qty;
          bkt.totalPackQty += r.qty;
          bkt.totalBio += r.bio;
        });

        if (selBrand.size > 0 && !selBrand.has(r.brandName)) continue;
        if (selStatus && meta.status !== selStatus) continue;

        if (!brandGlobalInfo[r.brandKey]) {
          brandGlobalInfo[r.brandKey] = {
            brandKey: r.brandKey,
            brandName: r.brandName,
            status: meta.status,
            firstYm: meta.firstYm,
            firstDate: meta.firstDate
          };
        }
        brandGlobalTotalPack[r.brandKey] = (brandGlobalTotalPack[r.brandKey] || 0) + r.qty;

        [grp, whGrp, grandBucket].forEach(bkt => {
          bkt.brandPeriodPack[r.brandKey] = (bkt.brandPeriodPack[r.brandKey] || 0) + r.qty;
          if (r.custCode) {
            if (!bkt.brandPeriodOutlets[r.brandKey]) bkt.brandPeriodOutlets[r.brandKey] = {};
            if (!bkt.brandPeriodOutlets[r.brandKey][ym]) bkt.brandPeriodOutlets[r.brandKey][ym] = new Set();
            bkt.brandPeriodOutlets[r.brandKey][ym].add(r.custCode);
          }
        });
      }
    }

    Object.values(distState.brandLaunchMeta).forEach(meta => {
      if (meta.status !== 'Npl') return;
      if (selBrand.size > 0 && !selBrand.has(meta.brandName)) return;
      if (selStatus && meta.status !== selStatus) return;
      if (!brandGlobalInfo[meta.brandKey]) {
        brandGlobalInfo[meta.brandKey] = {
          brandKey: meta.brandKey,
          brandName: meta.brandName,
          status: meta.status,
          firstYm: meta.firstYm,
          firstDate: meta.firstDate
        };
        brandGlobalTotalPack[meta.brandKey] = 0;
      }
    });

    const sortedBrandCols = Object.values(brandGlobalInfo)
      .map(b => ({
        ...b,
        totalPack: brandGlobalTotalPack[b.brandKey] || 0
      }))
      .sort((a, b) => {
        if (Math.abs(b.totalPack - a.totalPack) > 0.01) return b.totalPack - a.totalPack;
        return a.brandName.localeCompare(b.brandName);
      });

    // 3. Finalisasi Baris Summary (Grand Total + Summary per WH: Banjarmasin -> Batulicin -> Hulu Sungai)
    const activeWhSummaries = Object.values(whSummaryMap)
      .filter(w => w.masterOutletSet.size > 0 || w.totalPeriodActiveOutlets.size > 0)
      .map(w => finalizeBucketMetrics(w, targetMonths, sortedBrandCols))
      .sort((a, b) => compareWarehousesByPriority(a.whDisp, b.whDisp));

    const summaryRows = [];
    if (grandBucket.masterOutletSet.size > 0 || grandBucket.totalPeriodActiveOutlets.size > 0) {
      summaryRows.push(finalizeBucketMetrics(grandBucket, targetMonths, sortedBrandCols));
    }
    activeWhSummaries.forEach(wRow => summaryRows.push(wRow));

    // 4. Finalisasi Baris Detail (Urut: Banjarmasin_WH -> Batulicin_WH -> Hulu Sungai_WH, Ch, Region)
    const computedRows = Object.values(groupMap)
      .filter(g => g.masterOutletSet.size > 0 || g.totalPeriodActiveOutlets.size > 0)
      .map(g => finalizeBucketMetrics(g, targetMonths, sortedBrandCols))
      .sort((a, b) => {
        const whDiff = compareWarehousesByPriority(a.whDisp, b.whDisp);
        if (whDiff !== 0) return whDiff;
        const chDiff = a.ch.localeCompare(b.ch);
        if (chDiff !== 0) return chDiff;
        return a.region.localeCompare(b.region);
      });

    distState.activeBrandCols = sortedBrandCols;
    distState.summaryRows = summaryRows;
    distState.tableRows = computedRows;
    distState.intelligence = computeDistributionIntelligence();
    return computedRows;
  }

  // =========================================================================
  // 9. RENDER HEADER + BARIS SUMMARY TOTAL & BY WH DI ATAS KOLOM + VIRTUAL SCROLL
  // =========================================================================
  function formatPctCell(val, isBoldSummary = false) {
    const n = Number(val) || 0;
    const str = `${n.toFixed(1).replace('.', ',')}%`;
    if (isBoldSummary) {
      return `<span class="font-extrabold">${str}</span>`;
    }
    if (n >= 50) return `<span class="font-extrabold text-emerald-700">${str}</span>`;
    if (n >= 20) return `<span class="font-bold text-sky-700">${str}</span>`;
    if (n > 0) return `<span class="font-semibold text-slate-700">${str}</span>`;
    return `<span class="text-slate-400">0,0%</span>`;
  }

  function renderDistributionTableHeader() {
    const thead = document.getElementById('distTableHead');
    if (!thead) return;

    const brandCols = distState.activeBrandCols || [];
    const summaryRows = distState.summaryRows || [];

    // Baris Summary Total & Summary by WH tepat di atas header kolom
    const summaryRowsHtml = summaryRows.map(s => {
      const isGrand = s.isGrandTotal;
      const rowCls = isGrand
        ? 'bg-[#1E3A5F] text-white font-extrabold border-b border-slate-400'
        : 'bg-[#EBF4FF] text-[#1E3A5F] font-bold border-b border-slate-300';
      const stickyCls = isGrand ? 'bg-[#1E3A5F] text-white' : 'bg-[#EBF4FF] text-[#1E3A5F]';
      const labelTitle = isGrand ? 'TOTAL ALL WH' : `${s.whDisp}`;
      const subBadge = isGrand ? 'ALL' : 'SUM WH';

      const brandSummaryCells = brandCols.map(b => {
        const pct = s.brandDistMap[b.brandKey] || 0;
        return `<td style="width:118px;min-width:118px;" class="px-2 py-1 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-right">${formatPctCell(pct, true)}</td>`;
      }).join('');

      return `
        <tr class="${rowCls} text-[10px]">
          <td style="width:115px;min-width:115px;" class="sticky left-0 z-30 ${stickyCls} px-2 py-1 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-left truncate">${labelTitle}</td>
          <td style="width:72px;min-width:72px;" class="sticky left-[115px] z-30 ${stickyCls} px-2 py-1 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-center">${subBadge}</td>
          <td style="width:110px;min-width:110px;" class="sticky left-[187px] z-30 ${stickyCls} px-2 py-1 border-r ${isGrand ? 'border-slate-500' : 'border-slate-400'} text-left text-[9px] opacity-90">${s.masterOutletsCount.toLocaleString('id-ID')} Outlet</td>
          <td style="width:105px;min-width:105px;" class="px-2 py-1 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-right">${formatPctCell(s.pctOutletActiveMonthly, true)}</td>
          <td style="width:94px;min-width:94px;" class="px-2 py-1 border-r ${isGrand ? 'border-slate-500' : 'border-slate-400'} text-right font-extrabold">${s.dropsizePack.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          ${brandSummaryCells}
        </tr>
      `;
    }).join('');

    const brandHeadersHtml = brandCols.map((b, idx) => {
      const badge = b.status === 'Npl'
        ? `<span class="inline-block mt-0.5 px-1.5 py-0.2 rounded-xs bg-amber-200 text-amber-900 border border-amber-400 text-[8.5px] font-extrabold">Npl • Sejak ${b.firstYm}</span>`
        : `<span class="inline-block mt-0.5 px-1.5 py-0.2 rounded-xs bg-slate-200 text-slate-700 border border-slate-300 text-[8.5px] font-bold">Existing</span>`;
      return `
        <th style="width:118px;min-width:118px;" class="px-1.5 py-1 border-r border-slate-300 text-center align-middle whitespace-normal leading-tight bg-[#E2E8F0]">
          <div class="text-[8.5px] text-sky-700 font-bold">#${idx + 1} Fast→Slow</div>
          <div class="font-extrabold text-[#1E3A5F] truncate" title="${b.brandName}">${b.brandName}</div>
          <div>${badge}</div>
        </th>
      `;
    }).join('');

    thead.innerHTML = `
      ${summaryRowsHtml}
      <tr>
        <th style="width:115px;min-width:115px;" class="sticky left-0 z-30 bg-[#D9E2EC] px-2 py-1.5 border-r border-slate-300 text-left">Warehouse</th>
        <th style="width:72px;min-width:72px;" class="sticky left-[115px] z-30 bg-[#D9E2EC] px-2 py-1.5 border-r border-slate-300 text-center">Ch</th>
        <th style="width:110px;min-width:110px;" class="sticky left-[187px] z-30 bg-[#D9E2EC] px-2 py-1.5 border-r border-slate-300 text-left">Region</th>
        <th style="width:105px;min-width:105px;" class="px-1.5 py-1.5 border-r border-slate-300 text-right whitespace-normal leading-tight">% Outlet Active Monthly</th>
        <th style="width:94px;min-width:94px;" class="px-1.5 py-1.5 border-r border-slate-300 text-right whitespace-normal leading-tight">Dropsize Monthly</th>
        ${brandHeadersHtml}
      </tr>
    `;
  }

  function buildDistRowHtml(r, idx) {
    const rowBg = idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white';
    const stickyBg = idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white';
    const brandCols = distState.activeBrandCols || [];

    let brandCells = '';
    for (let i = 0; i < brandCols.length; i++) {
      const bKey = brandCols[i].brandKey;
      const pct = r.brandDistMap[bKey] || 0;
      brandCells += `<td style="width:118px;min-width:118px;height:${ROW_HEIGHT_PX}px;" class="px-2 py-0.5 border-r border-slate-200 text-right">${formatPctCell(pct)}</td>`;
    }

    return `
      <tr style="height:${ROW_HEIGHT_PX}px;" class="${rowBg} hover:bg-blue-50/70">
        <td style="width:115px;min-width:115px;height:${ROW_HEIGHT_PX}px;" class="sticky left-0 z-10 ${stickyBg} px-2 py-0.5 border-r border-slate-200 font-bold text-slate-800 truncate">${r.whDisp}</td>
        <td style="width:72px;min-width:72px;height:${ROW_HEIGHT_PX}px;" class="sticky left-[115px] z-10 ${stickyBg} px-2 py-0.5 border-r border-slate-200 text-center font-semibold text-slate-700">${r.ch}</td>
        <td style="width:110px;min-width:110px;height:${ROW_HEIGHT_PX}px;" class="sticky left-[187px] z-10 ${stickyBg} px-2 py-0.5 border-r border-slate-300 font-semibold text-slate-700 truncate">${r.region}</td>
        <td style="width:105px;min-width:105px;height:${ROW_HEIGHT_PX}px;" class="px-2 py-0.5 border-r border-slate-200 text-right" title="${r.uniqueBuyersCount} outlet aktif dari ${r.masterOutletsCount} master outlet">${formatPctCell(r.pctOutletActiveMonthly)}</td>
        <td style="width:94px;min-width:94px;height:${ROW_HEIGHT_PX}px;" class="px-2 py-0.5 border-r border-slate-300 text-right font-extrabold text-slate-900">${r.dropsizePack.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
        ${brandCells}
      </tr>
    `;
  }

  function renderDistVirtualTable(forceReset = false) {
    const tbody = document.getElementById('distTableBody');
    const scrollWrap = document.getElementById('distTableScrollWrap');
    if (!tbody || !scrollWrap) return;

    const totalCols = 5 + (distState.activeBrandCols?.length || 0);
    const total = distState.tableRows.length;

    if (total <= 0) {
      distState.lastVRange = { start: -1, end: -1, total: 0 };
      tbody.innerHTML = !distState.hasQueried
        ? `<tr><td colspan="${totalCols}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan analisa distribusi outlet &amp; brand...</td></tr>`
        : `<tr><td colspan="${totalCols}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data distribusi sesuai filter yang dipilih.</td></tr>`;
      return;
    }

    const scrollTop = scrollWrap.scrollTop || 0;
    const viewportH = scrollWrap.clientHeight || 420;
    const bufferRows = 12;

    const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - bufferRows);
    const endIdx = Math.min(total, Math.ceil((scrollTop + viewportH) / ROW_HEIGHT_PX) + bufferRows);

    if (!forceReset &&
        distState.lastVRange.start === startIdx &&
        distState.lastVRange.end === endIdx &&
        distState.lastVRange.total === total) {
      return;
    }

    distState.lastVRange = { start: startIdx, end: endIdx, total };
    const topPadPx = startIdx * ROW_HEIGHT_PX;
    const bottomPadPx = (total - endIdx) * ROW_HEIGHT_PX;

    let html = '';
    if (topPadPx > 0) html += `<tr style="height:${topPadPx}px;"><td colspan="${totalCols}" style="padding:0;border:none;"></td></tr>`;
    for (let i = startIdx; i < endIdx; i++) html += buildDistRowHtml(distState.tableRows[i], i);
    if (bottomPadPx > 0) html += `<tr style="height:${bottomPadPx}px;"><td colspan="${totalCols}" style="padding:0;border:none;"></td></tr>`;
    tbody.innerHTML = html;
  }

  window.onDistVirtualTableScroll = function () {
    if (distState.vScrollRaf) return;
    distState.vScrollRaf = requestAnimationFrame(() => {
      distState.vScrollRaf = null;
      renderDistVirtualTable(false);
    });
  };

  function updateDistSummaryBadge() {
    const showingEl = document.getElementById('distShowingLabel');
    const summaryEl = document.getElementById('distSummaryPill');
    const rows = distState.tableRows;
    const grand = distState.summaryRows.find(s => s.isGrandTotal);

    if (showingEl) showingEl.textContent = `(${rows.length.toLocaleString('id-ID')} rows loaded)`;

    const totMaster = grand ? grand.masterOutletsCount : 0;
    const avgActive = grand ? grand.pctOutletActiveMonthly : 0;
    const avgDrop = grand ? grand.dropsizePack : 0;
    const brandCount = distState.activeBrandCols.length;

    if (summaryEl) {
      summaryEl.textContent = `Master Outlet (Non-KA): ${totMaster.toLocaleString('id-ID')} • Active Monthly: ${avgActive.toFixed(1).replace('.', ',')}% • Dropsize Monthly: ${avgDrop.toFixed(1).replace('.', ',')} Pack • ${brandCount} Brand (Fast → Slow)`;
    }
  }

  // =========================================================================
  // 10. EKSEKUSI INQUIRY, EXPORT EXCEL & OPEN/CLOSE VIEW
  // =========================================================================
  window.runDistributionDetailInquiry = async function () {
    injectDistributionDetailSection();
    const overlay = document.getElementById('distLoadingOverlay');
    const btn = document.getElementById('distInquiryBtn');
    const lbl = document.getElementById('distInquiryLabel');

    if (overlay) { overlay.classList.remove('hidden'); overlay.style.display = 'flex'; }
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Retrieving...';

    try {
      await computeDistributionMatrix();
      distState.hasQueried = true;

      setDistAssistantPlayEnabled(distState.tableRows.length > 0);
      renderDistributionTableHeader();
      const scrollWrap = document.getElementById('distTableScrollWrap');
      if (scrollWrap) {
        scrollWrap.scrollTop = 0;
        scrollWrap.scrollLeft = 0;
      }
      renderDistVirtualTable(true);
      updateDistSummaryBadge();
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Distribution Detail: ' + err.message, 'error');
    } finally {
      if (overlay) { overlay.classList.add('hidden'); overlay.style.display = 'none'; }
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = 'Inquiry';
    }
  };

  window.resetDistributionDetailState = function () {
    window.closeDistAssistantOverlay();
    distState.summaryRows = [];
    distState.tableRows = [];
    distState.activeBrandCols = [];
    distState.intelligence = null;
    distState.hasQueried = false;
    distState.lastVRange = { start: -1, end: -1, total: -1 };
    distState.multiFilters.status = '';
    setDistAssistantPlayEnabled(false);

    ['wh', 'region', 'ch', 'brand', 'month', 'week'].forEach(k => {
      distState.multiFilters[k].clear();
      updateDistMultiButtonLabel(k);
    });

    const stSel = document.getElementById('distStatusSelect');
    if (stSel) stSel.value = '';
    const sdInp = document.getElementById('distStartDateInput');
    if (sdInp) sdInp.value = '';
    const edInp = document.getElementById('distEndDateInput');
    if (edInp) edInp.value = '';

    renderDistributionTableHeader();
    renderDistVirtualTable(true);
    updateDistSummaryBadge();
  };

  window.exportDistributionDetailCsv = function () {
    if (!distState.hasQueried || !distState.tableRows.length) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }

    const brandCols = distState.activeBrandCols || [];
    const headers = [
      'Warehouse',
      'Ch',
      'Region',
      'Master Outlet',
      '% Outlet Active Monthly',
      'Dropsize Monthly (Pack)',
      ...brandCols.map(b => `${b.brandName} (${b.status}) %`)
    ];

    const allExportRows = [...distState.summaryRows, ...distState.tableRows];
    const lines = [
      headers.join(','),
      ...allExportRows.map(r => [
        `"${r.whDisp}"`,
        `"${r.ch}"`,
        `"${r.region}"`,
        r.masterOutletsCount,
        `"${r.pctOutletActiveMonthly.toFixed(2)}%"`,
        r.dropsizePack.toFixed(2),
        ...brandCols.map(b => `"${(r.brandDistMap[b.brandKey] || 0).toFixed(2)}%"`)
      ].join(','))
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Distribution_Detail_View_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  window.openDistributionDetailView = async function () {
    injectDistributionDetailSection();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden', 'relative');
    }

    ['utama', 'profile', 'salesreport'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-depstock', 'tab-org-chart', 'tab-org-table'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });

    const sec = document.getElementById('tab-distdetail');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = 'Report MNT. > Distribution Detail View';
    }

    window.resetDistributionDetailState();
    await Promise.all([
      ensureMasterCustomersLoaded(),
      ensureSalesManifestAndBrandLaunchHistory()
    ]);
  };

  // =========================================================================
  // 11. AUTO-CLOSE TAB SAAT PINDAH KE MENU LAIN
  // =========================================================================
  function closeDistributionDetailSilently() {
    window.closeDistAssistantOverlay();
    const sec = document.getElementById('tab-distdetail');
    if (sec && !sec.classList.contains('hidden')) {
      sec.classList.add('hidden');
      sec.classList.remove('flex');
    }
    const btn = document.getElementById('qmapsSubMenuDistDetailBtn');
    if (btn) btn.classList.remove('bg-sky-100', 'text-[#0284C7]');
  }

  function installDistAutoCloseHooks() {
    if (window.__DIST_DETAIL_AUTOCLOSE_INSTALLED__) return;
    window.__DIST_DETAIL_AUTOCLOSE_INSTALLED__ = true;

    if (typeof window.switchTab === 'function') {
      const origSwitch = window.switchTab;
      window.switchTab = function (tabName, ...args) {
        if (tabName !== 'distdetail') closeDistributionDetailSilently();
        return origSwitch.apply(this, [tabName, ...args]);
      };
    }

    if (typeof window.hideAllWorkspaceSections === 'function') {
      const origHide = window.hideAllWorkspaceSections;
      window.hideAllWorkspaceSections = function (...args) {
        closeDistributionDetailSilently();
        return origHide.apply(this, args);
      };
    }

    document.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-sidebar-leaf], [onclick*="switchTab"], [onclick*="openSalesmanSalesDetailView"], [onclick*="openDepStockStatusView"], [onclick*="openOrgChartModule"], [onclick*="openUserManagementModule"]');
      if (nav && nav.id !== 'qmapsSubMenuDistDetailBtn') {
        closeDistributionDetailSilently();
      }
    }, true);
  }

  installDistAutoCloseHooks();
  const _origOpenDist = window.openDistributionDetailView;
  window.openDistributionDetailView = async function (...args) {
    installDistAutoCloseHooks();
    if (typeof window.hideAllWorkspaceSections === 'function') {
      window.hideAllWorkspaceSections();
    }
    const btn = document.getElementById('qmapsSubMenuDistDetailBtn');
    if (btn) btn.classList.add('bg-sky-100', 'text-[#0284C7]');
    return _origOpenDist.apply(this, args);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startSidebarWatcher);
  } else {
    startSidebarWatcher();
  }
})();
