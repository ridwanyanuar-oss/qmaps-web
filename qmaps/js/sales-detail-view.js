// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SALES DETAIL VIEW (CLOUDFLARE D1 + R2 ARCHIVE + SUMMARIZE MODAL + 40-ROW SCROLL)
// File: qmaps/js/sales-detail-view.js
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;

  const SALES_API_URL = '/api/sales_detail';
  const BATCH_RENDER_SIZE = 40;
  const ALLOWED_WH_LIST = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'];
  const ALLOWED_CH_LIST = ['WS', 'NON WS'];

  const srState = {
    monthCache: {},          // Cache per 'YYYY-MM' dari Cloudflare D1 / R2 Archive
    comparisonCache: {},     // Cache hasil perhitungan YoY & MTD Working Day
    latestDataDateIso: null, // Tanggal transaksi terakhir dari D1 (YYYY-MM-DD)
    filteredRecords: [],
    summaryExportRows: [],
    loadedCount: 0,
    renderedCount: 0,
    pageSize: 100000,
    hasQueried: false,
    isBusy: false,
    lastMetrics: null,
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

  let __productMapCache = null;

  const RAW_HEADERS_12 = [
    "Ws. Name", "CH", "Region", "Sales Date", "Customer Code",
    "Customer Name", "Pita Cukai", "Prod. Code", "Brand", "Sales Qty.", "Sales Price", "Bio",
    "FACTORY", "FAM"
  ];

  const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  // =========================================================================
  // LAZY-LOADER UNTUK MODUL TERPISAH: qmaps/js/analytical-assistant.js
  // =========================================================================
  function ensureAnalyticalAssistantLoaded() {
    if (window.__QMAPS_ANALYTICAL_ASSISTANT_LOADED__ && window.QmapsAnalyticalAssistant) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const existing = document.querySelector('script[data-module="analytical-assistant"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(true), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = `js/analytical-assistant.js?v=202612281237${Date.now()}`;
      s.dataset.module = 'analytical-assistant';
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  // =========================================================================
  // EFEK SUARA "WAKEUP" MILIK USER (wakeup.mp3)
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
        { freq: 523.25, start: 0.00, dur: 0.28, peak: 0.14 },
        { freq: 659.25, start: 0.08, dur: 0.30, peak: 0.15 },
        { freq: 783.99, start: 0.16, dur: 0.34, peak: 0.16 },
        { freq: 1046.50, start: 0.24, dur: 0.65, peak: 0.19 }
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

  // =========================================================================
  // PENGUNCI INTERAKSI HALAMAN SAAT INQUIRY / ADDITIONAL INQUIRY BERJALAN
  // =========================================================================
  function syncAddInquiryBtnState() {
    const addBtn = document.getElementById('srRepAddInquiryBtn');
    if (!addBtn) return;
    const hasMore = srState.hasQueried && srState.loadedCount < srState.filteredRecords.length;
    addBtn.disabled = srState.isBusy || !hasMore;
    addBtn.className = (!srState.isBusy && hasMore)
      ? 'px-2.5 py-0.5 bg-[#3A5F85] hover:bg-[#2B547E] text-white border border-[#3A5F85] text-[10px] font-bold rounded-xs cursor-pointer shrink-0'
      : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0';
  }

  function setPageLocked(locked) {
    srState.isBusy = Boolean(locked);
    const lockOverlay = document.getElementById('srPageLockOverlay');
    const sec = document.getElementById('tab-salesreport');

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
      syncAddInquiryBtnState();
      setSummarizeButtonEnabled(
        srState.hasQueried && srState.summaryExportRows && srState.summaryExportRows.length > 0
      );
      setAssistantPlayButtonEnabled(
        srState.hasQueried && srState.lastMetrics && srState.lastMetrics.totalRows > 0
      );
    }
  }

  function showLoadingOverlay(show) {
    const overlay = document.getElementById('srRepLoadingOverlay');
    setPageLocked(show);
    if (!overlay) return;
    if (show) {
      overlay.classList.remove('hidden');
      overlay.style.display = 'flex';
    } else {
      overlay.classList.add('hidden');
      overlay.style.display = 'none';
    }
  }

  // =========================================================================
  // KONTROL AKTIF / NONAKTIF TOMBOL SUMMARIZE & PLAY ANALYTICAL ASSISTANT
  // =========================================================================
  function setAssistantPlayButtonEnabled(enabled) {
    const btn = document.getElementById('srRepDashToggleBtn');
    if (!btn) return;
    const isReady = Boolean(enabled) && !srState.isBusy;
    btn.disabled = !isReady;
    btn.className = isReady
      ? 'px-2.5 py-0.5 bg-gradient-to-r from-[#2B547E] to-[#0284C7] hover:opacity-95 text-white border border-sky-700 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs transition-all'
      : 'px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0';
    btn.title = isReady
      ? 'Buka Transparent Hologram ANALYTICAL ASSISTANT'
      : 'Pilih periode dan klik Inquiry terlebih dahulu untuk mengaktifkan Analytical Assistant';
  }

  function setSummarizeButtonEnabled(enabled) {
    const btn = document.getElementById('srRepSummarizeBtn');
    if (!btn) return;
    const isReady = Boolean(enabled) && !srState.isBusy;
    btn.disabled = !isReady;
    btn.className = isReady
      ? 'px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors'
      : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed';
    btn.title = isReady
      ? 'Tampilkan ringkasan Volume Bio by Warehouse & Channel'
      : 'Klik Inquiry terlebih dahulu untuk mengaktifkan Summarize';
  }

  window.openSalesBioSummaryModal = function () {
    if (srState.isBusy) return;
    if (!srState.hasQueried || !srState.summaryExportRows || srState.summaryExportRows.length === 0) {
      if (typeof showToast === 'function') {
        showToast('Pilih periode dan klik Inquiry terlebih dahulu untuk melihat Summarize.', 'warning');
      }
      return;
    }
    const modal = document.getElementById('srBioSummaryModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeSalesBioSummaryModal = function () {
    const modal = document.getElementById('srBioSummaryModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  // =========================================================================
  // HELPER NORMALISASI WH (PROPER), CH (WS / NON WS), PITA CUKAI & TANGGAL
  // =========================================================================
  function extractPitaCukai(batchNoRaw) {
    const s = String(batchNoRaw || '').trim();
    if (!s || s === '-') return '-';
    const m = s.match(/^(\d{2})/);
    if (m) return `20${m[1]}`;
    const anyTwo = s.match(/(\d{2})/);
    if (anyTwo) return `20${anyTwo[1]}`;
    return '-';
  }

  function normalizeWhKey(whRaw) {
    return String(whRaw || '')
      .toUpperCase()
      .replace(/^AMO[\s_-]+/i, '')
      .replace(/[_\s-]+WH$/i, '')
      .replace(/[^A-Z0-9]/g, '')
      .trim();
  }

  function formatProperWh(whRaw) {
    const norm = normalizeWhKey(whRaw);
    if (norm.includes('BANJARMASIN')) return 'Banjarmasin_Wh';
    if (norm.includes('BATULICIN')) return 'Batulicin_Wh';
    if (norm.includes('HULUSUNGAI')) return 'Hulu Sungai_Wh';
    if (norm === 'KA' || norm.startsWith('KA')) return 'KA_Wh';
    return String(whRaw || '-').trim();
  }

  function normalizeChGroup(chRaw) {
    const clean = String(chRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean === 'WS' || clean.includes('WHOLESALER')) return 'WS';
    return 'NON WS';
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

  function computeRowDatesFast(row, expectedMonthNum) {
    const raw = String(pickField(row, ['Sales Date', 'sales_date', 'Date'], '')).trim();
    if (!raw) {
      row._dispDate = '-';
      row._isoDate = '';
      return;
    }

    const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const yyyy = isoMatch[1];
      const mm = isoMatch[2].padStart(2, '0');
      const dd = isoMatch[3].padStart(2, '0');
      row._dispDate = `${dd}/${mm}/${yyyy}`;
      row._isoDate = `${yyyy}-${mm}-${dd}`;
      return;
    }

    const slashMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (slashMatch) {
      const p1 = Number(slashMatch[1]);
      const p2 = Number(slashMatch[2]);
      const yyyy = slashMatch[3];

      let day = p1;
      let month = p2;

      if (p1 > 12) {
        day = p1; month = p2;
      } else if (p2 > 12) {
        month = p1; day = p2;
      } else if (expectedMonthNum && p1 === expectedMonthNum && p2 !== expectedMonthNum) {
        month = p1; day = p2;
      } else if (expectedMonthNum && p2 === expectedMonthNum && p1 !== expectedMonthNum) {
        day = p1; month = p2;
      } else {
        month = p1; day = p2;
      }

      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      row._dispDate = `${dd}/${mm}/${yyyy}`;
      row._isoDate = `${yyyy}-${mm}-${dd}`;
      return;
    }

    row._dispDate = raw;
    row._isoDate = '';
  }

  function normalizeRow(raw, headersRef = RAW_HEADERS_12, expectedMonthNum = 0) {
    if (!raw) return null;
    let obj = raw;
    if (Array.isArray(raw)) {
      obj = {};
      for (let i = 0; i < headersRef.length; i++) {
        obj[headersRef[i]] = raw[i];
      }
    }
    if (obj['Brand'] === undefined || obj['Brand'] === null || obj['Brand'] === '') {
      obj['Brand'] = obj['Prod. Name'] || '-';
    }
    if (obj['Bio'] === undefined || obj['Bio'] === null || obj['Bio'] === '') {
      obj['Bio'] = obj['BIO'] !== undefined ? obj['BIO'] : 0;
    }
    obj['Pita Cukai'] = extractPitaCukai(pickField(obj, ['Batch No.', 'batch_no', 'Batch No'], ''));
    obj._pitaCukai = obj['Pita Cukai'];
    obj._fileMonth = expectedMonthNum;
    obj._whProper = formatProperWh(pickField(obj, ['Ws. Name', 'ws_name'], '-'));
    obj._chGroup = normalizeChGroup(pickField(obj, ['CH', 'Channel(Mid)', 'channel_mid'], 'NON WS'));
    computeRowDatesFast(obj, expectedMonthNum);
    return obj;
  }

  function pickField(row, candidates, fallback = '-') {
    if (!row || typeof row !== 'object') return fallback;
    for (let i = 0; i < candidates.length; i++) {
      const key = candidates[i];
      const val = row[key];
      if (val !== undefined && val !== null && val !== '') {
        return val;
      }
    }
    return fallback;
  }

  function formatSalesDateDisplay(row) {
    if (row && row._dispDate !== undefined) return row._dispDate;
    computeRowDatesFast(row, Number(row?._fileMonth || 0));
    return row?._dispDate || '-';
  }

  function toIsoDateComparable(row) {
    if (row && row._isoDate !== undefined) return row._isoDate;
    computeRowDatesFast(row, Number(row?._fileMonth || 0));
    return row?._isoDate || '';
  }

  function getTodayIsoString() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function formatIsoToSlash(isoStr) {
    if (!isoStr || !isoStr.includes('-')) return '-';
    const [y, m, d] = isoStr.split('-');
    return `${d}/${m}/${y}`;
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

  function syncDynamicBatchSizeByDateRange() {
    const newPageSize = 100000;
    srState.pageSize = newPageSize;

    const formattedLimit = newPageSize.toLocaleString('en-US');
    const infoSpan = document.getElementById('srRepBatchNoticeText');
    const addBtn = document.getElementById('srRepAddInquiryBtn');
    if (infoSpan) {
      infoSpan.textContent = `※ Data is retrieved upto ${formattedLimit} rows. Click "Add Inquiry" if total count is more than ${formattedLimit} rows.`;
    }
    if (addBtn) {
      addBtn.textContent = `Additional Inquiry (+${formattedLimit})`;
    }
    return newPageSize;
  }

  function countWorkingDaysMonToSat(year, month1Based, upToDay = null) {
    if (window.QmapsPredictiveEngine && typeof window.QmapsPredictiveEngine.countWorkingDays === 'function') {
      return window.QmapsPredictiveEngine.countWorkingDays(year, month1Based, upToDay);
    }
    const daysInMonth = new Date(year, month1Based, 0).getDate();
    const limitDay = upToDay !== null ? Math.min(daysInMonth, Math.max(1, upToDay)) : daysInMonth;
    let wdCount = 0;
    for (let d = 1; d <= limitDay; d++) {
      const dow = new Date(year, month1Based - 1, d).getDay();
      if (dow !== 0) wdCount++;
    }
    return { wdCount, daysInMonth };
  }

  function computeEntityAnalytics(entityDailyMap, entityMetaMap, sortedDates) {
    const names = Object.keys(entityDailyMap || {});
    if (names.length === 0) return [];

    const isSingleDay = !sortedDates || sortedDates.length < 2;
    const midIdx = isSingleDay ? 0 : Math.floor(sortedDates.length / 2);
    const firstDates = isSingleDay ? new Set() : new Set(sortedDates.slice(0, midIdx));
    const secondDates = isSingleDay ? new Set(sortedDates) : new Set(sortedDates.slice(midIdx));

    const lastDate = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : '';
    const prevDate = sortedDates.length > 1 ? sortedDates[sortedDates.length - 2] : '';

    return names.map(name => {
      const dMap = entityDailyMap[name] || {};
      const meta = (entityMetaMap && entityMetaMap[name]) || {};
      let firstHalf = 0;
      let secondHalf = 0;
      Object.keys(dMap).forEach(d => {
        if (firstDates.has(d)) firstHalf += dMap[d];
        else if (secondDates.has(d)) secondHalf += dMap[d];
      });
      const bio = firstHalf + secondHalf;
      const delta = secondHalf - firstHalf;
      const growthPct = firstHalf > 0 ? (delta / firstHalf) * 100 : (secondHalf > 0 ? 100 : 0);

      const lastDayBio = lastDate ? (dMap[lastDate] || 0) : bio;
      const prevDayBio = prevDate ? (dMap[prevDate] || 0) : 0;
      const dodDelta = prevDate ? (lastDayBio - prevDayBio) : 0;
      const dodPct = prevDayBio > 0 ? (dodDelta / prevDayBio) * 100 : (lastDayBio > 0 && prevDate ? 100 : 0);

      return {
        name,
        bio,
        pack: meta.pack || 0,
        amt: meta.amt || 0,
        trx: meta.trx || 0,
        factory: meta.factory || '-',
        fam: meta.fam || '-',
        whCount: meta.whSet ? meta.whSet.size : 0,
        firstHalf,
        secondHalf,
        delta,
        growthPct,
        lastDayBio,
        prevDayBio,
        dodDelta,
        dodPct,
        hasDod: Boolean(prevDate),
        isSingleDay
      };
    }).filter(x => x.bio > 0 || x.pack > 0).sort((a, b) => b.bio - a.bio);
  }

  function computeTop10BrandTrends(allBrandList, sortedDates) {
    if (!Array.isArray(allBrandList) || allBrandList.length === 0) {
      return { topRisingBrand: null, topDecliningBrand: null, top10SharePct: 0, familyGrowthMap: {} };
    }

    const totalAllBio = allBrandList.reduce((acc, b) => acc + b.bio, 0) || 1;
    const isSingleDay = !sortedDates || sortedDates.length < 2;
    const top10Brands = allBrandList.slice(0, 10).map((item, idx) => ({
      ...item,
      brand: item.name,
      total: item.bio,
      rank: idx + 1
    }));

    const top10SumBio = top10Brands.reduce((acc, b) => acc + b.bio, 0);
    const top10SharePct = (top10SumBio / totalAllBio) * 100;

    let topRisingBrand = null;
    let topDecliningBrand = null;

    if (isSingleDay) {
      topRisingBrand = top10Brands[0] || null;
      topDecliningBrand = top10Brands.length > 1 ? top10Brands[top10Brands.length - 1] : null;
    } else {
      const risingCandidates = top10Brands
        .filter(x => x.delta > 0)
        .sort((a, b) => b.delta - a.delta || b.growthPct - a.growthPct);

      const decliningCandidates = top10Brands
        .filter(x => x.delta < 0)
        .sort((a, b) => a.delta - b.delta || a.growthPct - b.growthPct);

      topRisingBrand = risingCandidates[0] || null;
      topDecliningBrand = decliningCandidates[0] || null;
    }

    const famBuckets = {
      ESSE: { first: 0, second: 0 },
      JUARA: { first: 0, second: 0 },
      'OTHER TSPM': { first: 0, second: 0 },
      WIN: { first: 0, second: 0 },
      CLIMAX: { first: 0, second: 0 },
      'OTHER PARTNER': { first: 0, second: 0 }
    };

    allBrandList.forEach(r => {
      const up = r.name.toUpperCase();
      let key = 'OTHER TSPM';
      if (up.includes('ESSE')) key = 'ESSE';
      else if (up.includes('JUARA')) key = 'JUARA';
      else if (up.includes('WIN')) key = 'WIN';
      else if (up.includes('CLIMAX')) key = 'CLIMAX';
      famBuckets[key].first += r.firstHalf;
      famBuckets[key].second += r.secondHalf;
    });

    const familyGrowthMap = {};
    Object.keys(famBuckets).forEach(k => {
      const { first, second } = famBuckets[k];
      const delta = second - first;
      const pct = first > 0 ? (delta / first) * 100 : (second > 0 ? 100 : 0);
      familyGrowthMap[k] = { delta, pct };
    });

    return { topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap };
  }

  function buildActiveFilterContextSummary() {
    const parts = [];
    const labels = [];

    const whArr = Array.from(srState.multiFilters.wh);
    const regArr = Array.from(srState.multiFilters.region);
    const chArr = Array.from(srState.multiFilters.ch);
    const facArr = Array.from(srState.multiFilters.factory);
    const brdArr = Array.from(srState.multiFilters.brand);
    const famArr = Array.from(srState.multiFilters.fam);
    const custQ = (document.getElementById('srRepFilterCust')?.value || '').trim();
    const compQ = (document.getElementById('srRepFilterCompany')?.value || '').trim();

    if (whArr.length > 0) {
      parts.push(`warehouse ${whArr.slice(0, 3).join(', ')}`);
      labels.push(`WH: ${whArr.length === 1 ? whArr[0] : whArr.length + ' dipilih'}`);
    }
    if (regArr.length > 0) {
      parts.push(`region ${regArr.slice(0, 3).join(', ')}`);
      labels.push(`Reg: ${regArr.length === 1 ? regArr[0] : regArr.length + ' dipilih'}`);
    }
    if (chArr.length > 0) {
      parts.push(`channel ${chArr.join(', ')}`);
      labels.push(`CH: ${chArr.join(', ')}`);
    }
    if (facArr.length > 0) {
      parts.push(`pabrik ${facArr.join(', ')}`);
      labels.push(`Factory: ${facArr.join(', ')}`);
    }
    if (famArr.length > 0) {
      parts.push(`brand family ${famArr.join(', ')}`);
      labels.push(`FAM: ${famArr.join(', ')}`);
    }
    if (brdArr.length > 0) {
      parts.push(`merek ${brdArr.slice(0, 2).join(', ')}`);
      labels.push(`Brand: ${brdArr.length === 1 ? brdArr[0] : brdArr.length + ' dipilih'}`);
    }
    if (custQ) {
      parts.push(`kode customer ${custQ}`);
      labels.push(`Cust: ${custQ}`);
    }
    if (compQ) {
      parts.push(`nama outlet ${compQ}`);
      labels.push(`Company: ${compQ}`);
    }

    return {
      hasFilter: parts.length > 0,
      spokenScope: parts.length > 0 ? `dengan filter ${parts.join(', ')}` : 'untuk seluruh wilayah dan kategori',
      badgeText: labels.length > 0 ? `Filter Aktif: ${labels.join(' • ')}` : 'Scope: ALL Data'
    };
  }

  // =========================================================================
  // RENDER TABEL SUMMARY VOLUME BIO BY WH & CH (DI DALAM MODAL SUMMARIZE)
  // =========================================================================
  function getFactoryColOrder(fac) {
    const u = String(fac || '').toUpperCase();
    if (u.includes('TSPM')) return 1;
    if (u.includes('PARTNER')) return 2;
    return 9;
  }

  function getFamColOrder(fam) {
    const u = String(fam || '').toUpperCase();
    if (u.includes('ESSE')) return 1;
    if (u.includes('WIN')) return 2;
    if (u.includes('CLIMAX')) return 3;
    if (u.includes('JUARA')) return 4;
    return 9;
  }

  function renderSalesBioSummaryTable(whSummaryAcc, grandBioAcc, factoryTotals, famTotals) {
    const thead = document.getElementById('srBioSummaryHead');
    const tbody = document.getElementById('srBioSummaryBody');
    if (!thead || !tbody) return;

    const whList = Object.values(whSummaryAcc || {})
      .filter(w => w.totalBio > 0)
      .sort((a, b) => compareWarehousesByPriority(a.whDisp, b.whDisp));

    if (!srState.hasQueried || whList.length === 0 || !grandBioAcc || grandBioAcc.totalBio <= 0) {
      thead.innerHTML = '';
      tbody.innerHTML = '';
      srState.summaryExportRows = [];
      setSummarizeButtonEnabled(false);
      return;
    }

    const sortedFactories = Object.keys(factoryTotals || {})
      .filter(f => factoryTotals[f] > 0)
      .sort((a, b) => getFactoryColOrder(a) - getFactoryColOrder(b) || factoryTotals[b] - factoryTotals[a]);

    const sortedFams = Object.keys(famTotals || {})
      .filter(fm => famTotals[fm] > 0)
      .sort((a, b) => getFamColOrder(a) - getFamColOrder(b) || famTotals[b] - famTotals[a]);

    const selectedChSet = srState.multiFilters.ch;
    const channelsToShow = (selectedChSet && selectedChSet.size > 0)
      ? ALLOWED_CH_LIST.filter(ch => {
          for (const item of selectedChSet) {
            if (normalizeChGroup(item) === ch) return true;
          }
          return false;
        })
      : ALLOWED_CH_LIST;

    thead.innerHTML = `
      <tr class="bg-[#1E3A5F] text-[10px] uppercase tracking-wider border-b border-slate-500">
        <th rowspan="2" style="width:16%;" class="px-2 py-1 border-r border-slate-400 text-left align-middle">Warehouse / CH</th>
        <th colspan="${Math.max(1, sortedFactories.length)}" class="px-2 py-0.5 border-r border-slate-400 text-center bg-[#264B77] text-amber-200">Volume Bio by Factory</th>
        <th rowspan="2" style="width:10%;" class="px-2 py-1 border-r border-slate-400 text-right align-middle bg-[#173254] text-amber-300">Total Volume<br/>(Bio)</th>
        <th colspan="${Math.max(1, sortedFams.length)}" class="px-2 py-0.5 border-r border-slate-400 text-center bg-[#2B547E] text-sky-200">Volume Bio by Brand FAM</th>
        <th colspan="${Math.max(1, sortedFactories.length)}" class="px-2 py-0.5 text-center bg-[#193354] text-emerald-200">% Contribution by Factory</th>
      </tr>
      <tr class="bg-[#2B547E] text-[10px]">
        ${sortedFactories.map(f => `<th class="px-1.5 py-0.5 border-r border-slate-500 text-right">${f}</th>`).join('')}
        ${sortedFams.map(fm => `<th class="px-1.5 py-0.5 border-r border-slate-500 text-right">${fm}</th>`).join('')}
        ${sortedFactories.map(f => `<th class="px-1.5 py-0.5 border-r border-slate-600 text-right">% ${f}</th>`).join('')}
      </tr>
    `;

    const flatRows = [];
    whList.forEach(w => {
      flatRows.push({ ...w, rowType: 'WH', csvLabel: w.whDisp });
      channelsToShow.forEach(ch => {
        const sub = w.byCh[ch] || { totalBio: 0, byFactory: {}, byFam: {} };
        flatRows.push({
          whDisp: ch,
          csvLabel: `${w.whDisp} - ${ch}`,
          rowType: 'WH_CH',
          chName: ch,
          totalBio: sub.totalBio,
          byFactory: sub.byFactory,
          byFam: sub.byFam
        });
      });
    });

    flatRows.push({ ...grandBioAcc, rowType: 'GRAND', csvLabel: grandBioAcc.whDisp });
    channelsToShow.forEach(ch => {
      const sub = grandBioAcc.byCh[ch] || { totalBio: 0, byFactory: {}, byFam: {} };
      flatRows.push({
        whDisp: `Total ${ch}`,
        csvLabel: `TOTAL ALL WH - ${ch}`,
        rowType: 'GRAND_CH',
        chName: ch,
        totalBio: sub.totalBio,
        byFactory: sub.byFactory,
        byFam: sub.byFam
      });
    });

    srState.summaryExportRows = flatRows.map(r => {
      const safeTot = r.totalBio || 1;
      const obj = {
        label: r.csvLabel,
        totalBio: r.totalBio,
        byFactory: r.byFactory,
        byFam: r.byFam,
        pctFactory: {}
      };
      sortedFactories.forEach(f => {
        obj.pctFactory[f] = r.totalBio > 0 ? ((r.byFactory[f] || 0) / safeTot) * 100 : 0;
      });
      return obj;
    });
    srState.summaryExportFactories = sortedFactories;
    srState.summaryExportFams = sortedFams;

    const fmtBio = (v) => (Number(v) || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtPct = (v) => `${(Number(v) || 0).toFixed(1).replace('.', ',')}%`;

    tbody.innerHTML = flatRows.map(row => {
      const isGrand = row.rowType === 'GRAND';
      const isGrandCh = row.rowType === 'GRAND_CH';
      const isWhCh = row.rowType === 'WH_CH';
      const safeTot = row.totalBio || 1;

      const rowCls = isGrand
        ? 'bg-[#0F294A] text-white font-extrabold border-t-2 border-amber-400'
        : (isGrandCh
          ? 'bg-[#163660] text-slate-100 font-semibold'
          : (isWhCh
            ? 'bg-white hover:bg-blue-50/50 text-slate-700 font-semibold'
            : 'bg-[#E6F0FA] hover:bg-sky-100/80 text-[#1E3A5F] font-extrabold border-t border-slate-300'));

      const borderCls = (isGrand || isGrandCh) ? 'border-slate-600' : 'border-slate-300';

      let labelHtml = row.whDisp;
      let labelCellCls = `px-2 py-0.5 border-r ${borderCls} text-left`;
      if (isGrand) {
        labelCellCls += ' text-amber-300';
      } else if (isGrandCh) {
        const badge = row.chName === 'WS'
          ? 'bg-sky-400/20 text-sky-200 border-sky-400/40'
          : 'bg-amber-400/20 text-amber-200 border-amber-400/40';
        labelCellCls = `pl-5 pr-2 py-0.5 border-r ${borderCls} text-left`;
        labelHtml = `<span class="px-1.5 py-0.2 rounded-xs border text-[9.5px] font-bold ${badge}">${row.whDisp}</span>`;
      } else if (isWhCh) {
        const badge = row.chName === 'WS'
          ? 'bg-sky-50 text-sky-800 border-sky-300'
          : 'bg-slate-100 text-slate-700 border-slate-300';
        labelCellCls = `pl-5 pr-2 py-0.5 border-r ${borderCls} text-left`;
        labelHtml = `<span class="px-1.5 py-0.2 rounded-xs border text-[9.5px] font-bold ${badge}">${row.whDisp}</span>`;
      }

      const factoryCells = sortedFactories.map(f => {
        const val = row.byFactory[f] || 0;
        return `<td class="px-1.5 py-0.5 border-r ${borderCls} text-right font-mono">${fmtBio(val)}</td>`;
      }).join('');

      const totalBioBg = isGrand
        ? 'text-amber-300 bg-[#173863]'
        : (isGrandCh ? 'text-amber-200' : (isWhCh ? 'text-[#1E3A5F] bg-slate-50 font-bold' : 'text-slate-900 bg-[#D5E6F7] font-extrabold'));
      const totalBioCell = `<td class="px-2 py-0.5 border-r ${borderCls} text-right font-mono ${totalBioBg}">${fmtBio(row.totalBio)}</td>`;

      const famCells = sortedFams.map(fm => {
        const val = row.byFam[fm] || 0;
        return `<td class="px-1.5 py-0.5 border-r ${borderCls} text-right font-mono">${fmtBio(val)}</td>`;
      }).join('');

      const pctCells = sortedFactories.map(f => {
        const val = row.byFactory[f] || 0;
        const pct = row.totalBio > 0 ? (val / safeTot) * 100 : 0;
        const pctCls = (isGrand || isGrandCh) ? 'text-emerald-300' : 'text-emerald-700';
        return `<td class="px-1.5 py-0.5 border-r ${borderCls} text-right font-bold ${pctCls}">${fmtPct(pct)}</td>`;
      }).join('');

      return `
        <tr class="${rowCls}">
          <td class="${labelCellCls}">${labelHtml}</td>
          ${factoryCells}
          ${totalBioCell}
          ${famCells}
          ${pctCells}
        </tr>
      `;
    }).join('');

    setSummarizeButtonEnabled(true);
  }

  // =========================================================================
  // TRIGGER KE ANALYTICAL ASSISTANT MODULE (qmaps/js/analytical-assistant.js)
  // =========================================================================
  window.toggleBioSalesDashboard = async function () {
    if (srState.isBusy) return;
    if (!srState.hasQueried || !srState.lastMetrics || srState.lastMetrics.totalRows === 0) {
      if (typeof showToast === 'function') {
        showToast('Pilih periode dan klik Inquiry terlebih dahulu untuk menampilkan data sebelum menjalankan Analytical Assistant.', 'warning');
      }
      return;
    }

    const loaded = await ensureAnalyticalAssistantLoaded();
    if (!loaded || !window.QmapsAnalyticalAssistant) {
      if (typeof showToast === 'function') {
        showToast('File qmaps/js/analytical-assistant.js belum ditemukan di server.', 'error');
      }
      return;
    }

    window.QmapsAnalyticalAssistant.init();
    window.QmapsAnalyticalAssistant.updateMetrics(srState.lastMetrics);
    window.QmapsAnalyticalAssistant.setVisible(true, true);
  };

  window.setBioSalesDashboardVisible = function (show, autoPlay = false) {
    if (window.QmapsAnalyticalAssistant) {
      window.QmapsAnalyticalAssistant.setVisible(show, autoPlay);
    }
  };

  // =========================================================================
  // KOLOM TABEL FIT-IN-FRAME (100% LEBAR LAYAR, TANPA SCROLLBAR KE SAMPING)
  // =========================================================================
  const TABLE_COLUMNS = [
    { label: 'Sales Date', width: '5.8%', align: 'center', getVal: r => formatSalesDateDisplay(r) },
    { label: 'Ws. Name', width: '7.4%', align: 'left', bold: true, wrap: true, getVal: r => r._whProper || formatProperWh(pickField(r, ['Ws. Name'])) },
    { label: 'CH', width: '4.2%', align: 'center', bold: true, getVal: r => r._chGroup || normalizeChGroup(pickField(r, ['CH'])) },
    { label: 'Region', width: '3.6%', align: 'center', getVal: r => pickField(r, ['Region']) },
    { label: 'Customer Code', width: '6.2%', align: 'center', getVal: r => pickField(r, ['Customer Code']) },
    { label: 'Customer Name', width: '14.5%', align: 'left', wrap: true, getVal: r => pickField(r, ['Customer Name']) },
    { label: 'Pita Cukai', width: '4.8%', align: 'center', bold: true, getVal: r => r._pitaCukai || extractPitaCukai(pickField(r, ['Batch No.', 'batch_no', 'Batch No'], '')) },
    { label: 'Prod. Code', width: '6.5%', align: 'center', getVal: r => pickField(r, ['Prod. Code', 'prod_code']) },
    { label: 'Brand', width: '15.8%', align: 'left', wrap: true, getVal: r => pickField(r, ['Brand', 'Prod. Name']) },
    { label: 'Sales Qty.', width: '5.0%', align: 'right', isNum: true, getVal: r => Number(pickField(r, ['Sales Qty.'], 0)) || 0 },
    { label: 'Sales Price', width: '9.2%', align: 'right', isCurrency: true, getVal: r => Number(pickField(r, ['Sales Price'], 0)) || 0 },
    { label: 'Bio', width: '4.8%', align: 'right', isBio: true, getVal: r => Number(pickField(r, ['Bio', 'BIO'], 0)) || 0 },
    { label: 'FACTORY', width: '5.6%', align: 'center', getVal: r => pickField(r, ['FACTORY']) },
    { label: 'FAM', width: '6.6%', align: 'center', wrap: true, getVal: r => pickField(r, ['FAM']) }
  ];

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
    if (srState.isBusy) return;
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
    if (srState.isBusy) return;
    const set = srState.multiFilters[filterKey];
    if (!set) return;
    if (checked) set.add(val);
    else set.delete(val);
    updateSrMultiButtonLabel(filterKey);
  };

  window.selectAllSrMulti = function (filterKey, selectAll) {
    if (srState.isBusy) return;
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
      listEl.innerHTML = `<div class="py-2 text-center text-slate-400">Tidak ada opsi tersedia</div>`;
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
  // INJECT & RESET TAMPILAN WORKSPACE UTAMA (PERIOD GATEKEEPER)
  // =========================================================================
  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    if (mainEl) mainEl.classList.add('relative');

    const maxDateStr = srState.latestDataDateIso || getTodayIsoString();

    const section = document.createElement('section');
    section.id = 'tab-salesreport';
    section.className = 'hidden relative flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F8FAFC]';
    section.innerHTML = `
      <!-- Action Toolbar Atas -->
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5">
          <span class="text-[11.5px] font-extrabold text-[#2B547E]">📈 Sales Detail View</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" id="srRepInquiryBtn" onclick="runSalesReportInquiry(false)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10.5px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="srRepInquiryLabel">Inquiry</span>
          </button>
          <button type="button" id="srRepSummarizeBtn" disabled onclick="openSalesBioSummaryModal()"
            title="Klik Inquiry terlebih dahulu untuk mengaktifkan Summarize"
            class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed">
            <span>∑</span>
            <span>Summarize</span>
          </button>
          <button type="button" onclick="exportSalesReportCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="if(!window.__SR_IS_BUSY__) { resetSalesDetailViewState(); switchTab('utama'); }"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <!-- Filter Box 2 Baris x 5 Kolom -->
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1 text-[10.5px] shrink-0">
        ${buildMultiSelectHtml('wh', 'Ws. Name', true)}
        ${buildMultiSelectHtml('region', 'Region', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label>
          <input type="text" id="srRepFilterCust" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Customer Code..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        ${buildMultiSelectHtml('factory', 'FACTORY', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label>
          <input type="date" id="srRepFilterDateFrom" value="" max="${maxDateStr}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
        </div>

        ${buildMultiSelectHtml('ch', 'CH', true)}
        ${buildMultiSelectHtml('brand', 'Brand', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label>
          <input type="text" id="srRepFilterCompany" onkeyup="if(event.key==='Enter') runSalesReportInquiry(false)" placeholder="Customer Name..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" />
        </div>
        ${buildMultiSelectHtml('fam', 'FAM', false)}
        <div class="flex items-center gap-1.5">
          <label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label>
          <input type="date" id="srRepFilterDateTo" value="" max="${maxDateStr}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
        </div>
      </div>

      <!-- Baris Polos Trigger ANALYTICAL ASSISTANT -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="srRepDashToggleBtn" disabled onclick="toggleBioSalesDashboard()"
            title="Pilih periode dan klik Inquiry terlebih dahulu untuk mengaktifkan Analytical Assistant"
            class="px-2.5 py-0.5 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-not-allowed shrink-0">
            <span>▼</span>
            <span>PLAY</span>
          </button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
            ANALYTICAL ASSISTANT
          </span>
        </div>

        <span id="srRepDashPeriodPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-600 flex items-center gap-1.5 shrink-0">
          <span>📅</span>
          <span>Pilih Start Date / End Date lalu klik Inquiry</span>
        </span>
      </div>

      <!-- Header Bar & Additional Inquiry -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9.5px]">▶</span>
          <span>Sales Detail View</span>
          <span id="srRepShowingLabel" class="ml-1 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
          <span id="srRepProgressiveProgress" class="ml-1 font-semibold text-slate-500 text-[10px]"></span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span id="srRepBatchNoticeText" class="text-[10px] font-semibold text-blue-700 hidden xl:inline">
            ※ Data is retrieved upto 100,000 rows. Click "Add Inquiry" if total count is more than 100,000 rows.
          </span>
          <button type="button" id="srRepAddInquiryBtn" disabled onclick="runSalesReportInquiry(true)"
            class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0">
            Additional Inquiry (+100,000)
          </button>
        </div>
      </div>

      <!-- Empty Prompt Placeholder Sebelum Filter Periode Dipilih -->
      <div id="srPeriodPromptBox" class="flex-1 min-h-[200px] bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-1.5 text-slate-500 p-6 text-center">
        <span class="text-[12.5px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</span>
        <span class="text-[11px] max-w-md">Silakan tentukan <b>Start Date / End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel ringkasan dan rincian penjualan.</span>
      </div>

      <!-- Frame Tabel Utama (Tersembunyi sampai Inquiry dilakukan + 40 Baris Progressive Scroll) -->
      <div id="srDetailSectionWrap" class="hidden relative w-full flex-1 min-h-[150px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="srRepLoadingOverlay" style="display: none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2.5 px-4">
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
              <div id="srRepLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width: 0%;"></div>
            </div>
          </div>
        </div>

        <div id="srRepTableScrollWrap" onscroll="onSrVirtualTableScroll()" class="w-full h-full overflow-x-auto lg:overflow-x-hidden overflow-y-auto">
          <table class="w-full table-fixed border-collapse text-[10px]">
            <thead id="srRepTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="srRepTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
          </table>
        </div>
      </div>

      <!-- Popup Modal Summarize Volume Bio -->
      <div id="srBioSummaryModal" onclick="closeSalesBioSummaryModal()"
        class="hidden fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4">
        <div onclick="event.stopPropagation()"
          class="w-full max-w-[1280px] max-h-[85vh] bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col">
          <div class="px-3 py-2 bg-[#1E3A5F] text-white flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 font-extrabold text-[11.5px]">
              <span>∑</span>
              <span>Summarize — Volume Bio by Warehouse & Channel</span>
            </div>
            <button type="button" onclick="closeSalesBioSummaryModal()"
              class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center cursor-pointer">
              ✕
            </button>
          </div>
          <div class="p-2.5 overflow-auto bg-[#F8FAFC]">
            <div id="srBioSummarySectionWrap" class="w-full bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
              <div class="w-full overflow-x-auto">
                <table class="w-full table-fixed border-collapse text-[10.5px]">
                  <thead id="srBioSummaryHead" class="bg-[#2B547E] text-white font-extrabold border-b border-slate-300 select-none"></thead>
                  <tbody id="srBioSummaryBody" class="divide-y divide-slate-200 text-slate-800"></tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Full-Page Click Blocker saat Inquiry / Additional Inquiry berjalan -->
      <div id="srPageLockOverlay" class="hidden absolute inset-0 z-[100] bg-slate-900/10 cursor-wait"></div>
    `;
    mainEl.appendChild(section);
    renderTableHeader();
    ensureWakeupAudioEl();
  }

  function renderTableHeader() {
    const thead = document.getElementById('srRepTableHead');
    if (!thead) return;
    thead.innerHTML = `<tr>${TABLE_COLUMNS.map(col =>
      `<th style="width:${col.width};text-align:${col.align};" class="px-1 py-1 border-r border-slate-300 whitespace-normal break-words leading-tight text-[9.5px]">${col.label}</th>`
    ).join('')}</tr>`;
  }

  // =========================================================================
  // PROGRESSIVE LAZY-RENDER ENGINE: 40 BARIS AWAL -> BERTAHAP SAAT SCROLL KE BAWAH
  // =========================================================================
  function buildRowHtml(r, idx) {
    const rowBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
    let cells = '';
    for (let c = 0; c < TABLE_COLUMNS.length; c++) {
      const col = TABLE_COLUMNS[c];
      let val = col.getVal(r);
      if (col.isCurrency) val = 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
      else if (col.isNum) val = (Number(val) || 0).toLocaleString('id-ID');
      else if (col.isBio) val = (Number(val) || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const boldCls = col.bold ? 'font-bold text-slate-900' : '';
      const wrapCls = col.wrap ? 'whitespace-normal break-words leading-tight' : 'whitespace-nowrap';
      cells += `<td style="width:${col.width};text-align:${col.align};" class="px-1 py-0.5 border-r border-slate-200 ${wrapCls} ${boldCls}" title="${val}">${val}</td>`;
    }
    return `<tr class="${rowBg} hover:bg-blue-50/70">${cells}</tr>`;
  }

  function updateProgressiveRenderLabel() {
    const progEl = document.getElementById('srRepProgressiveProgress');
    if (!progEl) return;
    const loaded = srState.loadedCount;
    const shown = srState.renderedCount;
    if (!srState.hasQueried || loaded === 0) {
      progEl.textContent = '';
    } else if (shown < loaded) {
      progEl.textContent = `• Tergambar ${shown.toLocaleString('id-ID')} dari ${loaded.toLocaleString('id-ID')} baris (scroll ke bawah untuk memuat lanjutan)`;
    } else {
      progEl.textContent = `• Seluruh ${loaded.toLocaleString('id-ID')} baris telah tergambar`;
    }
  }

  function appendNextSalesBatch(reset = false) {
    const tbody = document.getElementById('srRepTableBody');
    if (!tbody) return;

    const totalLoaded = srState.loadedCount;
    if (reset) {
      tbody.innerHTML = '';
      srState.renderedCount = 0;
    }

    if (totalLoaded <= 0) {
      if (srState.hasQueried) {
        tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data di Cloudflare D1 maupun Arsip R2 pada rentang tanggal/filter yang dipilih. Ubah Start Date / End Date lalu klik Inquiry.</td></tr>`;
      }
      updateProgressiveRenderLabel();
      return;
    }

    if (srState.renderedCount >= totalLoaded) {
      updateProgressiveRenderLabel();
      return;
    }

    const nextEnd = Math.min(totalLoaded, srState.renderedCount + BATCH_RENDER_SIZE);
    let htmlChunk = '';
    for (let i = srState.renderedCount; i < nextEnd; i++) {
      htmlChunk += buildRowHtml(srState.filteredRecords[i], i);
    }

    tbody.insertAdjacentHTML('beforeend', htmlChunk);
    srState.renderedCount = nextEnd;
    updateProgressiveRenderLabel();
  }

  window.onSrVirtualTableScroll = function () {
    if (srState.isBusy) return;
    const wrap = document.getElementById('srRepTableScrollWrap');
    if (!wrap || !srState.hasQueried) return;
    if (srState.renderedCount >= srState.loadedCount) return;

    const nearBottom = wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 120;
    if (nearBottom) {
      appendNextSalesBatch(false);
    }
  };

  function updateTableHeaderStatusAndRender(resetScrollTop = true, onDone = null) {
    const showingEl = document.getElementById('srRepShowingLabel');
    const scrollWrap = document.getElementById('srRepTableScrollWrap');

    const total = srState.filteredRecords.length;
    const loaded = srState.loadedCount;

    if (showingEl) {
      showingEl.textContent = `(${loaded.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;
    }

    syncAddInquiryBtnState();

    if (resetScrollTop && scrollWrap) {
      scrollWrap.scrollTop = 0;
    }

    appendNextSalesBatch(resetScrollTop);
    if (onDone) onDone();
  }

  // =========================================================================
  // FETCH DATA DARI CLOUDFLARE D1 (/api/sales_detail) + FALLBACK ARSIP R2
  // =========================================================================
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
      ch: new Set(ALLOWED_CH_LIST),
      region: new Set(),
      factory: new Set(),
      brand: new Set(),
      fam: new Set()
    };

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const wh = r._whProper || formatProperWh(r['Ws. Name']);
      const reg = r['Region'];
      const fac = r['FACTORY'];
      const brd = r['Brand'];
      const fam = r['FAM'];
      if (wh && wh !== '-' && wh !== 'KA_Wh') sets.wh.add(wh);
      if (reg && reg !== '-') sets.region.add(String(reg).trim());
      if (fac && fac !== '-') sets.factory.add(String(fac).trim());
      if (brd && brd !== '-') sets.brand.add(String(brd).trim());
      if (fam && fam !== '-') sets.fam.add(String(fam).trim());
    }

    srState.optionsCache.wh = Array.from(sets.wh).sort(compareWarehousesByPriority);
    srState.optionsCache.ch = ALLOWED_CH_LIST;
    srState.optionsCache.region = Array.from(sets.region).sort();
    srState.optionsCache.factory = Array.from(sets.factory).sort();
    srState.optionsCache.brand = Array.from(sets.brand).sort();
    srState.optionsCache.fam = Array.from(sets.fam).sort();
  }

  async function ensureProductMapLoaded() {
    if (__productMapCache) return __productMapCache;
    const map = {};
    try {
      const res = await fetch('/api/product_detail');
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          for (let i = 0; i < list.length; i++) {
            const p = list[i];
            const code = String(p['Prod. Code'] || p.prod_code || '').trim().toUpperCase();
            if (!code) continue;
            map[code] = {
              brand: String(p['Prod. Name'] || p.prod_name || '').trim(),
              stick: Number(p['Stick'] ?? p.stick ?? 0) || 0,
              factory: String(p['FACTORY'] || p.factory || '').trim(),
              fam: String(p['FAM'] || p.fam || '').trim()
            };
          }
        }
      }
    } catch (err) {
      console.warn('[SalesDetail] Gagal memuat master product_detail:', err);
    }
    __productMapCache = map;
    return map;
  }

  function mapR2ArchiveRowToUi(raw, prodMap) {
    const prodCode = String(raw.prod_code || raw['Prod. Code'] || '').trim();
    const pInfo = prodMap[prodCode.toUpperCase()] || null;
    const salesQty = Number(raw.sales_qty ?? raw['Sales Qty.'] ?? 0) || 0;
    const stick = pInfo ? pInfo.stick : 0;
    const bio = raw.BIO !== undefined
      ? (Number(raw.BIO) || 0)
      : (raw.Bio !== undefined ? (Number(raw.Bio) || 0) : ((salesQty * stick) / 10000.0));
    const chMid = String(raw.channel_mid || raw['Channel(Mid)'] || '').trim();
    const chGroup = chMid.toLowerCase() === 'wholesaler' ? 'WS' : 'NON WS';

    return {
      'No': raw.row_no ?? raw['No'] ?? '',
      'Org. Code': raw.org_code ?? raw['Org. Code'] ?? '',
      'Org. Name': raw.org_name ?? raw['Org. Name'] ?? '',
      'From W/H': raw.from_wh ?? raw['From W/H'] ?? '',
      'Ws. Name': raw.ws_name ?? raw['Ws. Name'] ?? '',
      'Region': raw.region ?? raw['Region'] ?? '',
      'Sales Man': raw.sales_man ?? raw['Sales Man'] ?? '',
      'Sales Man Name': raw.sales_man_name ?? raw['Sales Man Name'] ?? '',
      'Sales Date': raw.sales_date ?? raw['Sales Date'] ?? '',
      'Sales Time': raw.sales_time ?? raw['Sales Time'] ?? '',
      'Customer Code': raw.customer_code ?? raw['Customer Code'] ?? '',
      'Customer Name': raw.customer_name ?? raw['Customer Name'] ?? '',
      'Channel(High)': raw.channel_high ?? raw['Channel(High)'] ?? '',
      'Channel(Mid)': chMid,
      'Channel(Low)': raw.channel_low ?? raw['Channel(Low)'] ?? '',
      'CH': raw.CH || chGroup,
      'Prod. Code': prodCode,
      'Batch No.': raw.batch_no ?? raw['Batch No.'] ?? '',
      'Prod. Name': raw.prod_name ?? raw['Prod. Name'] ?? '',
      'Brand': (pInfo && pInfo.brand) ? pInfo.brand : (raw.prod_name || raw['Brand'] || '-'),
      'FACTORY': (pInfo && pInfo.factory) ? pInfo.factory : (raw['FACTORY'] || ''),
      'FAM': (pInfo && pInfo.fam) ? pInfo.fam : (raw['FAM'] || ''),
      'Virtual Customer': raw.virtual_customer ?? raw['Virtual Customer'] ?? '',
      'Virtual Customer Name': raw.virtual_customer_name ?? raw['Virtual Customer Name'] ?? '',
      'Remark': raw.remark ?? raw['Remark'] ?? '',
      'Sales Qty.': salesQty,
      'Stick': stick,
      'BIO': bio,
      'Bio': bio,
      'Sales Price': Number(raw.sales_price ?? raw['Sales Price'] ?? 0) || 0
    };
  }

  async function fetchSingleMonthFromD1(mk, forceRefresh = false) {
    if (!forceRefresh && srState.monthCache[mk] && srState.monthCache[mk].length > 0) {
      return srState.monthCache[mk];
    }

    const expectedMonthNum = Number(mk.split('-')[1] || 0);
    const monthRows = [];
    const limit = 10000; // sesuai batas maksimal worker.js
    let offset = 0;
    let knownTotal = null;
    let fetchOk = false;

    try {
      // 1. Coba ambil dari Cloudflare D1 terlebih dahulu
      while (true) {
        const url = `${SALES_API_URL}?months=${encodeURIComponent(mk)}&limit=${limit}&offset=${offset}&_t=${Date.now()}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) break;

        fetchOk = true;
        const json = await res.json();
        const rawArr = Array.isArray(json.rows) ? json.rows : [];
        if (json.total !== null && json.total !== undefined) {
          knownTotal = Number(json.total);
        }

        for (let j = 0; j < rawArr.length; j++) {
          const norm = normalizeRow(rawArr[j], RAW_HEADERS_12, expectedMonthNum);
          if (norm) monthRows.push(norm);
        }

        offset += rawArr.length;
        if (rawArr.length < limit || (knownTotal !== null && offset >= knownTotal)) break;
      }

      // 2. Fallback otomatis ke arsip Cloudflare R2 jika bulan tidak ada di D1
      if (monthRows.length === 0) {
        const archRes = await fetch(`/api/sales_detail/archive/${encodeURIComponent(mk)}`);
        if (archRes.ok) {
          fetchOk = true;
          const archJson = await archRes.json();
          const archRows = Array.isArray(archJson.rows) ? archJson.rows : [];
          if (archRows.length > 0) {
            const prodMap = await ensureProductMapLoaded();
            for (let j = 0; j < archRows.length; j++) {
              const mapped = mapR2ArchiveRowToUi(archRows[j], prodMap);
              const norm = normalizeRow(mapped, RAW_HEADERS_12, expectedMonthNum);
              if (norm) monthRows.push(norm);
            }
          }
        }
      }
    } catch (err) {
      console.warn(`[SalesDetail] Gagal memuat data bulan ${mk} (D1/R2):`, err);
    }

    if (fetchOk && monthRows.length > 0) {
      srState.monthCache[mk] = monthRows;
    } else {
      delete srState.monthCache[mk];
    }
    return monthRows;
  }

  async function resolveLatestAvailableDataDate(forceRefresh = false) {
    if (!forceRefresh && srState.latestDataDateIso) return srState.latestDataDateIso;
    try {
      const res = await fetch(`${SALES_API_URL}?limit=1&offset=0&_t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const rows = Array.isArray(json.rows) ? json.rows : [];
        if (rows.length > 0) {
          const norm = normalizeRow(rows[0], RAW_HEADERS_12, 0);
          const dIso = toIsoDateComparable(norm);
          if (dIso && /^\d{4}-\d{2}-\d{2}$/.test(dIso)) {
            srState.latestDataDateIso = dIso;
            return srState.latestDataDateIso;
          }
        }
      }
    } catch (_) {}

    srState.latestDataDateIso = getTodayIsoString();
    return srState.latestDataDateIso;
  }

  async function fetchMonthlyRecordsForRange(dateFromIso, dateToIso, updateOverlay = false, skipOptionsRebuild = false, forceRefresh = false) {
    const monthKeys = getMonthKeysInRange(dateFromIso, dateToIso);
    if (monthKeys.length === 0) return [];

    if (updateOverlay) {
      setRetrieveProgress(25, 0, 0, `Memuat ${monthKeys.length} bulan (D1 / R2 Archive)...`);
    }

    let completed = 0;
    const chunks = await Promise.all(
      monthKeys.map(async (mk) => {
        const rows = await fetchSingleMonthFromD1(mk, forceRefresh);
        completed += 1;
        if (updateOverlay) {
          const pct = Math.round(25 + (completed / monthKeys.length) * 45);
          setRetrieveProgress(pct, 0, 0, `Loaded ${completed}/${monthKeys.length} bulan (${mk})...`);
        }
        return rows;
      })
    );

    const combined = [];
    for (let i = 0; i < chunks.length; i++) {
      const arr = chunks[i];
      for (let j = 0; j < arr.length; j++) {
        combined.push(arr[j]);
      }
    }

    if (!skipOptionsRebuild) {
      rebuildChecklistOptionsFromRecords(combined);
    }
    return combined;
  }

  function matchesAttributeFilters(r, filterCtx) {
    const {
      isTopMgr, allowedRegs,
      selWh, selCh, selReg, selFactory, selBrand, selFam,
      custQ, compQ
    } = filterCtx;

    const rReg = String(r['Region'] || '').toUpperCase().trim();
    if (!isTopMgr && allowedRegs.length > 0 && !allowedRegs.includes(rReg)) return false;

    const hasUpperMatch = (setObj, rawVal) => {
      if (!setObj || setObj.size === 0) return true;
      const target = String(rawVal || '').toUpperCase().trim();
      for (const item of setObj) {
        if (String(item).toUpperCase().trim() === target) return true;
      }
      return false;
    };

    const whNorm = r._whProper || formatProperWh(r['Ws. Name']);
    const chNorm = r._chGroup || normalizeChGroup(r['CH']);

    if (!hasUpperMatch(selWh, whNorm)) return false;
    if (!hasUpperMatch(selCh, chNorm)) return false;
    if (!hasUpperMatch(selReg, rReg)) return false;
    if (!hasUpperMatch(selFactory, r['FACTORY'])) return false;
    if (!hasUpperMatch(selBrand, r['Brand'])) return false;
    if (!hasUpperMatch(selFam, r['FAM'])) return false;

    if (custQ && !String(r['Customer Code'] || '').toLowerCase().includes(custQ)) return false;
    if (compQ && !String(r['Customer Name'] || '').toLowerCase().includes(compQ)) return false;

    return true;
  }

  window.preloadMonthOptionsOnDateChange = async function () {
    if (srState.isBusy) return;
    const rawFrom = (document.getElementById('srRepFilterDateFrom')?.value || '').trim();
    const rawTo = (document.getElementById('srRepFilterDateTo')?.value || '').trim();
    const dateFrom = rawFrom || rawTo;
    const dateTo = rawTo || rawFrom;
    if (!dateFrom || !dateTo) return;
    syncDynamicBatchSizeByDateRange(dateFrom, dateTo);
    try {
      await fetchMonthlyRecordsForRange(dateFrom, dateTo, false, false, false);
    } catch (_) {}
  };

  window.resetSalesDetailViewState = function () {
    if (srState.isBusy) return;
    if (window.QmapsAnalyticalAssistant) {
      window.QmapsAnalyticalAssistant.setVisible(false, false);
    }
    srState.filteredRecords = [];
    srState.summaryExportRows = [];
    srState.loadedCount = 0;
    srState.renderedCount = 0;
    srState.hasQueried = false;
    srState.lastMetrics = null;
    showLoadingOverlay(false);
    setAssistantPlayButtonEnabled(false);
    window.closeSalesBioSummaryModal();
    setSummarizeButtonEnabled(false);

    const detailWrap = document.getElementById('srDetailSectionWrap');
    if (detailWrap) {
      detailWrap.classList.add('hidden');
      detailWrap.classList.remove('flex');
    }
    document.getElementById('srPeriodPromptBox')?.classList.remove('hidden');

    Object.keys(srState.multiFilters).forEach(k => {
      srState.multiFilters[k].clear();
      updateSrMultiButtonLabel(k);
    });

    const maxDateStr = srState.latestDataDateIso || getTodayIsoString();
    const df = document.getElementById('srRepFilterDateFrom');
    const dt = document.getElementById('srRepFilterDateTo');
    if (df) {
      df.value = '';
      df.max = maxDateStr;
    }
    if (dt) {
      dt.value = '';
      dt.max = maxDateStr;
    }
    syncDynamicBatchSizeByDateRange();

    const pillEl = document.getElementById('srRepDashPeriodPill');
    if (pillEl) {
      pillEl.innerHTML = `<span>📅</span><span>Pilih Start Date / End Date lalu klik Inquiry</span>`;
    }

    const custInp = document.getElementById('srRepFilterCust');
    const compInp = document.getElementById('srRepFilterCompany');
    if (custInp) custInp.value = '';
    if (compInp) compInp.value = '';

    updateTableHeaderStatusAndRender(true);
  };

  // =========================================================================
  // EKSEKUSI INQUIRY (WAJIB PILIH PERIODE) & KIRIM METRIK KE ANALYTICAL ASSISTANT
  // =========================================================================
  window.runSalesReportInquiry = async function (appendMore = false) {
    if (srState.isBusy) return;
    injectSalesReportSection();
    ensureWakeupAudioEl();
    if (window.QmapsAnalyticalAssistant) {
      window.QmapsAnalyticalAssistant.stopVoice(false);
    }

    const rawFrom = (document.getElementById('srRepFilterDateFrom')?.value || '').trim();
    const rawTo = (document.getElementById('srRepFilterDateTo')?.value || '').trim();

    if (!rawFrom && !rawTo) {
      if (typeof showToast === 'function') {
        showToast('Pilih filter periode (Start Date / End Date) terlebih dahulu!', 'warning');
      }
      return;
    }

    const dateFrom = rawFrom || rawTo;
    const dateTo = rawTo || rawFrom;
    syncDynamicBatchSizeByDateRange();

    window.closeSalesBioSummaryModal();
    document.querySelectorAll('[id^="srMsPanel_"]').forEach(p => {
      p.classList.add('hidden');
      p.classList.remove('flex');
    });

    document.getElementById('srPeriodPromptBox')?.classList.add('hidden');
    const detailWrap = document.getElementById('srDetailSectionWrap');
    if (detailWrap) {
      detailWrap.classList.remove('hidden');
      detailWrap.classList.add('flex');
    }

    const inqLbl = document.getElementById('srRepInquiryLabel');
    window.__SR_IS_BUSY__ = true;
    showLoadingOverlay(true);
    if (inqLbl) inqLbl.textContent = 'Retrieving...';
    setRetrieveProgress(10, 0, 0, 'Retrieving Sales Detail...');

    await new Promise(r => requestAnimationFrame(r));

    try {
      if (appendMore) {
        const prevLoaded = srState.loadedCount;
        const nextLoaded = Math.min(srState.filteredRecords.length, srState.loadedCount + srState.pageSize);
        setRetrieveProgress(50, prevLoaded, srState.filteredRecords.length, 'Loading Additional Rows...');
        await new Promise(r => requestAnimationFrame(r));

        srState.loadedCount = nextLoaded;
        setRetrieveProgress(90, nextLoaded, srState.filteredRecords.length, 'Rendering Table...');
        await new Promise(r => requestAnimationFrame(r));

        updateTableHeaderStatusAndRender(false, () => {
          setRetrieveProgress(100, nextLoaded, srState.filteredRecords.length, 'Data Retrieved!');
          window.__SR_IS_BUSY__ = false;
          showLoadingOverlay(false);
          requestAnimationFrame(() => playRetrieveDoneWakeup());
        });
        return;
      }

      const recordsPool = await fetchMonthlyRecordsForRange(dateFrom, dateTo, true, false, false);
      srState.hasQueried = true;

      const hasGlobalState = typeof state !== 'undefined' && state !== null;
      const u = (hasGlobalState && state.currentUser) ? state.currentUser : {};
      const pos = String(u.position || '').toUpperCase().trim();
      const isTopMgr = !pos || ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
      const allowedRegs = (hasGlobalState && Array.isArray(state.allowedRegions))
        ? state.allowedRegions.map(x => String(x).toUpperCase().trim())
        : [];

      const filterCtx = {
        isTopMgr,
        allowedRegs,
        selWh: srState.multiFilters.wh,
        selCh: srState.multiFilters.ch,
        selReg: srState.multiFilters.region,
        selFactory: srState.multiFilters.factory,
        selBrand: srState.multiFilters.brand,
        selFam: srState.multiFilters.fam,
        custQ: (document.getElementById('srRepFilterCust')?.value || '').trim().toLowerCase(),
        compQ: (document.getElementById('srRepFilterCompany')?.value || '').trim().toLowerCase()
      };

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

      const brandDailyMap = {};
      const brandMetaMap = {};
      const whDailyMap = {};
      const whMetaMap = {};
      const whBrandFamAcc = {};
      const regDailyMap = {};
      const regMetaMap = {};
      const regWsDailyMap = {};
      const regWsMetaMap = {};
      const regNonWsDailyMap = {};
      const regNonWsMetaMap = {};
      const chDailyMap = {};
      const chMetaMap = {};
      const famDailyMap = {};
      const famMetaMap = {};

      const whBioSummaryAcc = {};
      const grandBioSummaryAcc = {
        whDisp: '★ TOTAL ALL WH',
        isGrandTotal: true,
        totalBio: 0,
        byFactory: {},
        byFam: {},
        byCh: {
          'WS': { totalBio: 0, byFactory: {}, byFam: {} },
          'NON WS': { totalBio: 0, byFactory: {}, byFam: {} }
        }
      };
      const factorySummaryTotals = {};
      const famSummaryTotals = {};

      srState.filteredRecords = recordsPool.filter(r => {
        if (!matchesAttributeFilters(r, filterCtx)) return false;

        const rowIsoDate = toIsoDateComparable(r);
        if (dateFrom && rowIsoDate && rowIsoDate < dateFrom) return false;
        if (dateTo && rowIsoDate && rowIsoDate > dateTo) return false;

        const rFactory = String(r['FACTORY'] || '').trim();
        const rBrand = String(r['Brand'] || '').trim();
        const rFam = String(r['FAM'] || '').trim();
        const rCh = r._chGroup || normalizeChGroup(r['CH']);
        const rReg = String(r['Region'] || '').trim();
        const rWh = r._whProper || formatProperWh(r['Ws. Name']);

        const qty = Number(r['Sales Qty.']) || 0;
        const amt = Number(r['Sales Price']) || 0;
        const bio = Number(r['Bio']) || 0;

        sumBio += bio;
        sumPack += qty;
        sumAmt += amt;

        const facUp = rFactory.toUpperCase();
        const famUp = rFam.toUpperCase();
        const brandUp = rBrand.toUpperCase();

        const whDispKey = rWh && rWh !== '-' ? rWh : 'OTHER WH';
        const facKey = facUp && facUp !== '-' ? facUp : 'OTHER';
        const famKey = famUp && famUp !== '-' ? famUp : 'OTHER';

        if (!whBioSummaryAcc[whDispKey]) {
          whBioSummaryAcc[whDispKey] = {
            whDisp: whDispKey,
            isGrandTotal: false,
            totalBio: 0,
            byFactory: {},
            byFam: {},
            byCh: {
              'WS': { totalBio: 0, byFactory: {}, byFam: {} },
              'NON WS': { totalBio: 0, byFactory: {}, byFam: {} }
            }
          };
        }
        const wEntry = whBioSummaryAcc[whDispKey];
        wEntry.totalBio += bio;
        wEntry.byFactory[facKey] = (wEntry.byFactory[facKey] || 0) + bio;
        wEntry.byFam[famKey] = (wEntry.byFam[famKey] || 0) + bio;
        wEntry.byCh[rCh].totalBio += bio;
        wEntry.byCh[rCh].byFactory[facKey] = (wEntry.byCh[rCh].byFactory[facKey] || 0) + bio;
        wEntry.byCh[rCh].byFam[famKey] = (wEntry.byCh[rCh].byFam[famKey] || 0) + bio;

        grandBioSummaryAcc.totalBio += bio;
        grandBioSummaryAcc.byFactory[facKey] = (grandBioSummaryAcc.byFactory[facKey] || 0) + bio;
        grandBioSummaryAcc.byFam[famKey] = (grandBioSummaryAcc.byFam[famKey] || 0) + bio;
        grandBioSummaryAcc.byCh[rCh].totalBio += bio;
        grandBioSummaryAcc.byCh[rCh].byFactory[facKey] = (grandBioSummaryAcc.byCh[rCh].byFactory[facKey] || 0) + bio;
        grandBioSummaryAcc.byCh[rCh].byFam[famKey] = (grandBioSummaryAcc.byCh[rCh].byFam[famKey] || 0) + bio;

        factorySummaryTotals[facKey] = (factorySummaryTotals[facKey] || 0) + bio;
        famSummaryTotals[famKey] = (famSummaryTotals[famKey] || 0) + bio;

        const isEsse = famUp.includes('ESSE') || brandUp.includes('ESSE');
        const isJuara = famUp.includes('JUARA') || brandUp.includes('JUARA');
        const isWin = famUp.includes('WIN') || brandUp.includes('WIN');
        const isClimax = famUp.includes('CLIMAX') || brandUp.includes('CLIMAX');
        const isExplicitOtherPartner = famUp.includes('OTHER PARTNER');

        let normFamKey = 'OTHER TSPM';
        if (isEsse) normFamKey = 'ESSE';
        else if (isJuara) normFamKey = 'JUARA';
        else if (isWin) normFamKey = 'WIN';
        else if (isClimax) normFamKey = 'CLIMAX';
        else if (facUp === 'PARTNER' || isExplicitOtherPartner) normFamKey = 'OTHER PARTNER';

        if (rCh && rCh !== '-') {
          if (!chDailyMap[rCh]) chDailyMap[rCh] = {};
          if (!chMetaMap[rCh]) chMetaMap[rCh] = { pack: 0, amt: 0, trx: 0 };
          if (rowIsoDate) chDailyMap[rCh][rowIsoDate] = (chDailyMap[rCh][rowIsoDate] || 0) + bio;
          chMetaMap[rCh].pack += qty;
          chMetaMap[rCh].amt += amt;
          chMetaMap[rCh].trx += 1;
        }

        if (rFam && rFam !== '-') {
          if (!famDailyMap[rFam]) famDailyMap[rFam] = {};
          if (!famMetaMap[rFam]) famMetaMap[rFam] = { pack: 0, amt: 0, trx: 0 };
          if (rowIsoDate) famDailyMap[rFam][rowIsoDate] = (famDailyMap[rFam][rowIsoDate] || 0) + bio;
          famMetaMap[rFam].pack += qty;
          famMetaMap[rFam].amt += amt;
          famMetaMap[rFam].trx += 1;
        }

        if (rReg && rReg !== '-') {
          if (!regDailyMap[rReg]) regDailyMap[rReg] = {};
          if (!regMetaMap[rReg]) regMetaMap[rReg] = { pack: 0, amt: 0, trx: 0, whSet: new Set() };
          if (rowIsoDate) regDailyMap[rReg][rowIsoDate] = (regDailyMap[rReg][rowIsoDate] || 0) + bio;
          regMetaMap[rReg].pack += qty;
          regMetaMap[rReg].amt += amt;
          regMetaMap[rReg].trx += 1;
          if (rWh && rWh !== '-') regMetaMap[rReg].whSet.add(rWh);

          if (rCh === 'WS') {
            if (!regWsDailyMap[rReg]) regWsDailyMap[rReg] = {};
            if (!regWsMetaMap[rReg]) regWsMetaMap[rReg] = { pack: 0, amt: 0, trx: 0 };
            if (rowIsoDate) regWsDailyMap[rReg][rowIsoDate] = (regWsDailyMap[rReg][rowIsoDate] || 0) + bio;
            regWsMetaMap[rReg].pack += qty;
            regWsMetaMap[rReg].amt += amt;
          } else {
            if (!regNonWsDailyMap[rReg]) regNonWsDailyMap[rReg] = {};
            if (!regNonWsMetaMap[rReg]) regNonWsMetaMap[rReg] = { pack: 0, amt: 0, trx: 0 };
            if (rowIsoDate) regNonWsDailyMap[rReg][rowIsoDate] = (regNonWsDailyMap[rReg][rowIsoDate] || 0) + bio;
            regNonWsMetaMap[rReg].pack += qty;
            regNonWsMetaMap[rReg].amt += amt;
          }
        }

        if (rWh && rWh !== '-') {
          if (!whDailyMap[rWh]) whDailyMap[rWh] = {};
          if (!whMetaMap[rWh]) whMetaMap[rWh] = { pack: 0, amt: 0, trx: 0 };
          if (rowIsoDate) whDailyMap[rWh][rowIsoDate] = (whDailyMap[rWh][rowIsoDate] || 0) + bio;
          whMetaMap[rWh].pack += qty;
          whMetaMap[rWh].amt += amt;
          whMetaMap[rWh].trx += 1;

          if (!whBrandFamAcc[rWh]) {
            whBrandFamAcc[rWh] = {
              name: rWh,
              bio: 0,
              fams: { ESSE: 0, WIN: 0, CLIMAX: 0, JUARA: 0, 'OTHER TSPM': 0, 'OTHER PARTNER': 0 }
            };
          }
          whBrandFamAcc[rWh].bio += bio;
          whBrandFamAcc[rWh].fams[normFamKey] = (whBrandFamAcc[rWh].fams[normFamKey] || 0) + bio;
        }

        if (rowIsoDate) {
          dailyBioMap[rowIsoDate] = (dailyBioMap[rowIsoDate] || 0) + bio;
          if (rBrand && rBrand !== '-') {
            if (!brandDailyMap[rBrand]) brandDailyMap[rBrand] = {};
            if (!brandMetaMap[rBrand]) brandMetaMap[rBrand] = { pack: 0, amt: 0, trx: 0, factory: rFactory || '-', fam: rFam || '-' };
            brandDailyMap[rBrand][rowIsoDate] = (brandDailyMap[rBrand][rowIsoDate] || 0) + bio;
            brandMetaMap[rBrand].pack += qty;
            brandMetaMap[rBrand].amt += amt;
            brandMetaMap[rBrand].trx += 1;
          }
        }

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
          else if (isJuara) sumJuara += bio;
          else if (isWin) sumWin += bio;
          else if (isClimax) sumClimax += bio;
        }

        if (rBrand && rBrand !== '-') uniqueProductSet.add(rBrand);
        return true;
      });

      srState.filteredRecords.sort((a, b) => {
        const dateA = toIsoDateComparable(a);
        const dateB = toIsoDateComparable(b);
        if (dateA === dateB) return 0;
        if (!dateA) return 1;
        if (!dateB) return -1;
        return dateB.localeCompare(dateA);
      });

      renderSalesBioSummaryTable(whBioSummaryAcc, grandBioSummaryAcc, factorySummaryTotals, famSummaryTotals);

      const sortedDates = Object.keys(dailyBioMap).sort();
      const dayCount = sortedDates.length || 1;
      const dispFrom = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[0]) : formatIsoToSlash(dateFrom);
      const dispTo = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[sortedDates.length - 1]) : formatIsoToSlash(dateTo);

      const pillEl = document.getElementById('srRepDashPeriodPill');
      if (pillEl) {
        pillEl.innerHTML = `<span>📅</span><span>${dispFrom} - ${dispTo} (${dayCount}d)</span>`;
      }

      const chList = computeEntityAnalytics(chDailyMap, chMetaMap, sortedDates);
      const famList = computeEntityAnalytics(famDailyMap, famMetaMap, sortedDates);
      const allBrandList = computeEntityAnalytics(brandDailyMap, brandMetaMap, sortedDates);
      const whList = computeEntityAnalytics(whDailyMap, whMetaMap, sortedDates);
      const regionList = computeEntityAnalytics(regDailyMap, regMetaMap, sortedDates);
      const regWsList = computeEntityAnalytics(regWsDailyMap, regWsMetaMap, sortedDates);
      const regNonWsList = computeEntityAnalytics(regNonWsDailyMap, regNonWsMetaMap, sortedDates);

      const whBrandFamList = Object.values(whBrandFamAcc)
        .sort((a, b) => b.bio - a.bio)
        .map(w => {
          const wTot = w.bio || 1;
          const famOrder = ['ESSE', 'WIN', 'CLIMAX', 'JUARA', 'OTHER TSPM', 'OTHER PARTNER'];
          const famShares = famOrder.map(fk => ({
            fam: fk,
            bio: w.fams[fk] || 0,
            pct: ((w.fams[fk] || 0) / wTot) * 100
          }));
          return { name: w.name, bio: w.bio, famShares };
        });

      const { topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap } = computeTop10BrandTrends(allBrandList, sortedDates);

      const targetYm = dateTo.slice(0, 7);
      const [tYrNum, tMoNum, tDayNum] = dateTo.split('-').map(Number);
      const monthStartIso = `${targetYm}-01`;

      const ytdYear = dateTo.slice(0, 4);
      const ytdPrevYear = String(Number(ytdYear) - 1);
      const ytdStartIso = `${ytdYear}-01-01`;
      const lyStartIso = `${ytdPrevYear}-01-01`;
      const lyEndIso = `${ytdPrevYear}${dateTo.slice(4)}`;
      const lySamePeriodFromIso = `${String(Number(dateFrom.slice(0, 4)) - 1)}${dateFrom.slice(4)}`;

      const compCacheKey = JSON.stringify({
        dateFrom, dateTo,
        wh: Array.from(filterCtx.selWh).sort(),
        ch: Array.from(filterCtx.selCh).sort(),
        reg: Array.from(filterCtx.selReg).sort(),
        fac: Array.from(filterCtx.selFactory).sort(),
        brd: Array.from(filterCtx.selBrand).sort(),
        fam: Array.from(filterCtx.selFam).sort(),
        custQ: filterCtx.custQ,
        compQ: filterCtx.compQ
      });

      let mtdTargetMonthBio = 0;
      let periodSameLyBio = 0;
      let ytdBio = 0;
      let ytdLastYearBio = 0;

      if (srState.comparisonCache[compCacheKey]) {
        const cached = srState.comparisonCache[compCacheKey];
        mtdTargetMonthBio = cached.mtdTargetMonthBio;
        periodSameLyBio = cached.periodSameLyBio;
        ytdBio = cached.ytdBio;
        ytdLastYearBio = cached.ytdLastYearBio;
      } else {
        setRetrieveProgress(82, srState.filteredRecords.length, srState.filteredRecords.length, `Menghitung Proyeksi EOM & YTD ${ytdYear}...`);

        const [ytdCurrPool, ytdPrevPool] = await Promise.all([
          dateFrom === ytdStartIso ? Promise.resolve(recordsPool) : fetchMonthlyRecordsForRange(ytdStartIso, dateTo, false, true, false),
          fetchMonthlyRecordsForRange(lyStartIso < lySamePeriodFromIso ? lyStartIso : lySamePeriodFromIso, lyEndIso, false, true, false)
        ]);

        for (let i = 0; i < ytdCurrPool.length; i++) {
          const row = ytdCurrPool[i];
          if (!matchesAttributeFilters(row, filterCtx)) continue;
          const rIso = toIsoDateComparable(row);
          const bVal = Number(row['Bio']) || 0;
          if (rIso && rIso >= ytdStartIso && rIso <= dateTo) ytdBio += bVal;
          if (rIso && rIso >= monthStartIso && rIso <= dateTo) mtdTargetMonthBio += bVal;
        }

        for (let i = 0; i < ytdPrevPool.length; i++) {
          const row = ytdPrevPool[i];
          if (!matchesAttributeFilters(row, filterCtx)) continue;
          const rIso = toIsoDateComparable(row);
          const bVal = Number(row['Bio']) || 0;
          if (rIso && rIso >= lyStartIso && rIso <= lyEndIso) ytdLastYearBio += bVal;
          if (rIso && rIso >= lySamePeriodFromIso && rIso <= lyEndIso) periodSameLyBio += bVal;
        }

        srState.comparisonCache[compCacheKey] = { mtdTargetMonthBio, periodSameLyBio, ytdBio, ytdLastYearBio };
      }

      let eomProj;
      if (window.QmapsPredictiveEngine && typeof window.QmapsPredictiveEngine.calculateEomProjection === 'function') {
        eomProj = window.QmapsPredictiveEngine.calculateEomProjection(dateTo, mtdTargetMonthBio, dailyBioMap);
      } else {
        const { wdCount: totalWD } = countWorkingDaysMonToSat(tYrNum, tMoNum, null);
        const { wdCount: elapsedWD } = countWorkingDaysMonToSat(tYrNum, tMoNum, tDayNum);
        const safeElapsed = Math.max(1, elapsedWD);
        const avgPerWd = mtdTargetMonthBio / safeElapsed;
        const projectedBio = elapsedWD >= totalWD ? mtdTargetMonthBio : (avgPerWd * totalWD);
        eomProj = {
          monthName: `${MONTH_NAMES_ID[tMoNum - 1]} ${tYrNum}`,
          elapsedWD,
          totalWD,
          remainingWD: Math.max(0, totalWD - elapsedWD),
          isFullMonth: elapsedWD >= totalWD,
          mtdBio: mtdTargetMonthBio,
          avgPerWd,
          projectedBio
        };
      }

      const filterInfo = buildActiveFilterContextSummary();
      const totalMatched = srState.filteredRecords.length;
      const initialSliceCount = Math.min(totalMatched, srState.pageSize);

      setRetrieveProgress(100, initialSliceCount, totalMatched, 'Data Retrieved!');

      srState.lastMetrics = {
        sumBio, sumPack, sumAmt, uniqueCount: uniqueProductSet.size,
        sumTspm, sumPartner,
        sumEsse, sumJuara, sumOtherTspm,
        sumWin, sumClimax, sumOtherPartner,
        dailyBioMap, whDailyBioMap: whDailyMap, dateFrom, dateTo, totalRows: totalMatched,
        periodSameLyBio, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
        eomProj, topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap,
        chList, regionList, whList, allBrandList, famList, regWsList, regNonWsList, whBrandFamList, filterInfo
      };

      if (window.QmapsAnalyticalAssistant) {
        window.QmapsAnalyticalAssistant.updateMetrics(srState.lastMetrics);
      }

      srState.loadedCount = initialSliceCount;

      updateTableHeaderStatusAndRender(true, () => {
        window.__SR_IS_BUSY__ = false;
        showLoadingOverlay(false);
        requestAnimationFrame(() => playRetrieveDoneWakeup());
      });
    } catch (err) {
      window.__SR_IS_BUSY__ = false;
      showLoadingOverlay(false);
      if (typeof showToast === 'function') showToast('Gagal memuat data penjualan (D1/R2): ' + err.message, 'error');
    } finally {
      window.__SR_IS_BUSY__ = false;
      if (srState.isBusy) showLoadingOverlay(false);
      if (inqLbl) inqLbl.textContent = 'Inquiry';
    }
  };

  window.exportSalesReportCsv = function () {
    if (srState.isBusy) return;
    if (!srState.hasQueried || !srState.filteredRecords.length) {
      if (typeof showToast === 'function') showToast('Pilih periode dan klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
      return;
    }

    const facs = srState.summaryExportFactories || [];
    const fams = srState.summaryExportFams || [];
    const summaryHeaders = [
      'WAREHOUSE / CH',
      ...facs,
      'TOTAL VOLUME (BIO)',
      ...fams,
      ...facs.map(f => `% ${f}`)
    ];
    const summaryLines = [
      summaryHeaders.join(','),
      ...(srState.summaryExportRows || []).map(s => [
        `"${s.label}"`,
        ...facs.map(f => (s.byFactory[f] || 0).toFixed(2)),
        s.totalBio.toFixed(2),
        ...fams.map(fm => (s.byFam[fm] || 0).toFixed(2)),
        ...facs.map(f => `"${(s.pctFactory[f] || 0).toFixed(1)}%"`)
      ].join(',')),
      ''
    ];

    const headers = TABLE_COLUMNS.map(c => c.label);
    const lines = [
      headers.join(','),
      ...srState.filteredRecords.map(row =>
        TABLE_COLUMNS.map(col => `"${String(col.getVal(row) ?? '').replace(/"/g, '""')}"`).join(',')
      )
    ];

    const blob = new Blob(['\uFEFF' + [...summaryLines, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Sales_Detail_${srState.latestDataDateIso || getTodayIsoString()}.csv`;
    a.click();
  };

  window.__mountSalesmanDetailViewImpl = async function () {
    injectSalesReportSection();

    const mainEl = document.querySelector('#appShell main');
    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden', 'relative');
    }

    ['utama', 'profile'].forEach(t => {
      document.getElementById(`tab-${t}`)?.classList.add('hidden');
    });
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-depstock', 'tab-distdetail', 'tab-cmecreport', 'tab-org-chart', 'tab-org-table'].forEach(id => {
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
      breadcrumb.textContent = '[RMUM20107A] Report MNT. > Sales Detail View';
    }

    srState.monthCache = {};
    srState.comparisonCache = {};
    __productMapCache = null;

    const latestDateIso = await resolveLatestAvailableDataDate(true);
    window.resetSalesDetailViewState();

    await fetchMonthlyRecordsForRange(latestDateIso, latestDateIso, false, false, true);
  };

  window.openSalesmanSalesDetailView = window.__mountSalesmanDetailViewImpl;
})();
