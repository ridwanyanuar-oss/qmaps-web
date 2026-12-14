// =========================================================================
// QMAPS MODULE: ANALYTICAL ASSISTANT & PREDICTIVE ENGINE (PROPORTIONAL SLIDE 2)
// File: qmaps/js/analytical-assistant.js
// =========================================================================
(function () {
  window.__QMAPS_ANALYTICAL_ASSISTANT_LOADED__ = true;

  const aaState = {
    isShown: false,
    activeSlide: 1,
    isSpeaking: false,
    isPaused: false,
    voiceSessionToken: 0,
    voiceRafId: null,
    manualSlideOverride: false,
    isRecordingVideo: false,
    lastRecordedImageBlob: null,
    lastRecordedVideoBlob: null,
    lastRecordedVideoExt: 'webm',
    currentPayload: null
  };

  const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const MONTH_SHORT_ID = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
  ];

  const FAM_PALETTE = {
    'ESSE': { hex: '#38BDF8', badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
    'WIN': { hex: '#FBBF24', badge: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
    'CLIMAX': { hex: '#FB923C', badge: 'bg-orange-500/20 text-orange-200 border-orange-400/50' },
    'JUARA': { hex: '#60A5FA', badge: 'bg-blue-500/20 text-blue-200 border-blue-400/50' },
    'OTHER TSPM': { hex: '#2DD4BF', badge: 'bg-teal-500/20 text-teal-200 border-teal-400/50' },
    'OTHER PARTNER': { hex: '#FACC15', badge: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/50' }
  };

  // =========================================================================
  // 1. PREDICTIVE ANALYTICS ENGINE (PUSAT RUMUS PREDIKSI)
  // =========================================================================
  const PREDICTIVE_ENGINE = {
    countWorkingDays(year, month1Based, upToDay = null) {
      const daysInMonth = new Date(year, month1Based, 0).getDate();
      const limitDay = upToDay !== null ? Math.min(daysInMonth, Math.max(1, upToDay)) : daysInMonth;
      let wdCount = 0;
      for (let d = 1; d <= limitDay; d++) {
        const dow = new Date(year, month1Based - 1, d).getDay();
        if (dow !== 0) wdCount++;
      }
      return { wdCount, daysInMonth };
    },

    calculateEomProjection(dateToIso, mtdBio, dailyBioMap) {
      const [yr, mo, dy] = dateToIso.split('-').map(Number);
      const { wdCount: totalWD } = this.countWorkingDays(yr, mo, null);
      const { wdCount: elapsedWD } = this.countWorkingDays(yr, mo, dy);
      const remainingWD = Math.max(0, totalWD - elapsedWD);
      const isFullMonth = elapsedWD >= totalWD;

      const safeElapsed = Math.max(1, elapsedWD);
      const avgPerWd = mtdBio / safeElapsed;

      const monthPrefix = dateToIso.slice(0, 7);
      const monthDates = Object.keys(dailyBioMap || {})
        .filter(d => d.startsWith(monthPrefix) && d <= dateToIso)
        .sort();
      const recentDates = monthDates.slice(-3);
      const recentAvg = recentDates.length > 0
        ? recentDates.reduce((acc, d) => acc + (dailyBioMap[d] || 0), 0) / recentDates.length
        : avgPerWd;

      const baselineEom = isFullMonth ? mtdBio : (avgPerWd * totalWD);
      const momentumEom = isFullMonth ? mtdBio : (mtdBio + recentAvg * remainingWD);

      return {
        monthName: `${MONTH_NAMES_ID[mo - 1]} ${yr}`,
        elapsedWD,
        totalWD,
        remainingWD,
        isFullMonth,
        mtdBio,
        avgPerWd,
        recentAvg,
        projectedBio: baselineEom,
        momentumProjectedBio: momentumEom,
        momentumDeltaPct: baselineEom > 0 ? ((momentumEom - baselineEom) / baselineEom) * 100 : 0
      };
    }
  };

  window.QmapsPredictiveEngine = PREDICTIVE_ENGINE;

  // =========================================================================
  // 2. FORMATTER, URUTAN WAREHOUSE & TREND SERIES HELPER
  // =========================================================================
  function normalizeWhKey(whRaw) {
    return String(whRaw || '')
      .toUpperCase()
      .replace(/^AMO[\s_-]+/i, '')
      .replace(/[_\s-]+WH$/i, '')
      .replace(/[^A-Z0-9]/g, '')
      .trim();
  }

  function getWarehouseSortRank(whRaw) {
    const norm = normalizeWhKey(whRaw);
    if (norm.includes('BANJARMASIN')) return 1;
    if (norm.includes('BATULICIN')) return 2;
    if (norm.includes('HULUSUNGAI')) return 3;
    if (norm === 'KA' || norm.startsWith('KA')) return 4;
    return 99;
  }

  function sortWarehousesByPriority(list) {
    return [...(list || [])].sort((a, b) => {
      const rA = getWarehouseSortRank(a.name);
      const rB = getWarehouseSortRank(b.name);
      if (rA !== rB) return rA - rB;
      return (b.bio || 0) - (a.bio || 0);
    });
  }

  function formatBioNumber(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatPercent(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  }

  function formatIsoToSlash(isoStr) {
    if (!isoStr || !isoStr.includes('-')) return '-';
    const [y, m, d] = isoStr.split('-');
    return `${d}/${m}/${y}`;
  }

  function formatIndonesianFullDate(isoDate) {
    if (!isoDate || !isoDate.includes('-')) return isoDate;
    const [y, m, d] = isoDate.split('-');
    return `${Number(d)} ${MONTH_NAMES_ID[Number(m) - 1] || m} ${y}`;
  }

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

  function formatDodBadgeHtml(item) {
    if (!item || !item.hasDod) return `<span class="text-slate-400 text-[9px]">-</span>`;
    const sign = item.dodDelta >= 0 ? '+' : '';
    const cls = item.dodDelta >= 0 ? 'text-emerald-300' : 'text-rose-300';
    const arrow = item.dodDelta >= 0 ? '▲' : '▼';
    return `<span class="${cls} font-bold text-[9px]">${arrow}${sign}${formatBioNumber(item.dodDelta)} (${sign}${item.dodPct.toFixed(0)}%)</span>`;
  }

  function buildMultiSliceDonutSvg(slices, centerTopText, centerSubText, sizePx = 76) {
    const r = 15.9155;
    let cumulativePct = 0;
    const activeSlices = (slices || []).filter(s => s.pct > 0.05);

    const circlesSvg = activeSlices.map(s => {
      const dash = s.pct;
      const offset = 25 - cumulativePct;
      cumulativePct += dash;
      return `<circle cx="21" cy="21" r="${r}" fill="transparent" stroke="${s.color}" stroke-width="5.5"
        stroke-dasharray="${dash.toFixed(2)} ${(100 - dash).toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"></circle>`;
    }).join('');

    return `
      <svg viewBox="0 0 42 42" style="width:${sizePx}px;height:${sizePx}px;" class="shrink-0">
        <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="rgba(148,163,184,0.18)" stroke-width="5.5"></circle>
        ${circlesSvg}
        <text x="21" y="20.2" text-anchor="middle" font-size="6.1" font-weight="800" fill="#FFFFFF">${centerTopText}</text>
        <text x="21" y="25.8" text-anchor="middle" font-size="3.1" font-weight="700" fill="#BAE6FD">${centerSubText}</text>
      </svg>
    `;
  }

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

  function buildAggregatedTrendSeries(dailyBioMap, dateFromIso, dateToIso, eomProj = null, fixedDateKeys = null) {
    const startIso = dateFromIso || '';
    const endIso = dateToIso || startIso;
    const [sY, sM] = startIso.split('-').map(Number);
    const [eY, eM] = endIso.split('-').map(Number);
    const monthSpan = (sY && sM && eY && eM) ? ((eY - sY) * 12 + (eM - sM) + 1) : 1;

    let mode = 'DAY';
    if (monthSpan >= 24) mode = 'YEAR';
    else if (monthSpan >= 12) mode = 'QUARTER';
    else if (monthSpan >= 3) mode = 'MONTH';
    else if (monthSpan === 2) mode = 'WEEK';

    const sortedDates = fixedDateKeys || Object.keys(dailyBioMap || {}).sort();
    const bucketMap = {};

    sortedDates.forEach(d => {
      const val = (dailyBioMap && dailyBioMap[d]) || 0;
      const [y, m] = d.split('-');
      const mIdx = Number(m) - 1;

      if (mode === 'YEAR') {
        if (!bucketMap[y]) bucketMap[y] = { key: y, shortLabel: y, fullLabel: `Tahun ${y}`, spokenLabel: `tahun ${y}`, val: 0 };
        bucketMap[y].val += val;
      } else if (mode === 'QUARTER') {
        const qNum = Math.floor(mIdx / 3) + 1;
        const key = `${y}-Q${qNum}`;
        if (!bucketMap[key]) bucketMap[key] = { key, shortLabel: `Q${qNum}'${y.slice(2)}`, fullLabel: `Q${qNum} ${y}`, spokenLabel: `kuartal ${qNum} tahun ${y}`, val: 0 };
        bucketMap[key].val += val;
      } else if (mode === 'MONTH') {
        const key = `${y}-${m}`;
        if (!bucketMap[key]) bucketMap[key] = { key, shortLabel: `${MONTH_SHORT_ID[mIdx]}'${y.slice(2)}`, fullLabel: `${MONTH_NAMES_ID[mIdx]} ${y}`, spokenLabel: `bulan ${MONTH_NAMES_ID[mIdx]} ${y}`, val: 0 };
        bucketMap[key].val += val;
      } else if (mode === 'WEEK') {
        const wk = getIsoWeekInfo(d);
        if (!bucketMap[wk.key]) bucketMap[wk.key] = { key: wk.key, shortLabel: wk.shortLabel, fullLabel: wk.fullLabel, spokenLabel: wk.spokenLabel, val: 0 };
        bucketMap[wk.key].val += val;
      } else {
        const ddmm = `${d.slice(8, 10)}/${m}`;
        const fullDate = d.split('-').reverse().join('/');
        bucketMap[d] = { key: d, shortLabel: ddmm, fullLabel: fullDate, spokenLabel: formatIndonesianFullDate(d), val };
      }
    });

    const buckets = Object.keys(bucketMap).sort().map(k => bucketMap[k]);
    let sequentialComp = null;

    if (buckets.length >= 2) {
      const prevB = buckets[buckets.length - 2];
      const currB = buckets[buckets.length - 1];

      if (mode === 'MONTH' && eomProj && !eomProj.isFullMonth) {
        const [pY, pM] = prevB.key.split('-').map(Number);
        const { wdCount: prevFullWd } = PREDICTIVE_ENGINE.countWorkingDays(pY, pM, null);
        const prevRunRate = prevB.val / Math.max(1, prevFullWd);
        const currRunRate = eomProj.avgPerWd;
        const deltaRr = currRunRate - prevRunRate;
        const pctRr = prevRunRate > 0 ? (deltaRr / prevRunRate) * 100 : 0;

        sequentialComp = {
          code: 'Run-Rate MoM (Unclosed Month)',
          isUnclosedRunRate: true,
          prevLabel: prevB.fullLabel,
          currLabel: `${currB.fullLabel} (${eomProj.elapsedWD}/${eomProj.totalWD} WD)`,
          prevSpoken: prevB.spokenLabel,
          currSpoken: `${currB.spokenLabel} yang belum tutup buku`,
          prevVal: prevRunRate,
          currVal: currRunRate,
          delta: deltaRr,
          pct: pctRr
        };
      } else {
        const delta = currB.val - prevB.val;
        const pct = prevB.val > 0 ? (delta / prevB.val) * 100 : (currB.val > 0 ? 100 : 0);
        const codeMap = {
          DAY: 'DoD (Day-over-Day)',
          WEEK: 'WoW (Week-over-Week)',
          MONTH: 'MoM (Month-over-Month)',
          QUARTER: 'QoQ (Quarter-over-Quarter)',
          YEAR: 'YoY (Year-over-Year)'
        };
        sequentialComp = {
          code: codeMap[mode] || 'PoP',
          isUnclosedRunRate: false,
          prevLabel: prevB.fullLabel,
          currLabel: currB.fullLabel,
          prevSpoken: prevB.spokenLabel,
          currSpoken: currB.spokenLabel,
          prevVal: prevB.val,
          currVal: currB.val,
          delta,
          pct
        };
      }
    }

    return { mode, buckets, sequentialComp, sortedDates };
  }

  // =========================================================================
  // 2B. WIDE LANDSCAPE TREND STRIP BUILDER (MEMANJANG KE SAMPING, BESAR & JELAS)
  // =========================================================================
  function buildWideTrendStripHtml(title, totalBio, sharePct, buckets, theme, isTotalAmo = false) {
    const n = buckets.length || 1;
    const rawMax = Math.max(...buckets.map(b => b.val || 0), 0.1);
    const yMax = rawMax * 1.26;

    const svgW = 640;
    const svgH = 74;
    const padLeft = 18;
    const padRight = 18;
    const padTop = 16;
    const padBottom = 15;
    const chartW = svgW - padLeft - padRight;
    const chartH = svgH - padTop - padBottom;
    const slotW = chartW / n;
    const barW = Math.min(26, Math.max(8, slotW * 0.44));
    const labelStep = n <= 16 ? 1 : (n <= 28 ? 2 : 3);
    const baseY = padTop + chartH;

    const points = buckets.map((b, idx) => {
      const val = b.val || 0;
      const cx = padLeft + idx * slotW + slotW / 2;
      const barH = Math.max(2, (val / yMax) * chartH);
      const cy = padTop + (chartH - barH);
      return { ...b, cx, cy, barH, shortBio: formatBioNumber(val), idx };
    });

    const barsSvg = points.map(p =>
      `<rect x="${(p.cx - barW / 2).toFixed(1)}" y="${p.cy.toFixed(1)}" width="${barW.toFixed(1)}" height="${p.barH.toFixed(1)}" rx="2.5" fill="${theme.barFill}" stroke="${theme.barStroke}" stroke-width="0.7" />`
    ).join('');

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

    const areaPath = smoothPath ? `${smoothPath} L ${points[points.length - 1].cx.toFixed(1)} ${baseY} L ${points[0].cx.toFixed(1)} ${baseY} Z` : '';
    const dotsSvg = points.map(p => `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="2.8" fill="#FFFFFF" stroke="${theme.stroke}" stroke-width="1.4" />`).join('');
    const valLabelsSvg = points.map(p => {
      const showVal = n <= 16 || p.idx === 0 || p.idx === n - 1 || p.idx % 2 === 0;
      return showVal
        ? `<text x="${p.cx.toFixed(1)}" y="${Math.max(10, p.cy - 4.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#FFFFFF">${p.shortBio}</text>`
        : '';
    }).join('');
    const xLabelsSvg = points.map(p =>
      ((p.idx % labelStep === 0) || (p.idx === n - 1))
        ? `<text x="${p.cx.toFixed(1)}" y="${svgH - 2}" text-anchor="middle" font-size="9" font-weight="700" fill="#BAE6FD">${p.shortLabel}</text>`
        : ''
    ).join('');

    const borderCls = isTotalAmo ? 'border-amber-400/70 bg-amber-950/30' : 'border-cyan-500/30 bg-slate-950/75';
    const titleCls = isTotalAmo ? 'text-amber-300' : 'text-cyan-200';
    const valCls = isTotalAmo ? 'text-amber-200' : 'text-white';

    return `
      <div class="border ${borderCls} rounded-lg px-2.5 py-1 flex items-center gap-2 min-w-0 min-h-0 overflow-hidden">
        <!-- Info Kiri Strip -->
        <div style="width:128px;" class="shrink-0 flex flex-col justify-center leading-tight">
          <div class="text-[10.5px] font-extrabold ${titleCls} truncate uppercase" title="${title}">${title}</div>
          <div class="text-[12.5px] font-black ${valCls} sr-num">${formatBioNumber(totalBio)} <span class="text-[9.5px] font-bold text-slate-300">Bio</span></div>
          <div class="text-[9px] font-bold ${isTotalAmo ? 'text-amber-300' : 'text-sky-300'}">Share: ${sharePct.toFixed(1).replace('.', ',')}%</div>
        </div>

        <!-- Grafik Memanjang ke Kanan -->
        <div class="flex-1 h-full min-w-0 flex items-center justify-center">
          <svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none" class="w-full h-full">
            <line x1="${padLeft}" y1="${(padTop + chartH / 2).toFixed(1)}" x2="${svgW - padRight}" y2="${(padTop + chartH / 2).toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-width="0.9" />
            <line x1="${padLeft}" y1="${baseY}" x2="${svgW - padRight}" y2="${baseY}" stroke="rgba(148,163,184,0.28)" stroke-width="1" />
            ${areaPath ? `<path d="${areaPath}" fill="${theme.areaFill}" />` : ''}
            ${barsSvg}
            ${smoothPath ? `<path d="${smoothPath}" fill="none" stroke="${theme.stroke}" stroke-width="2.1" stroke-linecap="round" />` : ''}
            ${dotsSvg}
            ${valLabelsSvg}
            ${xLabelsSvg}
          </svg>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 3. WEB AUDIO ENGINE (WOOSH, TOPIC CUES, WAKEUP & VIDEO RECORDING AUDIO)
  // =========================================================================
  let sharedAudioCtx = null;
  let recordingAudioDest = null;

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

  function connectNodeToOutput(node) {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    node.connect(ctx.destination);
    if (recordingAudioDest) {
      try { node.connect(recordingAudioDest); } catch (_) {}
    }
  }

  function playSlideWooshSfx() {
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = 0.20;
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
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(1550, now + dur * 0.65);
      filter.frequency.exponentialRampToValueAtTime(420, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + dur * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      connectNodeToOutput(gain);

      noise.start(now);
      noise.stop(now + dur + 0.02);
    } catch (_) {}
  }

  function playSubtleTopicCueSfx(stepIndex = 0) {
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const baseFreq = 587.33 + (stepIndex % 5) * 65;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      connectNodeToOutput(gain);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch (_) {}
  }

  function playWakeupEndSound() {
    try {
      const ctx = getSharedAudioContext();
      if (ctx) {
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
          connectNodeToOutput(gain);
          osc.start(now + n.start);
          osc.stop(now + n.start + n.dur + 0.02);
        });
      }
      const audioEl = document.getElementById('srWakeupSfx');
      if (audioEl) {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.volume = 0.85;
        audioEl.play().catch(() => {});
      }
    } catch (_) {}
  }

  // =========================================================================
  // 4. CSS & DOM INJECTION (PROPORTIONAL SLIDE 1 & SLIDE 2 VIEW-IN-FRAME)
  // =========================================================================
  function injectAssistantStyles() {
    if (document.getElementById('srRepHighlightStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'srRepHighlightStyles';
    styleEl.textContent = `
      #srRepHoloOverlay {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 45;
        display: none;
        flex-direction: column;
        justify-content: flex-start;
        gap: 6px;
        padding: 8px 12px 0 12px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        text-rendering: optimizeLegibility;
        background: radial-gradient(ellipse 80% 35% at 50% 100%, rgba(56, 189, 248, 0.24) 0%, rgba(14, 116, 144, 0.08) 45%, rgba(6, 14, 28, 0.26) 100%);
        backdrop-filter: blur(2.5px);
        -webkit-backdrop-filter: blur(2.5px);
        overflow: hidden;
        contain: layout paint;
      }
      #srRepHoloOverlay.is-open { display: flex; animation: srHoloFastFade 0.16s ease-out forwards; }
      @keyframes srHoloFastFade { from { opacity: 0; } to { opacity: 1; } }

      .sr-holo-topbar {
        background: linear-gradient(180deg, rgba(7, 17, 32, 0.90) 0%, rgba(10, 24, 44, 0.86) 100%);
        border: 1px solid rgba(56, 189, 248, 0.45);
        border-radius: 10px;
        padding: 5px 10px;
        box-shadow: 0 4px 18px rgba(2, 8, 20, 0.38);
      }
      .sr-holo-glass {
        position: relative;
        z-index: 2;
        background: linear-gradient(165deg, rgba(11, 26, 46, 0.87) 0%, rgba(7, 17, 32, 0.92) 100%);
        border: 1px solid rgba(56, 189, 248, 0.44);
        box-shadow: 0 6px 20px rgba(2, 8, 20, 0.34), inset 0 1px 0 rgba(186, 230, 253, 0.22);
      }
      .sr-num { font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }

      /* Slide 2 Custom Proportional Grid: Col 1 Lebar (33%) | Col 2 Ramping (26%) | Col 3 Region (41%) */
      #srRepSlide_2:not(.hidden) {
        display: grid;
        grid-template-columns: 33% 26% minmax(0, 1fr);
        gap: 10px;
      }
      @media (max-width: 1024px) {
        #srRepSlide_2:not(.hidden) {
          grid-template-columns: 1fr;
          overflow-y: auto;
        }
      }

      .sr-pres-item {
        transition: opacity 0.24s cubic-bezier(0.16, 1, 0.3, 1), transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.14s ease-out, box-shadow 0.14s ease-out;
      }
      #srRepHoloOverlay.sr-pres-mode .sr-pres-item:not(.sr-pres-revealed) {
        opacity: 0;
        transform: translateY(12px) scale(0.98);
        pointer-events: none;
      }
      #srRepHoloOverlay.sr-pres-mode .sr-pres-item.sr-pres-revealed {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      .sr-laser-active {
        z-index: 20 !important;
        border-color: #FB7185 !important;
        box-shadow: 0 0 0 1.5px rgba(251, 113, 133, 0.95), 0 0 18px rgba(244, 63, 94, 0.42) !important;
      }

      #srRepVoiceWaveStage {
        position: absolute;
        inset: 0;
        z-index: 15;
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }
      #srRepVoiceWaveStage.is-active { display: flex; animation: srHoloFastFade 0.2s ease-out forwards; }
      .sr-wave-bars {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 76px;
        padding: 14px 28px;
        border-radius: 999px;
        background: rgba(7, 18, 36, 0.88);
        border: 1px solid rgba(103, 232, 249, 0.6);
        box-shadow: 0 0 36px rgba(34, 211, 238, 0.38), inset 0 0 16px rgba(56, 189, 248, 0.22);
      }
      .sr-wave-bar {
        width: 5px;
        height: 16px;
        border-radius: 999px;
        background: linear-gradient(180deg, #67E8F9 0%, #38BDF8 50%, #818CF8 100%);
        animation: srVoiceWavePulse 0.85s ease-in-out infinite;
      }
      @keyframes srVoiceWavePulse {
        0%, 100% { height: 14px; opacity: 0.55; }
        50% { height: 54px; opacity: 1; }
      }

      .sr-projector-floor {
        position: relative;
        z-index: 3;
        width: 100%;
        height: 15px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        pointer-events: none;
        flex-shrink: 0;
      }
      .sr-projector-cone {
        width: 68%;
        height: 10px;
        background: conic-gradient(from 180deg at 50% 100%, transparent 125deg, rgba(125, 211, 252, 0.22) 162deg, rgba(224, 242, 254, 0.48) 180deg, rgba(125, 211, 252, 0.22) 198deg, transparent 235deg);
        filter: blur(2px);
      }
      .sr-projector-lens-bar {
        width: 34%;
        min-width: 240px;
        height: 3.5px;
        border-radius: 999px;
        background: linear-gradient(90deg, transparent 0%, #0284C7 18%, #7DD3FC 38%, #FFFFFF 50%, #7DD3FC 62%, #0284C7 82%, transparent 100%);
        box-shadow: 0 -3px 14px 2px rgba(56, 189, 248, 0.85), 0 -8px 26px 5px rgba(14, 165, 233, 0.45);
      }
      .sr-projector-housing {
        width: 38%;
        min-width: 270px;
        height: 4px;
        background: linear-gradient(180deg, #1E293B 0%, #090D16 100%);
        border-top: 1px solid rgba(148, 163, 184, 0.45);
        border-radius: 4px 4px 0 0;
      }

      /* Custom Thin Hologram Scrollbar (Anti-Terpotong) */
      #srRepHoloOverlay * {
        scrollbar-width: thin;
        scrollbar-color: rgba(56, 189, 248, 0.45) rgba(15, 23, 42, 0.35);
      }
      #srRepHoloOverlay *::-webkit-scrollbar {
        width: 4px;
        height: 4px;
      }
      #srRepHoloOverlay *::-webkit-scrollbar-track {
        background: rgba(15, 23, 42, 0.35);
        border-radius: 999px;
      }
      #srRepHoloOverlay *::-webkit-scrollbar-thumb {
        background: rgba(56, 189, 248, 0.5);
        border-radius: 999px;
      }
      #srRepHoloOverlay *::-webkit-scrollbar-thumb:hover {
        background: rgba(56, 189, 248, 0.85);
      }
    `;
    document.head.appendChild(styleEl);
  }

  function ensureAssistantOverlayDom() {
    if (document.getElementById('srRepHoloOverlay')) return;
    injectAssistantStyles();
    const mainEl = document.querySelector('#appShell main');
    if (mainEl) mainEl.classList.add('relative');
    const host = mainEl || document.getElementById('appShell') || document.body;

    const waveBarsHtml = Array.from({ length: 18 }, (_, i) =>
      `<span class="sr-wave-bar" style="animation-delay:${(i * 0.08).toFixed(2)}s;"></span>`
    ).join('');

    host.insertAdjacentHTML('beforeend', `
      <div id="srRepHoloOverlay">
        <div id="srRepVoiceWaveStage" aria-hidden="true">
          <div class="sr-wave-bars">${waveBarsHtml}</div>
          <div id="srRepVoiceWaveCaption" class="mt-3 px-4 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-cyan-100 font-bold text-[12px] shadow-lg max-w-2xl text-center">
            Analytical Assistant sedang membacakan ringkasan...
          </div>
        </div>

        <div class="sr-holo-topbar relative z-20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-0 flex-wrap">
            <span class="px-2.5 py-0.5 rounded-full bg-cyan-400/20 border border-cyan-300/60 text-cyan-200 font-extrabold text-[9.5px] tracking-widest uppercase">
              PREDICTIVE HOLOGRAM
            </span>
            <span class="text-[13px] font-extrabold tracking-wide text-white uppercase truncate">
              ANALYTICAL ASSISTANT
            </span>
            <span id="srRepFilterScopeBadge" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-200 font-semibold text-[9.5px] truncate">
              Scope: ALL Data
            </span>
            <span id="srRepRisingInlineBadge" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/55 text-emerald-200 font-semibold text-[9.5px] sr-num truncate">
              ▲ Top 10 Naik: -
            </span>
            <span id="srRepDecliningInlineBadge" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/55 text-rose-200 font-semibold text-[9.5px] sr-num truncate">
              ▼ Top 10 Turun: -
            </span>
          </div>

          <div class="flex items-center gap-1.5 flex-wrap">
            <span id="srRepVoiceStatusPill" class="px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-200 font-bold text-[9.5px]">
              Hologram Ready
            </span>
            <button type="button" id="srRepVoiceStartBtn" onclick="QmapsAnalyticalAssistant.startOrResumeVoice(false)"
              class="px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
              <span>▶</span><span>Start Analysis</span>
            </button>
            <button type="button" id="srRepVoicePauseBtn" disabled onclick="QmapsAnalyticalAssistant.pauseVoice()"
              class="px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed">
              <span>⏸</span><span>Pause</span>
            </button>
            <button type="button" id="srRepVoiceStopBtn" disabled onclick="QmapsAnalyticalAssistant.stopVoice(false)"
              class="px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed">
              <span>⏹</span><span>Stop</span>
            </button>

            <button type="button" id="srRepRecImgBtn" onclick="QmapsAnalyticalAssistant.recordImage()"
              class="px-2.5 py-1 bg-indigo-600/85 hover:bg-indigo-500 text-white border border-indigo-300/60 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer">
              <span>📸</span><span>Record Image</span>
            </button>

            <button type="button" id="srRepRecVidBtn" onclick="QmapsAnalyticalAssistant.recordVideo()"
              class="px-2.5 py-1 bg-purple-600/85 hover:bg-purple-500 text-white border border-purple-300/60 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer">
              <span>🎥</span><span id="srRepRecVidLabel">Record Video</span>
            </button>

            <div id="srRepWaShareWrap" class="relative">
              <button type="button" onclick="QmapsAnalyticalAssistant.toggleWaMenu(event)"
                class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/70 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
                <span>📲</span><span>Share WA ▾</span>
              </button>
              <div id="srRepWaShareDropdown" class="hidden absolute right-0 mt-1 w-48 bg-slate-900 border border-emerald-400/60 rounded-lg shadow-xl z-50 overflow-hidden text-[10.5px]">
                <button type="button" onclick="QmapsAnalyticalAssistant.shareToWhatsApp('image')"
                  class="w-full px-3 py-2 text-left text-white hover:bg-emerald-600/30 flex items-center gap-2 cursor-pointer border-b border-slate-800">
                  <span>🖼️</span><span>Forward Image ke WA</span>
                </button>
                <button type="button" onclick="QmapsAnalyticalAssistant.shareToWhatsApp('video')"
                  class="w-full px-3 py-2 text-left text-white hover:bg-emerald-600/30 flex items-center gap-2 cursor-pointer">
                  <span>🎬</span><span>Forward Video ke WA</span>
                </button>
              </div>
            </div>

            <span id="srRepHoloPeriodPill" class="px-2.5 py-1 bg-slate-900/85 border border-cyan-400/40 rounded-full font-semibold text-[10px] text-cyan-100 sr-num flex items-center gap-1">
              <span>📅</span><span>-</span>
            </span>

            <button type="button" onclick="QmapsAnalyticalAssistant.setVisible(false)"
              class="px-3 py-1 bg-rose-600/90 hover:bg-rose-600 text-white border border-rose-400/75 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
              <span>✕</span><span>BACK</span>
            </button>
          </div>
        </div>

        <div class="relative z-10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" id="srRepSlideTab_1" onclick="QmapsAnalyticalAssistant.switchSlide(1, true, true)"
              class="px-3.5 py-1 rounded-full bg-cyan-500/30 text-cyan-100 border border-cyan-300 font-bold text-[11px] cursor-pointer shadow-[0_0_10px_rgba(34,211,238,0.3)]">
1. Overview &amp; Trend
            </button>
            <button type="button" id="srRepSlideTab_2" onclick="QmapsAnalyticalAssistant.switchSlide(2, true, true)"
              class="px-3.5 py-1 rounded-full bg-slate-950/75 hover:bg-cyan-950/80 text-slate-200 hover:text-cyan-200 border border-cyan-500/35 font-semibold text-[11px] cursor-pointer transition-colors">
2. Brand, WH Pie &amp; Region WS / Non-WS
            </button>
          </div>
          <span id="srRepBaselineLegendPill" class="px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-cyan-400/40 text-cyan-200 font-semibold text-[10px] sr-num">
            Baseline: Same-Period YoY &amp; Predictive Run-Rate
          </span>
        </div>

        <div class="relative z-10 flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
          <!-- SLIDE 1 -->
          <div id="srRepSlide_1" class="flex-1 flex flex-col gap-2 min-h-0">
            <!-- 4 KPI Cards Atas -->
            <div style="display:grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px;" class="shrink-0">
              <div id="srRepCardBio" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-1.5 flex items-center gap-3 min-w-0">
                <div class="w-9 h-9 rounded-full bg-emerald-400/20 border border-emerald-300/60 text-emerald-300 flex items-center justify-center shrink-0 font-black text-xs">BIO</div>
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL VOLUME BIO</div>
                  <div id="srRepKpiBio" class="font-extrabold text-white text-[19px] leading-tight sr-num">0,00</div>
                  <div id="srRepKpiBioSub" class="text-[10px] font-semibold text-emerald-300 sr-num truncate">vs LY Same Period: -</div>
                </div>
              </div>

              <div id="srRepCardEom" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-1.5 flex items-center gap-3 min-w-0">
                <div class="w-9 h-9 rounded-full bg-cyan-400/20 border border-cyan-300/60 text-cyan-200 flex items-center justify-center shrink-0 font-black text-xs">EOM</div>
                <div class="min-w-0 flex-1">
                  <div id="srRepKpiEomTitle" class="text-[9.5px] font-extrabold text-cyan-200 uppercase tracking-wider truncate">POTENSI CLOSING EOM (WD)</div>
                  <div class="flex items-baseline gap-2">
                    <span id="srRepKpiEomVal" class="font-extrabold text-cyan-300 text-[19px] leading-tight sr-num">0,00</span>
                    <span id="srRepKpiEomSub" class="text-[9.5px] font-semibold text-slate-200 sr-num truncate">0/0 WD</span>
                  </div>
                  <div class="text-[8.5px] text-amber-200/95 leading-tight truncate">
                    *Menyesuaikan perubahan WD aktual manajemen
                  </div>
                </div>
              </div>

              <div id="srRepCardPack" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-1.5 flex items-center gap-3 min-w-0">
                <div class="w-9 h-9 rounded-full bg-sky-400/20 border border-sky-300/60 text-sky-300 flex items-center justify-center shrink-0 font-black text-xs">PK</div>
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL VOLUME PACK</div>
                  <div id="srRepKpiPack" class="font-extrabold text-white text-[19px] leading-tight sr-num">0</div>
                  <div id="srRepKpiTrxSub" class="text-[10px] font-semibold text-sky-300 sr-num truncate">0 transactions • 0 SKUs</div>
                </div>
              </div>

              <div id="srRepCardAmt" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-1.5 flex items-center gap-3 min-w-0">
                <div class="w-9 h-9 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 flex items-center justify-center shrink-0 font-extrabold text-[11px]">IDR</div>
                <div class="min-w-0">
                  <div class="text-[10px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL AMOUNT (IDR)</div>
                  <div id="srRepKpiAmt" class="font-extrabold text-emerald-300 text-[18px] leading-tight sr-num truncate">Rp 0</div>
                  <div class="text-[9.5px] font-semibold text-amber-200/85 truncate">Gross Revenue</div>
                </div>
              </div>
            </div>

            <!-- Area Utama Slide 1: Kiri 39% (Gabungan Factory, CH, Brand Family & All WH) | Kanan 61% (4 Grafik Tren Memanjang) -->
            <div style="display:grid; grid-template-columns: 39% minmax(0, 1fr); gap: 10px;" class="flex-1 min-h-0 overflow-hidden">
              <!-- KOLOM KIRI GABUNGAN: FACTORY, CH, BRAND FAMILY & ALL WH -->
              <div id="srRepFactoryPanel" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex flex-col justify-between overflow-hidden min-w-0 min-h-0">
                <div class="flex items-center justify-between shrink-0">
                  <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide">FACTORY, CH, BRAND FAMILY &amp; ALL WH</span>
                  <span id="srRepLegendFactoryShort" class="text-[9.5px] font-bold text-slate-300 sr-num">TSPM vs PARTNER</span>
                </div>

                <!-- 1. Donut Pie Chart TSPM vs Partner -->
                <div id="srRepFactoryPieBox" class="flex items-center justify-center py-0.5 shrink-0"></div>

                <!-- 2. By Channel (CH) -->
                <div class="pt-1 border-t border-cyan-400/20 flex flex-col gap-0.5 shrink-0">
                  <div class="text-[9px] font-extrabold text-cyan-200 uppercase">BY CHANNEL (CH)</div>
                  <div id="srRepChannelBarsBox" class="space-y-0.5 text-[10.5px] sr-num"></div>
                </div>

                <!-- 3. Volume & Share by Brand Family (2 Kolom Kompak View-In-Frame) -->
                <div class="pt-1 mt-0.5 border-t border-cyan-400/20 flex flex-col gap-1 shrink-0">
                  <div class="flex items-center justify-between text-[9px] font-extrabold text-cyan-200 uppercase">
                    <span>VOLUME &amp; SHARE BY BRAND FAMILY</span>
                    <span class="text-cyan-100/80">Bio / %</span>
                  </div>
                  <div id="srRepBrandChartBox" style="display:grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 10px; row-gap: 3px;" class="text-[10px] sr-num"></div>
                  <div class="flex items-center justify-between gap-2 text-[9px] sr-num pt-0.5">
                    <span class="font-extrabold text-emerald-300 truncate">▲ <span id="srRepRisingBrandText" class="font-semibold text-emerald-200">-</span></span>
                    <span class="font-extrabold text-rose-300 truncate">▼ <span id="srRepDecliningBrandText" class="font-semibold text-rose-200">-</span></span>
                  </div>
                </div>

                <!-- 4. All Warehouse (WH) -->
                <div class="pt-1 mt-0.5 border-t border-cyan-400/20 flex flex-col shrink-0">
                  <div class="flex items-center justify-between text-[9px] font-extrabold text-amber-200 uppercase mb-0.5">
                    <span>ALL WAREHOUSE (WH)</span>
                    <span id="srRepS1WhCountTag" class="text-cyan-200">0 WH</span>
                  </div>
                  <div id="srRepS1WhAllBox" class="space-y-0.5 text-[10.5px] sr-num overflow-x-hidden"></div>
                </div>
              </div>

              <!-- KOLOM KANAN PENUH: DAILY VOLUME TREND (3 WH + TOTAL AMO) 4 GRAFIK MEMANJANG -->
              <div id="srRepTrendPanel" class="sr-pres-item sr-holo-glass rounded-xl px-4 py-2 flex flex-col justify-between min-w-0 min-h-0 overflow-hidden">
                <div class="flex items-center justify-between gap-2 mb-1 shrink-0">
                  <span id="srRepTrendPanelTitle" class="text-[11.5px] font-extrabold text-cyan-200 uppercase tracking-wide truncate">DAILY VOLUME TREND (3 WH + TOTAL AMO)</span>
                  <div class="flex items-center gap-1.5 shrink-0 sr-num">
                    <span id="srRepSeqCompBadge" class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-100 font-bold text-[9.5px]">PoP: -</span>
                    <span id="srRepYtdBadge" class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-bold text-[9.5px]">YTD: 0,00 vs LY: 0,00</span>
                  </div>
                </div>

                <!-- 4 Grafik Memanjang Vertikal: 1. Banjarmasin_WH | 2. Batulicin_WH | 3. Hulu Sungai_WH | 4. ★ TOTAL AMO -->
                <div id="srRepDailyChartBox" style="display:grid; grid-template-rows: repeat(4, minmax(0, 1fr)); gap: 6px;" class="w-full flex-1 min-h-0 overflow-hidden"></div>

                <!-- Peak / Lowest / Avg -->
                <div id="srRepS1TrendMatrix" style="display:grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px;" class="mt-1.5 pt-1 border-t border-cyan-400/20 text-[10px] sr-num shrink-0"></div>
              </div>
            </div>
          </div>

          <!-- SLIDE 2: BY BRAND ALL LEBAR (33%), BRAND FAMILY PIE WH RAMPING (26%) & REGION WS / NON WS (41%) -->
          <div id="srRepSlide_2" class="hidden w-full flex-1 items-stretch min-h-0 overflow-hidden">
            <!-- KOLOM 1 (33%): BY BRAND ALL & TOP 10 (LEBAR AGAR NAMA BRAND UTUH) -->
            <div id="srRepSlide2Col1" class="sr-pres-item sr-holo-glass rounded-xl p-2.5 flex flex-col justify-between overflow-hidden min-w-0 min-h-0">
              <div class="flex items-center justify-between text-[10.5px] pb-1 border-b border-cyan-400/25 shrink-0">
                <span class="font-extrabold text-cyan-200 uppercase tracking-wider">BY BRAND ALL (SKU)</span>
                <span id="srRepTop10ShareBadge" class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[9px] font-bold sr-num">Top 10: 0%</span>
              </div>
              <div class="mt-1.5 grid grid-cols-2 gap-1.5 shrink-0 sr-num">
                <div class="bg-slate-950/80 border border-emerald-400/40 rounded-md p-1.5 min-w-0">
                  <div class="text-[8.5px] text-emerald-300 uppercase font-bold">▲ TOP 10 NAIK</div>
                  <div id="srRepS2RiseBrandName" class="text-[10px] font-extrabold text-white truncate">-</div>
                  <div id="srRepS2RiseBrandVal" class="text-[9px] text-emerald-300 font-semibold truncate">-</div>
                </div>
                <div class="bg-slate-950/80 border border-rose-400/40 rounded-md p-1.5 min-w-0">
                  <div class="text-[8.5px] text-rose-300 uppercase font-bold">▼ TOP 10 TURUN</div>
                  <div id="srRepS2DropBrandName" class="text-[10px] font-extrabold text-white truncate">-</div>
                  <div id="srRepS2DropBrandVal" class="text-[9px] text-rose-300 font-semibold truncate">-</div>
                </div>
              </div>
              <div id="srRepAllBrandListBox" class="flex-1 overflow-y-auto overflow-x-hidden space-y-1 mt-1.5 pr-1.5 sr-num"></div>
            </div>

            <!-- KOLOM 2 (26%): BRAND FAMILY PIE CHART PER WAREHOUSE (RAMPING & PROPORSIONAL) -->
            <div id="srRepSlide2Col2" class="sr-pres-item sr-holo-glass rounded-xl p-2.5 flex flex-col justify-between overflow-hidden min-w-0 min-h-0">
              <div class="flex items-center justify-between text-[10.5px] pb-1 border-b border-cyan-400/25 shrink-0 gap-1">
                <span class="font-extrabold text-amber-300 uppercase tracking-tight truncate">BRAND FAMILY PIE PER WH</span>
                <span id="srRepAllWhDodBadge" class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[9px] font-bold sr-num shrink-0">0 WH</span>
              </div>
              <div id="srRepWhBrandFamPieGrid" class="flex-1 overflow-y-auto overflow-x-hidden flex flex-col justify-between gap-1.5 mt-1.5 pr-1 sr-num"></div>
            </div>

            <!-- KOLOM 3 (41%): ALL REGION WS vs ALL REGION NON WS + TOP 3 & BOTTOM 3 + CH -->
            <div id="srRepSlide2Col3" class="sr-pres-item sr-holo-glass rounded-xl p-2.5 flex flex-col justify-between overflow-hidden min-w-0 min-h-0">
              <div class="flex-1 grid grid-cols-2 gap-2 min-h-0 overflow-hidden">
                <div class="bg-slate-950/65 border border-sky-400/35 rounded-lg p-2 flex flex-col min-h-0 overflow-hidden">
                  <div class="flex items-center justify-between pb-1 border-b border-sky-400/25 shrink-0">
                    <span class="text-[10px] font-extrabold text-sky-300 uppercase">ALL REGION WS</span>
                    <span id="srRepRegWsTotalBadge" class="text-[9.5px] font-bold text-white sr-num">0,00</span>
                  </div>
                  <div id="srRepAllRegWsListBox" class="flex-1 overflow-y-auto overflow-x-hidden space-y-1 mt-1 pr-1 sr-num"></div>
                </div>

                <div class="bg-slate-950/65 border border-amber-400/35 rounded-lg p-2 flex flex-col min-h-0 overflow-hidden">
                  <div class="flex items-center justify-between pb-1 border-b border-amber-400/25 shrink-0">
                    <span class="text-[10px] font-extrabold text-amber-300 uppercase">ALL REGION NON WS</span>
                    <span id="srRepRegNonWsTotalBadge" class="text-[9.5px] font-bold text-white sr-num">0,00</span>
                  </div>
                  <div id="srRepAllRegNonWsListBox" class="flex-1 overflow-y-auto overflow-x-hidden space-y-1 mt-1 pr-1 sr-num"></div>
                </div>
              </div>

              <div class="mt-1.5 pt-1.5 border-t border-cyan-400/25 grid grid-cols-2 lg:grid-cols-4 gap-1.5 shrink-0 sr-num">
                <div class="bg-slate-950/80 border border-sky-400/30 rounded-md p-1.5">
                  <div class="text-[8.5px] font-extrabold text-sky-300 uppercase mb-0.5">▲ TOP 3 WS</div>
                  <div id="srRepTop3WsBox" class="space-y-0.5 text-[9px]"></div>
                </div>
                <div class="bg-slate-950/80 border border-rose-400/30 rounded-md p-1.5">
                  <div class="text-[8.5px] font-extrabold text-rose-300 uppercase mb-0.5">▼ BOTTOM 3 WS</div>
                  <div id="srRepBot3WsBox" class="space-y-0.5 text-[9px]"></div>
                </div>
                <div class="bg-slate-950/80 border border-amber-400/30 rounded-md p-1.5">
                  <div class="text-[8.5px] font-extrabold text-amber-300 uppercase mb-0.5">▲ TOP 3 NON WS</div>
                  <div id="srRepTop3NonWsBox" class="space-y-0.5 text-[9px]"></div>
                </div>
                <div class="bg-slate-950/80 border border-rose-400/30 rounded-md p-1.5">
                  <div class="text-[8.5px] font-extrabold text-rose-300 uppercase mb-0.5">▼ BOTTOM 3 NON WS</div>
                  <div id="srRepBot3NonWsBox" class="space-y-0.5 text-[9px]"></div>
                </div>
              </div>

              <div class="mt-1.5 pt-1.5 border-t border-cyan-400/25 shrink-0">
                <div id="srRepS2ChDetailBox" class="grid grid-cols-2 gap-1.5 text-[10px] sr-num"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="sr-projector-floor" aria-hidden="true">
          <div class="sr-projector-cone"></div>
          <div class="sr-projector-lens-bar"></div>
          <div class="sr-projector-housing"></div>
        </div>
      </div>
    `);
  }

  // =========================================================================
  // 5. FULL CHART & CARD RENDERERS (SLIDE 1 & SLIDE 2)
  // =========================================================================
  function renderAllPanels(m) {
    if (!m) return;
    const {
      sumBio, sumPack, sumAmt, uniqueCount, totalRows,
      sumTspm, sumPartner,
      sumEsse, sumJuara, sumOtherTspm,
      sumWin, sumClimax, sumOtherPartner,
      dailyBioMap, dateFrom, dateTo, periodSameLyBio, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
      eomProj, topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap,
      chList, whList, allBrandList, whBrandFamList, regWsList, regNonWsList, filterInfo
    } = m;

    const rawWhDailySource = m.whDailyBioMap || m.whDailyMap || m.dailyWhMap || {};
    const baseTotal = sumBio || 1;
    const orderedWhList = sortWarehousesByPriority(whList);
    const trendData = buildAggregatedTrendSeries(dailyBioMap, dateFrom, dateTo, eomProj);
    const sortedDates = trendData.sortedDates;
    const dayCount = sortedDates.length || 1;
    const dispFrom = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[0]) : formatIsoToSlash(dateFrom);
    const dispTo = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[sortedDates.length - 1]) : formatIsoToSlash(dateTo);

    const holoPeriodPill = document.getElementById('srRepHoloPeriodPill');
    if (holoPeriodPill) holoPeriodPill.innerHTML = `<span>📅</span><span>${dispFrom} - ${dispTo} (${dayCount}d)</span>`;

    const filterBadgeEl = document.getElementById('srRepFilterScopeBadge');
    if (filterBadgeEl && filterInfo) filterBadgeEl.textContent = filterInfo.badgeText;

    // 4 KPI Cards
    const kpiBioEl = document.getElementById('srRepKpiBio');
    const kpiPackEl = document.getElementById('srRepKpiPack');
    const kpiTrxSubEl = document.getElementById('srRepKpiTrxSub');
    const kpiAmtEl = document.getElementById('srRepKpiAmt');
    if (kpiBioEl) kpiBioEl.textContent = formatBioNumber(sumBio);
    if (kpiPackEl) kpiPackEl.textContent = Math.round(sumPack).toLocaleString('id-ID');
    if (kpiTrxSubEl) kpiTrxSubEl.textContent = `${totalRows.toLocaleString('id-ID')} transactions • ${uniqueCount} SKUs`;
    if (kpiAmtEl) kpiAmtEl.textContent = 'Rp ' + Math.round(sumAmt).toLocaleString('id-ID');

    const bioSubEl = document.getElementById('srRepKpiBioSub');
    if (bioSubEl) {
      if (periodSameLyBio > 0) {
        const diffPct = ((sumBio - periodSameLyBio) / periodSameLyBio) * 100;
        const sign = diffPct >= 0 ? '+' : '';
        bioSubEl.textContent = `vs LY Same: ${formatBioNumber(periodSameLyBio)} (${sign}${diffPct.toFixed(1)}%)`;
        bioSubEl.className = diffPct >= 0 ? 'text-[10px] font-bold text-emerald-300 sr-num truncate' : 'text-[10px] font-bold text-rose-300 sr-num truncate';
      } else {
        bioSubEl.textContent = 'Total Bio Volume';
      }
    }

    const eomTitleEl = document.getElementById('srRepKpiEomTitle');
    const eomValEl = document.getElementById('srRepKpiEomVal');
    const eomSubEl = document.getElementById('srRepKpiEomSub');
    if (eomValEl && eomSubEl && eomProj) {
      if (eomTitleEl) eomTitleEl.textContent = `POTENSI CLOSING ${eomProj.monthName.toUpperCase()} (WD)`;
      eomValEl.textContent = formatBioNumber(eomProj.projectedBio);
      eomSubEl.textContent = eomProj.isFullMonth
        ? `Full (${eomProj.totalWD} WD • ${formatBioNumber(eomProj.avgPerWd)}/WD)`
        : `${eomProj.elapsedWD}/${eomProj.totalWD} WD • Avg ${formatBioNumber(eomProj.avgPerWd)}/WD`;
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
    }
    if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
      const downStr = `#${topDecliningBrand.rank} ${topDecliningBrand.brand} (${formatBioNumber(topDecliningBrand.delta)} / -${Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(0)}%)`;
      if (decliningInline) decliningInline.textContent = `▼ Top 10 Turun: ${downStr}`;
      if (decliningFooterTxt) decliningFooterTxt.textContent = downStr;
    }

    // 1. Donut Pie Chart (Ukuran Proporsional View-In-Frame)
    const factoryTotal = (sumTspm + sumPartner) || sumBio || 0;
    const pctTspm = factoryTotal > 0 ? (sumTspm / factoryTotal) * 100 : 0;
    const pctPartner = factoryTotal > 0 ? (sumPartner / factoryTotal) * 100 : 0;

    const pieBox = document.getElementById('srRepFactoryPieBox');
    const legendShort = document.getElementById('srRepLegendFactoryShort');
    if (legendShort) {
      legendShort.textContent = `TSPM ${formatBioNumber(sumTspm)} | PRT ${formatBioNumber(sumPartner)}`;
    }

    if (pieBox) {
      const donutSvg = buildMultiSliceDonutSvg(
        [
          { color: '#38BDF8', pct: pctTspm },
          { color: '#FBBF24', pct: pctPartner }
        ],
        formatBioNumber(sumBio),
        'TOTAL BIO',
        82
      );
      pieBox.innerHTML = `
        <div class="flex items-center justify-center gap-3 w-full sr-num">
          <div class="text-right leading-tight shrink-0">
            <div class="text-[9.5px] font-extrabold text-amber-200 uppercase">PARTNER</div>
            <div class="font-black text-[13px] text-amber-300">${formatPercent(pctPartner)}</div>
            <div class="text-[9px] font-bold text-slate-300">${formatBioNumber(sumPartner)}</div>
          </div>
          ${donutSvg}
          <div class="text-left leading-tight shrink-0">
            <div class="text-[9.5px] font-extrabold text-cyan-200 uppercase">TSPM</div>
            <div class="font-black text-[13px] text-cyan-300">${formatPercent(pctTspm)}</div>
            <div class="text-[9px] font-bold text-slate-300">${formatBioNumber(sumTspm)}</div>
          </div>
        </div>
      `;
    }

    // 2. Channel (CH) Bars
    const chBox = document.getElementById('srRepChannelBarsBox');
    if (chBox) {
      const chColors = ['bg-cyan-400', 'bg-amber-400', 'bg-emerald-400', 'bg-purple-400'];
      chBox.innerHTML = (chList || []).map((c, idx) => {
        const pct = sumBio > 0 ? (c.bio / sumBio) * 100 : 0;
        return `
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-14 font-extrabold text-white truncate shrink-0">${c.name}</span>
            <div class="flex-1 h-2 bg-slate-900/85 rounded-full overflow-hidden">
              <div class="h-full ${chColors[idx % chColors.length]} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="font-extrabold text-white shrink-0">${formatBioNumber(c.bio)}</span>
            <span class="w-9 text-right font-bold text-cyan-200 shrink-0">(${pct.toFixed(0)}%)</span>
          </div>
        `;
      }).join('') || `<div class="text-slate-300">-</div>`;
    }

    // 3. Brand Family Bars (Gabung di dalam Card Kiri, 2 Kolom Kompak)
    const brandBox = document.getElementById('srRepBrandChartBox');
    if (brandBox) {
      const famG = familyGrowthMap || {};
      const items = [
        { name: 'ESSE', group: 'TSPM', val: sumEsse, barColor: 'bg-gradient-to-r from-cyan-400 to-blue-400', badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
        { name: 'WIN', group: 'PRT', val: sumWin, barColor: 'bg-gradient-to-r from-amber-400 to-yellow-300', badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
        { name: 'JUARA', group: 'TSPM', val: sumJuara, barColor: 'bg-gradient-to-r from-cyan-400 to-blue-400', badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
        { name: 'CLIMAX', group: 'PRT', val: sumClimax, barColor: 'bg-gradient-to-r from-amber-400 to-yellow-300', badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
        { name: 'OTH TSPM', group: 'TSPM', val: sumOtherTspm, barColor: 'bg-gradient-to-r from-cyan-400 to-blue-400', badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
        { name: 'OTH PRT', group: 'PRT', val: sumOtherPartner, barColor: 'bg-gradient-to-r from-orange-400 to-amber-300', badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' }
      ];
      brandBox.innerHTML = items.map(it => {
        const pct = sumBio > 0 ? (it.val / baseTotal) * 100 : 0;
        const pctText = pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
        const gInfo = famG[it.name] || famG[it.name === 'OTH TSPM' ? 'OTHER TSPM' : (it.name === 'OTH PRT' ? 'OTHER PARTNER' : it.name)];
        let dirTag = '';
        if (gInfo && sortedDates.length >= 2) {
          if (gInfo.delta > 0) dirTag = `<span class="text-[9px] font-extrabold text-emerald-300 shrink-0">▲</span>`;
          else if (gInfo.delta < 0) dirTag = `<span class="text-[9px] font-extrabold text-rose-300 shrink-0">▼</span>`;
        }
        return `
          <div class="flex items-center gap-1 min-w-0">
            <span class="font-extrabold text-white truncate text-[9.5px] shrink-0" style="width:54px;" title="${it.name}">${it.name}</span>
            <span class="px-1 py-0 text-[7.5px] font-extrabold border rounded-xs leading-tight shrink-0 ${it.badgeCls}">${it.group}</span>
            ${dirTag}
            <div class="flex-1 h-2 bg-slate-900/85 rounded-full overflow-hidden min-w-[16px]">
              <div class="h-full ${it.barColor} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="text-right font-black text-white text-[9.5px] shrink-0">${formatBioNumber(it.val)}</span>
            <span class="text-right font-bold text-cyan-200 text-[8.5px] shrink-0">(${pctText})</span>
          </div>
        `;
      }).join('');
    }

    // 4. All WH Slide 1
    const s1WhBox = document.getElementById('srRepS1WhAllBox');
    const s1WhCount = document.getElementById('srRepS1WhCountTag');
    if (s1WhCount) s1WhCount.textContent = `${orderedWhList.length} WH`;
    if (s1WhBox) {
      s1WhBox.innerHTML = orderedWhList.map((w, idx) => {
        const pct = sumBio > 0 ? (w.bio / sumBio) * 100 : 0;
        return `
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-4 font-extrabold text-amber-300 shrink-0">#${idx + 1}</span>
            <span class="flex-1 font-bold text-white truncate" title="${w.name}">${w.name}</span>
            <span class="font-extrabold text-amber-200 shrink-0">${formatBioNumber(w.bio)} (${pct.toFixed(0)}%)</span>
          </div>
        `;
      }).join('') || `<div class="text-slate-300">-</div>`;
    }

    // Trend Panel Slide 1: 4 Grafik Memanjang Vertikal (Banjarmasin_WH -> Batulicin_WH -> Hulu Sungai_WH -> ★ TOTAL AMO)
    const trendTitleEl = document.getElementById('srRepTrendPanelTitle');
    const seqBadgeEl = document.getElementById('srRepSeqCompBadge');
    const ytdBadge = document.getElementById('srRepYtdBadge');
    const titleByMode = {
      DAY: 'DAILY VOLUME TREND (3 WH + TOTAL AMO)',
      WEEK: 'WEEKLY VOLUME TREND (3 WH + TOTAL AMO)',
      MONTH: 'MONTHLY VOLUME TREND (3 WH + TOTAL AMO)',
      QUARTER: 'QUARTERLY VOLUME TREND (3 WH + TOTAL AMO)',
      YEAR: 'YEARLY VOLUME TREND (3 WH + TOTAL AMO)'
    };
    if (trendTitleEl) trendTitleEl.textContent = titleByMode[trendData.mode] || titleByMode.DAY;

    if (seqBadgeEl) {
      const seq = trendData.sequentialComp;
      if (seq) {
        const sign = seq.pct >= 0 ? '+' : '';
        const labelShort = seq.isUnclosedRunRate ? 'Run-Rate MoM' : seq.code.split(' ')[0];
        seqBadgeEl.textContent = `${labelShort}: ${sign}${seq.pct.toFixed(1).replace('.', ',')}%`;
      } else {
        seqBadgeEl.textContent = 'Single Period';
      }
    }

    if (ytdBadge) {
      const diffPct = ytdLastYearBio > 0 ? ((ytdBio - ytdLastYearBio) / ytdLastYearBio) * 100 : 0;
      const sign = diffPct >= 0 ? '+' : '';
      const scopeTag = (filterInfo && filterInfo.hasFilter) ? ` [${filterInfo.badgeText.replace(/^Filter Aktif:\s*/i, '')}]` : '';
      ytdBadge.textContent = ytdLastYearBio > 0
        ? `YTD ${ytdYear}${scopeTag}: ${formatBioNumber(ytdBio)} vs ${ytdPrevYear}: ${formatBioNumber(ytdLastYearBio)} (${sign}${diffPct.toFixed(1).replace('.', ',')}%)`
        : `YTD ${ytdYear}${scopeTag}: ${formatBioNumber(ytdBio)}`;
    }

    const dailyBox = document.getElementById('srRepDailyChartBox');
    const trendMatrixEl = document.getElementById('srRepS1TrendMatrix');
    const buckets = trendData.buckets;

    if (trendMatrixEl && buckets.length > 0) {
      let peakB = buckets[0];
      let lowB = buckets[0];
      buckets.forEach(b => { if (b.val > peakB.val) peakB = b; if (b.val < lowB.val) lowB = b; });
      const avgVal = sumBio / buckets.length;
      trendMatrixEl.innerHTML = `
        <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2.5 py-1 flex items-center justify-between gap-1 min-w-0">
          <span class="text-[9px] text-slate-400 uppercase font-bold truncate">PEAK AMO (${peakB.shortLabel})</span>
          <span class="text-emerald-300 font-extrabold text-[10.5px] shrink-0">${formatBioNumber(peakB.val)} Bio</span>
        </div>
        <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2.5 py-1 flex items-center justify-between gap-1 min-w-0">
          <span class="text-[9px] text-slate-400 uppercase font-bold truncate">LOWEST AMO (${lowB.shortLabel})</span>
          <span class="text-rose-300 font-extrabold text-[10.5px] shrink-0">${formatBioNumber(lowB.val)} Bio</span>
        </div>
        <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2.5 py-1 flex items-center justify-between gap-1 min-w-0">
          <span class="text-[9px] text-slate-400 uppercase font-bold truncate">AVG AMO / PERIOD</span>
          <span class="text-cyan-300 font-extrabold text-[10.5px] shrink-0">${formatBioNumber(avgVal)} Bio</span>
        </div>
      `;
    }

    if (dailyBox && buckets.length > 0) {
      const normWhDaily = {};
      Object.keys(rawWhDailySource || {}).forEach(rawWh => {
        const nk = normalizeWhKey(rawWh);
        if (!normWhDaily[nk]) normWhDaily[nk] = {};
        const dObj = rawWhDailySource[rawWh] || {};
        Object.keys(dObj).forEach(dt => {
          normWhDaily[nk][dt] = (normWhDaily[nk][dt] || 0) + (Number(dObj[dt]) || 0);
        });
      });

      const whTotalLookup = {};
      orderedWhList.forEach(w => {
        whTotalLookup[normalizeWhKey(w.name)] = Number(w.bio) || 0;
      });

      const targetWhCharts = [
        { key: 'BANJARMASIN', title: 'Banjarmasin_WH', theme: { barFill: 'rgba(56, 189, 248, 0.34)', barStroke: 'rgba(56, 189, 248, 0.55)', areaFill: 'rgba(56, 189, 248, 0.14)', stroke: '#38BDF8' } },
        { key: 'BATULICIN', title: 'Batulicin_WH', theme: { barFill: 'rgba(52, 211, 153, 0.34)', barStroke: 'rgba(52, 211, 153, 0.55)', areaFill: 'rgba(52, 211, 153, 0.14)', stroke: '#34D399' } },
        { key: 'HULUSUNGAI', title: 'Hulu Sungai_WH', theme: { barFill: 'rgba(129, 140, 248, 0.34)', barStroke: 'rgba(129, 140, 248, 0.55)', areaFill: 'rgba(129, 140, 248, 0.14)', stroke: '#818CF8' } }
      ];

      const whChartCardsHtml = targetWhCharts.map(cfg => {
        const matchedDailyKey = Object.keys(normWhDaily).find(k => k.includes(cfg.key));
        let dMap = matchedDailyKey ? normWhDaily[matchedDailyKey] : null;
        let whTot = dMap ? Object.values(dMap).reduce((a, b) => a + b, 0) : 0;

        if (whTot <= 0) {
          const matchedTotKey = Object.keys(whTotalLookup).find(k => k.includes(cfg.key));
          const knownWhBio = matchedTotKey ? whTotalLookup[matchedTotKey] : 0;
          if (knownWhBio > 0 && sumBio > 0) {
            whTot = knownWhBio;
            const ratio = knownWhBio / sumBio;
            dMap = {};
            sortedDates.forEach(dt => {
              dMap[dt] = (dailyBioMap[dt] || 0) * ratio;
            });
          } else {
            dMap = {};
          }
        }

        const whShare = (whTot / baseTotal) * 100;
        const whSeries = buildAggregatedTrendSeries(dMap, dateFrom, dateTo, eomProj, sortedDates);
        return buildWideTrendStripHtml(cfg.title, whTot, whShare, whSeries.buckets, cfg.theme, false);
      }).join('');

      const amoChartCardHtml = buildWideTrendStripHtml(
        '★ TOTAL AMO',
        sumBio,
        100,
        buckets,
        { barFill: 'rgba(251, 191, 36, 0.36)', barStroke: 'rgba(251, 191, 36, 0.65)', areaFill: 'rgba(251, 191, 36, 0.16)', stroke: '#FBBF24' },
        true
      );

      dailyBox.innerHTML = whChartCardsHtml + amoChartCardHtml;
    }

    // =========================================================================
    // SLIDE 2 RENDERING (BY BRAND ALL LEBAR & BRAND FAMILY PIE WH RAMPING)
    // =========================================================================
    const top10ShareBadge = document.getElementById('srRepTop10ShareBadge');
    if (top10ShareBadge) top10ShareBadge.textContent = `Top 10: ${formatPercent(top10SharePct || 0)}`;

    if (topRisingBrand) {
      document.getElementById('srRepS2RiseBrandName').textContent = `#${topRisingBrand.rank} ${topRisingBrand.brand}`;
      document.getElementById('srRepS2RiseBrandVal').textContent = topRisingBrand.isSingleDay
        ? `${formatBioNumber(topRisingBrand.total)} Bio`
        : `+${formatBioNumber(topRisingBrand.delta)} (+${Math.min(999, topRisingBrand.growthPct).toFixed(0)}%)`;
    }
    if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
      document.getElementById('srRepS2DropBrandName').textContent = `#${topDecliningBrand.rank} ${topDecliningBrand.brand}`;
      document.getElementById('srRepS2DropBrandVal').textContent = `${formatBioNumber(topDecliningBrand.delta)} (-${Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(0)}%)`;
    }

    // KOLOM 1 (33%): BY BRAND ALL (SKU) - NAMA MEREK LEBAR & UTUH
    const allBrandBox = document.getElementById('srRepAllBrandListBox');
    if (allBrandBox) {
      allBrandBox.className = 'flex-1 overflow-y-auto overflow-x-hidden space-y-1 mt-1.5 pr-1.5 sr-num';
      allBrandBox.innerHTML = (allBrandList || []).map((b, idx) => {
        const pct = (b.bio / baseTotal) * 100;
        const isTspm = String(b.factory).toUpperCase() === 'TSPM';
        const facShort = isTspm ? 'TSPM' : 'PRT';
        const badgeCls = isTspm ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' : 'bg-amber-500/20 text-amber-200 border-amber-400/50';
        const barCls = isTspm ? 'bg-gradient-to-r from-cyan-400 to-blue-400' : 'bg-gradient-to-r from-amber-400 to-orange-400';
        return `
          <div class="bg-slate-950/70 border border-cyan-500/25 rounded-md px-2 py-1.5 flex items-center gap-1.5 text-[10px] min-w-0">
            <span class="w-5 font-extrabold text-cyan-200/80 shrink-0">#${idx + 1}</span>
            <span class="flex-1 min-w-0 font-bold text-white truncate" title="${b.name}">${b.name}</span>
            <span class="px-1 py-0 text-[7.5px] font-extrabold border rounded-xs shrink-0 ${badgeCls}">${facShort}</span>
            <div class="w-8 h-1.5 bg-slate-800 rounded-full overflow-hidden shrink-0">
              <div class="h-full ${barCls} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="text-right font-extrabold text-amber-300 shrink-0 whitespace-nowrap">${formatBioNumber(b.bio)} <span class="text-cyan-200 font-bold">(${pct.toFixed(0)}%)</span></span>
          </div>
        `;
      }).join('');
    }

    // KOLOM 2 (26%): BRAND FAMILY PIE PER WH (RAMPING & PROPORSIONAL)
    const whPieGrid = document.getElementById('srRepWhBrandFamPieGrid');
    const allWhDodEl = document.getElementById('srRepAllWhDodBadge');
    const orderedWhBrandFam = sortWarehousesByPriority(whBrandFamList);
    if (allWhDodEl) allWhDodEl.textContent = `${orderedWhBrandFam.length} WH`;

    if (whPieGrid) {
      const whMapByName = {};
      orderedWhList.forEach(w => { whMapByName[w.name] = w; });

      whPieGrid.innerHTML = orderedWhBrandFam.map((w, idx) => {
        const whSharePct = (w.bio / baseTotal) * 100;
        const whStat = whMapByName[w.name];
        const slices = w.famShares.map(fs => ({
          color: (FAM_PALETTE[fs.fam] && FAM_PALETTE[fs.fam].hex) || '#94A3B8',
          pct: fs.pct
        }));
        const pieSvg = buildMultiSliceDonutSvg(slices, formatBioNumber(w.bio), `${whSharePct.toFixed(1)}% WH`, 70);

        const legendItems = w.famShares.filter(fs => fs.bio > 0).map(fs => {
          const hex = (FAM_PALETTE[fs.fam] && FAM_PALETTE[fs.fam].hex) || '#94A3B8';
          const shortFam = fs.fam === 'OTHER TSPM' ? 'OTH TSPM' : (fs.fam === 'OTHER PARTNER' ? 'OTH PRT' : fs.fam);
          return `
            <div class="flex items-center justify-between gap-1 text-[9.5px] min-w-0">
              <span class="flex items-center gap-1 font-bold text-slate-200 truncate min-w-0">
                <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${hex};"></span>
                <span class="truncate">${shortFam}</span>
              </span>
              <span class="font-extrabold text-white shrink-0 whitespace-nowrap">${formatBioNumber(fs.bio)} <span class="text-cyan-200">(${fs.pct.toFixed(0)}%)</span></span>
            </div>
          `;
        }).join('');

        return `
          <div class="flex-1 bg-slate-950/75 border border-amber-400/30 rounded-lg px-2.5 py-1.5 flex flex-col justify-between min-w-0">
            <div class="flex items-center justify-between gap-1 pb-1 border-b border-slate-800 min-w-0">
              <span class="text-[10.5px] font-extrabold text-amber-300 truncate">#${idx + 1} ${w.name}</span>
              <div class="flex items-center gap-1 shrink-0">
                ${whStat ? formatDodBadgeHtml(whStat) : ''}
                <span class="text-[9.5px] font-black text-white whitespace-nowrap">${formatBioNumber(w.bio)}</span>
              </div>
            </div>
            <div class="flex items-center gap-2 my-auto pt-1 min-w-0">
              ${pieSvg}
              <div class="flex-1 space-y-0.5 min-w-0">
                ${legendItems}
              </div>
            </div>
          </div>
        `;
      }).join('') || `<div class="text-slate-300 text-[11px] text-center py-8">Tidak ada data Warehouse</div>`;
    }

    const wsTot = (regWsList || []).reduce((a, b) => a + b.bio, 0);
    const nonWsTot = (regNonWsList || []).reduce((a, b) => a + b.bio, 0);
    const wsTotBadge = document.getElementById('srRepRegWsTotalBadge');
    const nonWsTotBadge = document.getElementById('srRepRegNonWsTotalBadge');
    if (wsTotBadge) wsTotBadge.textContent = `${formatBioNumber(wsTot)} (${((wsTot / baseTotal) * 100).toFixed(0)}%)`;
    if (nonWsTotBadge) nonWsTotBadge.textContent = `${formatBioNumber(nonWsTot)} (${((nonWsTot / baseTotal) * 100).toFixed(0)}%)`;

    const allRegWsBox = document.getElementById('srRepAllRegWsListBox');
    if (allRegWsBox) {
      const safeWsTot = wsTot || 1;
      allRegWsBox.innerHTML = (regWsList || []).map((rg, idx) => {
        const pct = (rg.bio / safeWsTot) * 100;
        return `
          <div class="bg-slate-900/80 border border-sky-500/20 rounded-xs px-2 py-1 flex items-center justify-between gap-1 text-[10px] min-w-0">
            <span class="font-bold text-white truncate">#${idx + 1} ${rg.name}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${formatDodBadgeHtml(rg)}
              <span class="font-extrabold text-sky-300 whitespace-nowrap">${formatBioNumber(rg.bio)} (${pct.toFixed(0)}%)</span>
            </div>
          </div>
        `;
      }).join('') || `<div class="text-slate-400 text-[10px] text-center py-4">-</div>`;
    }

    const allRegNonWsBox = document.getElementById('srRepAllRegNonWsListBox');
    if (allRegNonWsBox) {
      const safeNonWsTot = nonWsTot || 1;
      allRegNonWsBox.innerHTML = (regNonWsList || []).map((rg, idx) => {
        const pct = (rg.bio / safeNonWsTot) * 100;
        return `
          <div class="bg-slate-900/80 border border-amber-500/20 rounded-xs px-2 py-1 flex items-center justify-between gap-1 text-[10px] min-w-0">
            <span class="font-bold text-white truncate">#${idx + 1} ${rg.name}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${formatDodBadgeHtml(rg)}
              <span class="font-extrabold text-amber-300 whitespace-nowrap">${formatBioNumber(rg.bio)} (${pct.toFixed(0)}%)</span>
            </div>
          </div>
        `;
      }).join('') || `<div class="text-slate-400 text-[10px] text-center py-4">-</div>`;
    }

    const renderMiniRankRows = (arr, colorCls) => {
      if (!arr || arr.length === 0) return `<div class="text-slate-400">-</div>`;
      return arr.map(r => `
        <div class="flex items-center justify-between gap-1">
          <span class="text-slate-200 font-bold truncate">${r.name}</span>
          <span class="${colorCls} font-extrabold shrink-0">${formatBioNumber(r.bio)}</span>
        </div>
      `).join('');
    };

    const top3Ws = (regWsList || []).slice(0, 3);
    const bot3Ws = (regWsList || []).length > 3 ? (regWsList || []).slice(-3).reverse() : (regWsList || []).slice().reverse();
    const top3NonWs = (regNonWsList || []).slice(0, 3);
    const bot3NonWs = (regNonWsList || []).length > 3 ? (regNonWsList || []).slice(-3).reverse() : (regNonWsList || []).slice().reverse();

    const elTop3Ws = document.getElementById('srRepTop3WsBox');
    const elBot3Ws = document.getElementById('srRepBot3WsBox');
    const elTop3NonWs = document.getElementById('srRepTop3NonWsBox');
    const elBot3NonWs = document.getElementById('srRepBot3NonWsBox');
    if (elTop3Ws) elTop3Ws.innerHTML = renderMiniRankRows(top3Ws, 'text-sky-300');
    if (elBot3Ws) elBot3Ws.innerHTML = renderMiniRankRows(bot3Ws, 'text-rose-300');
    if (elTop3NonWs) elTop3NonWs.innerHTML = renderMiniRankRows(top3NonWs, 'text-amber-300');
    if (elBot3NonWs) elBot3NonWs.innerHTML = renderMiniRankRows(bot3NonWs, 'text-rose-300');

    const s2ChBox = document.getElementById('srRepS2ChDetailBox');
    if (s2ChBox) {
      s2ChBox.innerHTML = (chList || []).map(c => {
        const pct = (c.bio / baseTotal) * 100;
        return `
          <div class="bg-slate-950/80 border border-emerald-500/30 rounded-md px-2.5 py-1 flex items-center justify-between gap-1 text-[10px]">
            <span class="font-extrabold text-white truncate">${c.name} (${pct.toFixed(0)}%)</span>
            <div class="flex items-center gap-1.5 shrink-0">
              ${formatDodBadgeHtml(c)}
              <span class="font-extrabold text-emerald-300">${formatBioNumber(c.bio)}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // =========================================================================
  // 6. VOICE PRESENTATION ENGINE (WAVE INTRO -> PROGRESSIVE REVEAL -> WAKEUP)
  // =========================================================================
  function setVoiceWaveVisible(show, subtitleText = '') {
    const waveEl = document.getElementById('srRepVoiceWaveStage');
    const subEl = document.getElementById('srRepVoiceWaveCaption');
    if (!waveEl) return;
    if (subEl && subtitleText) subEl.textContent = subtitleText;
    waveEl.classList.toggle('is-active', Boolean(show));
  }

  function setPresentationProgressiveMode(enable) {
    const overlay = document.getElementById('srRepHoloOverlay');
    if (!overlay) return;
    if (enable) {
      document.querySelectorAll('.sr-pres-item').forEach(el => {
        el.classList.remove('sr-pres-revealed', 'sr-laser-active');
      });
      overlay.classList.add('sr-pres-mode');
    } else {
      overlay.classList.remove('sr-pres-mode');
      setVoiceWaveVisible(false);
      document.querySelectorAll('.sr-pres-item').forEach(el => {
        el.classList.add('sr-pres-revealed');
        el.classList.remove('sr-laser-active');
      });
    }
  }

  function revealAndHighlightTarget(targetId) {
    if (!targetId) return;
    setVoiceWaveVisible(false);
    document.querySelectorAll('.sr-laser-active').forEach(el => {
      if (el.id !== targetId) el.classList.remove('sr-laser-active');
    });
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      targetEl.classList.add('sr-pres-revealed', 'sr-laser-active');
    }
  }

  function updateVoiceControlsUi() {
    const startResumeBtn = document.getElementById('srRepVoiceStartBtn');
    const pauseBtn = document.getElementById('srRepVoicePauseBtn');
    const stopBtn = document.getElementById('srRepVoiceStopBtn');
    const statusPill = document.getElementById('srRepVoiceStatusPill');

    if (aaState.isSpeaking && !aaState.isPaused) {
      if (startResumeBtn) startResumeBtn.innerHTML = `<span>↻</span><span>Restart</span>`;
      if (pauseBtn) {
        pauseBtn.disabled = false;
        pauseBtn.className = 'px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (stopBtn) {
        stopBtn.disabled = false;
        stopBtn.className = 'px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (statusPill) statusPill.textContent = '🔊 Analyzing Live...';
    } else if (aaState.isSpeaking && aaState.isPaused) {
      if (startResumeBtn) startResumeBtn.innerHTML = `<span>▶</span><span>Resume</span>`;
      if (pauseBtn) {
        pauseBtn.disabled = true;
        pauseBtn.className = 'px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed';
      }
      if (statusPill) statusPill.textContent = '⏸ Paused';
    } else {
      if (startResumeBtn) startResumeBtn.innerHTML = `<span>▶</span><span>Start Analysis</span>`;
      if (pauseBtn) {
        pauseBtn.disabled = true;
        pauseBtn.className = 'px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed';
      }
      if (stopBtn) {
        stopBtn.disabled = true;
        stopBtn.className = 'px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed';
      }
      if (statusPill) statusPill.textContent = 'Hologram Ready';
    }
  }

  function buildNarrationSegments(m) {
    const {
      sumBio, sumPack, sumAmt, uniqueCount, totalRows,
      sumTspm, sumPartner,
      dailyBioMap, dateFrom, dateTo, periodSameLyBio, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
      eomProj, topRisingBrand, topDecliningBrand, top10SharePct,
      chList, whList, allBrandList, regWsList, regNonWsList, filterInfo
    } = m;

    const segments = [];
    const trendData = buildAggregatedTrendSeries(dailyBioMap, dateFrom, dateTo, eomProj);
    const scopeText = (filterInfo && filterInfo.spokenScope) ? filterInfo.spokenScope : 'untuk seluruh wilayah';
    const periodText = dateFrom === dateTo
      ? `tanggal ${formatIndonesianFullDate(dateFrom)}`
      : `periode ${formatIndonesianFullDate(dateFrom)} hingga ${formatIndonesianFullDate(dateTo)}`;

    segments.push({
      slide: 1,
      targetId: null,
      isWaveIntro: true,
      text: `Halo, berikut ringkasan analisis penjualan Bio ${scopeText}, ${periodText}.`
    });

    let bioText = `Total volume penjualan Bio mencapai ${formatSpokenIndonesianNumber(sumBio, 2)} bio.`;
    if (periodSameLyBio > 0) {
      const yoyPeriodPct = ((sumBio - periodSameLyBio) / periodSameLyBio) * 100;
      const dirWord = yoyPeriodPct >= 0 ? `naik ${Math.abs(yoyPeriodPct).toFixed(1).replace('.', ',')} persen` : `turun ${Math.abs(yoyPeriodPct).toFixed(1).replace('.', ',')} persen`;
      bioText += ` Dibanding periode yang sama tahun lalu sebesar ${formatSpokenIndonesianNumber(periodSameLyBio, 2)} bio, volume tercatat ${dirWord}.`;
    }
    segments.push({ slide: 1, targetId: 'srRepCardBio', text: bioText });

    if (eomProj) {
      segments.push({
        slide: 1,
        targetId: 'srRepCardEom',
        text: eomProj.isFullMonth
          ? `Bulan ${eomProj.monthName} telah menyelesaikan seluruh ${eomProj.totalWD} hari kerja dengan rata-rata ${formatSpokenIndonesianNumber(eomProj.avgPerWd, 2)} bio per hari.`
          : `Pada bulan ${eomProj.monthName}, telah berjalan ${eomProj.elapsedWD} dari ${eomProj.totalWD} hari kerja dengan rata-rata ${formatSpokenIndonesianNumber(eomProj.avgPerWd, 2)} bio per hari, sehingga potensi closing akhir bulan diproyeksikan ${formatSpokenIndonesianNumber(eomProj.projectedBio, 2)} bio, menyesuaikan kondisi hari kerja aktual manajemen.`
      });
    }

    segments.push({
      slide: 1,
      targetId: 'srRepCardPack',
      text: `Volume pack tercatat ${Math.round(sumPack).toLocaleString('id-ID')} pack dari ${totalRows.toLocaleString('id-ID')} transaksi.`
    });

    segments.push({
      slide: 1,
      targetId: 'srRepCardAmt',
      text: `Total pendapatan mencapai ${formatSpokenRupiah(sumAmt)} dari ${uniqueCount} item produk aktif.`
    });

    const factoryTotal = (sumTspm + sumPartner) || sumBio || 1;
    const pctTspm = ((sumTspm / factoryTotal) * 100).toFixed(1).replace('.', ',');
    const pctPartner = ((sumPartner / factoryTotal) * 100).toFixed(1).replace('.', ',');
    let facText = sumTspm >= sumPartner
      ? `Pada ringkasan pabrik, channel, dan brand family, TSPM mendominasi ${pctTspm} persen dibanding Partner ${pctPartner} persen, dengan kelompok Esse memimpin porsi terbesar.`
      : `Pada ringkasan pabrik, channel, dan brand family, Partner mendominasi ${pctPartner} persen dibanding TSPM ${pctTspm} persen.`;
    if (chList && chList.length > 0) {
      facText += ` Pada channel, kontribusi tertinggi dari ${chList[0].name} sebesar ${formatSpokenIndonesianNumber(chList[0].bio, 2)} bio.`;
    }
    segments.push({ slide: 1, targetId: 'srRepFactoryPanel', text: facText });

    const seq = trendData.sequentialComp;
    let trendText = `Pada empat grafik tren volume untuk Banjarmasin, Batulicin, Hulu Sungai, dan total AMO sebesar ${formatSpokenIndonesianNumber(sumBio, 2)} bio,`;
    if (seq) {
      const dirWord = seq.delta >= 0 ? `naik ${Math.abs(seq.pct).toFixed(1).replace('.', ',')} persen` : `turun ${Math.abs(seq.pct).toFixed(1).replace('.', ',')} persen`;
      trendText += seq.isUnclosedRunRate
        ? ` karena ${seq.currSpoken}, perbandingan dilakukan berbasis run rate harian sebesar ${formatSpokenIndonesianNumber(seq.currVal, 2)} bio per hari, ${dirWord} dibanding ${seq.prevSpoken}.`
        : ` ${seq.currSpoken} mencatat ${formatSpokenIndonesianNumber(seq.currVal, 2)} bio, ${dirWord} dibanding ${seq.prevSpoken}.`;
    } else {
      trendText += ` rata-rata per periode tercatat ${formatSpokenIndonesianNumber(sumBio / Math.max(1, trendData.buckets.length), 2)} bio.`;
    }
    if (ytdBio > 0 && ytdLastYearBio > 0) {
      const yoyDiffPct = ((ytdBio - ytdLastYearBio) / ytdLastYearBio) * 100;
      const dirWord = yoyDiffPct >= 0 ? `tumbuh ${Math.abs(yoyDiffPct).toFixed(1).replace('.', ',')} persen` : `terkoreksi ${Math.abs(yoyDiffPct).toFixed(1).replace('.', ',')} persen`;
      const ytdScopeSpoken = (filterInfo && filterInfo.hasFilter) ? ` ${filterInfo.spokenScope}` : '';
      trendText += ` Akumulasi year to date ${ytdYear}${ytdScopeSpoken} mencapai ${formatSpokenIndonesianNumber(ytdBio, 2)} bio dibanding ${ytdPrevYear} sebesar ${formatSpokenIndonesianNumber(ytdLastYearBio, 2)} bio, atau ${dirWord}.`;
    }
    segments.push({ slide: 1, targetId: 'srRepTrendPanel', text: trendText });

    if (allBrandList && allBrandList.length > 0) {
      let p1Text = `Beralih ke slide kedua, dari ${allBrandList.length} merek aktif, sepuluh besar menyumbang ${top10SharePct.toFixed(1).replace('.', ',')} persen total volume.`;
      if (topRisingBrand && !topRisingBrand.isSingleDay) {
        p1Text += ` Merek yang mengalami kenaikan tertinggi adalah ${topRisingBrand.brand} sebesar ${formatSpokenIndonesianNumber(topRisingBrand.delta, 2)} bio,`;
      }
      if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
        p1Text += ` sedangkan yang mengalami penurunan adalah ${topDecliningBrand.brand} sebesar ${formatSpokenIndonesianNumber(Math.abs(topDecliningBrand.delta), 2)} bio.`;
      }
      segments.push({ slide: 2, targetId: 'srRepSlide2Col1', text: p1Text });
    }

    if (whList && whList.length > 0) {
      const risingWh = whList.filter(w => w.hasDod && w.dodDelta > 0).sort((a, b) => b.dodDelta - a.dodDelta);
      const droppingWh = whList.filter(w => w.hasDod && w.dodDelta < 0).sort((a, b) => a.dodDelta - b.dodDelta);
      let whText = `Pada komposisi brand family dan pergerakan day over day warehouse,`;
      if (risingWh.length > 0) {
        whText += ` ${risingWh[0].name} mencatat kenaikan harian sebesar ${formatSpokenIndonesianNumber(risingWh[0].dodDelta, 2)} bio atau ${Math.abs(risingWh[0].dodPct).toFixed(1).replace('.', ',')} persen`;
        if (droppingWh.length > 0) {
          whText += `, sementara ${droppingWh[0].name} mengalami penyesuaian turun sebesar ${formatSpokenIndonesianNumber(Math.abs(droppingWh[0].dodDelta), 2)} bio.`;
        } else {
          whText += `.`;
        }
      } else if (droppingWh.length > 0) {
        whText += ` ${droppingWh[0].name} mengalami penurunan harian sebesar ${formatSpokenIndonesianNumber(Math.abs(droppingWh[0].dodDelta), 2)} bio atau ${Math.abs(droppingWh[0].dodPct).toFixed(1).replace('.', ',')} persen.`;
      } else {
        whText += ` volume ${whList[0].name} tercatat sebesar ${formatSpokenIndonesianNumber(whList[0].bio, 2)} bio dengan dominasi keluarga Esse.`;
      }
      segments.push({ slide: 2, targetId: 'srRepSlide2Col2', text: whText });
    }

    let regText = `Dan pada pemisahan wilayah WS serta non WS,`;
    if (regWsList && regWsList.length > 0) {
      regText += ` tiga besar region WS ditempati ${regWsList.slice(0, 3).map(r => r.name).join(', ')},`;
    }
    if (regNonWsList && regNonWsList.length > 0) {
      regText += ` sedangkan tiga besar region non WS ditempati ${regNonWsList.slice(0, 3).map(r => r.name).join(', ')}.`;
    }
    segments.push({ slide: 2, targetId: 'srRepSlide2Col3', text: regText });

    return segments;
  }

  // =========================================================================
  // 7. RECORD IMAGE, RECORD VIDEO + AUDIO & DIRECT SHARE WHATSAPP
  // =========================================================================
  function drawExportCanvasFrame(ctx, W, H, slideIdx, m, wavePhase = 0) {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#061020');
    bgGrad.addColorStop(0.55, '#0B1C34');
    bgGrad.addColorStop(1, '#040914');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(14, 116, 144, 0.30)';
    ctx.fillRect(24, 16, W - 48, 52);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 16, W - 48, 52);

    ctx.fillStyle = '#67E8F9';
    ctx.font = 'bold 12px Inter, sans-serif';
    ctx.fillText(`ANALYTICAL ASSISTANT • SLIDE ${slideIdx} OF 2`, 40, 38);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 17px Inter, sans-serif';
    ctx.fillText(slideIdx === 1 ? '1. OVERVIEW, WORKING DAY EOM & TREND' : '2. BRAND, WH PIE & REGION WS / NON WS', 40, 58);

    if (wavePhase > 0) {
      for (let b = 0; b < 7; b++) {
        const bh = 8 + Math.abs(Math.sin(wavePhase * 0.14 + b * 0.9)) * 18;
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(W - 335 + b * 7, 42 - bh / 2, 4, bh);
      }
    }

    ctx.fillStyle = '#BAE6FD';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${formatIsoToSlash(m.dateFrom)} - ${formatIsoToSlash(m.dateTo)}`, W - 40, 38);
    ctx.fillStyle = '#FDE68A';
    ctx.fillText(m.filterInfo?.badgeText || 'Scope: ALL Data', W - 40, 58);
    ctx.textAlign = 'left';

    const drawBox = (x, y, w, h, title) => {
      ctx.fillStyle = 'rgba(13, 30, 52, 0.92)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, h);
      if (title) {
        ctx.fillStyle = '#7DD3FC';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.fillText(title, x + 14, y + 22);
      }
    };

    const baseTotal = m.sumBio || 1;
    const orderedWh = sortWarehousesByPriority(m.whList);

    if (slideIdx === 1) {
      const kpis = [
        { title: 'TOTAL VOLUME BIO', val: formatBioNumber(m.sumBio), sub: `vs LY: ${formatBioNumber(m.periodSameLyBio)}`, col: '#34D399' },
        { title: `POTENSI CLOSING ${m.eomProj?.monthName?.toUpperCase() || 'EOM'}`, val: formatBioNumber(m.eomProj?.projectedBio || 0), sub: `${m.eomProj?.elapsedWD || 0}/${m.eomProj?.totalWD || 0} WD • *Sesuai WD manajemen`, col: '#38BDF8' },
        { title: 'TOTAL VOLUME PACK', val: Math.round(m.sumPack).toLocaleString('id-ID'), sub: `${m.totalRows.toLocaleString('id-ID')} trx • ${m.uniqueCount} SKUs`, col: '#FFFFFF' },
        { title: 'TOTAL AMOUNT (IDR)', val: `Rp ${Math.round(m.sumAmt).toLocaleString('id-ID')}`, sub: 'Gross Revenue', col: '#FBBF24' }
      ];
      const cw = (W - 48 - 36) / 4;
      kpis.forEach((k, i) => {
        const kx = 24 + i * (cw + 12);
        drawBox(kx, 82, cw, 86, k.title);
        ctx.fillStyle = k.col;
        ctx.font = 'bold 21px monospace';
        ctx.fillText(k.val, kx + 14, 128);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '11px Inter, sans-serif';
        ctx.fillText(k.sub, kx + 14, 152);
      });

      const py = 182;
      const ph = H - py - 20;
      drawBox(24, py, 440, ph, 'FACTORY, CH, BRAND FAMILY & ALL WH');
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 12.5px monospace';
      ctx.fillText(`TSPM   : ${formatBioNumber(m.sumTspm)} (${((m.sumTspm / baseTotal) * 100).toFixed(1)}%)`, 38, py + 48);
      ctx.fillStyle = '#FBBF24';
      ctx.fillText(`PARTNER: ${formatBioNumber(m.sumPartner)} (${((m.sumPartner / baseTotal) * 100).toFixed(1)}%)`, 38, py + 68);

      (m.chList || []).slice(0, 2).forEach((c, idx) => {
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 11.5px monospace';
        ctx.fillText(`CH ${c.name}: ${formatBioNumber(c.bio)} (${((c.bio / baseTotal) * 100).toFixed(1)}%)`, 38, py + 98 + idx * 20);
      });

      [
        { n: 'ESSE (TSPM)', v: m.sumEsse },
        { n: 'WIN (PRT)', v: m.sumWin },
        { n: 'CLIMAX (PRT)', v: m.sumClimax },
        { n: 'JUARA (TSPM)', v: m.sumJuara },
        { n: 'OTH TSPM', v: m.sumOtherTspm },
        { n: 'OTH PRT', v: m.sumOtherPartner }
      ].forEach((f, idx) => {
        const colIdx = idx % 2;
        const rowIdx = Math.floor(idx / 2);
        const fx = 38 + colIdx * 208;
        const fy = py + 150 + rowIdx * 24;
        ctx.fillStyle = '#CBD5E1';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`${f.n}: ${formatBioNumber(f.v)}`, fx, fy);
      });

      orderedWh.slice(0, 4).forEach((w, idx) => {
        ctx.fillStyle = '#FDE68A';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`#${idx + 1} ${w.name.slice(0, 16)}: ${formatBioNumber(w.bio)} (${((w.bio / baseTotal) * 100).toFixed(1)}%)`, 38, py + 240 + idx * 22);
      });

      const rightX = 478;
      const rightW = W - rightX - 24;
      drawBox(rightX, py, rightW, ph, `DAILY VOLUME TREND (3 WH + TOTAL AMO) • YTD ${m.ytdYear} VS ${m.ytdPrevYear}`);
      ctx.fillStyle = '#34D399';
      ctx.font = 'bold 12.5px monospace';
      ctx.fillText(`YTD ${m.ytdYear}: ${formatBioNumber(m.ytdBio)} Bio vs ${m.ytdPrevYear}: ${formatBioNumber(m.ytdLastYearBio)} Bio`, rightX + 14, py + 48);

      orderedWh.forEach((w, idx) => {
        const wy = py + 86 + idx * 36;
        ctx.fillStyle = '#E0F2FE';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(`${idx + 1}. ${w.name.padEnd(18, ' ')}: ${formatBioNumber(w.bio)} Bio (${((w.bio / baseTotal) * 100).toFixed(1)}%)`, rightX + 14, wy);
      });
      ctx.fillStyle = '#FBBF24';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`★ TOTAL AMO          : ${formatBioNumber(m.sumBio)} Bio (100,0%)`, rightX + 14, py + 96 + orderedWh.length * 36);
    } else {
      const py = 82;
      const ph = H - py - 20;
      const availW = W - 48 - 24;
      const cW1 = availW * 0.34;
      const cW2 = availW * 0.26;
      const cW3 = availW * 0.40;

      drawBox(24, py, cW1, ph, `BY BRAND ALL (${m.allBrandList.length} SKUs)`);
      (m.allBrandList || []).slice(0, 12).forEach((b, idx) => {
        const ry = py + 48 + idx * 35;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 11.5px monospace';
        ctx.fillText(`#${idx + 1} ${b.name.slice(0, 26)}`, 36, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(`${formatBioNumber(b.bio)} (${((b.bio / baseTotal) * 100).toFixed(0)}%)`, 24 + cW1 - 12, ry);
        ctx.textAlign = 'left';
      });

      const x2 = 24 + cW1 + 12;
      drawBox(x2, py, cW2, ph, 'BRAND FAMILY PIE PER WH');
      sortWarehousesByPriority(m.whBrandFamList).slice(0, 6).forEach((w, idx) => {
        const ry = py + 50 + idx * 72;
        ctx.fillStyle = '#FDE68A';
        ctx.font = 'bold 11.5px Inter, sans-serif';
        ctx.fillText(`#${idx + 1} ${w.name} • ${formatBioNumber(w.bio)}`, x2 + 12, ry);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '10.5px monospace';
        const topFamsStr = (w.famShares || []).slice(0, 3).map(f => `${f.fam} ${f.pct.toFixed(0)}%`).join(' | ');
        ctx.fillText(topFamsStr || '-', x2 + 12, ry + 18);
      });

      const x3 = x2 + cW2 + 12;
      drawBox(x3, py, cW3, ph, 'REGION WS & NON WS (TOP 3 & BOTTOM 3)');
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 11.5px Inter, sans-serif';
      ctx.fillText('TOP 3 REGION WS:', x3 + 12, py + 48);
      (m.regWsList || []).slice(0, 3).forEach((r, idx) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '11.5px monospace';
        ctx.fillText(`#${idx + 1} ${r.name}: ${formatBioNumber(r.bio)} Bio`, x3 + 12, py + 68 + idx * 22);
      });

      ctx.fillStyle = '#FBBF24';
      ctx.font = 'bold 11.5px Inter, sans-serif';
      ctx.fillText('TOP 3 REGION NON WS:', x3 + 12, py + 158);
      (m.regNonWsList || []).slice(0, 3).forEach((r, idx) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '11.5px monospace';
        ctx.fillText(`#${idx + 1} ${r.name}: ${formatBioNumber(r.bio)} Bio`, x3 + 12, py + 178 + idx * 22);
      });

      ctx.fillStyle = '#34D399';
      ctx.font = 'bold 11.5px Inter, sans-serif';
      ctx.fillText('CHANNEL (CH) CONTRIBUTION:', x3 + 12, py + 276);
      (m.chList || []).slice(0, 4).forEach((c, idx) => {
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '11.5px monospace';
        ctx.fillText(`• ${c.name}: ${formatBioNumber(c.bio)} (${((c.bio / baseTotal) * 100).toFixed(1)}%)`, x3 + 12, py + 298 + idx * 22);
      });
    }
  }

  function triggerDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function buildImageBlob() {
    if (!aaState.currentPayload) return null;
    const W = 1280;
    const singleH = 620;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = singleH * 2;
    const ctx = canvas.getContext('2d');
    for (let s = 1; s <= 2; s++) {
      ctx.save();
      ctx.translate(0, (s - 1) * singleH);
      drawExportCanvasFrame(ctx, W, singleH, s, aaState.currentPayload, 0);
      ctx.restore();
    }
    return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/png', 0.95));
  }

  async function buildSyncedVideoWithAudioBlob() {
    if (!aaState.currentPayload) return null;
    const W = 1280;
    const H = 640;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const audioCtx = getSharedAudioContext();
    recordingAudioDest = audioCtx ? audioCtx.createMediaStreamDestination() : null;

    const canvasStream = canvas.captureStream(30);
    const tracks = [...canvasStream.getVideoTracks()];
    if (recordingAudioDest && recordingAudioDest.stream) {
      recordingAudioDest.stream.getAudioTracks().forEach(t => tracks.push(t));
    }
    const mixedStream = new MediaStream(tracks);

    let mimeType = 'video/webm';
    let ext = 'webm';
    if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')) {
      mimeType = 'video/mp4;codecs=avc1';
      ext = 'mp4';
    } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
      mimeType = 'video/webm;codecs=vp9,opus';
      ext = 'webm';
    }

    const recorder = new MediaRecorder(mixedStream, { mimeType, videoBitsPerSecond: 3_500_000 });
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const donePromise = new Promise(resolve => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    recorder.start(250);
    let tick = 0;
    let activeDraw = true;
    const loop = () => {
      if (!activeDraw) return;
      tick += 1;
      drawExportCanvasFrame(ctx, W, H, aaState.activeSlide || 1, aaState.currentPayload, aaState.isSpeaking ? tick : 0);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    await new Promise(resolve => {
      window.QmapsAnalyticalAssistant.startOrResumeVoice(true, resolve);
    });
    await new Promise(r => setTimeout(r, 900));

    activeDraw = false;
    recorder.stop();
    const blob = await donePromise;
    recordingAudioDest = null;
    aaState.lastRecordedVideoExt = ext;
    return blob;
  }

  // =========================================================================
  // 8. PUBLIC API & BINDINGS
  // =========================================================================
  window.QmapsAnalyticalAssistant = {
    init() {
      ensureAssistantOverlayDom();
      try { window.speechSynthesis?.getVoices(); } catch (_) {}
    },

    updateMetrics(metrics) {
      ensureAssistantOverlayDom();
      aaState.currentPayload = metrics;
      aaState.lastRecordedImageBlob = null;
      aaState.lastRecordedVideoBlob = null;
      renderAllPanels(metrics);
    },

    switchSlide(slideNum, isUserClick = false, withWoosh = true) {
      const targetSlide = Number(slideNum) === 2 ? 2 : 1;
      const changed = aaState.activeSlide !== targetSlide;
      if (isUserClick) {
        aaState.manualSlideOverride = true;
        setPresentationProgressiveMode(false);
      }
      aaState.activeSlide = targetSlide;
      if (changed && withWoosh && aaState.isShown) playSlideWooshSfx();

      for (let num = 1; num <= 2; num++) {
        const panel = document.getElementById(`srRepSlide_${num}`);
        const tabBtn = document.getElementById(`srRepSlideTab_${num}`);
        const isMatch = num === targetSlide;
        if (panel) {
          panel.classList.toggle('hidden', !isMatch);
          if (num === 1) {
            panel.classList.toggle('flex', isMatch);
          }
        }
        if (tabBtn) {
          tabBtn.className = isMatch
            ? 'px-3.5 py-1 rounded-full bg-cyan-500/30 text-cyan-100 border border-cyan-300 font-bold text-[11px] cursor-pointer shadow-[0_0_10px_rgba(34,211,238,0.3)]'
            : 'px-3.5 py-1 rounded-full bg-slate-950/75 hover:bg-cyan-950/80 text-slate-200 hover:text-cyan-200 border border-cyan-500/35 font-semibold text-[11px] cursor-pointer transition-colors';
        }
      }
    },

    setVisible(show, autoPlay = false) {
      ensureAssistantOverlayDom();
      aaState.isShown = Boolean(show);
      const overlay = document.getElementById('srRepHoloOverlay');
      if (!overlay) return;

      if (aaState.isShown) {
        overlay.classList.add('is-open');
        playSlideWooshSfx();
        if (autoPlay && aaState.currentPayload && aaState.currentPayload.totalRows > 0) {
          this.startOrResumeVoice(true);
        } else {
          setPresentationProgressiveMode(false);
        }
      } else {
        overlay.classList.remove('is-open');
        this.stopVoice(false);
      }
    },

    startOrResumeVoice(forceRestart = false, onCompleteCallback = null) {
      if (!forceRestart && aaState.isSpeaking && aaState.isPaused) {
        aaState.isPaused = false;
        try { window.speechSynthesis?.resume(); } catch (_) {}
        updateVoiceControlsUi();
        return;
      }

      if (!aaState.currentPayload || !aaState.currentPayload.totalRows) {
        if (typeof showToast === 'function') {
          showToast('Klik tombol Inquiry terlebih dahulu sebelum memulai analisis suara.', 'warning');
        }
        if (onCompleteCallback) onCompleteCallback();
        return;
      }

      this.stopVoice(false);
      aaState.manualSlideOverride = false;
      this.switchSlide(1, false, false);

      setPresentationProgressiveMode(true);
      setVoiceWaveVisible(true, 'Analytical Assistant sedang membacakan ringkasan...');

      aaState.voiceSessionToken += 1;
      const currentToken = aaState.voiceSessionToken;
      const segments = buildNarrationSegments(aaState.currentPayload);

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

      aaState.isSpeaking = true;
      aaState.isPaused = false;
      updateVoiceControlsUi();

      const finishAll = () => {
        this.stopVoice(true);
        if (onCompleteCallback) onCompleteCallback();
      };

      const queue = segments.map((seg, idx) => {
        const u = new SpeechSynthesisUtterance(seg.text);
        u.lang = 'id-ID';
        u.rate = 1.12;
        u.pitch = 1.0;
        u.volume = 1.0;
        if (idVoice) u.voice = idVoice;

        u.onstart = () => {
          if (aaState.voiceSessionToken !== currentToken) return;
          if (!aaState.manualSlideOverride && aaState.activeSlide !== seg.slide) {
            this.switchSlide(seg.slide, false, true);
          }
          if (seg.isWaveIntro) {
            setVoiceWaveVisible(true, seg.text);
          } else {
            playSubtleTopicCueSfx(idx);
            revealAndHighlightTarget(seg.targetId);
          }
        };

        u.onend = () => {
          if (aaState.voiceSessionToken !== currentToken) return;
          if (idx + 1 < queue.length) {
            window.speechSynthesis.speak(queue[idx + 1]);
          } else {
            finishAll();
          }
        };

        u.onerror = () => {
          if (aaState.voiceSessionToken !== currentToken) return;
          if (idx + 1 < queue.length) {
            window.speechSynthesis.speak(queue[idx + 1]);
          } else {
            this.stopVoice(false);
            if (onCompleteCallback) onCompleteCallback();
          }
        };

        return u;
      });

      window.__srUtteranceQueue = queue;

      if (hasSpeechApi) {
        window.speechSynthesis.speak(queue[0]);
      } else {
        let fIdx = 0;
        const step = () => {
          if (aaState.voiceSessionToken !== currentToken) return;
          if (fIdx >= segments.length) { finishAll(); return; }
          const seg = segments[fIdx];
          if (!aaState.manualSlideOverride && aaState.activeSlide !== seg.slide) {
            this.switchSlide(seg.slide, false, true);
          }
          if (seg.isWaveIntro) setVoiceWaveVisible(true, seg.text);
          else { playSubtleTopicCueSfx(fIdx); revealAndHighlightTarget(seg.targetId); }
          fIdx += 1;
          aaState.voiceRafId = setTimeout(step, 2400);
        };
        step();
      }
    },

    pauseVoice() {
      if (!aaState.isSpeaking || aaState.isPaused) return;
      aaState.isPaused = true;
      try { window.speechSynthesis?.pause(); } catch (_) {}
      updateVoiceControlsUi();
    },

    stopVoice(playWakeup = false) {
      aaState.voiceSessionToken += 1;
      aaState.isSpeaking = false;
      aaState.isPaused = false;
      aaState.manualSlideOverride = false;
      if (aaState.voiceRafId) {
        clearTimeout(aaState.voiceRafId);
        aaState.voiceRafId = null;
      }
      window.__srUtteranceQueue = null;
      try { window.speechSynthesis?.cancel(); } catch (_) {}
      setPresentationProgressiveMode(false);
      updateVoiceControlsUi();
      if (playWakeup) playWakeupEndSound();
    },

    async recordImage() {
      if (!aaState.currentPayload || !aaState.currentPayload.totalRows) return;
      const blob = await buildImageBlob();
      if (blob) {
        aaState.lastRecordedImageBlob = blob;
        triggerDownloadBlob(blob, `Analytical_Assistant_${aaState.currentPayload.dateTo}.png`);
        if (typeof showToast === 'function') showToast('Image Presentasi berhasil direkam!', 'success');
      }
    },

    async recordVideo() {
      if (aaState.isRecordingVideo || !aaState.currentPayload || !aaState.currentPayload.totalRows) return;
      const btn = document.getElementById('srRepRecVidBtn');
      const lbl = document.getElementById('srRepRecVidLabel');
      aaState.isRecordingVideo = true;
      if (btn) btn.disabled = true;
      if (lbl) lbl.textContent = 'Recording + Voice...';
      try {
        const blob = await buildSyncedVideoWithAudioBlob();
        if (blob) {
          aaState.lastRecordedVideoBlob = blob;
          triggerDownloadBlob(blob, `Analytical_Assistant_${aaState.currentPayload.dateTo}.${aaState.lastRecordedVideoExt}`);
          if (typeof showToast === 'function') showToast('Video + Suara Presentasi selesai direkam!', 'success');
        }
      } finally {
        aaState.isRecordingVideo = false;
        if (btn) btn.disabled = false;
        if (lbl) lbl.textContent = 'Record Video';
      }
    },

    toggleWaMenu(e) {
      if (e) e.stopPropagation();
      document.getElementById('srRepWaShareDropdown')?.classList.toggle('hidden');
    },

    async shareToWhatsApp(type = 'image') {
      document.getElementById('srRepWaShareDropdown')?.classList.add('hidden');
      if (!aaState.currentPayload || !aaState.currentPayload.totalRows) return;

      const m = aaState.currentPayload;
      const shareText = `*ANALYTICAL ASSISTANT*\n📅 Periode: ${formatIsoToSlash(m.dateFrom)} - ${formatIsoToSlash(m.dateTo)}\n🎯 ${m.filterInfo?.badgeText || 'Scope: ALL Data'}\n• Total Bio: *${formatBioNumber(m.sumBio)} Bio*\n• Total Pack: *${Math.round(m.sumPack).toLocaleString('id-ID')} Pack*\n• Total Amount: *Rp ${Math.round(m.sumAmt).toLocaleString('id-ID')}*`;

      if (type === 'video') {
        if (!aaState.lastRecordedVideoBlob) {
          if (typeof showToast === 'function') showToast('Merekam video + suara presentasi dulu, lalu klik Share WA > Forward Video...', 'info');
          await this.recordVideo();
          return;
        }
        const ext = aaState.lastRecordedVideoExt || 'webm';
        const fname = `Analytical_Assistant_${m.dateTo}.${ext}`;
        const file = new File([aaState.lastRecordedVideoBlob], fname, { type: aaState.lastRecordedVideoBlob.type });
        if (navigator.share) {
          try {
            if (!navigator.canShare || navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: 'ANALYTICAL ASSISTANT', text: shareText });
              return;
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        triggerDownloadBlob(aaState.lastRecordedVideoBlob, fname);
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
        return;
      }

      const blob = aaState.lastRecordedImageBlob || (await buildImageBlob());
      aaState.lastRecordedImageBlob = blob;
      if (blob) {
        const fname = `Analytical_Assistant_${m.dateTo}.png`;
        const file = new File([blob], fname, { type: 'image/png' });
        if (navigator.share) {
          try {
            if (!navigator.canShare || navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: 'ANALYTICAL ASSISTANT', text: shareText });
              return;
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        triggerDownloadBlob(blob, fname);
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
    }
  };
})();
