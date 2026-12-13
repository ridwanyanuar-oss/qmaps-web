// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SALESMAN DETAIL VIEW (3D/4D HOLOGRAM + AI VOICE)
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;

  const ROW_HEIGHT_PX = 24;

  const srState = {
    monthCache: {},          // Cache per 'YYYY-MM'
    ytdResultCache: {},      // Cache hasil perhitungan YTD
    manifestMonths: null,    // Daftar bulan dari data/sales_manifest.json
    latestDataDateIso: null, // Tanggal transaksi terakhir dari data (YYYY-MM-DD)
    filteredRecords: [],
    loadedCount: 0,
    pageSize: 10000,
    hasQueried: false,
    lastMetrics: null,
    isSpeakingAnalysis: false,
    isPausedAnalysis: false,
    voiceSessionToken: 0,
    voiceRafId: null,
    manualSlideOverride: false,
    isDashboardShown: false, // Default HIDE (header polos) sampai user klik Show
    activeSlide: 1,          // 1: Overview & CH | 2: By Warehouse | 3: By Region | 4: By Brand All
    vScrollRaf: null,
    lastVRange: { start: -1, end: -1, total: -1 },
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
  // CSS 3D/4D HOLOGRAM PROJECTION STAGE (RINGAN, GPU-ACCELERATED)
  // =========================================================================
  function injectHighlightStyles() {
    if (document.getElementById('srRepHighlightStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'srRepHighlightStyles';
    styleEl.textContent = `
      /* Backdrop Ruang Proyeksi Hologram */
      #srRepHoloBackdrop {
        position: fixed;
        inset: 0;
        z-index: 9980;
        background:
          radial-gradient(ellipse at 50% 88%, rgba(34, 211, 238, 0.28) 0%, rgba(14, 116, 144, 0.18) 28%, rgba(6, 14, 28, 0.88) 70%, rgba(2, 6, 17, 0.94) 100%);
        backdrop-filter: blur(7px);
        -webkit-backdrop-filter: blur(7px);
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 10px 16px 8px 16px;
        perspective: 1500px;
      }
      #srRepHoloBackdrop.is-open {
        display: flex;
        animation: srHoloFadeIn 0.25s ease-out forwards;
      }
      @keyframes srHoloFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      /* Kerangka Proyeksi Hologram 3D/4D Mengambang */
      #srRepHoloStage {
        width: 100%;
        max-width: 1300px;
        max-height: calc(100dvh - 68px);
        display: flex;
        flex-direction: column;
        border-radius: 18px;
        background: linear-gradient(180deg, rgba(16, 42, 67, 0.72) 0%, rgba(11, 31, 52, 0.66) 52%, rgba(14, 48, 74, 0.76) 100%);
        border: 1.5px solid rgba(103, 232, 249, 0.55);
        box-shadow:
          0 0 45px rgba(34, 211, 238, 0.25),
          0 20px 50px rgba(0, 0, 0, 0.65),
          inset 0 0 28px rgba(56, 189, 248, 0.16);
        transform-style: preserve-3d;
        animation: srHoloStagePop 0.34s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        position: relative;
        overflow: hidden;
      }
      @keyframes srHoloStagePop {
        0% { opacity: 0; transform: translateY(22px) rotateX(5deg) scale(0.95); }
        100% { opacity: 1; transform: translateY(0) rotateX(0deg) scale(1); }
      }

      /* Berkas Sinar Proyeksi Vertikal & Scanline Hologram */
      #srRepHoloStage::before {
        content: "";
        position: absolute;
        inset: 0;
        pointer-events: none;
        background:
          radial-gradient(ellipse at 50% 100%, rgba(103, 232, 249, 0.28) 0%, rgba(56, 189, 248, 0.06) 55%, transparent 80%),
          repeating-linear-gradient(0deg, rgba(125, 211, 252, 0.04) 0px, rgba(125, 211, 252, 0.04) 1px, transparent 1px, transparent 4px);
        z-index: 0;
      }

      /* Kartu Kaca Hologram Transparan Bercahaya Cyan */
      .sr-holo-glass {
        position: relative;
        z-index: 1;
        background: linear-gradient(155deg, rgba(22, 58, 86, 0.68) 0%, rgba(12, 34, 56, 0.76) 100%);
        border: 1px solid rgba(103, 232, 249, 0.45);
        box-shadow:
          0 8px 24px rgba(2, 12, 27, 0.42),
          inset 0 1px 0 rgba(186, 230, 253, 0.35),
          inset 0 0 14px rgba(34, 211, 238, 0.08);
      }

      /* Piringan Emitter Proyektor Hologram 3D di Bawah */
      #srRepHoloEmitterDock {
        position: relative;
        width: 340px;
        height: 46px;
        margin-top: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        flex-shrink: 0;
      }
      @keyframes srEmitterPulse {
        0%, 100% { opacity: 0.72; transform: scale(0.98); }
        50% { opacity: 1; transform: scale(1.03); }
      }
      .sr-emitter-beam {
        animation: srEmitterPulse 2.4s ease-in-out infinite;
        transform-origin: center;
      }

      .sr-laser-target {
        transition: box-shadow 0.16s ease-out, border-color 0.16s ease-out, transform 0.16s ease-out;
      }
      .sr-laser-active {
        z-index: 25 !important;
        border-color: #FB7185 !important;
        box-shadow: 0 0 0 2px rgba(251, 113, 133, 0.95), 0 0 24px rgba(244, 63, 94, 0.48), inset 0 0 14px rgba(251, 113, 133, 0.2) !important;
        transform: translateY(-2px);
      }

      @keyframes srSlideHoloEnter {
        from { opacity: 0; transform: translateX(14px) scale(0.99); }
        to { opacity: 1; transform: translateX(0) scale(1); }
      }
      .sr-slide-anim {
        animation: srSlideHoloEnter 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }

      @keyframes srDashFlow {
        to { stroke-dashoffset: -24; }
      }
      .sr-flow-line {
        stroke-dasharray: 6 6;
        animation: srDashFlow 1.6s linear infinite;
      }
      @keyframes srOrbitSpin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .sr-radar-sweep {
        animation: srOrbitSpin 16s linear infinite;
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
  // EFEK SUARA "WOOSH" TIAP PERGESERAN SLIDE & "wakeup.mp3" SAAT SELESAI
  // =========================================================================
  let sharedAudioCtx = null;
  function getSharedAudioContext() {
    if (!sharedAudioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  function playSlideWooshSfx() {
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = 0.24;

      const sampleRate = ctx.sampleRate;
      const frameCount = Math.floor(sampleRate * dur);
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / frameCount) * Math.PI);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.2, now);
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(1450, now + dur * 0.65);
      filter.frequency.exponentialRampToValueAtTime(420, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + dur * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start(now);
      noise.stop(now + dur + 0.02);
    } catch (_) {}
  }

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
      const ctx = getSharedAudioContext();
      if (!ctx) return;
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
  // SLIDE SWITCHER (4 SLIDE + WOOSH SFX) & FLOATING HOLOGRAM SHOW/HIDE
  // =========================================================================
  window.switchDashboardSlide = function (slideNum, isUserClick = false, withWoosh = true) {
    const targetSlide = Number(slideNum) || 1;
    const changed = srState.activeSlide !== targetSlide;
    if (isUserClick) {
      srState.manualSlideOverride = true;
    }
    srState.activeSlide = targetSlide;

    if (changed && withWoosh && srState.isDashboardShown) {
      playSlideWooshSfx();
    }

    for (let num = 1; num <= 4; num++) {
      const panel = document.getElementById(`srRepSlide_${num}`);
      const tabBtn = document.getElementById(`srRepSlideTab_${num}`);
      const isMatch = num === targetSlide;
      if (panel) {
        panel.classList.toggle('hidden', !isMatch);
        panel.classList.toggle('flex', isMatch);
        if (isMatch && changed) {
          panel.classList.remove('sr-slide-anim');
          void panel.offsetWidth;
          panel.classList.add('sr-slide-anim');
        }
      }
      if (tabBtn) {
        tabBtn.className = isMatch
          ? 'px-3 py-1 rounded-full bg-cyan-400/25 text-cyan-200 border border-cyan-300 font-extrabold text-[10.5px] cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.35)]'
          : 'px-3 py-1 rounded-full bg-slate-900/65 hover:bg-cyan-950/70 text-slate-300 hover:text-cyan-200 border border-cyan-500/30 font-bold text-[10.5px] cursor-pointer transition-colors';
      }
    }
  };

  window.setBioSalesDashboardVisible = function (show, autoPlayVoice = false) {
    const nextState = Boolean(show);
    srState.isDashboardShown = nextState;

    const backdrop = document.getElementById('srRepHoloBackdrop');
    if (backdrop) {
      if (nextState) {
        backdrop.classList.add('is-open');
        playSlideWooshSfx();
        if (autoPlayVoice && srState.hasQueried && srState.lastMetrics && srState.lastMetrics.totalRows > 0) {
          window.startOrResumeSalesVoiceAnalysis(true);
        }
      } else {
        backdrop.classList.remove('is-open');
        window.stopSalesVoiceAnalysis(false);
      }
    }
  };

  window.toggleBioSalesDashboard = function () {
    window.setBioSalesDashboardVisible(!srState.isDashboardShown, true);
  };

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
  // HELPER PERIODE (DAY/WEEK/MONTH/QUARTER) & TOP 10 / ALL BRAND TREND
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

  function computeEntityTrends(entityDailyMap, entityMetaMap, sortedDates) {
    const names = Object.keys(entityDailyMap || {});
    if (names.length === 0) return [];

    const isSingleDay = !sortedDates || sortedDates.length < 2;
    const midIdx = isSingleDay ? 0 : Math.floor(sortedDates.length / 2);
    const firstDates = isSingleDay ? new Set() : new Set(sortedDates.slice(0, midIdx));
    const secondDates = isSingleDay ? new Set(sortedDates) : new Set(sortedDates.slice(midIdx));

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
        isSingleDay
      };
    }).filter(x => x.bio > 0 || x.pack > 0).sort((a, b) => b.bio - a.bio);
  }

  function computeTop10BrandTrends(allBrandList, sortedDates) {
    if (!Array.isArray(allBrandList) || allBrandList.length === 0) {
      return { topRisingBrand: null, topDecliningBrand: null, familyGrowthMap: {}, isSingleDay: true };
    }

    const isSingleDay = !sortedDates || sortedDates.length < 2;
    const top10Brands = allBrandList.slice(0, 10).map((item, idx) => ({
      ...item,
      brand: item.name,
      total: item.bio,
      rank: idx + 1
    }));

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

    return { topRisingBrand, topDecliningBrand, familyGrowthMap, isSingleDay };
  }

  // =========================================================================
  // AI VOICE ANALYSIS (AUTO-PLAY, PAUSE, RESUME/START, STOP + WAKEUP ON END)
  // =========================================================================
  function updateVoiceControlsUi() {
    const startResumeBtn = document.getElementById('srRepVoiceStartBtn');
    const pauseBtn = document.getElementById('srRepVoicePauseBtn');
    const stopBtn = document.getElementById('srRepVoiceStopBtn');
    const statusPill = document.getElementById('srRepVoiceStatusPill');

    if (srState.isSpeakingAnalysis && !srState.isPausedAnalysis) {
      if (startResumeBtn) {
        startResumeBtn.innerHTML = `<span>↻</span><span>Restart</span>`;
        startResumeBtn.className = 'px-2.5 py-1 bg-cyan-950/80 hover:bg-cyan-900 text-cyan-200 border border-cyan-400/50 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (pauseBtn) {
        pauseBtn.disabled = false;
        pauseBtn.className = 'px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer shadow-2xs';
      }
      if (stopBtn) {
        stopBtn.disabled = false;
        stopBtn.className = 'px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer shadow-2xs';
      }
      if (statusPill) {
        statusPill.textContent = '🔊 Analyzing Live...';
        statusPill.className = 'px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-extrabold text-[9.5px] animate-pulse';
      }
    } else if (srState.isSpeakingAnalysis && srState.isPausedAnalysis) {
      if (startResumeBtn) {
        startResumeBtn.innerHTML = `<span>▶</span><span>Resume</span>`;
        startResumeBtn.className = 'px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 text-slate-950 border border-emerald-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer shadow-2xs';
      }
      if (pauseBtn) {
        pauseBtn.disabled = true;
        pauseBtn.className = 'px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed';
      }
      if (stopBtn) {
        stopBtn.disabled = false;
        stopBtn.className = 'px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer shadow-2xs';
      }
      if (statusPill) {
        statusPill.textContent = '⏸ Paused';
        statusPill.className = 'px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-200 font-extrabold text-[9.5px]';
      }
    } else {
      if (startResumeBtn) {
        startResumeBtn.innerHTML = `<span>▶</span><span>Start Analysis</span>`;
        startResumeBtn.className = 'px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer shadow-2xs';
      }
      if (pauseBtn) {
        pauseBtn.disabled = true;
        pauseBtn.className = 'px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed';
      }
      if (stopBtn) {
        stopBtn.disabled = true;
        stopBtn.className = 'px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed';
      }
      if (statusPill) {
        statusPill.textContent = 'Hologram Ready';
        statusPill.className = 'px-2.5 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-200 font-bold text-[9.5px]';
      }
    }
  }

  window.pauseSalesVoiceAnalysis = function () {
    if (!srState.isSpeakingAnalysis || srState.isPausedAnalysis) return;
    srState.isPausedAnalysis = true;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.pause();
      }
    } catch (_) {}
    updateVoiceControlsUi();
  };

  window.stopSalesVoiceAnalysis = function (playFinishedWakeup = false) {
    srState.voiceSessionToken += 1;
    srState.isSpeakingAnalysis = false;
    srState.isPausedAnalysis = false;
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
    updateVoiceControlsUi();
    if (playFinishedWakeup) {
      playRetrieveDoneWakeup();
    }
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
      dailyBioMap, dateFrom, dateTo, totalRows,
      ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
      topRisingBrand, topDecliningBrand,
      chList, regionList, whList, allBrandList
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

    rawSegments.push({
      slide: 1,
      targetId: 'srRepCardBio',
      text: `Performa penjualan Bio ${scopeText}, ${periodText}, mencapai ${formatSpokenIndonesianNumber(sumBio, 2)} bio,`
    });

    rawSegments.push({
      slide: 1,
      targetId: 'srRepCardPack',
      text: `setara ${Math.round(sumPack).toLocaleString('id-ID')} pack dari ${totalRows.toLocaleString('id-ID')} transaksi,`
    });

    rawSegments.push({
      slide: 1,
      targetId: 'srRepCardAmt',
      text: `dengan total pendapatan ${formatSpokenRupiah(sumAmt)} dari ${uniqueCount} item produk aktif.`
    });

    const factoryTotal = (sumTspm + sumPartner) || sumBio || 1;
    const pctTspm = ((sumTspm / factoryTotal) * 100).toFixed(1).replace('.', ',');
    const pctPartner = ((sumPartner / factoryTotal) * 100).toFixed(1).replace('.', ',');
    let factoryAndChText = sumTspm >= sumPartner
      ? `Pada kontribusi pabrik, TSPM mendominasi ${pctTspm} persen dibanding Partner ${pctPartner} persen.`
      : `Pada kontribusi pabrik, Partner mendominasi ${pctPartner} persen dibanding TSPM ${pctTspm} persen.`;

    if (Array.isArray(chList) && chList.length > 0) {
      const topCh = chList[0];
      const topChPct = ((topCh.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      factoryAndChText += ` Berdasarkan channel, kontribusi tertinggi dari ${topCh.name} sebesar ${formatSpokenIndonesianNumber(topCh.bio, 2)} bio atau ${topChPct} persen.`;
    }

    rawSegments.push({
      slide: 1,
      targetId: 'srRepFactoryPanel',
      text: factoryAndChText
    });

    const buckets = trendData.buckets;
    let trendAndYtdText = '';
    if (buckets.length > 1) {
      let peakB = buckets[0];
      buckets.forEach(b => { if (b.val > peakB.val) peakB = b; });
      const avgVal = sumBio / buckets.length;
      trendAndYtdText = `Rata-rata penjualan mencapai ${formatSpokenIndonesianNumber(avgVal, 2)} bio dengan puncak tertinggi pada ${peakB.spokenLabel} sebesar ${formatSpokenIndonesianNumber(peakB.val, 2)} bio.`;
    }
    if (ytdBio > 0 && ytdLastYearBio > 0) {
      const yoyDiffPct = ((ytdBio - ytdLastYearBio) / ytdLastYearBio) * 100;
      const pctAbs = Math.abs(yoyDiffPct).toFixed(1).replace('.', ',');
      const dirWord = yoyDiffPct >= 0 ? `naik ${pctAbs} persen` : `turun ${pctAbs} persen`;
      trendAndYtdText += ` Akumulasi year to date ${ytdYear} tercatat ${formatSpokenIndonesianNumber(ytdBio, 2)} bio dibanding ${ytdPrevYear} sebesar ${formatSpokenIndonesianNumber(ytdLastYearBio, 2)} bio atau ${dirWord}.`;
    }
    if (trendAndYtdText) {
      rawSegments.push({
        slide: 1,
        targetId: 'srRepTrendPanel',
        text: trendAndYtdText
      });
    }

    if (Array.isArray(whList) && whList.length > 0) {
      const topWh = whList[0];
      const whPct = ((topWh.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      let whText = `Beralih ke analisis per warehouse dari total ${whList.length} warehouse aktif, kontributor terbesar dipimpin oleh ${topWh.name} sebesar ${formatSpokenIndonesianNumber(topWh.bio, 2)} bio atau ${whPct} persen.`;
      if (whList.length > 1) {
        const wh2 = whList[1];
        const wh2Pct = ((wh2.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
        whText += ` Diikuti oleh ${wh2.name} sebesar ${formatSpokenIndonesianNumber(wh2.bio, 2)} bio atau ${wh2Pct} persen.`;
      }
      rawSegments.push({
        slide: 2,
        targetId: 'srRepSlide2WhCard',
        text: whText
      });
    }

    if (Array.isArray(regionList) && regionList.length > 0) {
      const topReg = regionList[0];
      const regPct = ((topReg.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      let regText = `Selanjutnya pada analisis per region di ${regionList.length} region aktif, kontribusi tertinggi dicapai region ${topReg.name} sebesar ${formatSpokenIndonesianNumber(topReg.bio, 2)} bio atau ${regPct} persen.`;
      if (regionList.length > 1) {
        const reg2 = regionList[1];
        const reg2Pct = ((reg2.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
        regText += ` Disusul region ${reg2.name} sebesar ${formatSpokenIndonesianNumber(reg2.bio, 2)} bio atau ${reg2Pct} persen.`;
      }
      rawSegments.push({
        slide: 3,
        targetId: 'srRepSlide3RegCard',
        text: regText
      });
    }

    if (Array.isArray(allBrandList) && allBrandList.length > 0) {
      const b1 = allBrandList[0];
      const b1Pct = ((b1.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      let brandAllText = `Terakhir pada analisis seluruh merek dari ${allBrandList.length} brand aktif, peringkat pertama ditempati ${b1.name} sebesar ${formatSpokenIndonesianNumber(b1.bio, 2)} bio atau ${b1Pct} persen.`;

      if (topRisingBrand && !topRisingBrand.isSingleDay) {
        const pctUp = Math.min(999, topRisingBrand.growthPct).toFixed(1).replace('.', ',');
        brandAllText += ` Dari sepuluh besar brand, yang paling naik trennya adalah ${topRisingBrand.brand} naik ${formatSpokenIndonesianNumber(topRisingBrand.delta, 2)} bio atau ${pctUp} persen,`;
      }
      if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
        const pctDown = Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(1).replace('.', ',');
        brandAllText += ` sedangkan yang turun trennya adalah ${topDecliningBrand.brand} turun ${formatSpokenIndonesianNumber(Math.abs(topDecliningBrand.delta), 2)} bio atau ${pctDown} persen.`;
      }

      rawSegments.push({
        slide: 4,
        targetId: 'srRepSlide4BrandCard',
        text: brandAllText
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

  window.startOrResumeSalesVoiceAnalysis = function (forceRestart = false) {
    if (!forceRestart && srState.isSpeakingAnalysis && srState.isPausedAnalysis) {
      srState.isPausedAnalysis = false;
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.resume();
        }
      } catch (_) {}
      updateVoiceControlsUi();
      return;
    }

    if (!srState.hasQueried || !srState.lastMetrics || srState.lastMetrics.totalRows === 0) {
      if (typeof showToast === 'function') {
        showToast('Klik tombol Inquiry terlebih dahulu sebelum memulai analisis suara.', 'warning');
      }
      return;
    }

    window.stopSalesVoiceAnalysis(false);
    srState.manualSlideOverride = false;
    window.switchDashboardSlide(1, false, false);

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

    srState.isSpeakingAnalysis = true;
    srState.isPausedAnalysis = false;
    updateVoiceControlsUi();
    highlightDashboardTarget(timeline[0].targetId);

    const applyTimelineStep = (step) => {
      if (!step) return;
      if (!srState.manualSlideOverride && srState.activeSlide !== step.slide) {
        window.switchDashboardSlide(step.slide, false, true);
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
    let accumulatedPausedMs = 0;
    let pauseBeganAt = 0;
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
          window.stopSalesVoiceAnalysis(true);
        };

        utter.onerror = () => {
          if (srState.voiceSessionToken !== currentToken) return;
          window.stopSalesVoiceAnalysis(false);
        };

        window.speechSynthesis.speak(utter);
      } catch (_) {}
    }

    const fallbackStart = performance.now();
    const syncTick = () => {
      if (srState.voiceSessionToken !== currentToken) return;

      if (srState.isPausedAnalysis) {
        if (pauseBeganAt === 0) pauseBeganAt = performance.now();
        srState.voiceRafId = requestAnimationFrame(syncTick);
        return;
      } else if (pauseBeganAt > 0) {
        accumulatedPausedMs += performance.now() - pauseBeganAt;
        pauseBeganAt = 0;
      }

      if (hasSpeechApi && !window.speechSynthesis.speaking && !window.speechSynthesis.pending && speechStartedAt > 0) {
        window.stopSalesVoiceAnalysis(true);
        return;
      }

      if (!boundarySupported) {
        const refStart = speechStartedAt > 0 ? speechStartedAt : fallbackStart;
        const elapsed = Math.max(0, performance.now() - refStart - accumulatedPausedMs);
        const ratio = Math.min(0.999, elapsed / estimatedTotalMs);
        applyTimelineStep(findStepByRatio(ratio));

        if (!hasSpeechApi && elapsed >= estimatedTotalMs) {
          window.stopSalesVoiceAnalysis(true);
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
  // INJECT & RESET TAMPILAN (3D/4D HOLOGRAM STAGE + EMITTER PEDESTAL)
  // =========================================================================
  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    injectHighlightStyles();

    const defaultDateStr = srState.latestDataDateIso || getTodayIsoString();
    const defaultSlash = formatIsoToSlash(defaultDateStr);

    // 1. Inject Floating 3D/4D Hologram Stage + Emitter Pedestal
    if (!document.getElementById('srRepHoloBackdrop')) {
      document.body.insertAdjacentHTML('beforeend', `
        <div id="srRepHoloBackdrop" onclick="if(event.target===this) setBioSalesDashboardVisible(false)">
          <div class="w-full max-w-[1300px] flex flex-col items-center">
            <!-- Arched Top Hologram Crown SVG -->
            <svg viewBox="0 0 800 34" class="w-[74%] max-w-[820px] h-7 -mb-1 pointer-events-none shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M 40 32 Q 400 -10 760 32" stroke="rgba(103, 232, 249, 0.65)" stroke-width="2" />
              <path d="M 120 32 Q 400 2 680 32" stroke="rgba(56, 189, 248, 0.35)" stroke-width="1.2" stroke-dasharray="8 5" />
              <circle cx="400" cy="11" r="3" fill="#67E8F9" />
            </svg>

            <div id="srRepHoloStage" class="text-slate-100 p-3.5 sm:p-4 gap-3 text-[11px]">
              <!-- Top Bar 3D/4D Hologram -->
              <div class="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-cyan-400/30">
                <div class="flex items-center gap-2.5 min-w-0 flex-wrap">
                  <span class="px-2 py-0.5 rounded-full bg-cyan-400/20 border border-cyan-300/60 text-cyan-200 font-black text-[9px] tracking-widest uppercase shadow-[0_0_10px_rgba(34,211,238,0.3)]">
                    3D/4D HOLOGRAM
                  </span>
                  <span class="text-[13.5px] font-black tracking-wider text-white drop-shadow-[0_0_8px_rgba(103,232,249,0.55)] uppercase truncate">
                    BIO SALES PERFORMANCE DASHBOARD
                  </span>
                  <span id="srRepRisingInlineBadge" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-bold text-[10px] truncate">
                    ▲ Top 10 Naik: -
                  </span>
                  <span id="srRepDecliningInlineBadge" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/60 text-rose-200 font-bold text-[10px] truncate">
                    ▼ Top 10 Turun: -
                  </span>
                </div>

                <div class="flex items-center gap-1.5 flex-wrap">
                  <span id="srRepVoiceStatusPill" class="px-2.5 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-200 font-bold text-[9.5px]">
                    Hologram Ready
                  </span>
                  <button type="button" id="srRepVoiceStartBtn" onclick="startOrResumeSalesVoiceAnalysis(false)"
                    class="px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer shadow-2xs">
                    <span>▶</span><span>Start Analysis</span>
                  </button>
                  <button type="button" id="srRepVoicePauseBtn" disabled onclick="pauseSalesVoiceAnalysis()"
                    class="px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed">
                    <span>⏸</span><span>Pause</span>
                  </button>
                  <button type="button" id="srRepVoiceStopBtn" disabled onclick="stopSalesVoiceAnalysis(false)"
                    class="px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed">
                    <span>⏹</span><span>Stop</span>
                  </button>

                  <span id="srRepHoloPeriodPill" class="px-2.5 py-1 bg-slate-900/75 border border-cyan-400/40 rounded-full font-mono font-bold text-[10px] text-cyan-100 flex items-center gap-1.5">
                    <span>📅</span>
                    <span>${defaultSlash} - ${defaultSlash} (1d)</span>
                  </span>

                  <button type="button" onclick="setBioSalesDashboardVisible(false)"
                    class="px-3 py-1 bg-rose-600/85 hover:bg-rose-600 text-white border border-rose-400/70 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer shadow-xs">
                    <span>✕</span><span>Hide</span>
                  </button>
                </div>
              </div>

              <!-- Navigation 4 Slide -->
              <div class="relative z-10 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button type="button" id="srRepSlideTab_1" onclick="switchDashboardSlide(1, true, true)"
                    class="px-3 py-1 rounded-full bg-cyan-400/25 text-cyan-200 border border-cyan-300 font-extrabold text-[10.5px] cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.35)]">
                    1. Overview &amp; CH
                  </button>
                  <button type="button" id="srRepSlideTab_2" onclick="switchDashboardSlide(2, true, true)"
                    class="px-3 py-1 rounded-full bg-slate-900/65 hover:bg-cyan-950/70 text-slate-300 hover:text-cyan-200 border border-cyan-500/30 font-bold text-[10.5px] cursor-pointer transition-colors">
                    2. By Warehouse
                  </button>
                  <button type="button" id="srRepSlideTab_3" onclick="switchDashboardSlide(3, true, true)"
                    class="px-3 py-1 rounded-full bg-slate-900/65 hover:bg-cyan-950/70 text-slate-300 hover:text-cyan-200 border border-cyan-500/30 font-bold text-[10.5px] cursor-pointer transition-colors">
                    3. By Region
                  </button>
                  <button type="button" id="srRepSlideTab_4" onclick="switchDashboardSlide(4, true, true)"
                    class="px-3 py-1 rounded-full bg-slate-900/65 hover:bg-cyan-950/70 text-slate-300 hover:text-cyan-200 border border-cyan-500/30 font-bold text-[10.5px] cursor-pointer transition-colors">
                    4. By Brand All
                  </button>
                </div>
                <span class="text-[10px] font-semibold text-cyan-200/75">Klik tab slide kapan saja untuk berpindah tampilan</span>
              </div>

              <!-- BODY 4 SLIDES -->
              <div class="relative z-10 flex-1 overflow-y-auto pr-0.5">
                <!-- SLIDE 1: EXECUTIVE OVERVIEW + FACTORY + BRAND + CH + TREND -->
                <div id="srRepSlide_1" class="flex flex-col gap-3">
                  <!-- Baris 1: 4 Kartu KPI Hologram -->
                  <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <!-- CARD 1: TOTAL VOLUME BIO -->
                    <div id="srRepCardBio" class="sr-laser-target sr-holo-glass rounded-xl px-4 py-3 flex items-center gap-3">
                      <div class="w-10 h-10 rounded-full bg-emerald-400/20 border border-emerald-300/60 text-emerald-300 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(52,211,153,0.3)]">
                        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                          <path stroke-linecap="round" stroke-linejoin="round" d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                        </svg>
                      </div>
                      <div class="min-w-0">
                        <div class="text-[10px] font-extrabold text-cyan-200/80 uppercase tracking-wider truncate">TOTAL VOLUME BIO</div>
                        <div id="srRepKpiBio" class="font-mono font-black text-white text-[20px] leading-tight">0,00</div>
                        <div class="text-[10px] font-semibold text-emerald-300 truncate">Total Bio Volume</div>
                      </div>
                    </div>

                    <!-- CARD 2: TOTAL VOLUME PACK -->
                    <div id="srRepCardPack" class="sr-laser-target sr-holo-glass rounded-xl px-4 py-3 flex items-center gap-3">
                      <div class="w-10 h-10 rounded-full bg-sky-400/20 border border-sky-300/60 text-sky-300 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(56,189,248,0.3)]">
                        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                          <line x1="12" y1="22.08" x2="12" y2="12" />
                        </svg>
                      </div>
                      <div class="min-w-0">
                        <div class="text-[10px] font-extrabold text-cyan-200/80 uppercase tracking-wider truncate">TOTAL VOLUME PACK</div>
                        <div id="srRepKpiPack" class="font-mono font-black text-white text-[20px] leading-tight">0</div>
                        <div id="srRepKpiTrxSub" class="text-[10px] font-semibold text-sky-300 truncate">0 transactions</div>
                      </div>
                    </div>

                    <!-- CARD 3: TOTAL AMOUNT (IKON IDR) -->
                    <div id="srRepCardAmt" class="sr-laser-target sr-holo-glass rounded-xl px-4 py-3 flex items-center gap-3">
                      <div class="w-10 h-10 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 flex items-center justify-center shrink-0 font-mono font-black text-[11px] tracking-tighter shadow-[0_0_12px_rgba(251,191,36,0.3)]">
                        IDR
                      </div>
                      <div class="min-w-0">
                        <div class="text-[10px] font-extrabold text-cyan-200/80 uppercase tracking-wider truncate">TOTAL AMOUNT</div>
                        <div id="srRepKpiAmt" class="font-mono font-black text-emerald-300 text-[18px] leading-tight truncate">Rp 0</div>
                        <div class="text-[10px] font-semibold text-cyan-200/70 truncate">Gross Revenue</div>
                      </div>
                    </div>

                    <!-- CARD 4: PRODUCT ITEM -->
                    <div id="srRepCardProd" class="sr-laser-target sr-holo-glass rounded-xl px-4 py-3 flex items-center gap-3">
                      <div class="w-10 h-10 rounded-full bg-purple-400/20 border border-purple-300/60 text-purple-200 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(192,132,252,0.3)]">
                        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                          <line x1="7" y1="7" x2="7.01" y2="7" />
                        </svg>
                      </div>
                      <div class="min-w-0">
                        <div class="text-[10px] font-extrabold text-cyan-200/80 uppercase tracking-wider truncate">PRODUCT ITEM</div>
                        <div id="srRepKpiProdItem" class="font-mono font-black text-white text-[20px] leading-tight">0</div>
                        <div class="text-[10px] font-semibold text-purple-200 truncate">Active SKUs</div>
                      </div>
                    </div>
                  </div>

                  <!-- Baris 2: 3 Panel Grafik Hologram -->
                  <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                    <!-- PANEL 1: FACTORY CONTRIBUTION + CONTRIBUTION BY CH -->
                    <div id="srRepFactoryPanel" class="sr-laser-target sr-holo-glass lg:col-span-3 rounded-xl px-3.5 py-3 flex flex-col justify-between">
                      <div class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide">FACTORY &amp; CH CONTRIBUTION</div>
                      <div id="srRepFactoryPieBox" class="flex items-center justify-center py-1">
                        <div class="flex items-center gap-2.5">
                          <span class="text-[10.5px] font-bold text-amber-300">PARTNER<br>0,0%</span>
                          <svg viewBox="0 0 42 42" class="w-[86px] h-[86px]">
                            <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="rgba(148,163,184,0.22)" stroke-width="5"></circle>
                            <text x="21" y="20" text-anchor="middle" font-size="6.4" font-weight="800" fill="#FFFFFF">0,00</text>
                            <text x="21" y="26" text-anchor="middle" font-size="3.4" font-weight="700" fill="#BAE6FD">TOTAL BIO</text>
                          </svg>
                          <span class="text-[10.5px] font-bold text-cyan-300">TSPM<br>0,0%</span>
                        </div>
                      </div>
                      <div class="flex items-center justify-center gap-3 text-[9.5px] font-bold text-slate-200 pb-1.5 border-b border-cyan-400/25">
                        <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#38BDF8] inline-block"></span><span id="srRepLegendTspm">TSPM: 0,00 (0,0%)</span></span>
                        <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#FBBF24] inline-block"></span><span id="srRepLegendPartner">PARTNER: 0,00 (0,0%)</span></span>
                      </div>
                      <div class="pt-1.5 flex flex-col gap-1">
                        <div class="text-[9.5px] font-extrabold text-cyan-200/80 uppercase tracking-wider">CONTRIBUTION BY CH (CHANNEL)</div>
                        <div id="srRepChannelBarsBox" class="space-y-1 text-[10px]">
                          <div class="text-slate-300">-</div>
                        </div>
                      </div>
                    </div>

                    <!-- PANEL 2: VOLUME & SHARE BY BRAND FAMILY -->
                    <div id="srRepBrandPanel" class="sr-laser-target sr-holo-glass lg:col-span-4 rounded-xl px-4 py-3 flex flex-col justify-between">
                      <div class="flex items-center justify-between mb-1.5">
                        <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide">VOLUME &amp; SHARE BY BRAND FAMILY</span>
                        <span class="text-[10px] text-cyan-100/75 font-semibold">Bio / %</span>
                      </div>
                      <div id="srRepBrandChartBox" class="grid grid-cols-1 gap-y-1.5 text-[10.5px] my-auto">
                        <div class="text-slate-300 text-center py-2">Klik Inquiry untuk menampilkan grafik...</div>
                      </div>
                      <div class="mt-2 pt-1.5 border-t border-cyan-400/25 grid grid-cols-1 gap-1 text-[9.5px]">
                        <div class="flex items-center justify-between gap-1.5">
                          <span class="font-extrabold text-emerald-300 shrink-0">▲ TOP 10 NAIK:</span>
                          <span id="srRepRisingBrandText" class="font-mono font-bold text-emerald-200 truncate">-</span>
                        </div>
                        <div class="flex items-center justify-between gap-1.5">
                          <span class="font-extrabold text-rose-300 shrink-0">▼ TOP 10 TURUN:</span>
                          <span id="srRepDecliningBrandText" class="font-mono font-bold text-rose-200 truncate">-</span>
                        </div>
                      </div>
                    </div>

                    <!-- PANEL 3: VOLUME TREND + YTD VS YTD LAST YEAR -->
                    <div id="srRepTrendPanel" class="sr-laser-target sr-holo-glass lg:col-span-5 rounded-xl px-4 py-3 flex flex-col justify-between">
                      <div class="flex flex-wrap items-center justify-between gap-1 mb-1">
                        <span id="srRepTrendPanelTitle" class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide truncate">DAILY VOLUME TREND (BIO)</span>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <span id="srRepYtdBadge" class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-mono font-extrabold text-[9.5px]">
                            YTD: 0,00 vs LY: 0,00
                          </span>
                          <span id="srRepTrendRangeLabel" class="text-[9.5px] font-mono font-semibold text-cyan-100/75 hidden sm:inline">-</span>
                        </div>
                      </div>
                      <div id="srRepDailyChartBox" class="w-full h-[142px] flex items-center justify-center">
                        <span class="text-[10px] text-slate-300">Menunggu data Inquiry...</span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- SLIDE 2: DETAIL ANALYSIS BY WAREHOUSE -->
                <div id="srRepSlide_2" class="hidden flex-col gap-3">
                  <div id="srRepSlide2WhCard" class="sr-laser-target sr-holo-glass rounded-xl p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch min-h-[255px]">
                    <div class="lg:col-span-8 bg-slate-950/45 border border-cyan-400/30 rounded-lg p-3 flex flex-col justify-between overflow-hidden">
                      <div class="flex items-center justify-between text-[11px] mb-1.5 pb-1 border-b border-cyan-400/25">
                        <span class="font-extrabold text-cyan-200 uppercase tracking-wider">DETAIL PERFORMANCE BY WAREHOUSE (WS. NAME)</span>
                        <span id="srRepWhCountLabel" class="font-mono font-bold text-amber-300">0 Active Warehouses</span>
                      </div>
                      <div id="srRepWhDetailListBox" class="flex-1 overflow-y-auto max-h-[195px] space-y-2 pr-1">
                        <div class="text-slate-300 text-[10.5px] text-center py-8">Klik Inquiry untuk menampilkan detail per Warehouse...</div>
                      </div>
                    </div>

                    <div class="lg:col-span-4 bg-slate-950/55 border border-amber-400/35 rounded-lg p-3.5 flex flex-col justify-between">
                      <div>
                        <div class="flex items-center justify-between gap-1 pb-1.5 border-b border-cyan-400/25">
                          <span class="text-[11px] font-extrabold text-amber-300 uppercase tracking-wide">WAREHOUSE INTELLIGENCE</span>
                          <span class="px-2 py-0.5 rounded-xs bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 text-[9px] font-bold">Ws. Name</span>
                        </div>
                        <div class="mt-2.5 space-y-2.5">
                          <div class="bg-slate-900/75 border border-emerald-400/45 rounded-md p-2.5">
                            <div class="text-[9.5px] text-emerald-300 uppercase font-extrabold">🏆 #1 TOP WAREHOUSE</div>
                            <div id="srRepTopWhName" class="text-[14px] font-black text-white truncate mt-0.5">-</div>
                            <div id="srRepTopWhVal" class="font-mono text-[10.5px] text-emerald-300 font-bold">0,00 Bio (0%) • 0 Pack</div>
                          </div>
                          <div class="bg-slate-900/75 border border-cyan-400/35 rounded-md p-2.5">
                            <div class="text-[9.5px] text-cyan-300 uppercase font-extrabold">🥈 #2 RUNNER-UP WAREHOUSE</div>
                            <div id="srRepSecondWhName" class="text-[13px] font-black text-white truncate mt-0.5">-</div>
                            <div id="srRepSecondWhVal" class="font-mono text-[10px] text-cyan-200 font-bold">0,00 Bio (0%) • 0 Pack</div>
                          </div>
                        </div>
                      </div>
                      <div id="srRepWhBottomSummary" class="mt-2 pt-1.5 border-t border-cyan-400/25 text-[10.5px] text-cyan-100 font-semibold">
                        Rata-rata kontribusi per warehouse: -
                      </div>
                    </div>
                  </div>
                </div>

                <!-- SLIDE 3: DETAIL ANALYSIS BY REGION -->
                <div id="srRepSlide_3" class="hidden flex-col gap-3">
                  <div id="srRepSlide3RegCard" class="sr-laser-target sr-holo-glass rounded-xl p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch min-h-[255px]">
                    <div class="lg:col-span-7 bg-slate-950/55 border border-cyan-400/30 rounded-lg p-3 flex flex-col justify-between">
                      <div class="flex items-center justify-between text-[11px] mb-1">
                        <span class="font-extrabold text-cyan-200 uppercase tracking-wider">SPATIAL RADAR: REGION &amp; WAREHOUSE ORBIT</span>
                        <span id="srRepRegCountLabel" class="font-mono font-bold text-amber-300">0 Regions</span>
                      </div>
                      <div id="srRepConstellationSvgBox" class="w-full h-[200px] flex items-center justify-center">
                        <span class="text-slate-300 text-[10.5px]">Klik Inquiry untuk memetakan konstelasi Region...</span>
                      </div>
                    </div>

                    <div class="lg:col-span-5 bg-slate-950/45 border border-cyan-400/30 rounded-lg p-3.5 flex flex-col justify-between">
                      <div class="flex items-center justify-between gap-1 pb-1.5 border-b border-cyan-400/25">
                        <span class="text-[11px] font-extrabold text-cyan-200 uppercase tracking-wide">DETAIL PERFORMANCE BY REGION</span>
                        <span id="srRepTopRegBadge" class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[9.5px] font-extrabold">Top: -</span>
                      </div>
                      <div id="srRepRegDetailListBox" class="flex-1 overflow-y-auto max-h-[188px] space-y-2 mt-2 pr-1">
                        <div class="text-slate-300 text-[10.5px] text-center py-6">Menunggu data Region...</div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- SLIDE 4: DETAIL ANALYSIS BY BRAND ALL -->
                <div id="srRepSlide_4" class="hidden flex-col gap-3">
                  <div id="srRepSlide4BrandCard" class="sr-laser-target sr-holo-glass rounded-xl p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch min-h-[255px]">
                    <div class="lg:col-span-8 bg-slate-950/45 border border-cyan-400/30 rounded-lg p-3 flex flex-col justify-between overflow-hidden">
                      <div class="flex items-center justify-between text-[11px] mb-1.5 pb-1 border-b border-cyan-400/25">
                        <span class="font-extrabold text-cyan-200 uppercase tracking-wider">DETAIL PERFORMANCE BY BRAND ALL (SEMUA SKU)</span>
                        <span id="srRepAllBrandCountLabel" class="font-mono font-bold text-emerald-300">0 Active Brands</span>
                      </div>
                      <div id="srRepAllBrandListBox" class="flex-1 overflow-y-auto max-h-[195px] space-y-1.5 pr-1">
                        <div class="text-slate-300 text-[10.5px] text-center py-8">Klik Inquiry untuk menampilkan seluruh Brand...</div>
                      </div>
                    </div>

                    <div class="lg:col-span-4 bg-slate-950/55 border border-emerald-400/35 rounded-lg p-3.5 flex flex-col justify-between">
                      <div class="flex items-center justify-between gap-1 pb-1.5 border-b border-cyan-400/25">
                        <span class="text-[11px] font-extrabold text-emerald-300 uppercase tracking-wide">BRAND PORTFOLIO INSIGHT</span>
                        <span class="px-2 py-0.5 rounded-xs bg-purple-500/20 border border-purple-400/45 text-purple-200 text-[9px] font-bold">All SKUs</span>
                      </div>
                      <div class="mt-2 space-y-2 my-auto">
                        <div class="bg-slate-900/75 border border-amber-400/45 rounded-md p-2">
                          <div class="text-[9px] text-amber-300 uppercase font-extrabold">👑 #1 TOP BRAND CONTRIBUTION</div>
                          <div id="srRepS4TopBrandName" class="text-[12.5px] font-black text-white truncate mt-0.5">-</div>
                          <div id="srRepS4TopBrandVal" class="font-mono text-[10px] text-amber-200 font-bold">0,00 Bio (0%)</div>
                        </div>
                        <div class="bg-slate-900/75 border border-emerald-400/45 rounded-md p-2">
                          <div class="text-[9px] text-emerald-300 uppercase font-extrabold">▲ TOP 10 BRAND NAIK TREN</div>
                          <div id="srRepS4RiseBrandName" class="text-[11.5px] font-black text-white truncate mt-0.5">-</div>
                          <div id="srRepS4RiseBrandVal" class="font-mono text-[10px] text-emerald-300 font-bold">-</div>
                        </div>
                        <div class="bg-slate-900/75 border border-rose-400/45 rounded-md p-2">
                          <div class="text-[9px] text-rose-300 uppercase font-extrabold">▼ TOP 10 BRAND TURUN TREN</div>
                          <div id="srRepS4DropBrandName" class="text-[11.5px] font-black text-white truncate mt-0.5">-</div>
                          <div id="srRepS4DropBrandVal" class="font-mono text-[10px] text-rose-300 font-bold">-</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Piringan Emitter Proyektor Hologram 3D di Bawah Panel -->
            <div id="srRepHoloEmitterDock" aria-hidden="true">
              <svg viewBox="0 0 360 54" class="w-full h-full overflow-visible">
                <defs>
                  <radialGradient id="srHoloBeamCone" cx="50%" cy="100%" r="75%">
                    <stop offset="0%" stop-color="rgba(103, 232, 249, 0.72)" />
                    <stop offset="55%" stop-color="rgba(56, 189, 248, 0.22)" />
                    <stop offset="100%" stop-color="rgba(56, 189, 248, 0)" />
                  </radialGradient>
                </defs>
                <!-- Kerucut Cahaya Naik dari Piringan -->
                <polygon points="95,30 265,30 335,0 25,0" fill="url(#srHoloBeamCone)" class="sr-emitter-beam" />
                <!-- Base Piringan Proyektor 3D -->
                <ellipse cx="180" cy="36" rx="115" ry="13" fill="#0F172A" stroke="#38BDF8" stroke-width="1.6" />
                <ellipse cx="180" cy="34" rx="88" ry="9" fill="#082F49" stroke="#67E8F9" stroke-width="1.4" />
                <ellipse cx="180" cy="33" rx="52" ry="5" fill="#22D3EE" opacity="0.85" />
              </svg>
            </div>
          </div>
        </div>
      `);
    }

    // 2. Inject Section Utama di Workspace (Baris Trigger Polos di Atas Tabel)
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

      <!-- Baris Polos Trigger BIO SALES PERFORMANCE DASHBOARD -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="srRepDashToggleBtn" onclick="toggleBioSalesDashboard()"
            title="Buka Light Hologram 3D/4D Bio Sales Performance Dashboard"
            class="px-2.5 py-0.5 bg-white hover:bg-sky-50 text-[#2B547E] border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs">
            <span>▼</span>
            <span>Show</span>
          </button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
            BIO SALES PERFORMANCE DASHBOARD
          </span>
        </div>

        <span id="srRepDashPeriodPill" class="px-2.5 py-0.5 bg-slate-50 border border-slate-200 rounded-sm font-mono font-bold text-[10px] text-slate-600 flex items-center gap-1.5 shrink-0">
          <span>📅</span>
          <span>${defaultSlash} - ${defaultSlash} (1d)</span>
        </span>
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
            class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0">
            Additional Inquiry (+10,000)
          </button>
        </div>
      </div>

      <!-- Frame Tabel Utama (VIRTUAL SCROLLING ULTRA-CEPAT) + Retrieve Loading Overlay -->
      <div class="relative w-full flex-1 min-h-[200px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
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

        <div id="srRepTableScrollWrap" onscroll="onSrVirtualTableScroll()" class="w-full h-full overflow-x-scroll overflow-y-scroll">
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
  // VIRTUAL SCROLL TABLE ENGINE
  // =========================================================================
  function buildRowHtml(r, idx) {
    const rowBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
    let cells = '';
    for (let c = 0; c < TABLE_COLUMNS.length; c++) {
      const col = TABLE_COLUMNS[c];
      let val = col.getVal(r);
      if (col.isCurrency) val = 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
      else if (col.isNum) val = (Number(val) || 0).toLocaleString('id-ID');
      cells += `<td style="width:${col.width};min-width:${col.width};text-align:${col.align};height:${ROW_HEIGHT_PX}px;" class="px-2 py-0.5 border-r border-slate-200 truncate" title="${val}">${val}</td>`;
    }
    return `<tr style="height:${ROW_HEIGHT_PX}px;" class="${rowBg} hover:bg-blue-50/70">${cells}</tr>`;
  }

  function renderVirtualTableWindow(forceReset = false) {
    const tbody = document.getElementById('srRepTableBody');
    const scrollWrap = document.getElementById('srRepTableScrollWrap');
    if (!tbody || !scrollWrap) return;

    const totalLoaded = srState.loadedCount;
    if (totalLoaded <= 0) {
      srState.lastVRange = { start: -1, end: -1, total: 0 };
      if (!srState.hasQueried) {
        tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td></tr>`;
      } else {
        tbody.innerHTML = `<tr><td colspan="${TABLE_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data pada rentang tanggal/filter yang dipilih. Ubah Start Date / End Date lalu klik Inquiry.</td></tr>`;
      }
      return;
    }

    const scrollTop = scrollWrap.scrollTop || 0;
    const viewportH = scrollWrap.clientHeight || 420;
    const bufferRows = 12;

    const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - bufferRows);
    const endIdx = Math.min(totalLoaded, Math.ceil((scrollTop + viewportH) / ROW_HEIGHT_PX) + bufferRows);

    if (!forceReset &&
        srState.lastVRange.start === startIdx &&
        srState.lastVRange.end === endIdx &&
        srState.lastVRange.total === totalLoaded) {
      return;
    }

    srState.lastVRange = { start: startIdx, end: endIdx, total: totalLoaded };

    const topPadPx = startIdx * ROW_HEIGHT_PX;
    const bottomPadPx = (totalLoaded - endIdx) * ROW_HEIGHT_PX;

    let html = '';
    if (topPadPx > 0) {
      html += `<tr style="height:${topPadPx}px;"><td colspan="${TABLE_COLUMNS.length}" style="padding:0;border:none;"></td></tr>`;
    }
    for (let i = startIdx; i < endIdx; i++) {
      html += buildRowHtml(srState.filteredRecords[i], i);
    }
    if (bottomPadPx > 0) {
      html += `<tr style="height:${bottomPadPx}px;"><td colspan="${TABLE_COLUMNS.length}" style="padding:0;border:none;"></td></tr>`;
    }

    tbody.innerHTML = html;
  }

  function scheduleVirtualTableRender(forceReset = false) {
    if (forceReset) {
      renderVirtualTableWindow(true);
      return;
    }
    if (srState.vScrollRaf) return;
    srState.vScrollRaf = requestAnimationFrame(() => {
      srState.vScrollRaf = null;
      renderVirtualTableWindow(false);
    });
  }

  window.onSrVirtualTableScroll = function () {
    scheduleVirtualTableRender(false);
  };

  function updateTableHeaderStatusAndRender(resetScrollTop = true, onDone = null) {
    const showingEl = document.getElementById('srRepShowingLabel');
    const addBtn = document.getElementById('srRepAddInquiryBtn');
    const scrollWrap = document.getElementById('srRepTableScrollWrap');

    const total = srState.filteredRecords.length;
    const loaded = srState.loadedCount;

    if (showingEl) {
      showingEl.textContent = `(${loaded.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;
    }

    if (addBtn) {
      const hasMore = loaded < total;
      addBtn.disabled = !hasMore;
      addBtn.className = hasMore
        ? 'px-2.5 py-0.5 bg-[#3A5F85] hover:bg-[#2B547E] text-white border border-[#3A5F85] text-[10px] font-bold rounded-xs cursor-pointer shrink-0'
        : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0';
    }

    if (resetScrollTop && scrollWrap) {
      scrollWrap.scrollTop = 0;
    }

    renderVirtualTableWindow(true);
    if (onDone) onDone();
  }

  // =========================================================================
  // RENDER SLIDE 2 (BY WAREHOUSE), SLIDE 3 (BY REGION), SLIDE 4 (BY BRAND ALL)
  // =========================================================================
  function renderSlidesDetailPanels(metrics) {
    const {
      sumBio, regionList, whList, regWhMap, allBrandList,
      topRisingBrand, topDecliningBrand
    } = metrics;
    const baseTotal = sumBio || 1;

    // SLIDE 2: DETAIL ANALYSIS BY WAREHOUSE
    const whCountLbl = document.getElementById('srRepWhCountLabel');
    if (whCountLbl) whCountLbl.textContent = `${whList.length} Active Warehouses`;

    const topWh1 = whList[0] || { name: '-', bio: 0, pack: 0 };
    const topWh2 = whList[1] || { name: '-', bio: 0, pack: 0 };
    const wh1Pct = sumBio > 0 ? (topWh1.bio / baseTotal) * 100 : 0;
    const wh2Pct = sumBio > 0 ? (topWh2.bio / baseTotal) * 100 : 0;

    const topWhNameEl = document.getElementById('srRepTopWhName');
    const topWhValEl = document.getElementById('srRepTopWhVal');
    const secWhNameEl = document.getElementById('srRepSecondWhName');
    const secWhValEl = document.getElementById('srRepSecondWhVal');
    const whBottomEl = document.getElementById('srRepWhBottomSummary');

    if (topWhNameEl) topWhNameEl.textContent = topWh1.name;
    if (topWhValEl) topWhValEl.textContent = `${formatBioNumber(topWh1.bio)} Bio (${formatPercent(wh1Pct)}) • ${Math.round(topWh1.pack).toLocaleString('id-ID')} Pack`;
    if (secWhNameEl) secWhNameEl.textContent = topWh2.name;
    if (secWhValEl) secWhValEl.textContent = `${formatBioNumber(topWh2.bio)} Bio (${formatPercent(wh2Pct)}) • ${Math.round(topWh2.pack).toLocaleString('id-ID')} Pack`;

    if (whBottomEl) {
      const avgWhBio = whList.length > 0 ? sumBio / whList.length : 0;
      whBottomEl.textContent = `Rata-rata per warehouse: ${formatBioNumber(avgWhBio)} Bio`;
    }

    const whDetailBox = document.getElementById('srRepWhDetailListBox');
    if (whDetailBox) {
      if (whList.length === 0) {
        whDetailBox.innerHTML = `<div class="text-slate-300 text-[10.5px] text-center py-8">Tidak ada data Warehouse</div>`;
      } else {
        whDetailBox.innerHTML = whList.map((w, idx) => {
          const pct = sumBio > 0 ? (w.bio / baseTotal) * 100 : 0;
          let trendBadge = '';
          if (!w.isSingleDay && w.delta !== 0) {
            trendBadge = w.delta > 0
              ? `<span class="text-emerald-300 font-mono text-[9.5px] font-bold">▲ +${formatBioNumber(w.delta)}</span>`
              : `<span class="text-rose-300 font-mono text-[9.5px] font-bold">▼ ${formatBioNumber(w.delta)}</span>`;
          }
          return `
            <div class="bg-slate-900/65 border border-cyan-500/25 rounded-md px-2.5 py-1.5 flex flex-col gap-1">
              <div class="flex items-center justify-between gap-2 text-[10.5px]">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="px-1.5 py-0.2 rounded-xs bg-cyan-400/20 text-cyan-200 font-mono font-extrabold text-[9.5px]">#${idx + 1}</span>
                  <span class="font-extrabold text-white truncate" title="${w.name}">${w.name}</span>
                  ${trendBadge}
                </div>
                <div class="flex items-center gap-2.5 shrink-0 font-mono">
                  <span class="text-slate-300 text-[9.5px]">${Math.round(w.pack).toLocaleString('id-ID')} Pack</span>
                  <span class="text-emerald-300 text-[9.5px] font-bold">Rp ${Math.round(w.amt).toLocaleString('id-ID')}</span>
                  <span class="font-black text-amber-300">${formatBioNumber(w.bio)} Bio (${formatPercent(pct)})</span>
                </div>
              </div>
              <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-300 rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // SLIDE 3: DETAIL ANALYSIS BY REGION
    const regCountLbl = document.getElementById('srRepRegCountLabel');
    const topRegBadge = document.getElementById('srRepTopRegBadge');
    if (regCountLbl) regCountLbl.textContent = `${regionList.length} Active Regions`;
    if (topRegBadge) {
      topRegBadge.textContent = regionList.length > 0 ? `Top: ${regionList[0].name}` : 'Top: -';
    }

    const regDetailBox = document.getElementById('srRepRegDetailListBox');
    if (regDetailBox) {
      if (regionList.length === 0) {
        regDetailBox.innerHTML = `<div class="text-slate-300 text-[10.5px] text-center py-6">Tidak ada data Region</div>`;
      } else {
        regDetailBox.innerHTML = regionList.map((rg, idx) => {
          const pct = sumBio > 0 ? (rg.bio / baseTotal) * 100 : 0;
          const whCnt = (regWhMap[rg.name] && regWhMap[rg.name].size) || 0;
          return `
            <div class="bg-slate-900/65 border border-cyan-500/25 rounded-md px-2.5 py-1.5 flex flex-col gap-1">
              <div class="flex items-center justify-between gap-1 text-[10.5px]">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="font-mono font-extrabold text-cyan-300">#${idx + 1}</span>
                  <span class="font-black text-white truncate">${rg.name}</span>
                  <span class="px-1.5 py-0 rounded-xs bg-cyan-500/20 text-cyan-200 text-[8.5px] font-bold">${whCnt} WH</span>
                </div>
                <span class="font-mono font-extrabold text-amber-200 shrink-0">${formatBioNumber(rg.bio)} (${formatPercent(pct)})</span>
              </div>
              <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-cyan-400 to-purple-400 rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    const constBox = document.getElementById('srRepConstellationSvgBox');
    if (constBox) {
      if (regionList.length === 0) {
        constBox.innerHTML = `<span class="text-slate-300 text-[10.5px]">Tidak ada data konstelasi</span>`;
      } else {
        const W = 520;
        const H = 196;
        const cx = W / 2;
        const cy = H / 2;
        const regs = regionList.slice(0, 6);
        const whs = whList.slice(0, 8);

        const regNodes = regs.map((rg, i) => {
          const angle = (i / regs.length) * Math.PI * 2 - Math.PI / 2;
          const rx = cx + Math.cos(angle) * 115;
          const ry = cy + Math.sin(angle) * 52;
          return { ...rg, x: rx, y: ry };
        });

        const whNodes = whs.map((wh, i) => {
          const angle = (i / whs.length) * Math.PI * 2 - Math.PI / 3;
          const wx = cx + Math.cos(angle) * 205;
          const wy = cy + Math.sin(angle) * 74;
          return { ...wh, x: wx, y: wy };
        });

        const linesSvg = [
          ...regNodes.map(rn => `<line x1="${cx}" y1="${cy}" x2="${rn.x.toFixed(1)}" y2="${rn.y.toFixed(1)}" stroke="rgba(103, 232, 249, 0.65)" stroke-width="1.5" class="sr-flow-line" />`),
          ...whNodes.map(wn => {
            const parent = regNodes.find(rn => (regWhMap[rn.name] || new Set()).has(wn.name)) || regNodes[0];
            return `<line x1="${parent.x.toFixed(1)}" y1="${parent.y.toFixed(1)}" x2="${wn.x.toFixed(1)}" y2="${wn.y.toFixed(1)}" stroke="rgba(192, 132, 252, 0.5)" stroke-width="1.1" />`;
          })
        ].join('');

        const regCircles = regNodes.map(rn => {
          const pct = sumBio > 0 ? ((rn.bio / baseTotal) * 100).toFixed(1) : '0';
          return `
            <g transform="translate(${rn.x.toFixed(1)}, ${rn.y.toFixed(1)})">
              <circle r="13" fill="rgba(34, 211, 238, 0.25)" stroke="#67E8F9" stroke-width="1.5" />
              <circle r="6" fill="#06B6D4" />
              <text x="15" y="-1" font-size="8.8" font-weight="800" fill="#FFFFFF">${rn.name}</text>
              <text x="15" y="8.5" font-size="7.8" font-family="monospace" font-weight="700" fill="#67E8F9">${formatBioNumber(rn.bio)} (${pct}%)</text>
            </g>
          `;
        }).join('');

        const whCircles = whNodes.map(wn => {
          const pct = sumBio > 0 ? ((wn.bio / baseTotal) * 100).toFixed(0) : '0';
          return `
            <g transform="translate(${wn.x.toFixed(1)}, ${wn.y.toFixed(1)})">
              <circle r="7.5" fill="rgba(192, 132, 252, 0.25)" stroke="#C084FC" stroke-width="1.1" />
              <circle r="3.5" fill="#E879F9" />
              <text x="10" y="3" font-size="7.8" font-weight="700" fill="#E2E8F0">${wn.name.slice(0, 12)} (${pct}%)</text>
            </g>
          `;
        }).join('');

        constBox.innerHTML = `
          <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
            <defs>
              <radialGradient id="srRadarSweepGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="rgba(34, 211, 238, 0.28)" />
                <stop offset="100%" stop-color="rgba(34, 211, 238, 0)" />
              </radialGradient>
            </defs>
            <ellipse cx="${cx}" cy="${cy}" rx="115" ry="52" fill="none" stroke="rgba(103, 232, 249, 0.25)" stroke-dasharray="4 4" />
            <ellipse cx="${cx}" cy="${cy}" rx="205" ry="74" fill="none" stroke="rgba(192, 132, 252, 0.2)" stroke-dasharray="4 4" />
            <g class="sr-radar-sweep" style="transform-origin:${cx}px ${cy}px;">
              <path d="M ${cx} ${cy} L ${cx + 190} ${cy - 40} A 195 62 0 0 1 ${cx + 190} ${cy + 40} Z" fill="url(#srRadarSweepGrad)" />
            </g>
            ${linesSvg}
            ${whCircles}
            ${regCircles}
            <g transform="translate(${cx}, ${cy})">
              <circle r="25" fill="rgba(34, 211, 238, 0.25)" stroke="#67E8F9" stroke-width="1.8" />
              <circle r="18" fill="#082F49" stroke="#22D3EE" stroke-width="1.4" />
              <text y="-1" text-anchor="middle" font-size="7.8" font-family="monospace" font-weight="800" fill="#FFFFFF">${formatBioNumber(sumBio)}</text>
              <text y="8.5" text-anchor="middle" font-size="5.8" font-weight="700" fill="#BAE6FD">BIO</text>
            </g>
          </svg>
        `;
      }
    }

    // SLIDE 4: DETAIL ANALYSIS BY BRAND ALL
    const allBrdCountLbl = document.getElementById('srRepAllBrandCountLabel');
    if (allBrdCountLbl) allBrdCountLbl.textContent = `${allBrandList.length} Active Brands`;

    const s4TopName = document.getElementById('srRepS4TopBrandName');
    const s4TopVal = document.getElementById('srRepS4TopBrandVal');
    const s4RiseName = document.getElementById('srRepS4RiseBrandName');
    const s4RiseVal = document.getElementById('srRepS4RiseBrandVal');
    const s4DropName = document.getElementById('srRepS4DropBrandName');
    const s4DropVal = document.getElementById('srRepS4DropBrandVal');

    if (allBrandList.length > 0) {
      const b1 = allBrandList[0];
      const b1Pct = sumBio > 0 ? (b1.bio / baseTotal) * 100 : 0;
      if (s4TopName) s4TopName.textContent = b1.name;
      if (s4TopVal) s4TopVal.textContent = `${formatBioNumber(b1.bio)} Bio (${formatPercent(b1Pct)}) • ${Math.round(b1.pack).toLocaleString('id-ID')} Pack`;
    } else {
      if (s4TopName) s4TopName.textContent = '-';
      if (s4TopVal) s4TopVal.textContent = '0,00 Bio (0%)';
    }

    if (topRisingBrand) {
      if (s4RiseName) s4RiseName.textContent = `#${topRisingBrand.rank} ${topRisingBrand.brand}`;
      if (s4RiseVal) {
        s4RiseVal.textContent = topRisingBrand.isSingleDay
          ? `${formatBioNumber(topRisingBrand.total)} Bio`
          : `+${formatBioNumber(topRisingBrand.delta)} Bio (+${Math.min(999, topRisingBrand.growthPct).toFixed(1)}%)`;
      }
    } else {
      if (s4RiseName) s4RiseName.textContent = '-';
      if (s4RiseVal) s4RiseVal.textContent = '-';
    }

    if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
      if (s4DropName) s4DropName.textContent = `#${topDecliningBrand.rank} ${topDecliningBrand.brand}`;
      if (s4DropVal) {
        s4DropVal.textContent = `${formatBioNumber(topDecliningBrand.delta)} Bio (-${Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(1)}%)`;
      }
    } else {
      if (s4DropName) s4DropName.textContent = '-';
      if (s4DropVal) s4DropVal.textContent = '-';
    }

    const allBrandBox = document.getElementById('srRepAllBrandListBox');
    if (allBrandBox) {
      if (allBrandList.length === 0) {
        allBrandBox.innerHTML = `<div class="text-slate-300 text-[10.5px] text-center py-8">Tidak ada data Brand</div>`;
      } else {
        allBrandBox.innerHTML = allBrandList.map((b, idx) => {
          const pct = sumBio > 0 ? (b.bio / baseTotal) * 100 : 0;
          const isTspm = String(b.factory).toUpperCase() === 'TSPM';
          const badgeCls = isTspm
            ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
            : 'bg-amber-500/20 text-amber-200 border-amber-400/50';
          const barCls = isTspm
            ? 'bg-gradient-to-r from-cyan-400 to-blue-400'
            : 'bg-gradient-to-r from-amber-400 to-orange-400';

          let trendTag = '';
          if (!b.isSingleDay && b.delta !== 0) {
            trendTag = b.delta > 0
              ? `<span class="text-emerald-300 font-mono text-[9px] font-bold">▲+${formatBioNumber(b.delta)}</span>`
              : `<span class="text-rose-300 font-mono text-[9px] font-bold">▼${formatBioNumber(b.delta)}</span>`;
          }

          return `
            <div class="bg-slate-900/65 border border-cyan-500/25 rounded-md px-2.5 py-1 flex items-center gap-2 text-[10px]">
              <span class="w-6 font-mono font-extrabold text-cyan-200/80 shrink-0">#${idx + 1}</span>
              <span class="w-44 font-extrabold text-white truncate shrink-0" title="${b.name}">${b.name}</span>
              <span class="px-1.5 py-0 text-[8px] font-extrabold border rounded-xs shrink-0 ${badgeCls}">${b.factory}</span>
              <div class="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full ${barCls} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
              ${trendTag}
              <span class="w-16 text-right font-mono text-slate-300 text-[9.5px] shrink-0">${Math.round(b.pack).toLocaleString('id-ID')} Pk</span>
              <span class="w-24 text-right font-mono font-black text-amber-300 shrink-0">${formatBioNumber(b.bio)} (${formatPercent(pct)})</span>
            </div>
          `;
        }).join('');
      }
    }
  }

  // =========================================================================
  // RENDER GRAFIK DASHBOARD UTAMA (3D/4D LIGHT HOLOGRAM)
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
    const holoPeriodPill = document.getElementById('srRepHoloPeriodPill');
    const periodHtml = `<span>📅</span><span>${dispFrom} - ${dispTo} (${dayCount}d)</span>`;
    if (periodPill) periodPill.innerHTML = periodHtml;
    if (holoPeriodPill) holoPeriodPill.innerHTML = periodHtml;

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
          ? 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-mono font-extrabold text-[9.5px]'
          : 'px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 font-mono font-extrabold text-[9.5px]';
        ytdBadge.textContent = `YTD ${curYr}: ${formatBioNumber(curVal)} vs ${prvYr}: ${formatBioNumber(prvVal)} (${pctStr})`;
      } else {
        ytdBadge.className = 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-mono font-extrabold text-[9.5px]';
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
            <div class="text-[8.5px] font-bold text-cyan-100/80 uppercase">PARTNER</div>
            <div class="font-mono font-extrabold text-[11px] text-amber-300">${formatPercent(pctPartner)}</div>
          </div>

          <svg viewBox="0 0 42 42" class="w-[86px] h-[86px] shrink-0">
            <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="rgba(148,163,184,0.22)" stroke-width="5.2"></circle>
            ${factoryTotal > 0 ? `
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#FBBF24" stroke-width="5.2"
                stroke-dasharray="${partnerDash.toFixed(2)} ${(100 - partnerDash).toFixed(2)}"
                stroke-dashoffset="${(25 - tspmDash).toFixed(2)}"></circle>
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#38BDF8" stroke-width="5.2"
                stroke-dasharray="${tspmDash.toFixed(2)} ${(100 - tspmDash).toFixed(2)}"
                stroke-dashoffset="25"></circle>
            ` : ''}
            <text x="21" y="20.2" text-anchor="middle" font-size="6.2" font-family="monospace" font-weight="800" fill="#FFFFFF">${formatBioNumber(sumBio)}</text>
            <text x="21" y="26" text-anchor="middle" font-size="3.3" font-weight="700" fill="#BAE6FD">TOTAL BIO</text>
          </svg>

          <div class="text-left leading-tight shrink-0">
            <div class="text-[8.5px] font-bold text-cyan-100/80 uppercase">TSPM</div>
            <div class="font-mono font-extrabold text-[11px] text-cyan-300">${formatPercent(pctTspm)}</div>
          </div>
        </div>
      `;
    }

    // 1B. CONTRIBUTION BY CH / CHANNEL
    const chBox = document.getElementById('srRepChannelBarsBox');
    if (chBox) {
      if (!Array.isArray(chList) || chList.length === 0) {
        chBox.innerHTML = `<div class="text-slate-300">-</div>`;
      } else {
        const chColors = ['bg-cyan-400', 'bg-amber-400', 'bg-emerald-400', 'bg-purple-400'];
        chBox.innerHTML = chList.slice(0, 4).map((c, idx) => {
          const pct = sumBio > 0 ? (c.bio / sumBio) * 100 : 0;
          const barC = chColors[idx % chColors.length];
          return `
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-16 font-bold text-slate-100 truncate shrink-0" title="${c.name}">${c.name}</span>
              <div class="flex-1 h-2 bg-slate-900/80 rounded-full overflow-hidden">
                <div class="h-full ${barC} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
              <span class="font-mono font-bold text-white shrink-0">${formatBioNumber(c.bio)}</span>
              <span class="w-9 text-right font-mono text-cyan-200/80 shrink-0">(${pct.toFixed(0)}%)</span>
            </div>
          `;
        }).join('');
      }
    }

    // 2. VOLUME & SHARE BY BRAND FAMILY
    const brandBox = document.getElementById('srRepBrandChartBox');
    if (brandBox) {
      const famG = familyGrowthMap || {};
      const items = [
        { name: 'ESSE', group: 'TSPM', val: sumEsse, barColor: 'bg-gradient-to-r from-cyan-400 to-blue-400', badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
        { name: 'WIN', group: 'PARTNER', val: sumWin, barColor: 'bg-gradient-to-r from-amber-400 to-yellow-300', badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
        { name: 'CLIMAX', group: 'PARTNER', val: sumClimax, barColor: 'bg-gradient-to-r from-amber-400 to-yellow-300', badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
        { name: 'JUARA', group: 'TSPM', val: sumJuara, barColor: 'bg-gradient-to-r from-cyan-400 to-blue-400', badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
        { name: 'OTHER TSPM', group: 'TSPM', val: sumOtherTspm, barColor: 'bg-gradient-to-r from-cyan-400 to-blue-400', badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
        { name: 'OTHER PARTNER', group: 'PARTNER', val: sumOtherPartner, barColor: 'bg-gradient-to-r from-orange-400 to-amber-300', badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' }
      ];
      const baseTotal = sumBio || 1;
      brandBox.innerHTML = items.map(it => {
        const pct = sumBio > 0 ? (it.val / baseTotal) * 100 : 0;
        const pctText = pct > 0 && pct < 1 ? '(<1%)' : `(${Math.round(pct)}%)`;
        const gInfo = famG[it.name];
        let dirTag = '';
        if (gInfo && sortedDates.length >= 2) {
          if (gInfo.delta > 0) {
            dirTag = `<span class="text-[9px] font-extrabold text-emerald-300 shrink-0">▲</span>`;
          } else if (gInfo.delta < 0) {
            dirTag = `<span class="text-[9px] font-extrabold text-rose-300 shrink-0">▼</span>`;
          }
        }
        return `
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-[148px] flex items-center gap-1.5 shrink-0 min-w-0">
              <span class="font-extrabold text-white truncate text-[10.5px]" title="${it.name}">${it.name}</span>
              <span class="px-1.5 py-0 text-[8.5px] font-extrabold border rounded-xs leading-tight shrink-0 ${it.badgeCls}">${it.group}</span>
              ${dirTag}
            </div>
            <div class="flex-1 h-2.5 bg-slate-900/80 rounded-full overflow-hidden">
              <div class="h-full ${it.barColor} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="w-14 text-right font-mono font-extrabold text-white text-[10.5px] shrink-0">${formatBioNumber(it.val)}</span>
            <span class="w-9 text-right font-mono text-cyan-200/80 text-[9.5px] shrink-0">${pctText}</span>
          </div>
        `;
      }).join('');
    }

    // 3. GRAFIK TREN HOLOGRAM BERCAHAYA
    const dailyBox = document.getElementById('srRepDailyChartBox');
    const trendLbl = document.getElementById('srRepTrendRangeLabel');
    const buckets = trendData.buckets;

    if (dailyBox) {
      if (buckets.length === 0) {
        if (trendLbl) trendLbl.textContent = '-';
        dailyBox.innerHTML = `<span class="text-[10px] text-slate-300">Tidak ada data tren</span>`;
      } else {
        const unitTag = { DAY: 'Harian', WEEK: 'Mingguan', MONTH: 'Bulanan', QUARTER: 'Kuartalan' }[trendData.mode] || '';
        if (trendLbl) trendLbl.textContent = `${buckets.length} ${unitTag}`;

        const n = buckets.length;
        const rawMax = Math.max(...buckets.map(b => b.val || 0), 1);
        const stepUnit = rawMax <= 10 ? 2 : (rawMax <= 50 ? 10 : (rawMax <= 200 ? 50 : (rawMax <= 1000 ? 250 : 1000)));
        const yMax = Math.ceil(rawMax / stepUnit) * stepUnit;
        const yTicks = [0, Math.round(yMax / 2), yMax];

        const svgW = Math.max(360, n * 42);
        const svgH = 136;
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
            <line x1="${padLeft}" y1="${gy.toFixed(1)}" x2="${svgW - padRight}" y2="${gy.toFixed(1)}" stroke="rgba(103,232,249,0.18)" stroke-width="0.9" />
            <text x="${padLeft - 5}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-size="8.2" font-family="monospace" font-weight="700" fill="#BAE6FD">${tVal}</text>
          `;
        }).join('');

        const barsSvg = points.map(p => `
          <rect x="${(p.cx - barW / 2).toFixed(1)}" y="${p.cy.toFixed(1)}" width="${barW.toFixed(1)}" height="${p.barH.toFixed(1)}"
            rx="2" fill="url(#srHoloBarGrad)" stroke="rgba(103, 232, 249, 0.45)" stroke-width="0.7">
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
          ? `<path d="${areaPath}" fill="url(#srHoloTrendAreaGrad)" />`
          : '';

        const lineSvg = smoothPath
          ? `<path d="${smoothPath}" fill="none" stroke="#67E8F9" stroke-width="2.2" stroke-linecap="round" />`
          : '';

        const dotsSvg = points.map(p => `
          <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="2.8" fill="#FFFFFF" stroke="#22D3EE" stroke-width="1.3">
            <title>${p.fullLabel}: ${p.shortBio} Bio</title>
          </circle>
        `).join('');

        const valueLabelsSvg = points.map(p => {
          if (n > 22 && p.idx % 2 !== 0 && p.idx !== n - 1) return '';
          const labelY = Math.max(10, p.cy - 6);
          return `<text x="${p.cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="8.2" font-family="monospace" font-weight="800" fill="#FFFFFF">${p.shortBio}</text>`;
        }).join('');

        const periodLabelsSvg = points.map(p => {
          const showLbl = (p.idx % labelStep === 0) || (p.idx === n - 1);
          if (!showLbl) return '';
          return `<text x="${p.cx.toFixed(1)}" y="${svgH - 4}" text-anchor="middle" font-size="8.5" font-family="monospace" font-weight="700" fill="#BAE6FD">${p.shortLabel}</text>`;
        }).join('');

        dailyBox.innerHTML = `
          <svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none" class="w-full h-full overflow-visible">
            <defs>
              <linearGradient id="srHoloBarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="rgba(103, 232, 249, 0.38)" />
                <stop offset="100%" stop-color="rgba(56, 189, 248, 0.08)" />
              </linearGradient>
              <linearGradient id="srHoloTrendAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="rgba(34, 211, 238, 0.35)" />
                <stop offset="65%" stop-color="rgba(251, 191, 36, 0.14)" />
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

    renderSlidesDetailPanels(metrics);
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

  async function loadManifestIfNeeded(forceRefresh = false) {
    if (!forceRefresh && srState.manifestMonths !== null) return srState.manifestMonths;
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

  async function resolveLatestAvailableDataDate(forceRefresh = false) {
    if (!forceRefresh && srState.latestDataDateIso) return srState.latestDataDateIso;
    const months = await loadManifestIfNeeded(forceRefresh);
    if (!Array.isArray(months) || months.length === 0) {
      srState.latestDataDateIso = getTodayIsoString();
      return srState.latestDataDateIso;
    }

    for (let mIdx = months.length - 1; mIdx >= 0; mIdx--) {
      const candidateMonthKey = months[mIdx];
      const rows = await fetchSingleMonthJson(candidateMonthKey);
      let maxIso = '';
      for (let i = 0; i < rows.length; i++) {
        const dIso = toIsoDateComparable(rows[i]);
        if (dIso && /^\d{4}-\d{2}-\d{2}$/.test(dIso) && dIso > maxIso) {
          maxIso = dIso;
        }
      }
      if (maxIso) {
        srState.latestDataDateIso = maxIso;
        return srState.latestDataDateIso;
      }
    }

    srState.latestDataDateIso = `${months[months.length - 1]}-01`;
    return srState.latestDataDateIso;
  }

  async function fetchMonthlyRecordsForRange(dateFromIso, dateToIso, updateOverlay = false, skipOptionsRebuild = false) {
    await loadManifestIfNeeded(false);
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
      await fetchMonthlyRecordsForRange(dateFrom, dateTo, false, false);
    } catch (_) {}
  };

  window.resetSalesDetailViewState = function () {
    window.stopSalesVoiceAnalysis(false);
    srState.filteredRecords = [];
    srState.loadedCount = 0;
    srState.hasQueried = false;
    srState.lastMetrics = null;
    srState.lastVRange = { start: -1, end: -1, total: -1 };
    showLoadingOverlay(false);

    window.switchDashboardSlide(1, false, false);
    window.setBioSalesDashboardVisible(false, false);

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
      chList: [], regionList: [], whList: [], regWhMap: {}, allBrandList: []
    });

    updateTableHeaderStatusAndRender(true);
  };

  window.runSalesReportInquiry = async function (appendMore = false) {
    injectSalesReportSection();
    ensureWakeupAudioEl();
    prewarmSpeechEngine();
    window.stopSalesVoiceAnalysis(false);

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
        srState.loadedCount = nextLoaded;
        setRetrieveProgress(100, nextLoaded, srState.filteredRecords.length, 'Data Retrieved!');

        updateTableHeaderStatusAndRender(false, () => {
          showLoadingOverlay(false);
          requestAnimationFrame(() => playRetrieveDoneWakeup());
        });
        return;
      }

      const recordsPool = await fetchMonthlyRecordsForRange(dateFrom, dateTo, true, false);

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
      const brandMetaMap = {};
      const whDailyMap = {};
      const whMetaMap = {};
      const regDailyMap = {};
      const regMetaMap = {};
      const chBioMap = {};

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
          if (!regDailyMap[rReg]) regDailyMap[rReg] = {};
          if (!regMetaMap[rReg]) regMetaMap[rReg] = { pack: 0, amt: 0, trx: 0, whSet: new Set() };
          if (rowIsoDate) regDailyMap[rReg][rowIsoDate] = (regDailyMap[rReg][rowIsoDate] || 0) + bio;
          regMetaMap[rReg].pack += qty;
          regMetaMap[rReg].amt += amt;
          regMetaMap[rReg].trx += 1;
          if (rWh && rWh !== '-') regMetaMap[rReg].whSet.add(rWh);
        }

        if (rWh && rWh !== '-') {
          if (!whDailyMap[rWh]) whDailyMap[rWh] = {};
          if (!whMetaMap[rWh]) whMetaMap[rWh] = { pack: 0, amt: 0, trx: 0 };
          if (rowIsoDate) whDailyMap[rWh][rowIsoDate] = (whDailyMap[rWh][rowIsoDate] || 0) + bio;
          whMetaMap[rWh].pack += qty;
          whMetaMap[rWh].amt += amt;
          whMetaMap[rWh].trx += 1;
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
      const chList = Object.keys(chBioMap).map(k => ({ name: k, bio: chBioMap[k] })).sort((a, b) => b.bio - a.bio);
      const allBrandList = computeEntityTrends(brandDailyMap, brandMetaMap, sortedDates);
      const whList = computeEntityTrends(whDailyMap, whMetaMap, sortedDates);
      const regionList = computeEntityTrends(regDailyMap, regMetaMap, sortedDates);

      const regWhMap = {};
      Object.keys(regMetaMap).forEach(rg => {
        regWhMap[rg] = regMetaMap[rg].whSet || new Set();
      });

      const { topRisingBrand, topDecliningBrand, familyGrowthMap } = computeTop10BrandTrends(allBrandList, sortedDates);

      const ytdYear = dateTo.slice(0, 4);
      const ytdPrevYear = String(Number(ytdYear) - 1);
      const ytdStartIso = `${ytdYear}-01-01`;
      const lyStartIso = `${ytdPrevYear}-01-01`;
      const lyEndIso = `${ytdPrevYear}${dateTo.slice(4)}`;

      const ytdCacheKey = JSON.stringify({
        dateTo,
        wh: Array.from(filterCtx.selWh).sort(),
        ch: Array.from(filterCtx.selCh).sort(),
        reg: Array.from(filterCtx.selReg).sort(),
        fac: Array.from(filterCtx.selFactory).sort(),
        brd: Array.from(filterCtx.selBrand).sort(),
        fam: Array.from(filterCtx.selFam).sort(),
        custQ: filterCtx.custQ,
        compQ: filterCtx.compQ
      });

      let ytdBio = 0;
      let ytdLastYearBio = 0;

      if (srState.ytdResultCache[ytdCacheKey]) {
        ytdBio = srState.ytdResultCache[ytdCacheKey].ytdBio;
        ytdLastYearBio = srState.ytdResultCache[ytdCacheKey].ytdLastYearBio;
      } else {
        setRetrieveProgress(82, srState.filteredRecords.length, srState.filteredRecords.length, `Menghitung YTD ${ytdYear} vs ${ytdPrevYear}...`);

        const [ytdCurrPool, ytdPrevPool] = await Promise.all([
          dateFrom === ytdStartIso ? Promise.resolve(recordsPool) : fetchMonthlyRecordsForRange(ytdStartIso, dateTo, false, true),
          fetchMonthlyRecordsForRange(lyStartIso, lyEndIso, false, true)
        ]);

        for (let i = 0; i < ytdCurrPool.length; i++) {
          const row = ytdCurrPool[i];
          if (!matchesAttributeFilters(row, filterCtx)) continue;
          const rIso = toIsoDateComparable(row);
          if (rIso && rIso >= ytdStartIso && rIso <= dateTo) {
            ytdBio += Number(row['Bio']) || 0;
          }
        }

        for (let i = 0; i < ytdPrevPool.length; i++) {
          const row = ytdPrevPool[i];
          if (!matchesAttributeFilters(row, filterCtx)) continue;
          const rIso = toIsoDateComparable(row);
          if (rIso && rIso >= lyStartIso && rIso <= lyEndIso) {
            ytdLastYearBio += Number(row['Bio']) || 0;
          }
        }

        srState.ytdResultCache[ytdCacheKey] = { ytdBio, ytdLastYearBio };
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
        chList, regionList, whList, regWhMap, allBrandList
      };

      renderUnifiedAnalyticsCharts(srState.lastMetrics);

      srState.loadedCount = initialSliceCount;

      updateTableHeaderStatusAndRender(true, () => {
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

    const latestDateIso = await resolveLatestAvailableDataDate(true);
    window.resetSalesDetailViewState();

    await fetchMonthlyRecordsForRange(latestDateIso, latestDateIso, false, false);
  };

  window.openSalesmanSalesDetailView = window.__mountSalesmanDetailViewImpl;
})();
