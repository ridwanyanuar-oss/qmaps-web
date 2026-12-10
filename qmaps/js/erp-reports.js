(function() {
  if (window.__QMAPS_ERP_REPORTS_LOADED__) return;
  window.__QMAPS_ERP_REPORTS_LOADED__ = true;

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
    'JUARA KLIK BERRY 12', 'Reward Sakti Total', 'Reward Retail Sakti 1', 'Reward Retail Sakti 2', 'Qty Reward Retail Sakti 1', 'Qty Reward Retail Sakti 2', 'tabledata', 'chartcontribute', 'Trigger_WA', 'OTP_Kirim',
    'OTP_Balasan'
  ];

  window.getActiveDbHeaders = function() {
    return EXACT_CALLSHEET_HEADERS;
  };

  window.getColIdxByName = function(headers, colName) {
    const target = String(colName || '').trim().toUpperCase();
    return (headers || []).findIndex(h => String(h || '').trim().toUpperCase() === target);
  };

window.getDbCellValue = function(o, colName, cIdx) {
    const raw = Array.isArray(o.rawRow) ? o.rawRow : [];
    const key = String(colName || '').trim().toUpperCase();


  // Jika rawRow sudah 81 elemen penuh dari worker baru (Kolom A..CC), baca langsung raw[cIdx]
    if (raw.length >= 81 && cIdx >= 0) {
      const val = raw[cIdx];
      return (val !== undefined && val !== null) ? String(val) : '';
    }

    // Kompatibilitas jika rawRow masih 80 elemen (Kolom B..CC):
    // Kolom 0 ('Id'): berisi "[00169351] TMAKSUMBJM"
    if (cIdx === 0 || key === 'ID') {
      if (o.customer && String(o.customer).trim() !== '') return o.customer;
      if (o.id && (o.company || o.name)) return `[${o.id}] ${o.company || o.name}`;
      return o.id || '';
    }

    // Kolom 1..80 ('Customer' s/d 'OTP_Balasan'): sejajar 1:1 dengan rawRow[cIdx - 1]
    const rawIdx = cIdx - 1;
    if (rawIdx >= 0 && raw.length > 0) {
      const val = raw[rawIdx];
      return (val !== undefined && val !== null) ? String(val) : '';
    }

    // Fallback jika rawRow belum ditarik (includeRaw=0)
    if (key === 'CUSTOMER') return o.id || '';
    if (key === 'COMPANY') return o.company || o.name || '';
    if (key === 'AMO') return o.amo || '';
    if (key === 'WH') return o.wh || '';
    if (key === 'CH' || key === 'CHANNEL') return o.channel || o.category || '';
    if (key === 'REG') return o.reg || '';
    if (key === 'NAMA SR') return o.srName || '';
    if (key === 'NIK') return o.srNik || '';
    if (key === 'LATITUDE') return (o.lat !== null && o.lat !== undefined) ? o.lat : '';
    if (key === 'LONGITUDE') return (o.lng !== null && o.lng !== undefined) ? o.lng : '';
    if (key === 'KPP STATUS') return o.kppStatus || '';
    if (key === 'PHONE') return o.phone || '';
    if (key === 'OUTLET STATUS') return o.status || '';
    return '';
  };

  window.populateDbSelect = function(selectId, values) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const currentVal = sel.value || 'ALL';
    const uniqueSorted = Array.from(
      new Set((values || []).map(v => String(v || '').trim()).filter(v => v && v !== '-'))
    ).sort();
    sel.innerHTML = '<option value="ALL">ALL</option>' +
      uniqueSorted.map(v => `<option value="${v}">${v}</option>`).join('');
    if (uniqueSorted.includes(currentVal)) sel.value = currentVal;
  };

  
  // =========================================================================
  // MODUL 1: CUSTOMER DETAIL INQUIRY (FULL 67 KOLOM)
  // =========================================================================
  let dbCurrentPage = 1;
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

  window.loadMoreCustomerDatabase = async function() {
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
      showToast(`Menampilkan ${dbVisibleLimit.toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')} baris (+${(dbVisibleLimit - prevLoaded).toLocaleString('id-ID')} rows).`, 'info');
    } finally {
      setDbInquiryState(false);
    }
  };

  window.refreshDbFilterDropdowns = function() {
    const allOutlets = Array.isArray(state.outlets) ? state.outlets : [];
    window.populateDbSelect('dbFilterAmo', allOutlets.map(o => o.amo));
    window.populateDbSelect('dbFilterWh', allOutlets.map(o => o.wh));
    window.populateDbSelect('dbFilterRegion', allOutlets.map(o => o.reg));
    window.populateDbSelect('dbFilterChannel', allOutlets.map(o => o.channel || o.category));
    window.populateDbSelect('dbFilterStatus', allOutlets.map(o => o.status));
    window.populateDbSelect('dbFilterKpp', allOutlets.map(o => o.kppStatus));
  };

  window.openCustomerDatabase = function() {
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-mymenu-viewer', 'tab-salesdetail'].forEach(id => {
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
    dbCurrentPage = 1;
    dbVisibleLimit = DB_BATCH_LIMIT;
    setDbInquiryState(false);
    updateDbAddInquiryButtonState();

    const tbody = document.getElementById('customerDatabaseTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${headers.length + 1}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data (maksimal 5.000 rows per tarikan)...</td></tr>`;
    }
  };

  window.runCustomerDatabaseInquiry = async function() {
    dbVisibleLimit = 0;
    setDbInquiryState(true);
    const estimatedTotal = Math.max(1, state.outlets.length || DB_BATCH_LIMIT);
    updateDbLoadingProgress(0, estimatedTotal, 'Menghubungi Server Cloudflare D1...');

    try {
      const hasValidRawRow = Array.isArray(state.outlets) && state.outlets.length > 0 && Array.isArray(state.outlets[0].rawRow);
      if (!hasValidRawRow && state.currentUser && typeof loadCallsheetCustomers === 'function') {
        await loadCallsheetCustomers(state.currentUser.region, false, true, (prog) => {
          const estRows = Math.round(estimatedTotal * (prog.ratio || 0));
          updateDbLoadingProgress(estRows, estimatedTotal, 'Mengunduh 67 Kolom dari Cloudflare D1...');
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

      if (totalCount > targetBatch) {
        showToast(`Menampilkan ${targetBatch.toLocaleString('id-ID')} dari ${totalCount.toLocaleString('id-ID')} baris. Klik "Additional Inquiry" untuk menarik 5.000 baris berikutnya.`, 'info');
      } else {
        showToast(`Total ${totalCount.toLocaleString('id-ID')} baris customer berhasil ditampilkan.`, 'success');
      }
    } catch (err) {
      showToast('Gagal memuat Customer Detail Inquiry: ' + err.message, 'error');
    } finally {
      setDbInquiryState(false);
    }
  };

  window.filterCustomerDatabase = function(resetPage = false) {
    if (!dbHasQueried) return;
    if (resetPage) {
      dbCurrentPage = 1;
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
    const fSr = (document.getElementById('dbFilterSr')?.value || '').trim().toUpperCase();

    dbFilteredRows = allOutlets.filter(o => {
      const vAmo = String(o.amo || '').toUpperCase();
      const vWh = String(o.wh || '').toUpperCase();
      const vReg = String(o.reg || '').toUpperCase();
      const vChn = String(o.channel || o.category || '').toUpperCase();
      const vId = `${o.id || ''} ${o.customer || ''}`.toUpperCase();
      const vName = String(o.company || o.name || '').toUpperCase();
      const vSt = String(o.status || '').toUpperCase();
      const vKpp = String(o.kppStatus || '').toUpperCase();
      const vSr = `${o.srName || ''} ${o.srNik || ''}`.toUpperCase();

      if (fAmo !== 'ALL' && vAmo !== fAmo) return false;
      if (fWh !== 'ALL' && vWh !== fWh) return false;
      if (fReg !== 'ALL' && vReg !== fReg) return false;
      if (fChn !== 'ALL' && vChn !== fChn) return false;
      if (fId && !vId.includes(fId)) return false;
      if (fName && !vName.includes(fName)) return false;
      if (fSt !== 'ALL' && vSt !== fSt) return false;
      if (fKpp !== 'ALL' && vKpp !== fKpp) return false;
      if (fSr && !vSr.includes(fSr)) return false;
      return true;
    });

    if (resetPage) {
      const sb = document.getElementById('dbScrollContainer');
      if (sb) sb.scrollTop = 0;
    }

    updateDbAddInquiryButtonState();
    window.renderCustomerDatabaseTable();
  };

  window.renderCustomerDatabaseTable = function() {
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

  window.exportCustomerDatabaseCsv = function() {
    if (!dbFilteredRows || !dbFilteredRows.length) {
      alert('Tidak ada data untuk di-download. Silakan klik Inquiry terlebih dahulu.');
      return;
    }
    const countEl = document.getElementById('dbExcelConfirmCount');
    if (countEl) countEl.textContent = `Total data yang akan di-download: ${dbFilteredRows.length} entries`;
    document.getElementById('dbExcelConfirmModal')?.classList.remove('hidden');
  };

  window.closeDbExcelConfirm = function() {
    document.getElementById('dbExcelConfirmModal')?.classList.add('hidden');
  };

  window.confirmDbExcelDownload = async function() {
    window.closeDbExcelConfirm();
    if (!dbFilteredRows.length) return;
    if (typeof XLSX === 'undefined') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }

    const headers = window.getActiveDbHeaders();
    const sheetData = [
      ['No', ...headers],
      ...dbFilteredRows.map((o, i) => [i + 1, ...headers.map((h, cIdx) => window.getDbCellValue(o, h, cIdx))])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customer_Database');
    XLSX.writeFile(wb, `Customer_Database_Full_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast(`File Excel (${dbFilteredRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
  };

  window.isDbTabActiveAndQueried = function() {
    const dbTab = document.getElementById('tab-database');
    return Boolean(dbTab && !dbTab.classList.contains('hidden') && dbHasQueried);
  };

  // =========================================================================
  // MODUL 2: SALESMAN PROGRAM DETAIL VIEW (EXCEL & ZIP PDF)
  // =========================================================================
  const SD_BATCH_LIMIT = 5000;
  let sdHeaders = [];
  let sdLoadedRows = [];
  let sdTotalMatched = 0;
  let sdHasMore = false;

  window.resetSalesDetailState = function() {
    sdLoadedRows = [];
    sdTotalMatched = 0;
    sdHasMore = false;
    sdHeaders = [];
  };

  window.openSalesDetailView = function() {
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-mymenu-viewer', 'tab-database'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const sdSection = document.getElementById('tab-salesdetail');
    if (sdSection) { sdSection.classList.remove('hidden'); sdSection.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SMSRA003M1] Salesman Program Detail View';

    if (typeof populateFiltersFromLvl === 'function') populateFiltersFromLvl();

    const todayIso = new Date().toISOString().slice(0, 10);
    const fromEl = document.getElementById('sdFilterDateFrom');
    const toEl = document.getElementById('sdFilterDateTo');
    if (fromEl) fromEl.value = todayIso;
    if (toEl) toEl.value = todayIso;

    updateAddInquiryButtonState();
  };

  function updateAddInquiryButtonState() {
    const addBtn = document.getElementById('sdAddInquiryBtn');
    const showingEl = document.getElementById('sdShowingLabel');
    if (showingEl) {
      showingEl.textContent = `(${sdLoadedRows.length.toLocaleString('id-ID')} / ${sdTotalMatched.toLocaleString('id-ID')} rows loaded)`;
    }
    if (!addBtn) return;

    if (sdHasMore) {
      const nextBatch = Math.min(SD_BATCH_LIMIT, sdTotalMatched - sdLoadedRows.length);
      addBtn.disabled = false;
      addBtn.textContent = `Additional Inquiry (+${nextBatch.toLocaleString('id-ID')})`;
      addBtn.className = 'px-2.5 py-0.5 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-600 text-[10px] font-bold rounded-xs cursor-pointer transition-colors shrink-0 shadow-2xs';
    } else {
      addBtn.disabled = true;
      addBtn.textContent = 'Additional Inquiry';
      addBtn.className = 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }
  }

  function updateSdRealProgress(loadedRows, targetRows, statusText = '') {
    const counterEl = document.getElementById('sdLoadingRowCounter');
    const pctEl = document.getElementById('sdLoadingPercentText');
    const barEl = document.getElementById('sdLoadingProgressBar');
    const labelEl = document.querySelector('#sdLoadingOverlay > span');

    const safeTarget = Math.max(1, Number(targetRows) || SD_BATCH_LIMIT);
    const safeLoaded = Math.min(safeTarget, Math.max(0, Number(loadedRows) || 0));
    const pct = Math.min(100, Math.max(0, Math.round((safeLoaded / safeTarget) * 100)));

    if (labelEl && statusText) labelEl.textContent = statusText;
    if (counterEl) counterEl.textContent = `${safeLoaded.toLocaleString('id-ID')} / ${safeTarget.toLocaleString('id-ID')} rows`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  }

  function setSdInquiryState(isSearching) {
    const btn = document.getElementById('sdInquiryBtn');
    const addBtn = document.getElementById('sdAddInquiryBtn');
    const overlay = document.getElementById('sdLoadingOverlay');

    if (btn) {
      btn.disabled = isSearching;
      btn.classList.toggle('bg-[#DC2626]', isSearching);
      btn.classList.toggle('text-[#FACC15]', isSearching);
      btn.classList.toggle('bg-[#4A5568]', !isSearching);
      btn.classList.toggle('text-white', !isSearching);
    }
    if (addBtn && isSearching) addBtn.disabled = true;
    if (overlay) {
      overlay.classList.toggle('hidden', !isSearching);
      overlay.classList.toggle('flex', isSearching);
    }
  }

  window.runSalesDetailInquiry = async function(isAppend = false) {
    if (!isAppend) {
      sdLoadedRows = [];
      sdTotalMatched = 0;
      sdHasMore = false;
    }

    const startOffset = isAppend ? sdLoadedRows.length : 0;
    const estimatedTotal = isAppend && sdTotalMatched > 0
      ? Math.min(sdTotalMatched, startOffset + SD_BATCH_LIMIT)
      : (startOffset + SD_BATCH_LIMIT);

    setSdInquiryState(true);
    updateSdRealProgress(startOffset, estimatedTotal, 'Menghubungi Server Program...');

    try {
      const sdQuery = new URLSearchParams({
        amo: document.getElementById('sdFilterAmo')?.value || 'ALL',
        wh: document.getElementById('sdFilterWh')?.value || 'ALL',
        region: document.getElementById('sdFilterRegion')?.value || 'ALL',
        salesMan: document.getElementById('sdFilterSalesMan')?.value || '',
        program: document.getElementById('sdFilterProgram')?.value || 'ALL',
        reward: document.getElementById('sdFilterReward')?.value || 'ALL',
        custId: document.getElementById('sdFilterCustId')?.value || '',
        custName: document.getElementById('sdFilterCustName')?.value || '',
        dateFrom: document.getElementById('sdFilterDateFrom')?.value || '',
        dateTo: document.getElementById('sdFilterDateTo')?.value || '',
        offset: String(startOffset),
        limit: String(SD_BATCH_LIMIT)
      });

      updateSdRealProgress(startOffset + Math.round((estimatedTotal - startOffset) * 0.4), estimatedTotal, 'Menarik dari Cloudflare D1...');
      const d1Resp = await fetch(`https://ktng.asia/api/sales-detail?${sdQuery.toString()}`);
      const res = await d1Resp.json();

      if (!res || !res.success) {
        showToast((res && res.message) ? res.message : 'Gagal menarik data Program Detail.', 'error');
        return;
      }

      if (Array.isArray(res.headers) && res.headers.length > 0) sdHeaders = res.headers;
      if (res.filterOptions) {
        window.populateDbSelect('sdFilterAmo', res.filterOptions.amo || []);
        window.populateDbSelect('sdFilterWh', res.filterOptions.wh || []);
        window.populateDbSelect('sdFilterRegion', res.filterOptions.region || []);
        window.populateDbSelect('sdFilterProgram', res.filterOptions.program || []);
        window.populateDbSelect('sdFilterReward', res.filterOptions.reward || []);
      }

      const newRows = Array.isArray(res.rows) ? res.rows : [];
      const targetLoaded = startOffset + newRows.length;
      sdTotalMatched = Number(res.totalMatched) || targetLoaded;
      sdHasMore = Boolean(res.hasMore);

      const tbl = document.getElementById('salesDetailTable');
      const thead = document.getElementById('salesDetailTableHead');
      if (tbl) tbl.style.width = `${40 + (sdHeaders.length * 110)}px`;
      if (thead) {
        thead.innerHTML = `
          <tr>
            <th style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-300 px-2 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">No</th>
            ${sdHeaders.map(h => `<th style="width:110px;min-width:110px;max-width:110px;" class="border-r border-slate-300 px-2.5 py-1.5 text-center truncate" title="${h}">${h}</th>`).join('')}
          </tr>
        `;
      }

      if (!isAppend) {
        const sb = document.getElementById('sdScrollContainer');
        if (sb) sb.scrollTop = 0;
      }

      if (newRows.length > 0) {
        const STEP_CHUNK = 1000;
        let appended = 0;
        while (appended < newRows.length) {
          const nextSlice = newRows.slice(appended, appended + STEP_CHUNK);
          sdLoadedRows = sdLoadedRows.concat(nextSlice);
          appended += nextSlice.length;
          window.renderSalesDetailTable();
          updateAddInquiryButtonState();
          updateSdRealProgress(sdLoadedRows.length, targetLoaded, `Menyusun Tabel (${sdLoadedRows.length.toLocaleString('id-ID')} rows)...`);
          await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
        }
      } else {
        window.renderSalesDetailTable();
        updateAddInquiryButtonState();
      }

      updateSdRealProgress(sdLoadedRows.length, Math.max(1, targetLoaded), 'Selesai!');
      await new Promise(r => setTimeout(r, 120));

      if (sdHasMore) {
        showToast(`Menampilkan ${sdLoadedRows.length.toLocaleString('id-ID')} dari ${sdTotalMatched.toLocaleString('id-ID')} baris. Klik "Additional Inquiry" untuk menarik 5.000 baris berikutnya.`, 'info');
      } else {
        showToast(`Total ${sdLoadedRows.length.toLocaleString('id-ID')} baris program berhasil ditampilkan.`, 'success');
      }
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    } finally {
      setSdInquiryState(false);
    }
  };

  window.renderSalesDetailTable = function() {
    const tbody = document.getElementById('salesDetailTableBody');
    const scrollBox = document.getElementById('sdScrollContainer');
    if (!tbody) return;

    const colCount = (sdHeaders.length || 1) + 1;
    const total = sdLoadedRows.length;

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="${colCount}" class="py-10 text-center text-slate-400">Tidak ada data program yang cocok dengan filter.</td></tr>`;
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
      const r = sdLoadedRows[i] || [];
      let cells = '';
      for (let cIdx = 0; cIdx < sdHeaders.length; cIdx++) {
        const val = r[cIdx] ?? '';
        const bgClass = cIdx < 3 ? 'bg-[#E6F4EA] font-semibold text-slate-800' : '';
        const isLink = typeof val === 'string' && /^https?:\/\//i.test(val.trim());
        const cellContent = isLink ? `<a href="${val}" target="_blank" class="text-blue-600 underline">Lihat Foto</a>` : (val || '-');
        cells += `<td style="width:110px;min-width:110px;max-width:110px;" class="border-r border-slate-200 px-2.5 py-0.5 truncate ${bgClass}" title="${val || '-'}">${cellContent}</td>`;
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

  window.exportSalesDetailCsv = async function() {
    if (!sdLoadedRows || !sdLoadedRows.length) {
      showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
      return;
    }
    if (typeof XLSX === 'undefined') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }

    const sheetData = [
      ['No', ...sdHeaders],
      ...sdLoadedRows.map((r, i) => [i + 1, ...sdHeaders.map((_, cIdx) => r[cIdx] ?? '')])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Program_Detail');
    XLSX.writeFile(wb, `Program_Detail_${sdLoadedRows.length}_rows_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast(`File Excel (${sdLoadedRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
  };

  window.exportSalesDetailPdfZip = async function() {
    if (!sdLoadedRows || !sdLoadedRows.length) {
      showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
      return;
    }
    if (typeof JSZip === 'undefined') {
      await window.loadExternalScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    }

    const norm = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
    const pdfColIdx = sdHeaders.findIndex(h => norm(h) === 'GENERATEPDF');
    if (pdfColIdx === -1) {
      showToast('Kolom "generatepdf" tidak ditemukan pada tabel.', 'error');
      return;
    }

    let dateColIdx = sdHeaders.findIndex(h => ['TANGGAL', 'SALESDATE', 'DATE', 'TIMESTAMP'].includes(norm(h)));
    if (dateColIdx === -1) dateColIdx = sdHeaders.findIndex(h => norm(h).includes('TANGGAL') || norm(h).includes('DATE'));

    let whColIdx = sdHeaders.findIndex(h => norm(h) === 'WH' || norm(h) === 'WAREHOUSE');
    if (whColIdx === -1) whColIdx = sdHeaders.findIndex(h => norm(h).includes('WH'));

    let regColIdx = sdHeaders.findIndex(h => norm(h) === 'REG' || norm(h) === 'REGION' || norm(h) === 'REGIONCODE');
    if (regColIdx === -1) regColIdx = sdHeaders.findIndex(h => norm(h).includes('REGION'));

    let idColIdx = sdHeaders.findIndex(h => ['IDCUST', 'CUSTID', 'CUSTOMERCODE', 'ID'].includes(norm(h)));
    if (idColIdx === -1) idColIdx = sdHeaders.findIndex(h => norm(h) === 'UNIQID');

    const sanitizeName = (val, fallback) => String(val || '').trim().replace(/[\\/:*?"<>|]/g, '-') || fallback;
    const usedFilePaths = new Set();
    const items = [];

    sdLoadedRows.forEach((row, idx) => {
      const rawUrl = String(row[pdfColIdx] || '').trim();
      if (!/^https?:\/\//i.test(rawUrl)) return;

      const rawDate = dateColIdx >= 0 ? String(row[dateColIdx] || '').trim().split(' ')[0] : '';
      const rawWh = whColIdx >= 0 ? String(row[whColIdx] || '').trim() : '';
      const rawRegion = regColIdx >= 0 ? String(row[regColIdx] || '').trim() : '';
      const rawId = idColIdx >= 0 ? String(row[idColIdx] || '').trim() : '';

      const dateFolder = sanitizeName(rawDate, 'TANPA_DATE');
      const whFolder = sanitizeName(rawWh, 'TANPA_WH');
      const regionFolder = sanitizeName(rawRegion, 'TANPA_REGION');
      const safeId = sanitizeName(rawId, `Row_${idx + 1}`);

      const folderPath = `${dateFolder}/${whFolder}/${regionFolder}`;
      const baseFileName = `${safeId}_${dateFolder}_${regionFolder}`;
      let finalFileName = `${baseFileName}.pdf`;
      let dupCounter = 2;
      while (usedFilePaths.has(`${folderPath}/${finalFileName}`)) {
        finalFileName = `${baseFileName}_${dupCounter}.pdf`;
        dupCounter++;
      }
      usedFilePaths.add(`${folderPath}/${finalFileName}`);
      items.push({ url: rawUrl, folder: folderPath, fileName: finalFileName });
    });

    if (items.length === 0) {
      showToast('Tidak ada link PDF valid pada kolom generatepdf.', 'warning');
      return;
    }

    const pdfBtn = document.getElementById('sdPdfDownloadBtn');
    const origHtml = pdfBtn ? pdfBtn.innerHTML : 'Pdf';
    if (pdfBtn) pdfBtn.disabled = true;

    setSdInquiryState(true);
    updateSdRealProgress(0, items.length, 'Menyiapkan Unduhan PDF...');

    const zip = new JSZip();
    const rootFolder = zip.folder(`Program_Detail_PDF_${new Date().toISOString().slice(0, 10)}`);
    let successCount = 0;

    try {
      let completedCount = 0;
      let nextIndex = 0;
      const CONCURRENCY = 6;

      const downloadWorker = async () => {
        while (nextIndex < items.length) {
          const currentIdx = nextIndex++;
          const item = items[currentIdx];
          let pdfBytes = null;
          try {
            const directResp = await fetch(item.url);
            if (directResp.ok) {
              const buf = await directResp.arrayBuffer();
              if (buf.byteLength > 100) pdfBytes = new Uint8Array(buf);
            }
          } catch (e) {}

          if (!pdfBytes) {
            try {
              const proxyRes = await callAppsScript({ action: 'fetchPdfBase64', url: item.url });
              if (proxyRes && proxyRes.success && proxyRes.base64) {
                const binStr = atob(proxyRes.base64);
                const bytes = new Uint8Array(binStr.length);
                for (let b = 0; b < binStr.length; b++) bytes[b] = binStr.charCodeAt(b);
                pdfBytes = bytes;
              }
            } catch (err) {}
          }

          if (pdfBytes) {
            rootFolder.folder(item.folder).file(item.fileName, pdfBytes);
            successCount++;
          }
          completedCount++;
          updateSdRealProgress(completedCount, items.length, `Mengunduh PDF (${completedCount}/${items.length}) • ${item.folder}...`);
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, () => downloadWorker()));
      if (successCount === 0) {
        showToast('Gagal mengunduh file PDF dari server/Drive.', 'error');
        return;
      }

      updateSdRealProgress(items.length, items.length, 'Membuat Folder ZIP per Region...');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const dlUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `Program_Detail_PDF_${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(dlUrl);
      showToast(`Berhasil mengunduh ${successCount} dari ${items.length} file PDF dalam folder per Region!`, 'success');
    } finally {
      setSdInquiryState(false);
      if (pdfBtn) { pdfBtn.disabled = false; pdfBtn.innerHTML = origHtml; }
    }
  };
})();
