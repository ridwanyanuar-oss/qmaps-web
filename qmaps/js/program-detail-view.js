// =========================================================================
// QMAPS MODULE: PROGRAM DETAIL VIEW (#tab-salesdetail) — STANDALONE qmaps-server
// File: qmaps/js/program-detail-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_PROGRAM_VIEW_LOADED__) return;
  window.__QMAPS_PROGRAM_VIEW_LOADED__ = true;

  const API_ENDPOINT = '/api/program_detail';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';
  const SD_BATCH_LIMIT = 5000;
  const SD_ROW_HEIGHT = 23;
  let sdHeaders = [];
  let sdLoadedRows = [];
  let sdLoadedUniqIds = [];
  let sdTotalMatched = 0;
  let sdHasMore = false;
  let sdFilterOptionsLoaded = false;

  let pdEditingUniqId = null;
  let pdEditingRowIndex = -1;
  let pdEditInitialSnapshot = '';

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function extractDriveFileId(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    const mFile = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (mFile) return mFile[1];
    const mId = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (mId) return mId[1];
    return '';
  }

  function toDirectPdfDownloadUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (/drive\.google\.com/i.test(s)) {
      const fileId = extractDriveFileId(s);
      if (fileId) {
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
      }
    }
    return s;
  }

  function setSdEmptyStateVisible(show) {
    const emptyEl = document.getElementById('sdEmptyState');
    const scrollBox = document.getElementById('sdScrollContainer');
    if (emptyEl) {
      emptyEl.classList.toggle('hidden', !show);
      emptyEl.classList.toggle('flex', show);
    }
    if (scrollBox) {
      scrollBox.classList.toggle('hidden', show);
    }
  }

  function populateSdSelect(selectId, values) {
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
      entries.map(([key, label]) => `<option value="${escapeHtml(key)}">${escapeHtml(label)}</option>`).join('');

    if (entries.some(([key]) => key === currentVal)) sel.value = currentVal;
  }

  async function preloadProgramFilterOptions(forceRefresh = false) {
    if (sdFilterOptionsLoaded && !forceRefresh) return;
    try {
      const url = `${API_ENDPOINT}?offset=0&limit=1&_t=${Date.now()}`;
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) return;
      const res = await resp.json();
      if (res && res.success) {
        if (Array.isArray(res.headers) && res.headers.length > 0 && sdHeaders.length === 0) {
          sdHeaders = res.headers;
        }
        if (res.filterOptions) {
          populateSdSelect('sdFilterAmo', res.filterOptions.amo || []);
          populateSdSelect('sdFilterWh', res.filterOptions.wh || []);
          populateSdSelect('sdFilterRegion', res.filterOptions.region || []);
          populateSdSelect('sdFilterProgram', res.filterOptions.program || []);
          populateSdSelect('sdFilterReward', res.filterOptions.reward || []);
          sdFilterOptionsLoaded = true;
        }
      }
    } catch (err) {
      console.warn('[ProgramDetail] Gagal memuat opsi filter dari qmaps-server:', err);
    }
  }

  function injectProgramDetailSection() {
    if (document.getElementById('tab-salesdetail')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    if (!mainEl) return;

    const sec = document.createElement('section');
    sec.id = 'tab-salesdetail';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📊 Program Detail View (qmaps-server)</span>
        <div class="flex items-center gap-1.5">
          <button type="button" id="sdInquiryBtn" onclick="runSalesDetailInquiry(false)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="sdInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="exportSalesDetailCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" id="sdPdfDownloadBtn" onclick="exportSalesDetailPdfZip()"
            class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs flex items-center gap-1">
            <span>Pdf</span>
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">AMO</label><select id="sdFilterAmo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">REGION</label><select id="sdFilterRegion" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label><input type="text" id="sdFilterCustId" onkeyup="if(event.key==='Enter') runSalesDetailInquiry(false)" placeholder="CUSTOMER..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">PROGRAM</label><select id="sdFilterProgram" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="sdFilterDateFrom" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">WH</label><select id="sdFilterWh" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">SALESMAN</label><input type="text" id="sdFilterSalesMan" onkeyup="if(event.key==='Enter') runSalesDetailInquiry(false)" placeholder="NIK / Nama Salesman..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label><input type="text" id="sdFilterCustName" onkeyup="if(event.key==='Enter') runSalesDetailInquiry(false)" placeholder="COMPANY..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">LOYALTY</label><select id="sdFilterReward" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="sdFilterDateTo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Program Detail (program_detail)</span>
          <span id="sdShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
          <span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 5,000 rows. Click "Add Inquiry" if total count is more than 5,000 rows.</span>
          <button type="button" id="sdAddInquiryBtn" disabled onclick="runSalesDetailInquiry(true)" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">Additional Inquiry (+5,000)</button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <!-- Empty State Awal (Centered seperti Filter Periode Wajib Dipilih) -->
        <div id="sdEmptyState" class="flex w-full h-full items-center justify-center px-4 text-center">
          <div class="max-w-md space-y-2">
            <div class="text-[14px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</div>
            <p class="text-[11.5px] text-slate-500 leading-relaxed">
              Silakan tentukan <b>Start Date</b> / <b>End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel rincian program detail dari <b>qmaps-server</b>.
            </p>
          </div>
        </div>

        <div id="sdLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Program Detail...</span>
          <div class="w-56 space-y-1 text-center">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="sdLoadingRowCounter" class="text-slate-700">0 / 5.000 rows</span>
              <span id="sdLoadingPercentText" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="sdLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div>
            </div>
          </div>
        </div>

        <div id="sdScrollContainer" onscroll="renderSalesDetailTable()" class="hidden w-full h-full overflow-x-scroll overflow-y-scroll">
          <table id="salesDetailTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="salesDetailTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="salesDetailTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
          </table>
        </div>
      </div>

      <!-- Modal Edit Program Detail -->
      <div id="pdEditModal" onclick="closeProgramDetailEditModal()" class="hidden fixed inset-0 z-[1450] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()" class="w-full max-w-3xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
          <div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between shrink-0">
            <span id="pdEditModalTitle" class="text-[12px] font-extrabold">✏️ Edit Program Detail</span>
            <button type="button" onclick="closeProgramDetailEditModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button>
          </div>
          <div id="pdEditFieldsWrap" class="p-3.5 bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] overflow-y-auto"></div>
          <div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-between gap-2 shrink-0">
            <span class="text-[10px] text-slate-500 font-semibold">Ubah data terlebih dahulu untuk mengaktifkan tombol Save.</span>
            <div class="flex items-center gap-2">
              <button type="button" onclick="closeProgramDetailEditModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="button" id="pdEditSaveBtn" disabled onclick="saveProgramDetailEditModal()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button>
            </div>
          </div>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // MODAL EDIT HELPERS (DIRTY CHECK: ABU-ABU -> BIRU)
  // =========================================================================
  function getPdEditSnapshot() {
    const inputs = document.querySelectorAll('#pdEditFieldsWrap [data-pd-col]');
    return JSON.stringify(Array.from(inputs).map((el) => String(el.value ?? '').trim()));
  }

  function setPdEditSaveEnabled(enabled) {
    const btn = document.getElementById('pdEditSaveBtn');
    if (!btn) return;
    btn.disabled = !enabled;
    btn.className = enabled
      ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors'
      : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors';
  }

  window.checkProgramDetailEditDirty = function () {
    const isDirty = pdEditInitialSnapshot !== '' && getPdEditSnapshot() !== pdEditInitialSnapshot;
    setPdEditSaveEnabled(isDirty);
    return isDirty;
  };

  window.openProgramDetailEditModal = function (rowIndex) {
    const row = sdLoadedRows[rowIndex];
    const uniqId = sdLoadedUniqIds[rowIndex];
    if (!row || !uniqId) {
      if (typeof showToast === 'function') {
        showToast('ID baris tidak ditemukan. Pastikan worker.js sudah diperbarui dan di-deploy.', 'warning');
      }
      return;
    }

    pdEditingUniqId = uniqId;
    pdEditingRowIndex = rowIndex;

    const titleEl = document.getElementById('pdEditModalTitle');
    if (titleEl) titleEl.textContent = `✏️ Edit Program Detail (#${rowIndex + 1})`;

    const wrap = document.getElementById('pdEditFieldsWrap');
    if (wrap) {
      wrap.innerHTML = sdHeaders.map((h, colIdx) => {
        const val = row[colIdx] ?? '';
        const isQty = /qty/i.test(String(h));
        return `
          <div>
            <label class="block font-bold text-slate-700 mb-0.5">${escapeHtml(h)}</label>
            <input type="${isQty ? 'number' : 'text'}" ${isQty ? 'step="any"' : ''}
              data-pd-col="${colIdx}"
              value="${escapeHtml(val)}"
              oninput="checkProgramDetailEditDirty()"
              onchange="checkProgramDetailEditDirty()"
              class="w-full px-2 py-1 bg-white border ${isQty ? 'border-sky-400 font-bold' : 'border-slate-300'} rounded-xs text-slate-800" />
          </div>
        `;
      }).join('');
    }

    pdEditInitialSnapshot = getPdEditSnapshot();
    setPdEditSaveEnabled(false);

    const modal = document.getElementById('pdEditModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeProgramDetailEditModal = function () {
    pdEditingUniqId = null;
    pdEditingRowIndex = -1;
    pdEditInitialSnapshot = '';
    setPdEditSaveEnabled(false);
    const modal = document.getElementById('pdEditModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.saveProgramDetailEditModal = async function () {
    if (!pdEditingUniqId || !window.checkProgramDetailEditDirty()) return;

    const rawRow = [];
    document.querySelectorAll('#pdEditFieldsWrap [data-pd-col]').forEach((el) => {
      const idx = Number(el.getAttribute('data-pd-col'));
      rawRow[idx] = String(el.value ?? '').trim();
    });

    const editIdx = pdEditingRowIndex;
    const editId = pdEditingUniqId;

    setPdEditSaveEnabled(false);
    try {
      const resp = await fetch(`${API_ENDPOINT}/${encodeURIComponent(editId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SYNC_TOKEN}`
        },
        body: JSON.stringify({ headers: sdHeaders, rawRow })
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) throw new Error(res.message || `HTTP ${resp.status}`);

      if (editIdx >= 0 && sdLoadedRows[editIdx]) {
        sdLoadedRows[editIdx] = rawRow;
        window.renderSalesDetailTable();
      }

      window.closeProgramDetailEditModal();
      window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated'));

      if (typeof showToast === 'function') {
        showToast('Data Program Detail diperbarui & stok tersinkron otomatis!', 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal menyimpan: ' + err.message, 'error');
      window.checkProgramDetailEditDirty();
    }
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

  window.resetSalesDetailState = function () {
    sdLoadedRows = [];
    sdLoadedUniqIds = [];
    sdTotalMatched = 0;
    sdHasMore = false;
    sdHeaders = [];
    sdFilterOptionsLoaded = false;
    setSdEmptyStateVisible(true);
  };

  window.openSalesDetailView = async function () {
    injectProgramDetailSection();
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-mymenu-viewer', 'tab-database', 'tab-salesreport', 'tab-depstock', 'tab-distdetail', 'tab-product-mnt'].forEach(id => {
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
    if (breadcrumb) breadcrumb.textContent = '[SMSRA003M1] Program Detail View';

    const todayIso = new Date().toISOString().slice(0, 10);
    const fromEl = document.getElementById('sdFilterDateFrom');
    const toEl = document.getElementById('sdFilterDateTo');
    if (fromEl && !fromEl.value) fromEl.value = todayIso;
    if (toEl && !toEl.value) toEl.value = todayIso;

    setSdEmptyStateVisible(sdLoadedRows.length === 0);
    updateAddInquiryButtonState();
    await preloadProgramFilterOptions(true);
  };

  window.runSalesDetailInquiry = async function (isAppend = false) {
    const dateFromVal = (document.getElementById('sdFilterDateFrom')?.value || '').trim();
    const dateToVal = (document.getElementById('sdFilterDateTo')?.value || '').trim();

    if (!dateFromVal && !dateToVal) {
      setSdEmptyStateVisible(true);
      if (typeof showToast === 'function') {
        showToast('Silakan tentukan Start Date / End Date terlebih dahulu.', 'warning');
      }
      return;
    }

    if (!isAppend) {
      sdLoadedRows = [];
      sdLoadedUniqIds = [];
      sdTotalMatched = 0;
      sdHasMore = false;
    }

    const startOffset = isAppend ? sdLoadedRows.length : 0;
    const estimatedTotal = isAppend && sdTotalMatched > 0
      ? Math.min(sdTotalMatched, startOffset + SD_BATCH_LIMIT)
      : (startOffset + SD_BATCH_LIMIT);

    setSdEmptyStateVisible(false);
    setSdInquiryState(true);
    updateSdRealProgress(startOffset, estimatedTotal, 'Menghubungi qmaps-server...');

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
        dateFrom: dateFromVal,
        dateTo: dateToVal,
        offset: String(startOffset),
        limit: String(SD_BATCH_LIMIT),
        _t: String(Date.now())
      });

      updateSdRealProgress(startOffset + Math.round((estimatedTotal - startOffset) * 0.4), estimatedTotal, 'Menarik data dari program_detail (qmaps-server)...');
      const d1Resp = await fetch(`${API_ENDPOINT}?${sdQuery.toString()}`, { cache: 'no-store' });
      if (!d1Resp.ok) {
        throw new Error(`HTTP ${d1Resp.status}`);
      }
      const res = await d1Resp.json();

      if (!res || !res.success) {
        if (typeof showToast === 'function') {
          showToast((res && res.message) ? res.message : 'Gagal menarik data Program Detail dari qmaps-server.', 'error');
        }
        return;
      }

      if (Array.isArray(res.headers) && res.headers.length > 0) sdHeaders = res.headers;
      if (res.filterOptions) {
        populateSdSelect('sdFilterAmo', res.filterOptions.amo || []);
        populateSdSelect('sdFilterWh', res.filterOptions.wh || []);
        populateSdSelect('sdFilterRegion', res.filterOptions.region || []);
        populateSdSelect('sdFilterProgram', res.filterOptions.program || []);
        populateSdSelect('sdFilterReward', res.filterOptions.reward || []);
        sdFilterOptionsLoaded = true;
      }

      const newRows = Array.isArray(res.rows) ? res.rows : [];
      const newUniqIds = Array.isArray(res.uniqIds) ? res.uniqIds : [];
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
            ${sdHeaders.map(h => `<th style="width:110px;min-width:110px;max-width:110px;" class="border-r border-slate-300 px-2.5 py-1.5 text-center truncate" title="${escapeHtml(h)}">${escapeHtml(h)}</th>`).join('')}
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
          const nextIdSlice = newUniqIds.slice(appended, appended + STEP_CHUNK);
          sdLoadedRows = sdLoadedRows.concat(nextSlice);
          sdLoadedUniqIds = sdLoadedUniqIds.concat(nextIdSlice);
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

      if (typeof showToast === 'function') {
        if (sdHasMore) {
          showToast(`Menampilkan ${sdLoadedRows.length.toLocaleString('id-ID')} dari ${sdTotalMatched.toLocaleString('id-ID')} baris. Klik "Additional Inquiry" untuk menarik 5.000 baris berikutnya.`, 'info');
        } else {
          showToast(`Total ${sdLoadedRows.length.toLocaleString('id-ID')} baris program berhasil ditampilkan.`, 'success');
        }
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      setSdInquiryState(false);
    }
  };

  window.renderSalesDetailTable = function () {
    const tbody = document.getElementById('salesDetailTableBody');
    const scrollBox = document.getElementById('sdScrollContainer');
    if (!tbody) return;

    const colCount = (sdHeaders.length || 1) + 1;
    const total = sdLoadedRows.length;

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="${colCount}" class="py-10 text-center text-slate-400">Tidak ada data program di qmaps-server yang cocok dengan filter.</td></tr>`;
      return;
    }

    const scrollTop = scrollBox ? scrollBox.scrollTop : 0;
    const viewHeight = scrollBox ? (scrollBox.clientHeight || 440) : 440;
    const buffer = 10;

    const firstVisible = Math.max(0, Math.floor(scrollTop / SD_ROW_HEIGHT) - buffer);
    const visibleCount = Math.ceil(viewHeight / SD_ROW_HEIGHT) + (buffer * 2);
    const lastVisible = Math.min(total, firstVisible + visibleCount);

    const topPad = firstVisible * SD_ROW_HEIGHT;
    const bottomPad = Math.max(0, (total - lastVisible) * SD_ROW_HEIGHT);

    let html = '';
    if (topPad > 0) html += `<tr style="height:${topPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;

    for (let i = firstVisible; i < lastVisible; i++) {
      const r = sdLoadedRows[i] || [];
      let cells = '';
      for (let cIdx = 0; cIdx < sdHeaders.length; cIdx++) {
        const val = r[cIdx] ?? '';
        const valStr = String(val);
        const headerNorm = String(sdHeaders[cIdx] || '').trim().toUpperCase();
        const bgClass = cIdx < 3 ? 'bg-[#E6F4EA] font-semibold text-slate-800' : '';
        const isLink = /^https?:\/\//i.test(valStr.trim());
        const linkLabel = (headerNorm === 'PDF' || headerNorm === 'GENERATEPDF') ? 'Lihat PDF' : 'Lihat Foto';
        const cellContent = isLink
          ? `<a href="${escapeHtml(valStr.trim())}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="text-blue-600 underline">${linkLabel}</a>`
          : escapeHtml(valStr || '-');
        cells += `<td style="width:110px;min-width:110px;max-width:110px;" class="border-r border-slate-200 px-2.5 py-0.5 truncate ${bgClass}" title="${escapeHtml(valStr || '-')}">${cellContent}</td>`;
      }
      html += `
        <tr style="height:${SD_ROW_HEIGHT}px;" ondblclick="openProgramDetailEditModal(${i})" class="hover:bg-[#EBF4FF] cursor-pointer" title="Double-click untuk Edit">
          <td style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-200 px-2 py-0.5 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600">${i + 1}</td>
          ${cells}
        </tr>
      `;
    }

    if (bottomPad > 0) html += `<tr style="height:${bottomPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;
    tbody.innerHTML = html;
  };

  window.exportSalesDetailCsv = async function () {
    if (!sdLoadedRows || !sdLoadedRows.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
      return;
    }
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    if (typeof XLSX === 'undefined') return;

    const sheetData = [
      ['No', ...sdHeaders],
      ...sdLoadedRows.map((r, i) => [i + 1, ...sdHeaders.map((_, cIdx) => r[cIdx] ?? '')])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Program_Detail');
    XLSX.writeFile(wb, `Program_Detail_${sdLoadedRows.length}_rows_${new Date().toISOString().slice(0, 10)}.xlsx`);
    if (typeof showToast === 'function') {
      showToast(`File Excel (${sdLoadedRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
    }
  };

  window.exportSalesDetailPdfZip = async function () {
    if (!sdLoadedRows || !sdLoadedRows.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
      return;
    }
    if (typeof JSZip === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    }
    if (typeof JSZip === 'undefined') return;

    const norm = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
    let pdfColIdx = sdHeaders.findIndex(h => norm(h) === 'PDF' || norm(h) === 'GENERATEPDF');
    if (pdfColIdx === -1 && sdHeaders.length > 16) pdfColIdx = 16; // fallback kolom Q
    if (pdfColIdx === -1) {
      if (typeof showToast === 'function') showToast('Kolom "Pdf" / "generatepdf" tidak ditemukan pada tabel.', 'error');
      return;
    }

    let dateColIdx = sdHeaders.findIndex(h => ['DATE', 'TANGGAL', 'SALESDATE', 'TIMESTAMP'].includes(norm(h)));
    if (dateColIdx === -1) dateColIdx = sdHeaders.findIndex(h => norm(h).includes('DATE') || norm(h).includes('TANGGAL'));

    let whColIdx = sdHeaders.findIndex(h => norm(h) === 'WH' || norm(h) === 'WAREHOUSE');
    if (whColIdx === -1) whColIdx = sdHeaders.findIndex(h => norm(h).includes('WH'));

    let regColIdx = sdHeaders.findIndex(h => ['REGION', 'REG', 'REGIONCODE'].includes(norm(h)));
    if (regColIdx === -1) regColIdx = sdHeaders.findIndex(h => norm(h).includes('REGION'));

    let idColIdx = sdHeaders.findIndex(h => ['CUSTOMER', 'IDCUST', 'CUSTID', 'CUSTOMERCODE', 'ID'].includes(norm(h)));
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
      items.push({ url: toDirectPdfDownloadUrl(rawUrl), rawUrl, folder: folderPath, fileName: finalFileName });
    });

    if (items.length === 0) {
      if (typeof showToast === 'function') showToast('Tidak ada link PDF valid pada kolom Pdf.', 'warning');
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

          // Utama: lewat proxy Worker (/api/proxy-pdf) agar tidak diblokir CORS Google Drive
          try {
            const proxyUrl = `/api/proxy-pdf?url=${encodeURIComponent(item.rawUrl)}`;
            const proxyResp = await fetch(proxyUrl, { cache: 'no-store' });
            if (proxyResp.ok) {
              const buf = await proxyResp.arrayBuffer();
              if (buf.byteLength > 100) pdfBytes = new Uint8Array(buf);
            }
          } catch (e) {}

          // Fallback: coba direct fetch jika bukan Google Drive / proxy gagal
          if (!pdfBytes) {
            try {
              const directResp = await fetch(item.url);
              if (directResp.ok) {
                const buf = await directResp.arrayBuffer();
                if (buf.byteLength > 100) pdfBytes = new Uint8Array(buf);
              }
            } catch (e) {}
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
        if (typeof showToast === 'function') showToast('Gagal mengunduh file PDF. Pastikan worker.js dengan /api/proxy-pdf sudah di-deploy dan izin file Drive publik.', 'error');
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
      if (typeof showToast === 'function') {
        showToast(`Berhasil mengunduh ${successCount} dari ${items.length} file PDF dalam folder per Region!`, 'success');
      }
    } finally {
      setSdInquiryState(false);
      if (pdfBtn) { pdfBtn.disabled = false; pdfBtn.innerHTML = origHtml; }
    }
  };

  // Alias kompatibilitas penuh
  window.openProgramDetailView = window.openSalesDetailView;
  window.runProgramDetailInquiry = window.runSalesDetailInquiry;
  window.resetProgramDetailState = window.resetSalesDetailState;
  window.mountProgramDetailView = async function () {
    await window.openSalesDetailView();
  };
})();