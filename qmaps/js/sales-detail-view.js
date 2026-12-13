// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SALESMAN DETAIL VIEW (FAST PARALLEL + AI VOICE)
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;

  const srState = {
    monthCache: {},          // Cache per 'YYYY-MM'
    manifestMonths: null,    // Daftar bulan dari data/sales_manifest.json
    filteredRecords: [],
    loadedCount: 0,
    pageSize: 10000,         // Otomatis 10.000 (1 bln) atau 100.000 (>= 2 bln)
    hasQueried: false,
    renderToken: 0,
    lastMetrics: null,
    isSpeakingAnalysis: false,
    voiceSessionToken: 0,
    segmentWatchdogTimer: null,
    isDashboardShown: false, // Default HIDE sampai user klik Show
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

  const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const MONTH_SHORT_ID = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
  ];

  // =========================================================================
  // CSS & MOUSE POINTER KEPALA PANAH TIPIS + THIN HIGHLIGHT BORDER
  // =========================================================================
  function injectLaserPresentationStyles() {
    if (document.getElementById('srRepLaserStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'srRepLaserStyles';
    styleEl.textContent = `
      .sr-laser-target {
        position: relative;
        transition: box-shadow 0.25s ease, border-color 0.25s ease;
      }
      .sr-laser-active {
        z-index: 30 !important;
        border-color: #EF4444 !important;
        box-shadow: 0 0 0 1.5px rgba(239, 68, 68, 0.75), 0 4px 12px -2px rgba(239, 68, 68, 0.18) !important;
      }
      #srRepLaserOverlayLayer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 2147483645;
        display: none;
        opacity: 0;
        transition: opacity 0.2s ease;
      }
      #srRepLaserOverlayLayer.is-visible {
        display: block !important;
        opacity: 1 !important;
      }
      #srRepArrowPointer {
        position: fixed;
        width: 22px;
        height: 22px;
        margin-left: -2px;
        margin-top: -2px;
        filter: drop-shadow(0 2px 4px rgba(15, 23, 42, 0.35));
        transition: left 0.32s cubic-bezier(0.22, 1, 0.36, 1), top 0.32s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #srRepLaserTag {
        position: fixed;
        transform: translate(18px, 14px);
        background: rgba(15, 23, 42, 0.92);
        color: #FFFFFF;
        border: 1px solid #EF4444;
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.25);
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        padding: 2px 7px;
        border-radius: 3px;
        white-space: nowrap;
        transition: left 0.32s cubic-bezier(0.22, 1, 0.36, 1), top 0.32s cubic-bezier(0.22, 1, 0.36, 1);
      }
    `;
    document.head.appendChild(styleEl);
  }

  function ensureLaserOverlayDom() {
    injectLaserPresentationStyles();
    let layer = document.getElementById('srRepLaserOverlayLayer');
    if (!layer) {
      const host = document.fullscreenElement || document.body;
      host.insertAdjacentHTML('beforeend', `
        <div id="srRepLaserOverlayLayer" aria-hidden="true">
          <div id="srRepArrowPointer" style="left:50vw;top:30vh;">
            <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M4 3L19.5 11.2L12.3 13.4L9.2 20.3L4 3Z" fill="#EF4444" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/>
            </svg>
          </div>
          <div id="srRepLaserTag" style="left:50vw;top:30vh;">ANALYZING</div>
        </div>
      `);
      layer = document.getElementById('srRepLaserOverlayLayer');
    }
    return layer;
  }

  function clearPresentationLaser() {
    document.querySelectorAll('.sr-laser-active').forEach(el => {
      el.classList.remove('sr-laser-active');
    });
    const layer = document.getElementById('srRepLaserOverlayLayer');
    if (layer) layer.classList.remove('is-visible');
  }

  function pointPresentationLaserTo(targetId, captionText = '') {
    const layer = ensureLaserOverlayDom();
    const targetEl = document.getElementById(targetId);
    const pointerEl = document.getElementById('srRepArrowPointer');
    const tag = document.getElementById('srRepLaserTag');

    document.querySelectorAll('.sr-laser-active').forEach(el => {
      if (el.id !== targetId) el.classList.remove('sr-laser-active');
    });

    if (!targetEl || !layer) return;
    targetEl.classList.add('sr-laser-active');

    void targetEl.offsetHeight;
    const rect = targetEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    // Arahkan ujung kepala panah tepat ke bagian atas-tengah elemen yang sedang dibahas
    const tx = rect.left + Math.min(rect.width * 0.45, rect.width - 28);
    const ty = rect.top + Math.min(18, rect.height * 0.3);

    if (pointerEl) {
      pointerEl.style.left = `${tx}px`;
      pointerEl.style.top = `${ty}px`;
    }
    if (tag) {
      tag.textContent = captionText || 'SOROTAN';
      const nearRightEdge = tx > window.innerWidth - 190;
      tag.style.left = nearRightEdge ? `${Math.max(12, tx - 155)}px` : `${tx}px`;
      tag.style.top = `${ty}px`;
    }

    layer.classList.add('is-visible');
  }

  // =========================================================================
  // SHOW / HIDE BIO SALES PERFORMANCE DASHBOARD
  // (Badge Naik Tren & Tombol Start Analysis ikut tersembunyi saat Hide)
  // =========================================================================
  window.setBioSalesDashboardVisible = function (show) {
    srState.isDashboardShown = Boolean(show);
    const bodyEl = document.getElementById('srRepDashboardBody');
    const toggleBtn = document.getElementById('srRepDashToggleBtn');
    const iconEl = document.getElementById('srRepDashToggleIcon');
    const lblEl = document.getElementById('srRepDashToggleLabel');
    const risingInline = document.getElementById('srRepRisingInlineBadge');
    const voiceBtn = document.getElementById('srRepVoiceAnalysisBtn');

    if (bodyEl) {
      if (srState.isDashboardShown) {
        bodyEl.classList.remove('hidden');
        bodyEl.classList.add('flex');
      } else {
        bodyEl.classList.add('hidden');
        bodyEl.classList.remove('flex');
        window.stopSalesVoiceAnalysis();
      }
    }

    // Tampilkan badge Naik Tren & tombol Start Analysis HANYA saat dashboard Show
    if (risingInline) {
      risingInline.classList.toggle('hidden', !srState.isDashboardShown);
      risingInline.classList.toggle('inline-flex', srState.isDashboardShown);
    }
    if (voiceBtn) {
      voiceBtn.classList.toggle('hidden', !srState.isDashboardShown);
      voiceBtn.classList.toggle('flex', srState.isDashboardShown);
    }

    if (toggleBtn && lblEl) {
      if (srState.isDashboardShown) {
        toggleBtn.className = 'px-2 py-0.5 bg-slate-700 hover:bg-slate-800 text-white border border-slate-700 text-[9.5px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0';
        if (iconEl) iconEl.textContent = '▲';
        lblEl.textContent = 'Hide';
      } else {
        toggleBtn.className = 'px-2 py-0.5 bg-white hover:bg-sky-50 text-[#2B547E] border border-slate-300 text-[9.5px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-2xs';
        if (iconEl) iconEl.textContent = '▼';
        lblEl.textContent = 'Show';
      }
    }
  };

  window.toggleBioSalesDashboard = function () {
    window.setBioSalesDashboardVisible(!srState.isDashboardShown);
  };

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

  // =========================================================================
  // HELPER PENGELOMPOKAN PERIODE (DAY / WEEK / MONTH / QUARTER + YoY) & RISING BRAND
  // =========================================================================
  function getIsoWeekInfo(isoDateStr) {
    const [y, m, d] = isoDateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const weekYear = dt.getUTCFullYear();
    const yearStart = new Date(Date.UTC(weekYear, 0, 1));
    const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
    const wStr = String(weekNo).padStart(2, '0');
    return {
      key: `${weekYear}-W${wStr}`,
      shortLabel: `W${wStr}`,
      fullLabel: `Minggu W${wStr} (${MONTH_SHORT_ID[m - 1]} ${y})`,
      spokenLabel: `minggu ke-${weekNo} bulan ${MONTH_NAMES_ID[m - 1]} ${y}`
    };
  }

  function determineTimeGranularity(dateFromIso, dateToIso, dailyBioMap) {
    const monthKeys = getMonthKeysInRange(dateFromIso, dateToIso);
    const monthSpan = monthKeys.length;

    const yearsSet = new Set();
    monthKeys.forEach(mk => yearsSet.add(mk.slice(0, 4)));
    Object.keys(dailyBioMap || {}).forEach(d => yearsSet.add(d.slice(0, 4)));
    const sortedYears = Array.from(yearsSet).sort();

    if (monthSpan >= 24 || (sortedYears.length >= 2 && monthSpan >= 12)) {
      return { mode: 'QUARTER', monthSpan, sortedYears };
    }
    if (monthSpan >= 3) {
      return { mode: 'MONTH', monthSpan, sortedYears };
    }
    if (monthSpan === 2) {
      return { mode: 'WEEK', monthSpan, sortedYears };
    }
    return { mode: 'DAY', monthSpan, sortedYears };
  }

  function buildAggregatedTrendSeries(dailyBioMap, dateFromIso, dateToIso) {
    const gran = determineTimeGranularity(dateFromIso, dateToIso, dailyBioMap);
    const sortedDates = Object.keys(dailyBioMap || {}).sort();

    const yearlyBioMap = {};
    sortedDates.forEach(d => {
      const yr = d.slice(0, 4);
      yearlyBioMap[yr] = (yearlyBioMap[yr] || 0) + (dailyBioMap[d] || 0);
    });

    const bucketMap = {};
    sortedDates.forEach(d => {
      const val = dailyBioMap[d] || 0;
      const [y, m] = d.split('-');
      const mIdx = Number(m) - 1;

      if (gran.mode === 'QUARTER') {
        const qNum = Math.floor(mIdx / 3) + 1;
        const key = `${y}-Q${qNum}`;
        if (!bucketMap[key]) {
          bucketMap[key] = {
            key,
            shortLabel: `Q${qNum}'${y.slice(2)}`,
            fullLabel: `Q${qNum} ${y}`,
            spokenLabel: `kuartal ${qNum} tahun ${y}`,
            val: 0
          };
        }
        bucketMap[key].val += val;
      } else if (gran.mode === 'MONTH') {
        const key = `${y}-${m}`;
        if (!bucketMap[key]) {
          bucketMap[key] = {
            key,
            shortLabel: `${MONTH_SHORT_ID[mIdx]}'${y.slice(2)}`,
            fullLabel: `${MONTH_NAMES_ID[mIdx]} ${y}`,
            spokenLabel: `bulan ${MONTH_NAMES_ID[mIdx]} ${y}`,
            val: 0
          };
        }
        bucketMap[key].val += val;
      } else if (gran.mode === 'WEEK') {
        const wk = getIsoWeekInfo(d);
        if (!bucketMap[wk.key]) {
          bucketMap[wk.key] = {
            key: wk.key,
            shortLabel: wk.shortLabel,
            fullLabel: wk.fullLabel,
            spokenLabel: wk.spokenLabel,
            val: 0
          };
        }
        bucketMap[wk.key].val += val;
      } else {
        const ddmm = `${d.slice(8, 10)}/${m}`;
        const fullDate = d.split('-').reverse().join('/');
        bucketMap[d] = {
          key: d,
          shortLabel: ddmm,
          fullLabel: fullDate,
          spokenLabel: formatIndonesianFullDate(d),
          val
        };
      }
    });

    const buckets = Object.keys(bucketMap).sort().map(k => bucketMap[k]);

    let yoySummary = null;
    const yrs = Object.keys(yearlyBioMap).sort();
    if (yrs.length >= 2) {
      const prevYr = yrs[yrs.length - 2];
      const currYr = yrs[yrs.length - 1];
      const prevVal = yearlyBioMap[prevYr] || 0;
      const currVal = yearlyBioMap[currYr] || 0;
      const diff = currVal - prevVal;
      const growthPct = prevVal > 0 ? (diff / prevVal) * 100 : 0;
      yoySummary = { prevYr, currYr, prevVal, currVal, diff, growthPct };
    }

    return {
      mode: gran.mode,
      buckets,
      yearlyBioMap,
      yoySummary,
      sortedDates
    };
  }

  function computeRisingBrandTrends(brandDailyMap, sortedDates) {
    const brands = Object.keys(brandDailyMap || {});
    if (brands.length === 0) return { topRisingList: [], familyGrowthMap: {} };

    if (!sortedDates || sortedDates.length < 2) {
      const singleDaySorted = brands
        .map(b => {
          const dMap = brandDailyMap[b] || {};
          const total = Object.values(dMap).reduce((a, c) => a + c, 0);
          return { brand: b, firstHalf: 0, secondHalf: total, delta: total, growthPct: 100, total, isSingleDay: true };
        })
        .filter(x => x.total > 0)
        .sort((a, b) => b.total - a.total);
      return { topRisingList: singleDaySorted.slice(0, 3), familyGrowthMap: {} };
    }

    const midIdx = Math.floor(sortedDates.length / 2);
    const firstDates = new Set(sortedDates.slice(0, midIdx));
    const secondDates = new Set(sortedDates.slice(midIdx));

    const results = brands.map(b => {
      const dMap = brandDailyMap[b] || {};
      let firstHalf = 0;
      let secondHalf = 0;
      Object.keys(dMap).forEach(d => {
        if (firstDates.has(d)) firstHalf += dMap[d];
        else if (secondDates.has(d)) secondHalf += dMap[d];
      });
      const total = firstHalf + secondHalf;
      const delta = secondHalf - firstHalf;
      const growthPct = firstHalf > 0 ? (delta / firstHalf) * 100 : (secondHalf > 0 ? 100 : 0);
      return { brand: b, firstHalf, secondHalf, delta, growthPct, total, isSingleDay: false };
    });

    const rising = results
      .filter(r => r.delta > 0 && r.total > 0)
      .sort((a, b) => b.delta - a.delta || b.growthPct - a.growthPct);

    const famBuckets = {
      ESSE: { first: 0, second: 0 },
      JUARA: { first: 0, second: 0 },
      'OTHER TSPM': { first: 0, second: 0 },
      WIN: { first: 0, second: 0 },
      CLIMAX: { first: 0, second: 0 },
      'OTHER PARTNER': { first: 0, second: 0 }
    };

    results.forEach(r => {
      const up = r.brand.toUpperCase();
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

    return { topRisingList: rising.slice(0, 3), familyGrowthMap };
  }

  // =========================================================================
  // AI VOICE ANALYSIS (SINKRON 100% ANTARA SUARA & ARROW POINTER)
  // =========================================================================
  function updateVoiceAnalysisButtonUi(isSpeaking) {
    srState.isSpeakingAnalysis = isSpeaking;
    const btn = document.getElementById('srRepVoiceAnalysisBtn');
    const iconEl = document.getElementById('srRepVoiceIcon');
    const lblEl = document.getElementById('srRepVoiceLabel');
    if (!btn || !lblEl) return;

    const visCls = srState.isDashboardShown ? 'flex' : 'hidden';

    if (isSpeaking) {
      btn.className = `${visCls} px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-700 text-[10px] font-bold rounded-xs items-center gap-1.5 cursor-pointer shadow-xs transition-colors`;
      if (iconEl) iconEl.textContent = '⏹';
      lblEl.textContent = 'Stop Analysis';
    } else {
      btn.className = `${visCls} px-2.5 py-1 bg-[#0284C7] hover:bg-[#0369A1] text-white border border-sky-600 text-[10px] font-bold rounded-xs items-center gap-1.5 cursor-pointer shadow-xs transition-colors`;
      if (iconEl) iconEl.textContent = '🔊';
      lblEl.textContent = 'Start Analysis';
    }
  }

  window.stopSalesVoiceAnalysis = function () {
    srState.voiceSessionToken += 1;
    if (srState.segmentWatchdogTimer) {
      clearTimeout(srState.segmentWatchdogTimer);
      srState.segmentWatchdogTimer = null;
    }
    window.__srActiveUtterance = null;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
    clearPresentationLaser();
    updateVoiceAnalysisButtonUi(false);
  };

  function formatSpokenIndonesianNumber(num, decimals = 2) {
    const fixed = (Number(num) || 0).toFixed(decimals);
    const [intPart, decPart] = fixed.split('.');
    const intFormatted = Number(intPart).toLocaleString('id-ID');
    if (decimals > 0 && decPart && Number(decPart) > 0) {
      return `${intFormatted} koma ${decPart.replace(/0+$/, '')}`;
    }
    return intFormatted;
  }

  function formatSpokenRupiah(amount) {
    const val = Math.round(Number(amount) || 0);
    if (val >= 1_000_000_000) {
      const miliar = (val / 1_000_000_000).toFixed(2).replace('.', ',');
      return `${miliar} miliar rupiah`;
    }
    if (val >= 1_000_000) {
      const juta = (val / 1_000_000).toFixed(1).replace('.', ',');
      return `${juta} juta rupiah`;
    }
    return `${val.toLocaleString('id-ID')} rupiah`;
  }

  function formatIndonesianFullDate(isoDate) {
    if (!isoDate || !isoDate.includes('-')) return isoDate;
    const [y, m, d] = isoDate.split('-');
    return `${Number(d)} ${MONTH_NAMES_ID[Number(m) - 1] || m} ${y}`;
  }

  function buildIndonesianAnalysisSegments(m) {
    const {
      sumBio, sumPack, sumAmt, uniqueCount,
      sumTspm, sumPartner,
      sumEsse, sumJuara, sumOtherTspm,
      sumWin, sumClimax, sumOtherPartner,
      dailyBioMap, dateFrom, dateTo, totalRows, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear, risingBrands
    } = m;

    const segments = [];
    const trendData = buildAggregatedTrendSeries(dailyBioMap, dateFrom, dateTo);

    const selWh = Array.from(srState.multiFilters.wh);
    const selReg = Array.from(srState.multiFilters.region);
    const scopeText = selWh.length > 0
      ? `untuk warehouse ${selWh.join(', ')}`
      : (selReg.length > 0 ? `untuk region ${selReg.join(', ')}` : 'untuk seluruh wilayah');

    const periodText = dateFrom === dateTo
      ? `pada tanggal ${formatIndonesianFullDate(dateFrom)}`
      : `pada periode ${formatIndonesianFullDate(dateFrom)} hingga ${formatIndonesianFullDate(dateTo)}`;

    segments.push({
      targetId: 'srRepCardBio',
      caption: '1. TOTAL VOLUME BIO',
      text: `Berikut ringkasan analisis performa penjualan Bio ${scopeText}, ${periodText}. Total volume penjualan mencapai ${formatSpokenIndonesianNumber(sumBio, 2)} bio.`
    });

    segments.push({
      targetId: 'srRepCardPack',
      caption: '2. TOTAL VOLUME PACK',
      text: `Atau setara dengan ${Math.round(sumPack).toLocaleString('id-ID')} pack dari total ${totalRows.toLocaleString('id-ID')} transaksi.`
    });

    segments.push({
      targetId: 'srRepCardAmt',
      caption: '3. TOTAL AMOUNT & SKU',
      text: `Total nilai pendapatan tercatat sebesar ${formatSpokenRupiah(sumAmt)} dari ${uniqueCount} item produk aktif.`
    });

    // Segmen 4: YTD vs YTD Last Year
    if (ytdBio > 0 || ytdLastYearBio > 0) {
      if (ytdLastYearBio > 0) {
        const yoyDiffPct = ((ytdBio - ytdLastYearBio) / ytdLastYearBio) * 100;
        const pctAbs = Math.abs(yoyDiffPct).toFixed(1).replace('.', ',');
        const dirWord = yoyDiffPct >= 0 ? `naik ${pctAbs} persen` : `turun ${pctAbs} persen`;
        segments.push({
          targetId: 'srRepYtdBadge',
          caption: `4. YTD ${ytdYear} VS YTD ${ytdPrevYear}`,
          text: `Perbandingan year to date tahun ${ytdYear} tercatat sebesar ${formatSpokenIndonesianNumber(ytdBio, 2)} bio, dibandingkan year to date tahun lalu ${ytdPrevYear} sebesar ${formatSpokenIndonesianNumber(ytdLastYearBio, 2)} bio, atau ${dirWord}.`
        });
      } else {
        segments.push({
          targetId: 'srRepYtdBadge',
          caption: `4. YTD ${ytdYear}`,
          text: `Akumulasi volume year to date tahun ${ytdYear} mencapai ${formatSpokenIndonesianNumber(ytdBio, 2)} bio.`
        });
      }
    }

    const factoryTotal = (sumTspm + sumPartner) || sumBio || 1;
    const pctTspm = ((sumTspm / factoryTotal) * 100).toFixed(1).replace('.', ',');
    const pctPartner = ((sumPartner / factoryTotal) * 100).toFixed(1).replace('.', ',');
    const dominanceText = sumTspm >= sumPartner
      ? `Pada grafik kontribusi pabrik, TSPM mendominasi sebesar ${pctTspm} persen atau ${formatSpokenIndonesianNumber(sumTspm, 2)} bio, dibandingkan Partner sebesar ${pctPartner} persen atau ${formatSpokenIndonesianNumber(sumPartner, 2)} bio.`
      : `Pada grafik kontribusi pabrik, Partner mendominasi sebesar ${pctPartner} persen atau ${formatSpokenIndonesianNumber(sumPartner, 2)} bio, dibandingkan TSPM sebesar ${pctTspm} persen atau ${formatSpokenIndonesianNumber(sumTspm, 2)} bio.`;

    segments.push({
      targetId: 'srRepFactoryPanel',
      caption: '5. FACTORY CONTRIBUTION',
      text: dominanceText
    });

    const brandRanking = [
      { name: 'Esse', val: sumEsse },
      { name: 'Juara', val: sumJuara },
      { name: 'Other TSPM', val: sumOtherTspm },
      { name: 'Win', val: sumWin },
      { name: 'Climax', val: sumClimax },
      { name: 'Other Partner', val: sumOtherPartner }
    ].filter(b => b.val > 0).sort((a, b) => b.val - a.val);

    if (brandRanking.length > 0) {
      const top1 = brandRanking[0];
      const top1Pct = ((top1.val / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      let brandText = `Pada rincian per merek, kontributor terbesar dipimpin oleh ${top1.name} sebesar ${formatSpokenIndonesianNumber(top1.val, 2)} bio atau ${top1Pct} persen.`;

      if (Array.isArray(risingBrands) && risingBrands.length > 0) {
        const rb = risingBrands[0];
        if (rb.isSingleDay) {
          brandText += ` Adapun item brand dengan performa tertinggi saat ini adalah ${rb.brand} sebesar ${formatSpokenIndonesianNumber(rb.total, 2)} bio.`;
        } else {
          const pctRise = Math.min(999, rb.growthPct).toFixed(1).replace('.', ',');
          brandText += ` Sedangkan brand yang sedang naik trennya adalah ${rb.brand}, dengan lonjakan volume sebesar ${formatSpokenIndonesianNumber(rb.delta, 2)} bio atau naik ${pctRise} persen dibanding paruh awal periode.`;
        }
      }

      segments.push({
        targetId: 'srRepBrandPanel',
        caption: '6. BRAND SHARE & TRENDING',
        text: brandText
      });
    }

    const buckets = trendData.buckets;
    let trendText = '';
    const unitLabelMap = {
      DAY: { title: '7. DAILY VOLUME TREND', noun: 'harian', perUnit: 'per hari' },
      WEEK: { title: '7. WEEKLY VOLUME TREND', noun: 'mingguan', perUnit: 'per minggu' },
      MONTH: { title: '7. MONTHLY VOLUME TREND', noun: 'bulanan', perUnit: 'per bulan' },
      QUARTER: { title: '7. QUARTERLY & YoY TREND', noun: 'kuartalan', perUnit: 'per kuartal' }
    };
    const uMeta = unitLabelMap[trendData.mode] || unitLabelMap.DAY;

    if (buckets.length === 1) {
      trendText = `Pada grafik tren ${uMeta.noun}, seluruh volume tercatat pada ${buckets[0].spokenLabel} sebesar ${formatSpokenIndonesianNumber(buckets[0].val, 2)} bio.`;
    } else if (buckets.length > 1) {
      let peakB = buckets[0];
      let lowB = buckets[0];
      buckets.forEach(b => {
        if (b.val > peakB.val) peakB = b;
        if (b.val < lowB.val) lowB = b;
      });
      const avgVal = sumBio / buckets.length;
      const firstVal = buckets[0].val;
      const lastVal = buckets[buckets.length - 1].val;
      const direction = lastVal >= firstVal ? 'cenderung meningkat' : 'mengalami penyesuaian';

      trendText = `Terakhir pada grafik tren ${uMeta.noun} selama ${buckets.length} periode, rata-rata penjualan mencapai ${formatSpokenIndonesianNumber(avgVal, 2)} bio ${uMeta.perUnit}. ` +
        `Puncak tertinggi terjadi pada ${peakB.spokenLabel} sebesar ${formatSpokenIndonesianNumber(peakB.val, 2)} bio, ` +
        `dan terendah pada ${lowB.spokenLabel} sebesar ${formatSpokenIndonesianNumber(lowB.val, 2)} bio, dengan arah tren yang ${direction}.`;
    }

    if (trendText) {
      segments.push({
        targetId: 'srRepTrendPanel',
        caption: uMeta.title,
        text: trendText
      });
    }

    return segments;
  }

  window.toggleSalesVoiceAnalysis = function () {
    if (srState.isSpeakingAnalysis) {
      window.stopSalesVoiceAnalysis();
      return;
    }

    if (!srState.hasQueried || !srState.lastMetrics || srState.lastMetrics.totalRows === 0) {
      if (typeof showToast === 'function') {
        showToast('Klik tombol Inquiry terlebih dahulu sebelum memulai analisis suara.', 'warning');
      }
      return;
    }

    if (!srState.isDashboardShown) {
      window.setBioSalesDashboardVisible(true);
    }

    srState.voiceSessionToken += 1;
    const currentToken = srState.voiceSessionToken;

    const segments = buildIndonesianAnalysisSegments(srState.lastMetrics);
    if (!segments.length) return;

    const hasSpeechApi = ('speechSynthesis' in window) && (typeof SpeechSynthesisUtterance !== 'undefined');
    if (hasSpeechApi) {
      try {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        window.speechSynthesis.cancel();
      } catch (_) {}
    }

    const voices = hasSpeechApi ? window.speechSynthesis.getVoices() : [];
    const idVoice =
      voices.find(v => /id[-_]ID/i.test(v.lang) && /Google Bahasa Indonesia|Gadis|Damayanti|Ardi|Andika/i.test(v.name)) ||
      voices.find(v => /id[-_]ID/i.test(v.lang)) ||
      voices.find(v => /indonesian|bahasa/i.test(v.name));

    updateVoiceAnalysisButtonUi(true);

    function runSegment(idx) {
      if (srState.voiceSessionToken !== currentToken) return;
      if (srState.segmentWatchdogTimer) {
        clearTimeout(srState.segmentWatchdogTimer);
        srState.segmentWatchdogTimer = null;
      }

      if (idx >= segments.length) {
        window.__srActiveUtterance = null;
        clearPresentationLaser();
        updateVoiceAnalysisButtonUi(false);
        return;
      }

      const seg = segments[idx];
      pointPresentationLaserTo(seg.targetId, seg.caption);

      let advanced = false;
      const advanceNext = () => {
        if (advanced || srState.voiceSessionToken !== currentToken) return;
        advanced = true;
        if (srState.segmentWatchdogTimer) {
          clearTimeout(srState.segmentWatchdogTimer);
          srState.segmentWatchdogTimer = null;
        }
        setTimeout(() => runSegment(idx + 1), 160);
      };

      // Watchdog panjang (hanya sebagai pengaman jika browser tidak punya suara TTS sama sekali)
      const safetyTimeoutMs = Math.max(7000, seg.text.split(/\s+/).length * 850 + 4000);
      const checkAndWatchdog = () => {
        if (advanced || srState.voiceSessionToken !== currentToken) return;
        if (hasSpeechApi && window.speechSynthesis.speaking) {
          // Masih sedang berbicara -> tunda 1.5 detik lagi agar pointer TIDAK mendahului suara
          srState.segmentWatchdogTimer = setTimeout(checkAndWatchdog, 1500);
        } else {
          advanceNext();
        }
      };
      srState.segmentWatchdogTimer = setTimeout(checkAndWatchdog, safetyTimeoutMs);

      if (hasSpeechApi) {
        try {
          const utter = new SpeechSynthesisUtterance(seg.text);
          window.__srActiveUtterance = utter;

          utter.lang = 'id-ID';
          utter.rate = 1.05;
          utter.pitch = 1.0;
          utter.volume = 1.0;
          if (idVoice) utter.voice = idVoice;

          utter.onstart = () => {
            if (srState.voiceSessionToken === currentToken) {
              pointPresentationLaserTo(seg.targetId, seg.caption);
            }
          };

          utter.onend = () => {
            advanceNext();
          };

          utter.onerror = () => {
            // Biarkan safety watchdog menangani perpindahan
          };

          window.speechSynthesis.speak(utter);
        } catch (_) {}
      }
    }

    runSegment(0);
  };

  if ('speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      try { window.speechSynthesis.getVoices(); } catch (_) {}
    };
  }

  // =========================================================================
  // NORMALISASI & PARSING TANGGAL CEPAT (DI-CACHE DI OBJEK ROW)
  // =========================================================================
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
    obj._fileMonth = expectedMonthNum;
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

  function formatBioNumber(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatPercent(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  }

  function syncDynamicBatchSizeByDateRange(dateFromIso, dateToIso) {
    const mKeys = getMonthKeysInRange(dateFromIso, dateToIso);
    const newPageSize = mKeys.length >= 2 ? 100000 : 10000;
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
  // INJECT & RESET TAMPILAN (COLLAPSIBLE BIO SALES PERFORMANCE DASHBOARD)
  // =========================================================================
  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    injectLaserPresentationStyles();
    ensureLaserOverlayDom();

    const todayStr = getTodayIsoString();
    const todaySlash = formatIsoToSlash(todayStr);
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

      <!-- BIO SALES PERFORMANCE DASHBOARD (COLLAPSIBLE: DEFAULT HIDE) -->
      <div class="bg-[#F8FAFC] border border-slate-300 rounded-md px-2.5 py-1.5 flex flex-col gap-2 text-[10px] shrink-0 shadow-2xs">
        <!-- Header Bar Dashboard -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <button type="button" id="srRepDashToggleBtn" onclick="toggleBioSalesDashboard()"
              title="Tampilkan / Sembunyikan Bio Sales Performance Dashboard"
              class="px-2 py-0.5 bg-white hover:bg-sky-50 text-[#2B547E] border border-slate-300 text-[9.5px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-2xs">
              <span id="srRepDashToggleIcon">▼</span>
              <span id="srRepDashToggleLabel">Show</span>
            </button>
            <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">BIO SALES PERFORMANCE DASHBOARD</span>
            <!-- Badge Naik Tren: tersembunyi (hidden) sampai user klik Show -->
            <span id="srRepRisingInlineBadge" class="hidden items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-800 font-bold text-[9px] truncate">
              🔥 Naik Tren: -
            </span>
          </div>

          <div class="flex items-center gap-2">
            <!-- Tombol Sound Start Analysis: tersembunyi (hidden) sampai user klik Show -->
            <button type="button" id="srRepVoiceAnalysisBtn" onclick="toggleSalesVoiceAnalysis()"
              title="Dengarkan analisis performa penjualan dalam Bahasa Indonesia"
              class="hidden px-2.5 py-1 bg-[#0284C7] hover:bg-[#0369A1] text-white border border-sky-600 text-[10px] font-bold rounded-xs items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
              <span id="srRepVoiceIcon">🔊</span>
              <span id="srRepVoiceLabel">Start Analysis</span>
            </button>

            <!-- Pill Periode Tanggal -->
            <span id="srRepDashPeriodPill" class="px-2.5 py-1 bg-white border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-600 flex items-center gap-1.5 shadow-2xs">
              <span>📅</span>
              <span>${todaySlash} - ${todaySlash} (1d)</span>
            </span>
          </div>
        </div>

        <!-- Isi Dashboard (Tersembunyi secara default sampai tombol Show diklik) -->
        <div id="srRepDashboardBody" class="hidden flex-col gap-2 pt-1 border-t border-slate-200">
          <!-- Baris 1: 4 Kartu KPI dengan Ikon -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <!-- KPI 1: TOTAL VOLUME BIO -->
            <div id="srRepCardBio" class="sr-laser-target bg-white border border-slate-200/90 rounded-md px-3 py-2 flex items-center gap-2.5 shadow-2xs">
              <div class="w-8 h-8 rounded-full bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center shrink-0">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                  <path stroke-linecap="round" stroke-linejoin="round" d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                </svg>
              </div>
              <div class="min-w-0">
                <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">TOTAL VOLUME BIO</div>
                <div id="srRepKpiBio" class="font-mono font-black text-slate-800 text-[15px] leading-tight">0,00</div>
                <div class="text-[8.5px] font-semibold text-teal-600 truncate">Total Bio Volume</div>
              </div>
            </div>

            <!-- KPI 2: TOTAL VOLUME PACK -->
            <div id="srRepCardPack" class="sr-laser-target bg-white border border-slate-200/90 rounded-md px-3 py-2 flex items-center gap-2.5 shadow-2xs">
              <div class="w-8 h-8 rounded-full bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              </div>
              <div class="min-w-0">
                <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">TOTAL VOLUME PACK</div>
                <div id="srRepKpiPack" class="font-mono font-black text-slate-800 text-[15px] leading-tight">0</div>
                <div id="srRepKpiTrxSub" class="text-[8.5px] font-semibold text-blue-600 truncate">0 transactions</div>
              </div>
            </div>

            <!-- KPI 3: TOTAL AMOUNT -->
            <div id="srRepCardAmt" class="sr-laser-target bg-white border border-slate-200/90 rounded-md px-3 py-2 flex items-center gap-2.5 shadow-2xs">
              <div class="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <line x1="12" y1="1" x2="12" y2="23" />
                  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
              </div>
              <div class="min-w-0">
                <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">TOTAL AMOUNT</div>
                <div id="srRepKpiAmt" class="font-mono font-black text-emerald-600 text-[15px] leading-tight truncate">Rp 0</div>
                <div class="text-[8.5px] font-semibold text-slate-400 truncate">Gross Revenue</div>
              </div>
            </div>

            <!-- KPI 4: PRODUCT ITEM -->
            <div id="srRepCardProd" class="sr-laser-target bg-white border border-slate-200/90 rounded-md px-3 py-2 flex items-center gap-2.5 shadow-2xs">
              <div class="w-8 h-8 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                  <line x1="7" y1="7" x2="7.01" y2="7" />
                </svg>
              </div>
              <div class="min-w-0">
                <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wider truncate">PRODUCT ITEM</div>
                <div id="srRepKpiProdItem" class="font-mono font-black text-slate-800 text-[15px] leading-tight">0</div>
                <div class="text-[8.5px] font-semibold text-slate-400 truncate">Active SKUs</div>
              </div>
            </div>
          </div>

          <!-- Baris 2: 3 Panel Grafik Visual -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-2 items-stretch">
            <!-- Panel 1: FACTORY CONTRIBUTION -->
            <div id="srRepFactoryPanel" class="sr-laser-target lg:col-span-3 bg-white border border-slate-200/90 rounded-md px-3 py-2 flex flex-col justify-between shadow-2xs">
              <div class="text-[9.5px] font-extrabold text-slate-700 uppercase tracking-wide">FACTORY CONTRIBUTION (BIO)</div>
              <div id="srRepFactoryPieBox" class="flex-1 flex items-center justify-center py-0.5">
                <div class="flex items-center gap-2">
                  <span class="text-[9.5px] font-bold text-amber-600">PARTNER<br>0,0%</span>
                  <svg viewBox="0 0 42 42" class="w-20 h-20">
                    <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#E2E8F0" stroke-width="5"></circle>
                    <text x="21" y="20" text-anchor="middle" font-size="6.5" font-weight="800" fill="#1E293B">0,00</text>
                    <text x="21" y="26" text-anchor="middle" font-size="3.4" font-weight="700" fill="#94A3B8">TOTAL BIO</text>
                  </svg>
                  <span class="text-[9.5px] font-bold text-blue-600">TSPM<br>0,0%</span>
                </div>
              </div>
              <div class="flex items-center justify-center gap-3 text-[9px] font-bold text-slate-600 pt-0.5 border-t border-slate-100">
                <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#2563EB] inline-block"></span><span id="srRepLegendTspm">TSPM: 0,00 (0,0%)</span></span>
                <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#F59E0B] inline-block"></span><span id="srRepLegendPartner">PARTNER: 0,00 (0,0%)</span></span>
              </div>
            </div>

            <!-- Panel 2: VOLUME & SHARE BY BRAND + RISING BRAND -->
            <div id="srRepBrandPanel" class="sr-laser-target lg:col-span-4 bg-white border border-slate-200/90 rounded-md px-3 py-2 flex flex-col justify-between shadow-2xs">
              <div class="flex items-center justify-between mb-1">
                <span class="text-[9.5px] font-extrabold text-slate-700 uppercase tracking-wide">VOLUME &amp; SHARE BY BRAND (BIO)</span>
                <span class="text-[9px] text-slate-400 font-semibold">Bio / %</span>
              </div>
              <div id="srRepBrandChartBox" class="grid grid-cols-1 gap-y-1 text-[9.5px] my-auto">
                <div class="text-slate-400 text-center py-2">Klik Inquiry untuk menampilkan grafik...</div>
              </div>
              <div id="srRepRisingBrandFooter" class="mt-1.5 pt-1 border-t border-slate-100 flex items-center justify-between gap-1 text-[8.5px]">
                <span class="font-extrabold text-amber-700">🔥 NAIK TREN:</span>
                <span id="srRepRisingBrandText" class="font-mono font-bold text-slate-600 truncate">-</span>
              </div>
            </div>

            <!-- Panel 3: VOLUME TREND + YTD VS YTD LAST YEAR -->
            <div id="srRepTrendPanel" class="sr-laser-target lg:col-span-5 bg-white border border-slate-200/90 rounded-md px-3 py-2 flex flex-col justify-between shadow-2xs">
              <div class="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                <span id="srRepTrendPanelTitle" class="text-[9.5px] font-extrabold text-slate-700 uppercase tracking-wide truncate">DAILY VOLUME TREND (BIO)</span>
                <div class="flex items-center gap-1.5 shrink-0">
                  <span id="srRepYtdBadge" class="sr-laser-target px-1.5 py-0.5 rounded-xs bg-teal-50 border border-teal-200 text-teal-800 font-mono font-extrabold text-[8.5px]" title="Perbandingan Volume YTD Tahun Ini vs Tahun Lalu">
                    YTD: 0,00 vs LY: 0,00
                  </span>
                  <span id="srRepTrendRangeLabel" class="text-[8.5px] font-mono font-semibold text-slate-400 hidden sm:inline">-</span>
                </div>
              </div>
              <div id="srRepDailyChartBox" class="w-full h-[96px] flex items-center justify-center">
                <span class="text-[9px] text-slate-400">Menunggu data Inquiry...</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Header Bar & Additional Inquiry -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Salesman Detail</span>
          <span id="srRepShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span id="srRepBatchNoticeText" class="text-[10px] font-semibold text-blue-700">
            ※ Data is retrieved upto 10,000 rows. Click "Add Inquiry" if total count is more than 10,000 rows.
          </span>
          <button type="button" id="srRepAddInquiryBtn" disabled onclick="runSalesReportInquiry(true)"
            class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">
            Additional Inquiry (+10,000)
          </button>
        </div>
      </div>

      <!-- Frame Tabel Utama + Retrieve Loading Overlay -->
      <div class="relative w-full flex-1 min-h-[200px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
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
  // RENDER GRAFIK DASHBOARD: DONUT PIE + BRAND BARS + YTD VS YTD LAST YEAR
  // =========================================================================
  function renderUnifiedAnalyticsCharts(metrics) {
    const {
      sumBio, sumTspm, sumPartner,
      sumEsse, sumJuara, sumOtherTspm,
      sumWin, sumClimax, sumOtherPartner,
      dailyBioMap, dateFrom, dateTo, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear, risingBrands, familyGrowthMap
    } = metrics;

    const trendData = buildAggregatedTrendSeries(dailyBioMap, dateFrom, dateTo);
    const sortedDates = trendData.sortedDates;
    const dayCount = sortedDates.length || 1;
    const dispFrom = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[0]) : formatIsoToSlash(dateFrom);
    const dispTo = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[sortedDates.length - 1]) : formatIsoToSlash(dateTo);

    const periodPill = document.getElementById('srRepDashPeriodPill');
    if (periodPill) {
      periodPill.innerHTML = `<span>📅</span><span>${dispFrom} - ${dispTo} (${dayCount}d)</span>`;
    }

    const risingInline = document.getElementById('srRepRisingInlineBadge');
    const risingFooterTxt = document.getElementById('srRepRisingBrandText');
    if (Array.isArray(risingBrands) && risingBrands.length > 0) {
      const top = risingBrands[0];
      const summaryStr = top.isSingleDay
        ? `${top.brand} (${formatBioNumber(top.total)} Bio)`
        : `${top.brand} (+${formatBioNumber(top.delta)} Bio / ▲${Math.min(999, top.growthPct).toFixed(0)}%)`;
      if (risingInline) risingInline.textContent = `🔥 Naik Tren: ${summaryStr}`;
      if (risingFooterTxt) risingFooterTxt.textContent = summaryStr;
    } else {
      if (risingInline) risingInline.textContent = '🔥 Naik Tren: -';
      if (risingFooterTxt) risingFooterTxt.textContent = '-';
    }

    const trendTitleEl = document.getElementById('srRepTrendPanelTitle');
    const ytdBadge = document.getElementById('srRepYtdBadge');

    const titleByMode = {
      DAY: 'DAILY VOLUME TREND (BIO)',
      WEEK: 'WEEKLY VOLUME TREND (BIO)',
      MONTH: 'MONTHLY VOLUME TREND (BIO)',
      QUARTER: 'QUARTERLY VOLUME TREND (BIO)'
    };
    if (trendTitleEl) {
      trendTitleEl.textContent = titleByMode[trendData.mode] || titleByMode.DAY;
    }

    // Badge YTD vs YTD Last Year
    if (ytdBadge) {
      const curYr = ytdYear || (dateTo || getTodayIsoString()).slice(0, 4);
      const prvYr = ytdPrevYear || String(Number(curYr) - 1);
      const curVal = Number(ytdBio) || 0;
      const prvVal = Number(ytdLastYearBio) || 0;

      if (prvVal > 0) {
        const diffPct = ((curVal - prvVal) / prvVal) * 100;
        const sign = diffPct >= 0 ? '+' : '';
        const pctStr = `${sign}${diffPct.toFixed(1).replace('.', ',')}%`;
        ytdBadge.className = diffPct >= 0
          ? 'sr-laser-target px-1.5 py-0.5 rounded-xs bg-emerald-50 border border-emerald-300 text-emerald-800 font-mono font-extrabold text-[8.5px]'
          : 'sr-laser-target px-1.5 py-0.5 rounded-xs bg-rose-50 border border-rose-300 text-rose-800 font-mono font-extrabold text-[8.5px]';
        ytdBadge.textContent = `YTD ${curYr}: ${formatBioNumber(curVal)} vs ${prvYr}: ${formatBioNumber(prvVal)} (${pctStr})`;
      } else {
        ytdBadge.className = 'sr-laser-target px-1.5 py-0.5 rounded-xs bg-teal-50 border border-teal-200 text-teal-800 font-mono font-extrabold text-[8.5px]';
        ytdBadge.textContent = `YTD ${curYr}: ${formatBioNumber(curVal)} vs ${prvYr}: ${formatBioNumber(prvVal)}`;
      }
    }

    // 1. FACTORY CONTRIBUTION DONUT CHART
    const factoryTotal = (sumTspm + sumPartner) || sumBio || 0;
    const pctTspm = factoryTotal > 0 ? (sumTspm / factoryTotal) * 100 : 0;
    const pctPartner = factoryTotal > 0 ? (sumPartner / factoryTotal) * 100 : 0;

    const pieBox = document.getElementById('srRepFactoryPieBox');
    const legendTspm = document.getElementById('srRepLegendTspm');
    const legendPartner = document.getElementById('srRepLegendPartner');

    if (legendTspm) legendTspm.textContent = `TSPM: ${formatBioNumber(sumTspm)} (${formatPercent(pctTspm)})`;
    if (legendPartner) legendPartner.textContent = `PARTNER: ${formatBioNumber(sumPartner)} (${formatPercent(pctPartner)})`;

    if (pieBox) {
      const r = 15.9155;
      const tspmDash = factoryTotal > 0 ? pctTspm : 0;
      const partnerDash = factoryTotal > 0 ? pctPartner : 0;

      pieBox.innerHTML = `
        <div class="flex items-center justify-center gap-2 w-full">
          <div class="text-right leading-tight shrink-0">
            <div class="text-[8px] font-bold text-slate-400 uppercase">PARTNER</div>
            <div class="font-mono font-extrabold text-[10px] text-amber-600">${formatPercent(pctPartner)}</div>
          </div>

          <svg viewBox="0 0 42 42" class="w-[82px] h-[82px] shrink-0">
            <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#E2E8F0" stroke-width="5.2"></circle>
            ${factoryTotal > 0 ? `
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#F59E0B" stroke-width="5.2"
                stroke-dasharray="${partnerDash.toFixed(2)} ${(100 - partnerDash).toFixed(2)}"
                stroke-dashoffset="${(25 - tspmDash).toFixed(2)}"></circle>
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#2563EB" stroke-width="5.2"
                stroke-dasharray="${tspmDash.toFixed(2)} ${(100 - tspmDash).toFixed(2)}"
                stroke-dashoffset="25"></circle>
            ` : ''}
            <text x="21" y="20.2" text-anchor="middle" font-size="5.6" font-family="monospace" font-weight="800" fill="#1E293B">${formatBioNumber(sumBio)}</text>
            <text x="21" y="25.5" text-anchor="middle" font-size="3.1" font-weight="700" fill="#94A3B8">TOTAL BIO</text>
          </svg>

          <div class="text-left leading-tight shrink-0">
            <div class="text-[8px] font-bold text-slate-400 uppercase">TSPM</div>
            <div class="font-mono font-extrabold text-[10px] text-blue-600">${formatPercent(pctTspm)}</div>
          </div>
        </div>
      `;
    }

    // 2. VOLUME & SHARE BY BRAND + INDIKATOR NAIK TREN
    const brandBox = document.getElementById('srRepBrandChartBox');
    if (brandBox) {
      const famG = familyGrowthMap || {};
      const items = [
        { name: 'ESSE', group: 'TSPM', val: sumEsse, barColor: 'bg-[#2563EB]', badgeCls: 'bg-blue-50 text-blue-600 border-blue-200' },
        { name: 'JUARA', group: 'TSPM', val: sumJuara, barColor: 'bg-[#2563EB]', badgeCls: 'bg-blue-50 text-blue-600 border-blue-200' },
        { name: 'OTHER TSPM', group: 'TSPM', val: sumOtherTspm, barColor: 'bg-[#3B82F6]', badgeCls: 'bg-blue-50 text-blue-600 border-blue-200' },
        { name: 'WIN', group: 'PARTNER', val: sumWin, barColor: 'bg-[#F59E0B]', badgeCls: 'bg-amber-50 text-amber-600 border-amber-200' },
        { name: 'CLIMAX', group: 'PARTNER', val: sumClimax, barColor: 'bg-[#F59E0B]', badgeCls: 'bg-amber-50 text-amber-600 border-amber-200' },
        { name: 'OTHER PARTNER', group: 'PARTNER', val: sumOtherPartner, barColor: 'bg-[#F97316]', badgeCls: 'bg-amber-50 text-amber-600 border-amber-200' }
      ];
      const baseTotal = sumBio || 1;
      brandBox.innerHTML = items.map(it => {
        const pct = sumBio > 0 ? (it.val / baseTotal) * 100 : 0;
        const pctText = pct > 0 && pct < 1 ? '(<1%)' : `(${Math.round(pct)}%)`;
        const gInfo = famG[it.name];
        const upTag = (gInfo && gInfo.delta > 0 && sortedDates.length >= 2)
          ? `<span class="text-[7.5px] font-extrabold text-emerald-600 shrink-0" title="Naik +${formatBioNumber(gInfo.delta)} Bio">▲</span>`
          : '';
        return `
          <div class="flex items-center gap-1.5 min-w-0">
            <div class="w-[132px] flex items-center gap-1 shrink-0 min-w-0">
              <span class="font-extrabold text-slate-700 truncate text-[9px]" title="${it.name}">${it.name}</span>
              <span class="px-1 py-0 text-[7.5px] font-extrabold border rounded-xs leading-tight shrink-0 ${it.badgeCls}">${it.group}</span>
              ${upTag}
            </div>
            <div class="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full ${it.barColor} rounded-full transition-all duration-300" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="w-12 text-right font-mono font-extrabold text-slate-800 text-[9px] shrink-0">${formatBioNumber(it.val)}</span>
            <span class="w-8 text-right font-mono text-slate-400 text-[8.5px] shrink-0">${pctText}</span>
          </div>
        `;
      }).join('');
    }

    // 3. GRAFIK TREN DINAMIS (DAY / WEEK / MONTH / QUARTER)
    const dailyBox = document.getElementById('srRepDailyChartBox');
    const trendLbl = document.getElementById('srRepTrendRangeLabel');
    const buckets = trendData.buckets;

    if (dailyBox) {
      if (buckets.length === 0) {
        if (trendLbl) trendLbl.textContent = '-';
        dailyBox.innerHTML = `<span class="text-[9px] text-slate-400">Tidak ada data tren</span>`;
      } else {
        const unitTag = { DAY: 'Harian', WEEK: 'Mingguan', MONTH: 'Bulanan', QUARTER: 'Kuartalan' }[trendData.mode] || '';
        if (trendLbl) trendLbl.textContent = `${buckets.length} ${unitTag}`;

        const n = buckets.length;
        const rawMax = Math.max(...buckets.map(b => b.val || 0), 1);
        const stepUnit = rawMax <= 10 ? 2 : (rawMax <= 50 ? 10 : (rawMax <= 200 ? 50 : (rawMax <= 1000 ? 250 : 1000)));
        const yMax = Math.ceil(rawMax / stepUnit) * stepUnit;
        const yTicks = [0, Math.round(yMax / 2), yMax];

        const svgW = Math.max(340, n * 38);
        const svgH = 96;
        const padLeft = 28;
        const padRight = 12;
        const padTop = 16;
        const padBottom = 18;
        const chartW = svgW - padLeft - padRight;
        const chartH = svgH - padTop - padBottom;
        const slotW = chartW / n;
        const barW = Math.min(24, Math.max(7, slotW * 0.52));
        const labelStep = n <= 16 ? 1 : (n <= 26 ? 2 : 3);

        const points = buckets.map((b, idx) => {
          const val = b.val || 0;
          const cx = padLeft + idx * slotW + slotW / 2;
          const barH = Math.max(2, (val / yMax) * chartH);
          const cy = padTop + (chartH - barH);
          const shortBio = formatBioNumber(val);
          return { ...b, cx, cy, barH, shortBio, idx };
        });

        const gridSvg = yTicks.map(tVal => {
          const gy = padTop + chartH - (tVal / yMax) * chartH;
          return `
            <line x1="${padLeft}" y1="${gy.toFixed(1)}" x2="${svgW - padRight}" y2="${gy.toFixed(1)}" stroke="#F1F5F9" stroke-width="0.9" />
            <text x="${padLeft - 4}" y="${(gy + 2.5).toFixed(1)}" text-anchor="end" font-size="7" font-family="monospace" fill="#94A3B8">${tVal}</text>
          `;
        }).join('');

        const barsSvg = points.map(p => `
          <rect x="${(p.cx - barW / 2).toFixed(1)}" y="${p.cy.toFixed(1)}" width="${barW.toFixed(1)}" height="${p.barH.toFixed(1)}"
            rx="1.5" fill="#DBEAFE" stroke="#BFDBFE" stroke-width="0.6">
            <title>${p.fullLabel}: ${p.shortBio} Bio</title>
          </rect>
        `).join('');

        let smoothPath = '';
        if (points.length > 1) {
          smoothPath = `M ${points[0].cx.toFixed(1)} ${points[0].cy.toFixed(1)}`;
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const midX = ((p0.cx + p1.cx) / 2).toFixed(1);
            smoothPath += ` C ${midX} ${p0.cy.toFixed(1)}, ${midX} ${p1.cy.toFixed(1)}, ${p1.cx.toFixed(1)} ${p1.cy.toFixed(1)}`;
          }
        }

        const lineSvg = smoothPath
          ? `<path d="${smoothPath}" fill="none" stroke="#2563EB" stroke-width="1.8" stroke-linecap="round" />`
          : '';

        const dotsSvg = points.map(p => `
          <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="2.4" fill="#2563EB" stroke="#FFFFFF" stroke-width="1">
            <title>${p.fullLabel}: ${p.shortBio} Bio</title>
          </circle>
        `).join('');

        const valueLabelsSvg = points.map(p => {
          if (n > 22 && p.idx % 2 !== 0 && p.idx !== n - 1) return '';
          const labelY = Math.max(8, p.cy - 5);
          return `<text x="${p.cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="7" font-family="monospace" font-weight="800" fill="#1E3A8A">${p.shortBio}</text>`;
        }).join('');

        const periodLabelsSvg = points.map(p => {
          const showLbl = (p.idx % labelStep === 0) || (p.idx === n - 1);
          if (!showLbl) return '';
          return `<text x="${p.cx.toFixed(1)}" y="${svgH - 4}" text-anchor="middle" font-size="7.5" font-family="monospace" font-weight="700" fill="#64748B">${p.shortLabel}</text>`;
        }).join('');

        dailyBox.innerHTML = `
          <svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none" class="w-full h-full overflow-visible">
            ${gridSvg}
            ${barsSvg}
            ${lineSvg}
            ${dotsSvg}
            ${valueLabelsSvg}
            ${periodLabelsSvg}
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

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const wh = r['Ws. Name'];
      const ch = r['CH'];
      const reg = r['Region'];
      const fac = r['FACTORY'];
      const brd = r['Brand'];
      const fam = r['FAM'];
      if (wh && wh !== '-') sets.wh.add(String(wh).trim());
      if (ch && ch !== '-') sets.ch.add(String(ch).trim());
      if (reg && reg !== '-') sets.region.add(String(reg).trim());
      if (fac && fac !== '-') sets.factory.add(String(fac).trim());
      if (brd && brd !== '-') sets.brand.add(String(brd).trim());
      if (fam && fam !== '-') sets.fam.add(String(fam).trim());
    }

    Object.keys(sets).forEach(k => {
      srState.optionsCache[k] = Array.from(sets[k]).sort();
    });
  }

  async function loadManifestIfNeeded() {
    if (srState.manifestMonths !== null) return srState.manifestMonths;
    const urls = ['data/sales_manifest.json', './data/sales_manifest.json', '/qmaps/data/sales_manifest.json'];
    for (const u of urls) {
      try {
        const res = await fetch(u);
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

  async function fetchSingleMonthJson(mk) {
    if (srState.monthCache[mk]) return srState.monthCache[mk];

    const expectedMonthNum = Number(mk.split('-')[1] || 0);
    const urls = [`data/sales_${mk}.json`, `./data/sales_${mk}.json`, `/qmaps/data/sales_${mk}.json`];
    let monthRows = [];

    for (const u of urls) {
      try {
        const res = await fetch(u);
        if (res.ok) {
          const json = await res.json();
          const headersRef = Array.isArray(json.headers) ? json.headers : RAW_HEADERS_12;
          const rawArr = Array.isArray(json)
            ? json
            : (Array.isArray(json.records) ? json.records : (Array.isArray(json.rows) ? json.rows : (Array.isArray(json.data) ? json.data : [])));
          monthRows = new Array(rawArr.length);
          let wIdx = 0;
          for (let j = 0; j < rawArr.length; j++) {
            const norm = normalizeRow(rawArr[j], headersRef, expectedMonthNum);
            if (norm) monthRows[wIdx++] = norm;
          }
          monthRows.length = wIdx;
          break;
        }
      } catch (_) {}
    }

    srState.monthCache[mk] = monthRows;
    return monthRows;
  }

  // Pengambilan data bulanan secara PARALEL (Promise.all) agar jauh lebih cepat
  async function fetchMonthlyRecordsForRange(dateFromIso, dateToIso, updateOverlay = false) {
    await loadManifestIfNeeded();
    let monthKeys = getMonthKeysInRange(dateFromIso, dateToIso);

    if (Array.isArray(srState.manifestMonths) && srState.manifestMonths.length > 0) {
      const validSet = new Set(srState.manifestMonths);
      monthKeys = monthKeys.filter(mk => validSet.has(mk));
    }

    if (monthKeys.length === 0) return [];

    if (updateOverlay) {
      setRetrieveProgress(25, 0, 0, `Memuat ${monthKeys.length} file bulanan secara paralel...`);
    }

    let completed = 0;
    const chunks = await Promise.all(
      monthKeys.map(async (mk) => {
        const rows = await fetchSingleMonthJson(mk);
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

    rebuildChecklistOptionsFromRecords(combined);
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

    if (selWh.size > 0 && !selWh.has(String(r['Ws. Name'] || '').trim())) return false;
    if (selCh.size > 0 && !selCh.has(String(r['CH'] || '').trim())) return false;
    if (selReg.size > 0 && !selReg.has(rReg)) return false;
    if (selFactory.size > 0 && !selFactory.has(String(r['FACTORY'] || '').trim())) return false;
    if (selBrand.size > 0 && !selBrand.has(String(r['Brand'] || '').trim())) return false;
    if (selFam.size > 0 && !selFam.has(String(r['FAM'] || '').trim())) return false;

    if (custQ && !String(r['Customer Code'] || '').toLowerCase().includes(custQ)) return false;
    if (compQ && !String(r['Customer Name'] || '').toLowerCase().includes(compQ)) return false;

    return true;
  }

  window.preloadMonthOptionsOnDateChange = async function () {
    const dateFrom = (document.getElementById('srRepFilterDateFrom')?.value || '').trim();
    const dateTo = (document.getElementById('srRepFilterDateTo')?.value || '').trim();
    if (!dateFrom || !dateTo) return;
    syncDynamicBatchSizeByDateRange(dateFrom, dateTo);
    try {
      await fetchMonthlyRecordsForRange(dateFrom, dateTo, false);
    } catch (_) {}
  };

  window.resetSalesDetailViewState = function () {
    window.stopSalesVoiceAnalysis();
    srState.renderToken += 1;
    srState.filteredRecords = [];
    srState.loadedCount = 0;
    srState.hasQueried = false;
    srState.lastMetrics = null;
    showLoadingOverlay(false);

    window.setBioSalesDashboardVisible(false);

    Object.keys(srState.multiFilters).forEach(k => {
      srState.multiFilters[k].clear();
      updateSrMultiButtonLabel(k);
    });

    const todayStr = getTodayIsoString();
    const df = document.getElementById('srRepFilterDateFrom');
    const dt = document.getElementById('srRepFilterDateTo');
    if (df) df.value = todayStr;
    if (dt) dt.value = todayStr;
    syncDynamicBatchSizeByDateRange(todayStr, todayStr);

    const custInp = document.getElementById('srRepFilterCust');
    const compInp = document.getElementById('srRepFilterCompany');
    if (custInp) custInp.value = '';
    if (compInp) compInp.value = '';

    const bioEl = document.getElementById('srRepKpiBio');
    const packEl = document.getElementById('srRepKpiPack');
    const trxSubEl = document.getElementById('srRepKpiTrxSub');
    const prodEl = document.getElementById('srRepKpiProdItem');
    const amtEl = document.getElementById('srRepKpiAmt');
    if (bioEl) bioEl.textContent = '0,00';
    if (packEl) packEl.textContent = '0';
    if (trxSubEl) trxSubEl.textContent = '0 transactions';
    if (prodEl) prodEl.textContent = '0';
    if (amtEl) amtEl.textContent = 'Rp 0';

    const curYr = todayStr.slice(0, 4);
    renderUnifiedAnalyticsCharts({
      sumBio: 0, sumTspm: 0, sumPartner: 0,
      sumEsse: 0, sumJuara: 0, sumOtherTspm: 0,
      sumWin: 0, sumClimax: 0, sumOtherPartner: 0,
      dailyBioMap: {}, dateFrom: todayStr, dateTo: todayStr,
      ytdBio: 0, ytdLastYearBio: 0, ytdYear: curYr, ytdPrevYear: String(Number(curYr) - 1),
      risingBrands: [], familyGrowthMap: {}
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
    const CHUNK_SIZE = 2500;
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
    window.stopSalesVoiceAnalysis();

    const dateFrom = (document.getElementById('srRepFilterDateFrom')?.value || getTodayIsoString()).trim();
    const dateTo = (document.getElementById('srRepFilterDateTo')?.value || dateFrom).trim();
    syncDynamicBatchSizeByDateRange(dateFrom, dateTo);

    const inqBtn = document.getElementById('srRepInquiryBtn');
    const inqLbl = document.getElementById('srRepInquiryLabel');

    showLoadingOverlay(true);
    if (inqBtn) inqBtn.disabled = true;
    if (inqLbl) inqLbl.textContent = 'Retrieving...';
    setRetrieveProgress(10, 0, 0, 'Retrieving Sales Detail...');

    await new Promise(r => requestAnimationFrame(r));

    try {
      if (appendMore) {
        const prevLoaded = srState.loadedCount;
        const nextLoaded = Math.min(srState.filteredRecords.length, srState.loadedCount + srState.pageSize);
        setRetrieveProgress(85, prevLoaded, srState.filteredRecords.length, 'Loading Additional Rows...');
        await new Promise(r => requestAnimationFrame(r));

        srState.loadedCount = nextLoaded;
        setRetrieveProgress(100, nextLoaded, srState.filteredRecords.length, 'Data Retrieved!');

        renderTableRowsProgressive(() => {
          showLoadingOverlay(false);
          requestAnimationFrame(() => playRetrieveDoneWakeup());
        });
        return;
      }

      const recordsPool = await fetchMonthlyRecordsForRange(dateFrom, dateTo, true);

      srState.hasQueried = true;

      const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
      const pos = String(u.position || '').toUpperCase().trim();
      const isTopMgr = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
      const allowedRegs = Array.isArray(state.allowedRegions) ? state.allowedRegions.map(x => String(x).toUpperCase()) : [];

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

      srState.filteredRecords = recordsPool.filter(r => {
        if (!matchesAttributeFilters(r, filterCtx)) return false;

        const rowIsoDate = toIsoDateComparable(r);
        if (dateFrom && rowIsoDate && rowIsoDate < dateFrom) return false;
        if (dateTo && rowIsoDate && rowIsoDate > dateTo) return false;

        const rFactory = String(r['FACTORY'] || '').trim();
        const rBrand = String(r['Brand'] || '').trim();
        const rFam = String(r['FAM'] || '').trim();

        const qty = Number(r['Sales Qty.']) || 0;
        const amt = Number(r['Sales Price']) || 0;
        const bio = Number(r['Bio']) || 0;

        sumBio += bio;
        sumPack += qty;
        sumAmt += amt;
        if (rowIsoDate) {
          dailyBioMap[rowIsoDate] = (dailyBioMap[rowIsoDate] || 0) + bio;
          if (rBrand && rBrand !== '-') {
            if (!brandDailyMap[rBrand]) brandDailyMap[rBrand] = {};
            brandDailyMap[rBrand][rowIsoDate] = (brandDailyMap[rBrand][rowIsoDate] || 0) + bio;
          }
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

      const sortedDates = Object.keys(dailyBioMap).sort();
      const { topRisingList, familyGrowthMap } = computeRisingBrandTrends(brandDailyMap, sortedDates);

      // Hitung YTD Tahun Ini & YTD Tahun Lalu (YTD vs YTD Last Year) secara paralel
      const ytdYear = dateTo.slice(0, 4);
      const ytdPrevYear = String(Number(ytdYear) - 1);
      const ytdStartIso = `${ytdYear}-01-01`;
      const lyStartIso = `${ytdPrevYear}-01-01`;
      const lyEndIso = `${ytdPrevYear}${dateTo.slice(4)}`; // Misal 2026-12-13 -> 2025-12-13

      setRetrieveProgress(82, srState.filteredRecords.length, srState.filteredRecords.length, `Menghitung YTD ${ytdYear} vs ${ytdPrevYear}...`);

      const [ytdCurrPool, ytdPrevPool] = await Promise.all([
        dateFrom === ytdStartIso ? Promise.resolve(recordsPool) : fetchMonthlyRecordsForRange(ytdStartIso, dateTo, false),
        fetchMonthlyRecordsForRange(lyStartIso, lyEndIso, false)
      ]);

      let ytdBio = 0;
      for (let i = 0; i < ytdCurrPool.length; i++) {
        const row = ytdCurrPool[i];
        if (!matchesAttributeFilters(row, filterCtx)) continue;
        const rIso = toIsoDateComparable(row);
        if (rIso && rIso >= ytdStartIso && rIso <= dateTo) {
          ytdBio += Number(row['Bio']) || 0;
        }
      }

      let ytdLastYearBio = 0;
      for (let i = 0; i < ytdPrevPool.length; i++) {
        const row = ytdPrevPool[i];
        if (!matchesAttributeFilters(row, filterCtx)) continue;
        const rIso = toIsoDateComparable(row);
        if (rIso && rIso >= lyStartIso && rIso <= lyEndIso) {
          ytdLastYearBio += Number(row['Bio']) || 0;
        }
      }

      const totalMatched = srState.filteredRecords.length;
      const initialSliceCount = Math.min(totalMatched, srState.pageSize);

      setRetrieveProgress(100, initialSliceCount, totalMatched, 'Data Retrieved!');

      document.getElementById('srRepKpiBio').textContent = formatBioNumber(sumBio);
      document.getElementById('srRepKpiPack').textContent = String(Math.round(sumPack));
      document.getElementById('srRepKpiTrxSub').textContent = `${totalMatched.toLocaleString('id-ID')} transactions`;
      document.getElementById('srRepKpiAmt').textContent = 'Rp ' + sumAmt.toLocaleString('id-ID');
      document.getElementById('srRepKpiProdItem').textContent = uniqueProductSet.size.toLocaleString('id-ID');

      srState.lastMetrics = {
        sumBio, sumPack, sumAmt, uniqueCount: uniqueProductSet.size,
        sumTspm, sumPartner,
        sumEsse, sumJuara, sumOtherTspm,
        sumWin, sumClimax, sumOtherPartner,
        dailyBioMap, dateFrom, dateTo, totalRows: totalMatched,
        ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
        risingBrands: topRisingList, familyGrowthMap
      };

      renderUnifiedAnalyticsCharts(srState.lastMetrics);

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

  window.__mountSalesmanDetailViewImpl = async function () {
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

  window.openSalesmanSalesDetailView = window.__mountSalesmanDetailViewImpl;
})();
