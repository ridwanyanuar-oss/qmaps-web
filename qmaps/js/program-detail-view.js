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
  const SD_RENDER_BATCH = 50; // Lazy load: render 50 baris per tahap

  let sdHeaders = [];
  let sdAllLoadedRows = [];      // Semua baris hasil fetch dari qmaps-server
  let sdAllLoadedUniqIds = [];   // Uniq ID sejajar dengan sdAllLoadedRows
  let sdLoadedRows = [];         // Baris yang sudah tersaring (multi-select filter)
  let sdLoadedUniqIds = [];      // Uniq ID sejajar dengan sdLoadedRows
  let sdRenderedCount = 0;       // Jumlah baris yang sudah digambar ke DOM
  let sdTotalMatched = 0;
  let sdHasMore = false;
  let sdFilterOptionsLoaded = false;

  let pdEditingUniqId = null;
  let pdEditingRowIndex = -1;
  let pdEditInitialSnapshot = '';

  // State dropdown checklist multi-select dengan search manual untuk semua filter dropdown
  const SD_MULTI_FILTERS = {
    amo: { id: 'sdFilterAmo', label: 'AMO', options: [], selected: new Set(), search: '', colCands: ['AMO'] },
    wh: { id: 'sdFilterWh', label: 'WH', options: [], selected: new Set(), search: '', colCands: ['WH', 'WAREHOUSE'] },
    region: { id: 'sdFilterRegion', label: 'REGION', options: [], selected: new Set(), search: '', colCands: ['REGION', 'REG'] },
    salesMan: { id: 'sdFilterSalesMan', label: 'SALESMAN', options: [], selected: new Set(), search: '', colCands: ['USERNAME', 'SALESMAN', 'NAMASR', 'NIK'] },
    custId: { id: 'sdFilterCustId', label: 'CUSTOMER', options: [], selected: new Set(), search: '', colCands: ['CUSTOMER', 'CUSTID', 'CUSTOMERCODE'] },
    custName: { id: 'sdFilterCustName', label: 'COMPANY', options: [], selected: new Set(), search: '', colCands: ['COMPANY', 'CUSTNAME', 'CUSTOMERNAME'] },
    program: { id: 'sdFilterProgram', label: 'PROGRAM', options: [], selected: new Set(), search: '', colCands: ['PROGRAMNAME', 'PROGRAM'] },
    reward: { id: 'sdFilterReward', label: 'LOYALTY', options: [], selected: new Set(), search: '', colCands: ['GIMMICKNAME', 'REWARD', 'LOYALTY'] }
  };

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normHeader(h) {
    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // Lebar kolom proporsional agar Timestamp utuh & kolom lain ramping tapi tetap terbaca
  function getSdColWidth(headerName) {
    const k = normHeader(headerName);
    if (k === 'TIMESTAMP' || k.includes('TIMESTAMP')) return 132;
    if (k === 'DATE' || k === 'TANGGAL' || k === 'SALESDATE') return 76;
    if (k === 'AMO') return 74;
    if (k === 'WH' || k === 'WAREHOUSE') return 94;
    if (k === 'REGION' || k === 'REG') return 48;
    if (k === 'NIK') return 68;
    if (k === 'USERNAME' || k === 'SALESMAN' || k === 'NAMASR') return 118;
    if (k === 'CUSTOMER' || k === 'CUSTID' || k === 'CUSTOMERCODE') return 74;
    if (k === 'COMPANY' || k === 'CUSTNAME' || k === 'CUSTOMERNAME') return 120;
    if (k === 'PROGRAMNAME' || k === 'PROGRAM') return 102;
    if (k === 'GIMMICKNAME' || k === 'REWARD' || k === 'LOYALTY') return 92;
    if (k.includes('QTY')) return 66;
    if (k === 'PDF' || k === 'GENERATEPDF' || k.includes('FOTO') || k.includes('PHOTO') || k.includes('GIFTING')) return 78;
    return 90;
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

  // =========================================================================
  // DROPDOWN CHECKLIST + SEARCH MANUAL (PUTIH BERSIH TANPA WARNA KUNING)
  // =========================================================================
  function buildMultiSelectHtml(filterKey) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    return `
      <div class="relative w-full" data-sd-ms="${filterKey}">
        <button type="button" id="${cfg.id}_btn" onclick="toggleSdMultiDropdown('${filterKey}', event)"
          class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800 flex items-center justify-between gap-1 text-left cursor-pointer">
          <span id="${cfg.id}_label" class="truncate">ALL</span>
          <svg class="w-3 h-3 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" />
          </svg>
        </button>
        <div id="${cfg.id}_panel" onclick="event.stopPropagation()"
          class="hidden absolute left-0 right-0 top-full mt-0.5 z-[1200] bg-white border border-slate-400 rounded-xs shadow-lg p-1.5 min-w-[190px]">
          <input type="text" id="${cfg.id}_search"
            placeholder="Cari ${escapeHtml(cfg.label)}..."
            oninput="filterSdMultiOptions('${filterKey}', this.value)"
            onkeyup="if(event.key==='Enter'){ window.closeAllSdMultiDropdowns(); window.runSalesDetailInquiry(false); }"
            class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500" />
          <div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold">
            <button type="button" onclick="selectAllSdMulti('${filterKey}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button>
            <button type="button" onclick="clearSdMulti('${filterKey}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button>
          </div>
          <div id="${cfg.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div>
        </div>
      </div>
    `;
  }

  function updateSdMultiLabel(filterKey) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    const lbl = document.getElementById(`${cfg.id}_label`);
    if (!lbl) return;
    const count = cfg.selected.size;
    if (count === 0) {
      const q = String(cfg.search || '').trim();
      lbl.textContent = q ? `"${q}"` : 'ALL';
      lbl.title = q ? `Pencarian manual: ${q}` : 'ALL';
    } else if (count === 1) {
      const onlyKey = [...cfg.selected][0];
      const found = cfg.options.find(o => o.key === onlyKey);
      const text = found ? found.label : onlyKey;
      lbl.textContent = text;
      lbl.title = text;
    } else {
      lbl.textContent = `${count} dipilih`;
      lbl.title = cfg.options.filter(o => cfg.selected.has(o.key)).map(o => o.label).join(', ');
    }
  }

  function renderSdMultiOptions(filterKey) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    const listEl = document.getElementById(`${cfg.id}_list`);
    if (!listEl) return;

    const q = String(cfg.search || '').trim().toUpperCase();
    const visible = q
      ? cfg.options.filter(o => o.label.toUpperCase().includes(q) || o.key.includes(q))
      : cfg.options;

    if (!visible.length) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>`;
      return;
    }

    listEl.innerHTML = visible.map(o => {
      const checked = cfg.selected.has(o.key) ? 'checked' : '';
      return `
        <label class="flex items-center gap-1.5 px-1 py-0.5 rounded-xs hover:bg-slate-100 cursor-pointer select-none">
          <input type="checkbox" ${checked} onchange="onSdMultiCheckChange('${filterKey}', '${escapeHtml(o.key)}', this.checked)" class="cursor-pointer shrink-0" />
          <span class="truncate" title="${escapeHtml(o.label)}">${escapeHtml(o.label)}</span>
        </label>
      `;
    }).join('');
  }

  function populateSdMultiFilter(filterKey, values, mergeExisting = false) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const isUpper = filterKey === 'region';
    const uniqueMap = new Map();

    if (mergeExisting) {
      cfg.options.forEach(o => uniqueMap.set(o.key, o.label));
    }

    (values || []).forEach(v => {
      const clean = String(v || '').trim();
      if (!clean || clean === '-' || clean === '0') return;
      const key = clean.toUpperCase();
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, isUpper ? key : clean);
      }
    });

    cfg.options = [...uniqueMap.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([key, label]) => ({ key, label }));

    for (const k of [...cfg.selected]) {
      if (!uniqueMap.has(k)) cfg.selected.delete(k);
    }

    updateSdMultiLabel(filterKey);
    renderSdMultiOptions(filterKey);
  }

  function populateRowBasedMultiFilters(rows) {
    if (!Array.isArray(rows) || !rows.length || !sdHeaders.length) return;
    const findIdx = (cands) => sdHeaders.findIndex(h => cands.includes(normHeader(h)));

    ['salesMan', 'custId', 'custName'].forEach(fKey => {
      const cIdx = findIdx(SD_MULTI_FILTERS[fKey].colCands);
      if (cIdx < 0) return;
      const vals = rows.map(r => r[cIdx] ?? '');
      populateSdMultiFilter(fKey, vals, true);
    });
  }

  window.closeAllSdMultiDropdowns = function () {
    Object.values(SD_MULTI_FILTERS).forEach(cfg => {
      const panel = document.getElementById(`${cfg.id}_panel`);
      if (panel) panel.classList.add('hidden');
    });
  };

  window.toggleSdMultiDropdown = function (filterKey, evt) {
    if (evt) evt.stopPropagation();
    const cfg = SD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const panel = document.getElementById(`${cfg.id}_panel`);
    if (!panel) return;
    const isHidden = panel.classList.contains('hidden');
    window.closeAllSdMultiDropdowns();
    if (isHidden) {
      panel.classList.remove('hidden');
      const srch = document.getElementById(`${cfg.id}_search`);
      if (srch) srch.focus();
    }
  };

  window.filterSdMultiOptions = function (filterKey, text) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.search = String(text || '');
    updateSdMultiLabel(filterKey);
    renderSdMultiOptions(filterKey);
  };

  window.onSdMultiCheckChange = function (filterKey, key, checked) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    if (checked) cfg.selected.add(key);
    else cfg.selected.delete(key);
    updateSdMultiLabel(filterKey);
  };

  window.selectAllSdMulti = function (filterKey) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    const q = String(cfg.search || '').trim().toUpperCase();
    const targets = q
      ? cfg.options.filter(o => o.label.toUpperCase().includes(q) || o.key.includes(q))
      : cfg.options;
    targets.forEach(o => cfg.selected.add(o.key));
    updateSdMultiLabel(filterKey);
    renderSdMultiOptions(filterKey);
  };

  window.clearSdMulti = function (filterKey) {
    const cfg = SD_MULTI_FILTERS[filterKey];
    if (!cfg) return;
    cfg.selected.clear();
    cfg.search = '';
    const srch = document.getElementById(`${cfg.id}_search`);
    if (srch) srch.value = '';
    updateSdMultiLabel(filterKey);
    renderSdMultiOptions(filterKey);
  };

  document.addEventListener('click', () => {
    window.closeAllSdMultiDropdowns();
  });

  function applyClientMultiFilters(rows, uniqIds) {
    const findIdx = (cands) => sdHeaders.findIndex(h => cands.includes(normHeader(h)));
    const colIdxMap = {};
    Object.keys(SD_MULTI_FILTERS).forEach(fKey => {
      colIdxMap[fKey] = findIdx(SD_MULTI_FILTERS[fKey].colCands);
    });

    const outRows = [];
    const outIds = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || [];
      let match = true;
      for (const fKey of Object.keys(SD_MULTI_FILTERS)) {
        const cfg = SD_MULTI_FILTERS[fKey];
        const cIdx = colIdxMap[fKey];
        if (cIdx < 0) continue;
        const val = String(r[cIdx] ?? '').trim().toUpperCase();

        if (cfg.selected.size > 0) {
          if (!cfg.selected.has(val)) {
            match = false;
            break;
          }
        } else if (['salesMan', 'custId', 'custName'].includes(fKey)) {
          const q = String(cfg.search || '').trim().toUpperCase();
          if (q && !val.includes(q)) {
            match = false;
            break;
          }
        }
      }
      if (match) {
        outRows.push(r);
        outIds.push(uniqIds[i]);
      }
    }

    return { rows: outRows, uniqIds: outIds };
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
          populateSdMultiFilter('amo', res.filterOptions.amo || []);
          populateSdMultiFilter('wh', res.filterOptions.wh || []);
          populateSdMultiFilter('region', res.filterOptions.region || []);
          populateSdMultiFilter('program', res.filterOptions.program || []);
          populateSdMultiFilter('reward', res.filterOptions.reward || []);
          if (Array.isArray(res.filterOptions.salesman)) populateSdMultiFilter('salesMan', res.filterOptions.salesman);
          if (Array.isArray(res.filterOptions.custId)) populateSdMultiFilter('custId', res.filterOptions.custId);
          if (Array.isArray(res.filterOptions.custName)) populateSdMultiFilter('custName', res.filterOptions.custName);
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
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">AMO</label>${buildMultiSelectHtml('amo')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">REGION</label>${buildMultiSelectHtml('region')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label>${buildMultiSelectHtml('custId')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">PROGRAM</label>${buildMultiSelectHtml('program')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="sdFilterDateFrom" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">WH</label>${buildMultiSelectHtml('wh')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">SALESMAN</label>${buildMultiSelectHtml('salesMan')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label>${buildMultiSelectHtml('custName')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">LOYALTY</label>${buildMultiSelectHtml('reward')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="sdFilterDateTo" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800" /></div>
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
        <!-- Empty State Awal -->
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

        <div id="sdScrollContainer" onscroll="onSalesDetailScroll()" class="hidden w-full h-full overflow-x-auto overflow-y-auto">
          <table id="salesDetailTable" class="table-fixed border-collapse text-[10px] whitespace-nowrap">
            <thead id="salesDetailTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="salesDetailTableBody" class="divide-y divide-slate-200 text-slate-700 bg-white"></tbody>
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
        const allIdx = sdAllLoadedUniqIds.indexOf(editId);
        if (allIdx >= 0) sdAllLoadedRows[allIdx] = rawRow;
        window.renderSalesDetailTable(false);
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
      if (sdRenderedCount < sdLoadedRows.length) {
        showingEl.textContent = `(tampil ${sdRenderedCount.toLocaleString('id-ID')} / ${sdLoadedRows.length.toLocaleString('id-ID')} rows • scroll untuk muat lagi)`;
      } else {
        showingEl.textContent = `(${sdLoadedRows.length.toLocaleString('id-ID')} / ${sdTotalMatched.toLocaleString('id-ID')} rows loaded)`;
      }
    }
    if (!addBtn) return;

    if (sdHasMore) {
      const nextBatch = Math.min(SD_BATCH_LIMIT, sdTotalMatched - sdAllLoadedRows.length);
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
    sdAllLoadedRows = [];
    sdAllLoadedUniqIds = [];
    sdLoadedRows = [];
    sdLoadedUniqIds = [];
    sdRenderedCount = 0;
    sdTotalMatched = 0;
    sdHasMore = false;
    sdHeaders = [];
    sdFilterOptionsLoaded = false;
    Object.keys(SD_MULTI_FILTERS).forEach(k => clearSdMulti(k));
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

  function getSingleApiParam(filterKey, fallback = 'ALL') {
    const cfg = SD_MULTI_FILTERS[filterKey];
    if (cfg.selected.size === 1) return [...cfg.selected][0];
    if (fallback === '' && cfg.selected.size === 0) {
      return String(cfg.search || '').trim();
    }
    return fallback;
  }

  window.runSalesDetailInquiry = async function (isAppend = false) {
    window.closeAllSdMultiDropdowns();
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
      sdAllLoadedRows = [];
      sdAllLoadedUniqIds = [];
      sdLoadedRows = [];
      sdLoadedUniqIds = [];
      sdRenderedCount = 0;
      sdTotalMatched = 0;
      sdHasMore = false;
    }

    const startOffset = isAppend ? sdAllLoadedRows.length : 0;
    const estimatedTotal = isAppend && sdTotalMatched > 0
      ? Math.min(sdTotalMatched, startOffset + SD_BATCH_LIMIT)
      : (startOffset + SD_BATCH_LIMIT);

    setSdEmptyStateVisible(false);
    setSdInquiryState(true);
    updateSdRealProgress(startOffset, estimatedTotal, 'Menghubungi qmaps-server...');

    try {
      const sdQuery = new URLSearchParams({
        amo: getSingleApiParam('amo', 'ALL'),
        wh: getSingleApiParam('wh', 'ALL'),
        region: getSingleApiParam('region', 'ALL'),
        salesMan: getSingleApiParam('salesMan', ''),
        program: getSingleApiParam('program', 'ALL'),
        reward: getSingleApiParam('reward', 'ALL'),
        custId: getSingleApiParam('custId', ''),
        custName: getSingleApiParam('custName', ''),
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
        populateSdMultiFilter('amo', res.filterOptions.amo || []);
        populateSdMultiFilter('wh', res.filterOptions.wh || []);
        populateSdMultiFilter('region', res.filterOptions.region || []);
        populateSdMultiFilter('program', res.filterOptions.program || []);
        populateSdMultiFilter('reward', res.filterOptions.reward || []);
        if (Array.isArray(res.filterOptions.salesman)) populateSdMultiFilter('salesMan', res.filterOptions.salesman);
        if (Array.isArray(res.filterOptions.custId)) populateSdMultiFilter('custId', res.filterOptions.custId);
        if (Array.isArray(res.filterOptions.custName)) populateSdMultiFilter('custName', res.filterOptions.custName);
        sdFilterOptionsLoaded = true;
      }

      const newRows = Array.isArray(res.rows) ? res.rows : [];
      const newUniqIds = Array.isArray(res.uniqIds) ? res.uniqIds : [];
      sdAllLoadedRows = sdAllLoadedRows.concat(newRows);
      sdAllLoadedUniqIds = sdAllLoadedUniqIds.concat(newUniqIds);

      // Isi opsi dropdown Salesman, Customer & Company otomatis dari hasil data yang dimuat
      populateRowBasedMultiFilters(sdAllLoadedRows);

      const filtered = applyClientMultiFilters(sdAllLoadedRows, sdAllLoadedUniqIds);
      sdLoadedRows = filtered.rows;
      sdLoadedUniqIds = filtered.uniqIds;

      sdTotalMatched = Number(res.totalMatched) || sdAllLoadedRows.length;
      sdHasMore = Boolean(res.hasMore);

      const colWidths = sdHeaders.map(getSdColWidth);
      const totalTableWidth = 36 + colWidths.reduce((a, b) => a + b, 0);

      const tbl = document.getElementById('salesDetailTable');
      const thead = document.getElementById('salesDetailTableHead');
      if (tbl) tbl.style.width = `${totalTableWidth}px`;
      if (thead) {
        thead.innerHTML = `
          <tr>
            <th style="width:36px;min-width:36px;max-width:36px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] align-middle">No</th>
            ${sdHeaders.map((h, i) => {
              const w = colWidths[i];
              return `<th style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-300 px-1.5 py-1.5 text-center whitespace-normal break-words leading-tight align-middle" title="${escapeHtml(h)}">${escapeHtml(h)}</th>`;
            }).join('')}
          </tr>
        `;
      }

      if (!isAppend) {
        const sb = document.getElementById('sdScrollContainer');
        if (sb) sb.scrollTop = 0;
        sdRenderedCount = 0;
      }

      window.renderSalesDetailTable(!isAppend);
      updateAddInquiryButtonState();
      updateSdRealProgress(sdAllLoadedRows.length, Math.max(1, sdAllLoadedRows.length), 'Selesai!');
      await new Promise(r => setTimeout(r, 100));

      if (typeof showToast === 'function') {
        if (sdHasMore) {
          showToast(`Menampilkan ${sdLoadedRows.length.toLocaleString('id-ID')} baris tersaring. Klik "Additional Inquiry" untuk menarik 5.000 baris berikutnya.`, 'info');
        } else {
          showToast(`Total ${sdLoadedRows.length.toLocaleString('id-ID')} baris program berhasil dimuat.`, 'success');
        }
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      setSdInquiryState(false);
    }
  };

  // =========================================================================
  // LAZY LOAD RENDER PER 50 BARIS (POLOS TANPA WARNA)
  // =========================================================================
  function buildSdRowHtml(i, colWidths) {
    const r = sdLoadedRows[i] || [];
    let cells = '';
    for (let cIdx = 0; cIdx < sdHeaders.length; cIdx++) {
      const val = r[cIdx] ?? '';
      const valStr = String(val);
      const headerNorm = String(sdHeaders[cIdx] || '').trim().toUpperCase();
      const w = colWidths[cIdx];
      const isLink = /^https?:\/\//i.test(valStr.trim());
      const linkLabel = (headerNorm === 'PDF' || headerNorm === 'GENERATEPDF') ? 'Lihat PDF' : 'Lihat Foto';
      const isTimestamp = normHeader(sdHeaders[cIdx]).includes('TIMESTAMP');
      const cellContent = isLink
        ? `<a href="${escapeHtml(valStr.trim())}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="text-blue-600 underline">${linkLabel}</a>`
        : escapeHtml(valStr || '-');
      cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-1.5 py-0.5 ${isTimestamp ? 'whitespace-nowrap' : 'truncate'} text-slate-700" title="${escapeHtml(valStr || '-')}">${cellContent}</td>`;
    }
    return `
      <tr ondblclick="openProgramDetailEditModal(${i})" class="bg-white hover:bg-slate-50 cursor-pointer" title="Double-click untuk Edit">
        <td style="width:36px;min-width:36px;max-width:36px;" class="border-r border-slate-200 px-1 py-0.5 text-center sticky left-0 z-10 bg-white font-semibold text-slate-600">${i + 1}</td>
        ${cells}
      </tr>
    `;
  }

  function appendNextSdRows(batchSize = SD_RENDER_BATCH) {
    const tbody = document.getElementById('salesDetailTableBody');
    if (!tbody || sdRenderedCount >= sdLoadedRows.length) return;

    const oldSentinel = document.getElementById('sdLazySentinel');
    if (oldSentinel) oldSentinel.remove();

    const colWidths = sdHeaders.map(getSdColWidth);
    const endIdx = Math.min(sdLoadedRows.length, sdRenderedCount + batchSize);
    let html = '';
    for (let i = sdRenderedCount; i < endIdx; i++) {
      html += buildSdRowHtml(i, colWidths);
    }
    sdRenderedCount = endIdx;

    if (html) tbody.insertAdjacentHTML('beforeend', html);

    if (sdRenderedCount < sdLoadedRows.length) {
      const colCount = (sdHeaders.length || 1) + 1;
      tbody.insertAdjacentHTML('beforeend', `
        <tr id="sdLazySentinel">
          <td colspan="${colCount}" class="py-2 text-center text-[10px] font-semibold text-slate-500 bg-white">
            Scroll ke bawah untuk menampilkan 50 baris berikutnya (${(sdLoadedRows.length - sdRenderedCount).toLocaleString('id-ID')} baris tersisa)...
          </td>
        </tr>
      `);
    }

    updateAddInquiryButtonState();
  }

  window.onSalesDetailScroll = function () {
    const scrollBox = document.getElementById('sdScrollContainer');
    if (!scrollBox || sdRenderedCount >= sdLoadedRows.length) return;
    const nearBottom = scrollBox.scrollTop + scrollBox.clientHeight >= scrollBox.scrollHeight - 160;
    if (nearBottom) {
      appendNextSdRows(SD_RENDER_BATCH);
    }
  };

  window.renderSalesDetailTable = function (reset = true) {
    const tbody = document.getElementById('salesDetailTableBody');
    if (!tbody) return;

    const colCount = (sdHeaders.length || 1) + 1;
    if (sdLoadedRows.length === 0) {
      sdRenderedCount = 0;
      tbody.innerHTML = `<tr><td colspan="${colCount}" class="py-10 text-center text-slate-400">Tidak ada data program di qmaps-server yang cocok dengan filter.</td></tr>`;
      return;
    }

    if (reset) {
      tbody.innerHTML = '';
      sdRenderedCount = 0;
      appendNextSdRows(SD_RENDER_BATCH);
    } else {
      const keepCount = Math.max(SD_RENDER_BATCH, sdRenderedCount);
      tbody.innerHTML = '';
      sdRenderedCount = 0;
      appendNextSdRows(keepCount);
    }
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

          try {
            const proxyUrl = `/api/proxy-pdf?url=${encodeURIComponent(item.rawUrl)}`;
            const proxyResp = await fetch(proxyUrl, { cache: 'no-store' });
            if (proxyResp.ok) {
              const buf = await proxyResp.arrayBuffer();
              if (buf.byteLength > 100) pdfBytes = new Uint8Array(buf);
            }
          } catch (e) {}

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