// =========================================================================
// QMAPS MODULE: REPORT MNT. -> DISTRIBUTION DETAIL VIEW (COMPLETE FIXED)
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
    tableRows: [],
    activeBrandCols: [],         // [{ brandKey, brandName, status, firstYm, firstDate, totalPack }]
    hasQueried: false,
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
  // 1. HELPER NORMALISASI & URUTAN WAREHOUSE BAKU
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
    if (norm === 'KA' || norm.startsWith('KA')) return 4;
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

  // Konversi tanggal berbagai format (YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY) ke YYYY-MM-DD yang valid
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
  // 3. LOADER MASTER DATA OUTLET (CUST DETAIL INQUIRY) & SALES BULANAN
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
    }).filter(x => x.custCode || x.region !== '-');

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

    // Pindai seluruh file bulanan sejak 2025 untuk menentukan umur tiap brand (> 3 bulan = Existing, belum 3 bulan = Npl)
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

      // Lebih dari 3 bulan (> 90 hari / >= 3 selisih bulan kalender) = Existing, belum 3 bulan = Npl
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
          });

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
  // 5. INJECT WORKSPACE SECTION: DISTRIBUTION DETAIL VIEW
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

      <!-- Header Bar & Summary Pill -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Distribution Detail View</span>
          <span id="distShowingLabel" class="ml-1.5 font-semibold text-slate-600">(0 rows loaded)</span>
        </div>
        <div id="distSummaryPill" class="px-2.5 py-0.5 bg-white border border-slate-300 rounded-xs font-mono font-bold text-[10px] text-slate-700">
          Master Outlet: 0 • Active Monthly: 0,0% • Dropsize Monthly: 0,0 Pack • Brand: 0 (Fast → Slow Moving)
        </div>
      </div>

      <!-- Frame Tabel Utama (Sticky Kolom Identitas + Horizontal Brand Fast -> Slow Moving) -->
      <div class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="distLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Calculating Outlet Active Monthly, Dropsize Monthly &amp; Brand Distribution...</span>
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
  // 6. KALKULASI PERTEMUAN MASTER OUTLET X SALES DETAIL VIEW (BULANAN)
  // =========================================================================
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

    // 1. Tentukan bulan transaksi yang perlu dimuat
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

    // Pastikan bulan sejak launching brand Npl ikut dimuat agar % Distribution Npl sejak awal launching terhitung akurat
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

    // 2. Kelompokkan Master Outlet per (Warehouse || Ch || Region)
    const groupMap = {};
    const ensureGroup = (whDisp, ch, region) => {
      const key = `${normalizeWhKey(whDisp)}||${ch}||${region}`;
      if (!groupMap[key]) {
        groupMap[key] = {
          key,
          whDisp,
          ch,
          region,
          masterOutletSet: new Set(),
          monthlyActiveOutlets: {},      // { '2026-12': Set(custCode) }
          monthlyPackQty: {},            // { '2026-12': Number }
          totalPeriodActiveOutlets: new Set(),
          totalPackQty: 0,
          totalBio: 0,
          brandPeriodOutlets: {},        // { brandKey: { '2026-12': Set(custCode) } }
          brandCumulativeNplOutlets: {}, // { brandKey: Set(custCode) sejak awal launching }
          brandPeriodPack: {}
        };
      }
      return groupMap[key];
    };

    masterOutlets.forEach(m => {
      if (selWh.size > 0 && !selWh.has(m.whDisp)) return;
      if (selReg.size > 0 && !selReg.has(m.region)) return;
      if (selCh.size > 0 && !selCh.has(m.ch)) return;

      const grp = ensureGroup(m.whDisp, m.ch, m.region);
      if (m.custCode) grp.masterOutletSet.add(m.custCode);
    });

    // 3. Proses transaksi bulanan
    const targetMonthSet = new Set(targetMonths);
    const brandGlobalTotalPack = {};
    const brandGlobalInfo = {};

    for (const ym of allMonthsToLoad) {
      const rows = distState.salesByMonthCache[ym] || [];
      const isInTargetMonth = targetMonthSet.has(ym);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r.brandKey) continue;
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

        const grp = ensureGroup(r.whDisp, r.ch, r.region);

        // Akumulasi Npl sejak awal launching
        if (meta.status === 'Npl') {
          const afterLaunch = !meta.firstDate || !r.isoDate || r.isoDate >= meta.firstDate;
          const beforeEnd = !endDate || !r.isoDate || r.isoDate <= endDate;
          if (afterLaunch && beforeEnd && r.custCode) {
            if (!grp.brandCumulativeNplOutlets[r.brandKey]) {
              grp.brandCumulativeNplOutlets[r.brandKey] = new Set();
            }
            grp.brandCumulativeNplOutlets[r.brandKey].add(r.custCode);
          }
        }

        // Filter periode utama (Month, Week, Start Date, End Date)
        if (!isInTargetMonth) continue;
        if (selWeek.size > 0 && !selWeek.has(r.weekLabel)) continue;
        if (startDate && r.isoDate && r.isoDate < startDate) continue;
        if (endDate && r.isoDate && r.isoDate > endDate) continue;

        if (r.custCode) {
          if (!grp.monthlyActiveOutlets[ym]) grp.monthlyActiveOutlets[ym] = new Set();
          grp.monthlyActiveOutlets[ym].add(r.custCode);
          grp.totalPeriodActiveOutlets.add(r.custCode);
        }
        grp.monthlyPackQty[ym] = (grp.monthlyPackQty[ym] || 0) + r.qty;
        grp.totalPackQty += r.qty;
        grp.totalBio += r.bio;

        // Filter Brand & Status (Existing / Npl) untuk kolom distribusi brand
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
        grp.brandPeriodPack[r.brandKey] = (grp.brandPeriodPack[r.brandKey] || 0) + r.qty;

        if (r.custCode) {
          if (!grp.brandPeriodOutlets[r.brandKey]) grp.brandPeriodOutlets[r.brandKey] = {};
          if (!grp.brandPeriodOutlets[r.brandKey][ym]) grp.brandPeriodOutlets[r.brandKey][ym] = new Set();
          grp.brandPeriodOutlets[r.brandKey][ym].add(r.custCode);
        }
      }
    }

    // Pastikan brand Npl yang masih < 3 bulan tetap muncul jika cocok filter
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

    // 4. Urutkan kolom Brand dari FAST MOVING ke SLOW MOVING ke kanan
    const sortedBrandCols = Object.values(brandGlobalInfo)
      .map(b => ({
        ...b,
        totalPack: brandGlobalTotalPack[b.brandKey] || 0
      }))
      .sort((a, b) => {
        if (Math.abs(b.totalPack - a.totalPack) > 0.01) return b.totalPack - a.totalPack;
        return a.brandName.localeCompare(b.brandName);
      });

    // 5. Hitung % Outlet Active Monthly & Dropsize Bulanan per baris (Wh + Ch + Region)
    const activeMonthCount = Math.max(1, targetMonths.length);
    const computedRows = Object.values(groupMap)
      .filter(g => g.masterOutletSet.size > 0 || g.totalPeriodActiveOutlets.size > 0)
      .map(g => {
        const masterCount = g.masterOutletSet.size > 0
          ? g.masterOutletSet.size
          : Math.max(g.totalPeriodActiveOutlets.size, 1);

        let sumMonthlyActivePct = 0;
        let sumMonthlyDropsize = 0;
        let monthsWithSales = 0;

        targetMonths.forEach(ym => {
          const activeInMo = g.monthlyActiveOutlets[ym] ? g.monthlyActiveOutlets[ym].size : 0;
          const packInMo = g.monthlyPackQty[ym] || 0;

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
            const cumSet = g.brandCumulativeNplOutlets[bCol.brandKey];
            const cumCount = cumSet ? cumSet.size : 0;
            brandDistMap[bCol.brandKey] = Math.min(100, (cumCount / masterCount) * 100);
          } else {
            const moObj = g.brandPeriodOutlets[bCol.brandKey] || {};
            let sumBrandPct = 0;
            targetMonths.forEach(ym => {
              const cnt = moObj[ym] ? moObj[ym].size : 0;
              sumBrandPct += (cnt / masterCount) * 100;
            });
            brandDistMap[bCol.brandKey] = Math.min(100, sumBrandPct / activeMonthCount);
          }
        });

        return {
          whDisp: g.whDisp,
          ch: g.ch,
          region: g.region,
          masterOutletsCount: g.masterOutletSet.size,
          uniqueBuyersCount: g.totalPeriodActiveOutlets.size,
          pctOutletActiveMonthly,
          dropsizePack: dropsizeMonthly,
          totalPackQty: g.totalPackQty,
          brandDistMap
        };
      })
      .sort((a, b) => {
        const whDiff = compareWarehousesByPriority(a.whDisp, b.whDisp);
        if (whDiff !== 0) return whDiff;
        const chDiff = a.ch.localeCompare(b.ch);
        if (chDiff !== 0) return chDiff;
        return a.region.localeCompare(b.region);
      });

    distState.activeBrandCols = sortedBrandCols;
    distState.tableRows = computedRows;
    return computedRows;
  }

  // =========================================================================
  // 7. RENDER HEADER & VIRTUAL SCROLL TABEL
  // =========================================================================
  function renderDistributionTableHeader() {
    const thead = document.getElementById('distTableHead');
    if (!thead) return;

    const brandCols = distState.activeBrandCols || [];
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

  function formatPctCell(val) {
    const n = Number(val) || 0;
    const str = `${n.toFixed(1).replace('.', ',')}%`;
    if (n >= 50) return `<span class="font-extrabold text-emerald-700">${str}</span>`;
    if (n >= 20) return `<span class="font-bold text-sky-700">${str}</span>`;
    if (n > 0) return `<span class="font-semibold text-slate-700">${str}</span>`;
    return `<span class="text-slate-400">0,0%</span>`;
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

    if (showingEl) showingEl.textContent = `(${rows.length.toLocaleString('id-ID')} rows loaded)`;

    let totMaster = 0;
    let sumActivePct = 0;
    let sumDropsize = 0;
    rows.forEach(r => {
      totMaster += r.masterOutletsCount;
      sumActivePct += r.pctOutletActiveMonthly;
      sumDropsize += r.dropsizePack;
    });

    const avgActive = rows.length ? (sumActivePct / rows.length) : 0;
    const avgDrop = rows.length ? (sumDropsize / rows.length) : 0;
    const brandCount = distState.activeBrandCols.length;

    if (summaryEl) {
      summaryEl.textContent = `Master Outlet: ${totMaster.toLocaleString('id-ID')} • Avg Active Monthly: ${avgActive.toFixed(1).replace('.', ',')}% • Avg Dropsize Monthly: ${avgDrop.toFixed(1).replace('.', ',')} Pack • ${brandCount} Brand (Fast → Slow)`;
    }
  }

  // =========================================================================
  // 8. EKSEKUSI INQUIRY, EXPORT EXCEL & OPEN/CLOSE VIEW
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
    distState.tableRows = [];
    distState.activeBrandCols = [];
    distState.hasQueried = false;
    distState.lastVRange = { start: -1, end: -1, total: -1 };
    distState.multiFilters.status = '';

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

    const lines = [
      headers.join(','),
      ...distState.tableRows.map(r => [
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
  // 9. AUTO-CLOSE TAB SAAT PINDAH KE MENU LAIN
  // =========================================================================
  function closeDistributionDetailSilently() {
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
