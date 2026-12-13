// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SALESMAN DETAIL VIEW (MONTHLY JSON)
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;

  const srState = {
    monthCache: {},          // Cache per 'YYYY-MM'
    manifestMonths: null,    // Daftar bulan dari data/sales_manifest.json
    filteredRecords: [],
    loadedCount: 0,
    pageSize: 10000,         // Per 10.000 rows
    hasQueried: false,
    renderToken: 0,
    multiFilters: {
      wh: new Set(),
      ch: new Set(),
      region: new Set(),
      factory: new Set(),
      brand: new Set(),
      fam: new Set()
    },
    optionsCache: {
      wh: [],
      ch: [],
      region: [],
      factory: [],
      brand: [],
      fam: []
    }
  };

  const RAW_HEADERS_12 = [
    "Ws. Name", "CH", "Region", "Sales Date", "Customer Code",
    "Customer Name", "Brand", "Sales Qty.", "Sales Price", "Bio",
    "FACTORY", "FAM"
  ];

  // =========================================================================
  // EFEK SUARA "WAKEUP" MILIK USER (wakeup.mp3) SAAT DATA SELESAI TAMPIL
  // =========================================================================
  function ensureWakeupAudioEl() {
    let el = document.getElementById('srWakeupSfx');
    if (!el) {
      document.body.insertAdjacentHTML('beforeend', `
        <audio id="srWakeupSfx" preload="auto">
          <source src="wakeup.mp3" type="audio/mpeg">
          <source src="/wakeup.mp3" type="audio/mpeg">
          <source src="qmaps/wakeup.mp3" type="audio/mpeg">
          <source src="wakeup.wav" type="audio/wav">
          <source src="wakeup.ogg" type="audio/ogg">
        </audio>
      `);
      el = document.getElementById('srWakeupSfx');
    }
    return el;
  }

  function playWakeupSynthFallback() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;

      const notes = [
        { freq: 523.25, start: 0.00, dur: 0.28, peak: 0.14 }, // C5
        { freq: 659.25, start: 0.08, dur: 0.30, peak: 0.15 }, // E5
        { freq: 783.99, start: 0.16, dur: 0.34, peak: 0.16 }, // G5
        { freq: 1046.50, start: 0.24, dur: 0.65, peak: 0.19 } // C6
      ];

      notes.forEach(n => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);

        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    } catch (_) {}
  }

  function playRetrieveDoneWakeup() {
    const audioEl = ensureWakeupAudioEl();
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.volume = 0.85;
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => playWakeupSynthFallback());
        }
        return;
      } catch (_) {}
    }
    playWakeupSynthFallback();
  }

  function showLoadingOverlay(show) {
    const overlay = document.getElementById('srRepLoadingOverlay');
    if (!overlay) return;
    if (show) {
      overlay.classList.remove('hidden');
      overlay.style.display = 'flex';
    } else {
      overlay.classList.add('hidden');
      overlay.style.display = 'none';
    }
  }

  function normalizeRow(raw, headersRef = RAW_HEADERS_12) {
    if (!raw) return null;
    if (Array.isArray(raw)) {
      const obj = {};
      headersRef.forEach((h, idx) => { obj[h] = raw[idx]; });
      return obj;
    }
    return raw;
  }

  function pickField(row, candidates, fallback = '-') {
    if (!row || typeof row !== 'object') return fallback;
    for (const key of candidates) {
      if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
        return row[key];
      }
    }
    return fallback;
  }

  function formatSalesDateDisplay(row) {
    const raw = String(pickField(row, ['Sales Date', 'sales_date', 'Date'], '')).trim();
    if (!raw) return '-';

    const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
    }

    const slashMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (slashMatch) {
      const p1 = Number(slashMatch[1]);
      const p2 = Number(slashMatch[2]);
      const yyyy = slashMatch[3];
      const fileMonth = Number(row._fileMonth || 0);

      let day = p1;
      let month = p2;

      if (p1 > 12) {
        day = p1; month = p2;
      } else if (p2 > 12) {
        month = p1; day = p2;
      } else if (fileMonth && p1 === fileMonth && p2 !== fileMonth) {
        month = p1; day = p2;
      } else if (fileMonth && p2 === fileMonth && p1 !== fileMonth) {
        day = p1; month = p2;
      } else {
        month = p1; day = p2;
      }

      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${yyyy}`;
    }

    return raw;
  }

  function toIsoDateComparable(row) {
    const disp = formatSalesDateDisplay(row);
    const m = disp.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
  }

  function getTodayIsoString() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function getMonthKeysInRange(dateFromIso, dateToIso) {
    const startIso = dateFromIso || getTodayIsoString();
    const endIso = dateToIso || startIso;
    const [sY, sM] = startIso.split('-').map(Number);
    const [eY, eM] = endIso.split('-').map(Number);
    if (!sY || !sM || !eY || !eM) return [startIso.slice(0, 7)];

    const keys = [];
    let curY = sY;
    let curM = sM;
    while (curY < eY || (curY === eY && curM <= eM)) {
      keys.push(`${curY}-${String(curM).padStart(2, '0')}`);
      curM++;
      if (curM > 12) {
        curM = 1;
        curY++;
      }
      if (keys.length > 60) break;
    }
    return keys;
  }

  function formatBioNumber(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatPercent(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  }

  const TABLE_COLUMNS = [
    { label: 'Sales Date', width: '95px', align: 'center', getVal: r => formatSalesDateDisplay(r) },
    { label: 'Ws. Name', width: '135px', align: 'left', getVal: r => pickField(r, ['Ws. Name']) },
    { label: 'CH', width: '85px', align: 'center', getVal: r => pickField(r, ['CH']) },
    { label: 'Region', width: '80px', align: 'center', getVal: r => pickField(r, ['Region']) },
    { label: 'Customer Code', width: '115px', align: 'center', getVal: r => pickField(r, ['Customer Code']) },
    { label: 'Customer Name', width: '190px', align: 'left', getVal: r => pickField(r, ['Customer Name']) },
    { label: 'Brand', width: '195px', align: 'left', getVal: r => pickField(r, ['Brand']) },
    { label: 'Sales Qty.', width: '95px', align: 'right', isNum: true, getVal: r => Number(pickField(r, ['Sales Qty.'], 0)) || 0 },
    { label: 'Sales Price', width: '135px', align: 'right', isCurrency: true, getVal: r => Number(pickField(r, ['Sales Price'], 0)) || 0 },
    { label: 'Bio', width: '95px', align: 'center', getVal: r => pickField(r, ['Bio']) },
    { label: 'FACTORY', width: '110px', align: 'center', getVal: r => pickField(r, ['FACTORY']) },
    { label: 'FAM', width: '110px', align: 'center', getVal: r => pickField(r, ['FAM']) }
  ];

  // =========================================================================
  // KOMPONEN MULTI-SELECT CHECKLIST DROPDOWN
  // =========================================================================
  function buildMultiSelectHtml(filterKey, label, isHighlight = false) {
    const bgCls = isHighlight ? 'bg-[#FFF9DB] border-amber-400 font-bold' : 'bg-white border-slate-300';
    return `
      <div class="flex items-center gap-1.5 relative" data-ms-wrap="${filterKey}">
        <label class="w-20 text-right font-semibold text-slate-700 shrink-0 truncate" title="${label}">${label}</label>
        <div class="relative w-full">
          <button type="button" id="srMsBtn_${filterKey}" onclick="toggleSrMultiDropdown('${filterKey}', event)"
            class="w-full px-1.5 py-0.5 ${bgCls} border rounded-xs text-left text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate">
            <span id="srMsLabel_${filterKey}" class="truncate">ALL</span>
            <span class="text-[8px] text-slate-500 shrink-0">▾</span>
          </button>

          <div id="srMsPanel_${filterKey}" onclick="event.stopPropagation()"
            class="hidden absolute left-0 mt-0.5 w-56 max-h-64 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
            <div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 space-y-1">
              <input type="text" id="srMsSearch_${filterKey}" oninput="renderSrMultiOptions('${filterKey}')"
                placeholder="Cari ${label}..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] focus:outline-none focus:border-blue-500" />
              <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                <button type="button" onclick="selectAllSrMulti('${filterKey}', true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button>
                <button type="button" onclick="selectAllSrMulti('${filterKey}', false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button>
              </div>
            </div>
            <div id="srMsList_${filterKey}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div>
          </div>
        </div>
      </div>
    `;
  }

  window.toggleSrMultiDropdown = function (filterKey, e) {
    if (e) e.stopPropagation();
    const targetPanel = document.getElementById(`srMsPanel_${filterKey}`);
    const willOpen = targetPanel && targetPanel.classList.contains('hidden');

    document.querySelectorAll('[id^="srMsPanel_"]').forEach(p => {
      p.classList.add('hidden');
      p.classList.remove('flex');
    });

    if (willOpen && targetPanel) {
      targetPanel.classList.remove('hidden');
      targetPanel.classList.add('flex');
      window.renderSrMultiOptions(filterKey);
      setTimeout(() => document.getElementById(`srMsSearch_${filterKey}`)?.focus(), 40);
    }
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ms-wrap]')) {
      document.querySelectorAll('[id^="srMsPanel_"]').forEach(p => {
        p.classList.add('hidden');
        p.classList.remove('flex');
      });
    }
  });

  function updateSrMultiButtonLabel(filterKey) {
    const lblEl = document.getElementById(`srMsLabel_${filterKey}`);
    if (!lblEl) return;
    const selected = Array.from(srState.multiFilters[filterKey] || []);
    if (selected.length === 0) {
      lblEl.textContent = 'ALL';
    } else if (selected.length === 1) {
      lblEl.textContent = selected[0];
    } else {
      lblEl.textContent = `${selected.length} dipilih (${selected[0]}...)`;
    }
  }

  window.toggleSrMultiOption = function (filterKey, val, checked) {
    const set = srState.multiFilters[filterKey];
    if (!set) return;
    if (checked) set.add(val);
    else set.delete(val);
    updateSrMultiButtonLabel(filterKey);
  };

  window.selectAllSrMulti = function (filterKey, selectAll) {
    const set = srState.multiFilters[filterKey];
    if (!set) return;
    set.clear();
    if (selectAll) {
      (srState.optionsCache[filterKey] || []).forEach(v => set.add(v));
    }
    updateSrMultiButtonLabel(filterKey);
    window.renderSrMultiOptions(filterKey);
  };

  window.renderSrMultiOptions = function (filterKey) {
    const listEl = document.getElementById(`srMsList_${filterKey}`);
    if (!listEl) return;
    const q = (document.getElementById(`srMsSearch_${filterKey}`)?.value || '').trim().toLowerCase();
    const opts = (srState.optionsCache[filterKey] || []).filter(v => !q || v.toLowerCase().includes(q));
    const selectedSet = srState.multiFilters[filterKey] || new Set();

    if (opts.length === 0) {
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Klik Inquiry dulu / tidak ada opsi</div>`;
      return;
    }

    listEl.innerHTML = opts.map(v => {
      const checkedAttr = selectedSet.has(v) ? 'checked' : '';
      const escapedVal = v.replace(/"/g, '&quot;');
      return `
        <label class="flex items-center gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none">
          <input type="checkbox" ${checkedAttr} onchange="toggleSrMultiOption('${filterKey}', this.value, this.checked)" value="${escapedVal}" class="rounded-xs accent-[#3A5F85]" />
          <span class="truncate text-slate-700" title="${escapedVal}">${escapedVal}</span>
        </label>
      `;
    }).join('');
  };

  // =========================================================================
  // INJECT & RESET TAMPILAN
  // =========================================================================
  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    const todayStr = getTodayIsoString();
    const section = document.createElement('section');
    section.id = 'tab-salesreport';
    section.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] font-extrabold text-[#2B547E]">📈 Salesman Detail View</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="srRepInquiryBtn" onclick="runSalesReportInquiry(false)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="srRepInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="exportSalesReportCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="resetSalesDetailViewState(); switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box 2 Baris x 5 Kolom -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1 text-[10px] shrink-0">
        <!-- Baris 1 -->
        ${buildMultiSelectHtml('wh', 'Ws. Name', true)}
        ${buildMultiSelectHtml('region', 'Region', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label>
          <input type="text" id="srRepFilterCust" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Customer Code..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        ${buildMultiSelectHtml('factory', 'FACTORY', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label>
          <input type="date" id="srRepFilterDateFrom" value="${todayStr}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
        </div>

        <!-- Baris 2 -->
        ${buildMultiSelectHtml('ch', 'CH', true)}
        ${buildMultiSelectHtml('brand', 'Brand', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label>
          <input type="text" id="srRepFilterCompany" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Customer Name..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        ${buildMultiSelectHtml('fam', 'FAM', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label>
          <input type="date" id="srRepFilterDateTo" value="${todayStr}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
        </div>
      </div>

      <!-- UNIFIED EXECUTIVE SUMMARY & VISUAL GRAPHICS PANEL -->
      <div class="bg-white border border-slate-300 rounded-xs p-2 flex flex-col gap-1.5 text-[10px] shrink-0 shadow-2xs">
        <!-- Strip Atas: 4 Metrik Utama -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pb-1.5 border-b border-slate-200">
          <div class="bg-[#F8FAFC] border border-slate-200 rounded-xs px-2 py-1 flex items-center justify-between gap-1">
            <span class="font-bold text-slate-500 truncate">TOTAL VOLUME BIO</span>
            <span id="srRepKpiBio" class="font-mono font-extrabold text-teal-700 text-[11px] shrink-0">0,00</span>
          </div>
          <div class="bg-[#F8FAFC] border border-slate-200 rounded-xs px-2 py-1 flex items-center justify-between gap-1">
            <span class="font-bold text-slate-500 truncate">TOTAL VOLUME PACK</span>
            <span id="srRepKpiPack" class="font-mono font-extrabold text-blue-700 text-[11px] shrink-0">0</span>
          </div>
          <div class="bg-[#F8FAFC] border border-slate-200 rounded-xs px-2 py-1 flex items-center justify-between gap-1">
            <span class="font-bold text-slate-500 truncate">TOTAL AMOUNT</span>
            <span id="srRepKpiAmt" class="font-mono font-extrabold text-emerald-700 text-[11px] shrink-0">Rp 0</span>
          </div>
          <div class="bg-[#F8FAFC] border border-slate-200 rounded-xs px-2 py-1 flex items-center justify-between gap-1">
            <span class="font-bold text-slate-500 truncate">PRODUCT ITEM</span>
            <span id="srRepKpiProdItem" class="font-mono font-extrabold text-indigo-700 text-[11px] shrink-0">0</span>
          </div>
        </div>

        <!-- Baris Grafik Terpadu (3 Kolom: Pie Chart Factory | Brand Breakdown | Combo Bar + Line Daily Trend) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-2 items-stretch">
          <!-- 1. Factory Contribution (PIE CHART) -->
          <div class="lg:col-span-3 bg-[#F8FAFC] border border-slate-200 rounded-xs px-2.5 py-1.5 flex flex-col justify-between">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-[#2B547E] tracking-wide uppercase text-[9.5px]">Factory Contribution (Bio)</span>
            </div>
            <div class="flex items-center gap-2.5 my-auto pt-1">
              <div id="srRepFactoryPieBox" class="w-16 h-16 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 36 36" class="w-16 h-16 -rotate-90">
                  <circle cx="18" cy="18" r="14" fill="transparent" stroke="#E2E8F0" stroke-width="7"></circle>
                </svg>
              </div>
              <div class="flex-1 min-w-0 space-y-1 text-[9.5px]">
                <div class="flex items-center justify-between gap-1">
                  <span class="flex items-center gap-1 font-bold text-slate-700"><span class="w-2 h-2 rounded-full bg-sky-600 inline-block"></span>TSPM</span>
                  <span id="srRepPieTspmText" class="font-mono font-extrabold text-sky-700">0,00 (0,0%)</span>
                </div>
                <div class="flex items-center justify-between gap-1">
                  <span class="flex items-center gap-1 font-bold text-slate-700"><span class="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>PARTNER</span>
                  <span id="srRepPiePartnerText" class="font-mono font-extrabold text-amber-600">0,00 (0,0%)</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 2. Brand Family Summary & Share Chart (ESSE, JUARA, OTHER TSPM, WIN, CLIMAX, OTHER PARTNER) -->
          <div class="lg:col-span-4 bg-[#F8FAFC] border border-slate-200 rounded-xs px-2.5 py-1.5 flex flex-col justify-between">
            <div class="flex items-center justify-between mb-1">
              <span class="font-extrabold text-[#2B547E] tracking-wide uppercase text-[9.5px]">Volume &amp; Share By Brand (Bio)</span>
              <span class="text-[8.5px] text-slate-400 font-semibold">Bio / %</span>
            </div>
            <div id="srRepBrandChartBox" class="grid grid-cols-1 gap-y-0.5 text-[9px]">
              <div class="text-slate-400 text-center py-2">Klik Inquiry untuk menampilkan grafik...</div>
            </div>
          </div>

          <!-- 3. Daily Volume Trend (Combo Bar + Line Trend + Tanggal di Bawah) -->
          <div class="lg:col-span-5 bg-[#F8FAFC] border border-slate-200 rounded-xs px-2.5 py-1.5 flex flex-col justify-between">
            <div class="flex items-center justify-between mb-0.5">
              <span class="font-extrabold text-[#2B547E] tracking-wide uppercase text-[9.5px]">Daily Volume Trend (Bar + Line Bio)</span>
              <span id="srRepTrendRangeLabel" class="text-[8.5px] font-mono text-slate-500">-</span>
            </div>
            <div id="srRepDailyChartBox" class="w-full h-[76px] flex items-center justify-center">
              <span class="text-[9px] text-slate-400">Menunggu data Inquiry...</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Header Bar & Additional Inquiry (Per 10.000 rows) -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Salesman Detail</span>
          <span id="srRepShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-blue-700">
            ※ Data is retrieved upto 10,000 rows. Click "Add Inquiry" if total count is more than 10,000 rows.
          </span>
          <button type="button" id="srRepAddInquiryBtn" disabled onclick="runSalesReportInquiry(true)"
            class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">
            Additional Inquiry (+10,000)
          </button>
        </div>
      </div>

      <!-- Frame Tabel Utama + Retrieve Loading Overlay -->
      <div class="relative w-full flex-1 min-h-[220px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srRepLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="relative w-20 h-20 flex items-center justify-center">
            <div class="absolute inset-0 rounded-full border-4 border-sky-200/70 border-t-[#0284C7] border-r-[#22C55E] animate-spin shadow-[0_0_15px_rgba(14,165,233,0.35)]"></div>
            <svg viewBox="0 0 100 100" class="w-14 h-14 drop-shadow-[0_0_8px_rgba(34,211,238,0.65)] animate-pulse" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="srQHexBlue" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#38BDF8"/>
                  <stop offset="50%" stop-color="#0284C7"/>
                  <stop offset="100%" stop-color="#1E3A8A"/>
                </linearGradient>
                <linearGradient id="srQTailGreen" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#86EFAC"/>
                  <stop offset="50%" stop-color="#22C55E"/>
                  <stop offset="100%" stop-color="#15803D"/>
                </linearGradient>
              </defs>
              <circle cx="50" cy="50" r="44" fill="#0F172A" stroke="#38BDF8" stroke-width="2" stroke-dasharray="10 4 3 4"/>
              <polygon points="35,20 65,20 80,35 80,65 65,80 35,80 20,65 20,35" fill="none" stroke="url(#srQHexBlue)" stroke-width="7" stroke-linejoin="round"/>
              <polygon points="38,27 62,27 73,38 73,62 62,73 38,73 27,62 27,38" fill="none" stroke="#7DD3FC" stroke-width="1.5"/>
              <polygon points="48,50 58,50 86,78 76,86" fill="url(#srQTailGreen)" stroke="#DCFCE7" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
          </div>

          <span id="srRepLoadingText" class="text-[11px] font-extrabold text-[#2B547E] tracking-wide">Retrieving Sales Detail...</span>

          <div class="w-56 space-y-1 text-center">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="srRepLoadingRowCounter" class="text-slate-700">0 / 0 rows</span>
              <span id="srRepLoadingPercentText" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="srRepLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E] transition-all duration-100" style="width: 0%;"></div>
            </div>
          </div>
        </div>

        <div class="w-full h-full overflow-x-scroll overflow-y-scroll">
          <table class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="srRepTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="srRepTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td colspan="${TABLE_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(section);
    renderTableHeader();
    ensureWakeupAudioEl();
  }

  function renderTableHeader() {
    const thead = document.getElementById('srRepTableHead');
    if (!thead) return;
    thead.innerHTML = `<tr>${TABLE_COLUMNS.map(col =>
      `<th style="width:${col.width};min-width:${col.width};text-align:${col.align};" class="px-2 py-1.5 border-r border-slate-300">${col.label}</th>`
    ).join('')}</tr>`;
  }

  // =========================================================================
  // RENDER GRAFIK TERPADU: PIE CHART + BRAND BARS + COMBO BAR & LINE TREND
  // =========================================================================
  function renderUnifiedAnalyticsCharts(metrics) {
    const {
      sumBio, sumTspm, sumPartner,
      sumEsse, sumJuara, sumOtherTspm,
      sumWin, sumClimax, sumOtherPartner,
      dailyBioMap
    } = metrics;

    // 1. Factory Contribution PIE CHART (SVG)
    const factoryTotal = (sumTspm + sumPartner) || sumBio || 0;
    const pctTspm = factoryTotal > 0 ? (sumTspm / factoryTotal) * 100 : 0;
    const pctPartner = factoryTotal > 0 ? (sumPartner / factoryTotal) * 100 : 0;

    const pieBox = document.getElementById('srRepFactoryPieBox');
    const tspmTxt = document.getElementById('srRepPieTspmText');
    const partnerTxt = document.getElementById('srRepPiePartnerText');

    if (tspmTxt) tspmTxt.textContent = `${formatBioNumber(sumTspm)} (${formatPercent(pctTspm)})`;
    if (partnerTxt) partnerTxt.textContent = `${formatBioNumber(sumPartner)} (${formatPercent(pctPartner)})`;

    if (pieBox) {
      if (factoryTotal <= 0) {
        pieBox.innerHTML = `
          <svg viewBox="0 0 36 36" class="w-16 h-16 -rotate-90">
            <circle cx="18" cy="18" r="9" fill="transparent" stroke="#E2E8F0" stroke-width="18"></circle>
          </svg>
        `;
      } else {
        const radius = 9;
        const circumference = 2 * Math.PI * radius;
        const tspmLen = (pctTspm / 100) * circumference;
        const partnerLen = (pctPartner / 100) * circumference;

        pieBox.innerHTML = `
          <svg viewBox="0 0 36 36" class="w-16 h-16 -rotate-90 drop-shadow-2xs">
            <title>TSPM: ${formatBioNumber(sumTspm)} (${formatPercent(pctTspm)}) | PARTNER: ${formatBioNumber(sumPartner)} (${formatPercent(pctPartner)})</title>
            <circle cx="18" cy="18" r="${radius}" fill="transparent" stroke="#F59E0B" stroke-width="18"
              stroke-dasharray="${partnerLen.toFixed(2)} ${circumference.toFixed(2)}"
              stroke-dashoffset="${(-tspmLen).toFixed(2)}"></circle>
            <circle cx="18" cy="18" r="${radius}" fill="transparent" stroke="#0284C7" stroke-width="18"
              stroke-dasharray="${tspmLen.toFixed(2)} ${circumference.toFixed(2)}"
              stroke-dashoffset="0"></circle>
            <circle cx="18" cy="18" r="17.2" fill="none" stroke="#FFFFFF" stroke-width="0.8"></circle>
          </svg>
        `;
      }
    }

    // 2. Brand Family Summary & Horizontal Bars (Urutan: ESSE -> JUARA -> OTHER TSPM -> WIN -> CLIMAX -> OTHER PARTNER)
    const brandBox = document.getElementById('srRepBrandChartBox');
    if (brandBox) {
      const items = [
        { name: 'ESSE', val: sumEsse, color: 'bg-sky-600' },
        { name: 'JUARA', val: sumJuara, color: 'bg-blue-500' },
        { name: 'OTHER TSPM', val: sumOtherTspm, color: 'bg-cyan-600' },
        { name: 'WIN', val: sumWin, color: 'bg-amber-500' },
        { name: 'CLIMAX', val: sumClimax, color: 'bg-orange-500' },
        { name: 'OTHER PARTNER', val: sumOtherPartner, color: 'bg-rose-500' }
      ];
      const baseTotal = sumBio || 1;
      brandBox.innerHTML = items.map(it => {
        const pct = sumBio > 0 ? (it.val / baseTotal) * 100 : 0;
        return `
          <div class="flex items-center gap-1.5 min-w-0 leading-tight">
            <span class="w-[86px] font-bold text-slate-600 truncate shrink-0" title="${it.name}">${it.name}</span>
            <div class="flex-1 h-2 bg-slate-200/80 rounded-xs overflow-hidden">
              <div class="h-full ${it.color} transition-all duration-300" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="w-12 text-right font-mono font-extrabold text-slate-800 shrink-0">${formatBioNumber(it.val)}</span>
            <span class="w-9 text-right font-mono text-slate-500 shrink-0">(${pct.toFixed(0)}%)</span>
          </div>
        `;
      }).join('');
    }

    // 3. Daily Volume Trend: Combo Bar + Line Trend + Tanggal di Bawah
    const dailyBox = document.getElementById('srRepDailyChartBox');
    const trendLbl = document.getElementById('srRepTrendRangeLabel');
    if (dailyBox) {
      const sortedDates = Object.keys(dailyBioMap || {}).sort();
      if (sortedDates.length === 0) {
        if (trendLbl) trendLbl.textContent = '-';
        dailyBox.innerHTML = `<span class="text-[9px] text-slate-400">Tidak ada data harian</span>`;
      } else {
        const firstD = sortedDates[0].split('-').reverse().join('/');
        const lastD = sortedDates[sortedDates.length - 1].split('-').reverse().join('/');
        if (trendLbl) trendLbl.textContent = `${firstD} - ${lastD} (${sortedDates.length}d)`;

        const n = sortedDates.length;
        const maxVal = Math.max(...sortedDates.map(d => dailyBioMap[d] || 0), 0.01);

        const svgW = Math.max(260, n * 24);
        const svgH = 74;
        const padLeft = 8;
        const padRight = 8;
        const padTop = 10;
        const padBottom = 16;
        const chartW = svgW - padLeft - padRight;
        const chartH = svgH - padTop - padBottom;
        const slotW = chartW / n;
        const barW = Math.min(16, Math.max(4, slotW * 0.56));
        const labelStep = n <= 12 ? 1 : (n <= 20 ? 2 : 3);

        const points = sortedDates.map((d, idx) => {
          const val = dailyBioMap[d] || 0;
          const cx = padLeft + idx * slotW + slotW / 2;
          const barH = Math.max(2, (val / maxVal) * chartH);
          const cy = padTop + (chartH - barH);
          const ddmm = `${d.slice(8, 10)}/${d.slice(5, 7)}`;
          const fullDate = d.split('-').reverse().join('/');
          return { d, val, cx, cy, barH, ddmm, fullDate, idx };
        });

        const polylineStr = points.map(p => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');

        const barsSvg = points.map(p => `
          <rect x="${(p.cx - barW / 2).toFixed(1)}" y="${p.cy.toFixed(1)}" width="${barW.toFixed(1)}" height="${p.barH.toFixed(1)}"
            rx="1" fill="#BAE6FD" stroke="#38BDF8" stroke-width="0.6">
            <title>${p.fullDate}: ${formatBioNumber(p.val)} Bio</title>
          </rect>
        `).join('');

        const lineSvg = points.length > 1
          ? `<polyline fill="none" stroke="#0284C7" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${polylineStr}" />`
          : '';

        const dotsSvg = points.map(p => `
          <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="2.3" fill="#0F172A" stroke="#38BDF8" stroke-width="1">
            <title>${p.fullDate}: ${formatBioNumber(p.val)} Bio</title>
          </circle>
        `).join('');

        const labelsSvg = points.map(p => {
          const showLbl = (p.idx % labelStep === 0) || (p.idx === n - 1);
          if (!showLbl) return '';
          return `<text x="${p.cx.toFixed(1)}" y="${svgH - 3}" text-anchor="middle" font-size="7.5" font-family="monospace" font-weight="700" fill="#475569">${p.ddmm}</text>`;
        }).join('');

        dailyBox.innerHTML = `
          <svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none" class="w-full h-full overflow-visible">
            <line x1="${padLeft}" y1="${padTop + chartH}" x2="${svgW - padRight}" y2="${padTop + chartH}" stroke="#CBD5E1" stroke-width="0.8" />
            ${barsSvg}
            ${lineSvg}
            ${dotsSvg}
            ${labelsSvg}
          </svg>
        `;
      }
    }
  }

  function setRetrieveProgress(pct, currentRow, totalRow, statusMsg = null) {
    const bar = document.getElementById('srRepLoadingProgressBar');
    const pctEl = document.getElementById('srRepLoadingPercentText');
    const cntEl = document.getElementById('srRepLoadingRowCounter');
    const txtEl = document.getElementById('srRepLoadingText');
    if (bar) bar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
    if (cntEl) cntEl.textContent = `${currentRow.toLocaleString('id-ID')} / ${totalRow.toLocaleString('id-ID')} rows`;
    if (txtEl && statusMsg) txtEl.textContent = statusMsg;
  }

  function rebuildChecklistOptionsFromRecords(records) {
    const sets = {
      wh: new Set(),
      ch: new Set(),
      region: new Set(),
      factory: new Set(),
      brand: new Set(),
      fam: new Set()
    };

    records.forEach(r => {
      const addVal = (setObj, val) => {
        const s = String(val || '').trim();
        if (s && s !== '-') setObj.add(s);
      };
      addVal(sets.wh, pickField(r, ['Ws. Name'], ''));
      addVal(sets.ch, pickField(r, ['CH'], ''));
      addVal(sets.region, pickField(r, ['Region'], ''));
      addVal(sets.factory, pickField(r, ['FACTORY'], ''));
      addVal(sets.brand, pickField(r, ['Brand'], ''));
      addVal(sets.fam, pickField(r, ['FAM'], ''));
    });

    Object.keys(sets).forEach(k => {
      srState.optionsCache[k] = Array.from(sets[k]).sort();
    });
  }

  async function loadManifestIfNeeded() {
    if (srState.manifestMonths !== null) return srState.manifestMonths;
    const urls = ['data/sales_manifest.json', './data/sales_manifest.json', '/qmaps/data/sales_manifest.json'];
    for (const u of urls) {
      try {
        const res = await fetch(`${u}?_t=${Date.now()}`);
        if (res.ok) {
          const json = await res.json();
          const list = Array.isArray(json) ? json : (json.months || json.files || Object.keys(json.summary || {}));
          if (Array.isArray(list) && list.length > 0) {
            srState.manifestMonths = list.map(item => {
              const str = typeof item === 'string' ? item : (item.month || item.file || '');
              const m = str.match(/(\d{4}-\d{2})/);
              return m ? m[1] : '';
            }).filter(Boolean);
            return srState.manifestMonths;
          }
        }
      } catch (_) {}
    }
    srState.manifestMonths = [];
    return srState.manifestMonths;
  }

  async function fetchMonthlyRecordsForRange(dateFromIso, dateToIso, updateOverlay = false) {
    await loadManifestIfNeeded();
    let monthKeys = getMonthKeysInRange(dateFromIso, dateToIso);

    if (Array.isArray(srState.manifestMonths) && srState.manifestMonths.length > 0) {
      const validSet = new Set(srState.manifestMonths);
      monthKeys = monthKeys.filter(mk => validSet.has(mk));
    }

    const combined = [];
    const totalFiles = Math.max(1, monthKeys.length);

    for (let i = 0; i < monthKeys.length; i++) {
      const mk = monthKeys[i];
      if (srState.monthCache[mk]) {
        combined.push(...srState.monthCache[mk]);
        if (updateOverlay) {
          const pct = Math.round(((i + 1) / totalFiles) * 65);
          setRetrieveProgress(pct, combined.length, combined.length, `Membaca cache bulan ${mk}...`);
        }
        continue;
      }

      if (updateOverlay) {
        const pct = Math.round(((i + 0.3) / totalFiles) * 65);
        setRetrieveProgress(pct, combined.length, combined.length, `Retrieving sales_${mk}.json...`);
      }

      const expectedMonthNum = Number(mk.split('-')[1] || 0);
      const urls = [`data/sales_${mk}.json`, `./data/sales_${mk}.json`, `/qmaps/data/sales_${mk}.json`];
      let monthRows = [];
      for (const u of urls) {
        try {
          const res = await fetch(`${u}?_t=${Date.now()}`);
          if (res.ok) {
            const json = await res.json();
            const headersRef = Array.isArray(json.headers) ? json.headers : RAW_HEADERS_12;
            const rawArr = Array.isArray(json)
              ? json
              : (Array.isArray(json.records) ? json.records : (Array.isArray(json.rows) ? json.rows : (Array.isArray(json.data) ? json.data : [])));
            monthRows = rawArr.map(item => {
              const norm = normalizeRow(item, headersRef);
              if (norm) norm._fileMonth = expectedMonthNum;
              return norm;
            }).filter(Boolean);
            break;
          }
        } catch (_) {}
      }

      srState.monthCache[mk] = monthRows;
      combined.push(...monthRows);
    }

    rebuildChecklistOptionsFromRecords(combined);
    return combined;
  }

  window.preloadMonthOptionsOnDateChange = async function () {
    const dateFrom = (document.getElementById('srRepFilterDateFrom')?.value || '').trim();
    const dateTo = (document.getElementById('srRepFilterDateTo')?.value || '').trim();
    if (!dateFrom || !dateTo) return;
    try {
      await fetchMonthlyRecordsForRange(dateFrom, dateTo, false);
    } catch (_) {}
  };

  window.resetSalesDetailViewState = function () {
    srState.renderToken += 1;
    srState.filteredRecords = [];
    srState.loadedCount = 0;
    srState.hasQueried = false;
    showLoadingOverlay(false);

    Object.keys(srState.multiFilters).forEach(k => {
      srState.multiFilters[k].clear();
      updateSrMultiButtonLabel(k);
    });

    const todayStr = getTodayIsoString();
    const df = document.getElementById('srRepFilterDateFrom');
    const dt = document.getElementById('srRepFilterDateTo');
    if (df) df.value = todayStr;
    if (dt) dt.value = todayStr;

    const custInp = document.getElementById('srRepFilterCust');
    const compInp = document.getElementById('srRepFilterCompany');
    if (custInp) custInp.value = '';
    if (compInp) compInp.value = '';

    const bioEl = document.getElementById('srRepKpiBio');
    const packEl = document.getElementById('srRepKpiPack');
    const prodEl = document.getElementById('srRepKpiProdItem');
    const amtEl = document.getElementById('srRepKpiAmt');
    if (bioEl) bioEl.textContent = '0,00';
    if (packEl) packEl.textContent = '0';
    if (prodEl) prodEl.textContent = '0';
    if (amtEl) amtEl.textContent = 'Rp 0';

    renderUnifiedAnalyticsCharts({
      sumBio: 0, sumTspm: 0, sumPartner: 0,
      sumEsse: 0, sumJuara: 0, sumOtherTspm: 0,
      sumWin: 0, sumClimax: 0, sumOtherPartner: 0,
      dailyBioMap: {}
    });

    const showingEl = document.getElementById('srRepShowingLabel');
    if (showingEl) showingEl.textContent = '(0 / 0 rows loaded)';

    const addBtn = document.getElementById('srRepAddInquiryBtn');
    if (addBtn) {
      addBtn.disabled = true;
      addBtn.className = 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }

    const tbody = document.getElementById('srRepTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td></tr>`;
    }
  };

  function buildRowHtml(r, idx) {
    const rowBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
    const cells = TABLE_COLUMNS.map(col => {
      let val = col.getVal(r);
      if (col.isCurrency) val = 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
      else if (col.isNum) val = (Number(val) || 0).toLocaleString('id-ID');
      return `<td style="width:${col.width};min-width:${col.width};text-align:${col.align};" class="px-2 py-1 border-r border-slate-200 truncate" title="${val}">${val}</td>`;
    }).join('');
    return `<tr class="${rowBg} hover:bg-blue-50/70">${cells}</tr>`;
  }

  function renderTableRowsProgressive(onFirstPaintDone = null) {
    const tbody = document.getElementById('srRepTableBody');
    const showingEl = document.getElementById('srRepShowingLabel');
    const addBtn = document.getElementById('srRepAddInquiryBtn');
    if (!tbody) {
      if (onFirstPaintDone) onFirstPaintDone();
      return;
    }

    srState.renderToken += 1;
    const myToken = srState.renderToken;

    const total = srState.filteredRecords.length;
    const slice = srState.filteredRecords.slice(0, srState.loadedCount);

    if (showingEl) showingEl.textContent = `(${slice.length.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;

    if (addBtn) {
      const hasMore = slice.length < total;
      addBtn.disabled = !hasMore;
      addBtn.className = hasMore
        ? 'px-2.5 py-0.5 bg-[#3A5F85] hover:bg-[#2B547E] text-white border border-[#3A5F85] text-[10px] font-bold rounded-xs cursor-pointer transition-colors shrink-0'
        : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }

    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data pada rentang tanggal/filter yang dipilih. Ubah Start Date / End Date lalu klik Inquiry.</td></tr>`;
      if (onFirstPaintDone) onFirstPaintDone();
      return;
    }

    const INITIAL_BATCH = 250;
    const CHUNK_SIZE = 750;
    const firstEnd = Math.min(slice.length, INITIAL_BATCH);

    let firstHtml = '';
    for (let i = 0; i < firstEnd; i++) {
      firstHtml += buildRowHtml(slice[i], i);
    }
    tbody.innerHTML = firstHtml;

    if (onFirstPaintDone) onFirstPaintDone();

    let cursor = firstEnd;
    function appendNextChunk() {
      if (srState.renderToken !== myToken || cursor >= slice.length) return;
      const end = Math.min(slice.length, cursor + CHUNK_SIZE);
      let chunkHtml = '';
      for (let i = cursor; i < end; i++) {
        chunkHtml += buildRowHtml(slice[i], i);
      }
      tbody.insertAdjacentHTML('beforeend', chunkHtml);
      cursor = end;
      if (cursor < slice.length) {
        requestAnimationFrame(appendNextChunk);
      }
    }

    if (cursor < slice.length) {
      requestAnimationFrame(appendNextChunk);
    }
  }

  window.runSalesReportInquiry = async function (appendMore = false) {
    injectSalesReportSection();
    ensureWakeupAudioEl();

    const inqBtn = document.getElementById('srRepInquiryBtn');
    const inqLbl = document.getElementById('srRepInquiryLabel');

    showLoadingOverlay(true);
    if (inqBtn) inqBtn.disabled = true;
    if (inqLbl) inqLbl.textContent = 'Retrieving...';
    setRetrieveProgress(10, 0, 0, 'Retrieving Sales Detail...');

    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 35)));

    try {
      if (appendMore) {
        const prevLoaded = srState.loadedCount;
        const nextLoaded = Math.min(srState.filteredRecords.length, srState.loadedCount + srState.pageSize);
        setRetrieveProgress(70, prevLoaded, srState.filteredRecords.length, 'Loading Additional Rows...');
        await new Promise(r => setTimeout(r, 120));

        srState.loadedCount = nextLoaded;
        setRetrieveProgress(100, nextLoaded, srState.filteredRecords.length, 'Data Retrieved!');

        renderTableRowsProgressive(() => {
          showLoadingOverlay(false);
          requestAnimationFrame(() => playRetrieveDoneWakeup());
        });
        return;
      }

      const dateFrom = (document.getElementById('srRepFilterDateFrom')?.value || getTodayIsoString()).trim();
      const dateTo = (document.getElementById('srRepFilterDateTo')?.value || dateFrom).trim();
      const recordsPool = await fetchMonthlyRecordsForRange(dateFrom, dateTo, true);

      srState.hasQueried = true;

      const selWh = srState.multiFilters.wh;
      const selCh = srState.multiFilters.ch;
      const selReg = srState.multiFilters.region;
      const selFactory = srState.multiFilters.factory;
      const selBrand = srState.multiFilters.brand;
      const selFam = srState.multiFilters.fam;

      const custQ = (document.getElementById('srRepFilterCust')?.value || '').trim().toLowerCase();
      const compQ = (document.getElementById('srRepFilterCompany')?.value || '').trim().toLowerCase();

      const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
      const pos = String(u.position || '').toUpperCase().trim();
      const isTopMgr = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
      const allowedRegs = Array.isArray(state.allowedRegions) ? state.allowedRegions.map(x => String(x).toUpperCase()) : [];

      let sumBio = 0;
      let sumPack = 0;
      let sumAmt = 0;
      let sumTspm = 0;
      let sumPartner = 0;
      let sumEsse = 0;
      let sumJuara = 0;
      let sumOtherTspm = 0;
      let sumWin = 0;
      let sumClimax = 0;
      let sumOtherPartner = 0;
      const uniqueProductSet = new Set();
      const dailyBioMap = {};

      srState.filteredRecords = recordsPool.filter(r => {
        const rReg = String(pickField(r, ['Region'], '')).toUpperCase().trim();
        if (!isTopMgr && allowedRegs.length > 0 && !allowedRegs.includes(rReg)) return false;

        const rWh = String(pickField(r, ['Ws. Name'], '')).trim();
        const rCh = String(pickField(r, ['CH'], '')).trim();
        const rFactory = String(pickField(r, ['FACTORY'], '')).trim();
        const rBrand = String(pickField(r, ['Brand'], '')).trim();
        const rFam = String(pickField(r, ['FAM'], '')).trim();

        if (selWh.size > 0 && !selWh.has(rWh)) return false;
        if (selCh.size > 0 && !selCh.has(rCh)) return false;
        if (selReg.size > 0 && !selReg.has(rReg)) return false;
        if (selFactory.size > 0 && !selFactory.has(rFactory)) return false;
        if (selBrand.size > 0 && !selBrand.has(rBrand)) return false;
        if (selFam.size > 0 && !selFam.has(rFam)) return false;

        const rowIsoDate = toIsoDateComparable(r);
        if (dateFrom && rowIsoDate && rowIsoDate < dateFrom) return false;
        if (dateTo && rowIsoDate && rowIsoDate > dateTo) return false;

        const custCodeVal = String(pickField(r, ['Customer Code'], '')).toLowerCase();
        const compNameVal = String(pickField(r, ['Customer Name'], '')).toLowerCase();
        if (custQ && !custCodeVal.includes(custQ)) return false;
        if (compQ && !compNameVal.includes(compQ)) return false;

        const qty = Number(pickField(r, ['Sales Qty.'], 0)) || 0;
        const amt = Number(pickField(r, ['Sales Price'], 0)) || 0;
        const bio = Number(pickField(r, ['Bio'], 0)) || 0;

        sumBio += bio;
        sumPack += qty;
        sumAmt += amt;
        if (rowIsoDate) {
          dailyBioMap[rowIsoDate] = (dailyBioMap[rowIsoDate] || 0) + bio;
        }

        const facUp = rFactory.toUpperCase();
        const famUp = rFam.toUpperCase();
        const brandUp = rBrand.toUpperCase();

        const isEsse = famUp.includes('ESSE') || brandUp.includes('ESSE');
        const isJuara = famUp.includes('JUARA') || brandUp.includes('JUARA');
        const isWin = famUp.includes('WIN') || brandUp.includes('WIN');
        const isClimax = famUp.includes('CLIMAX') || brandUp.includes('CLIMAX');
        const isExplicitOtherPartner = famUp.includes('OTHER PARTNER');

        if (facUp === 'TSPM') {
          sumTspm += bio;
          if (isEsse) sumEsse += bio;
          else if (isJuara) sumJuara += bio;
          else sumOtherTspm += bio;
        } else if (facUp === 'PARTNER' || isExplicitOtherPartner) {
          sumPartner += bio;
          if (isWin) sumWin += bio;
          else if (isClimax) sumClimax += bio;
          else sumOtherPartner += bio;
        } else {
          if (isEsse) sumEsse += bio;
          if (isJuara) sumJuara += bio;
          if (isWin) sumWin += bio;
          if (isClimax) sumClimax += bio;
        }

        if (rBrand && rBrand !== '-') uniqueProductSet.add(rBrand);
        return true;
      });

      const totalMatched = srState.filteredRecords.length;
      const initialSliceCount = Math.min(totalMatched, srState.pageSize);

      setRetrieveProgress(100, initialSliceCount, totalMatched, 'Data Retrieved!');

      document.getElementById('srRepKpiBio').textContent = formatBioNumber(sumBio);
      document.getElementById('srRepKpiPack').textContent = String(Math.round(sumPack));
      document.getElementById('srRepKpiAmt').textContent = 'Rp ' + sumAmt.toLocaleString('id-ID');
      document.getElementById('srRepKpiProdItem').textContent = uniqueProductSet.size.toLocaleString('id-ID');

      renderUnifiedAnalyticsCharts({
        sumBio, sumTspm, sumPartner,
        sumEsse, sumJuara, sumOtherTspm,
        sumWin, sumClimax, sumOtherPartner,
        dailyBioMap
      });

      srState.loadedCount = initialSliceCount;

      renderTableRowsProgressive(() => {
        showLoadingOverlay(false);
        requestAnimationFrame(() => playRetrieveDoneWakeup());
      });
    } catch (err) {
      showLoadingOverlay(false);
      if (typeof showToast === 'function') showToast('Gagal memuat data penjualan: ' + err.message, 'error');
    } finally {
      if (inqBtn) inqBtn.disabled = false;
      if (inqLbl) inqLbl.textContent = 'Inquiry';
    }
  };

  window.exportSalesReportCsv = function () {
    if (!srState.hasQueried || !srState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }
    const headers = TABLE_COLUMNS.map(c => c.label);
    const lines = [
      headers.join(','),
      ...srState.filteredRecords.map(row =>
        TABLE_COLUMNS.map(col => `"${String(col.getVal(row) ?? '').replace(/"/g, '""')}"`).join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Salesman_Detail_${getTodayIsoString()}.csv`;
    a.click();
  };

  window.openSalesmanSalesDetailView = async function () {
    injectSalesReportSection();
    window.resetSalesDetailViewState();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden');
    }

    ['utama', 'profile'].forEach(t => {
      document.getElementById(`tab-${t}`)?.classList.add('hidden');
    });
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-org-chart', 'tab-org-table'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });

    const sec = document.getElementById('tab-salesreport');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) {
      breadcrumb.textContent = '[RMUM20107A] Report MNT. > Salesman Detail View';
    }

    await window.preloadMonthOptionsOnDateChange();
  };
})();
