// =========================================================================
// QMAPS MODULE: REPORT MNT. -> CM EC REPORT (PERIOD GATE + SUMMARIZE MODAL + 40-ROW SCROLL)
// File: qmaps/js/cm-ec-report-view.js
// Data Source: Spreadsheet CM EC Report (Tab: Sheet1) + Org System + Sales JSON
// =========================================================================
(function () {
  window.__QMAPS_CM_EC_REPORT_LOADED__ = true;

  const CM_EC_SHEET_ID = '1wMgdwW63cDbhqZV17sx8HM4UiHIYX2hKFhJQl_FwxlY';
  const CM_EC_TAB_NAME = 'Sheet1';
  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const FALLBACK_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby7kJHM3ngpVleVvgnS5AkjrMggV77jJAYVzBDyd1K4qph5jEVZyS48j7DxG1ssXGMO/exec';
  const BATCH_RENDER_SIZE = 40;
  const FIXED_PAGE_SIZE = 100000;

  const ALLOWED_WH_LIST = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];
  const ALLOWED_CH_LIST = ['WS', 'NON WS'];

  const cmState = {
    rawRecords: [],
    filteredRecords: [],
    summaryRows: [],
    loadedCount: 0,
    renderedCount: 0,
    pageSize: FIXED_PAGE_SIZE,
    orgByRegionMap: {},
    orgByNikMap: {},
    orgByNameMap: {},
    salesFallbackByRegion: {},
    orgLoaded: false,
    salesFallbackLoaded: false,
    hasQueried: false,
    isBusy: false,
    selectedMonths: new Set(),
    monthOptions: []
  };

  // Proporsi 18 kolom tepat 100% agar seluruh kolom muat utuh di layar dengan teks besar & jelas
  const CM_EC_COLUMNS = [
    { key: 'Sales Date', label: 'Sales Date', width: '5.5%', align: 'center', type: 'date', wrap: true },
    { key: 'Amo', label: 'Amo', width: '6.3%', align: 'left', type: 'text', bold: true, wrap: true },
    { key: 'Wh', label: 'Wh', width: '7.5%', align: 'left', type: 'text', bold: true, wrap: true },
    { key: 'Region Code', label: 'Reg', width: '3.2%', align: 'center', type: 'reg' },
    { key: 'Employee ID', label: 'Emp. ID', width: '5.3%', align: 'center', type: 'text' },
    { key: 'Employee Name', label: 'Employee Name', width: '11.4%', align: 'left', type: 'text', wrap: true },
    { key: 'Tetap outlet', label: 'Outlet Tetap', width: '4.4%', align: 'right', type: 'int' },
    { key: 'CM(Tetap)(1)', label: 'CM Tetap(1)', width: '4.5%', align: 'right', type: 'int' },
    { key: 'EC(Tetap)(2)', label: 'EC Tetap(2)', width: '4.5%', align: 'right', type: 'int' },
    { key: 'CM(Dummy)(3)', label: 'CM Dum(3)', width: '4.4%', align: 'right', type: 'int' },
    { key: 'EC(Dummy)(4)', label: 'EC Dum(4)', width: '4.4%', align: 'right', type: 'int' },
    { key: 'CM Total (1+3)', label: 'CM Total', width: '4.7%', align: 'right', type: 'int', bold: true },
    { key: 'EC Total (2+4)', label: 'EC Total', width: '4.7%', align: 'right', type: 'int', bold: true },
    { key: '_strikeRate', label: 'EC/CM %', width: '4.9%', align: 'center', type: 'pct' },
    { key: '_chGroup', label: 'Ch', width: '5.3%', align: 'center', type: 'text', bold: true, wrap: true },
    { key: 'Channel(Low)', label: 'Ch. Low', width: '6.2%', align: 'left', type: 'text', wrap: true },
    { key: 'Sales Qty.', label: 'Vol Pack', width: '5.3%', align: 'right', type: 'int', bold: true },
    { key: 'Sales Price', label: 'Sales Price', width: '7.5%', align: 'right', type: 'int', bold: true }
  ];

  // =========================================================================
  // 0. KONTROL KUNCI HALAMAN (isBusy) & TOMBOL SUMMARIZE / MODAL
  // =========================================================================
  function syncCmEcAddInquiryBtnState() {
    const addBtn = document.getElementById('cmEcAddInquiryBtn');
    if (!addBtn) return;
    const hasMore = cmState.hasQueried && cmState.loadedCount < cmState.filteredRecords.length;
    addBtn.disabled = cmState.isBusy || !hasMore;
    addBtn.className = (!cmState.isBusy && hasMore)
      ? 'px-2.5 py-0.5 bg-[#3A5F85] hover:bg-[#2B547E] text-white border border-[#3A5F85] text-[10px] font-bold rounded-xs cursor-pointer shrink-0'
      : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0';
  }

  function setCmEcSummarizeButtonEnabled(enabled) {
    const btn = document.getElementById('cmEcSummarizeBtn');
    if (!btn) return;
    const isReady = Boolean(enabled) && !cmState.isBusy;
    btn.disabled = !isReady;
    btn.className = isReady
      ? 'px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors'
      : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed';
    btn.title = isReady
      ? 'Tampilkan ringkasan CM EC by Warehouse & Channel'
      : 'Klik Inquiry terlebih dahulu untuk mengaktifkan Summarize';
  }

  function setCmEcPageLocked(locked) {
    cmState.isBusy = Boolean(locked);
    window.__CMEC_IS_BUSY__ = cmState.isBusy;

    const lockOverlay = document.getElementById('cmEcPageLockOverlay');
    const sec = document.getElementById('tab-cmecreport');

    if (lockOverlay) {
      lockOverlay.classList.toggle('hidden', !locked);
    }

    if (!sec) return;
    const controls = sec.querySelectorAll('button, input, select');
    controls.forEach(el => {
      if (locked) {
        if (!el.hasAttribute('data-prev-disabled')) {
          el.setAttribute('data-prev-disabled', el.disabled ? '1' : '0');
        }
        el.disabled = true;
      } else {
        const wasDisabled = el.getAttribute('data-prev-disabled') === '1';
        el.disabled = wasDisabled;
        el.removeAttribute('data-prev-disabled');
      }
    });

    if (!locked) {
      syncCmEcAddInquiryBtnState();
      setCmEcSummarizeButtonEnabled(
        cmState.hasQueried && cmState.summaryRows && cmState.summaryRows.length > 0
      );
    }
  }

  function showCmEcLoadingOverlay(show) {
    const overlay = document.getElementById('cmEcLoadingOverlay');
    setCmEcPageLocked(show);
    if (!overlay) return;
    if (show) {
      overlay.classList.remove('hidden');
      overlay.style.display = 'flex';
    } else {
      overlay.classList.add('hidden');
      overlay.style.display = 'none';
    }
  }

  window.openCmEcSummaryModal = function () {
    if (cmState.isBusy) return;
    if (!cmState.hasQueried || !cmState.summaryRows || cmState.summaryRows.length === 0) {
      if (typeof showToast === 'function') {
        showToast('Pilih periode dan klik Inquiry terlebih dahulu untuk melihat Summarize.', 'warning');
      }
      return;
    }
    const modal = document.getElementById('cmEcSummaryModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeCmEcSummaryModal = function () {
    const modal = document.getElementById('cmEcSummaryModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  // =========================================================================
  // 1. NORMALISASI WH (3 WH UTAMA), CHANNEL (WS / NON WS) & PROPER CASE
  // =========================================================================
  function toTitleCaseWords(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\b[a-z]/g, ch => ch.toUpperCase())
      .trim();
  }

  function isExcludedKaWarehouse(whRaw) {
    const compact = String(whRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return compact === 'KA' || compact === 'KAWH';
  }

  function normalizeAllowedWh(whRaw) {
    const raw = String(whRaw || '').trim();
    if (!raw || raw === '-') return '';

    const upper = raw.toUpperCase();
    if (upper.startsWith('AMO ') || upper.startsWith('AMO_')) return '';

    const compact = upper.replace(/[^A-Z0-9]/g, '');
    if (compact.includes('BANJARMASIN')) return 'Banjarmasin_Wh';
    if (compact.includes('BATULICIN')) return 'Batulicin_Wh';
    if (compact.includes('HULUSUNGAI')) return 'Hulu Sungai_Wh';
    return '';
  }

  function normalizeChannelWsGroup(chRaw, fallbackCh = '') {
    const inspect = (val) => {
      const clean = String(val || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!clean || clean === '-' || clean === 'ALL') return '';
      if (clean === 'WS' || clean.includes('WHOLESALER')) return 'WS';
      if (
        clean === 'NONWS' ||
        clean.includes('RETAIL') ||
        clean.includes('HORECA') ||
        clean === 'MT' ||
        clean === 'GT'
      ) {
        return 'NON WS';
      }
      return '';
    };

    const primary = inspect(chRaw);
    if (primary) return { group: primary, isUnreg: false };

    const secondary = inspect(fallbackCh);
    if (secondary) return { group: secondary, isUnreg: false };

    return { group: 'NON WS', isUnreg: true };
  }

  function formatProperAmo(amoRaw) {
    const raw = String(amoRaw || '').trim();
    if (!raw || raw === '-') return 'Banjarmasin';
    return toTitleCaseWords(raw);
  }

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
    if (!s) return { display: '-', iso: '', ym: '' };

    const gvizMatch = s.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)/i);
    if (gvizMatch) {
      const y = gvizMatch[1];
      const m = String(Number(gvizMatch[2]) + 1).padStart(2, '0');
      const d = String(Number(gvizMatch[3])).padStart(2, '0');
      return { display: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}`, ym: `${y}-${m}` };
    }

    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const y = isoMatch[1];
      const m = isoMatch[2].padStart(2, '0');
      const d = isoMatch[3].padStart(2, '0');
      return { display: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}`, ym: `${y}-${m}` };
    }

    const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (slashMatch) {
      const m = slashMatch[1].padStart(2, '0');
      const d = slashMatch[2].padStart(2, '0');
      const y = slashMatch[3];
      return { display: `${d}/${m}/${y}`, iso: `${y}-${m}-${d}`, ym: `${y}-${m}` };
    }

    return { display: s, iso: '', ym: '' };
  }

  function compareWhOrder(a, b) {
    const idxA = ALLOWED_WH_LIST.indexOf(a);
    const idxB = ALLOWED_WH_LIST.indexOf(b);
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  }

  // =========================================================================
  // 2. MUAT MAPPING DARI ORG SYSTEM + FALLBACK DARI SALES DETAIL VIEW JSON
  // =========================================================================
  async function ensureOrgWhMappingLoaded() {
    if (cmState.orgLoaded && Object.keys(cmState.orgByRegionMap).length > 0) return;

    const registerOrgEntry = (nikRaw, regRaw, whRaw, amoRaw, nameRaw = '', chRaw = '') => {
      let nik = String(nikRaw || '').trim();
      let reg = String(regRaw || '').trim().toUpperCase();
      const rawWhStr = String(whRaw || '').trim();
      const isKa = isExcludedKaWarehouse(rawWhStr);
      const whValid = isKa ? 'KA_Wh' : normalizeAllowedWh(rawWhStr);
      const amoProper = formatProperAmo(amoRaw);
      const empName = String(nameRaw || '').trim().toUpperCase();
      const chClean = String(chRaw || '').trim();

      if (nik && reg && !/^\d+$/.test(nik) && /^\d+$/.test(reg)) {
        const tmp = nik;
        nik = reg;
        reg = tmp.toUpperCase();
      }

      if (!whValid) return;

      const info = { wh: whValid, amo: amoProper, channel: chClean, isKa };
      if (reg && reg !== '-' && reg !== 'REGION') {
        cmState.orgByRegionMap[reg] = info;
      }
      if (nik && nik !== '-' && nik !== 'NIK') {
        cmState.orgByNikMap[nik] = info;
        if (/^\d+$/.test(nik)) {
          cmState.orgByNikMap[String(Number(nik))] = info;
        }
      }
      if (empName && empName !== '-' && !empName.includes('BACKUP') && !empName.includes('VACANT')) {
        cmState.orgByNameMap[empName] = info;
      }
    };

    try {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${ROUTING_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizUrl, { cache: 'no-store' });
      if (res.ok) {
        const txt = await res.text();
        const match = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (match) {
          const table = JSON.parse(match[1])?.table || {};
          const cols = (table.cols || []).map(c => String(c.label || '').trim().toUpperCase());
          const rows = table.rows || [];

          const idxAmo = cols.findIndex(h => h === 'AMO');
          const idxWh = cols.findIndex(h => h === 'WH' || h === 'WAREHOUSE');
          const idxReg = cols.findIndex(h => h === 'REGION' || h === 'REG');
          const idxNik = cols.findIndex(h => h === 'NIK' || h === 'NIK SR' || h === 'NIK_SR');
          const idxName = cols.findIndex(h => h === 'NAME SR' || h === 'NAME' || h === 'NAMA SR');
          const idxCh = cols.findIndex(h => h === 'CHANNEL' || h === 'CHANEL' || h === 'CH');

          const cAmo = idxAmo !== -1 ? idxAmo : 0;
          const cWh = idxWh !== -1 ? idxWh : 1;
          const cReg = idxReg !== -1 ? idxReg : 3;
          const cNik = idxNik !== -1 ? idxNik : 4;
          const cName = idxName !== -1 ? idxName : 5;
          const cCh = idxCh !== -1 ? idxCh : -1;

          rows.forEach(r => {
            const c = r.c || [];
            const val = (idx) => (idx >= 0 && c[idx]) ? String(c[idx].f ?? c[idx].v ?? '').trim() : '';
            registerOrgEntry(val(cNik), val(cReg), val(cWh), val(cAmo), val(cName), cCh >= 0 ? val(cCh) : '');
          });
        }
      }
    } catch (_) {}

    if (Object.keys(cmState.orgByRegionMap).length === 0) {
      try {
        const d1Res = await fetch('https://ktng.asia/api/org-structure');
        const d1Json = await d1Res.json();
        const list = Array.isArray(d1Json)
          ? d1Json
          : (d1Json?.users || d1Json?.rows || d1Json?.data || []);
        list.forEach(u => registerOrgEntry(u.nik, u.region, u.wh, u.amo, u.name_sr || u.name, u.channel || u.chanel));
      } catch (_) {}
    }

    if (Object.keys(cmState.orgByRegionMap).length === 0) {
      try {
        const apiUrl = (typeof state !== 'undefined' && state.customApiUrl)
          ? state.customApiUrl
          : FALLBACK_APPS_SCRIPT_URL;
        const gsRes = await fetch(`${apiUrl}?action=getOrgChart&_t=${Date.now()}`);
        const gsJson = await gsRes.json();
        const list = gsJson?.users || [];
        list.forEach(u => registerOrgEntry(u.nik, u.region, u.wh, u.amo, u.name, u.channel || u.chanel));
      } catch (_) {}
    }

    if (Object.keys(cmState.orgByRegionMap).length > 0 || Object.keys(cmState.orgByNikMap).length > 0) {
      cmState.orgLoaded = true;
    }
  }

  async function ensureSalesDetailFallbackLoaded() {
    if (cmState.salesFallbackLoaded) return;
    cmState.salesFallbackLoaded = true;

    try {
      let latestYm = '';
      for (const u of ['data/sales_manifest.json', './data/sales_manifest.json', '/qmaps/data/sales_manifest.json']) {
        try {
          const res = await fetch(`${u}?_t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const txt = await res.text();
            const matches = txt.match(/20\d{2}-(?:0[1-9]|1[0-2])/g);
            if (matches && matches.length > 0) {
              latestYm = Array.from(new Set(matches)).sort().pop();
              break;
            }
          }
        } catch (_) {}
      }

      if (!latestYm) {
        const now = new Date();
        latestYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      }

      for (const u of [`data/sales_${latestYm}.json`, `./data/sales_${latestYm}.json`, `/qmaps/data/sales_${latestYm}.json`]) {
        try {
          const res = await fetch(u);
          if (!res.ok) continue;
          const json = await res.json();
          const headers = Array.isArray(json.headers) ? json.headers : ['Ws. Name', 'CH', 'Region'];
          const rows = Array.isArray(json) ? json : (json.records || json.rows || json.data || []);
          const idxWh = headers.findIndex(h => /^(Ws\.?\s*Name|Wh|Warehouse)$/i.test(String(h).trim()));
          const idxCh = headers.findIndex(h => /^(CH|Channel)$/i.test(String(h).trim()));
          const idxReg = headers.findIndex(h => /^(Region|Reg)$/i.test(String(h).trim()));

          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            const rawWh = Array.isArray(r) ? r[idxWh] : (r['Ws. Name'] || r['Wh'] || '');
            const rawCh = Array.isArray(r) ? r[idxCh] : (r['CH'] || r['Channel'] || '');
            const rawReg = String(Array.isArray(r) ? r[idxReg] : (r['Region'] || r['Reg'] || '')).trim().toUpperCase();
            if (!rawReg || rawReg === '-') continue;

            const isKa = isExcludedKaWarehouse(rawWh);
            const whValid = isKa ? 'KA_Wh' : normalizeAllowedWh(rawWh);
            if (whValid && !cmState.salesFallbackByRegion[rawReg]) {
              cmState.salesFallbackByRegion[rawReg] = {
                wh: whValid,
                channel: String(rawCh || '').trim(),
                isKa
              };
            }
          }
          break;
        } catch (_) {}
      }
    } catch (_) {}
  }

  // =========================================================================
  // 3. INJECT WORKSPACE SECTION (SUMMARIZE MODAL + ADDITIONAL INQUIRY + LOCK)
  // =========================================================================
  function injectCmEcSection() {
    if (document.getElementById('tab-cmecreport')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const section = document.createElement('section');
    section.id = 'tab-cmecreport';
    section.className = 'hidden relative flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11.5px] font-extrabold text-[#2B547E]">📊 CM EC Report</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="cmEcInquiryBtn" onclick="runCmEcReportInquiry(false)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10.5px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="cmEcInquiryLabel">Inquiry</span>
          </button>
          <button type="button" id="cmEcSummarizeBtn" disabled onclick="openCmEcSummaryModal()"
            title="Klik Inquiry terlebih dahulu untuk mengaktifkan Summarize"
            class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed">
            <span>∑</span>
            <span>Summarize</span>
          </button>
          <button type="button" onclick="exportCmEcReportCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="if(!window.__CMEC_IS_BUSY__) { resetCmEcReportState(); switchTab('utama'); }"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box:
           Baris 1: AMO | Channel (WS / NON WS) | Start Date | Month
           Baris 2: WH (3 WH) | Region | End Date | Salesman -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-1.5 text-[10.5px] shrink-0">
        <!-- BARIS 1 -->
        <div class="flex items-center gap-1.5">
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">AMO</label>
          <select id="cmEcFilterAmo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800">
            <option value="ALL">ALL</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">Channel</label>
          <select id="cmEcFilterCh" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800">
            <option value="ALL">ALL</option>
            <option value="WS">WS</option>
            <option value="NON WS">NON WS</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">Start Date</label>
          <input type="date" id="cmEcFilterDateFrom" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800" />
        </div>
        <div class="flex items-center gap-1.5 relative" data-cmec-month-wrap>
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">Month</label>
          <div class="relative w-full min-w-0">
            <button type="button" id="cmEcMonthBtn" onclick="toggleCmEcMonthDropdown(event)"
              class="w-full px-2 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs text-left font-bold text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate">
              <span id="cmEcMonthLabel" class="truncate">Pilih Month...</span>
              <span class="text-[8px] text-slate-500 shrink-0">▾</span>
            </button>
            <div id="cmEcMonthPanel" onclick="event.stopPropagation()"
              class="hidden absolute left-0 mt-0.5 w-52 max-h-60 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10.5px]">
              <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 flex items-center justify-between gap-1 font-bold">
                <button type="button" onclick="selectAllCmEcMonths(true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
                <button type="button" onclick="selectAllCmEcMonths(false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear</button>
              </div>
              <div id="cmEcMonthList" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div>
            </div>
          </div>
        </div>

        <!-- BARIS 2 -->
        <div class="flex items-center gap-1.5">
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">WH</label>
          <select id="cmEcFilterWh" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800">
            <option value="ALL">ALL</option>
            <option value="Banjarmasin_Wh">Banjarmasin_Wh</option>
            <option value="Batulicin_Wh">Batulicin_Wh</option>
            <option value="Hulu Sungai_Wh">Hulu Sungai_Wh</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">Region</label>
          <select id="cmEcFilterReg" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800">
            <option value="ALL">ALL</option>
          </select>
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">End Date</label>
          <input type="date" id="cmEcFilterDateTo" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800" />
        </div>
        <div class="flex items-center gap-1.5">
          <label class="w-15 text-right font-semibold text-slate-700 shrink-0">Salesman</label>
          <input type="text" id="cmEcFilterEmp" onkeyup="if(event.key==='Enter') runCmEcReportInquiry(false)" placeholder="NIK / Nama..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
      </div>

      <!-- Header Bar CM EC Report + Additional Inquiry -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9.5px]">▶</span>
          <span>CM EC Report</span>
          <span id="cmEcShowingLabel" class="ml-1 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
          <span id="cmEcRenderProgressLabel" class="ml-1 font-semibold text-slate-500 text-[10px]"></span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-blue-700 hidden xl:inline">
            ※ Data is retrieved upto 100,000 rows. Click "Add Inquiry" if total count is more than 100,000 rows.
          </span>
          <button type="button" id="cmEcAddInquiryBtn" disabled onclick="runCmEcReportInquiry(true)"
            class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0">
            Additional Inquiry (+100,000)
          </button>
        </div>
      </div>

      <!-- Empty Prompt Placeholder Sebelum Periode Dipilih & Inquiry Diklik -->
      <div id="cmEcPeriodPromptBox" class="flex-1 min-h-[200px] bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-1.5 text-slate-500 p-6 text-center">
        <span class="text-[12.5px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</span>
        <span class="text-[11px] max-w-md">Silakan pilih minimal satu <b>Month</b> atau tentukan <b>Start Date / End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel ringkasan dan rincian call made.</span>
      </div>

      <!-- Frame Tabel Rincian (Teks Besar & Jelas, Muat Utuh di Layar) -->
      <div id="cmEcDetailSectionWrap" class="hidden relative w-full flex-1 min-h-[150px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="cmEcLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span id="cmEcLoadingText" class="text-[11.5px] font-extrabold text-[#2B547E]">Loading CM EC Report &amp; Syncing Org / Sales Detail...</span>
        </div>

        <div id="cmEcTableScrollWrap" onscroll="onCmEcProgressiveScroll()" class="w-full h-full overflow-x-auto lg:overflow-x-hidden overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[10px]">
            <thead id="cmEcTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="cmEcTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
          </table>
        </div>
      </div>

      <!-- Popup Modal Summarize CM EC -->
      <div id="cmEcSummaryModal" onclick="closeCmEcSummaryModal()"
        class="hidden fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()"
          class="w-full max-w-[1280px] max-h-[85vh] bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3 py-2 bg-[#1E3A5F] text-white flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 font-extrabold text-[11.5px]">
              <span>∑</span>
              <span>Summarize — CM EC by Warehouse & Channel</span>
            </div>
            <button type="button" onclick="closeCmEcSummaryModal()"
              class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center cursor-pointer">
              ✕
            </button>
          </div>
          <div class="p-2.5 overflow-auto bg-[#F8FAFC]">
            <div id="cmEcSummarySectionWrap" class="w-full bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
              <div class="w-full overflow-x-auto">
                <table class="w-full table-fixed border-collapse text-[10.5px]">
                  <thead class="bg-[#2B547E] text-white font-extrabold border-b border-slate-300 select-none">
                    <tr>
                      <th style="width:22%;" class="px-2 py-1 border-r border-slate-500 text-left">Summary Wh / Ch / Total Amo</th>
                      <th style="width:11%;" class="px-2 py-1 border-r border-slate-500 text-right">Outlet Tetap</th>
                      <th style="width:11%;" class="px-2 py-1 border-r border-slate-500 text-right">CM</th>
                      <th style="width:10%;" class="px-2 py-1 border-r border-slate-500 text-right">%CM</th>
                      <th style="width:11%;" class="px-2 py-1 border-r border-slate-500 text-right">EC</th>
                      <th style="width:10%;" class="px-2 py-1 border-r border-slate-500 text-right">%EC</th>
                      <th style="width:13%;" class="px-2 py-1 border-r border-slate-500 text-right">Vol Pack</th>
                      <th style="width:12%;" class="px-2 py-1 text-right">Dropsize</th>
                    </tr>
                  </thead>
                  <tbody id="cmEcSummaryTableBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Full-Page Click Blocker saat Inquiry / Additional Inquiry berjalan -->
      <div id="cmEcPageLockOverlay" class="hidden absolute inset-0 z-[100] bg-slate-900/10 cursor-wait"></div>
    `;
    mainEl.appendChild(section);

    const thead = document.getElementById('cmEcTableHead');
    if (thead) {
      thead.innerHTML = `<tr>${CM_EC_COLUMNS.map(col =>
        `<th style="width:${col.width};text-align:${col.align};" class="px-1 py-1 border-r border-slate-300 whitespace-normal break-words leading-tight text-[9.5px]">${col.label}</th>`
      ).join('')}</tr>`;
    }
  }

  // =========================================================================
  // 4. MULTI-SELECT MONTH DROPDOWN
  // =========================================================================
  window.toggleCmEcMonthDropdown = function (e) {
    if (cmState.isBusy) return;
    if (e) e.stopPropagation();
    const panel = document.getElementById('cmEcMonthPanel');
    if (!panel) return;
    const willOpen = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !willOpen);
    panel.classList.toggle('flex', willOpen);
    if (willOpen) renderCmEcMonthOptions();
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-cmec-month-wrap]')) {
      const panel = document.getElementById('cmEcMonthPanel');
      if (panel) {
        panel.classList.add('hidden');
        panel.classList.remove('flex');
      }
    }
  });

  function updateCmEcMonthButtonLabel() {
    const lbl = document.getElementById('cmEcMonthLabel');
    if (!lbl) return;
    const arr = Array.from(cmState.selectedMonths).sort();
    if (arr.length === 0) lbl.textContent = 'Pilih Month...';
    else if (arr.length === 1) lbl.textContent = arr[0];
    else lbl.textContent = `${arr.length} dipilih (${arr[0]}...)`;
  }

  window.toggleCmEcMonthOption = function (ym, checked) {
    if (cmState.isBusy) return;
    if (checked) cmState.selectedMonths.add(ym);
    else cmState.selectedMonths.delete(ym);
    updateCmEcMonthButtonLabel();
  };

  window.selectAllCmEcMonths = function (selectAll) {
    if (cmState.isBusy) return;
    cmState.selectedMonths.clear();
    if (selectAll) {
      cmState.monthOptions.forEach(m => cmState.selectedMonths.add(m));
    }
    updateCmEcMonthButtonLabel();
    renderCmEcMonthOptions();
  };

  function renderCmEcMonthOptions() {
    const listEl = document.getElementById('cmEcMonthList');
    if (!listEl) return;
    if (cmState.monthOptions.length === 0) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Memuat bulan...</div>`;
      return;
    }
    listEl.innerHTML = cmState.monthOptions.map(ym => {
      const checked = cmState.selectedMonths.has(ym) ? 'checked' : '';
      return `
        <label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none">
          <input type="checkbox" ${checked} onchange="toggleCmEcMonthOption('${ym}', this.checked)" class="rounded-xs accent-[#3A5F85]" />
          <span class="font-semibold text-slate-700">${ym}</span>
        </label>
      `;
    }).join('');
  }

  // =========================================================================
  // 5. RESOLVER BARIS (NIK -> REGION -> NAMA -> SALES DETAIL VIEW -> UNREG)
  // =========================================================================
  function resolveOrgAndChannelForRow(empId, regCode, empName, sheetAmoName, chHigh, chMid, chLow) {
    const nameKey = String(empName || '').trim().toUpperCase();
    const orgByNik = empId ? cmState.orgByNikMap[empId] : null;
    const orgByReg = regCode ? cmState.orgByRegionMap[regCode] : null;
    const orgByName = (nameKey && !nameKey.includes('BACKUP')) ? cmState.orgByNameMap[nameKey] : null;
    const salesFb = regCode ? cmState.salesFallbackByRegion[regCode] : null;

    const matchedOrg = orgByNik || orgByReg || orgByName || null;
    const isKa = Boolean((matchedOrg && matchedOrg.isKa) || (salesFb && salesFb.isKa));
    if (isKa) return { skipKa: true };

    let resolvedWh = '';
    let isUnregEntity = false;

    if (matchedOrg && ALLOWED_WH_LIST.includes(matchedOrg.wh)) {
      resolvedWh = matchedOrg.wh;
    } else if (salesFb && ALLOWED_WH_LIST.includes(salesFb.wh)) {
      resolvedWh = salesFb.wh;
      isUnregEntity = true;
    } else {
      resolvedWh = 'Unregistered';
      isUnregEntity = true;
    }

    const resolvedAmo = formatProperAmo((matchedOrg && matchedOrg.amo) ? matchedOrg.amo : sheetAmoName);
    const fallbackChSource = (matchedOrg && matchedOrg.channel) || (salesFb && salesFb.channel) || '';
    const chResolved = normalizeChannelWsGroup(chMid || chHigh || chLow, fallbackChSource);

    return {
      skipKa: false,
      wh: resolvedWh,
      amo: resolvedAmo,
      chGroup: chResolved.group,
      isUnregEntity,
      isUnregChannel: chResolved.isUnreg
    };
  }

  async function fetchCmEcFromGoogleSheet(forceRefresh = false) {
    await Promise.all([
      ensureOrgWhMappingLoaded(),
      ensureSalesDetailFallbackLoaded()
    ]);

    if (!forceRefresh && cmState.rawRecords.length > 0) {
      cmState.rawRecords.forEach(r => {
        const res = resolveOrgAndChannelForRow(
          r['Employee ID'], r['Region Code'], r['Employee Name'], r['Amo'],
          r['Channel(High)'], r['Channel(Mid)'], r['Channel(Low)']
        );
        if (!res.skipKa) {
          r['Wh'] = res.wh;
          r['Amo'] = res.amo;
          r['_chGroup'] = res.chGroup;
          r['_isUnregEntity'] = res.isUnregEntity;
          r['_isUnregChannel'] = res.isUnregChannel;
        }
      });
      populateCmEcFilters(cmState.rawRecords);
      return cmState.rawRecords;
    }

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
      const sheetAmoName = String(val(2) || '').trim();
      if (!rawDate && !sheetAmoName) continue;

      const dt = normalizeDateParts(rawDate);
      const regCode = String(val(3) || '').trim().toUpperCase();
      const empId = String(val(4) || '').trim();
      const empName = String(val(5) || '').trim();
      const chHigh = String(val(13) || '').trim();
      const chMid = String(val(14) || '').trim();
      const chLow = String(val(15) || '').trim();

      const resolved = resolveOrgAndChannelForRow(empId, regCode, empName, sheetAmoName, chHigh, chMid, chLow);
      if (resolved.skipKa) continue;

      const cmTot = parseNum(val(11));
      const ecTot = parseNum(val(12));
      const strikePct = cmTot > 0 ? Math.round((ecTot / cmTot) * 100) : 0;

      results.push({
        'Sales Date': dt.display,
        '_isoDate': dt.iso,
        '_ym': dt.ym,
        '_chGroup': resolved.chGroup,
        '_isUnregEntity': resolved.isUnregEntity,
        '_isUnregChannel': resolved.isUnregChannel,
        'Amo': resolved.amo,
        'Wh': resolved.wh,
        'Region Code': regCode || '-',
        'Employee ID': empId || '-',
        'Employee Name': empName || '-',
        'Tetap outlet': parseNum(val(6)),
        'CM(Tetap)(1)': parseNum(val(7)),
        'EC(Tetap)(2)': parseNum(val(8)),
        'CM(Dummy)(3)': parseNum(val(9)),
        'EC(Dummy)(4)': parseNum(val(10)),
        'CM Total (1+3)': cmTot,
        'EC Total (2+4)': ecTot,
        '_strikeRate': strikePct,
        'Channel(High)': chHigh,
        'Channel(Mid)': chMid,
        'Channel(Low)': chLow,
        'Sales Qty.': parseNum(val(16)),
        'Sales Price': parseNum(val(17))
      });
    }

    cmState.rawRecords = results;
    populateCmEcFilters(results);
    return results;
  }

  function populateCmEcFilters(rows) {
    const amoSet = new Set();
    const regSet = new Set();
    const ymSet = new Set();

    rows.forEach(r => {
      if (r['Amo'] && r['Amo'] !== '-') amoSet.add(r['Amo']);
      if (r['Region Code'] && r['Region Code'] !== '-') regSet.add(r['Region Code']);
      if (r._ym) ymSet.add(r._ym);
    });

    const fillSelect = (id, items) => {
      const el = document.getElementById(id);
      if (!el) return;
      const cur = el.value;
      el.innerHTML = `<option value="ALL">ALL</option>` +
        items.map(v => `<option value="${v}">${v}</option>`).join('');
      if (items.includes(cur)) el.value = cur;
    };

    fillSelect('cmEcFilterAmo', Array.from(amoSet).sort());
    fillSelect('cmEcFilterWh', ALLOWED_WH_LIST);
    fillSelect('cmEcFilterCh', ALLOWED_CH_LIST);
    fillSelect('cmEcFilterReg', Array.from(regSet).sort());

    cmState.monthOptions = Array.from(ymSet).sort().reverse();
    renderCmEcMonthOptions();
  }

  // =========================================================================
  // 6. TABEL SUMMARY PER WH -> CH (WS / NON WS) & TOTAL AMO -> CH (DI MODAL)
  // =========================================================================
  function finalizeSummaryMetricObj(item) {
    const pctCm = item.tetap > 0 ? (item.cm / item.tetap) * 100 : 0;
    const pctEc = item.cm > 0 ? (item.ec / item.cm) * 100 : 0;
    const dropsize = item.ec > 0 ? (item.volPack / item.ec) : 0;
    return { ...item, pctCm, pctEc, dropsize };
  }

  function buildAndRenderSummaryTable(rows) {
    const tbody = document.getElementById('cmEcSummaryTableBody');
    if (!tbody) return;

    if (!cmState.hasQueried || rows.length === 0) {
      tbody.innerHTML = '';
      cmState.summaryRows = [];
      setCmEcSummarizeButtonEnabled(false);
      return;
    }

    const activeChFilter = document.getElementById('cmEcFilterCh')?.value || 'ALL';
    const channelsToDisplay = activeChFilter === 'ALL' ? ALLOWED_CH_LIST : [activeChFilter];

    const whMap = {};
    const grand = {
      label: '★ TOTAL AMO',
      rowType: 'GRAND',
      tetap: 0,
      cm: 0,
      ec: 0,
      volPack: 0,
      byCh: {
        'WS': { tetap: 0, cm: 0, ec: 0, volPack: 0 },
        'NON WS': { tetap: 0, cm: 0, ec: 0, volPack: 0 }
      }
    };

    rows.forEach(r => {
      const whName = ALLOWED_WH_LIST.includes(r['Wh']) ? r['Wh'] : 'Unregistered';
      const chName = r._chGroup === 'WS' ? 'WS' : 'NON WS';

      if (!whMap[whName]) {
        whMap[whName] = {
          label: whName,
          rowType: 'WH',
          tetap: 0,
          cm: 0,
          ec: 0,
          volPack: 0,
          byCh: {
            'WS': { tetap: 0, cm: 0, ec: 0, volPack: 0 },
            'NON WS': { tetap: 0, cm: 0, ec: 0, volPack: 0 }
          }
        };
      }

      const tetap = Number(r['Tetap outlet']) || 0;
      const cm = Number(r['CM Total (1+3)']) || 0;
      const ec = Number(r['EC Total (2+4)']) || 0;
      const pack = Number(r['Sales Qty.']) || 0;

      whMap[whName].tetap += tetap;
      whMap[whName].cm += cm;
      whMap[whName].ec += ec;
      whMap[whName].volPack += pack;

      whMap[whName].byCh[chName].tetap += tetap;
      whMap[whName].byCh[chName].cm += cm;
      whMap[whName].byCh[chName].ec += ec;
      whMap[whName].byCh[chName].volPack += pack;

      grand.tetap += tetap;
      grand.cm += cm;
      grand.ec += ec;
      grand.volPack += pack;

      grand.byCh[chName].tetap += tetap;
      grand.byCh[chName].cm += cm;
      grand.byCh[chName].ec += ec;
      grand.byCh[chName].volPack += pack;
    });

    const whGroups = Object.values(whMap).sort((a, b) => compareWhOrder(a.label, b.label));
    const flattenedSummary = [];

    whGroups.forEach(w => {
      flattenedSummary.push(finalizeSummaryMetricObj(w));
      channelsToDisplay.forEach(ch => {
        const sub = w.byCh[ch];
        flattenedSummary.push(finalizeSummaryMetricObj({
          label: ch,
          csvLabel: `${w.label} - ${ch}`,
          rowType: 'WH_CH',
          chName: ch,
          tetap: sub.tetap,
          cm: sub.cm,
          ec: sub.ec,
          volPack: sub.volPack
        }));
      });
    });

    flattenedSummary.push(finalizeSummaryMetricObj(grand));
    channelsToDisplay.forEach(ch => {
      const sub = grand.byCh[ch];
      flattenedSummary.push(finalizeSummaryMetricObj({
        label: `Total ${ch}`,
        csvLabel: `TOTAL AMO - ${ch}`,
        rowType: 'GRAND_CH',
        chName: ch,
        tetap: sub.tetap,
        cm: sub.cm,
        ec: sub.ec,
        volPack: sub.volPack
      }));
    });

    cmState.summaryRows = flattenedSummary;

    tbody.innerHTML = flattenedSummary.map(s => {
      if (s.rowType === 'GRAND') {
        return `
          <tr class="bg-[#0F294A] text-white font-extrabold border-t-2 border-amber-400">
            <td class="px-2 py-0.5 border-r border-slate-600 text-left text-amber-300">${s.label}</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.tetap).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.cm).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right">${s.pctCm.toFixed(1).replace('.', ',')}%</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.ec).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right text-emerald-300">${s.pctEc.toFixed(1).replace('.', ',')}%</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.volPack).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 text-right font-mono">${s.dropsize.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          </tr>
        `;
      }

      if (s.rowType === 'GRAND_CH') {
        const chBadge = s.chName === 'WS'
          ? 'bg-sky-400/20 text-sky-200 border-sky-400/40'
          : 'bg-amber-400/20 text-amber-200 border-amber-400/40';
        return `
          <tr class="bg-[#163660] text-slate-100 font-semibold">
            <td class="pl-5 pr-2 py-0.5 border-r border-slate-600 text-left">
              <span class="px-1.5 py-0.2 rounded-xs border text-[9.5px] font-bold ${chBadge}">${s.label}</span>
            </td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.tetap).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.cm).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right">${s.pctCm.toFixed(1).replace('.', ',')}%</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.ec).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right text-emerald-300">${s.pctEc.toFixed(1).replace('.', ',')}%</td>
            <td class="px-2 py-0.5 border-r border-slate-600 text-right font-mono">${Math.round(s.volPack).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 text-right font-mono">${s.dropsize.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          </tr>
        `;
      }

      if (s.rowType === 'WH_CH') {
        const ecPctCls = s.pctEc >= 85 ? 'text-emerald-700' : (s.pctEc >= 65 ? 'text-amber-700' : 'text-rose-600');
        const chTagCls = s.chName === 'WS'
          ? 'bg-sky-50 text-sky-800 border-sky-300'
          : 'bg-slate-100 text-slate-700 border-slate-300';
        return `
          <tr class="bg-white hover:bg-blue-50/50 text-slate-700 font-semibold">
            <td class="pl-5 pr-2 py-0.5 border-r border-slate-300 text-left">
              <span class="px-1.5 py-0.2 rounded-xs border text-[9.5px] font-bold ${chTagCls}">${s.label}</span>
            </td>
            <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.tetap).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.cm).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-300 text-right">${s.pctCm.toFixed(1).replace('.', ',')}%</td>
            <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.ec).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 border-r border-slate-300 text-right ${ecPctCls}">${s.pctEc.toFixed(1).replace('.', ',')}%</td>
            <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.volPack).toLocaleString('id-ID')}</td>
            <td class="px-2 py-0.5 text-right font-mono">${s.dropsize.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          </tr>
        `;
      }

      const labelCls = s.label === 'Unregistered' ? 'text-rose-600' : 'text-[#1E3A5F]';
      const ecPctCls = s.pctEc >= 85 ? 'text-emerald-700' : (s.pctEc >= 65 ? 'text-amber-700' : 'text-rose-600');
      return `
        <tr class="bg-[#E6F0FA] hover:bg-sky-100/80 text-[#1E3A5F] font-extrabold border-t border-slate-300">
          <td class="px-2 py-0.5 border-r border-slate-300 text-left ${labelCls}">${s.label}</td>
          <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.tetap).toLocaleString('id-ID')}</td>
          <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.cm).toLocaleString('id-ID')}</td>
          <td class="px-2 py-0.5 border-r border-slate-300 text-right">${s.pctCm.toFixed(1).replace('.', ',')}%</td>
          <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.ec).toLocaleString('id-ID')}</td>
          <td class="px-2 py-0.5 border-r border-slate-300 text-right ${ecPctCls}">${s.pctEc.toFixed(1).replace('.', ',')}%</td>
          <td class="px-2 py-0.5 border-r border-slate-300 text-right font-mono">${Math.round(s.volPack).toLocaleString('id-ID')}</td>
          <td class="px-2 py-0.5 text-right font-mono">${s.dropsize.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
        </tr>
      `;
    }).join('');

    setCmEcSummarizeButtonEnabled(true);
  }

  // =========================================================================
  // 7. PROGRESSIVE LAZY-RENDER: 40 BARIS AWAL -> BERTAHAP SAAT SCROLL KE BAWAH
  // =========================================================================
  function formatCmCell(col, row) {
    const val = row[col.key];
    if (col.type === 'reg') {
      const regText = String(val || '-');
      if (row._isUnregEntity) {
        return `<span title="Region / NIK belum terdaftar di Org System" class="inline-flex items-center gap-0.5 font-bold text-amber-700">${regText}<span class="px-0.5 rounded-xs bg-amber-100 border border-amber-300 text-[8px] leading-none">!</span></span>`;
      }
      return regText;
    }
    if (col.type === 'pct') {
      const pct = Number(val) || 0;
      const cls = pct >= 85
        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
        : (pct >= 65 ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-rose-50 text-rose-700 border-rose-300');
      return `<span class="px-1 py-0.2 rounded-xs border font-bold text-[9px] ${cls}">${pct}%</span>`;
    }
    if (col.type === 'int') {
      return Math.round(Number(val) || 0).toLocaleString('id-ID');
    }
    return val !== undefined && val !== null && val !== '' ? String(val) : '-';
  }

  function buildSingleCmRowHtml(r, idx) {
    const bg = r._isUnregEntity ? 'bg-amber-50/40' : (idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white');
    const cells = CM_EC_COLUMNS.map(col => {
      const boldCls = col.bold ? 'font-bold text-slate-900' : '';
      const wrapCls = col.wrap ? 'whitespace-normal break-words leading-tight' : 'whitespace-nowrap';
      return `<td style="width:${col.width};text-align:${col.align};" class="px-1 py-0.5 border-r border-slate-200 ${wrapCls} ${boldCls}">${formatCmCell(col, r)}</td>`;
    }).join('');
    return `<tr class="${bg} hover:bg-blue-50/70">${cells}</tr>`;
  }

  function updateRenderProgressBadge() {
    const total = cmState.filteredRecords.length;
    const loaded = cmState.loadedCount;
    const shown = cmState.renderedCount;
    const showEl = document.getElementById('cmEcShowingLabel');
    const progEl = document.getElementById('cmEcRenderProgressLabel');

    if (showEl) {
      showEl.textContent = `(${loaded.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;
    }
    if (progEl) {
      if (!cmState.hasQueried || loaded === 0) {
        progEl.textContent = '';
      } else if (shown < loaded) {
        progEl.textContent = `• Tergambar ${shown.toLocaleString('id-ID')} dari ${loaded.toLocaleString('id-ID')} baris (scroll ke bawah untuk memuat lanjutan)`;
      } else {
        progEl.textContent = `• Seluruh ${loaded.toLocaleString('id-ID')} baris telah tergambar`;
      }
    }
  }

  function appendNextCmEcBatch(reset = false) {
    const tbody = document.getElementById('cmEcTableBody');
    if (!tbody) return;

    const totalLoaded = cmState.loadedCount;
    if (reset) {
      tbody.innerHTML = '';
      cmState.renderedCount = 0;
    }

    if (totalLoaded <= 0) {
      if (cmState.hasQueried) {
        tbody.innerHTML = `<tr><td colspan="${CM_EC_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data sesuai filter periode yang dipilih.</td></tr>`;
      }
      updateRenderProgressBadge();
      return;
    }

    if (cmState.renderedCount >= totalLoaded) {
      updateRenderProgressBadge();
      return;
    }

    const nextEnd = Math.min(totalLoaded, cmState.renderedCount + BATCH_RENDER_SIZE);
    let htmlChunk = '';
    for (let i = cmState.renderedCount; i < nextEnd; i++) {
      htmlChunk += buildSingleCmRowHtml(cmState.filteredRecords[i], i);
    }

    tbody.insertAdjacentHTML('beforeend', htmlChunk);
    cmState.renderedCount = nextEnd;
    updateRenderProgressBadge();
  }

  window.onCmEcProgressiveScroll = function () {
    if (cmState.isBusy) return;
    const wrap = document.getElementById('cmEcTableScrollWrap');
    if (!wrap || !cmState.hasQueried) return;
    if (cmState.renderedCount >= cmState.loadedCount) return;

    const nearBottom = wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 120;
    if (nearBottom) {
      appendNextCmEcBatch(false);
    }
  };

  function updateTableHeaderStatusAndRender(resetScrollTop = true, onDone = null) {
    syncCmEcAddInquiryBtnState();
    const wrap = document.getElementById('cmEcTableScrollWrap');
    if (resetScrollTop && wrap) {
      wrap.scrollTop = 0;
    }
    appendNextCmEcBatch(resetScrollTop);
    if (onDone) onDone();
  }

  // =========================================================================
  // 8. EKSEKUSI INQUIRY (WAJIB PILIH PERIODE + LOCK + SORT), EXPORT CSV & RESET
  // =========================================================================
  window.runCmEcReportInquiry = async function (appendMore = false) {
    if (cmState.isBusy) return;
    injectCmEcSection();

    const fFrom = (document.getElementById('cmEcFilterDateFrom')?.value || '').trim();
    const fTo = (document.getElementById('cmEcFilterDateTo')?.value || '').trim();

    if (cmState.selectedMonths.size === 0 && !fFrom && !fTo) {
      if (typeof showToast === 'function') {
        showToast('Pilih filter periode (Month atau Start/End Date) terlebih dahulu!', 'warning');
      }
      return;
    }

    window.closeCmEcSummaryModal();
    const monthPanel = document.getElementById('cmEcMonthPanel');
    if (monthPanel) {
      monthPanel.classList.add('hidden');
      monthPanel.classList.remove('flex');
    }

    const lbl = document.getElementById('cmEcInquiryLabel');
    const loadTxt = document.getElementById('cmEcLoadingText');

    document.getElementById('cmEcPeriodPromptBox')?.classList.add('hidden');
    const detailWrap = document.getElementById('cmEcDetailSectionWrap');
    if (detailWrap) {
      detailWrap.classList.remove('hidden');
      detailWrap.classList.add('flex');
    }

    showCmEcLoadingOverlay(true);
    if (lbl) lbl.textContent = 'Retrieving...';
    if (loadTxt) loadTxt.textContent = appendMore ? 'Loading Additional Rows...' : 'Loading CM EC Report & Syncing Org / Sales Detail...';

    await new Promise(r => requestAnimationFrame(r));

    try {
      if (appendMore) {
        const nextLoaded = Math.min(cmState.filteredRecords.length, cmState.loadedCount + cmState.pageSize);
        cmState.loadedCount = nextLoaded;
        await new Promise(r => requestAnimationFrame(r));
        updateTableHeaderStatusAndRender(false, () => {
          showCmEcLoadingOverlay(false);
        });
        return;
      }

      await fetchCmEcFromGoogleSheet(false);

      const fAmo = document.getElementById('cmEcFilterAmo')?.value || 'ALL';
      const fWh = document.getElementById('cmEcFilterWh')?.value || 'ALL';
      const fReg = document.getElementById('cmEcFilterReg')?.value || 'ALL';
      const fCh = document.getElementById('cmEcFilterCh')?.value || 'ALL';
      const fEmp = (document.getElementById('cmEcFilterEmp')?.value || '').trim().toUpperCase();

      cmState.filteredRecords = cmState.rawRecords.filter(r => {
        if (fAmo !== 'ALL' && r['Amo'] !== fAmo) return false;
        if (fWh !== 'ALL' && r['Wh'] !== fWh) return false;
        if (fReg !== 'ALL' && r['Region Code'] !== fReg) return false;
        if (fCh !== 'ALL' && r._chGroup !== fCh) return false;
        if (cmState.selectedMonths.size > 0 && !cmState.selectedMonths.has(r._ym)) return false;
        if (fFrom && r._isoDate && r._isoDate < fFrom) return false;
        if (fTo && r._isoDate && r._isoDate > fTo) return false;
        if (fEmp) {
          const blob = `${r['Employee ID']} ${r['Employee Name']}`.toUpperCase();
          if (!blob.includes(fEmp)) return false;
        }
        return true;
      });

      // Urutkan agar Sales Date terbaru selalu berada di baris paling atas
      cmState.filteredRecords.sort((a, b) => {
        const dA = a._isoDate || '';
        const dB = b._isoDate || '';
        if (dA === dB) return 0;
        if (!dA) return 1;
        if (!dB) return -1;
        return dB.localeCompare(dA);
      });

      cmState.hasQueried = true;
      cmState.loadedCount = Math.min(cmState.filteredRecords.length, cmState.pageSize);

      buildAndRenderSummaryTable(cmState.filteredRecords);

      updateTableHeaderStatusAndRender(true, () => {
        showCmEcLoadingOverlay(false);
      });
    } catch (err) {
      showCmEcLoadingOverlay(false);
      if (typeof showToast === 'function') {
        showToast('Gagal memuat CM EC Report: ' + err.message, 'error');
      }
    } finally {
      if (cmState.isBusy) showCmEcLoadingOverlay(false);
      if (lbl) lbl.textContent = 'Inquiry';
    }
  };

  window.resetCmEcReportState = function () {
    if (cmState.isBusy) return;
    cmState.filteredRecords = [];
    cmState.summaryRows = [];
    cmState.loadedCount = 0;
    cmState.renderedCount = 0;
    cmState.hasQueried = false;
    cmState.selectedMonths.clear();
    updateCmEcMonthButtonLabel();

    ['cmEcFilterAmo', 'cmEcFilterWh', 'cmEcFilterReg', 'cmEcFilterCh'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = 'ALL';
    });
    ['cmEcFilterDateFrom', 'cmEcFilterDateTo', 'cmEcFilterEmp'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    window.closeCmEcSummaryModal();
    setCmEcSummarizeButtonEnabled(false);
    syncCmEcAddInquiryBtnState();

    const detailWrap = document.getElementById('cmEcDetailSectionWrap');
    if (detailWrap) {
      detailWrap.classList.add('hidden');
      detailWrap.classList.remove('flex');
    }
    document.getElementById('cmEcPeriodPromptBox')?.classList.remove('hidden');

    updateRenderProgressBadge();
  };

  window.exportCmEcReportCsv = function () {
    if (cmState.isBusy) return;
    if (!cmState.hasQueried || !cmState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Pilih periode dan klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }

    const summaryHeader = ['Summary Wh / Ch / Total Amo', 'Outlet Tetap', 'CM', '%CM', 'EC', '%EC', 'Vol Pack', 'Dropsize'];
    const summaryLines = [
      summaryHeader.join(','),
      ...cmState.summaryRows.map(s => [
        `"${s.csvLabel || s.label}"`,
        Math.round(s.tetap),
        Math.round(s.cm),
        `"${s.pctCm.toFixed(1)}%"`,
        Math.round(s.ec),
        `"${s.pctEc.toFixed(1)}%"`,
        Math.round(s.volPack),
        s.dropsize.toFixed(1)
      ].join(',')),
      ''
    ];

    const detailHeaders = CM_EC_COLUMNS.map(c => c.label);
    const detailLines = [
      detailHeaders.join(','),
      ...cmState.filteredRecords.map(r =>
        CM_EC_COLUMNS.map(c => `"${String(c.type === 'pct' ? r._strikeRate + '%' : (r[c.key] ?? '')).replace(/"/g, '""')}"`).join(',')
      )
    ];

    const blob = new Blob(['\uFEFF' + [...summaryLines, ...detailLines].join('\n')], { type: 'text/csv;charset=utf-8;' });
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
    fetchCmEcFromGoogleSheet(false).catch(() => {});
  };
})();