// =========================================================================
// QMAPS MODULE: REPORT MNT. -> DISTRIBUTION DETAIL VIEW (ULTRA-COMPACT + NPL FIRST + TSPM->PARTNER)
// File: qmaps/js/distribution-detail-view.js
// Data Source: Master Customer API (Cust Detail Inquiry) + sales_YYYY-MM.json
// =========================================================================
(function () {
  window.__QMAPS_DISTRIBUTION_DETAIL_LOADED__ = true;

  const ROW_HEIGHT_PX = 28;

  // Lebar kolom super-rapat (~40% lebih hemat ruang) dengan text wrap sejajar Summary & Detail
  const COL_W = {
    wh: 64,
    ch: 38,
    region: 50,      // Total kiri: 64 + 38 + 50 = 152px
    sumWh: 102,      // 64 + 38 = 102px
    sumMaster: 50,   // Total kiri summary: 102 + 50 = 152px
    metric: 48,      // % Outlet Active, % TSPM Active, Dropsize (Pack)
    brand: 54        // Kolom Brand wrap
  };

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
    brandLaunchMeta: {},         // { 'BRAND_KEY': { brandName, factory, firstDate, firstYm, ageDays, status: 'Existing'|'Npl' } }
    brandLaunchScanned: false,
    latestRefDate: null,
    summaryRows: [],             // [Banjarmasin_WH, Batulicin_WH, Hulu Sungai_WH, TOTAL ALL WH]
    tableRows: [],
    activeBrandCols: [],         // [{ brandKey, brandName, factory, status, firstYm, firstDate, totalPack }]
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
      status: '' // '', 'Existing', 'Npl'
    },
    optionsCache: {
      wh: [],
      region: [],
      ch: [],
      brand: [],
      month: []
    }
  };

  // =========================================================================
  // 1. HELPER NORMALISASI, PENGECUALIAN KA_WH & URUTAN WAREHOUSE/FACTORY BAKU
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

  function getFactorySortRank(factoryRaw) {
    const f = String(factoryRaw || '').toUpperCase().trim();
    if (f.includes('TSPM')) return 1;
    if (f.includes('PARTNER')) return 2;
    return 3;
  }

  function normalizeChKey(chRaw) {
    const clean = String(chRaw || '').toUpperCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return clean === 'WS' ? 'WS' : 'NON WS';
  }

  function normalizeBrandKey(brdRaw) {
    return String(brdRaw || '').toUpperCase().replace(/\s+/g, ' ').trim();
  }

  function normalizeCodeKey(codeRaw) {
    const s = String(codeRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
    if (!s) return '';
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
  // 3. LOADER MASTER DATA OUTLET (NON-KA_WH, INCLUDE RAW) & SALES BULANAN
  // =========================================================================
  async function ensureMasterCustomersLoaded() {
    if (distState.masterLoaded && distState.masterOutlets.length > 0) return distState.masterOutlets;

    let rawList = [];

    for (const url of [
      'https://ktng.asia/api/customers?limit=15000&includeRaw=1&all=1',
      'https://ktng.asia/api/customers?limit=10000&includeRaw=1&all=1'
    ]) {
      try {
        const resp = await fetch(url);
        const json = await resp.json();
        if (json && json.success && Array.isArray(json.customers) && json.customers.length > 0) {
          rawList = json.customers;
          break;
        }
      } catch (_) {}
    }

    if (rawList.length === 0 && typeof state !== 'undefined' && Array.isArray(state.outlets)) {
      rawList = state.outlets;
    }

    const whSet = new Set();
    const regSet = new Set();
    const chSet = new Set();

    distState.masterOutlets = rawList.map((c, idx) => {
      let rawObj = {};
      if (c && typeof c.raw === 'string') {
        try { rawObj = JSON.parse(c.raw); } catch (_) {}
      } else if (c && typeof c.raw === 'object' && c.raw !== null) {
        rawObj = c.raw;
      }
      const merged = { ...rawObj, ...c };

      const whRaw = getFieldLoose(merged, ['wh', 'Wh', 'WH', 'ws_name', 'Ws. Name', 'warehouse', 'amo', 'AMO'], '-');
      if (isExcludedKaWarehouse(whRaw)) return null;

      const whDisp = whRaw && whRaw !== '-' ? formatWhDisplay(whRaw) : '-';
      const chVal = normalizeChKey(getFieldLoose(merged, ['ch', 'CH', 'channel', 'Channel', 'outlet_type', 'type'], 'NON WS'));
      const regVal = String(getFieldLoose(merged, ['region', 'Region', 'REGION', 'reg', 'area'], '-')).trim().toUpperCase();
      const rawCode = getFieldLoose(merged, ['cust_code', 'customer_code', 'Customer Code', 'CUST_CODE', 'code', 'id', 'outlet_id'], '');
      const codeVal = normalizeCodeKey(rawCode) || `ROW_${idx}`;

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
    }).filter(x => x && (x.whDisp !== '-' || x.region !== '-'));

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
            factory: r.factory || 'TSPM',
            firstDate: candidateDate,
            firstYm: candidateDate.slice(0, 7)
          };
        } else {
          if (candidateDate < existing.firstDate) {
            existing.firstDate = candidateDate;
            existing.firstYm = candidateDate.slice(0, 7);
          }
          if ((!existing.factory || existing.factory === '-') && r.factory) {
            existing.factory = r.factory;
          }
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
            const factoryVal = String(getFieldLoose(obj, ['FACTORY', 'Factory', 'factory'], '')).trim().toUpperCase();
            const qty = parseNumericSafe(getFieldLoose(obj, ['Sales Qty.', 'Qty'], 0));
            const bio = parseNumericSafe(getFieldLoose(obj, ['Bio', 'Total Bio'], 0));

            return {
              ym,
              whKey: normalizeWhKey(whDisp),
              whDisp,
              ch: chVal,
              region: regVal || '-',
              isoDate,
              custCode,
              brandName,
              brandKey: normalizeBrandKey(brandName),
              factory: factoryVal,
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
            <span id="distMsLabel_${filterKey}" class="truncate">${filterKey === 'month' ? 'Pilih Month...' : 'ALL'}</span>
            <span class="text-[8px] text-slate-500 shrink-0">▾</span>
          </button>

          <div id="distMsPanel_${filterKey}" onclick="event.stopPropagation()"
            class="hidden absolute left-0 mt-0.5 w-60 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
            <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1">
              <input type="text" id="distMsSearch_${filterKey}" oninput="renderDistMultiOptions('${filterKey}')"
                placeholder="Cari ${label}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
              <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                <button type="button" onclick="selectAllDistMulti('${filterKey}', true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
                <button type="button" onclick="selectAllDistMulti('${filterKey}', false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear</button>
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
    if (selected.length === 0) {
      lbl.textContent = filterKey === 'month' ? 'Pilih Month...' : 'ALL';
    } else if (selected.length === 1) {
      lbl.textContent = selected[0];
    } else {
      lbl.textContent = `${selected.length} dipilih (${selected[0]}...)`;
    }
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
  // 5. ANALYTICAL ASSISTANT HOLOGRAM & SHARE WA IMAGE PNG (SELURUH NPL MASUK)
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

    const totMaster = grandRow ? grandRow.masterOutletsCount : 0;
    const totActiveBuyers = grandRow ? grandRow.uniqueBuyersCount : 0;
    const totTspmBuyers = grandRow ? grandRow.tspmBuyersCount : 0;
    const totPackAll = grandRow ? grandRow.totalPackQty : 0;
    const overallActivePct = grandRow ? grandRow.pctOutletActive : 0;
    const overallTspmActivePct = grandRow ? grandRow.pctTspmActive : 0;
    const overallDropsize = grandRow ? grandRow.dropsizePack : 0;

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
      activePct: w.pctOutletActive,
      tspmActivePct: w.pctTspmActive,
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

    const allNplKeys = new Set();
    const nplBrands = [];

    brandSummary.forEach(b => {
      if (b.status === 'Npl') {
        allNplKeys.add(b.brandKey);
        nplBrands.push(b);
      }
    });

    Object.values(distState.brandLaunchMeta).forEach(meta => {
      if (meta.status === 'Npl' && !allNplKeys.has(meta.brandKey)) {
        allNplKeys.add(meta.brandKey);
        nplBrands.push({
          brandKey: meta.brandKey,
          brandName: meta.brandName,
          factory: meta.factory || 'TSPM',
          status: 'Npl',
          firstYm: meta.firstYm,
          firstDate: meta.firstDate,
          totalPack: 0,
          avgDistPct: grandRow ? (grandRow.brandDistMap[meta.brandKey] || 0) : 0
        });
      }
    });

    nplBrands.sort((a, b) => b.avgDistPct - a.avgDistPct);

    const focusOpportunities = rows
      .filter(r => r.masterOutletsCount >= 5)
      .sort((a, b) => a.pctOutletActive - b.pctOutletActive)
      .slice(0, 12);

    return {
      totMaster,
      totActiveBuyers,
      totTspmBuyers,
      totPackAll,
      overallActivePct,
      overallTspmActivePct,
      overallDropsize,
      whList,
      brandSummary,
      existingBrands,
      nplBrands,
      focusOpportunities
    };
  }

  function getActivePeriodScopeLabel() {
    const selMonths = Array.from(distState.multiFilters.month).sort();
    const sd = (document.getElementById('distStartDateInput')?.value || '').trim();
    const ed = (document.getElementById('distEndDateInput')?.value || '').trim();
    const parts = [];
    if (selMonths.length > 0) parts.push(`Month: ${selMonths.join(', ')}`);
    if (sd || ed) parts.push(`Date: ${sd || '...'} s/d ${ed || '...'}`);
    return parts.length > 0 ? parts.join(' | ') : '-';
  }

  function ensureDistAssistantOverlay() {
    if (document.getElementById('distHoloOverlay')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    if (mainEl) mainEl.classList.add('relative');

    mainEl.insertAdjacentHTML('beforeend', `
      <div id="distHoloOverlay" style="display:none; background: radial-gradient(ellipse 80% 35% at 50% 100%, rgba(56, 189, 248, 0.25) 0%, rgba(6, 14, 28, 0.90) 100%); backdrop-filter: blur(3px);"
        class="absolute inset-0 z-50 flex-col justify-between p-2.5 text-slate-100 overflow-hidden">
        <div class="bg-slate-950/90 border border-cyan-400/45 rounded-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/60 text-cyan-200 font-extrabold text-[9.5px] tracking-widest uppercase">
              DISTRIBUTION INTELLIGENCE
            </span>
            <span class="text-[12.5px] font-extrabold text-white uppercase">ANALYTICAL ASSISTANT • DISTRIBUTION DETAIL VIEW</span>
            <span id="distHoloScopePill" class="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 font-semibold text-[9.5px]">Periode: -</span>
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

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 my-1.5 shrink-0">
          <div class="bg-slate-950/85 border border-cyan-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-cyan-200 uppercase">% OUTLET ACTIVE</div>
            <div id="distHoloActiveVal" class="text-[19px] font-extrabold text-white mt-0.5">0,0%</div>
            <div id="distHoloActiveSub" class="text-[9.5px] text-emerald-300 font-semibold">0 Aktif dari 0 Master Outlet</div>
          </div>
          <div class="bg-slate-950/85 border border-sky-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-sky-200 uppercase">% TSPM ACTIVE &amp; DROPSIZE</div>
            <div id="distHoloTspmVal" class="text-[19px] font-extrabold text-sky-300 mt-0.5">0,0%</div>
            <div id="distHoloTspmSub" class="text-[9.5px] text-slate-300 font-semibold">Dropsize: 0,0 Pack</div>
          </div>
          <div class="bg-slate-950/85 border border-emerald-400/40 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-emerald-200 uppercase">TOP EXISTING (&gt; 3 BULAN)</div>
            <div id="distHoloExistVal" class="text-[16px] font-extrabold text-emerald-300 mt-1 truncate">-</div>
            <div id="distHoloExistSub" class="text-[9.5px] text-slate-300 font-semibold truncate">Distribusi: 0,0%</div>
          </div>
          <div class="bg-slate-950/85 border border-amber-400/45 rounded-xl px-3 py-2">
            <div class="text-[9.5px] font-bold text-amber-200 uppercase">HIGHLIGHT SEMUA NPL (&lt; 3 BLN)</div>
            <div id="distHoloNplVal" class="text-[16px] font-extrabold text-amber-300 mt-1 truncate">0 Brand Npl</div>
            <div id="distHoloNplSub" class="text-[9.5px] text-amber-100 font-semibold truncate">Dihitung sejak awal launching</div>
          </div>
        </div>

        <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 overflow-hidden">
          <div class="lg:col-span-4 bg-slate-950/85 border border-cyan-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-cyan-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase">1. ACTIVE, TSPM &amp; DROPSIZE PER WH</span>
              <span class="text-[9px] text-cyan-300 font-semibold">Non-KA_WH</span>
            </div>
            <div id="distHoloWhListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10.5px]"></div>
          </div>

          <div class="lg:col-span-4 bg-slate-950/85 border border-amber-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-amber-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-amber-300 uppercase">2. HIGHLIGHT NPL &amp; % DISTRIBUTION</span>
              <span class="text-[9px] font-bold text-amber-200">Semua Npl + Top Existing</span>
            </div>
            <div id="distHoloBrandListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 text-[10px]"></div>
          </div>

          <div class="lg:col-span-4 bg-slate-950/85 border border-rose-400/40 rounded-xl p-2.5 flex flex-col min-h-0 overflow-hidden">
            <div class="flex items-center justify-between pb-1 border-b border-rose-400/25 shrink-0">
              <span class="text-[10.5px] font-extrabold text-rose-300 uppercase">3. FOKUS EKSPANSI OUTLET</span>
              <span class="text-[9px] font-bold text-rose-200">Outlet Active Terendah</span>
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

    document.getElementById('distHoloScopePill').textContent = `Periode: ${getActivePeriodScopeLabel()}`;

    document.getElementById('distHoloActiveVal').textContent = `${intel.overallActivePct.toFixed(1).replace('.', ',')}%`;
    document.getElementById('distHoloActiveSub').textContent = `${intel.totActiveBuyers.toLocaleString('id-ID')} Aktif dari ${intel.totMaster.toLocaleString('id-ID')} Master Outlet`;

    document.getElementById('distHoloTspmVal').textContent = `${intel.overallTspmActivePct.toFixed(1).replace('.', ',')}%`;
    document.getElementById('distHoloTspmSub').textContent = `TSPM: ${intel.totTspmBuyers.toLocaleString('id-ID')} Outlet • Dropsize: ${intel.overallDropsize.toFixed(1).replace('.', ',')} Pack`;

    const topEx = intel.existingBrands[0];
    document.getElementById('distHoloExistVal').textContent = topEx ? topEx.brandName : '-';
    document.getElementById('distHoloExistSub').textContent = topEx
      ? `Distribusi: ${topEx.avgDistPct.toFixed(1).replace('.', ',')}%`
      : 'Tidak ada brand Existing';

    document.getElementById('distHoloNplVal').textContent = `${intel.nplBrands.length} Brand Npl`;
    document.getElementById('distHoloNplSub').textContent = intel.nplBrands.length > 0
      ? intel.nplBrands.map(x => `${x.brandName} (${x.avgDistPct.toFixed(1).replace('.', ',')}%)`).join(' • ')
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
          <span>TSPM Active: <b class="text-sky-300">${w.tspmActivePct.toFixed(1).replace('.', ',')}%</b></span>
          <span class="text-amber-300 font-bold">Dropsize: ${w.avgDropsize.toFixed(1).replace('.', ',')} Pk</span>
        </div>
        <div class="text-[9px] text-slate-400 mt-0.5">
          Master: ${w.masterOutlets.toLocaleString('id-ID')} (WS: ${w.wsOutlets} | NON WS: ${w.nonWsOutlets})
        </div>
      </div>
    `).join('');

    const highlightedList = [
      ...intel.nplBrands,
      ...intel.existingBrands.slice(0, 12)
    ];

    document.getElementById('distHoloBrandListBox').innerHTML = highlightedList.map(b => {
      const isNpl = b.status === 'Npl';
      const cardBorder = isNpl ? 'border-amber-400/60 bg-amber-950/35' : 'border-slate-800 bg-slate-900/85';
      const badge = isNpl
        ? `<span class="px-1.5 py-0.2 rounded-xs bg-amber-400 text-slate-950 text-[8.5px] font-extrabold">HIGHLIGHT NPL • Sejak ${b.firstYm}</span>`
        : `<span class="px-1.5 py-0.2 rounded-xs bg-slate-700 text-slate-200 text-[8.5px] font-bold">Existing (${b.factory || '-'})</span>`;
      return `
        <div class="border ${cardBorder} rounded-md px-2.5 py-1.5">
          <div class="flex items-center justify-between gap-1">
            <span class="font-extrabold text-white truncate">${b.brandName}</span>
            <span class="${isNpl ? 'text-amber-300' : 'text-emerald-300'} font-extrabold shrink-0">${b.avgDistPct.toFixed(1).replace('.', ',')}%</span>
          </div>
          <div class="flex items-center justify-between text-[9px] text-slate-300 mt-0.5">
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
              <div class="text-[9px] text-slate-400">Active: ${f.pctOutletActive.toFixed(1).replace('.', ',')}% • TSPM: ${f.pctTspmActive.toFixed(1).replace('.', ',')}% • Drop: ${f.dropsizePack.toFixed(1).replace('.', ',')} Pk</div>
            </div>
            <span class="px-1.5 py-0.5 rounded-xs bg-rose-500/25 border border-rose-400/50 text-rose-200 font-extrabold text-[9.5px] shrink-0">
              ${f.pctOutletActive.toFixed(1).replace('.', ',')}%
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
    const lowFocus = intel.focusOpportunities[0];

    let text = `Analisis distribusi periode terpilih menunjukkan outlet active sebesar ${intel.overallActivePct.toFixed(1).replace('.', ',')} persen, T S P M active sebesar ${intel.overallTspmActivePct.toFixed(1).replace('.', ',')} persen, dan rata-rata dropsize ${intel.overallDropsize.toFixed(1).replace('.', ',')} pack per outlet. `;
    if (intel.nplBrands.length > 0) {
      const nplDesc = intel.nplBrands.map(n => `${n.brandName} sebesar ${n.avgDistPct.toFixed(1).replace('.', ',')} persen`).join(', ');
      text += `Untuk produk baru N P L sejak awal launching, tercatat ${nplDesc}. `;
    }
    if (topEx) {
      text += `Pada kategori Existing, penetrasi tertinggi dicapai oleh ${topEx.brandName} sebesar ${topEx.avgDistPct.toFixed(1).replace('.', ',')} persen. `;
    }
    if (lowFocus) {
      text += `Fokus pemerataan outlet diperlukan di ${lowFocus.whDisp} region ${lowFocus.region} channel ${lowFocus.ch} dengan outlet active ${lowFocus.pctOutletActive.toFixed(1).replace('.', ',')} persen.`;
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
    const scopeLabel = getActivePeriodScopeLabel();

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
    ctx.fillText(`${scopeLabel} • Q-MAPS`, W - 44, 53);
    ctx.textAlign = 'left';

    const kpiY = 92;
    const kpiH = 104;
    const kpiGap = 16;
    const kpiW = (W - 48 - kpiGap * 3) / 4;

    const topEx = intel.existingBrands[0];
    const nplSummaryLine = intel.nplBrands.length > 0
      ? intel.nplBrands.map(x => `${x.brandName} (${x.avgDistPct.toFixed(1).replace('.', ',')}%)`).join(' • ')
      : 'Semua brand > 3 bulan';

    const kpis = [
      {
        title: '% OUTLET ACTIVE',
        val: `${intel.overallActivePct.toFixed(1).replace('.', ',')}%`,
        sub: `${intel.totActiveBuyers.toLocaleString('id-ID')} Aktif / ${intel.totMaster.toLocaleString('id-ID')} Master Outlet`,
        border: 'rgba(34, 211, 238, 0.45)',
        titleClr: '#a5f3fc',
        valClr: '#ffffff',
        subClr: '#6ee7b7'
      },
      {
        title: '% TSPM ACTIVE & DROPSIZE',
        val: `${intel.overallTspmActivePct.toFixed(1).replace('.', ',')}%`,
        sub: `TSPM: ${intel.totTspmBuyers.toLocaleString('id-ID')} Outlet • Dropsize: ${intel.overallDropsize.toFixed(1).replace('.', ',')} Pk`,
        border: 'rgba(56, 189, 248, 0.45)',
        titleClr: '#bae6fd',
        valClr: '#7dd3fc',
        subClr: '#cbd5e1'
      },
      {
        title: 'TOP EXISTING (> 3 BULAN)',
        val: topEx ? fitDistCanvasText(ctx, topEx.brandName, kpiW - 36) : '-',
        sub: topEx ? `Distribusi: ${topEx.avgDistPct.toFixed(1).replace('.', ',')}%` : 'Tidak ada data Existing',
        border: 'rgba(16, 185, 129, 0.45)',
        titleClr: '#a7f3d0',
        valClr: '#6ee7b7',
        subClr: '#cbd5e1'
      },
      {
        title: 'HIGHLIGHT SEMUA NPL (< 3 BLN)',
        val: `${intel.nplBrands.length} Brand Npl`,
        sub: nplSummaryLine,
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
      ctx.font = idx === 2 ? '800 22px "Segoe UI", Arial, sans-serif' : '800 28px "Segoe UI", Arial, sans-serif';
      ctx.fillText(k.val, kx + 18, kpiY + 63);

      ctx.fillStyle = k.subClr;
      ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(fitDistCanvasText(ctx, k.sub, kpiW - 36), kx + 18, kpiY + 88);
    });

    const colY = 212;
    const colH = H - colY - 22;
    const colGap = 16;
    const colW = (W - 48 - colGap * 2) / 3;

    const c1X = 24;
    drawDistRoundedRect(ctx, c1X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#a5f3fc';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('1. ACTIVE, TSPM & DROPSIZE PER WH', c1X + 18, colY + 28);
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

      ctx.fillStyle = '#7dd3fc';
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`TSPM Active: ${w.tspmActivePct.toFixed(1).replace('.', ',')}%`, c1X + 30, cardY + 64);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(`Dropsize: ${w.avgDropsize.toFixed(1).replace('.', ',')} Pack`, c1X + colW - 30, cardY + 64);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Master: ${w.masterOutlets.toLocaleString('id-ID')} (WS: ${w.wsOutlets} | NON WS: ${w.nonWsOutlets})`, c1X + 30, cardY + 86);
    });

    const c2X = c1X + colW + colGap;
    drawDistRoundedRect(ctx, c2X, colY, colW, colH, 14);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.stroke();

    ctx.fillStyle = '#fcd34d';
    ctx.font = '800 13.5px "Segoe UI", Arial, sans-serif';
    ctx.fillText('2. HIGHLIGHT NPL & % DISTRIBUTION', c2X + 18, colY + 28);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.beginPath();
    ctx.moveTo(c2X + 16, colY + 40);
    ctx.lineTo(c2X + colW - 16, colY + 40);
    ctx.stroke();

    const pngBrandList = [...intel.nplBrands, ...intel.existingBrands].slice(0, 8);
    pngBrandList.forEach((b, i) => {
      const cardY = colY + 50 + i * 75;
      const isNpl = b.status === 'Npl';
      drawDistRoundedRect(ctx, c2X + 16, cardY, colW - 32, 66, 9);
      ctx.fillStyle = isNpl ? 'rgba(120, 53, 15, 0.45)' : 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = isNpl ? 'rgba(251, 191, 36, 0.65)' : 'rgba(148, 163, 184, 0.25)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText(fitDistCanvasText(ctx, b.brandName, colW - 135), c2X + 28, cardY + 24);

      ctx.textAlign = 'right';
      ctx.fillStyle = isNpl ? '#fcd34d' : '#6ee7b7';
      ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`${b.avgDistPct.toFixed(1).replace('.', ',')}%`, c2X + colW - 28, cardY + 24);
      ctx.textAlign = 'left';

      const pillTxt = isNpl ? `HIGHLIGHT NPL • Sejak ${b.firstYm}` : `Existing (${b.factory || '-'})`;
      drawDistRoundedRect(ctx, c2X + 28, cardY + 35, isNpl ? 175 : 108, 20, 4);
      ctx.fillStyle = isNpl ? '#fbbf24' : 'rgba(100, 116, 139, 0.35)';
      ctx.fill();
      ctx.fillStyle = isNpl ? '#0f172a' : '#e2e8f0';
      ctx.font = '800 10px "Segoe UI", Arial, sans-serif';
      ctx.fillText(pillTxt, c2X + 35, cardY + 49);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Vol: ${Math.round(b.totalPack).toLocaleString('id-ID')} Pack`, c2X + colW - 28, cardY + 49);
      ctx.textAlign = 'left';
    });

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
      ctx.fillText(`${f.pctOutletActive.toFixed(1).replace('.', ',')}%`, c3X + colW - 35, cardY + 25);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11.5px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`TSPM: ${f.pctTspmActive.toFixed(1).replace('.', ',')}% • Drop: ${f.dropsizePack.toFixed(1).replace('.', ',')} Pack`, c3X + 28, cardY + 49);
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
      const caption = `Analytical Assistant • Distribution Detail View (${getActivePeriodScopeLabel()})`;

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

      <!-- Filter Box 4x2 -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-1.5 text-[10.5px] shrink-0">
        ${buildDistMultiSelectHtml('wh', 'Wh', true)}
        ${buildDistMultiSelectHtml('ch', 'Ch', false)}
        ${buildDistMultiSelectHtml('month', 'Month', true)}
        <div class="flex items-center gap-1.5">
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">Start Date</label>
          <input type="date" id="distStartDateInput"
            class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500" />
        </div>

        ${buildDistMultiSelectHtml('region', 'Region', false)}
        ${buildDistMultiSelectHtml('brand', 'Brand', false)}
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
          <label class="w-16 text-right font-semibold text-slate-700 shrink-0">End Date</label>
          <input type="date" id="distEndDateInput"
            class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500" />
        </div>
      </div>

      <!-- Baris Trigger ANALYTICAL ASSISTANT -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="distAssistantPlayBtn" disabled onclick="openDistAssistantOverlay()"
            title="Pilih periode (Month / Date) dan klik Inquiry terlebih dahulu"
            class="px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0">
            <span>▼</span>
            <span>PLAY</span>
          </button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
            ANALYTICAL ASSISTANT (OUTLET ACTIVE, TSPM ACTIVE, DROPSIZE &amp; BRAND DISTRIBUTION)
          </span>
        </div>

        <div id="distSummaryPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-700 shrink-0">
          Pilih filter periode (Month / Start-End Date) lalu klik Inquiry
        </div>
      </div>

      <!-- TABEL KHUSUS SUMMARY BY WH & SUMMARY TOTAL -->
      <div id="distSummarySectionWrap" class="hidden w-full bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs shrink-0">
        <div id="distSummaryScrollWrap" onscroll="syncDistHorizontalScroll('summary')" class="w-full overflow-x-auto overflow-y-hidden">
          <table class="table-fixed border-collapse text-[9.5px]">
            <thead id="distSummaryHead" class="bg-[#2B547E] text-white font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="distSummaryBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
          </table>
        </div>
      </div>

      <!-- Header Bar Detail & Legenda Warna -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Distribution Detail View</span>
          <span id="distShowingLabel" class="ml-1.5 font-semibold text-slate-600">(0 rows loaded)</span>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-[9.5px] font-bold">
          <span class="text-slate-500">Order: NPL First → TSPM → PARTNER | Rules:</span>
          <span class="text-emerald-700">■ ≥75%</span>
          <span class="text-sky-700">■ 50-74%</span>
          <span class="text-amber-600">■ 25-49%</span>
          <span class="text-rose-600">■ &gt;0-24%</span>
          <span class="text-slate-400">■ 0%</span>
        </div>
      </div>

      <!-- Frame Tabel Detail Utama -->
      <div id="distDetailSectionWrap" class="hidden relative w-full flex-1 min-h-[180px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="distLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Calculating Outlet Active, TSPM Active, Dropsize &amp; Brand Distribution...</span>
        </div>

        <div id="distTableScrollWrap" onscroll="syncDistHorizontalScroll('detail'); onDistVirtualTableScroll();" class="w-full h-full overflow-x-auto overflow-y-auto">
          <table class="table-fixed border-collapse text-[9.5px]">
            <thead id="distTableHead" class="sticky top-0 z-20 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="distTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
          </table>
        </div>
      </div>

      <!-- Empty Prompt Placeholder sebelum filter periode dipilih -->
      <div id="distPeriodPromptBox" class="flex-1 min-h-[180px] bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-1.5 text-slate-500 p-6 text-center">
        <span class="text-[12px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</span>
        <span class="text-[10.5px] max-w-md">Silakan pilih minimal satu <b>Month</b> atau tentukan <b>Start Date / End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel ringkasan dan rincian distribusi.</span>
      </div>
    `;
    mainEl.appendChild(section);
  }

  let isSyncingDistScroll = false;
  window.syncDistHorizontalScroll = function (source) {
    if (isSyncingDistScroll) return;
    const sumWrap = document.getElementById('distSummaryScrollWrap');
    const detWrap = document.getElementById('distTableScrollWrap');
    if (!sumWrap || !detWrap) return;
    isSyncingDistScroll = true;
    if (source === 'summary') {
      detWrap.scrollLeft = sumWrap.scrollLeft;
    } else {
      sumWrap.scrollLeft = detWrap.scrollLeft;
    }
    requestAnimationFrame(() => { isSyncingDistScroll = false; });
  };

  window.distStateStatusChanged = function (val) {
    distState.multiFilters.status = String(val || '').trim();
  };

  // =========================================================================
  // 8. KALKULASI MATRIX BERDASARKAN PERIODE + TSPM ACTIVE + SUMMARY BY WH
  // =========================================================================
  function createAccumulatorBucket(whDisp, ch, region, isSummary = false, isGrandTotal = false) {
    return {
      whDisp,
      ch,
      region,
      isSummary,
      isGrandTotal,
      masterOutletSet: new Set(),
      periodActiveOutlets: new Set(),
      periodTspmOutlets: new Set(),
      totalPackQty: 0,
      totalBio: 0,
      brandPeriodOutlets: {},
      brandCumulativeNplOutlets: {},
      brandPeriodPack: {}
    };
  }

  function finalizeBucketMetrics(bucket, sortedBrandCols) {
    const rawMasterSize = bucket.masterOutletSet.size;
    const effectiveMasterCount = rawMasterSize > 0
      ? rawMasterSize
      : Math.max(bucket.periodActiveOutlets.size, 1);

    const activeCount = bucket.periodActiveOutlets.size;
    const pctOutletActive = Math.min(100, (activeCount / effectiveMasterCount) * 100);

    const tspmCount = bucket.periodTspmOutlets.size;
    const pctTspmActive = Math.min(100, (tspmCount / effectiveMasterCount) * 100);

    const dropsizePack = activeCount > 0 ? (bucket.totalPackQty / activeCount) : 0;

    const brandDistMap = {};
    sortedBrandCols.forEach(bCol => {
      if (bCol.status === 'Npl') {
        const cumSet = bucket.brandCumulativeNplOutlets[bCol.brandKey];
        const cumCount = cumSet ? cumSet.size : 0;
        brandDistMap[bCol.brandKey] = Math.min(100, (cumCount / effectiveMasterCount) * 100);
      } else {
        const periodSet = bucket.brandPeriodOutlets[bCol.brandKey];
        const pCount = periodSet ? periodSet.size : 0;
        brandDistMap[bCol.brandKey] = Math.min(100, (pCount / effectiveMasterCount) * 100);
      }
    });

    return {
      whDisp: bucket.whDisp,
      ch: bucket.ch,
      region: bucket.region,
      isSummary: bucket.isSummary,
      isGrandTotal: bucket.isGrandTotal,
      masterOutletsCount: rawMasterSize > 0 ? rawMasterSize : activeCount,
      uniqueBuyersCount: activeCount,
      tspmBuyersCount: tspmCount,
      pctOutletActive,
      pctTspmActive,
      dropsizePack,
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
    const selStatus = distState.multiFilters.status; // '', 'Existing', 'Npl'

    const startDate = (document.getElementById('distStartDateInput')?.value || '').trim();
    const endDate = (document.getElementById('distEndDateInput')?.value || '').trim();

    let targetMonths = [];
    if (selMonth.size > 0) {
      targetMonths = Array.from(selMonth).sort();
      if (startDate || endDate) {
        const sYm = startDate ? startDate.slice(0, 7) : '2025-01';
        const eYm = endDate ? endDate.slice(0, 7) : '2099-12';
        targetMonths = targetMonths.filter(m => m >= sYm && m <= eYm);
      }
    } else if (startDate || endDate) {
      const sYm = startDate ? startDate.slice(0, 7) : '2025-01';
      const eYm = endDate ? endDate.slice(0, 7) : '2099-12';
      targetMonths = distState.manifestMonths.filter(m => m >= sYm && m <= eYm);
    }

    const maxPeriodEndIso = endDate || (targetMonths.length > 0 ? `${targetMonths[targetMonths.length - 1]}-31` : '2099-12-31');

    const nplMonthsNeeded = new Set(targetMonths);
    Object.values(distState.brandLaunchMeta).forEach(meta => {
      if (meta.status === 'Npl') {
        distState.manifestMonths.forEach(m => {
          if (m >= meta.firstYm && m <= maxPeriodEndIso.slice(0, 7)) {
            nplMonthsNeeded.add(m);
          }
        });
      }
    });

    const allMonthsToLoad = Array.from(nplMonthsNeeded).sort();
    await Promise.all(allMonthsToLoad.map(ym => loadSingleSalesMonth(ym)));

    const regionToWhMap = {};
    for (const ym of allMonthsToLoad) {
      const sRows = distState.salesByMonthCache[ym] || [];
      for (let i = 0; i < sRows.length; i++) {
        const sr = sRows[i];
        if (sr.region && sr.region !== '-' && sr.whDisp && sr.whDisp !== '-' && !isExcludedKaWarehouse(sr.whDisp)) {
          regionToWhMap[sr.region] = sr.whDisp;
        }
      }
    }

    const groupMap = {};
    const whSummaryMap = {};
    const grandBucket = createAccumulatorBucket('TOTAL ALL WH', 'ALL', 'GRAND TOTAL', true, true);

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
      const resolvedWh = (m.whDisp && m.whDisp !== '-') ? m.whDisp : (regionToWhMap[m.region] || '-');
      if (!resolvedWh || resolvedWh === '-' || isExcludedKaWarehouse(resolvedWh)) return;
      if (selWh.size > 0 && !selWh.has(resolvedWh)) return;
      if (selReg.size > 0 && !selReg.has(m.region)) return;
      if (selCh.size > 0 && !selCh.has(m.ch)) return;

      const grp = ensureDetailGroup(resolvedWh, m.ch, m.region);
      const whGrp = ensureWhSummaryGroup(resolvedWh);
      if (m.custCode) {
        grp.masterOutletSet.add(m.custCode);
        whGrp.masterOutletSet.add(m.custCode);
        grandBucket.masterOutletSet.add(m.custCode);
      }
    });

    // 2. Proses transaksi pada periode terpilih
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
          factory: r.factory || 'TSPM',
          firstDate: r.isoDate || `${ym}-01`,
          firstYm: ym,
          status: 'Existing'
        };

        const grp = ensureDetailGroup(r.whDisp, r.ch, r.region);
        const whGrp = ensureWhSummaryGroup(r.whDisp);

        if (meta.status === 'Npl') {
          const afterLaunch = !meta.firstDate || !r.isoDate || r.isoDate >= meta.firstDate;
          const beforePeriodEnd = !r.isoDate || r.isoDate <= maxPeriodEndIso;
          if (afterLaunch && beforePeriodEnd && r.custCode) {
            [grp, whGrp, grandBucket].forEach(bkt => {
              if (!bkt.brandCumulativeNplOutlets[r.brandKey]) {
                bkt.brandCumulativeNplOutlets[r.brandKey] = new Set();
              }
              bkt.brandCumulativeNplOutlets[r.brandKey].add(r.custCode);
            });
          }
        }

        if (!isInTargetMonth) continue;
        if (startDate && r.isoDate && r.isoDate < startDate) continue;
        if (endDate && r.isoDate && r.isoDate > endDate) continue;

        const isTspmProduct = r.factory.includes('TSPM');

        [grp, whGrp, grandBucket].forEach(bkt => {
          if (r.custCode) {
            bkt.periodActiveOutlets.add(r.custCode);
            if (isTspmProduct) {
              bkt.periodTspmOutlets.add(r.custCode);
            }
          }
          bkt.totalPackQty += r.qty;
          bkt.totalBio += r.bio;
        });

        if (selBrand.size > 0 && !selBrand.has(r.brandName)) continue;
        if (selStatus && meta.status !== selStatus) continue;

        if (!brandGlobalInfo[r.brandKey]) {
          brandGlobalInfo[r.brandKey] = {
            brandKey: r.brandKey,
            brandName: r.brandName,
            factory: r.factory || meta.factory || 'TSPM',
            status: meta.status,
            firstYm: meta.firstYm,
            firstDate: meta.firstDate
          };
        }
        brandGlobalTotalPack[r.brandKey] = (brandGlobalTotalPack[r.brandKey] || 0) + r.qty;

        [grp, whGrp, grandBucket].forEach(bkt => {
          bkt.brandPeriodPack[r.brandKey] = (bkt.brandPeriodPack[r.brandKey] || 0) + r.qty;
          if (r.custCode) {
            if (!bkt.brandPeriodOutlets[r.brandKey]) bkt.brandPeriodOutlets[r.brandKey] = new Set();
            bkt.brandPeriodOutlets[r.brandKey].add(r.custCode);
          }
        });
      }
    }

    // Pastikan brand Npl tetap muncul di kolom jika cocok filter Brand & Status
    Object.values(distState.brandLaunchMeta).forEach(meta => {
      if (meta.status !== 'Npl') return;
      if (selBrand.size > 0 && !selBrand.has(meta.brandName)) return;
      if (selStatus && meta.status !== selStatus) return;
      if (!brandGlobalInfo[meta.brandKey]) {
        brandGlobalInfo[meta.brandKey] = {
          brandKey: meta.brandKey,
          brandName: meta.brandName,
          factory: meta.factory || 'TSPM',
          status: meta.status,
          firstYm: meta.firstYm,
          firstDate: meta.firstDate
        };
        brandGlobalTotalPack[meta.brandKey] = 0;
      }
    });

    // Urutan Wajib Kolom Brand setelah Dropsize:
    // 1. Brand NPL selalu diletakkan duluan (TSPM -> PARTNER, Fast -> Slow Moving)
    // 2. Setelahnya Brand Existing dengan urutan:
    //    - FACTORY TSPM (Fast Moving -> Slow Moving)
    //    - FACTORY PARTNER (Fast Moving -> Slow Moving)
    const sortedBrandCols = Object.values(brandGlobalInfo)
      .map(b => ({
        ...b,
        totalPack: brandGlobalTotalPack[b.brandKey] || 0
      }))
      .sort((a, b) => {
        const nplRankA = a.status === 'Npl' ? 1 : 2;
        const nplRankB = b.status === 'Npl' ? 1 : 2;
        if (nplRankA !== nplRankB) return nplRankA - nplRankB;

        const facRankA = getFactorySortRank(a.factory);
        const facRankB = getFactorySortRank(b.factory);
        if (facRankA !== facRankB) return facRankA - facRankB;

        if (Math.abs(b.totalPack - a.totalPack) > 0.01) return b.totalPack - a.totalPack;
        return a.brandName.localeCompare(b.brandName);
      });

    // 3. Susun Baris Summary: Banjarmasin_WH -> Batulicin_WH -> Hulu Sungai_WH -> TOTAL ALL WH
    const activeWhSummaries = Object.values(whSummaryMap)
      .filter(w => w.masterOutletSet.size > 0 || w.periodActiveOutlets.size > 0)
      .map(w => finalizeBucketMetrics(w, sortedBrandCols))
      .sort((a, b) => compareWarehousesByPriority(a.whDisp, b.whDisp));

    const summaryRows = [...activeWhSummaries];
    if (grandBucket.masterOutletSet.size > 0 || grandBucket.periodActiveOutlets.size > 0) {
      summaryRows.push(finalizeBucketMetrics(grandBucket, sortedBrandCols));
    }

    // 4. Finalisasi Baris Detail
    const computedRows = Object.values(groupMap)
      .filter(g => g.masterOutletSet.size > 0 || g.periodActiveOutlets.size > 0)
      .map(g => finalizeBucketMetrics(g, sortedBrandCols))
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
  // 9. FORMAT WARNA TEXT PER-BRAND (TERBAIK KE TERJELEK) & RENDER TABEL RAPAT
  // =========================================================================
  function formatBrandDistColorCell(val, isDarkSummaryRow = false) {
    const n = Number(val) || 0;
    const str = `${n.toFixed(1).replace('.', ',')}%`;

    if (isDarkSummaryRow) {
      if (n >= 75) return `<span class="font-extrabold text-emerald-300">${str}</span>`;
      if (n >= 50) return `<span class="font-extrabold text-sky-300">${str}</span>`;
      if (n >= 25) return `<span class="font-bold text-amber-300">${str}</span>`;
      if (n > 0) return `<span class="font-bold text-rose-300">${str}</span>`;
      return `<span class="text-slate-400">0,0%</span>`;
    }

    if (n >= 75) return `<span class="font-extrabold text-emerald-700">${str}</span>`;
    if (n >= 50) return `<span class="font-extrabold text-sky-700">${str}</span>`;
    if (n >= 25) return `<span class="font-bold text-amber-600">${str}</span>`;
    if (n > 0) return `<span class="font-semibold text-rose-600">${str}</span>`;
    return `<span class="text-slate-400">0,0%</span>`;
  }

  function renderDedicatedSummaryTable() {
    const wrap = document.getElementById('distSummarySectionWrap');
    const thead = document.getElementById('distSummaryHead');
    const tbody = document.getElementById('distSummaryBody');
    if (!wrap || !thead || !tbody) return;

    const summaryRows = distState.summaryRows || [];
    const brandCols = distState.activeBrandCols || [];

    if (!distState.hasQueried || summaryRows.length === 0) {
      wrap.classList.add('hidden');
      return;
    }

    wrap.classList.remove('hidden');

    const brandHeaderCells = brandCols.map(b => {
      const facShort = String(b.factory || '').includes('PARTNER') ? 'PRT' : 'TSPM';
      const tag = b.status === 'Npl'
        ? `<span class="inline-block mt-0.5 px-1 rounded-xs bg-amber-300 text-slate-950 text-[7px] font-extrabold leading-none py-0.5">Npl•${b.firstYm.slice(2)}</span>`
        : `<span class="inline-block mt-0.5 px-1 rounded-xs bg-white/15 text-sky-100 text-[7px] font-semibold leading-none py-0.5">${facShort}</span>`;
      return `
        <th style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;" class="px-0.5 py-1 border-r border-slate-500 text-center align-middle whitespace-normal break-words leading-tight">
          <div class="font-extrabold text-[8px] leading-tight">${b.brandName}</div>
          <div>${tag}</div>
        </th>
      `;
    }).join('');

    thead.innerHTML = `
      <tr>
        <th style="width:${COL_W.sumWh}px;min-width:${COL_W.sumWh}px;" class="sticky left-0 z-30 bg-[#1E3A5F] px-1 py-1 border-r border-slate-500 text-left whitespace-normal break-words leading-tight text-[8.5px]">Summary WH</th>
        <th style="width:${COL_W.sumMaster}px;min-width:${COL_W.sumMaster}px;" class="sticky left-[${COL_W.sumWh}px] z-30 bg-[#1E3A5F] px-1 py-1 border-r border-slate-400 text-right whitespace-normal break-words leading-tight text-[8.5px]">Master Outlet</th>
        <th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-500 text-right whitespace-normal break-words leading-tight text-[8px]">% Outlet Active</th>
        <th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-500 text-right whitespace-normal break-words leading-tight text-[8px]">% TSPM Active</th>
        <th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-400 text-right whitespace-normal break-words leading-tight text-[8px]">Dropsize (Pack)</th>
        ${brandHeaderCells}
      </tr>
    `;

    tbody.innerHTML = summaryRows.map(s => {
      const isGrand = s.isGrandTotal;
      const rowCls = isGrand
        ? 'bg-[#0F294A] text-white font-extrabold border-t-2 border-amber-400'
        : 'bg-[#F0F7FF] hover:bg-sky-100/70 text-[#1E3A5F] font-bold';
      const stickyCls = isGrand ? 'bg-[#0F294A] text-amber-300' : 'bg-[#F0F7FF] text-[#1E3A5F]';
      const stickySubCls = isGrand ? 'bg-[#0F294A] text-white' : 'bg-[#F0F7FF] text-slate-700';

      const brandCells = brandCols.map(b => {
        const pct = s.brandDistMap[b.brandKey] || 0;
        return `<td style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;" class="px-1 py-0.5 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-right text-[9px]">${formatBrandDistColorCell(pct, isGrand)}</td>`;
      }).join('');

      return `
        <tr class="${rowCls}">
          <td style="width:${COL_W.sumWh}px;min-width:${COL_W.sumWh}px;" class="sticky left-0 z-20 ${stickyCls} px-1 py-0.5 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-left whitespace-normal break-words leading-tight text-[9px]">
            ${isGrand ? '★ TOTAL ALL' : s.whDisp}
          </td>
          <td style="width:${COL_W.sumMaster}px;min-width:${COL_W.sumMaster}px;" class="sticky left-[${COL_W.sumWh}px] z-20 ${stickySubCls} px-1 py-0.5 border-r ${isGrand ? 'border-slate-500' : 'border-slate-400'} text-right font-mono text-[9px]">
            ${s.masterOutletsCount.toLocaleString('id-ID')}
          </td>
          <td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-1 py-0.5 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-right text-[9px]">
            ${formatBrandDistColorCell(s.pctOutletActive, isGrand)}
          </td>
          <td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-1 py-0.5 border-r ${isGrand ? 'border-slate-600' : 'border-slate-300'} text-right text-[9px]">
            ${formatBrandDistColorCell(s.pctTspmActive, isGrand)}
          </td>
          <td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-1 py-0.5 border-r ${isGrand ? 'border-slate-500' : 'border-slate-400'} text-right font-extrabold text-[9px]">
            ${s.dropsizePack.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          </td>
          ${brandCells}
        </tr>
      `;
    }).join('');
  }

  function renderDistributionTableHeader() {
    renderDedicatedSummaryTable();

    const thead = document.getElementById('distTableHead');
    if (!thead) return;

    const brandCols = distState.activeBrandCols || [];
    const brandHeadersHtml = brandCols.map(b => {
      const facShort = String(b.factory || '').includes('PARTNER') ? 'PRT' : 'TSPM';
      const badge = b.status === 'Npl'
        ? `<span class="inline-block mt-0.5 px-1 rounded-xs bg-amber-200 text-amber-900 border border-amber-400 text-[7px] font-extrabold leading-none py-0.5">Npl•${b.firstYm.slice(2)}</span>`
        : `<span class="inline-block mt-0.5 px-1 rounded-xs bg-slate-200 text-slate-700 border border-slate-300 text-[7px] font-bold leading-none py-0.5">${facShort}</span>`;
      return `
        <th style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;" class="px-0.5 py-1 border-r border-slate-300 text-center align-middle whitespace-normal break-words leading-tight bg-[#E2E8F0]">
          <div class="font-extrabold text-[#1E3A5F] text-[8px] leading-tight">${b.brandName}</div>
          <div>${badge}</div>
        </th>
      `;
    }).join('');

    const leftCh = COL_W.wh;
    const leftReg = COL_W.wh + COL_W.ch;

    thead.innerHTML = `
      <tr>
        <th style="width:${COL_W.wh}px;min-width:${COL_W.wh}px;" class="sticky left-0 z-30 bg-[#D9E2EC] px-1 py-1 border-r border-slate-300 text-left whitespace-normal break-words leading-tight text-[8.5px]">Warehouse</th>
        <th style="width:${COL_W.ch}px;min-width:${COL_W.ch}px;" class="sticky left-[${leftCh}px] z-30 bg-[#D9E2EC] px-0.5 py-1 border-r border-slate-300 text-center whitespace-normal break-words leading-tight text-[8.5px]">Ch</th>
        <th style="width:${COL_W.region}px;min-width:${COL_W.region}px;" class="sticky left-[${leftReg}px] z-30 bg-[#D9E2EC] px-1 py-1 border-r border-slate-300 text-left whitespace-normal break-words leading-tight text-[8.5px]">Region</th>
        <th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-300 text-right whitespace-normal break-words leading-tight text-[8px]">% Outlet Active</th>
        <th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-300 text-right whitespace-normal break-words leading-tight text-[8px]">% TSPM Active</th>
        <th style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;" class="px-0.5 py-1 border-r border-slate-300 text-right whitespace-normal break-words leading-tight text-[8px]">Dropsize (Pack)</th>
        ${brandHeadersHtml}
      </tr>
    `;
  }

  function buildDistRowHtml(r, idx) {
    const rowBg = idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white';
    const stickyBg = idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white';
    const brandCols = distState.activeBrandCols || [];

    const leftCh = COL_W.wh;
    const leftReg = COL_W.wh + COL_W.ch;

    let brandCells = '';
    for (let i = 0; i < brandCols.length; i++) {
      const bKey = brandCols[i].brandKey;
      const pct = r.brandDistMap[bKey] || 0;
      brandCells += `<td style="width:${COL_W.brand}px;min-width:${COL_W.brand}px;height:${ROW_HEIGHT_PX}px;" class="px-1 py-0.5 border-r border-slate-200 text-right text-[9px]">${formatBrandDistColorCell(pct, false)}</td>`;
    }

    return `
      <tr style="height:${ROW_HEIGHT_PX}px;" class="${rowBg} hover:bg-blue-50/70">
        <td style="width:${COL_W.wh}px;min-width:${COL_W.wh}px;height:${ROW_HEIGHT_PX}px;" class="sticky left-0 z-10 ${stickyBg} px-1 py-0.5 border-r border-slate-200 font-bold text-slate-800 whitespace-normal break-words leading-tight text-[8.5px]">${r.whDisp}</td>
        <td style="width:${COL_W.ch}px;min-width:${COL_W.ch}px;height:${ROW_HEIGHT_PX}px;" class="sticky left-[${leftCh}px] z-10 ${stickyBg} px-0.5 py-0.5 border-r border-slate-200 text-center font-semibold text-slate-700 whitespace-normal break-words leading-tight text-[8.5px]">${r.ch}</td>
        <td style="width:${COL_W.region}px;min-width:${COL_W.region}px;height:${ROW_HEIGHT_PX}px;" class="sticky left-[${leftReg}px] z-10 ${stickyBg} px-1 py-0.5 border-r border-slate-300 font-semibold text-slate-700 whitespace-normal break-words leading-tight text-[8.5px]">${r.region}</td>
        <td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;height:${ROW_HEIGHT_PX}px;" class="px-1 py-0.5 border-r border-slate-200 text-right text-[9px]" title="${r.uniqueBuyersCount} outlet aktif dari ${r.masterOutletsCount} master outlet">${formatBrandDistColorCell(r.pctOutletActive, false)}</td>
        <td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;height:${ROW_HEIGHT_PX}px;" class="px-1 py-0.5 border-r border-slate-200 text-right text-[9px]" title="${r.tspmBuyersCount} outlet TSPM dari ${r.masterOutletsCount} master outlet">${formatBrandDistColorCell(r.pctTspmActive, false)}</td>
        <td style="width:${COL_W.metric}px;min-width:${COL_W.metric}px;height:${ROW_HEIGHT_PX}px;" class="px-1 py-0.5 border-r border-slate-300 text-right font-extrabold text-slate-900 text-[9px]">${r.dropsizePack.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
        ${brandCells}
      </tr>
    `;
  }

  function renderDistVirtualTable(forceReset = false) {
    const tbody = document.getElementById('distTableBody');
    const scrollWrap = document.getElementById('distTableScrollWrap');
    if (!tbody || !scrollWrap) return;

    const totalCols = 6 + (distState.activeBrandCols?.length || 0);
    const total = distState.tableRows.length;

    if (total <= 0) {
      distState.lastVRange = { start: -1, end: -1, total: 0 };
      tbody.innerHTML = `<tr><td colspan="${totalCols}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data distribusi sesuai filter yang dipilih.</td></tr>`;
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

    if (!distState.hasQueried) {
      if (summaryEl) summaryEl.textContent = 'Pilih filter periode (Month / Start-End Date) lalu klik Inquiry';
      return;
    }

    const totMaster = grand ? grand.masterOutletsCount : 0;
    const avgActive = grand ? grand.pctOutletActive : 0;
    const avgTspm = grand ? grand.pctTspmActive : 0;
    const avgDrop = grand ? grand.dropsizePack : 0;

    if (summaryEl) {
      summaryEl.textContent = `Master: ${totMaster.toLocaleString('id-ID')} • Active: ${avgActive.toFixed(1).replace('.', ',')}% • TSPM Active: ${avgTspm.toFixed(1).replace('.', ',')}% • Dropsize: ${avgDrop.toFixed(1).replace('.', ',')} Pack`;
    }
  }

  // =========================================================================
  // 10. EKSEKUSI INQUIRY (WAJIB PILIH PERIODE), EXPORT EXCEL & OPEN/CLOSE VIEW
  // =========================================================================
  window.runDistributionDetailInquiry = async function () {
    injectDistributionDetailSection();

    const selMonth = distState.multiFilters.month;
    const startDate = (document.getElementById('distStartDateInput')?.value || '').trim();
    const endDate = (document.getElementById('distEndDateInput')?.value || '').trim();

    if (selMonth.size === 0 && !startDate && !endDate) {
      if (typeof showToast === 'function') {
        showToast('Pilih filter periode (Month atau Start/End Date) terlebih dahulu!', 'warning');
      }
      return;
    }

    const overlay = document.getElementById('distLoadingOverlay');
    const btn = document.getElementById('distInquiryBtn');
    const lbl = document.getElementById('distInquiryLabel');

    document.getElementById('distPeriodPromptBox')?.classList.add('hidden');
    const detailWrap = document.getElementById('distDetailSectionWrap');
    if (detailWrap) {
      detailWrap.classList.remove('hidden');
      detailWrap.classList.add('flex');
    }

    if (overlay) { overlay.classList.remove('hidden'); overlay.style.display = 'flex'; }
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Retrieving...';

    try {
      await computeDistributionMatrix();
      distState.hasQueried = true;

      setDistAssistantPlayEnabled(distState.tableRows.length > 0);
      renderDistributionTableHeader();

      const sumWrap = document.getElementById('distSummaryScrollWrap');
      const scrollWrap = document.getElementById('distTableScrollWrap');
      if (sumWrap) sumWrap.scrollLeft = 0;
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

    ['wh', 'region', 'ch', 'brand', 'month'].forEach(k => {
      distState.multiFilters[k].clear();
      updateDistMultiButtonLabel(k);
    });

    const stSel = document.getElementById('distStatusSelect');
    if (stSel) stSel.value = '';
    const sdInp = document.getElementById('distStartDateInput');
    if (sdInp) sdInp.value = '';
    const edInp = document.getElementById('distEndDateInput');
    if (edInp) edInp.value = '';

    document.getElementById('distSummarySectionWrap')?.classList.add('hidden');
    const detailWrap = document.getElementById('distDetailSectionWrap');
    if (detailWrap) {
      detailWrap.classList.add('hidden');
      detailWrap.classList.remove('flex');
    }
    document.getElementById('distPeriodPromptBox')?.classList.remove('hidden');

    updateDistSummaryBadge();
  };

  window.exportDistributionDetailCsv = function () {
    if (!distState.hasQueried || !distState.tableRows.length) {
      if (typeof showToast === 'function') showToast('Pilih filter periode dan klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }

    const brandCols = distState.activeBrandCols || [];
    const headers = [
      'Warehouse',
      'Ch',
      'Region',
      'Master Outlet',
      '% Outlet Active',
      '% TSPM Active',
      'Dropsize (Pack)',
      ...brandCols.map(b => `${b.brandName} (${b.status} - ${b.factory}) %`)
    ];

    const allExportRows = [...distState.summaryRows, ...distState.tableRows];
    const lines = [
      headers.join(','),
      ...allExportRows.map(r => [
        `"${r.whDisp}"`,
        `"${r.ch}"`,
        `"${r.region}"`,
        r.masterOutletsCount,
        `"${r.pctOutletActive.toFixed(2)}%"`,
        `"${r.pctTspmActive.toFixed(2)}%"`,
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
