// =========================================================================
// QMAPS MODULE: CUST DETAIL INQUIRY (#tab-database) — STANDALONE qmaps-server (34 KOLOM)
// File: qmaps/js/cust-detail-inquiry.js
// =========================================================================
(function () {
  if (window.__QMAPS_CUST_INQUIRY_LOADED__) return;
  window.__QMAPS_CUST_INQUIRY_LOADED__ = true;

  const API_URL = '/api/cust_detail';
  const SYNC_URL = '/api/sync/cust_detail';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';

  // 34 Kolom persis sesuai file Cust_Detail.xlsx (A s/d AH)
  const CUST_DETAIL_HEADERS = [
    'Amo', 'Ws. Name', 'Region', 'City', 'MD Region', 'MD Area',
    'Customer', 'Company', 'Repre.', 'MDM BP No.', 'Address', 'Phone',
    'Ch', 'Cycle', 'Kpp Status', 'Package', 'Prov', 'Kab',
    'Kec', 'Kel', 'Latlong', 'Leader Name', 'SR Nik', 'SR Name',
    'RTW', 'Profile', 'Virtual OTP', 'Salesman OTP', 'OTP Status',
    'Ktp', 'Nik Ktp', 'Trigger_WA', 'OTP_Kirim', 'OTP_Balasan'
  ];

  // Pemetaan header -> key objek JSON dari qmaps-server
  const HEADER_TO_KEY = {
    'Amo': 'amo',
    'Ws. Name': 'ws_name',
    'Region': 'region',
    'City': 'city',
    'MD Region': 'md_region',
    'MD Area': 'md_area',
    'Customer': 'customer',
    'Company': 'company',
    'Repre.': 'repre',
    'MDM BP No.': 'mdm_bp_no',
    'Address': 'address',
    'Phone': 'phone',
    'Ch': 'ch',
    'Cycle': 'cycle',
    'Kpp Status': 'kpp_status',
    'Package': 'package',
    'Prov': 'prov',
    'Kab': 'kab',
    'Kec': 'kec',
    'Kel': 'kel',
    'Latlong': 'latlong',
    'Leader Name': 'leader_name',
    'SR Nik': 'sr_nik',
    'SR Name': 'sr_name',
    'RTW': 'rtw',
    'Profile': 'profile',
    'Virtual OTP': 'virtual_otp',
    'Salesman OTP': 'salesman_otp',
    'OTP Status': 'otp_status',
    'Ktp': 'ktp',
    'Nik Ktp': 'nik_ktp',
    'Trigger_WA': 'trigger_wa',
    'OTP_Kirim': 'otp_kirim',
    'OTP_Balasan': 'otp_balasan'
  };

  let dbAllRows = [];
  let dbFilteredRows = [];
  let dbHasQueried = false;
  const DB_BATCH_LIMIT = 5000;
  let dbVisibleLimit = DB_BATCH_LIMIT;
  const DB_ROW_HEIGHT = 23;

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normHeader(h) {
    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function getColWidth(colName) {
    const k = normHeader(colName);
    if (k === 'ADDRESS') return 210;
    if (k === 'LATLONG') return 145;
    if (k === 'COMPANY' || k === 'RTW') return 150;
    if (k === 'PROFILE' || k === 'KTP') return 120;
    if (k === 'WSNAME' || k === 'LEADERNAME' || k === 'SRNAME' || k === 'REPRE') return 125;
    if (k === 'PROV' || k === 'KAB' || k === 'KEC' || k === 'KEL') return 110;
    if (k === 'CYCLE' || k === 'PHONE' || k === 'NIKKTP') return 105;
    if (k === 'REGION' || k === 'CITY' || k === 'MDREGION' || k === 'MDAREA' || k === 'CH') return 72;
    return 98;
  }

  // =========================================================================
  // HELPER GLOBAL (KOMPATIBILITAS DENGAN MODUL LAIN)
  // =========================================================================
  window.getActiveDbHeaders = function () {
    return CUST_DETAIL_HEADERS;
  };

  window.getColIdxByName = function (headers, colName) {
    const target = String(colName || '').trim().toUpperCase();
    return (headers || []).findIndex(h => String(h || '').trim().toUpperCase() === target);
  };

  window.getDbCellValue = function (o, colName, cIdx) {
    if (!o || typeof o !== 'object') return '';
    const mappedKey = HEADER_TO_KEY[colName];
    if (mappedKey && o[mappedKey] !== undefined && o[mappedKey] !== null) {
      return String(o[mappedKey]);
    }
    if (o[colName] !== undefined && o[colName] !== null) {
      return String(o[colName]);
    }
    const raw = Array.isArray(o.rawRow) ? o.rawRow : [];
    if (cIdx >= 0 && raw[cIdx] !== undefined && raw[cIdx] !== null) {
      return String(raw[cIdx]);
    }
    return '';
  };

  window.populateDbSelect = function (selectId, values) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const currentVal = (sel.value || 'ALL').toUpperCase();
    const isUpper = /REGION/i.test(selectId);

    const uniqueMap = new Map();
    (values || []).forEach(v => {
      const clean = String(v || '').trim();
      if (!clean || clean === '-' || clean === '0') return;
      const key = clean.toUpperCase();
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, isUpper ? key : clean);
      }
    });

    const entries = [...uniqueMap.entries()].sort((a, b) => a[1].localeCompare(b[1], 'id', { sensitivity: 'base' }));
    sel.innerHTML = '<option value="ALL">ALL</option>' +
      entries.map(([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`).join('');

    if (entries.some(([key]) => key === currentVal)) sel.value = currentVal;
  };

  // =========================================================================
  // INJECT UI #tab-database
  // =========================================================================
  function injectCustDetailSection() {
    if (document.getElementById('tab-database')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const sec = document.createElement('section');
    sec.id = 'tab-database';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">🗄️ Customer Detail Inquiry (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" id="dbInquiryBtn" onclick="runCustomerDatabaseInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="dbInquiryLabel">Inquiry</span>
          </button>
          <input type="file" id="dbUploadExcelInput" accept=".xlsx,.xls,.csv" class="hidden" onchange="handleCustDetailExcelUpload(this)" />
          <button type="button" onclick="document.getElementById('dbUploadExcelInput').click()"
            class="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Upload Excel
          </button>
          <button type="button" onclick="exportCustomerDatabaseCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-1.5 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">AMO</label><select id="dbFilterAmo" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">REGION</label><select id="dbFilterRegion" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CUSTOMER</label><input type="text" id="dbFilterCustId" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" placeholder="Customer / MDM BP..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700" /></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">KPP STATUS</label><select id="dbFilterKpp" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>

        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">WS. NAME</label><select id="dbFilterWh" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CH</label><select id="dbFilterChannel" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">COMPANY</label><input type="text" id="dbFilterName" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" placeholder="Nama Toko / Company..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700" /></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">OTP STATUS</label><select id="dbFilterStatus" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Sales Customer MNT.</span>
          <span id="dbShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 5,000 rows. Click "Add Inquiry" if total count is more than 5,000 rows.</span>
          <button type="button" id="dbAddInquiryBtn" disabled onclick="loadMoreCustomerDatabase()" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">Additional Inquiry</button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dbLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span id="dbLoadingText" class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Database...</span>
          <div class="w-56 space-y-1 text-center">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="dbLoadingRowCounter" class="text-slate-700">0 / 0 rows</span>
              <span id="dbLoadingPercentText" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="dbLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div>
            </div>
          </div>
        </div>
        <div id="dbScrollContainer" onscroll="if(typeof renderCustomerDatabaseTable==='function') renderCustomerDatabaseTable()" class="w-full h-full overflow-x-scroll overflow-y-scroll">
          <table id="customerDatabaseTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="customerDatabaseTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="customerDatabaseTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr><td class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data dari <b>qmaps-server</b>...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // PROGRESS BAR & STATE
  // =========================================================================
  function updateDbLoadingProgress(currentRows, totalRows, statusText = '') {
    const counterEl = document.getElementById('dbLoadingRowCounter');
    const pctEl = document.getElementById('dbLoadingPercentText');
    const barEl = document.getElementById('dbLoadingProgressBar');
    const labelEl = document.getElementById('dbLoadingText');

    const safeTotal = Math.max(1, Number(totalRows) || DB_BATCH_LIMIT);
    const safeCurrent = Math.min(safeTotal, Math.max(0, Number(currentRows) || 0));
    const pct = Math.min(100, Math.max(0, Math.round((safeCurrent / safeTotal) * 100)));

    if (labelEl && statusText) labelEl.textContent = statusText;
    if (counterEl) counterEl.textContent = `${safeCurrent.toLocaleString('id-ID')} / ${safeTotal.toLocaleString('id-ID')} rows`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  }

  function setDbInquiryState(isSearching) {
    const btn = document.getElementById('dbInquiryBtn');
    const addBtn = document.getElementById('dbAddInquiryBtn');
    const label = document.getElementById('dbInquiryLabel');
    const overlay = document.getElementById('dbLoadingOverlay');

    if (btn) {
      btn.disabled = isSearching;
      btn.classList.toggle('bg-[#DC2626]', isSearching);
      btn.classList.toggle('text-[#FACC15]', isSearching);
      btn.classList.toggle('border-red-800', isSearching);
      btn.classList.toggle('bg-[#4A5568]', !isSearching);
      btn.classList.toggle('hover:bg-slate-700', !isSearching);
      btn.classList.toggle('text-white', !isSearching);
      btn.classList.toggle('border-slate-500', !isSearching);
    }
    if (addBtn && isSearching) addBtn.disabled = true;
    if (label) {
      label.classList.toggle('text-[#FACC15]', isSearching);
      label.classList.toggle('text-white', !isSearching);
    }
    if (overlay) {
      overlay.classList.toggle('hidden', !isSearching);
      overlay.classList.toggle('flex', isSearching);
    }
  }

  function updateDbAddInquiryButtonState() {
    const total = dbFilteredRows.length;
    const loaded = Math.min(total, dbVisibleLimit);
    const showingEl = document.getElementById('dbShowingLabel');
    const addBtn = document.getElementById('dbAddInquiryBtn');

    if (showingEl) {
      showingEl.textContent = `(${loaded.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;
    }
    if (!addBtn) return;

    if (loaded < total) {
      const nextBatch = Math.min(DB_BATCH_LIMIT, total - loaded);
      addBtn.disabled = false;
      addBtn.textContent = `Additional Inquiry (+${nextBatch.toLocaleString('id-ID')})`;
      addBtn.className = 'px-2.5 py-0.5 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-600 text-[10px] font-bold rounded-xs cursor-pointer transition-colors shrink-0 shadow-2xs';
    } else {
      addBtn.disabled = true;
      addBtn.textContent = 'Additional Inquiry';
      addBtn.className = 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }
  }

  window.loadMoreCustomerDatabase = async function () {
    const total = dbFilteredRows.length;
    if (dbVisibleLimit >= total) return;

    const prevLoaded = dbVisibleLimit;
    const targetLimit = Math.min(total, dbVisibleLimit + DB_BATCH_LIMIT);
    const STEP_CHUNK = 1000;

    setDbInquiryState(true);
    updateDbLoadingProgress(prevLoaded, targetLimit, 'Memuat Baris Tambahan...');

    try {
      while (dbVisibleLimit < targetLimit) {
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 35)));
        dbVisibleLimit = Math.min(targetLimit, dbVisibleLimit + STEP_CHUNK);
        window.renderCustomerDatabaseTable();
        updateDbAddInquiryButtonState();
        updateDbLoadingProgress(dbVisibleLimit, targetLimit, `Menampilkan ${dbVisibleLimit.toLocaleString('id-ID')} rows...`);
      }
      updateDbLoadingProgress(dbVisibleLimit, targetLimit, 'Selesai!');
      await new Promise(r => setTimeout(r, 120));
      if (typeof showToast === 'function') {
        showToast(`Menampilkan ${dbVisibleLimit.toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')} baris (+${(dbVisibleLimit - prevLoaded).toLocaleString('id-ID')} rows).`, 'info');
      }
    } finally {
      setDbInquiryState(false);
    }
  };

  window.refreshDbFilterDropdowns = function () {
    window.populateDbSelect('dbFilterAmo', dbAllRows.map(o => o.amo));
    window.populateDbSelect('dbFilterWh', dbAllRows.map(o => o.ws_name));
    window.populateDbSelect('dbFilterRegion', dbAllRows.map(o => o.region));
    window.populateDbSelect('dbFilterChannel', dbAllRows.map(o => o.ch));
    window.populateDbSelect('dbFilterStatus', dbAllRows.map(o => o.otp_status));
    window.populateDbSelect('dbFilterKpp', dbAllRows.map(o => o.kpp_status));
  };

  window.openCustomerDatabase = function () {
    injectCustDetailSection();
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-mymenu-viewer', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail', 'tab-product-mnt'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const dbSection = document.getElementById('tab-database');
    if (dbSection) { dbSection.classList.remove('hidden'); dbSection.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SMSAA002M1] Customers Information MNT. > Customer Detail Inquiry.';

    const headers = window.getActiveDbHeaders();
    const totalWidth = 40 + headers.reduce((sum, h) => sum + getColWidth(h), 0);
    const tbl = document.getElementById('customerDatabaseTable');
    if (tbl) tbl.style.width = `${totalWidth}px`;

    const thead = document.getElementById('customerDatabaseTableHead');
    if (thead) {
      thead.innerHTML = `
        <tr>
          <th style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-300 px-2 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">No</th>
          ${headers.map(h => {
            const w = getColWidth(h);
            return `<th style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-300 px-2 py-1.5 text-center whitespace-normal break-words leading-tight align-middle" title="${esc(h)}">${esc(h)}</th>`;
          }).join('')}
        </tr>
      `;
    }

    dbHasQueried = false;
    dbFilteredRows = [];
    dbVisibleLimit = DB_BATCH_LIMIT;
    setDbInquiryState(false);
    updateDbAddInquiryButtonState();

    const tbody = document.getElementById('customerDatabaseTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${headers.length + 1}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data dari <b>qmaps-server</b> (atau <b>Upload Excel</b> untuk mengunggah Cust_Detail.xlsx)...</td></tr>`;
    }
  };

  // =========================================================================
  // INQUIRY LANGSUNG KE qmaps-server (/api/cust_detail)
  // =========================================================================
  window.runCustomerDatabaseInquiry = async function () {
    setDbInquiryState(true);
    updateDbLoadingProgress(0, DB_BATCH_LIMIT, 'Menghubungi qmaps-server...');

    try {
      const resp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      if (!json || json.success === false) {
        throw new Error(json?.message || json?.error || 'Gagal memuat data.');
      }

      dbAllRows = Array.isArray(json.rows) ? json.rows : [];
      window.refreshDbFilterDropdowns();

      dbHasQueried = true;
      dbVisibleLimit = DB_BATCH_LIMIT;
      window.filterCustomerDatabase(true);

      const totalCount = dbFilteredRows.length;
      const targetBatch = Math.min(totalCount, DB_BATCH_LIMIT);
      updateDbLoadingProgress(targetBatch, Math.max(1, targetBatch), 'Selesai!');
      await new Promise(r => setTimeout(r, 120));

      if (typeof showToast === 'function') {
        if (totalCount === 0) {
          showToast('Data cust_detail di qmaps-server masih kosong. Klik "Upload Excel" untuk mengunggah Cust_Detail.xlsx.', 'info');
        } else if (totalCount > targetBatch) {
          showToast(`Menampilkan ${targetBatch.toLocaleString('id-ID')} dari ${totalCount.toLocaleString('id-ID')} baris. Klik "Additional Inquiry" untuk menarik 5.000 baris berikutnya.`, 'info');
        } else {
          showToast(`Total ${totalCount.toLocaleString('id-ID')} baris customer berhasil ditampilkan.`, 'success');
        }
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Customer Detail Inquiry: ' + err.message, 'error');
    } finally {
      setDbInquiryState(false);
    }
  };

  // =========================================================================
  // UPLOAD EXCEL (Cust_Detail.xlsx) LANGSUNG KE qmaps-server (/api/sync/cust_detail)
  // =========================================================================
  async function ensureXlsxLoaded() {
    if (typeof XLSX !== 'undefined') return true;
    if (typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    return typeof XLSX !== 'undefined';
  }

  window.handleCustDetailExcelUpload = async function (inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    inputEl.value = '';

    setDbInquiryState(true);
    updateDbLoadingProgress(0, 100, `Membaca file ${file.name}...`);

    try {
      const okXlsx = await ensureXlsxLoaded();
      if (!okXlsx) throw new Error('Library SheetJS (XLSX) belum tersedia.');

      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });

      if (!rawRows.length) {
        throw new Error('File Excel kosong atau tidak memiliki baris data.');
      }

      const CHUNK_SIZE = 500;
      const total = rawRows.length;
      let sent = 0;

      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = rawRows.slice(i, i + CHUNK_SIZE);
        const resp = await fetch(SYNC_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SYNC_TOKEN}`
          },
          body: JSON.stringify({
            replace_all: i === 0,
            rows: chunk
          })
        });
        const res = await resp.json().catch(() => ({}));
        if (!resp.ok || res.success === false) {
          throw new Error(res.message || res.error || `HTTP ${resp.status}`);
        }
        sent += chunk.length;
        updateDbLoadingProgress(sent, total, `Mengunggah ke qmaps-server (${sent.toLocaleString('id-ID')}/${total.toLocaleString('id-ID')})...`);
      }

      if (typeof showToast === 'function') {
        showToast(`Berhasil mengunggah ${sent.toLocaleString('id-ID')} baris dari ${file.name} ke qmaps-server!`, 'success');
      }
      await window.runCustomerDatabaseInquiry();
    } catch (err) {
      console.error('[CUST DETAIL UPLOAD]', err);
      if (typeof showToast === 'function') showToast('Gagal upload Excel: ' + err.message, 'error');
    } finally {
      setDbInquiryState(false);
    }
  };

  // =========================================================================
  // FILTER & VIRTUAL SCROLL RENDER
  // =========================================================================
  window.filterCustomerDatabase = function (resetPage = false) {
    if (!dbHasQueried) return;
    if (resetPage) dbVisibleLimit = DB_BATCH_LIMIT;

    const fAmo = (document.getElementById('dbFilterAmo')?.value || 'ALL').toUpperCase();
    const fWh = (document.getElementById('dbFilterWh')?.value || 'ALL').toUpperCase();
    const fReg = (document.getElementById('dbFilterRegion')?.value || 'ALL').toUpperCase();
    const fChn = (document.getElementById('dbFilterChannel')?.value || 'ALL').toUpperCase();
    const fId = (document.getElementById('dbFilterCustId')?.value || '').trim().toUpperCase();
    const fSt = (document.getElementById('dbFilterStatus')?.value || 'ALL').toUpperCase();
    const fName = (document.getElementById('dbFilterName')?.value || '').trim().toUpperCase();
    const fKpp = (document.getElementById('dbFilterKpp')?.value || 'ALL').toUpperCase();

    dbFilteredRows = dbAllRows.filter(o => {
      const vAmo = String(o.amo || '').toUpperCase();
      const vWh = String(o.ws_name || '').toUpperCase();
      const vReg = String(o.region || '').toUpperCase();
      const vChn = String(o.ch || '').toUpperCase();
      const vId = `${o.customer || ''} ${o.mdm_bp_no || ''}`.toUpperCase();
      const vName = String(o.company || '').toUpperCase();
      const vSt = String(o.otp_status || '').toUpperCase();
      const vKpp = String(o.kpp_status || '').toUpperCase();

      if (fAmo !== 'ALL' && vAmo !== fAmo) return false;
      if (fWh !== 'ALL' && vWh !== fWh) return false;
      if (fReg !== 'ALL' && vReg !== fReg) return false;
      if (fChn !== 'ALL' && vChn !== fChn) return false;
      if (fId && !vId.includes(fId)) return false;
      if (fName && !vName.includes(fName)) return false;
      if (fSt !== 'ALL' && vSt !== fSt) return false;
      if (fKpp !== 'ALL' && vKpp !== fKpp) return false;
      return true;
    });

    if (resetPage) {
      const sb = document.getElementById('dbScrollContainer');
      if (sb) sb.scrollTop = 0;
    }

    updateDbAddInquiryButtonState();
    window.renderCustomerDatabaseTable();
  };

  window.renderCustomerDatabaseTable = function () {
    const tbody = document.getElementById('customerDatabaseTableBody');
    const scrollBox = document.getElementById('dbScrollContainer');
    if (!tbody) return;

    const headers = window.getActiveDbHeaders();
    const colCount = headers.length + 1;
    const pageItems = dbFilteredRows.slice(0, dbVisibleLimit);
    const total = pageItems.length;

    updateDbAddInquiryButtonState();

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="${colCount}" class="py-8 text-center text-slate-400">Tidak ada data customer yang cocok dengan filter.</td></tr>`;
      return;
    }

    const scrollTop = scrollBox ? scrollBox.scrollTop : 0;
    const viewHeight = scrollBox ? (scrollBox.clientHeight || 440) : 440;
    const buffer = 10;

    const firstVisible = Math.max(0, Math.floor(scrollTop / DB_ROW_HEIGHT) - buffer);
    const visibleCount = Math.ceil(viewHeight / DB_ROW_HEIGHT) + (buffer * 2);
    const lastVisible = Math.min(total, firstVisible + visibleCount);

    const topPad = firstVisible * DB_ROW_HEIGHT;
    const bottomPad = Math.max(0, (total - lastVisible) * DB_ROW_HEIGHT);

    let html = '';
    if (topPad > 0) html += `<tr style="height:${topPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;

    for (let i = firstVisible; i < lastVisible; i++) {
      const o = pageItems[i];
      let cells = '';
      for (let cIdx = 0; cIdx < headers.length; cIdx++) {
        const h = headers[cIdx];
        const w = getColWidth(h);
        const val = window.getDbCellValue(o, h, cIdx);
        const isUrl = /^https?:\/\//i.test(val.trim());
        const content = isUrl
          ? `<a href="${esc(val.trim())}" target="_blank" rel="noopener noreferrer" class="text-blue-600 underline">Lihat</a>`
          : esc(val || '-');
        cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-2 py-0.5 truncate" title="${esc(val || '-')}">${content}</td>`;
      }
      html += `
        <tr style="height:${DB_ROW_HEIGHT}px;" class="hover:bg-[#EBF4FF]">
          <td style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-200 px-2 py-0.5 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600">${i + 1}</td>
          ${cells}
        </tr>
      `;
    }

    if (bottomPad > 0) html += `<tr style="height:${bottomPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;
    tbody.innerHTML = html;
  };

  // =========================================================================
  // EXPORT EXCEL
  // =========================================================================
  window.exportCustomerDatabaseCsv = async function () {
    if (!dbFilteredRows || !dbFilteredRows.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
      return;
    }
    const countEl = document.getElementById('dbExcelConfirmCount');
    if (countEl) {
      countEl.textContent = `Total data yang akan di-download: ${dbFilteredRows.length} entries`;
      document.getElementById('dbExcelConfirmModal')?.classList.remove('hidden');
      return;
    }
    await window.confirmDbExcelDownload();
  };

  window.closeDbExcelConfirm = function () {
    document.getElementById('dbExcelConfirmModal')?.classList.add('hidden');
  };

  window.confirmDbExcelDownload = async function () {
    window.closeDbExcelConfirm();
    if (!dbFilteredRows.length) return;
    const okXlsx = await ensureXlsxLoaded();
    if (!okXlsx) return;

    const headers = window.getActiveDbHeaders();
    const sheetData = [
      ['No', ...headers],
      ...dbFilteredRows.map((o, i) => [i + 1, ...headers.map((h, cIdx) => window.getDbCellValue(o, h, cIdx))])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cust_Detail');
    XLSX.writeFile(wb, `Cust_Detail_${new Date().toISOString().slice(0, 10)}.xlsx`);
    if (typeof showToast === 'function') {
      showToast(`File Excel (${dbFilteredRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
    }
  };

  window.isDbTabActiveAndQueried = function () {
    const dbTab = document.getElementById('tab-database');
    return Boolean(dbTab && !dbTab.classList.contains('hidden') && dbHasQueried);
  };

  window.mountCustDetailInquiryView = async function () {
    injectCustDetailSection();
    window.openCustomerDatabase();
  };
})();