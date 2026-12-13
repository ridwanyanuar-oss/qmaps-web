// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SALESMAN DETAIL VIEW (DARK LUXURY + AI VOICE)
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;

  const srState = {
    monthCache: {},          // Cache per 'YYYY-MM'
    manifestMonths: null,    // Daftar bulan dari data/sales_manifest.json
    latestDataDateIso: null, // Tanggal transaksi terbaru dari JSON (YYYY-MM-DD)
    filteredRecords: [],
    loadedCount: 0,
    pageSize: 10000,
    hasQueried: false,
    renderToken: 0,
    lastMetrics: null,
    isSpeakingAnalysis: false,
    voiceSessionToken: 0,
    voiceRafId: null,
    manualSlideOverride: false,
    isDashboardShown: false, // Default HIDE (header tetap polos) sampai user klik Show
    activeSlide: 1,          // 1: Overview & CH | 2: Region-WH Flow | 3: Spatial Radar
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
  // CSS DARK LUXURY THEME, ANIMASI & THIN HIGHLIGHT BORDER
  // =========================================================================
  function injectHighlightStyles() {
    if (document.getElementById('srRepHighlightStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'srRepHighlightStyles';
    styleEl.textContent = `
      .sr-plain-shell {
        background: #FFFFFF;
        border: 1px solid #CBD5E1;
        transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease;
      }
      .sr-lux-shell {
        background: radial-gradient(circle at 18% 12%, #132238 0%, #0B111E 52%, #070B14 100%);
        border: 1px solid rgba(217, 179, 108, 0.42);
        box-shadow: 0 12px 32px -8px rgba(2, 6, 23, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.07);
        transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease;
      }
      .sr-lux-card {
        background: linear-gradient(165deg, rgba(24, 35, 58, 0.94) 0%, rgba(12, 19, 34, 0.98) 100%);
        border: 1px solid rgba(148, 163, 184, 0.22);
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.06);
      }
      .sr-laser-target {
        position: relative;
        transition: box-shadow 0.16s ease-out, border-color 0.16s ease-out, transform 0.16s ease-out;
      }
      .sr-laser-active {
        z-index: 20 !important;
        border-color: #F43F5E !important;
        box-shadow: 0 0 0 1.5px rgba(244, 63, 94, 0.95), 0 0 20px rgba(244, 63, 94, 0.35) !important;
      }
      @keyframes srSlideFadeIn {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .sr-slide-anim {
        animation: srSlideFadeIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      @keyframes srDashFlow {
        to { stroke-dashoffset: -24; }
      }
      .sr-flow-line {
        stroke-dasharray: 6 6;
        animation: srDashFlow 1.4s linear infinite;
      }
      @keyframes srOrbitSpin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .sr-radar-sweep {
        transform-origin: center;
        animation: srOrbitSpin 14s linear infinite;
      }
      @keyframes srCorePulse {
        0%, 100% { opacity: 0.28; transform: scale(0.96); }
        50% { opacity: 0.65; transform: scale(1.06); }
      }
      .sr-core-pulse {
        transform-box: fill-box;
        transform-origin: center;
        animation: srCorePulse 2.6s ease-in-out infinite;
      }
    `;
    document.head.appendChild(styleEl);
  }

  let activeHighlightId = '';

  function clearAllHighlights() {
    activeHighlightId = '';
    document.querySelectorAll('.sr-laser-active').forEach(el => {
      el.classList.remove('sr-laser-active');
    });
  }

  function highlightDashboardTarget(targetId) {
    if (!targetId || activeHighlightId === targetId) return;
    activeHighlightId = targetId;
    document.querySelectorAll('.sr-laser-active').forEach(el => {
      if (el.id !== targetId) el.classList.remove('sr-laser-active');
    });
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      targetEl.classList.add('sr-laser-active');
    }
  }

  function prewarmSpeechEngine() {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.getVoices();
      if (!window.speechSynthesis.speaking) {
        const silentWarm = new SpeechSynthesisUtterance('');
        silentWarm.volume = 0;
        window.speechSynthesis.speak(silentWarm);
      }
    } catch (_) {}
  }

  // =========================================================================
  // SLIDE SWITCHER & SHOW / HIDE BIO SALES PERFORMANCE DASHBOARD
  // =========================================================================
  window.switchDashboardSlide = function (slideNum, isUserClick = false) {
    const targetSlide = Number(slideNum) || 1;
    if (isUserClick) {
      srState.manualSlideOverride = true;
    }
    srState.activeSlide = targetSlide;

    [1, 2, 3].forEach(num => {
      const panel = document.getElementById(`srRepSlide_${num}`);
      const tabBtn = document.getElementById(`srRepSlideTab_${num}`);
      if (panel) {
        if (num === targetSlide) {
          panel.classList.remove('hidden');
          panel.classList.add('flex', 'sr-slide-anim');
        } else {
          panel.classList.add('hidden');
          panel.classList.remove('flex', 'sr-slide-anim');
        }
      }
      if (tabBtn) {
        if (num === targetSlide) {
          tabBtn.className = 'px-2.5 py-0.5 rounded-xs bg-amber-400/25 text-amber-200 border border-amber-400/60 font-extrabold text-[10px] cursor-pointer transition-colors shadow-2xs';
        } else {
          tabBtn.className = 'px-2.5 py-0.5 rounded-xs bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700 font-bold text-[10px] cursor-pointer transition-colors';
        }
      }
    });
  };

  window.setBioSalesDashboardVisible = function (show) {
    srState.isDashboardShown = Boolean(show);
    const shellEl = document.getElementById('srRepDashboardShell');
    const titleEl = document.getElementById('srRepDashTitleText');
    const periodPill = document.getElementById('srRepDashPeriodPill');
    const bodyEl = document.getElementById('srRepDashboardBody');
    const toggleBtn = document.getElementById('srRepDashToggleBtn');
    const iconEl = document.getElementById('srRepDashToggleIcon');
    const lblEl = document.getElementById('srRepDashToggleLabel');
    const trendHeaderBox = document.getElementById('srRepTrendHeaderBadges');
    const slideSwitcherBox = document.getElementById('srRepSlideSwitcherBox');
    const voiceBtn = document.getElementById('srRepVoiceAnalysisBtn');

    // Saat belum diklik Show -> baris tetap polos seperti semula; saat Show -> luxury dark theme
    if (shellEl) {
      if (srState.isDashboardShown) {
        shellEl.classList.remove('sr-plain-shell', 'text-slate-800');
        shellEl.classList.add('sr-lux-shell', 'text-slate-100');
      } else {
        shellEl.classList.remove('sr-lux-shell', 'text-slate-100');
        shellEl.classList.add('sr-plain-shell', 'text-slate-800');
      }
    }

    if (titleEl) {
      titleEl.className = srState.isDashboardShown
        ? 'text-[12px] font-black tracking-wider text-amber-200 uppercase truncate transition-colors'
        : 'text-[11px] font-black tracking-wide text-slate-800 uppercase truncate transition-colors';
    }

    if (periodPill) {
      periodPill.className = srState.isDashboardShown
        ? 'px-2.5 py-1 bg-slate-900/90 border border-slate-700 rounded-sm font-mono font-bold text-[10.5px] text-slate-200 flex items-center gap-1.5 transition-colors'
        : 'px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-600 flex items-center gap-1.5 transition-colors';
    }

    if (bodyEl) {
      if (srState.isDashboardShown) {
        bodyEl.classList.remove('hidden');
        bodyEl.classList.add('flex', 'sr-slide-anim');
      } else {
        bodyEl.classList.add('hidden');
        bodyEl.classList.remove('flex', 'sr-slide-anim');
        window.stopSalesVoiceAnalysis();
      }
    }

    if (trendHeaderBox) {
      trendHeaderBox.classList.toggle('hidden', !srState.isDashboardShown);
      trendHeaderBox.classList.toggle('flex', srState.isDashboardShown);
    }
    if (slideSwitcherBox) {
      slideSwitcherBox.classList.toggle('hidden', !srState.isDashboardShown);
      slideSwitcherBox.classList.toggle('flex', srState.isDashboardShown);
    }
    if (voiceBtn) {
      voiceBtn.classList.toggle('hidden', !srState.isDashboardShown);
      voiceBtn.classList.toggle('flex', srState.isDashboardShown);
    }

    if (toggleBtn && lblEl) {
      if (srState.isDashboardShown) {
        toggleBtn.className = 'px-2.5 py-0.5 bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 border border-amber-400/50 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0';
        if (iconEl) iconEl.textContent = '▲';
        lblEl.textContent = 'Hide';
      } else {
        toggleBtn.className = 'px-2.5 py-0.5 bg-white hover:bg-sky-50 text-[#2B547E] border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-2xs';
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
  // HELPER PERIODE (DAY/WEEK/MONTH/QUARTER) & TOP 10 BRAND TREND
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

  function computeTop10BrandTrends(brandDailyMap, sortedDates) {
    const brands = Object.keys(brandDailyMap || {});
    if (brands.length === 0) {
      return { topRisingBrand: null, topDecliningBrand: null, familyGrowthMap: {}, isSingleDay: true };
    }

    const isSingleDay = !sortedDates || sortedDates.length < 2;
    const midIdx = isSingleDay ? 0 : Math.floor(sortedDates.length / 2);
    const firstDates = isSingleDay ? new Set() : new Set(sortedDates.slice(0, midIdx));
    const secondDates = isSingleDay ? new Set(sortedDates) : new Set(sortedDates.slice(midIdx));

    const allBrandStats = brands.map(b => {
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
      return { brand: b, firstHalf, secondHalf, delta, growthPct, total, isSingleDay };
    }).filter(x => x.total > 0);

    const top10Brands = allBrandStats
      .sort((a, b) => b.total - a.total)
      .slice(0, 10)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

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

    allBrandStats.forEach(r => {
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

    return { topRisingBrand, topDecliningBrand, familyGrowthMap, isSingleDay };
  }

  // =========================================================================
  // AI VOICE ANALYSIS (1 UTTERANCE UTUH + SINKRONISASI SAMPAI SLIDE 3 RADAR)
  // =========================================================================
  function updateVoiceAnalysisButtonUi(isSpeaking) {
    srState.isSpeakingAnalysis = isSpeaking;
    const btn = document.getElementById('srRepVoiceAnalysisBtn');
    const iconEl = document.getElementById('srRepVoiceIcon');
    const lblEl = document.getElementById('srRepVoiceLabel');
    if (!btn || !lblEl) return;

    const visCls = srState.isDashboardShown ? 'flex' : 'hidden';

    if (isSpeaking) {
      btn.className = `${visCls} px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10.5px] font-bold rounded-xs items-center gap-1.5 cursor-pointer shadow-xs transition-colors`;
      if (iconEl) iconEl.textContent = '⏹';
      lblEl.textContent = 'STOP ANALYSIS';
    } else {
      btn.className = `${visCls} px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/55 text-[10.5px] font-bold rounded-xs items-center gap-1.5 cursor-pointer shadow-xs transition-colors`;
      if (iconEl) iconEl.textContent = '🔊';
      lblEl.textContent = 'START ANALYSIS';
    }
  }

  window.stopSalesVoiceAnalysis = function () {
    srState.voiceSessionToken += 1;
    srState.manualSlideOverride = false;
    if (srState.voiceRafId) {
      cancelAnimationFrame(srState.voiceRafId);
      srState.voiceRafId = null;
    }
    window.__srActiveUtterance = null;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
    clearAllHighlights();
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

  function estimateSpokenWeightUnits(text) {
    const words = text.trim().split(/\s+/);
    let weight = 0;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (/\d/.test(w)) {
        weight += Math.max(2.4, w.length * 0.55);
      } else {
        weight += Math.max(1.0, w.length * 0.19);
      }
      if (/[,.]$/.test(w)) weight += 0.35;
    }
    return Math.max(2, weight);
  }

  function buildIndonesianAnalysisTimeline(m) {
    const {
      sumBio, sumPack, sumAmt, uniqueCount,
      sumTspm, sumPartner,
      sumEsse, sumJuara, sumOtherTspm,
      sumWin, sumClimax, sumOtherPartner,
      dailyBioMap, dateFrom, dateTo, totalRows,
      ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
      topRisingBrand, topDecliningBrand,
      chList, regionList, whList
    } = m;

    const rawSegments = [];
    const trendData = buildAggregatedTrendSeries(dailyBioMap, dateFrom, dateTo);

    const selWh = Array.from(srState.multiFilters.wh);
    const selReg = Array.from(srState.multiFilters.region);
    const scopeText = selWh.length > 0
      ? `warehouse ${selWh.join(', ')}`
      : (selReg.length > 0 ? `region ${selReg.join(', ')}` : 'seluruh wilayah');

    const periodText = dateFrom === dateTo
      ? `tanggal ${formatIndonesianFullDate(dateFrom)}`
      : `periode ${formatIndonesianFullDate(dateFrom)} hingga ${formatIndonesianFullDate(dateTo)}`;

    // 1. Kartu Total Volume Bio (Slide 1)
    rawSegments.push({
      slide: 1,
      targetId: 'srRepCardBio',
      text: `Performa penjualan Bio ${scopeText}, ${periodText}, mencapai ${formatSpokenIndonesianNumber(sumBio, 2)} bio,`
    });

    // 2. Kartu Total Volume Pack (Slide 1)
    rawSegments.push({
      slide: 1,
      targetId: 'srRepCardPack',
      text: `setara ${Math.round(sumPack).toLocaleString('id-ID')} pack dari ${totalRows.toLocaleString('id-ID')} transaksi,`
    });

    // 3. Kartu Total Amount & Product Item (Slide 1)
    rawSegments.push({
      slide: 1,
      targetId: 'srRepCardAmt',
      text: `dengan total pendapatan ${formatSpokenRupiah(sumAmt)} dari ${uniqueCount} item produk aktif.`
    });

    // 4. Factory Contribution & Channel Contribution (Slide 1)
    const factoryTotal = (sumTspm + sumPartner) || sumBio || 1;
    const pctTspm = ((sumTspm / factoryTotal) * 100).toFixed(1).replace('.', ',');
    const pctPartner = ((sumPartner / factoryTotal) * 100).toFixed(1).replace('.', ',');
    let factoryAndChText = sumTspm >= sumPartner
      ? `Pada kontribusi pabrik, TSPM mendominasi ${pctTspm} persen atau ${formatSpokenIndonesianNumber(sumTspm, 2)} bio dibanding Partner ${pctPartner} persen.`
      : `Pada kontribusi pabrik, Partner mendominasi ${pctPartner} persen atau ${formatSpokenIndonesianNumber(sumPartner, 2)} bio dibanding TSPM ${pctTspm} persen.`;

    if (Array.isArray(chList) && chList.length > 0) {
      const topCh = chList[0];
      const topChPct = ((topCh.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      factoryAndChText += ` Berdasarkan channel, kontribusi tertinggi berasal dari channel ${topCh.name} sebesar ${formatSpokenIndonesianNumber(topCh.bio, 2)} bio atau ${topChPct} persen.`;
    }

    rawSegments.push({
      slide: 1,
      targetId: 'srRepFactoryPanel',
      text: factoryAndChText
    });

    // 5. Volume & Share By Brand + Top 10 Naik & Turun (Slide 1)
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
      let brandText = `Kontributor merek terbesar dipimpin oleh ${top1.name} sebesar ${formatSpokenIndonesianNumber(top1.val, 2)} bio atau ${top1Pct} persen,`;

      if (topRisingBrand && !topRisingBrand.isSingleDay) {
        const pctUp = Math.min(999, topRisingBrand.growthPct).toFixed(1).replace('.', ',');
        brandText += ` dari sepuluh besar kontribusi brand yang sedang naik trennya adalah ${topRisingBrand.brand} naik ${formatSpokenIndonesianNumber(topRisingBrand.delta, 2)} bio atau ${pctUp} persen,`;
      } else if (topRisingBrand && topRisingBrand.isSingleDay) {
        brandText += ` dengan item tertinggi ${topRisingBrand.brand} sebesar ${formatSpokenIndonesianNumber(topRisingBrand.total, 2)} bio,`;
      }

      if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
        const pctDown = Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(1).replace('.', ',');
        brandText += ` dan yang sedang turun trennya adalah ${topDecliningBrand.brand} turun ${formatSpokenIndonesianNumber(Math.abs(topDecliningBrand.delta), 2)} bio atau ${pctDown} persen.`;
      } else {
        brandText = brandText.replace(/,$/, '.');
      }

      rawSegments.push({
        slide: 1,
        targetId: 'srRepBrandPanel',
        text: brandText
      });
    }

    // 6. Volume Trend & YTD vs YTD Last Year (Slide 1)
    const buckets = trendData.buckets;
    const unitLabelMap = {
      DAY: { noun: 'harian', perUnit: 'per hari' },
      WEEK: { noun: 'mingguan', perUnit: 'per minggu' },
      MONTH: { noun: 'bulanan', perUnit: 'per bulan' },
      QUARTER: { noun: 'kuartalan', perUnit: 'per kuartal' }
    };
    const uMeta = unitLabelMap[trendData.mode] || unitLabelMap.DAY;

    let trendAndYtdText = '';
    if (buckets.length === 1) {
      trendAndYtdText = `Pada grafik tren ${uMeta.noun}, volume tercatat ${formatSpokenIndonesianNumber(buckets[0].val, 2)} bio.`;
    } else if (buckets.length > 1) {
      let peakB = buckets[0];
      buckets.forEach(b => {
        if (b.val > peakB.val) peakB = b;
      });
      const avgVal = sumBio / buckets.length;
      trendAndYtdText = `Pada tren ${uMeta.noun}, rata-rata penjualan ${formatSpokenIndonesianNumber(avgVal, 2)} bio ${uMeta.perUnit} dengan puncak tertinggi pada ${peakB.spokenLabel} sebesar ${formatSpokenIndonesianNumber(peakB.val, 2)} bio.`;
    }

    if (ytdBio > 0 && ytdLastYearBio > 0) {
      const yoyDiffPct = ((ytdBio - ytdLastYearBio) / ytdLastYearBio) * 100;
      const pctAbs = Math.abs(yoyDiffPct).toFixed(1).replace('.', ',');
      const dirWord = yoyDiffPct >= 0 ? `naik ${pctAbs} persen` : `turun ${pctAbs} persen`;
      trendAndYtdText += ` Akumulasi year to date tahun ${ytdYear} mencapai ${formatSpokenIndonesianNumber(ytdBio, 2)} bio dibanding tahun lalu ${formatSpokenIndonesianNumber(ytdLastYearBio, 2)} bio atau ${dirWord}.`;
    }

    if (trendAndYtdText) {
      rawSegments.push({
        slide: 1,
        targetId: 'srRepTrendPanel',
        text: trendAndYtdText
      });
    }

    // 7. Auto-Slide ke Slide 2: Region & Warehouse Hierarchy Flow
    if ((Array.isArray(regionList) && regionList.length > 0) || (Array.isArray(whList) && whList.length > 0)) {
      let geoText = 'Beralih ke aliran hierarki wilayah,';
      if (regionList.length > 0) {
        const topReg = regionList[0];
        const regPct = ((topReg.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
        geoText += ` kontributor region terbesar adalah ${topReg.name} sebesar ${formatSpokenIndonesianNumber(topReg.bio, 2)} bio atau ${regPct} persen,`;
      }
      if (whList.length > 0) {
        const topWh = whList[0];
        const whPct = ((topWh.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
        geoText += ` sedangkan pada level warehouse dipimpin oleh ${topWh.name} sebesar ${formatSpokenIndonesianNumber(topWh.bio, 2)} bio atau ${whPct} persen.`;
      }
      rawSegments.push({
        slide: 2,
        targetId: 'srRepSlide2FlowCard',
        text: geoText
      });

      // 8. Auto-Slide ke Slide 3: Spatial Constellation Radar
      const secondWh = whList.length > 1 ? whList[1] : null;
      const radarText = secondWh
        ? `Dan pada peta konstelasi radar spasial, distribusi mencakup ${regionList.length} region dan ${whList.length} warehouse aktif, dengan kontributor kedua ditempati ${secondWh.name} sebesar ${formatSpokenIndonesianNumber(secondWh.bio, 2)} bio.`
        : `Dan pada peta konstelasi radar spasial, seluruh distribusi terpetakan di ${regionList.length} region dan ${whList.length} warehouse aktif.`;

      rawSegments.push({
        slide: 3,
        targetId: 'srRepSlide3RadarCard',
        text: radarText
      });
    }

    let fullText = '';
    let totalWeight = 0;
    const weightedItems = rawSegments.map(seg => {
      const startChar = fullText.length;
      fullText += (fullText ? ' ' : '') + seg.text;
      const endChar = fullText.length;
      const weight = estimateSpokenWeightUnits(seg.text);
      const startWeight = totalWeight;
      totalWeight += weight;
      return {
        slide: seg.slide,
        targetId: seg.targetId,
        startChar,
        endChar,
        _sw: startWeight,
        _ew: totalWeight
      };
    });

    const safeTotalW = Math.max(1, totalWeight);
    const timeline = weightedItems.map(it => ({
      slide: it.slide,
      targetId: it.targetId,
      startChar: it.startChar,
      endChar: it.endChar,
      startRatio: it._sw / safeTotalW,
      endRatio: it._ew / safeTotalW
    }));

    return { fullText, timeline, totalWeight: safeTotalW };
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
    srState.manualSlideOverride = false;
    window.switchDashboardSlide(1, false);

    srState.voiceSessionToken += 1;
    const currentToken = srState.voiceSessionToken;

    const { fullText, timeline, totalWeight } = buildIndonesianAnalysisTimeline(srState.lastMetrics);
    if (!fullText || timeline.length === 0) return;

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
    highlightDashboardTarget(timeline[0].targetId);

    const applyTimelineStep = (step) => {
      if (!step) return;
      if (!srState.manualSlideOverride && srState.activeSlide !== step.slide) {
        window.switchDashboardSlide(step.slide, false);
      }
      highlightDashboardTarget(step.targetId);
    };

    const findStepByCharIndex = (charIdx) => {
      for (let i = 0; i < timeline.length; i++) {
        if (charIdx >= timeline[i].startChar && charIdx <= timeline[i].endChar) {
          return timeline[i];
        }
      }
      return timeline[timeline.length - 1];
    };

    const findStepByRatio = (ratio) => {
      for (let i = 0; i < timeline.length; i++) {
        if (ratio >= timeline[i].startRatio && ratio <= timeline[i].endRatio) {
          return timeline[i];
        }
      }
      return timeline[timeline.length - 1];
    };

    let boundarySupported = false;
    let speechStartedAt = 0;
    const estimatedTotalMs = Math.max(5000, (totalWeight / 2.95) * 1000);

    if (hasSpeechApi) {
      try {
        const utter = new SpeechSynthesisUtterance(fullText);
        window.__srActiveUtterance = utter;

        utter.lang = 'id-ID';
        utter.rate = 1.06;
        utter.pitch = 1.0;
        utter.volume = 1.0;
        if (idVoice) utter.voice = idVoice;

        utter.onstart = () => {
          if (srState.voiceSessionToken !== currentToken) return;
          speechStartedAt = performance.now();
          applyTimelineStep(timeline[0]);
        };

        utter.onboundary = (ev) => {
          if (srState.voiceSessionToken !== currentToken) return;
          if (typeof ev.charIndex === 'number') {
            boundarySupported = true;
            if (speechStartedAt === 0) speechStartedAt = performance.now();
            applyTimelineStep(findStepByCharIndex(ev.charIndex));
          }
        };

        utter.onend = () => {
          if (srState.voiceSessionToken !== currentToken) return;
          window.stopSalesVoiceAnalysis();
        };

        utter.onerror = () => {
          if (srState.voiceSessionToken !== currentToken) return;
          window.stopSalesVoiceAnalysis();
        };

        window.speechSynthesis.speak(utter);
      } catch (_) {}
    }

    const fallbackStart = performance.now();
    const syncTick = () => {
      if (srState.voiceSessionToken !== currentToken) return;

      if (hasSpeechApi && !window.speechSynthesis.speaking && !window.speechSynthesis.pending && speechStartedAt > 0) {
        window.stopSalesVoiceAnalysis();
        return;
      }

      if (!boundarySupported) {
        const refStart = speechStartedAt > 0 ? speechStartedAt : fallbackStart;
        const elapsed = performance.now() - refStart;
        const ratio = Math.min(0.999, elapsed / estimatedTotalMs);
        applyTimelineStep(findStepByRatio(ratio));

        if (!hasSpeechApi && elapsed >= estimatedTotalMs) {
          window.stopSalesVoiceAnalysis();
          return;
        }
      }

      srState.voiceRafId = requestAnimationFrame(syncTick);
    };

    srState.voiceRafId = requestAnimationFrame(syncTick);
  };

  if ('speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      try { window.speechSynthesis.getVoices(); } catch (_) {}
    };
  }

  // =========================================================================
  // NORMALISASI & PARSING TANGGAL CEPAT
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
  // INJECT & RESET TAMPILAN (PLAIN HEADER SAAT HIDE -> DARK LUXURY SAAT SHOW)
  // =========================================================================
  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    injectHighlightStyles();

    const defaultDateStr = srState.latestDataDateIso || getTodayIsoString();
    const defaultSlash = formatIsoToSlash(defaultDateStr);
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
          <input type="date" id="srRepFilterDateFrom" value="${defaultDateStr}" max="${defaultDateStr}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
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
          <input type="date" id="srRepFilterDateTo" value="${defaultDateStr}" max="${defaultDateStr}" onchange="preloadMonthOptionsOnDateChange()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" />
        </div>
      </div>

      <!-- BIO SALES PERFORMANCE DASHBOARD (POLOS SAAT HIDE, LUXURY SAAT SHOW) -->
      <div id="srRepDashboardShell" class="sr-plain-shell text-slate-800 rounded-md px-2.5 py-1.5 flex flex-col gap-2 text-[10.5px] shrink-0">
        <!-- Header Bar Dashboard -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0 flex-wrap">
            <button type="button" id="srRepDashToggleBtn" onclick="toggleBioSalesDashboard()"
              title="Tampilkan / Sembunyikan Bio Sales Performance Dashboard"
              class="px-2.5 py-0.5 bg-white hover:bg-sky-50 text-[#2B547E] border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-2xs">
              <span id="srRepDashToggleIcon">▼</span>
              <span id="srRepDashToggleLabel">Show</span>
            </button>
            <span id="srRepDashTitleText" class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
              BIO SALES PERFORMANCE DASHBOARD
            </span>

            <!-- Badge Tren Top 10 Brand (Naik & Turun): tersembunyi sampai user klik Show -->
            <div id="srRepTrendHeaderBadges" class="hidden items-center gap-1.5 flex-wrap">
              <span id="srRepRisingInlineBadge" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/85 border border-emerald-400/50 text-emerald-300 font-bold text-[9.5px] truncate">
                ▲ Top 10 Naik: -
              </span>
              <span id="srRepDecliningInlineBadge" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/85 border border-rose-400/50 text-rose-300 font-bold text-[9.5px] truncate">
                ▼ Top 10 Turun: -
              </span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 flex-wrap">
            <!-- Slide Switcher (Dapat diklik manual kapan saja setelah Show) -->
            <div id="srRepSlideSwitcherBox" class="hidden items-center gap-1 mr-1">
              <button type="button" id="srRepSlideTab_1" onclick="switchDashboardSlide(1, true)"
                class="px-2.5 py-0.5 rounded-xs bg-amber-400/25 text-amber-200 border border-amber-400/60 font-extrabold text-[10px] cursor-pointer transition-colors">
                1. Overview &amp; CH
              </button>
              <button type="button" id="srRepSlideTab_2" onclick="switchDashboardSlide(2, true)"
                class="px-2.5 py-0.5 rounded-xs bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700 font-bold text-[10px] cursor-pointer transition-colors">
                2. Region &amp; WH Flow
              </button>
              <button type="button" id="srRepSlideTab_3" onclick="switchDashboardSlide(3, true)"
                class="px-2.5 py-0.5 rounded-xs bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700 font-bold text-[10px] cursor-pointer transition-colors">
                3. Spatial Radar
              </button>
            </div>

            <!-- Tombol Sound Start Analysis: tersembunyi sampai user klik Show -->
            <button type="button" id="srRepVoiceAnalysisBtn" onclick="toggleSalesVoiceAnalysis()"
              title="Dengarkan analisis performa penjualan dalam Bahasa Indonesia"
              class="hidden px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/55 text-[10.5px] font-bold rounded-xs items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
              <span id="srRepVoiceIcon">🔊</span>
              <span id="srRepVoiceLabel">START ANALYSIS</span>
            </button>

            <!-- Pill Periode Tanggal -->
            <span id="srRepDashPeriodPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-600 flex items-center gap-1.5">
              <span>📅</span>
              <span>${defaultSlash} - ${defaultSlash} (1d)</span>
            </span>
          </div>
        </div>

        <!-- BODY DASHBOARD (3 SLIDES - DEFAULT HIDDEN) -->
        <div id="srRepDashboardBody" class="hidden flex-col gap-2.5 pt-2 border-t border-slate-700/75">

          <!-- =============================================================== -->
          <!-- SLIDE 1: EXECUTIVE OVERVIEW + FACTORY + BRAND + CH + TREND      -->
          <!-- =============================================================== -->
          <div id="srRepSlide_1" class="flex flex-col gap-2.5">
            <!-- Baris 1: 4 Kartu KPI Dark Luxury (Teks Lebih Besar & Jelas) -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <!-- CARD 1: TOTAL VOLUME BIO -->
              <div id="srRepCardBio" class="sr-laser-target sr-lux-card rounded-md px-3.5 py-2.5 flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 flex items-center justify-center shrink-0">
                  <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                    <path stroke-linecap="round" stroke-linejoin="round" d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                  </svg>
                </div>
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-slate-300 uppercase tracking-wider truncate">TOTAL VOLUME BIO</div>
                  <div id="srRepKpiBio" class="font-mono font-black text-white text-[18px] leading-tight">0,00</div>
                  <div class="text-[9.5px] font-semibold text-emerald-400 truncate">Total Bio Volume</div>
                </div>
              </div>

              <!-- CARD 2: TOTAL VOLUME PACK -->
              <div id="srRepCardPack" class="sr-laser-target sr-lux-card rounded-md px-3.5 py-2.5 flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-400/45 text-sky-300 flex items-center justify-center shrink-0">
                  <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                    <line x1="12" y1="22.08" x2="12" y2="12" />
                  </svg>
                </div>
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-slate-300 uppercase tracking-wider truncate">TOTAL VOLUME PACK</div>
                  <div id="srRepKpiPack" class="font-mono font-black text-white text-[18px] leading-tight">0</div>
                  <div id="srRepKpiTrxSub" class="text-[9.5px] font-semibold text-sky-400 truncate">0 transactions</div>
                </div>
              </div>

              <!-- CARD 3: TOTAL AMOUNT (IKON IDR) -->
              <div id="srRepCardAmt" class="sr-laser-target sr-lux-card rounded-md px-3.5 py-2.5 flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-emerald-500/15 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0 font-mono font-black text-[10.5px] tracking-tighter">
                  IDR
                </div>
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-slate-300 uppercase tracking-wider truncate">TOTAL AMOUNT</div>
                  <div id="srRepKpiAmt" class="font-mono font-black text-emerald-400 text-[17px] leading-tight truncate">Rp 0</div>
                  <div class="text-[9.5px] font-semibold text-slate-400 truncate">Gross Revenue</div>
                </div>
              </div>

              <!-- CARD 4: PRODUCT ITEM -->
              <div id="srRepCardProd" class="sr-laser-target sr-lux-card rounded-md px-3.5 py-2.5 flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-indigo-500/15 border border-indigo-400/45 text-indigo-300 flex items-center justify-center shrink-0">
                  <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                    <line x1="7" y1="7" x2="7.01" y2="7" />
                  </svg>
                </div>
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-slate-300 uppercase tracking-wider truncate">PRODUCT ITEM</div>
                  <div id="srRepKpiProdItem" class="font-mono font-black text-white text-[18px] leading-tight">0</div>
                  <div class="text-[9.5px] font-semibold text-indigo-300 truncate">Active SKUs</div>
                </div>
              </div>
            </div>

            <!-- Baris 2: 3 Panel Grafik Visual Dark Luxury -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
              <!-- CARD 5: FACTORY CONTRIBUTION + CONTRIBUTION BY CH / CHANNEL -->
              <div id="srRepFactoryPanel" class="sr-laser-target sr-lux-card lg:col-span-3 rounded-md px-3 py-2.5 flex flex-col justify-between">
                <div class="text-[10.5px] font-extrabold text-amber-200 uppercase tracking-wide">FACTORY &amp; CH CONTRIBUTION</div>
                <div id="srRepFactoryPieBox" class="flex items-center justify-center py-1">
                  <div class="flex items-center gap-2.5">
                    <span class="text-[10.5px] font-bold text-amber-400">PARTNER<br>0,0%</span>
                    <svg viewBox="0 0 42 42" class="w-[82px] h-[82px]">
                      <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#1E293B" stroke-width="5"></circle>
                      <text x="21" y="20" text-anchor="middle" font-size="6.4" font-weight="800" fill="#F8FAFC">0,00</text>
                      <text x="21" y="26" text-anchor="middle" font-size="3.4" font-weight="700" fill="#94A3B8">TOTAL BIO</text>
                    </svg>
                    <span class="text-[10.5px] font-bold text-sky-400">TSPM<br>0,0%</span>
                  </div>
                </div>
                <div class="flex items-center justify-center gap-3 text-[9.5px] font-bold text-slate-200 pb-1.5 border-b border-slate-700/80">
                  <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#3B82F6] inline-block"></span><span id="srRepLegendTspm">TSPM: 0,00 (0,0%)</span></span>
                  <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#F59E0B] inline-block"></span><span id="srRepLegendPartner">PARTNER: 0,00 (0,0%)</span></span>
                </div>
                <!-- Contribution by CH / Channel -->
                <div class="pt-1.5 flex flex-col gap-1">
                  <div class="text-[9px] font-extrabold text-slate-300 uppercase tracking-wider">CONTRIBUTION BY CH (CHANNEL)</div>
                  <div id="srRepChannelBarsBox" class="space-y-1 text-[10px]">
                    <div class="text-slate-400">-</div>
                  </div>
                </div>
              </div>

              <!-- CARD 6: VOLUME & SHARE BY BRAND + TOP 10 NAIK & TURUN -->
              <div id="srRepBrandPanel" class="sr-laser-target sr-lux-card lg:col-span-4 rounded-md px-3.5 py-2.5 flex flex-col justify-between">
                <div class="flex items-center justify-between mb-1.5">
                  <span class="text-[10.5px] font-extrabold text-amber-200 uppercase tracking-wide">VOLUME &amp; SHARE BY BRAND (BIO)</span>
                  <span class="text-[10px] text-slate-300 font-semibold">Bio / %</span>
                </div>
                <div id="srRepBrandChartBox" class="grid grid-cols-1 gap-y-1.5 text-[10.5px] my-auto">
                  <div class="text-slate-400 text-center py-2">Klik Inquiry untuk menampilkan grafik...</div>
                </div>
                <div class="mt-2 pt-1.5 border-t border-slate-700/80 grid grid-cols-1 gap-1 text-[9.5px]">
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="font-extrabold text-emerald-400 shrink-0">▲ TOP 10 NAIK:</span>
                    <span id="srRepRisingBrandText" class="font-mono font-bold text-emerald-300 truncate">-</span>
                  </div>
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="font-extrabold text-rose-400 shrink-0">▼ TOP 10 TURUN:</span>
                    <span id="srRepDecliningBrandText" class="font-mono font-bold text-rose-300 truncate">-</span>
                  </div>
                </div>
              </div>

              <!-- CARD 7: VOLUME TREND + YTD VS YTD LAST YEAR -->
              <div id="srRepTrendPanel" class="sr-laser-target sr-lux-card lg:col-span-5 rounded-md px-3.5 py-2.5 flex flex-col justify-between">
                <div class="flex flex-wrap items-center justify-between gap-1 mb-1">
                  <span id="srRepTrendPanelTitle" class="text-[10.5px] font-extrabold text-amber-200 uppercase tracking-wide truncate">DAILY VOLUME TREND (BIO)</span>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span id="srRepYtdBadge" class="px-2 py-0.5 rounded-xs bg-emerald-950/90 border border-emerald-400/50 text-emerald-300 font-mono font-extrabold text-[9.5px]">
                      YTD: 0,00 vs LY: 0,00
                    </span>
                    <span id="srRepTrendRangeLabel" class="text-[9.5px] font-mono font-semibold text-slate-300 hidden sm:inline">-</span>
                  </div>
                </div>
                <div id="srRepDailyChartBox" class="w-full h-[126px] flex items-center justify-center">
                  <span class="text-[10px] text-slate-400">Menunggu data Inquiry...</span>
                </div>
              </div>
            </div>
          </div>

          <!-- =============================================================== -->
          <!-- SLIDE 2: REGION & WAREHOUSE HIERARCHY FLOW (MODEL GAMBAR 3)     -->
          <!-- =============================================================== -->
          <div id="srRepSlide_2" class="hidden flex-col gap-2.5">
            <div id="srRepSlide2FlowCard" class="sr-laser-target sr-lux-card rounded-md p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch min-h-[215px]">
              <!-- Kiri & Tengah: Node Tree Graph (Total Bio -> Region -> Warehouse) -->
              <div class="lg:col-span-8 bg-[#070C16]/95 border border-slate-800 rounded-md p-2.5 flex flex-col justify-between overflow-hidden">
                <div class="flex items-center justify-between text-[10.5px] mb-1">
                  <span class="font-extrabold text-amber-300 uppercase tracking-wider">HIERARCHY FLOW: TOTAL BIO ➔ REGION ➔ WAREHOUSE</span>
                  <span id="srRepGeoFlowSub" class="font-mono font-bold text-slate-300">0 Region • 0 Warehouse</span>
                </div>
                <div id="srRepHierarchySvgBox" class="w-full h-[178px] flex items-center justify-center">
                  <span class="text-slate-400 text-[10.5px]">Klik Inquiry untuk melihat aliran Region &amp; Warehouse...</span>
                </div>
              </div>

              <!-- Kanan: Executive Insight Card -->
              <div id="srRepGeoInsightCard" class="lg:col-span-4 bg-gradient-to-b from-[#131D31] to-[#0B1220] border border-amber-400/35 rounded-md p-3 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between gap-1 pb-1.5 border-b border-slate-700/80">
                    <span class="text-[10.5px] font-extrabold text-amber-300 uppercase tracking-wide">REGIONAL &amp; WH INTELLIGENCE</span>
                    <span class="px-2 py-0.5 rounded-xs bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[9px] font-bold">Active</span>
                  </div>
                  <div class="mt-2 grid grid-cols-2 gap-2">
                    <div class="bg-slate-900/90 border border-slate-700/90 rounded-xs p-2">
                      <div class="text-[9px] text-slate-300 uppercase font-bold">TOP REGION</div>
                      <div id="srRepTopRegName" class="text-[13px] font-black text-white truncate mt-0.5">-</div>
                      <div id="srRepTopRegVal" class="font-mono text-[10px] text-sky-400 font-bold">0,00 Bio (0%)</div>
                    </div>
                    <div class="bg-slate-900/90 border border-slate-700/90 rounded-xs p-2">
                      <div class="text-[9px] text-slate-300 uppercase font-bold">TOP WAREHOUSE</div>
                      <div id="srRepTopWhName" class="text-[13px] font-black text-white truncate mt-0.5">-</div>
                      <div id="srRepTopWhVal" class="font-mono text-[10px] text-amber-300 font-bold">0,00 Bio (0%)</div>
                    </div>
                  </div>
                </div>
                <div id="srRepWhRankingMiniList" class="mt-2 space-y-1.5 text-[10px] max-h-[82px] overflow-y-auto pr-0.5"></div>
              </div>
            </div>
          </div>

          <!-- =============================================================== -->
          <!-- SLIDE 3: SPATIAL CONSTELLATION RADAR (MODEL GAMBAR 4)           -->
          <!-- =============================================================== -->
          <div id="srRepSlide_3" class="hidden flex-col gap-2.5">
            <div id="srRepSlide3RadarCard" class="sr-laser-target sr-lux-card rounded-md p-3 flex flex-col justify-between min-h-[215px] bg-[radial-gradient(circle_at_center,#13233D_0%,#080D18_75%)]">
              <div class="flex flex-wrap items-center justify-between gap-2 text-[10.5px] mb-1">
                <span class="font-extrabold text-amber-300 uppercase tracking-wider">SPATIAL CONSTELLATION: REGION &amp; WAREHOUSE NETWORK</span>
                <div class="flex items-center gap-3.5 text-[10px] font-bold">
                  <span class="flex items-center gap-1.5 text-amber-300"><span class="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span>Total Center</span>
                  <span class="flex items-center gap-1.5 text-sky-300"><span class="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block"></span>Region Orbit</span>
                  <span class="flex items-center gap-1.5 text-purple-300"><span class="w-2.5 h-2.5 rounded-full bg-purple-400 inline-block"></span>Warehouse Node</span>
                </div>
              </div>
              <div id="srRepConstellationSvgBox" class="w-full h-[180px] flex items-center justify-center">
                <span class="text-slate-400 text-[10.5px]">Klik Inquiry untuk memetakan konstelasi wilayah...</span>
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
  // RENDER SLIDE 2 (HIERARCHY FLOW) & SLIDE 3 (SPATIAL CONSTELLATION RADAR)
  // =========================================================================
  function renderGeoHierarchyAndConstellation(metrics) {
    const { sumBio, regionList, whList, regWhMap } = metrics;
    const baseTotal = sumBio || 1;

    const subLbl = document.getElementById('srRepGeoFlowSub');
    if (subLbl) {
      subLbl.textContent = `${regionList.length} Region • ${whList.length} Warehouse`;
    }

    const topReg = regionList[0] || { name: '-', bio: 0 };
    const topWh = whList[0] || { name: '-', bio: 0 };
    const regPct = sumBio > 0 ? (topReg.bio / baseTotal) * 100 : 0;
    const whPct = sumBio > 0 ? (topWh.bio / baseTotal) * 100 : 0;

    const topRegNameEl = document.getElementById('srRepTopRegName');
    const topRegValEl = document.getElementById('srRepTopRegVal');
    const topWhNameEl = document.getElementById('srRepTopWhName');
    const topWhValEl = document.getElementById('srRepTopWhVal');
    if (topRegNameEl) topRegNameEl.textContent = topReg.name;
    if (topRegValEl) topRegValEl.textContent = `${formatBioNumber(topReg.bio)} Bio (${formatPercent(regPct)})`;
    if (topWhNameEl) topWhNameEl.textContent = topWh.name;
    if (topWhValEl) topWhValEl.textContent = `${formatBioNumber(topWh.bio)} Bio (${formatPercent(whPct)})`;

    const miniList = document.getElementById('srRepWhRankingMiniList');
    if (miniList) {
      if (whList.length === 0) {
        miniList.innerHTML = `<div class="text-slate-400">Belum ada data warehouse</div>`;
      } else {
        miniList.innerHTML = whList.slice(0, 5).map((w, idx) => {
          const pct = sumBio > 0 ? (w.bio / baseTotal) * 100 : 0;
          return `
            <div class="flex items-center gap-2">
              <span class="w-5 font-mono text-amber-400 font-extrabold">#${idx + 1}</span>
              <span class="w-28 text-slate-100 font-bold truncate" title="${w.name}">${w.name}</span>
              <div class="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-sky-400 to-amber-400" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
              <span class="font-mono text-slate-200 font-bold">${formatBioNumber(w.bio)}</span>
            </div>
          `;
        }).join('');
      }
    }

    // SLIDE 2 SVG: Bezier Hierarchy Flow dengan Teks Besar & Garis Beranimasi
    const flowBox = document.getElementById('srRepHierarchySvgBox');
    if (flowBox) {
      if (regionList.length === 0) {
        flowBox.innerHTML = `<span class="text-slate-400 text-[10.5px]">Tidak ada data wilayah</span>`;
      } else {
        const topRegs = regionList.slice(0, 5);
        const topWhs = whList.slice(0, 6);
        const W = 600;
        const H = 178;
        const rootX = 64;
        const rootY = H / 2;
        const regX = 250;
        const whX = 468;

        const regCoords = topRegs.map((rg, i) => {
          const stepY = H / (topRegs.length + 1);
          return { ...rg, x: regX, y: stepY * (i + 1) };
        });

        const whCoords = topWhs.map((wh, i) => {
          const stepY = H / (topWhs.length + 1);
          return { ...wh, x: whX, y: stepY * (i + 1) };
        });

        const rootToRegCurves = regCoords.map(rc => {
          const c1x = rootX + 75;
          const c2x = rc.x - 75;
          return `<path d="M ${rootX + 40} ${rootY} C ${c1x} ${rootY}, ${c2x} ${rc.y}, ${rc.x - 54} ${rc.y}" fill="none" stroke="rgba(251, 191, 36, 0.55)" stroke-width="1.6" class="sr-flow-line" />`;
        }).join('');

        const regToWhCurves = whCoords.map(wc => {
          const parentReg = regCoords.find(rc => (regWhMap[rc.name] || new Set()).has(wc.name)) || regCoords[0];
          const c1x = parentReg.x + 65;
          const c2x = wc.x - 65;
          return `<path d="M ${parentReg.x + 54} ${parentReg.y} C ${c1x} ${parentReg.y}, ${c2x} ${wc.y}, ${wc.x - 68} ${wc.y}" fill="none" stroke="rgba(56, 189, 248, 0.5)" stroke-width="1.4" class="sr-flow-line" />`;
        }).join('');

        const regNodesSvg = regCoords.map(rc => {
          const pct = sumBio > 0 ? ((rc.bio / baseTotal) * 100).toFixed(0) : '0';
          return `
            <g transform="translate(${rc.x - 54}, ${rc.y - 13})">
              <rect width="108" height="26" rx="5" fill="#132238" stroke="#F59E0B" stroke-width="1.2" />
              <text x="9" y="11.5" font-size="9" font-weight="800" fill="#FDE68A">${rc.name.slice(0, 11)}</text>
              <text x="9" y="21.5" font-size="8.2" font-family="monospace" font-weight="700" fill="#93C5FD">${formatBioNumber(rc.bio)} (${pct}%)</text>
            </g>
          `;
        }).join('');

        const whNodesSvg = whCoords.map(wc => {
          const pct = sumBio > 0 ? ((wc.bio / baseTotal) * 100).toFixed(0) : '0';
          return `
            <g transform="translate(${wc.x - 68}, ${wc.y - 11})">
              <rect width="138" height="22" rx="4" fill="#0F172A" stroke="#38BDF8" stroke-width="1" />
              <text x="8" y="14" font-size="8.5" font-weight="700" fill="#F1F5F9">${wc.name.slice(0, 14)} • ${pct}%</text>
            </g>
          `;
        }).join('');

        flowBox.innerHTML = `
          <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
            ${rootToRegCurves}
            ${regToWhCurves}
            <g transform="translate(${rootX}, ${rootY})">
              <circle r="40" fill="rgba(245, 158, 11, 0.16)" stroke="#F59E0B" stroke-width="1.6" stroke-dasharray="5 3" class="sr-core-pulse" />
              <circle r="31" fill="#0F172A" stroke="#FBBF24" stroke-width="1.4" />
              <text y="-2" text-anchor="middle" font-size="8.8" font-family="monospace" font-weight="800" fill="#FDE68A">${formatBioNumber(sumBio)}</text>
              <text y="10" text-anchor="middle" font-size="6.8" font-weight="700" fill="#CBD5E1">TOTAL BIO</text>
            </g>
            ${regNodesSvg}
            ${whNodesSvg}
          </svg>
        `;
      }
    }

    // SLIDE 3 SVG: Spatial Constellation Radar dengan Teks Besar & Radar Sweep
    const constBox = document.getElementById('srRepConstellationSvgBox');
    if (constBox) {
      if (regionList.length === 0) {
        constBox.innerHTML = `<span class="text-slate-400 text-[10.5px]">Tidak ada data konstelasi</span>`;
      } else {
        const W = 820;
        const H = 180;
        const cx = W / 2;
        const cy = H / 2;
        const regs = regionList.slice(0, 6);
        const whs = whList.slice(0, 10);

        const regNodes = regs.map((rg, i) => {
          const angle = (i / regs.length) * Math.PI * 2 - Math.PI / 2;
          const rx = cx + Math.cos(angle) * 165;
          const ry = cy + Math.sin(angle) * 52;
          return { ...rg, x: rx, y: ry };
        });

        const whNodes = whs.map((wh, i) => {
          const angle = (i / whs.length) * Math.PI * 2 - Math.PI / 3;
          const wx = cx + Math.cos(angle) * 320;
          const wy = cy + Math.sin(angle) * 68;
          return { ...wh, x: wx, y: wy };
        });

        const linesSvg = [
          ...regNodes.map(rn => `<line x1="${cx}" y1="${cy}" x2="${rn.x.toFixed(1)}" y2="${rn.y.toFixed(1)}" stroke="rgba(251, 191, 36, 0.55)" stroke-width="1.5" class="sr-flow-line" />`),
          ...whNodes.map(wn => {
            const parent = regNodes.find(rn => (regWhMap[rn.name] || new Set()).has(wn.name)) || regNodes[0];
            return `<line x1="${parent.x.toFixed(1)}" y1="${parent.y.toFixed(1)}" x2="${wn.x.toFixed(1)}" y2="${wn.y.toFixed(1)}" stroke="rgba(168, 85, 247, 0.45)" stroke-width="1.1" />`;
          })
        ].join('');

        const regCircles = regNodes.map(rn => {
          const pct = sumBio > 0 ? ((rn.bio / baseTotal) * 100).toFixed(1) : '0';
          return `
            <g transform="translate(${rn.x.toFixed(1)}, ${rn.y.toFixed(1)})">
              <circle r="15" fill="rgba(56, 189, 248, 0.24)" stroke="#38BDF8" stroke-width="1.5" />
              <circle r="7" fill="#0284C7" />
              <text x="18" y="-1" font-size="9" font-weight="800" fill="#F0F9FF">${rn.name}</text>
              <text x="18" y="9" font-size="8.2" font-family="monospace" font-weight="700" fill="#7DD3FC">${formatBioNumber(rn.bio)} (${pct}%)</text>
            </g>
          `;
        }).join('');

        const whCircles = whNodes.map(wn => {
          const pct = sumBio > 0 ? ((wn.bio / baseTotal) * 100).toFixed(1) : '0';
          return `
            <g transform="translate(${wn.x.toFixed(1)}, ${wn.y.toFixed(1)})">
              <circle r="9" fill="rgba(192, 132, 252, 0.25)" stroke="#C084FC" stroke-width="1.2" />
              <circle r="4" fill="#E879F9" />
              <text x="12" y="3.5" font-size="8.5" font-weight="700" fill="#E2E8F0">${wn.name.slice(0, 14)} (${pct}%)</text>
            </g>
          `;
        }).join('');

        constBox.innerHTML = `
          <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
            <defs>
              <radialGradient id="srRadarSweepGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="rgba(56, 189, 248, 0.22)" />
                <stop offset="100%" stop-color="rgba(56, 189, 248, 0)" />
              </radialGradient>
            </defs>
            <ellipse cx="${cx}" cy="${cy}" rx="165" ry="52" fill="none" stroke="rgba(148,163,184,0.22)" stroke-dasharray="4 4" />
            <ellipse cx="${cx}" cy="${cy}" rx="320" ry="68" fill="none" stroke="rgba(148,163,184,0.16)" stroke-dasharray="4 4" />
            <g class="sr-radar-sweep" style="transform-origin:${cx}px ${cy}px;">
              <path d="M ${cx} ${cy} L ${cx + 280} ${cy - 45} A 285 65 0 0 1 ${cx + 280} ${cy + 45} Z" fill="url(#srRadarSweepGrad)" />
            </g>
            ${linesSvg}
            ${whCircles}
            ${regCircles}
            <g transform="translate(${cx}, ${cy})">
              <circle r="28" fill="rgba(245, 158, 11, 0.25)" stroke="#FBBF24" stroke-width="1.8" class="sr-core-pulse" />
              <circle r="20" fill="#0F172A" stroke="#F59E0B" stroke-width="1.4" />
              <text y="-1" text-anchor="middle" font-size="8.2" font-family="monospace" font-weight="800" fill="#FDE68A">${formatBioNumber(sumBio)}</text>
              <text y="9" text-anchor="middle" font-size="6.2" font-weight="700" fill="#CBD5E1">BIO</text>
            </g>
          </svg>
        `;
      }
    }
  }

  // =========================================================================
  // RENDER GRAFIK DASHBOARD UTAMA
  // =========================================================================
  function renderUnifiedAnalyticsCharts(metrics) {
    const {
      sumBio, sumTspm, sumPartner,
      sumEsse, sumJuara, sumOtherTspm,
      sumWin, sumClimax, sumOtherPartner,
      dailyBioMap, dateFrom, dateTo, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
      topRisingBrand, topDecliningBrand, familyGrowthMap, chList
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
    const decliningInline = document.getElementById('srRepDecliningInlineBadge');
    const risingFooterTxt = document.getElementById('srRepRisingBrandText');
    const decliningFooterTxt = document.getElementById('srRepDecliningBrandText');

    if (topRisingBrand) {
      const upStr = topRisingBrand.isSingleDay
        ? `#${topRisingBrand.rank} ${topRisingBrand.brand} (${formatBioNumber(topRisingBrand.total)} Bio)`
        : `#${topRisingBrand.rank} ${topRisingBrand.brand} (+${formatBioNumber(topRisingBrand.delta)} / +${Math.min(999, topRisingBrand.growthPct).toFixed(0)}%)`;
      if (risingInline) risingInline.textContent = `▲ Top 10 Naik: ${upStr}`;
      if (risingFooterTxt) risingFooterTxt.textContent = upStr;
    } else {
      if (risingInline) risingInline.textContent = '▲ Top 10 Naik: -';
      if (risingFooterTxt) risingFooterTxt.textContent = '-';
    }

    if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
      const downStr = `#${topDecliningBrand.rank} ${topDecliningBrand.brand} (${formatBioNumber(topDecliningBrand.delta)} / -${Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(0)}%)`;
      if (decliningInline) decliningInline.textContent = `▼ Top 10 Turun: ${downStr}`;
      if (decliningFooterTxt) decliningFooterTxt.textContent = downStr;
    } else {
      if (decliningInline) decliningInline.textContent = '▼ Top 10 Turun: -';
      if (decliningFooterTxt) decliningFooterTxt.textContent = '-';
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
          ? 'px-2 py-0.5 rounded-xs bg-emerald-950/90 border border-emerald-400/50 text-emerald-300 font-mono font-extrabold text-[9.5px]'
          : 'px-2 py-0.5 rounded-xs bg-rose-950/90 border border-rose-400/50 text-rose-300 font-mono font-extrabold text-[9.5px]';
        ytdBadge.textContent = `YTD ${curYr}: ${formatBioNumber(curVal)} vs ${prvYr}: ${formatBioNumber(prvVal)} (${pctStr})`;
      } else {
        ytdBadge.className = 'px-2 py-0.5 rounded-xs bg-emerald-950/90 border border-emerald-400/50 text-emerald-300 font-mono font-extrabold text-[9.5px]';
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
        <div class="flex items-center justify-center gap-2.5 w-full">
          <div class="text-right leading-tight shrink-0">
            <div class="text-[8.5px] font-bold text-slate-300 uppercase">PARTNER</div>
            <div class="font-mono font-extrabold text-[11px] text-amber-400">${formatPercent(pctPartner)}</div>
          </div>

          <svg viewBox="0 0 42 42" class="w-[82px] h-[82px] shrink-0">
            <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#1E293B" stroke-width="5.2"></circle>
            ${factoryTotal > 0 ? `
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#F59E0B" stroke-width="5.2"
                stroke-dasharray="${partnerDash.toFixed(2)} ${(100 - partnerDash).toFixed(2)}"
                stroke-dashoffset="${(25 - tspmDash).toFixed(2)}"></circle>
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#3B82F6" stroke-width="5.2"
                stroke-dasharray="${tspmDash.toFixed(2)} ${(100 - tspmDash).toFixed(2)}"
                stroke-dashoffset="25"></circle>
            ` : ''}
            <text x="21" y="20.2" text-anchor="middle" font-size="6.2" font-family="monospace" font-weight="800" fill="#F8FAFC">${formatBioNumber(sumBio)}</text>
            <text x="21" y="26" text-anchor="middle" font-size="3.3" font-weight="700" fill="#94A3B8">TOTAL BIO</text>
          </svg>

          <div class="text-left leading-tight shrink-0">
            <div class="text-[8.5px] font-bold text-slate-300 uppercase">TSPM</div>
            <div class="font-mono font-extrabold text-[11px] text-sky-400">${formatPercent(pctTspm)}</div>
          </div>
        </div>
      `;
    }

    // 1B. CONTRIBUTION BY CH / CHANNEL
    const chBox = document.getElementById('srRepChannelBarsBox');
    if (chBox) {
      if (!Array.isArray(chList) || chList.length === 0) {
        chBox.innerHTML = `<div class="text-slate-400">-</div>`;
      } else {
        const chColors = ['bg-sky-400', 'bg-amber-400', 'bg-emerald-400', 'bg-purple-400'];
        chBox.innerHTML = chList.slice(0, 4).map((c, idx) => {
          const pct = sumBio > 0 ? (c.bio / sumBio) * 100 : 0;
          const barC = chColors[idx % chColors.length];
          return `
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-16 font-bold text-slate-200 truncate shrink-0" title="${c.name}">${c.name}</span>
              <div class="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full ${barC} rounded-full transition-all duration-300" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
              <span class="font-mono font-bold text-white shrink-0">${formatBioNumber(c.bio)}</span>
              <span class="w-9 text-right font-mono text-slate-300 shrink-0">(${pct.toFixed(0)}%)</span>
            </div>
          `;
        }).join('');
      }
    }

    // 2. VOLUME & SHARE BY BRAND (TEKS LEBIH BESAR & JELAS)
    const brandBox = document.getElementById('srRepBrandChartBox');
    if (brandBox) {
      const famG = familyGrowthMap || {};
      const items = [
        { name: 'ESSE', group: 'TSPM', val: sumEsse, barColor: 'bg-gradient-to-r from-blue-600 to-sky-400', badgeCls: 'bg-blue-950/90 text-sky-300 border-sky-500/40' },
        { name: 'WIN', group: 'PARTNER', val: sumWin, barColor: 'bg-gradient-to-r from-amber-600 to-amber-400', badgeCls: 'bg-amber-950/90 text-amber-300 border-amber-500/40' },
        { name: 'CLIMAX', group: 'PARTNER', val: sumClimax, barColor: 'bg-gradient-to-r from-amber-600 to-amber-400', badgeCls: 'bg-amber-950/90 text-amber-300 border-amber-500/40' },
        { name: 'JUARA', group: 'TSPM', val: sumJuara, barColor: 'bg-gradient-to-r from-blue-600 to-sky-400', badgeCls: 'bg-blue-950/90 text-sky-300 border-blue-500/40' },
        { name: 'OTHER TSPM', group: 'TSPM', val: sumOtherTspm, barColor: 'bg-gradient-to-r from-blue-600 to-sky-400', badgeCls: 'bg-blue-950/90 text-sky-300 border-blue-500/40' },
        { name: 'OTHER PARTNER', group: 'PARTNER', val: sumOtherPartner, barColor: 'bg-gradient-to-r from-orange-600 to-amber-400', badgeCls: 'bg-amber-950/90 text-amber-300 border-amber-500/40' }
      ];
      const baseTotal = sumBio || 1;
      brandBox.innerHTML = items.map(it => {
        const pct = sumBio > 0 ? (it.val / baseTotal) * 100 : 0;
        const pctText = pct > 0 && pct < 1 ? '(<1%)' : `(${Math.round(pct)}%)`;
        const gInfo = famG[it.name];
        let dirTag = '';
        if (gInfo && sortedDates.length >= 2) {
          if (gInfo.delta > 0) {
            dirTag = `<span class="text-[9px] font-extrabold text-emerald-400 shrink-0">▲</span>`;
          } else if (gInfo.delta < 0) {
            dirTag = `<span class="text-[9px] font-extrabold text-rose-400 shrink-0">▼</span>`;
          }
        }
        return `
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-[148px] flex items-center gap-1.5 shrink-0 min-w-0">
              <span class="font-extrabold text-slate-100 truncate text-[10.5px]" title="${it.name}">${it.name}</span>
              <span class="px-1.5 py-0 text-[8.5px] font-extrabold border rounded-xs leading-tight shrink-0 ${it.badgeCls}">${it.group}</span>
              ${dirTag}
            </div>
            <div class="flex-1 h-2.5 bg-slate-800/90 rounded-full overflow-hidden">
              <div class="h-full ${it.barColor} rounded-full transition-all duration-300" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="w-14 text-right font-mono font-extrabold text-white text-[10.5px] shrink-0">${formatBioNumber(it.val)}</span>
            <span class="w-9 text-right font-mono text-slate-300 text-[9.5px] shrink-0">${pctText}</span>
          </div>
        `;
      }).join('');
    }

    // 3. GRAFIK TREN DINAMIS DENGAN AREA GRADASI CAHAYA & TEKS LEBIH BESAR
    const dailyBox = document.getElementById('srRepDailyChartBox');
    const trendLbl = document.getElementById('srRepTrendRangeLabel');
    const buckets = trendData.buckets;

    if (dailyBox) {
      if (buckets.length === 0) {
        if (trendLbl) trendLbl.textContent = '-';
        dailyBox.innerHTML = `<span class="text-[10px] text-slate-400">Tidak ada data tren</span>`;
      } else {
        const unitTag = { DAY: 'Harian', WEEK: 'Mingguan', MONTH: 'Bulanan', QUARTER: 'Kuartalan' }[trendData.mode] || '';
        if (trendLbl) trendLbl.textContent = `${buckets.length} ${unitTag}`;

        const n = buckets.length;
        const rawMax = Math.max(...buckets.map(b => b.val || 0), 1);
        const stepUnit = rawMax <= 10 ? 2 : (rawMax <= 50 ? 10 : (rawMax <= 200 ? 50 : (rawMax <= 1000 ? 250 : 1000)));
        const yMax = Math.ceil(rawMax / stepUnit) * stepUnit;
        const yTicks = [0, Math.round(yMax / 2), yMax];

        const svgW = Math.max(360, n * 42);
        const svgH = 122;
        const padLeft = 32;
        const padRight = 14;
        const padTop = 20;
        const padBottom = 20;
        const chartW = svgW - padLeft - padRight;
        const chartH = svgH - padTop - padBottom;
        const slotW = chartW / n;
        const barW = Math.min(24, Math.max(7, slotW * 0.48));
        const labelStep = n <= 16 ? 1 : (n <= 26 ? 2 : 3);
        const baseY = padTop + chartH;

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
            <line x1="${padLeft}" y1="${gy.toFixed(1)}" x2="${svgW - padRight}" y2="${gy.toFixed(1)}" stroke="rgba(148,163,184,0.16)" stroke-width="0.9" />
            <text x="${padLeft - 5}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-size="8.2" font-family="monospace" font-weight="700" fill="#94A3B8">${tVal}</text>
          `;
        }).join('');

        const barsSvg = points.map(p => `
          <rect x="${(p.cx - barW / 2).toFixed(1)}" y="${p.cy.toFixed(1)}" width="${barW.toFixed(1)}" height="${p.barH.toFixed(1)}"
            rx="2" fill="rgba(59, 130, 246, 0.24)" stroke="rgba(96, 165, 250, 0.4)" stroke-width="0.7">
            <title>${p.fullLabel}: ${p.shortBio} Bio</title>
          </rect>
        `).join('');

        let smoothPath = '';
        let areaPath = '';
        if (points.length > 1) {
          smoothPath = `M ${points[0].cx.toFixed(1)} ${points[0].cy.toFixed(1)}`;
          for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const midX = ((p0.cx + p1.cx) / 2).toFixed(1);
            smoothPath += ` C ${midX} ${p0.cy.toFixed(1)}, ${midX} ${p1.cy.toFixed(1)}, ${p1.cx.toFixed(1)} ${p1.cy.toFixed(1)}`;
          }
          areaPath = `${smoothPath} L ${points[points.length - 1].cx.toFixed(1)} ${baseY} L ${points[0].cx.toFixed(1)} ${baseY} Z`;
        }

        const areaSvg = areaPath
          ? `<path d="${areaPath}" fill="url(#srLuxTrendAreaGrad)" />`
          : '';

        const lineSvg = smoothPath
          ? `<path d="${smoothPath}" fill="none" stroke="#60A5FA" stroke-width="2.2" stroke-linecap="round" />`
          : '';

        const dotsSvg = points.map(p => `
          <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="2.8" fill="#93C5FD" stroke="#0F172A" stroke-width="1.1">
            <title>${p.fullLabel}: ${p.shortBio} Bio</title>
          </circle>
        `).join('');

        const valueLabelsSvg = points.map(p => {
          if (n > 22 && p.idx % 2 !== 0 && p.idx !== n - 1) return '';
          const labelY = Math.max(10, p.cy - 6);
          return `<text x="${p.cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="8.2" font-family="monospace" font-weight="800" fill="#F8FAFC">${p.shortBio}</text>`;
        }).join('');

        const periodLabelsSvg = points.map(p => {
          const showLbl = (p.idx % labelStep === 0) || (p.idx === n - 1);
          if (!showLbl) return '';
          return `<text x="${p.cx.toFixed(1)}" y="${svgH - 4}" text-anchor="middle" font-size="8.5" font-family="monospace" font-weight="700" fill="#CBD5E1">${p.shortLabel}</text>`;
        }).join('');

        dailyBox.innerHTML = `
          <svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none" class="w-full h-full overflow-visible">
            <defs>
              <linearGradient id="srLuxTrendAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="rgba(245, 158, 11, 0.38)" />
                <stop offset="55%" stop-color="rgba(59, 130, 246, 0.2)" />
                <stop offset="100%" stop-color="rgba(15, 23, 42, 0)" />
              </linearGradient>
            </defs>
            ${gridSvg}
            ${areaSvg}
            ${barsSvg}
            ${lineSvg}
            ${dotsSvg}
            ${valueLabelsSvg}
            ${periodLabelsSvg}
          </svg>
        `;
      }
    }

    renderGeoHierarchyAndConstellation(metrics);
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
            }).filter(Boolean).sort();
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

  async function resolveLatestAvailableDataDate() {
    if (srState.latestDataDateIso) return srState.latestDataDateIso;
    const months = await loadManifestIfNeeded();
    if (!Array.isArray(months) || months.length === 0) {
      srState.latestDataDateIso = getTodayIsoString();
      return srState.latestDataDateIso;
    }

    const latestMonthKey = months[months.length - 1];
    const rows = await fetchSingleMonthJson(latestMonthKey);
    let maxIso = '';
    for (let i = 0; i < rows.length; i++) {
      const dIso = toIsoDateComparable(rows[i]);
      if (dIso && dIso > maxIso) {
        maxIso = dIso;
      }
    }

    srState.latestDataDateIso = maxIso || `${latestMonthKey}-01`;
    return srState.latestDataDateIso;
  }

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

    window.switchDashboardSlide(1, false);
    window.setBioSalesDashboardVisible(false);

    Object.keys(srState.multiFilters).forEach(k => {
      srState.multiFilters[k].clear();
      updateSrMultiButtonLabel(k);
    });

    const defaultDateStr = srState.latestDataDateIso || getTodayIsoString();
    const df = document.getElementById('srRepFilterDateFrom');
    const dt = document.getElementById('srRepFilterDateTo');
    if (df) {
      df.value = defaultDateStr;
      if (srState.latestDataDateIso) df.max = srState.latestDataDateIso;
    }
    if (dt) {
      dt.value = defaultDateStr;
      if (srState.latestDataDateIso) dt.max = srState.latestDataDateIso;
    }
    syncDynamicBatchSizeByDateRange(defaultDateStr, defaultDateStr);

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

    const curYr = defaultDateStr.slice(0, 4);
    renderUnifiedAnalyticsCharts({
      sumBio: 0, sumTspm: 0, sumPartner: 0,
      sumEsse: 0, sumJuara: 0, sumOtherTspm: 0,
      sumWin: 0, sumClimax: 0, sumOtherPartner: 0,
      dailyBioMap: {}, dateFrom: defaultDateStr, dateTo: defaultDateStr,
      ytdBio: 0, ytdLastYearBio: 0, ytdYear: curYr, ytdPrevYear: String(Number(curYr) - 1),
      topRisingBrand: null, topDecliningBrand: null, familyGrowthMap: {},
      chList: [], regionList: [], whList: [], regWhMap: {}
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
    prewarmSpeechEngine();
    window.stopSalesVoiceAnalysis();

    const fallbackDate = srState.latestDataDateIso || getTodayIsoString();
    const dateFrom = (document.getElementById('srRepFilterDateFrom')?.value || fallbackDate).trim();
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
      const chBioMap = {};
      const regBioMap = {};
      const whBioMap = {};
      const regWhMap = {};

      srState.filteredRecords = recordsPool.filter(r => {
        if (!matchesAttributeFilters(r, filterCtx)) return false;

        const rowIsoDate = toIsoDateComparable(r);
        if (dateFrom && rowIsoDate && rowIsoDate < dateFrom) return false;
        if (dateTo && rowIsoDate && rowIsoDate > dateTo) return false;

        const rFactory = String(r['FACTORY'] || '').trim();
        const rBrand = String(r['Brand'] || '').trim();
        const rFam = String(r['FAM'] || '').trim();
        const rCh = String(r['CH'] || '').trim();
        const rReg = String(r['Region'] || '').trim();
        const rWh = String(r['Ws. Name'] || '').trim();

        const qty = Number(r['Sales Qty.']) || 0;
        const amt = Number(r['Sales Price']) || 0;
        const bio = Number(r['Bio']) || 0;

        sumBio += bio;
        sumPack += qty;
        sumAmt += amt;

        if (rCh && rCh !== '-') chBioMap[rCh] = (chBioMap[rCh] || 0) + bio;
        if (rReg && rReg !== '-') {
          regBioMap[rReg] = (regBioMap[rReg] || 0) + bio;
          if (!regWhMap[rReg]) regWhMap[rReg] = new Set();
          if (rWh && rWh !== '-') regWhMap[rReg].add(rWh);
        }
        if (rWh && rWh !== '-') whBioMap[rWh] = (whBioMap[rWh] || 0) + bio;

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

      const chList = Object.keys(chBioMap).map(k => ({ name: k, bio: chBioMap[k] })).sort((a, b) => b.bio - a.bio);
      const regionList = Object.keys(regBioMap).map(k => ({ name: k, bio: regBioMap[k] })).sort((a, b) => b.bio - a.bio);
      const whList = Object.keys(whBioMap).map(k => ({ name: k, bio: whBioMap[k] })).sort((a, b) => b.bio - a.bio);

      const sortedDates = Object.keys(dailyBioMap).sort();
      const { topRisingBrand, topDecliningBrand, familyGrowthMap } = computeTop10BrandTrends(brandDailyMap, sortedDates);

      const ytdYear = dateTo.slice(0, 4);
      const ytdPrevYear = String(Number(ytdYear) - 1);
      const ytdStartIso = `${ytdYear}-01-01`;
      const lyStartIso = `${ytdPrevYear}-01-01`;
      const lyEndIso = `${ytdPrevYear}${dateTo.slice(4)}`;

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
      document.getElementById('srRepKpiPack').textContent = Math.round(sumPack).toLocaleString('id-ID');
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
        topRisingBrand, topDecliningBrand, familyGrowthMap,
        chList, regionList, whList, regWhMap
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
    a.download = `Salesman_Detail_${srState.latestDataDateIso || getTodayIsoString()}.csv`;
    a.click();
  };

  window.__mountSalesmanDetailViewImpl = async function () {
    injectSalesReportSection();
    prewarmSpeechEngine();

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

    const latestDateIso = await resolveLatestAvailableDataDate();
    window.resetSalesDetailViewState();

    await fetchMonthlyRecordsForRange(latestDateIso, latestDateIso, false);
  };

  window.openSalesmanSalesDetailView = window.__mountSalesmanDetailViewImpl;
})();
