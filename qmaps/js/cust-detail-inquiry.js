// =========================================================================
// QMAPS MODULE: CUST DETAIL INQUIRY (#tab-database) — STANDALONE 81 KOLOM
// =========================================================================
(function () {
  if (window.__QMAPS_CUST_INQUIRY_LOADED__) return;
  window.__QMAPS_CUST_INQUIRY_LOADED__ = true;

  // =========================================================================
  // HELPER GLOBAL 81 KOLOM CALLSHEET ASLI (DIPAKAI INQUIRY & ATTRIBUTE TABLE)
  // =========================================================================
  const EXACT_CALLSHEET_HEADERS = [
    'Id', 'Customer', 'Company', 'Amo', 'WH', 'CH', 'REG', 'Nama SR', 'Nik', 'WK',
    'Cycle', 'CODE', 'CAT CH', 'Address', 'PROV', 'KAB', 'KEC', 'KEL', 'Channel', 'Leader',
    'Latitude', 'Longitude', 'Latlong Wh', 'Latlong Reg', 'Latlong', 'Chn', 'Kpp Status', 'Package', 'Favorit', 'Linkage Wholesaler',
    'Phone', 'Virtual OTP', 'Salesman OTP', 'OTP Status', 'KTP', 'KTP ID', 'Profile', 'urlprofile', 'Latlong Update', 'Phone Validation',
    'Outlet Status', 'Temporary Program', 'Alocattion Program', 'MDM NUMBER', 'MDM', 'CM TGT', 'CM ACT', 'EC TGT', 'EC ACT', 'TSPM PACK',
    'PARTNER PACK', 'TOTAL PACK', 'TSPM', 'PARTNER', 'COUNT JUARA 3 SKU L2M', 'TGT VOL JUARA', 'ACT VOL JUARA', 'ECD 20', 'ESSE CHANGE 20', 'ESSE CHANGE JUICY 20',
    'ESSE DOUBLE POP 16', 'ECD PINEAPPLE 20', 'EDP LOLLY 16', 'JUARA 3SKU L2M STATUS', 'TSPM ACTIVE OUTLET', 'TGT SKU ACTIVE', 'ACT SKU ACTIVE', 'JUARA HISTORY L2M', 'BRAND AVAILABILITY', 'JUARA KLIK GREEN GRAPE 12',
    'JUARA KLIK BERRY 12', 'Reward Sakti Total', 'Reward Retail Sakti 1', 'Reward Retail Sakti 2', 'Qty Reward Retail Sakti 1', 'Qty Reward Sakti 2', 'tabledata', 'chartcontribute', 'Trigger_WA', 'OTP_Kirim',
    'OTP_Balasan'
  ];

  window.getActiveDbHeaders = function () {
    return EXACT_CALLSHEET_HEADERS;
  };

  window.getColIdxByName = function (headers, colName) {
    const target = String(colName || '').trim().toUpperCase();
    return (headers || []).findIndex(h => String(h || '').trim().toUpperCase() === target);
  };

  window.getDbCellValue = function (o, colName, cIdx) {
    const raw = Array.isArray(o.rawRow) ? o.rawRow : [];
    const key = String(colName || '').trim().toUpperCase();

    if (raw.length >= 81 && cIdx >= 0) {
      const val = raw[cIdx];
      return (val !== undefined && val !== null) ? String(val) : '';
    }

    if (cIdx === 0 || key === 'ID') {
      if (o.customer && String(o.customer).trim() !== '') return o.customer;
      if (o.id && (o.company || o.name)) return `[${o.id}] ${o.company || o.name}`;
      return o.id || '';
    }

    const rawIdx = cIdx - 1;
    if (rawIdx >= 0 && raw.length > 0) {
      const val = raw[rawIdx];
      return (val !== undefined && val !== null) ? String(val) : '';
    }

    if (key === 'CUSTOMER') return o.id || '';
    if (key === 'COMPANY') return o.company || o.name || '';
    if (key === 'AMO') return o.amo || '';
    if (key === 'WH') return o.wh || '';
    if (key === 'CH' || key === 'CHANNEL') return o.channel || o.category || '';
    if (key === 'REG' || key === 'REGION') return o.reg ? String(o.reg).trim().toUpperCase() : '';
    if (key === 'NAMA SR') return o.srName || '';
    if (key === 'NIK') return o.srNik || '';
    if (key === 'LATITUDE') return (o.lat !== null && o.lat !== undefined) ? o.lat : '';
    if (key === 'LONGITUDE') return (o.lng !== null && o.lng !== undefined) ? o.lng : '';
    if (key === 'KPP STATUS') return o.kppStatus || '';
    if (key === 'PHONE') return o.phone || '';
    if (key === 'OUTLET STATUS') return o.status || '';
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

    const entries = [...uniqueMap.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    sel.innerHTML = '<option value="ALL">ALL</option>' +
      entries.map(([key, label]) => `<option value="${key}">${label}</option>`).join('');

    if (entries.some(([key]) => key === currentVal)) sel.value = currentVal;
  };

  // =========================================================================
  // INJECT UI #tab-database
  // =========================================================================
  function injectCustDetailSection() {
    if (document.getElementById('tab-database')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    const sec = document.createElement('section');
    sec.id = 'tab-database';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">🗄️ Customer Detail Inquiry.</span>
        <div class="flex items-center gap-1.5">
          <button type="button" id="dbInquiryBtn" onclick="runCustomerDatabaseInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="dbInquiryLabel">Inquiry</span>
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
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">AMO</label><select id="dbFilterAmo" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">REG</label><select id="dbFilterRegion" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CUSTOMER</label><input type="text" id="dbFilterCustId" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" placeholder="Id / Customer..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700" /></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">KPP STATUS</label><select id="dbFilterKpp" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">WH</label><select id="dbFilterWh" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CHANNEL</label><select id="dbFilterChannel" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">COMPANY</label><input type="text" id="dbFilterName" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" placeholder="Nama Toko / Company..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700" /></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">OUTLET STATUS</label><select id="dbFilterStatus" onchange="filterCustomerDatabase(true)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700"><option value="ALL">ALL</option></select></div>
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
        <div id="dbLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Database...</span>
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
              <tr><td class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // LOGIKA CUSTOMER DETAIL INQUIRY (FULL 81 KOLOM + VIRTUAL SCROLL)
  // =========================================================================
  let dbFilteredRows = [];
  let dbHasQueried = false;
  const DB_BATCH_LIMIT = 5000;
  let dbVisibleLimit = DB_BATCH_LIMIT;
  const DB_ROW_HEIGHT = 23;

  function updateDbLoadingProgress(currentRows, totalRows, statusText = '') {
    const counterEl = document.getElementById('dbLoadingRowCounter');
    const pctEl = document.getElementById('dbLoadingPercentText');
    const barEl = document.getElementById('dbLoadingProgressBar');
    const labelEl = document.querySelector('#dbLoadingOverlay > span');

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
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    window.populateDbSelect('dbFilterAmo', allOutlets.map(o => o.amo));
    window.populateDbSelect('dbFilterWh', allOutlets.map(o => o.wh));
    window.populateDbSelect('dbFilterRegion', allOutlets.map(o => o.reg));
    window.populateDbSelect('dbFilterChannel', allOutlets.map(o => o.channel || o.category));
    window.populateDbSelect('dbFilterStatus', allOutlets.map(o => o.status));
    window.populateDbSelect('dbFilterKpp', allOutlets.map(o => o.kppStatus));
  };

  window.openCustomerDatabase = function () {
    injectCustDetailSection();
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-mymenu-viewer', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail'].forEach(id => {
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

    if (typeof populateFiltersFromLvl === 'function') populateFiltersFromLvl();
    window.refreshDbFilterDropdowns();

    const headers = window.getActiveDbHeaders();
    const tbl = document.getElementById('customerDatabaseTable');
    if (tbl) tbl.style.width = `${40 + (headers.length * 115)}px`;

    const thead = document.getElementById('customerDatabaseTableHead');
    if (thead) {
      thead.innerHTML = `
        <tr>
          <th style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-300 px-2 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">No</th>
          ${headers.map(h => `<th style="width:115px;min-width:115px;max-width:115px;" class="border-r border-slate-300 px-2.5 py-1.5 text-center truncate" title="${h}">${h}</th>`).join('')}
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
      tbody.innerHTML = `<tr><td colspan="${headers.length + 1}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data (maksimal 5.000 rows per tarikan)...</td></tr>`;
    }
  };

  window.runCustomerDatabaseInquiry = async function () {
    dbVisibleLimit = 0;
    setDbInquiryState(true);
    const estimatedTotal = Math.max(1, state.outlets.length || DB_BATCH_LIMIT);
    updateDbLoadingProgress(0, estimatedTotal, 'Menghubungi Server Cloudflare D1...');

    try {
      const hasValidRawRow = Array.isArray(state.outlets) && state.outlets.length > 0 && Array.isArray(state.outlets[0].rawRow);
      if (!hasValidRawRow && state.currentUser && typeof loadCallsheetCustomers === 'function') {
        await loadCallsheetCustomers(state.currentUser.region, false, true, (prog) => {
          const estRows = Math.round(estimatedTotal * (prog.ratio || 0));
          updateDbLoadingProgress(estRows, estimatedTotal, 'Mengunduh 81 Kolom dari Cloudflare D1...');
        });
      }

      window.refreshDbFilterDropdowns();
      dbHasQueried = true;
      dbVisibleLimit = DB_BATCH_LIMIT;
      window.filterCustomerDatabase(true);

      const totalCount = dbFilteredRows.length || 0;
      const targetBatch = Math.min(totalCount, DB_BATCH_LIMIT);

      if (targetBatch > 0) {
        dbVisibleLimit = 0;
        const STEP_CHUNK = 1000;
        while (dbVisibleLimit < targetBatch) {
          dbVisibleLimit = Math.min(targetBatch, dbVisibleLimit + STEP_CHUNK);
          window.renderCustomerDatabaseTable();
          updateDbAddInquiryButtonState();
          updateDbLoadingProgress(dbVisibleLimit, targetBatch, `Menyusun Tabel (${dbVisibleLimit.toLocaleString('id-ID')} rows)...`);
          await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
        }
      }

      updateDbLoadingProgress(targetBatch, Math.max(1, targetBatch), 'Selesai!');
      await new Promise(r => setTimeout(r, 120));

      if (typeof showToast === 'function') {
        if (totalCount > targetBatch) {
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

  window.filterCustomerDatabase = function (resetPage = false) {
    if (!dbHasQueried) return;
    if (resetPage) {
      dbVisibleLimit = DB_BATCH_LIMIT;
    }
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];

    const fAmo = (document.getElementById('dbFilterAmo')?.value || 'ALL').toUpperCase();
    const fWh = (document.getElementById('dbFilterWh')?.value || 'ALL').toUpperCase();
    const fReg = (document.getElementById('dbFilterRegion')?.value || 'ALL').toUpperCase();
    const fChn = (document.getElementById('dbFilterChannel')?.value || 'ALL').toUpperCase();
    const fId = (document.getElementById('dbFilterCustId')?.value || '').trim().toUpperCase();
    const fSt = (document.getElementById('dbFilterStatus')?.value || 'ALL').toUpperCase();
    const fName = (document.getElementById('dbFilterName')?.value || '').trim().toUpperCase();
    const fKpp = (document.getElementById('dbFilterKpp')?.value || 'ALL').toUpperCase();

    dbFilteredRows = allOutlets.filter(o => {
      const vAmo = String(o.amo || '').toUpperCase();
      const vWh = String(o.wh || '').toUpperCase();
      const vReg = String(o.reg || '').toUpperCase();
      const vChn = String(o.channel || o.category || '').toUpperCase();
      const vId = `${o.id || ''} ${o.customer || ''}`.toUpperCase();
      const vName = String(o.company || o.name || '').toUpperCase();
      const vSt = String(o.status || '').toUpperCase();
      const vKpp = String(o.kppStatus || '').toUpperCase();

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
        const val = window.getDbCellValue(o, headers[cIdx], cIdx);
        const bgClass = cIdx < 2 ? 'bg-[#E6F4EA] font-semibold text-slate-800' : '';
        cells += `<td style="width:115px;min-width:115px;max-width:115px;" class="border-r border-slate-200 px-2.5 py-0.5 truncate ${bgClass}" title="${val || '-'}">${val || '-'}</td>`;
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
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;

    const headers = window.getActiveDbHeaders();
    const sheetData = [
      ['No', ...headers],
      ...dbFilteredRows.map((o, i) => [i + 1, ...headers.map((h, cIdx) => window.getDbCellValue(o, h, cIdx))])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customer_Database');
    XLSX.writeFile(wb, `Customer_Database_Full_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
