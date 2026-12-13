// =========================================================================
// QMAPS MODULE: REPORT MNT. -> SALES DETAIL VIEW (HOLOGRAM + REC & WA)
// =========================================================================
(function () {
  window.__QMAPS_SALES_DETAIL_VIEW_LOADED__ = true;

  const ROW_HEIGHT_PX = 24;

  const srState = {
    monthCache: {},          // Cache per 'YYYY-MM'
    comparisonCache: {},     // Cache hasil perhitungan YoY & MTD Working Day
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
    isDashboardShown: false,
    activeSlide: 1,          // 1: Overview & Trend | 2: Brand All & Top 10 | 3: Region, WH & CH DoD
    vScrollRaf: null,
    lastVRange: { start: -1, end: -1, total: -1 },
    isRecordingVideo: false,
    lastRecordedImageBlob: null,
    lastRecordedVideoBlob: null,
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
  // CSS TRANSPARENT HOLOGRAM, PROGRESSIVE REVEAL & VOLUMETRIC PROJECTOR
  // =========================================================================
  function injectHighlightStyles() {
    if (document.getElementById('srRepHighlightStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'srRepHighlightStyles';
    styleEl.textContent = `
      /* Transparent Hologram Overlay di Atas Dashboard Shell */
      #srRepHoloOverlay {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 90;
        display: none;
        flex-direction: column;
        justify-content: space-between;
        padding: 8px 14px 0 14px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        text-rendering: optimizeLegibility;
        background:
          radial-gradient(ellipse 80% 35% at 50% 100%, rgba(56, 189, 248, 0.24) 0%, rgba(14, 116, 144, 0.08) 45%, rgba(6, 14, 28, 0.28) 100%);
        backdrop-filter: blur(2.5px);
        -webkit-backdrop-filter: blur(2.5px);
        overflow: hidden;
        contain: layout paint;
      }
      #srRepHoloOverlay.is-open {
        display: flex;
        animation: srHoloFastFade 0.16s ease-out forwards;
      }
      @keyframes srHoloFastFade {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      /* Top Command Header Translucent */
      .sr-holo-topbar {
        background: linear-gradient(180deg, rgba(7, 17, 32, 0.88) 0%, rgba(10, 24, 44, 0.82) 100%);
        border: 1px solid rgba(56, 189, 248, 0.38);
        border-radius: 10px;
        padding: 6px 10px;
        box-shadow: 0 4px 18px rgba(2, 8, 20, 0.35);
      }

      /* Panel Kaca Hologram Transparan Tajam */
      .sr-holo-glass {
        position: relative;
        z-index: 2;
        background: linear-gradient(165deg, rgba(11, 26, 46, 0.82) 0%, rgba(7, 17, 32, 0.88) 100%);
        border: 1px solid rgba(56, 189, 248, 0.42);
        box-shadow: 0 6px 20px rgba(2, 8, 20, 0.32), inset 0 1px 0 rgba(186, 230, 253, 0.22);
      }

      .sr-num {
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.01em;
      }

      /* Progressive Reveal 1-per-1 Saat Presentasi Berjalan */
      .sr-pres-item {
        transition: opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1), transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.14s ease-out, box-shadow 0.14s ease-out;
      }
      #srRepHoloOverlay.sr-pres-mode .sr-pres-item:not(.sr-pres-revealed) {
        opacity: 0;
        transform: translateY(10px) scale(0.98);
        pointer-events: none;
      }
      #srRepHoloOverlay.sr-pres-mode .sr-pres-item.sr-pres-revealed {
        opacity: 1;
        transform: translateY(0) scale(1);
      }

      /* Highlight Border Sinkron dengan Voice Analysis */
      .sr-laser-active {
        z-index: 20 !important;
        border-color: #FB7185 !important;
        box-shadow: 0 0 0 1.5px rgba(251, 113, 133, 0.95), 0 0 18px rgba(244, 63, 94, 0.4) !important;
      }

      /* Realistic Volumetric Projector Light Bar di Dasar Layar */
      .sr-projector-floor {
        position: relative;
        z-index: 3;
        width: 100%;
        height: 18px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        pointer-events: none;
        flex-shrink: 0;
      }
      .sr-projector-cone {
        width: 68%;
        height: 13px;
        background: conic-gradient(from 180deg at 50% 100%, transparent 125deg, rgba(125, 211, 252, 0.22) 162deg, rgba(224, 242, 254, 0.48) 180deg, rgba(125, 211, 252, 0.22) 198deg, transparent 235deg);
        filter: blur(2px);
      }
      .sr-projector-lens-bar {
        width: 34%;
        min-width: 240px;
        height: 3.5px;
        border-radius: 999px;
        background: linear-gradient(90deg, transparent 0%, #0284C7 18%, #7DD3FC 38%, #FFFFFF 50%, #7DD3FC 62%, #0284C7 82%, transparent 100%);
        box-shadow:
          0 -3px 14px 2px rgba(56, 189, 248, 0.85),
          0 -8px 26px 5px rgba(14, 165, 233, 0.45);
      }
      .sr-projector-housing {
        width: 38%;
        min-width: 270px;
        height: 4px;
        background: linear-gradient(180deg, #1E293B 0%, #090D16 100%);
        border-top: 1px solid rgba(148, 163, 184, 0.45);
        border-radius: 4px 4px 0 0;
      }
    `;
    document.head.appendChild(styleEl);
  }

  let activeHighlightId = '';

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
      document.querySelectorAll('.sr-pres-item').forEach(el => {
        el.classList.add('sr-pres-revealed');
        el.classList.remove('sr-laser-active');
      });
    }
    activeHighlightId = '';
  }

  function clearAllHighlights() {
    setPresentationProgressiveMode(false);
  }

  function revealAndHighlightTarget(targetId) {
    if (!targetId) return;
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      targetEl.classList.add('sr-pres-revealed');
    }
    if (activeHighlightId === targetId) return;
    activeHighlightId = targetId;
    document.querySelectorAll('.sr-laser-active').forEach(el => {
      if (el.id !== targetId) el.classList.remove('sr-laser-active');
    });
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
      const dur = 0.19;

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
      gain.gain.linearRampToValueAtTime(0.15, now + dur * 0.35);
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
  // RECORD IMAGE (3 SLIDE), RECORD VIDEO (3 SLIDE) & SHARE TO WHATSAPP
  // =========================================================================
  function drawSlideCanvasFrame(ctx, W, H, slideIdx, m) {
    // Background gelap elegan untuk export media agar kontras tinggi saat dibagikan di WA
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#071224');
    bgGrad.addColorStop(0.55, '#0C1E38');
    bgGrad.addColorStop(1, '#050B16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Top Header Banner
    ctx.fillStyle = 'rgba(14, 116, 144, 0.28)';
    ctx.fillRect(24, 18, W - 48, 54);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 18, W - 48, 54);

    ctx.fillStyle = '#67E8F9';
    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.fillText(`BIO SALES PERFORMANCE • SLIDE ${slideIdx} OF 3`, 40, 41);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px Inter, sans-serif';
    const slideTitles = {
      1: '1. OVERVIEW, WORKING DAY EOM PROJECTION & TREND',
      2: '2. DETAIL PERFORMANCE BY BRAND ALL & TOP 10',
      3: '3. REGION (WS & NON WS), WAREHOUSE & CHANNEL DoD'
    };
    ctx.fillText(slideTitles[slideIdx] || '', 40, 62);

    ctx.fillStyle = '#BAE6FD';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${formatIsoToSlash(m.dateFrom)} - ${formatIsoToSlash(m.dateTo)}`, W - 40, 41);
    ctx.fillStyle = '#FDE68A';
    ctx.fillText(m.filterInfo?.badgeText || 'Scope: ALL Data', W - 40, 62);
    ctx.textAlign = 'left';

    const drawGlassBox = (x, y, w, h, title, borderCol = 'rgba(56,189,248,0.45)') => {
      ctx.fillStyle = 'rgba(15, 34, 58, 0.88)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, h);
      if (title) {
        ctx.fillStyle = '#7DD3FC';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.fillText(title, x + 14, y + 22);
      }
    };

    const baseTotal = m.sumBio || 1;

    if (slideIdx === 1) {
      // 4 KPI Cards
      const kpis = [
        { title: 'TOTAL VOLUME BIO', val: formatBioNumber(m.sumBio), sub: `vs LY: ${formatBioNumber(m.periodSameLyBio)}`, col: '#34D399' },
        { title: `POTENSI CLOSING ${m.eomProj?.monthName?.toUpperCase() || 'EOM'}`, val: formatBioNumber(m.eomProj?.projectedBio || 0), sub: `${m.eomProj?.elapsedWD || 0}/${m.eomProj?.totalWD || 0} WD • Avg ${formatBioNumber(m.eomProj?.avgPerWd || 0)}/WD`, col: '#38BDF8' },
        { title: 'TOTAL VOLUME PACK', val: Math.round(m.sumPack).toLocaleString('id-ID'), sub: `${m.totalRows.toLocaleString('id-ID')} trx • ${m.uniqueCount} SKUs`, col: '#FFFFFF' },
        { title: 'TOTAL AMOUNT (IDR)', val: `Rp ${Math.round(m.sumAmt).toLocaleString('id-ID')}`, sub: 'Gross Revenue', col: '#FBBF24' }
      ];
      const cw = (W - 48 - 36) / 4;
      kpis.forEach((k, i) => {
        const kx = 24 + i * (cw + 12);
        drawGlassBox(kx, 88, cw, 88, k.title);
        ctx.fillStyle = k.col;
        ctx.font = 'bold 22px monospace';
        ctx.fillText(k.val, kx + 14, 134);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '11px Inter, sans-serif';
        ctx.fillText(k.sub, kx + 14, 158);
      });

      // Lower 3 Panels
      const py = 192;
      const ph = H - py - 24;
      // Col 1: Factory, CH & WH
      drawGlassBox(24, py, 330, ph, 'FACTORY, CH & ALL WAREHOUSE');
      const pctT = ((m.sumTspm / baseTotal) * 100).toFixed(1);
      const pctP = ((m.sumPartner / baseTotal) * 100).toFixed(1);
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`TSPM   : ${formatBioNumber(m.sumTspm)} (${pctT}%)`, 38, py + 52);
      ctx.fillStyle = '#FBBF24';
      ctx.fillText(`PARTNER: ${formatBioNumber(m.sumPartner)} (${pctP}%)`, 38, py + 74);

      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillText('CHANNEL (CH):', 38, py + 106);
      (m.chList || []).slice(0, 3).forEach((c, idx) => {
        const cp = ((c.bio / baseTotal) * 100).toFixed(1);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '12px monospace';
        ctx.fillText(`• ${c.name}: ${formatBioNumber(c.bio)} (${cp}%)`, 38, py + 126 + idx * 20);
      });

      ctx.fillStyle = '#FDE68A';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillText('WAREHOUSE (WH):', 38, py + 196);
      (m.whList || []).slice(0, 6).forEach((w, idx) => {
        const wp = ((w.bio / baseTotal) * 100).toFixed(1);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '11.5px monospace';
        ctx.fillText(`#${idx + 1} ${w.name.slice(0, 16)}: ${formatBioNumber(w.bio)} (${wp}%)`, 38, py + 216 + idx * 20);
      });

      // Col 2: Brand Family Share
      drawGlassBox(368, py, 410, ph, 'VOLUME & SHARE BY BRAND FAMILY');
      const fams = [
        { n: 'ESSE (TSPM)', v: m.sumEsse, c: '#38BDF8' },
        { n: 'WIN (PARTNER)', v: m.sumWin, c: '#FBBF24' },
        { n: 'CLIMAX (PARTNER)', v: m.sumClimax, c: '#F59E0B' },
        { n: 'JUARA (TSPM)', v: m.sumJuara, c: '#60A5FA' },
        { n: 'OTHER TSPM', v: m.sumOtherTspm, c: '#0284C7' },
        { n: 'OTHER PARTNER', v: m.sumOtherPartner, c: '#D97706' }
      ];
      fams.forEach((f, idx) => {
        const fy = py + 54 + idx * 44;
        const fp = (f.v / baseTotal) * 100;
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.fillText(f.n, 382, fy);
        ctx.textAlign = 'right';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`${formatBioNumber(f.v)} (${fp.toFixed(1)}%)`, 762, fy);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#1E293B';
        ctx.fillRect(382, fy + 8, 380, 10);
        ctx.fillStyle = f.c;
        ctx.fillRect(382, fy + 8, Math.max(2, (Math.min(100, fp) / 100) * 380), 10);
      });

      // Col 3: Trend & YTD
      drawGlassBox(792, py, W - 816, ph, `VOLUME TREND & YTD ${m.ytdYear} VS ${m.ytdPrevYear}`);
      ctx.fillStyle = '#34D399';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`YTD ${m.ytdYear}: ${formatBioNumber(m.ytdBio)} Bio`, 806, py + 52);
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`YTD ${m.ytdPrevYear}: ${formatBioNumber(m.ytdLastYearBio)} Bio`, 806, py + 74);

      const tData = buildAggregatedTrendSeries(m.dailyBioMap, m.dateFrom, m.dateTo, m.eomProj);
      const bkts = tData.buckets.slice(-12);
      if (bkts.length > 0) {
        const maxV = Math.max(...bkts.map(b => b.val), 1);
        const gx = 812;
        const gy = py + 115;
        const gw = W - 848;
        const gh = ph - 155;
        const step = gw / bkts.length;
        bkts.forEach((b, i) => {
          const bh = Math.max(4, (b.val / maxV) * gh);
          const bx = gx + i * step + step * 0.2;
          const bw = step * 0.6;
          const by = gy + gh - bh;
          ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(formatBioNumber(b.val), bx + bw / 2, by - 5);
          ctx.fillStyle = '#BAE6FD';
          ctx.fillText(b.shortLabel, bx + bw / 2, gy + gh + 16);
        });
        ctx.textAlign = 'left';
      }
    } else if (slideIdx === 2) {
      const py = 88;
      const ph = H - py - 24;
      drawGlassBox(24, py, 740, ph, `TOP 14 BRAND PERFORMANCE (${m.allBrandList.length} ACTIVE SKUs)`);
      (m.allBrandList || []).slice(0, 14).forEach((b, idx) => {
        const ry = py + 48 + idx * 34;
        const bp = (b.bio / baseTotal) * 100;
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`#${idx + 1}`, 38, ry);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.fillText(b.name.slice(0, 26), 72, ry);

        ctx.fillStyle = '#1E293B';
        ctx.fillRect(300, ry - 10, 260, 11);
        ctx.fillStyle = b.factory === 'TSPM' ? '#38BDF8' : '#FBBF24';
        ctx.fillRect(300, ry - 10, Math.max(2, (Math.min(100, bp) / 100) * 260), 11);

        ctx.fillStyle = '#FDE68A';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${formatBioNumber(b.bio)} (${bp.toFixed(1)}%)`, 748, ry);
        ctx.textAlign = 'left';
      });

      drawGlassBox(780, py, W - 804, ph, 'BRAND PORTFOLIO & TOP 10 INSIGHT', 'rgba(52,211,153,0.45)');
      ctx.fillStyle = '#FDE68A';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`Top 10 Contribution Share: ${(m.top10SharePct || 0).toFixed(1)}%`, 796, py + 54);

      if (m.topRisingBrand) {
        ctx.fillStyle = '#34D399';
        ctx.font = 'bold 12.5px Inter, sans-serif';
        ctx.fillText(`▲ TOP 10 NAIK: ${m.topRisingBrand.brand}`, 796, py + 92);
        ctx.font = '12px monospace';
        ctx.fillText(`+${formatBioNumber(m.topRisingBrand.delta)} Bio (+${Math.min(999, m.topRisingBrand.growthPct).toFixed(1)}%)`, 796, py + 112);
      }
      if (m.topDecliningBrand) {
        ctx.fillStyle = '#FB7185';
        ctx.font = 'bold 12.5px Inter, sans-serif';
        ctx.fillText(`▼ TOP 10 TURUN: ${m.topDecliningBrand.brand}`, 796, py + 148);
        ctx.font = '12px monospace';
        ctx.fillText(`${formatBioNumber(m.topDecliningBrand.delta)} Bio (-${Math.min(100, Math.abs(m.topDecliningBrand.growthPct)).toFixed(1)}%)`, 796, py + 168);
      }
    } else {
      const py = 88;
      const ph = H - py - 24;
      const colW = (W - 48 - 24) / 3;

      // Col 1: Region DoD
      drawGlassBox(24, py, colW, ph, 'ALL REGION & PER REGION (DoD)');
      (m.regionList || []).slice(0, 13).forEach((rg, idx) => {
        const ry = py + 48 + idx * 35;
        const rp = (rg.bio / baseTotal) * 100;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`#${idx + 1} ${rg.name}`, 38, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(`${formatBioNumber(rg.bio)} (${rp.toFixed(1)}%)`, 24 + colW - 14, ry);
        ctx.textAlign = 'left';
      });

      // Col 2: Top 5 REG WS & Top 5 REG NON WS
      drawGlassBox(24 + colW + 12, py, colW, ph, 'TOP 5 REG WS & TOP 5 REG NON WS', 'rgba(251,191,36,0.45)');
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.fillText('TOP 5 REGION WS:', 38 + colW + 12, py + 48);
      (m.regWsList || []).slice(0, 5).forEach((r, idx) => {
        const ry = py + 72 + idx * 32;
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '12px monospace';
        ctx.fillText(`#${idx + 1} ${r.name}: ${formatBioNumber(r.bio)} Bio`, 38 + colW + 12, ry);
      });

      ctx.fillStyle = '#FBBF24';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.fillText('TOP 5 REGION NON WS:', 38 + colW + 12, py + 256);
      (m.regNonWsList || []).slice(0, 5).forEach((r, idx) => {
        const ry = py + 280 + idx * 32;
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '12px monospace';
        ctx.fillText(`#${idx + 1} ${r.name}: ${formatBioNumber(r.bio)} Bio`, 38 + colW + 12, ry);
      });

      // Col 3: WH & CH DoD
      drawGlassBox(24 + (colW + 12) * 2, py, colW, ph, 'WAREHOUSE & CHANNEL (CH) DoD', 'rgba(52,211,153,0.45)');
      (m.whList || []).slice(0, 8).forEach((w, idx) => {
        const ry = py + 48 + idx * 34;
        const wp = (w.bio / baseTotal) * 100;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`#${idx + 1} ${w.name.slice(0, 15)}`, 38 + (colW + 12) * 2, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#34D399';
        ctx.fillText(`${formatBioNumber(w.bio)} (${wp.toFixed(1)}%)`, W - 38, ry);
        ctx.textAlign = 'left';
      });
    }
  }

  async function generateThreeSlideCompositeImageBlob() {
    if (!srState.lastMetrics) return null;
    const W = 1280;
    const singleH = 620;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = singleH * 3;
    const ctx = canvas.getContext('2d');

    for (let s = 1; s <= 3; s++) {
      ctx.save();
      ctx.translate(0, (s - 1) * singleH);
      drawSlideCanvasFrame(ctx, W, singleH, s, srState.lastMetrics);
      ctx.restore();
    }

    return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png', 0.95));
  }

  async function generateThreeSlideVideoBlob() {
    if (!srState.lastMetrics) return null;
    const W = 1280;
    const H = 640;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

    const recDonePromise = new Promise(resolve => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    });

    recorder.start();
    // Rekam Slide 1 -> Slide 2 -> Slide 3 (masing-masing 2.4 detik)
    for (let s = 1; s <= 3; s++) {
      window.switchDashboardSlide(s, false, true);
      const startT = performance.now();
      while (performance.now() - startT < 2400) {
        drawSlideCanvasFrame(ctx, W, H, s, srState.lastMetrics);
        await new Promise(r => requestAnimationFrame(r));
      }
    }
    recorder.stop();
    const blob = await recDonePromise;
    window.switchDashboardSlide(1, false, false);
    return blob;
  }

  function buildWhatsAppShareSummaryText(m) {
    const scope = m.filterInfo?.badgeText || 'Scope: ALL Data';
    const eomLine = m.eomProj
      ? `\n📈 Potensi Closing ${m.eomProj.monthName}: *${formatBioNumber(m.eomProj.projectedBio)} Bio* (${m.eomProj.elapsedWD}/${m.eomProj.totalWD} WD)`
      : '';
    return `*ANALYTICAL ASSISTANT*\n` +
      `📅 Periode: ${formatIsoToSlash(m.dateFrom)} - ${formatIsoToSlash(m.dateTo)}\n` +
      `🎯 ${scope}\n` +
      `• Total Volume Bio: *${formatBioNumber(m.sumBio)} Bio*\n` +
      `• Total Volume Pack: *${Math.round(m.sumPack).toLocaleString('id-ID')} Pack*\n` +
      `• Total Amount: *Rp ${Math.round(m.sumAmt).toLocaleString('id-ID')}*` +
      eomLine;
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

  window.recordThreeSlideImage = async function () {
    if (!srState.hasQueried || !srState.lastMetrics || srState.lastMetrics.totalRows === 0) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum Record Image.', 'warning');
      return;
    }
    const btn = document.getElementById('srRepRecImgBtn');
    if (btn) btn.disabled = true;
    try {
      const blob = await generateThreeSlideCompositeImageBlob();
      if (blob) {
        srState.lastRecordedImageBlob = blob;
        const fname = `Bio_Sales_3Slide_${srState.lastMetrics.dateTo}.png`;
        triggerDownloadBlob(blob, fname);
        if (typeof showToast === 'function') showToast('Image 3 Slide berhasil direkam & diunduh!', 'success');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.recordThreeSlideVideo = async function () {
    if (srState.isRecordingVideo) return;
    if (!srState.hasQueried || !srState.lastMetrics || srState.lastMetrics.totalRows === 0) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum Record Video.', 'warning');
      return;
    }
    const btn = document.getElementById('srRepRecVidBtn');
    const lbl = document.getElementById('srRepRecVidLabel');
    srState.isRecordingVideo = true;
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Recording 3 Slides...';
    try {
      const blob = await generateThreeSlideVideoBlob();
      if (blob) {
        srState.lastRecordedVideoBlob = blob;
        const fname = `Bio_Sales_3Slide_${srState.lastMetrics.dateTo}.webm`;
        triggerDownloadBlob(blob, fname);
        if (typeof showToast === 'function') showToast('Video 3 Slide berhasil direkam & diunduh!', 'success');
      }
    } finally {
      srState.isRecordingVideo = false;
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = 'Record Video';
    }
  };

  window.toggleWaShareMenu = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('srRepWaShareDropdown');
    if (menu) menu.classList.toggle('hidden');
  };

  window.shareThreeSlideToWhatsApp = async function (mediaType = 'image') {
    const menu = document.getElementById('srRepWaShareDropdown');
    if (menu) menu.classList.add('hidden');

    if (!srState.hasQueried || !srState.lastMetrics || srState.lastMetrics.totalRows === 0) {
      if (typeof showToast === 'function') showToast('Klik Inquiry terlebih dahulu sebelum Share ke WhatsApp.', 'warning');
      return;
    }

    const shareText = buildWhatsAppShareSummaryText(srState.lastMetrics);
    let blob = null;
    let filename = '';

    if (mediaType === 'video') {
      if (typeof showToast === 'function') showToast('Menyiapkan video 3 slide untuk WhatsApp...', 'info');
      blob = srState.lastRecordedVideoBlob || (await generateThreeSlideVideoBlob());
      srState.lastRecordedVideoBlob = blob;
      filename = `Bio_Sales_3Slide_${srState.lastMetrics.dateTo}.webm`;
    } else {
      blob = srState.lastRecordedImageBlob || (await generateThreeSlideCompositeImageBlob());
      srState.lastRecordedImageBlob = blob;
      filename = `Bio_Sales_3Slide_${srState.lastMetrics.dateTo}.png`;
    }

    if (blob) {
      const file = new File([blob], filename, { type: blob.type });
      // Coba Native Web Share dengan lampiran file (bekerja langsung di Android/iOS/Windows Share)
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'ANALYTICAL ASSISTANT',
            text: shareText
          });
          return;
        } catch (_) {}
      }
      // Fallback Desktop: Unduh file otomatis & buka WhatsApp dengan ringkasan teks
      triggerDownloadBlob(blob, filename);
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText + `\n\n(Lampirkan file ${filename} yang baru terunduh)`)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // =========================================================================
  // SLIDE SWITCHER (3 SLIDE) & TRANSPARENT HOLOGRAM PLAY/BACK
  // =========================================================================
  window.switchDashboardSlide = function (slideNum, isUserClick = false, withWoosh = true) {
    const targetSlide = Number(slideNum) || 1;
    const changed = srState.activeSlide !== targetSlide;
    if (isUserClick) {
      srState.manualSlideOverride = true;
      setPresentationProgressiveMode(false);
    }
    srState.activeSlide = targetSlide;

    if (changed && withWoosh && srState.isDashboardShown) {
      playSlideWooshSfx();
    }

    for (let num = 1; num <= 3; num++) {
      const panel = document.getElementById(`srRepSlide_${num}`);
      const tabBtn = document.getElementById(`srRepSlideTab_${num}`);
      const isMatch = num === targetSlide;
      if (panel) {
        panel.classList.toggle('hidden', !isMatch);
        panel.classList.toggle('flex', isMatch);
      }
      if (tabBtn) {
        tabBtn.className = isMatch
          ? 'px-3.5 py-1 rounded-full bg-cyan-500/30 text-cyan-100 border border-cyan-300 font-bold text-[11px] cursor-pointer shadow-[0_0_10px_rgba(34,211,238,0.3)]'
          : 'px-3.5 py-1 rounded-full bg-slate-950/75 hover:bg-cyan-950/80 text-slate-200 hover:text-cyan-200 border border-cyan-500/35 font-semibold text-[11px] cursor-pointer transition-colors';
      }
    }
  };

  window.setBioSalesDashboardVisible = function (show, autoPlayVoice = false) {
    const nextState = Boolean(show);
    srState.isDashboardShown = nextState;

    const overlay = document.getElementById('srRepHoloOverlay');
    if (overlay) {
      if (nextState) {
        overlay.classList.add('is-open');
        playSlideWooshSfx();
        if (autoPlayVoice && srState.hasQueried && srState.lastMetrics && srState.lastMetrics.totalRows > 0) {
          window.startOrResumeSalesVoiceAnalysis(true);
        } else {
          setPresentationProgressiveMode(false);
        }
      } else {
        overlay.classList.remove('is-open');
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
  // DATA SCIENCE ENGINE: WORKING DAY EOM PROJECTION, RUN-RATE MoM, DoD, YoY
  // =========================================================================
  function countWorkingDaysMonToSat(year, month1Based, upToDay = null) {
    const daysInMonth = new Date(year, month1Based, 0).getDate();
    const limitDay = upToDay !== null ? Math.min(daysInMonth, Math.max(1, upToDay)) : daysInMonth;
    let wdCount = 0;
    for (let d = 1; d <= limitDay; d++) {
      const dow = new Date(year, month1Based - 1, d).getDay();
      if (dow !== 0) wdCount++;
    }
    return { wdCount, daysInMonth };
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

  function determineTimeGranularity(dateFromIso, dateToIso, dailyBioMap) {
    const monthKeys = getMonthKeysInRange(dateFromIso, dateToIso);
    const monthSpan = monthKeys.length;

    const yearsSet = new Set();
    monthKeys.forEach(mk => yearsSet.add(mk.slice(0, 4)));
    Object.keys(dailyBioMap || {}).forEach(d => yearsSet.add(d.slice(0, 4)));
    const sortedYears = Array.from(yearsSet).sort();

    if (monthSpan >= 24) return { mode: 'YEAR', monthSpan, sortedYears };
    if (monthSpan >= 12) return { mode: 'QUARTER', monthSpan, sortedYears };
    if (monthSpan >= 3) return { mode: 'MONTH', monthSpan, sortedYears };
    if (monthSpan === 2) return { mode: 'WEEK', monthSpan, sortedYears };
    return { mode: 'DAY', monthSpan, sortedYears };
  }

  function buildAggregatedTrendSeries(dailyBioMap, dateFromIso, dateToIso, eomProj = null) {
    const gran = determineTimeGranularity(dateFromIso, dateToIso, dailyBioMap);
    const sortedDates = Object.keys(dailyBioMap || {}).sort();

    const bucketMap = {};
    sortedDates.forEach(d => {
      const val = dailyBioMap[d] || 0;
      const [y, m] = d.split('-');
      const mIdx = Number(m) - 1;

      if (gran.mode === 'YEAR') {
        const key = y;
        if (!bucketMap[key]) {
          bucketMap[key] = { key, shortLabel: y, fullLabel: `Tahun ${y}`, spokenLabel: `tahun ${y}`, val: 0 };
        }
        bucketMap[key].val += val;
      } else if (gran.mode === 'QUARTER') {
        const qNum = Math.floor(mIdx / 3) + 1;
        const key = `${y}-Q${qNum}`;
        if (!bucketMap[key]) {
          bucketMap[key] = { key, shortLabel: `Q${qNum}'${y.slice(2)}`, fullLabel: `Q${qNum} ${y}`, spokenLabel: `kuartal ${qNum} tahun ${y}`, val: 0 };
        }
        bucketMap[key].val += val;
      } else if (gran.mode === 'MONTH') {
        const key = `${y}-${m}`;
        if (!bucketMap[key]) {
          bucketMap[key] = { key, shortLabel: `${MONTH_SHORT_ID[mIdx]}'${y.slice(2)}`, fullLabel: `${MONTH_NAMES_ID[mIdx]} ${y}`, spokenLabel: `bulan ${MONTH_NAMES_ID[mIdx]} ${y}`, val: 0 };
        }
        bucketMap[key].val += val;
      } else if (gran.mode === 'WEEK') {
        const wk = getIsoWeekInfo(d);
        if (!bucketMap[wk.key]) {
          bucketMap[wk.key] = { key: wk.key, shortLabel: wk.shortLabel, fullLabel: wk.fullLabel, spokenLabel: wk.spokenLabel, val: 0 };
        }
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

      if (gran.mode === 'MONTH' && eomProj && !eomProj.isFullMonth) {
        const [pY, pM] = prevB.key.split('-').map(Number);
        const { wdCount: prevFullWd } = countWorkingDaysMonToSat(pY, pM, null);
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
          code: codeMap[gran.mode] || 'PoP',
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

    return { mode: gran.mode, buckets, sequentialComp, sortedDates };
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

  // =========================================================================
  // FILTER CONTEXT BUILDER & AI VOICE ANALYSIS (100% SYNC + PROGRESSIVE REVEAL)
  // =========================================================================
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

  function updateVoiceControlsUi() {
    const startResumeBtn = document.getElementById('srRepVoiceStartBtn');
    const pauseBtn = document.getElementById('srRepVoicePauseBtn');
    const stopBtn = document.getElementById('srRepVoiceStopBtn');
    const statusPill = document.getElementById('srRepVoiceStatusPill');

    if (srState.isSpeakingAnalysis && !srState.isPausedAnalysis) {
      if (startResumeBtn) {
        startResumeBtn.innerHTML = `<span>↻</span><span>Restart</span>`;
        startResumeBtn.className = 'px-2.5 py-1 bg-cyan-950/90 hover:bg-cyan-900 text-cyan-200 border border-cyan-400/50 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (pauseBtn) {
        pauseBtn.disabled = false;
        pauseBtn.className = 'px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (stopBtn) {
        stopBtn.disabled = false;
        stopBtn.className = 'px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (statusPill) {
        statusPill.textContent = '🔊 Analyzing Live...';
        statusPill.className = 'px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-bold text-[10px]';
      }
    } else if (srState.isSpeakingAnalysis && srState.isPausedAnalysis) {
      if (startResumeBtn) {
        startResumeBtn.innerHTML = `<span>▶</span><span>Resume</span>`;
        startResumeBtn.className = 'px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 text-slate-950 border border-emerald-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (pauseBtn) {
        pauseBtn.disabled = true;
        pauseBtn.className = 'px-2.5 py-1 bg-slate-800/70 text-slate-500 border border-slate-700 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-not-allowed';
      }
      if (stopBtn) {
        stopBtn.disabled = false;
        stopBtn.className = 'px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white border border-rose-400 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer';
      }
      if (statusPill) {
        statusPill.textContent = '⏸ Paused';
        statusPill.className = 'px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-200 font-bold text-[10px]';
      }
    } else {
      if (startResumeBtn) {
        startResumeBtn.innerHTML = `<span>▶</span><span>Start Analysis</span>`;
        startResumeBtn.className = 'px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer';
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
        statusPill.className = 'px-2.5 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-200 font-bold text-[10px]';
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
      clearTimeout(srState.voiceRafId);
      srState.voiceRafId = null;
    }
    window.__srUtteranceQueue = null;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
    // Setelah selesai pembacaan Slide 3 / Stop -> tampilkan semua card & chart tetap terlihat
    setPresentationProgressiveMode(false);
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

  function buildIndonesianAnalysisSegments(m) {
    const {
      sumBio, sumPack, sumAmt, uniqueCount,
      sumTspm, sumPartner,
      dailyBioMap, dateFrom, dateTo, totalRows,
      periodSameLyBio, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
      eomProj, topRisingBrand, topDecliningBrand, top10SharePct,
      chList, regionList, whList, allBrandList, regWsList, regNonWsList, filterInfo
    } = m;

    const segments = [];
    const trendData = buildAggregatedTrendSeries(dailyBioMap, dateFrom, dateTo, eomProj);

    const scopeText = (filterInfo && filterInfo.spokenScope) ? filterInfo.spokenScope : 'untuk seluruh wilayah';
    const periodText = dateFrom === dateTo
      ? `tanggal ${formatIndonesianFullDate(dateFrom)}`
      : `periode ${formatIndonesianFullDate(dateFrom)} hingga ${formatIndonesianFullDate(dateTo)}`;

    // 1. SLIDE 1 - CARD 1: TOTAL VOLUME BIO
    let bioText = `Analisis performa penjualan Bio ${scopeText}, ${periodText}, mencapai ${formatSpokenIndonesianNumber(sumBio, 2)} bio.`;
    if (periodSameLyBio > 0) {
      const yoyPeriodPct = ((sumBio - periodSameLyBio) / periodSameLyBio) * 100;
      const pctAbs = Math.abs(yoyPeriodPct).toFixed(1).replace('.', ',');
      const dirWord = yoyPeriodPct >= 0 ? `naik ${pctAbs} persen` : `turun ${pctAbs} persen`;
      bioText += ` Dibanding periode yang sama tahun lalu sebesar ${formatSpokenIndonesianNumber(periodSameLyBio, 2)} bio, volume tercatat ${dirWord}.`;
    }
    segments.push({ slide: 1, targetId: 'srRepCardBio', text: bioText });

    // 2. SLIDE 1 - CARD 2: POTENSI CLOSING EOM (WORKING DAY + DISCLAIMER)
    if (eomProj) {
      if (eomProj.isFullMonth) {
        segments.push({
          slide: 1,
          targetId: 'srRepCardEom',
          text: `Bulan ${eomProj.monthName} telah menyelesaikan seluruh ${eomProj.totalWD} hari kerja dengan rata-rata ${formatSpokenIndonesianNumber(eomProj.avgPerWd, 2)} bio per hari kerja.`
        });
      } else {
        segments.push({
          slide: 1,
          targetId: 'srRepCardEom',
          text: `Pada bulan ${eomProj.monthName}, telah berjalan ${eomProj.elapsedWD} dari ${eomProj.totalWD} hari kerja dengan rata-rata ${formatSpokenIndonesianNumber(eomProj.avgPerWd, 2)} bio per hari, sehingga potensi closing akhir bulan diproyeksikan ${formatSpokenIndonesianNumber(eomProj.projectedBio, 2)} bio, menyesuaikan kondisi hari kerja aktual manajemen.`
        });
      }
    }

    // 3. SLIDE 1 - CARD 3: VOLUME PACK
    segments.push({
      slide: 1,
      targetId: 'srRepCardPack',
      text: `Volume pack tercatat ${Math.round(sumPack).toLocaleString('id-ID')} pack dari ${totalRows.toLocaleString('id-ID')} transaksi.`
    });

    // 4. SLIDE 1 - CARD 4: TOTAL AMOUNT IDR
    segments.push({
      slide: 1,
      targetId: 'srRepCardAmt',
      text: `Total pendapatan mencapai ${formatSpokenRupiah(sumAmt)} dari ${uniqueCount} item produk aktif.`
    });

    // 5. SLIDE 1 - PANEL 1: FACTORY, CH & ALL WH
    const factoryTotal = (sumTspm + sumPartner) || sumBio || 1;
    const pctTspm = ((sumTspm / factoryTotal) * 100).toFixed(1).replace('.', ',');
    const pctPartner = ((sumPartner / factoryTotal) * 100).toFixed(1).replace('.', ',');
    let factoryAndChText = sumTspm >= sumPartner
      ? `Pada kontribusi pabrik, TSPM mendominasi ${pctTspm} persen dibanding Partner ${pctPartner} persen.`
      : `Pada kontribusi pabrik, Partner mendominasi ${pctPartner} persen dibanding TSPM ${pctTspm} persen.`;

    if (Array.isArray(chList) && chList.length > 0) {
      const topCh = chList[0];
      const topChPct = ((topCh.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      factoryAndChText += ` Pada channel, kontribusi tertinggi dari ${topCh.name} sebesar ${formatSpokenIndonesianNumber(topCh.bio, 2)} bio atau ${topChPct} persen.`;
    }
    segments.push({ slide: 1, targetId: 'srRepFactoryPanel', text: factoryAndChText });

    // 6. SLIDE 1 - PANEL 2: BRAND FAMILY SHARE
    segments.push({
      slide: 1,
      targetId: 'srRepBrandPanel',
      text: `Pada rincian brand family, posisi teratas dipimpin kelompok Esse diikuti Win dan Climax.`
    });

    // 7. SLIDE 1 - PANEL 3: VOLUME TREND & YTD VS LY
    const seq = trendData.sequentialComp;
    let trendText = '';
    if (seq) {
      const pctAbs = Math.abs(seq.pct).toFixed(1).replace('.', ',');
      const dirWord = seq.delta >= 0 ? `naik ${pctAbs} persen` : `turun ${pctAbs} persen`;
      if (seq.isUnclosedRunRate) {
        trendText = `Karena ${seq.currSpoken}, perbandingan dilakukan berbasis run rate harian, yaitu ${formatSpokenIndonesianNumber(seq.currVal, 2)} bio per hari kerja, ${dirWord} dibanding rata-rata ${seq.prevSpoken} sebesar ${formatSpokenIndonesianNumber(seq.prevVal, 2)} bio per hari.`;
      } else {
        trendText = `Secara tren, ${seq.currSpoken} mencatat ${formatSpokenIndonesianNumber(seq.currVal, 2)} bio, ${dirWord} dibanding ${seq.prevSpoken} sebesar ${formatSpokenIndonesianNumber(seq.prevVal, 2)} bio.`;
      }
    }
    if (ytdBio > 0 && ytdLastYearBio > 0) {
      const yoyDiffPct = ((ytdBio - ytdLastYearBio) / ytdLastYearBio) * 100;
      const pctAbs = Math.abs(yoyDiffPct).toFixed(1).replace('.', ',');
      const dirWord = yoyDiffPct >= 0 ? `tumbuh ${pctAbs} persen` : `terkoreksi ${pctAbs} persen`;
      trendText += ` Akumulasi year to date ${ytdYear} mencapai ${formatSpokenIndonesianNumber(ytdBio, 2)} bio dibanding ${ytdPrevYear} sebesar ${formatSpokenIndonesianNumber(ytdLastYearBio, 2)} bio, atau ${dirWord}.`;
    }
    if (trendText) {
      segments.push({ slide: 1, targetId: 'srRepTrendPanel', text: trendText });
    }

    // 8. SLIDE 2 - PANEL 1 & 2: BY BRAND ALL & TOP 10
    if (Array.isArray(allBrandList) && allBrandList.length > 0) {
      const b1 = allBrandList[0];
      const b1Pct = ((b1.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      segments.push({
        slide: 2,
        targetId: 'srRepSlide2LeftCard',
        text: `Beralih ke slide kedua, dari ${allBrandList.length} merek aktif, kontributor pertama adalah ${b1.name} sebesar ${formatSpokenIndonesianNumber(b1.bio, 2)} bio atau ${b1Pct} persen.`
      });

      let p2Text = `Sepuluh besar merek menyumbang ${top10SharePct.toFixed(1).replace('.', ',')} persen total volume.`;
      if (topRisingBrand && !topRisingBrand.isSingleDay) {
        const pctUp = Math.min(999, topRisingBrand.growthPct).toFixed(1).replace('.', ',');
        p2Text += ` Merek yang paling naik adalah ${topRisingBrand.brand} sebesar ${formatSpokenIndonesianNumber(topRisingBrand.delta, 2)} bio atau ${pctUp} persen,`;
      }
      if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
        const pctDown = Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(1).replace('.', ',');
        p2Text += ` sedangkan yang turun adalah ${topDecliningBrand.brand} sebesar ${formatSpokenIndonesianNumber(Math.abs(topDecliningBrand.delta), 2)} bio atau ${pctDown} persen.`;
      }
      segments.push({ slide: 2, targetId: 'srRepSlide2RightCard', text: p2Text });
    }

    // 9. SLIDE 3 - KOLOM 1 (REGION & TOP 5 WS / NON WS), KOLOM 2 (WAREHOUSE), KOLOM 3 (CH & FAM DoD)
    if (Array.isArray(regionList) && regionList.length > 0) {
      const topReg = regionList[0];
      const regPct = ((topReg.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      let regText = `Pada slide ketiga, kontributor region tertinggi adalah ${topReg.name} sebesar ${formatSpokenIndonesianNumber(topReg.bio, 2)} bio atau ${regPct} persen.`;
      if (Array.isArray(regWsList) && regWsList.length > 0) {
        regText += ` Pada segmen region WS dipimpin ${regWsList[0].name} sebesar ${formatSpokenIndonesianNumber(regWsList[0].bio, 2)} bio,`;
      }
      if (Array.isArray(regNonWsList) && regNonWsList.length > 0) {
        regText += ` sedangkan region non WS dipimpin ${regNonWsList[0].name} sebesar ${formatSpokenIndonesianNumber(regNonWsList[0].bio, 2)} bio.`;
      }
      segments.push({ slide: 3, targetId: 'srRepSlide3Col1', text: regText });
    }

    if (Array.isArray(whList) && whList.length > 0) {
      const topWh = whList[0];
      const whPct = ((topWh.bio / (sumBio || 1)) * 100).toFixed(1).replace('.', ',');
      segments.push({
        slide: 3,
        targetId: 'srRepSlide3Col2',
        text: `Pada level warehouse, kontributor terbesar dipimpin oleh ${topWh.name} sebesar ${formatSpokenIndonesianNumber(topWh.bio, 2)} bio atau ${whPct} persen.`
      });
    }

    segments.push({
      slide: 3,
      targetId: 'srRepSlide3Col3',
      text: `Demikian ringkasan evaluasi day over day per channel, pabrik, dan brand family.`
    });

    return segments;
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

    // Aktifkan Progressive Reveal: seluruh slide tampil 1-per-1 sesuai pembahasan, baru tampil semua setelah Slide 3 selesai
    setPresentationProgressiveMode(true);

    srState.voiceSessionToken += 1;
    const currentToken = srState.voiceSessionToken;

    const segments = buildIndonesianAnalysisSegments(srState.lastMetrics);
    if (!segments.length) {
      setPresentationProgressiveMode(false);
      return;
    }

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

    const utteranceQueue = segments.map((seg, idx) => {
      const u = new SpeechSynthesisUtterance(seg.text);
      u.lang = 'id-ID';
      u.rate = 1.12;
      u.pitch = 1.0;
      u.volume = 1.0;
      if (idVoice) u.voice = idVoice;

      u.onstart = () => {
        if (srState.voiceSessionToken !== currentToken) return;
        if (!srState.manualSlideOverride && srState.activeSlide !== seg.slide) {
          window.switchDashboardSlide(seg.slide, false, true);
        }
        revealAndHighlightTarget(seg.targetId);
      };

      u.onend = () => {
        if (srState.voiceSessionToken !== currentToken) return;
        if (idx + 1 < utteranceQueue.length) {
          window.speechSynthesis.speak(utteranceQueue[idx + 1]);
        } else {
          window.stopSalesVoiceAnalysis(true);
        }
      };

      u.onerror = () => {
        if (srState.voiceSessionToken !== currentToken) return;
        if (idx + 1 < utteranceQueue.length) {
          window.speechSynthesis.speak(utteranceQueue[idx + 1]);
        } else {
          window.stopSalesVoiceAnalysis(false);
        }
      };

      return u;
    });

    window.__srUtteranceQueue = utteranceQueue;
    revealAndHighlightTarget(segments[0].targetId);

    if (hasSpeechApi) {
      window.speechSynthesis.speak(utteranceQueue[0]);
    } else {
      let fallbackIdx = 0;
      const stepFallback = () => {
        if (srState.voiceSessionToken !== currentToken) return;
        if (fallbackIdx >= segments.length) {
          window.stopSalesVoiceAnalysis(true);
          return;
        }
        const seg = segments[fallbackIdx];
        if (!srState.manualSlideOverride && srState.activeSlide !== seg.slide) {
          window.switchDashboardSlide(seg.slide, false, true);
        }
        revealAndHighlightTarget(seg.targetId);
        fallbackIdx += 1;
        srState.voiceRafId = setTimeout(stepFallback, 2600);
      };
      stepFallback();
    }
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
    if (!e.target.closest('#srRepWaShareWrap')) {
      document.getElementById('srRepWaShareDropdown')?.classList.add('hidden');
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
  // HELPER STRIP RINGKASAN KONSISTEN DI SLIDE 2 & SLIDE 3
  // =========================================================================
  function buildCrossDimensionStripHtml(slideSuffix) {
    return `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <div class="sr-holo-glass rounded-lg px-3 py-1.5 flex flex-col justify-between">
          <div class="text-[9.5px] font-bold text-cyan-300 uppercase tracking-wider">FACTORY CONTRIBUTION</div>
          <div id="srRepStripFactory_${slideSuffix}" class="text-[11px] font-bold text-white sr-num mt-0.5 truncate">-</div>
        </div>
        <div class="sr-holo-glass rounded-lg px-3 py-1.5 flex flex-col justify-between">
          <div class="text-[9.5px] font-bold text-amber-300 uppercase tracking-wider">TOP BRAND FAMILY</div>
          <div id="srRepStripFam_${slideSuffix}" class="text-[11px] font-bold text-white sr-num mt-0.5 truncate">-</div>
        </div>
        <div class="sr-holo-glass rounded-lg px-3 py-1.5 flex flex-col justify-between">
          <div class="text-[9.5px] font-bold text-emerald-300 uppercase tracking-wider">CHANNEL (CH) SPLIT</div>
          <div id="srRepStripCh_${slideSuffix}" class="text-[11px] font-bold text-white sr-num mt-0.5 truncate">-</div>
        </div>
        <div class="sr-holo-glass rounded-lg px-3 py-1.5 flex flex-col justify-between">
          <div class="text-[9.5px] font-bold text-sky-300 uppercase tracking-wider">TOP WAREHOUSE (WH)</div>
          <div id="srRepStripWh_${slideSuffix}" class="text-[11px] font-bold text-white sr-num mt-0.5 truncate">-</div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // INJECT & RESET TAMPILAN (TRANSPARENT HOLOGRAM + RECORD & SHARE WA)
  // =========================================================================
  function injectSalesReportSection() {
    if (document.getElementById('tab-salesreport')) return;
    const appShellEl = document.getElementById('appShell') || document.body;
    const mainEl = document.querySelector('#appShell main') || appShellEl;

    injectHighlightStyles();

    const defaultDateStr = srState.latestDataDateIso || getTodayIsoString();
    const defaultSlash = formatIsoToSlash(defaultDateStr);

    if (!document.getElementById('srRepHoloOverlay')) {
      appShellEl.insertAdjacentHTML('beforeend', `
        <div id="srRepHoloOverlay">
          <!-- Top Header Bar Hologram -->
          <div class="sr-holo-topbar relative z-20 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2 min-w-0 flex-wrap">
              <span class="px-2.5 py-0.5 rounded-full bg-cyan-400/20 border border-cyan-300/60 text-cyan-200 font-extrabold text-[9.5px] tracking-widest uppercase">
                HOLOGRAM ANALYTICS
              </span>
              <span class="text-[13px] font-extrabold tracking-wide text-white uppercase truncate">
                BIO SALES PERFORMANCE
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
              <button type="button" id="srRepVoiceStartBtn" onclick="startOrResumeSalesVoiceAnalysis(false)"
                class="px-2.5 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white border border-cyan-300 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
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

              <!-- Tombol Record Image 3 Slide -->
              <button type="button" id="srRepRecImgBtn" onclick="recordThreeSlideImage()"
                title="Rekam & Unduh Gambar 3 Slide"
                class="px-2.5 py-1 bg-indigo-600/85 hover:bg-indigo-500 text-white border border-indigo-300/60 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer">
                <span>📸</span><span>Record Image</span>
              </button>

              <!-- Tombol Record Video 3 Slide -->
              <button type="button" id="srRepRecVidBtn" onclick="recordThreeSlideVideo()"
                title="Rekam & Unduh Video 3 Slide"
                class="px-2.5 py-1 bg-purple-600/85 hover:bg-purple-500 text-white border border-purple-300/60 text-[10px] font-bold rounded-full flex items-center gap-1 cursor-pointer">
                <span>🎥</span><span id="srRepRecVidLabel">Record Video</span>
              </button>

              <!-- Tombol Share to WhatsApp (Bisa Image atau Video 3 Slide) -->
              <div id="srRepWaShareWrap" class="relative">
                <button type="button" onclick="toggleWaShareMenu(event)"
                  class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/70 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
                  <span>📲</span><span>Share WA ▾</span>
                </button>
                <div id="srRepWaShareDropdown" class="hidden absolute right-0 mt-1 w-48 bg-slate-900 border border-emerald-400/60 rounded-lg shadow-xl z-50 overflow-hidden text-[10.5px]">
                  <button type="button" onclick="shareThreeSlideToWhatsApp('image')"
                    class="w-full px-3 py-2 text-left text-white hover:bg-emerald-600/30 flex items-center gap-2 cursor-pointer border-b border-slate-800">
                    <span>🖼️</span><span>Share Image (3 Slide)</span>
                  </button>
                  <button type="button" onclick="shareThreeSlideToWhatsApp('video')"
                    class="w-full px-3 py-2 text-left text-white hover:bg-emerald-600/30 flex items-center gap-2 cursor-pointer">
                    <span>🎬</span><span>Share Video (3 Slide)</span>
                  </button>
                </div>
              </div>

              <span id="srRepHoloPeriodPill" class="px-2.5 py-1 bg-slate-900/85 border border-cyan-400/40 rounded-full font-semibold text-[10px] text-cyan-100 sr-num flex items-center gap-1">
                <span>📅</span>
                <span>${defaultSlash} - ${defaultSlash} (1d)</span>
              </span>

              <button type="button" onclick="setBioSalesDashboardVisible(false)"
                class="px-3 py-1 bg-rose-600/90 hover:bg-rose-600 text-white border border-rose-400/75 text-[10px] font-extrabold rounded-full flex items-center gap-1 cursor-pointer">
                <span>✕</span><span>BACK</span>
              </button>
            </div>
          </div>

          <!-- Navigation 3 Slide -->
          <div class="relative z-10 flex flex-wrap items-center justify-between gap-2 py-1 shrink-0">
            <div class="flex items-center gap-2 flex-wrap">
              <button type="button" id="srRepSlideTab_1" onclick="switchDashboardSlide(1, true, true)"
                class="px-3.5 py-1 rounded-full bg-cyan-500/30 text-cyan-100 border border-cyan-300 font-bold text-[11px] cursor-pointer shadow-[0_0_10px_rgba(34,211,238,0.3)]">
                1. Overview &amp; Trend
              </button>
              <button type="button" id="srRepSlideTab_2" onclick="switchDashboardSlide(2, true, true)"
                class="px-3.5 py-1 rounded-full bg-slate-950/75 hover:bg-cyan-950/80 text-slate-200 hover:text-cyan-200 border border-cyan-500/35 font-semibold text-[11px] cursor-pointer transition-colors">
                2. By Brand All &amp; Top 10
              </button>
              <button type="button" id="srRepSlideTab_3" onclick="switchDashboardSlide(3, true, true)"
                class="px-3.5 py-1 rounded-full bg-slate-950/75 hover:bg-cyan-950/80 text-slate-200 hover:text-cyan-200 border border-cyan-500/35 font-semibold text-[11px] cursor-pointer transition-colors">
                3. Region (WS/Non-WS), WH &amp; CH DoD
              </button>
            </div>
            <span id="srRepBaselineLegendPill" class="px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-cyan-400/40 text-cyan-200 font-semibold text-[10px] sr-num">
              Baseline: Same-Period YoY &amp; Sequential PoP
            </span>
          </div>

          <!-- AREA KONTEN 3 SLIDE (FIT-IN-FRAME TANPA RUANG KOSONG) -->
          <div class="relative z-10 flex-1 min-h-0 flex flex-col justify-between overflow-hidden py-0.5">

            <!-- ============================================================= -->
            <!-- SLIDE 1: OVERVIEW, WORKING DAY EOM CLOSING, ALL WH, FAM & TREND -->
            <!-- ============================================================= -->
            <div id="srRepSlide_1" class="flex-1 flex flex-col gap-2 min-h-0">
              <!-- Baris 1: 4 Kartu KPI Proporsional -->
              <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
                <!-- CARD 1: TOTAL VOLUME BIO -->
                <div id="srRepCardBio" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                  <div class="w-10 h-10 rounded-full bg-emerald-400/20 border border-emerald-300/60 text-emerald-300 flex items-center justify-center shrink-0">
                    <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                      <path stroke-linecap="round" stroke-linejoin="round" d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                    </svg>
                  </div>
                  <div class="min-w-0">
                    <div class="text-[10px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL VOLUME BIO</div>
                    <div id="srRepKpiBio" class="font-extrabold text-white text-[20px] leading-tight sr-num">0,00</div>
                    <div id="srRepKpiBioSub" class="text-[10px] font-semibold text-emerald-300 sr-num truncate">vs LY Same Period: -</div>
                  </div>
                </div>

                <!-- CARD 2: POTENSI CLOSING EOM (BULAN & TAHUN + DISCLAIMER) -->
                <div id="srRepCardEom" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                  <div class="w-10 h-10 rounded-full bg-cyan-400/20 border border-cyan-300/60 text-cyan-200 flex items-center justify-center shrink-0">
                    <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                      <polyline points="16 7 22 7 22 13" />
                    </svg>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div id="srRepKpiEomTitle" class="text-[9.5px] font-extrabold text-cyan-200 uppercase tracking-wider truncate">POTENSI CLOSING EOM (WD)</div>
                    <div class="flex items-baseline gap-2">
                      <span id="srRepKpiEomVal" class="font-extrabold text-cyan-300 text-[20px] leading-tight sr-num">0,00</span>
                      <span id="srRepKpiEomSub" class="text-[9.5px] font-semibold text-slate-200 sr-num truncate">0/0 WD</span>
                    </div>
                    <div class="text-[8.5px] text-amber-200/90 leading-tight truncate" title="Disclaimer: Proyeksi menyesuaikan apabila ada penyesuaian working day berdasarkan aktual kondisi manajemen.">
                      *Menyesuaikan perubahan WD aktual manajemen
                    </div>
                  </div>
                </div>

                <!-- CARD 3: TOTAL VOLUME PACK -->
                <div id="srRepCardPack" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                  <div class="w-10 h-10 rounded-full bg-sky-400/20 border border-sky-300/60 text-sky-300 flex items-center justify-center shrink-0">
                    <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                      <line x1="12" y1="22.08" x2="12" y2="12" />
                    </svg>
                  </div>
                  <div class="min-w-0">
                    <div class="text-[10px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL VOLUME PACK</div>
                    <div id="srRepKpiPack" class="font-extrabold text-white text-[20px] leading-tight sr-num">0</div>
                    <div id="srRepKpiTrxSub" class="text-[10px] font-semibold text-sky-300 sr-num truncate">0 transactions • 0 SKUs</div>
                  </div>
                </div>

                <!-- CARD 4: TOTAL AMOUNT (IDR) -->
                <div id="srRepCardAmt" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                  <div class="w-10 h-10 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 flex items-center justify-center shrink-0 font-extrabold text-[11px] tracking-tight">
                    IDR
                  </div>
                  <div class="min-w-0">
                    <div class="text-[10px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL AMOUNT (IDR)</div>
                    <div id="srRepKpiAmt" class="font-extrabold text-emerald-300 text-[18.5px] leading-tight sr-num truncate">Rp 0</div>
                    <div class="text-[10px] font-semibold text-amber-200/85 truncate">Gross Revenue</div>
                  </div>
                </div>
              </div>

              <!-- Baris 2: 3 Panel Grafik Proporsional Tanpa Ruang Kosong -->
              <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch min-h-0">
                <!-- PANEL 1 (3 Cols): FACTORY, CHANNEL (CH) & ALL WAREHOUSE (WH) -->
                <div id="srRepFactoryPanel" class="sr-pres-item sr-holo-glass lg:col-span-3 rounded-xl px-3.5 py-2.5 flex flex-col justify-between overflow-hidden min-h-0">
                  <div class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide shrink-0">FACTORY, CH &amp; ALL WH</div>
                  <div id="srRepFactoryPieBox" class="flex items-center justify-center py-0.5 shrink-0"></div>
                  <div class="flex items-center justify-center gap-2.5 text-[9.5px] font-bold text-slate-200 pb-1 border-b border-cyan-400/20 sr-num shrink-0">
                    <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#38BDF8] inline-block"></span><span id="srRepLegendTspm">TSPM: 0,00</span></span>
                    <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#FBBF24] inline-block"></span><span id="srRepLegendPartner">PARTNER: 0,00</span></span>
                  </div>
                  <div class="pt-1 flex flex-col gap-1 shrink-0">
                    <div class="text-[9px] font-extrabold text-cyan-200/90 uppercase">BY CHANNEL (CH)</div>
                    <div id="srRepChannelBarsBox" class="space-y-1 text-[10px] sr-num"></div>
                  </div>
                  <div class="pt-1 mt-1 border-t border-cyan-400/20 flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div class="flex items-center justify-between text-[9px] font-extrabold text-amber-200/90 uppercase mb-0.5 shrink-0">
                      <span>ALL WAREHOUSE (WH)</span>
                      <span id="srRepS1WhCountTag" class="text-cyan-200">0 WH</span>
                    </div>
                    <div id="srRepS1WhAllBox" class="flex-1 overflow-y-auto space-y-1 pr-0.5 text-[10px] sr-num"></div>
                  </div>
                </div>

                <!-- PANEL 2 (4 Cols): VOLUME & SHARE BY BRAND FAMILY + REGION TOP MATRIX -->
                <div id="srRepBrandPanel" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl px-3.5 py-2.5 flex flex-col justify-between min-h-0">
                  <div class="flex items-center justify-between mb-1 shrink-0">
                    <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide">VOLUME &amp; SHARE BY BRAND FAMILY</span>
                    <span class="text-[10px] text-cyan-100/80 font-semibold">Bio / %</span>
                  </div>
                  <div id="srRepBrandChartBox" class="flex-1 flex flex-col justify-around gap-1 text-[11px] sr-num my-auto"></div>
                  <div class="mt-1.5 pt-1.5 border-t border-cyan-400/25 grid grid-cols-1 gap-1 text-[10px] sr-num shrink-0">
                    <div class="flex items-center justify-between gap-1.5">
                      <span class="font-extrabold text-emerald-300 shrink-0">▲ TOP 10 NAIK:</span>
                      <span id="srRepRisingBrandText" class="font-bold text-emerald-200 truncate">-</span>
                    </div>
                    <div class="flex items-center justify-between gap-1.5">
                      <span class="font-extrabold text-rose-300 shrink-0">▼ TOP 10 TURUN:</span>
                      <span id="srRepDecliningBrandText" class="font-bold text-rose-200 truncate">-</span>
                    </div>
                  </div>
                </div>

                <!-- PANEL 3 (5 Cols): VOLUME TREND + PERIOD SUMMARY MATRIX -->
                <div id="srRepTrendPanel" class="sr-pres-item sr-holo-glass lg:col-span-5 rounded-xl px-3.5 py-2.5 flex flex-col justify-between min-h-0">
                  <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1 shrink-0">
                    <span id="srRepTrendPanelTitle" class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide truncate">DAILY VOLUME TREND (BIO)</span>
                    <div class="flex items-center gap-1.5 flex-wrap shrink-0 sr-num">
                      <span id="srRepSeqCompBadge" class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-100 font-bold text-[9.5px]">
                        PoP: -
                      </span>
                      <span id="srRepYtdBadge" class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-bold text-[9.5px]">
                        YTD: 0,00 vs LY: 0,00
                      </span>
                    </div>
                  </div>
                  <div id="srRepDailyChartBox" class="w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden"></div>
                  <!-- Matrix Statistik Ringkas di Bawah Grafik Trend agar Padat & Informatif -->
                  <div id="srRepS1TrendMatrix" class="mt-1.5 pt-1.5 border-t border-cyan-400/20 grid grid-cols-3 gap-2 text-[9.5px] sr-num shrink-0"></div>
                </div>
              </div>
            </div>

            <!-- ============================================================= -->
            <!-- SLIDE 2: BY BRAND ALL + TOP TEN BRAND ANALYSIS + CROSS STRIP  -->
            <!-- ============================================================= -->
            <div id="srRepSlide_2" class="hidden flex-1 flex-col gap-2 min-h-0">
              ${buildCrossDimensionStripHtml('s2')}

              <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch min-h-0">
                <!-- Kiri (7 Cols): Detail Semua Brand -->
                <div id="srRepSlide2LeftCard" class="sr-pres-item sr-holo-glass lg:col-span-7 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
                  <div class="flex items-center justify-between text-[11px] mb-1.5 pb-1 border-b border-cyan-400/25 shrink-0">
                    <span class="font-extrabold text-cyan-200 uppercase tracking-wider">DETAIL PERFORMANCE BY BRAND ALL (SEMUA SKU)</span>
                    <span id="srRepAllBrandCountLabel" class="font-bold text-emerald-300 sr-num">0 Active Brands</span>
                  </div>
                  <div id="srRepAllBrandListBox" class="flex-1 overflow-y-auto space-y-1.5 pr-1 sr-num"></div>
                </div>

                <!-- Kanan (5 Cols): Brand Portfolio Insight & Top Ten Brand Analysis -->
                <div id="srRepSlide2RightCard" class="sr-pres-item sr-holo-glass lg:col-span-5 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
                  <div class="flex items-center justify-between gap-1 pb-1.5 border-b border-cyan-400/25 shrink-0">
                    <span class="text-[11px] font-extrabold text-emerald-300 uppercase tracking-wide">BRAND PORTFOLIO &amp; TOP 10 ANALYSIS</span>
                    <span id="srRepTop10ShareBadge" class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[10px] font-bold sr-num">Top 10 Share: 0%</span>
                  </div>

                  <div class="mt-2 grid grid-cols-3 gap-2 shrink-0 sr-num">
                    <div class="bg-slate-950/75 border border-amber-400/40 rounded-md p-2">
                      <div class="text-[9px] text-amber-300 uppercase font-bold">👑 #1 LEADER</div>
                      <div id="srRepS2TopBrandName" class="text-[11px] font-extrabold text-white truncate mt-0.5">-</div>
                      <div id="srRepS2TopBrandVal" class="text-[9.5px] text-amber-200 font-semibold truncate">-</div>
                    </div>
                    <div class="bg-slate-950/75 border border-emerald-400/40 rounded-md p-2">
                      <div class="text-[9px] text-emerald-300 uppercase font-bold">▲ TOP 10 NAIK</div>
                      <div id="srRepS2RiseBrandName" class="text-[11px] font-extrabold text-white truncate mt-0.5">-</div>
                      <div id="srRepS2RiseBrandVal" class="text-[9.5px] text-emerald-300 font-semibold truncate">-</div>
                    </div>
                    <div class="bg-slate-950/75 border border-rose-400/40 rounded-md p-2">
                      <div class="text-[9px] text-rose-300 uppercase font-bold">▼ TOP 10 TURUN</div>
                      <div id="srRepS2DropBrandName" class="text-[11px] font-extrabold text-white truncate mt-0.5">-</div>
                      <div id="srRepS2DropBrandVal" class="text-[9.5px] text-rose-300 font-semibold truncate">-</div>
                    </div>
                  </div>

                  <div class="mt-2 flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div class="text-[9.5px] font-extrabold text-cyan-200 uppercase tracking-wider mb-1 shrink-0">TOP 10 BRAND CONTRIBUTION &amp; DoD / TREND</div>
                    <div id="srRepTop10AnalysisListBox" class="flex-1 overflow-y-auto space-y-1 pr-1 text-[10px] sr-num"></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- ============================================================= -->
            <!-- SLIDE 3: REGION (ALL, TOP 5 WS & TOP 5 NON WS), WH & CH DoD   -->
            <!-- ============================================================= -->
            <div id="srRepSlide_3" class="hidden flex-1 flex-col gap-2 min-h-0">
              ${buildCrossDimensionStripHtml('s3')}

              <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch min-h-0">
                <!-- Kolom 1 (5 Cols): All Region DoD + Top 5 REG WS & Top 5 REG NON WS -->
                <div id="srRepSlide3Col1" class="sr-pres-item sr-holo-glass lg:col-span-5 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
                  <div class="flex items-center justify-between gap-1 pb-1 border-b border-cyan-400/25 shrink-0">
                    <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide">REGION DoD + TOP 5 REG WS &amp; NON WS</span>
                    <span id="srRepAllRegDodBadge" class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/50 text-cyan-100 text-[9.5px] font-bold sr-num">All Reg: -</span>
                  </div>

                  <!-- Bagian Atas: All Region DoD -->
                  <div id="srRepRegDetailListBox" class="flex-1 overflow-y-auto space-y-1 mt-1.5 pr-1 sr-num min-h-0"></div>

                  <!-- Bagian Bawah: Split 2 Kolom Top 5 REG WS vs Top 5 REG NON WS -->
                  <div class="mt-1.5 pt-1.5 border-t border-cyan-400/25 grid grid-cols-2 gap-2 shrink-0 sr-num">
                    <div class="bg-slate-950/75 border border-sky-400/35 rounded-md p-2">
                      <div class="text-[9.5px] font-extrabold text-sky-300 uppercase mb-1">TOP 5 REG WS</div>
                      <div id="srRepTop5RegWsBox" class="space-y-0.5 text-[9.5px]"></div>
                    </div>
                    <div class="bg-slate-950/75 border border-amber-400/35 rounded-md p-2">
                      <div class="text-[9.5px] font-extrabold text-amber-300 uppercase mb-1">TOP 5 REG NON WS</div>
                      <div id="srRepTop5RegNonWsBox" class="space-y-0.5 text-[9.5px]"></div>
                    </div>
                  </div>
                </div>

                <!-- Kolom 2 (4 Cols): All Warehouse & Per Warehouse DoD Analysis -->
                <div id="srRepSlide3Col2" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
                  <div class="flex items-center justify-between gap-1 pb-1 border-b border-cyan-400/25 shrink-0">
                    <span class="text-[10.5px] font-extrabold text-amber-300 uppercase tracking-wide">ALL WH &amp; PER WH (DoD)</span>
                    <span id="srRepAllWhDodBadge" class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[9.5px] font-bold sr-num">All WH: -</span>
                  </div>
                  <div id="srRepWhDetailListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 sr-num"></div>
                  <div id="srRepS3WhMatrixFooter" class="mt-1.5 pt-1.5 border-t border-cyan-400/20 grid grid-cols-2 gap-2 text-[9.5px] sr-num shrink-0"></div>
                </div>

                <!-- Kolom 3 (3 Cols): Top Region Share Chart + Per Channel (CH) + Factory & Brand FAM DoD -->
                <div id="srRepSlide3Col3" class="sr-pres-item sr-holo-glass lg:col-span-3 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
                  <div class="pb-1 border-b border-cyan-400/25 shrink-0 flex items-center justify-between">
                    <span class="text-[10.5px] font-extrabold text-emerald-300 uppercase tracking-wide">TOP REGION SHARE</span>
                    <span class="text-[9.5px] text-slate-300 font-semibold">Bio %</span>
                  </div>
                  <div id="srRepS3CompareChartBox" class="py-1.5 border-b border-cyan-400/20 shrink-0"></div>

                  <div class="pt-1.5 flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div class="text-[9.5px] font-extrabold text-cyan-200 uppercase mb-1 shrink-0">PER CHANNEL (CH) DoD</div>
                    <div id="srRepS3ChDetailBox" class="overflow-y-auto space-y-1 pr-0.5 sr-num"></div>
                  </div>

                  <div class="mt-1.5 pt-1.5 border-t border-cyan-400/25 shrink-0">
                    <div class="text-[9.5px] font-extrabold text-amber-200 uppercase mb-1">FACTORY &amp; BRAND FAM DoD</div>
                    <div id="srRepS3FacFamBox" class="space-y-1 text-[10px] sr-num"></div>
                  </div>
                </div>
              </div>
            </div>

          </div>

          <!-- Realistic Volumetric Projector Light Emitter di Bagian Paling Bawah -->
          <div class="sr-projector-floor" aria-hidden="true">
            <div class="sr-projector-cone"></div>
            <div class="sr-projector-lens-bar"></div>
            <div class="sr-projector-housing"></div>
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
          <span class="text-[11px] font-extrabold text-[#2B547E]">📈 Sales Detail View</span>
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

      <!-- Baris Polos Trigger ANALYTICAL ASSISTANT -->
      <div class="bg-white border border-slate-300 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="srRepDashToggleBtn" onclick="toggleBioSalesDashboard()"
            title="Buka Transparent Hologram ANALYTICAL ASSISTANT"
            class="px-2.5 py-0.5 bg-white hover:bg-sky-50 text-[#2B547E] border border-slate-300 text-[10px] font-extrabold rounded-xs flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs">
            <span>▼</span>
            <span>PLAY</span>
          </button>
          <span class="text-[11px] font-black tracking-wide text-slate-800 uppercase truncate">
            ANALYTICAL ASSISTANT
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
          <span>Sales Detail View</span>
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
  // RENDER SLIDE 2 & SLIDE 3 (TERMASUK TOP 5 REG WS & TOP 5 REG NON WS)
  // =========================================================================
  function formatDodBadgeHtml(item) {
    if (!item || !item.hasDod) return `<span class="text-slate-400 text-[9.5px]">-</span>`;
    const sign = item.dodDelta >= 0 ? '+' : '';
    const cls = item.dodDelta >= 0 ? 'text-emerald-300' : 'text-rose-300';
    const arrow = item.dodDelta >= 0 ? '▲' : '▼';
    return `<span class="${cls} font-bold text-[9.5px]">${arrow}${sign}${formatBioNumber(item.dodDelta)} (${sign}${item.dodPct.toFixed(0)}%)</span>`;
  }

  function renderSlides2And3Panels(metrics) {
    const {
      sumBio, sumTspm, sumPartner,
      regionList, whList, chList, allBrandList, famList,
      regWsList, regNonWsList,
      topRisingBrand, topDecliningBrand, top10SharePct
    } = metrics;
    const baseTotal = sumBio || 1;

    // Cross-Dimension Strip di Slide 2 & Slide 3
    const pctTspm = sumBio > 0 ? (sumTspm / baseTotal) * 100 : 0;
    const pctPartner = sumBio > 0 ? (sumPartner / baseTotal) * 100 : 0;
    const facStr = `TSPM ${formatPercent(pctTspm)} • Partner ${formatPercent(pctPartner)}`;
    const famStr = famList.length > 0
      ? `${famList[0].name} ${formatBioNumber(famList[0].bio)} (${formatPercent((famList[0].bio / baseTotal) * 100)})`
      : '-';
    const chStr = chList.length > 0
      ? chList.slice(0, 2).map(c => `${c.name} ${formatPercent((c.bio / baseTotal) * 100)}`).join(' • ')
      : '-';
    const whStr = whList.length > 0
      ? `${whList[0].name} ${formatBioNumber(whList[0].bio)} (${formatPercent((whList[0].bio / baseTotal) * 100)})`
      : '-';

    ['s2', 's3'].forEach(sfx => {
      const elFac = document.getElementById(`srRepStripFactory_${sfx}`);
      const elFam = document.getElementById(`srRepStripFam_${sfx}`);
      const elCh = document.getElementById(`srRepStripCh_${sfx}`);
      const elWh = document.getElementById(`srRepStripWh_${sfx}`);
      if (elFac) elFac.textContent = facStr;
      if (elFam) elFam.textContent = famStr;
      if (elCh) elCh.textContent = chStr;
      if (elWh) elWh.textContent = whStr;
    });

    // -----------------------------------------------------------------------
    // SLIDE 2: BY BRAND ALL + TOP TEN BRAND ANALYSIS
    // -----------------------------------------------------------------------
    const allBrdCountLbl = document.getElementById('srRepAllBrandCountLabel');
    const top10ShareBadge = document.getElementById('srRepTop10ShareBadge');
    if (allBrdCountLbl) allBrdCountLbl.textContent = `${allBrandList.length} Active Brands`;
    if (top10ShareBadge) top10ShareBadge.textContent = `Top 10 Share: ${formatPercent(top10SharePct || 0)}`;

    const s2TopName = document.getElementById('srRepS2TopBrandName');
    const s2TopVal = document.getElementById('srRepS2TopBrandVal');
    const s2RiseName = document.getElementById('srRepS2RiseBrandName');
    const s2RiseVal = document.getElementById('srRepS2RiseBrandVal');
    const s2DropName = document.getElementById('srRepS2DropBrandName');
    const s2DropVal = document.getElementById('srRepS2DropBrandVal');

    if (allBrandList.length > 0) {
      const b1 = allBrandList[0];
      const b1Pct = sumBio > 0 ? (b1.bio / baseTotal) * 100 : 0;
      if (s2TopName) s2TopName.textContent = b1.name;
      if (s2TopVal) s2TopVal.textContent = `${formatBioNumber(b1.bio)} Bio (${formatPercent(b1Pct)})`;
    } else {
      if (s2TopName) s2TopName.textContent = '-';
      if (s2TopVal) s2TopVal.textContent = '-';
    }

    if (topRisingBrand) {
      if (s2RiseName) s2RiseName.textContent = `#${topRisingBrand.rank} ${topRisingBrand.brand}`;
      if (s2RiseVal) {
        s2RiseVal.textContent = topRisingBrand.isSingleDay
          ? `${formatBioNumber(topRisingBrand.total)} Bio`
          : `+${formatBioNumber(topRisingBrand.delta)} (+${Math.min(999, topRisingBrand.growthPct).toFixed(0)}%)`;
      }
    } else {
      if (s2RiseName) s2RiseName.textContent = '-';
      if (s2RiseVal) s2RiseVal.textContent = '-';
    }

    if (topDecliningBrand && !topDecliningBrand.isSingleDay) {
      if (s2DropName) s2DropName.textContent = `#${topDecliningBrand.rank} ${topDecliningBrand.brand}`;
      if (s2DropVal) {
        s2DropVal.textContent = `${formatBioNumber(topDecliningBrand.delta)} (-${Math.min(100, Math.abs(topDecliningBrand.growthPct)).toFixed(0)}%)`;
      }
    } else {
      if (s2DropName) s2DropName.textContent = '-';
      if (s2DropVal) s2DropVal.textContent = '-';
    }

    const top10Box = document.getElementById('srRepTop10AnalysisListBox');
    if (top10Box) {
      if (allBrandList.length === 0) {
        top10Box.innerHTML = `<div class="text-slate-400 py-4 text-center">Tidak ada data</div>`;
      } else {
        top10Box.innerHTML = allBrandList.slice(0, 10).map((b, idx) => {
          const pct = sumBio > 0 ? (b.bio / baseTotal) * 100 : 0;
          return `
            <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2 py-1 flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-5 font-extrabold text-amber-300 shrink-0">#${idx + 1}</span>
                <span class="font-bold text-white truncate" title="${b.name}">${b.name}</span>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                ${formatDodBadgeHtml(b)}
                <span class="font-extrabold text-cyan-200">${formatBioNumber(b.bio)} (${formatPercent(pct)})</span>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    const allBrandBox = document.getElementById('srRepAllBrandListBox');
    if (allBrandBox) {
      if (allBrandList.length === 0) {
        allBrandBox.innerHTML = `<div class="text-slate-300 text-[11px] text-center py-8">Tidak ada data Brand</div>`;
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

          return `
            <div class="bg-slate-950/65 border border-cyan-500/25 rounded-md px-2.5 py-1.5 flex items-center gap-2 text-[10.5px]">
              <span class="w-6 font-extrabold text-cyan-200/80 shrink-0">#${idx + 1}</span>
              <span class="w-44 font-bold text-white truncate shrink-0" title="${b.name}">${b.name}</span>
              <span class="px-1.5 py-0 text-[8.5px] font-extrabold border rounded-xs shrink-0 ${badgeCls}">${b.factory}</span>
              <div class="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full ${barCls} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
              ${formatDodBadgeHtml(b)}
              <span class="w-24 text-right font-extrabold text-amber-300 shrink-0">${formatBioNumber(b.bio)} (${formatPercent(pct)})</span>
            </div>
          `;
        }).join('');
      }
    }

    // -----------------------------------------------------------------------
    // SLIDE 3: REGION (ALL, TOP 5 WS & TOP 5 NON WS), WH & CH DoD
    // -----------------------------------------------------------------------
    const allRegDodEl = document.getElementById('srRepAllRegDodBadge');
    const allWhDodEl = document.getElementById('srRepAllWhDodBadge');
    if (allRegDodEl) {
      const totalRegLast = regionList.reduce((a, r) => a + r.lastDayBio, 0);
      const totalRegPrev = regionList.reduce((a, r) => a + r.prevDayBio, 0);
      if (regionList.length > 0 && regionList[0].hasDod && totalRegPrev > 0) {
        const dPct = ((totalRegLast - totalRegPrev) / totalRegPrev) * 100;
        const sign = dPct >= 0 ? '+' : '';
        allRegDodEl.textContent = `All Reg DoD: ${sign}${dPct.toFixed(1)}%`;
      } else {
        allRegDodEl.textContent = `${regionList.length} Active Regions`;
      }
    }

    if (allWhDodEl) {
      const totalWhLast = whList.reduce((a, w) => a + w.lastDayBio, 0);
      const totalWhPrev = whList.reduce((a, w) => a + w.prevDayBio, 0);
      if (whList.length > 0 && whList[0].hasDod && totalWhPrev > 0) {
        const dPct = ((totalWhLast - totalWhPrev) / totalWhPrev) * 100;
        const sign = dPct >= 0 ? '+' : '';
        allWhDodEl.textContent = `All WH DoD: ${sign}${dPct.toFixed(1)}%`;
      } else {
        allWhDodEl.textContent = `${whList.length} Active WH`;
      }
    }

    const regDetailBox = document.getElementById('srRepRegDetailListBox');
    if (regDetailBox) {
      if (regionList.length === 0) {
        regDetailBox.innerHTML = `<div class="text-slate-300 text-[10px] text-center py-4">Tidak ada data Region</div>`;
      } else {
        regDetailBox.innerHTML = regionList.map((rg, idx) => {
          const pct = sumBio > 0 ? (rg.bio / baseTotal) * 100 : 0;
          const whCnt = rg.whCount || 0;
          return `
            <div class="bg-slate-950/70 border border-cyan-500/25 rounded-md px-2 py-1 flex flex-col gap-0.5">
              <div class="flex items-center justify-between gap-1 text-[10px]">
                <div class="flex items-center gap-1 min-w-0">
                  <span class="font-extrabold text-cyan-300">#${idx + 1}</span>
                  <span class="font-bold text-white truncate">${rg.name}</span>
                  <span class="px-1 py-0 rounded-xs bg-cyan-500/20 text-cyan-200 text-[8px] font-bold">${whCnt} WH</span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${formatDodBadgeHtml(rg)}
                  <span class="font-extrabold text-amber-200">${formatBioNumber(rg.bio)} (${formatPercent(pct)})</span>
                </div>
              </div>
              <div class="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-cyan-400 to-blue-400 rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Top 5 REG WS & Top 5 REG NON WS
    const top5WsBox = document.getElementById('srRepTop5RegWsBox');
    const top5NonWsBox = document.getElementById('srRepTop5RegNonWsBox');
    if (top5WsBox) {
      if (!Array.isArray(regWsList) || regWsList.length === 0) {
        top5WsBox.innerHTML = `<div class="text-slate-400">-</div>`;
      } else {
        const wsTot = regWsList.reduce((a, b) => a + b.bio, 0) || 1;
        top5WsBox.innerHTML = regWsList.slice(0, 5).map((r, i) => `
          <div class="flex items-center justify-between gap-1">
            <span class="text-slate-200 font-bold truncate">#${i + 1} ${r.name}</span>
            <span class="text-sky-300 font-extrabold shrink-0">${formatBioNumber(r.bio)} (${((r.bio / wsTot) * 100).toFixed(0)}%)</span>
          </div>
        `).join('');
      }
    }
    if (top5NonWsBox) {
      if (!Array.isArray(regNonWsList) || regNonWsList.length === 0) {
        top5NonWsBox.innerHTML = `<div class="text-slate-400">-</div>`;
      } else {
        const nonWsTot = regNonWsList.reduce((a, b) => a + b.bio, 0) || 1;
        top5NonWsBox.innerHTML = regNonWsList.slice(0, 5).map((r, i) => `
          <div class="flex items-center justify-between gap-1">
            <span class="text-slate-200 font-bold truncate">#${i + 1} ${r.name}</span>
            <span class="text-amber-300 font-extrabold shrink-0">${formatBioNumber(r.bio)} (${((r.bio / nonWsTot) * 100).toFixed(0)}%)</span>
          </div>
        `).join('');
      }
    }

    const whDetailBox = document.getElementById('srRepWhDetailListBox');
    if (whDetailBox) {
      if (whList.length === 0) {
        whDetailBox.innerHTML = `<div class="text-slate-300 text-[10.5px] text-center py-6">Tidak ada data Warehouse</div>`;
      } else {
        whDetailBox.innerHTML = whList.map((w, idx) => {
          const pct = sumBio > 0 ? (w.bio / baseTotal) * 100 : 0;
          return `
            <div class="bg-slate-950/70 border border-cyan-500/25 rounded-md px-2.5 py-1.5 flex flex-col gap-1">
              <div class="flex items-center justify-between gap-1 text-[10.5px]">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="font-extrabold text-amber-300">#${idx + 1}</span>
                  <span class="font-bold text-white truncate" title="${w.name}">${w.name}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  ${formatDodBadgeHtml(w)}
                  <span class="font-extrabold text-emerald-300">${formatBioNumber(w.bio)} (${formatPercent(pct)})</span>
                </div>
              </div>
              <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-emerald-400 to-amber-300 rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Matrix Footer WH di Kolom 2 Slide 3 agar tidak ada ruang kosong
    const s3WhFooter = document.getElementById('srRepS3WhMatrixFooter');
    if (s3WhFooter) {
      const avgWh = whList.length > 0 ? sumBio / whList.length : 0;
      const totPack = whList.reduce((a, b) => a + (b.pack || 0), 0);
      s3WhFooter.innerHTML = `
        <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2 py-1">
          <div class="text-[8.5px] text-slate-400 uppercase">AVG BIO / WH</div>
          <div class="text-cyan-300 font-extrabold">${formatBioNumber(avgWh)} Bio</div>
        </div>
        <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2 py-1">
          <div class="text-[8.5px] text-slate-400 uppercase">TOTAL PACK ALL WH</div>
          <div class="text-amber-300 font-extrabold">${Math.round(totPack).toLocaleString('id-ID')} Pk</div>
        </div>
      `;
    }

    const s3CompChart = document.getElementById('srRepS3CompareChartBox');
    if (s3CompChart) {
      const top5Reg = regionList.slice(0, 5);
      if (top5Reg.length === 0) {
        s3CompChart.innerHTML = `<div class="text-slate-400 text-[10px]">-</div>`;
      } else {
        s3CompChart.innerHTML = `<div class="space-y-1 text-[10px] sr-num">` + top5Reg.map(rg => {
          const pct = sumBio > 0 ? (rg.bio / baseTotal) * 100 : 0;
          return `
            <div class="flex items-center gap-1.5">
              <span class="w-12 font-bold text-cyan-200 truncate shrink-0">${rg.name}</span>
              <div class="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-sky-400 to-emerald-400 rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
              <span class="w-10 text-right font-bold text-white shrink-0">${pct.toFixed(1)}%</span>
            </div>
          `;
        }).join('') + `</div>`;
      }
    }

    const s3ChBox = document.getElementById('srRepS3ChDetailBox');
    if (s3ChBox) {
      if (chList.length === 0) {
        s3ChBox.innerHTML = `<div class="text-slate-400 text-[10px]">-</div>`;
      } else {
        s3ChBox.innerHTML = chList.map(c => {
          const pct = sumBio > 0 ? (c.bio / baseTotal) * 100 : 0;
          return `
            <div class="bg-slate-950/75 border border-emerald-500/25 rounded-md px-2 py-1 flex items-center justify-between gap-1 text-[10px]">
              <span class="font-extrabold text-white truncate">${c.name} (${pct.toFixed(0)}%)</span>
              <div class="flex items-center gap-1.5 shrink-0">
                ${formatDodBadgeHtml(c)}
                <span class="font-bold text-emerald-300">${formatBioNumber(c.bio)}</span>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    const s3FacFamBox = document.getElementById('srRepS3FacFamBox');
    if (s3FacFamBox) {
      s3FacFamBox.innerHTML = famList.slice(0, 4).map(f => {
        const pct = sumBio > 0 ? (f.bio / baseTotal) * 100 : 0;
        return `
          <div class="flex items-center justify-between gap-1">
            <span class="text-slate-200 font-semibold truncate">${f.name} (${pct.toFixed(0)}%)</span>
            ${formatDodBadgeHtml(f)}
          </div>
        `;
      }).join('');
    }
  }

  // =========================================================================
  // RENDER GRAFIK DASHBOARD UTAMA (PROPORTIONAL & CRISP)
  // =========================================================================
  function renderUnifiedAnalyticsCharts(metrics) {
    const {
      sumBio, sumTspm, sumPartner,
      sumEsse, sumJuara, sumOtherTspm,
      sumWin, sumClimax, sumOtherPartner,
      dailyBioMap, dateFrom, dateTo, periodSameLyBio, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
      eomProj, topRisingBrand, topDecliningBrand, familyGrowthMap, chList, whList, filterInfo
    } = metrics;

    const trendData = buildAggregatedTrendSeries(dailyBioMap, dateFrom, dateTo, eomProj);
    const sortedDates = trendData.sortedDates;
    const dayCount = sortedDates.length || 1;
    const dispFrom = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[0]) : formatIsoToSlash(dateFrom);
    const dispTo = sortedDates.length > 0 ? formatIsoToSlash(sortedDates[sortedDates.length - 1]) : formatIsoToSlash(dateTo);

    const periodPill = document.getElementById('srRepDashPeriodPill');
    const holoPeriodPill = document.getElementById('srRepHoloPeriodPill');
    const periodHtml = `<span>📅</span><span>${dispFrom} - ${dispTo} (${dayCount}d)</span>`;
    if (periodPill) periodPill.innerHTML = periodHtml;
    if (holoPeriodPill) holoPeriodPill.innerHTML = periodHtml;

    const filterBadgeEl = document.getElementById('srRepFilterScopeBadge');
    if (filterBadgeEl && filterInfo) {
      filterBadgeEl.textContent = filterInfo.badgeText;
    }

    const bioSubEl = document.getElementById('srRepKpiBioSub');
    if (bioSubEl) {
      if (periodSameLyBio > 0) {
        const diffPct = ((sumBio - periodSameLyBio) / periodSameLyBio) * 100;
        const sign = diffPct >= 0 ? '+' : '';
        bioSubEl.textContent = `vs LY Same: ${formatBioNumber(periodSameLyBio)} (${sign}${diffPct.toFixed(1)}%)`;
        bioSubEl.className = diffPct >= 0
          ? 'text-[10px] font-bold text-emerald-300 sr-num truncate'
          : 'text-[10px] font-bold text-rose-300 sr-num truncate';
      } else {
        bioSubEl.textContent = 'Total Bio Volume';
        bioSubEl.className = 'text-[10px] font-semibold text-emerald-300 sr-num truncate';
      }
    }

    const eomTitleEl = document.getElementById('srRepKpiEomTitle');
    const eomValEl = document.getElementById('srRepKpiEomVal');
    const eomSubEl = document.getElementById('srRepKpiEomSub');
    if (eomValEl && eomSubEl) {
      if (eomProj) {
        if (eomTitleEl) eomTitleEl.textContent = `POTENSI CLOSING ${eomProj.monthName.toUpperCase()} (WD)`;
        eomValEl.textContent = formatBioNumber(eomProj.projectedBio);
        eomSubEl.textContent = eomProj.isFullMonth
          ? `Full (${eomProj.totalWD} WD • ${formatBioNumber(eomProj.avgPerWd)}/WD)`
          : `${eomProj.elapsedWD}/${eomProj.totalWD} WD • Avg ${formatBioNumber(eomProj.avgPerWd)}/WD`;
      } else {
        if (eomTitleEl) eomTitleEl.textContent = 'POTENSI CLOSING EOM (WD)';
        eomValEl.textContent = '0,00';
        eomSubEl.textContent = '0/0 WD • Avg 0,00/WD';
      }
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
    const seqBadgeEl = document.getElementById('srRepSeqCompBadge');
    const ytdBadge = document.getElementById('srRepYtdBadge');
    const baselineLegend = document.getElementById('srRepBaselineLegendPill');

    const titleByMode = {
      DAY: 'DAILY VOLUME TREND (BIO)',
      WEEK: 'WEEKLY VOLUME TREND (BIO)',
      MONTH: 'MONTHLY VOLUME TREND (BIO)',
      QUARTER: 'QUARTERLY VOLUME TREND (BIO)',
      YEAR: 'YEARLY VOLUME TREND (BIO)'
    };
    if (trendTitleEl) {
      trendTitleEl.textContent = titleByMode[trendData.mode] || titleByMode.DAY;
    }

    if (seqBadgeEl) {
      const seq = trendData.sequentialComp;
      if (seq) {
        const sign = seq.pct >= 0 ? '+' : '';
        const labelShort = seq.isUnclosedRunRate ? 'Run-Rate MoM' : seq.code.split(' ')[0];
        seqBadgeEl.textContent = `${labelShort}: ${sign}${seq.pct.toFixed(1).replace('.', ',')}%`;
        if (baselineLegend) baselineLegend.textContent = `Baseline: ${seq.code} & YTD YoY`;
      } else {
        seqBadgeEl.textContent = 'Single Period';
        if (baselineLegend) baselineLegend.textContent = 'Baseline: Same-Period YoY';
      }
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
          ? 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-bold text-[9.5px]'
          : 'px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 font-bold text-[9.5px]';
        ytdBadge.textContent = `YTD ${curYr}: ${formatBioNumber(curVal)} vs ${prvYr}: ${formatBioNumber(prvVal)} (${pctStr})`;
      } else {
        ytdBadge.className = 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-bold text-[9.5px]';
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
        <div class="flex items-center justify-center gap-2.5 w-full sr-num">
          <div class="text-right leading-tight shrink-0">
            <div class="text-[8.5px] font-bold text-cyan-100/80 uppercase">PARTNER</div>
            <div class="font-extrabold text-[11px] text-amber-300">${formatPercent(pctPartner)}</div>
          </div>

          <svg viewBox="0 0 42 42" class="w-[74px] h-[74px] shrink-0">
            <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="rgba(148,163,184,0.22)" stroke-width="5.2"></circle>
            ${factoryTotal > 0 ? `
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#FBBF24" stroke-width="5.2"
                stroke-dasharray="${partnerDash.toFixed(2)} ${(100 - partnerDash).toFixed(2)}"
                stroke-dashoffset="${(25 - tspmDash).toFixed(2)}"></circle>
              <circle cx="21" cy="21" r="${r}" fill="transparent" stroke="#38BDF8" stroke-width="5.2"
                stroke-dasharray="${tspmDash.toFixed(2)} ${(100 - tspmDash).toFixed(2)}"
                stroke-dashoffset="25"></circle>
            ` : ''}
            <text x="21" y="20.2" text-anchor="middle" font-size="6.2" font-weight="800" fill="#FFFFFF">${formatBioNumber(sumBio)}</text>
            <text x="21" y="26" text-anchor="middle" font-size="3.3" font-weight="700" fill="#BAE6FD">TOTAL BIO</text>
          </svg>

          <div class="text-left leading-tight shrink-0">
            <div class="text-[8.5px] font-bold text-cyan-100/80 uppercase">TSPM</div>
            <div class="font-extrabold text-[11px] text-cyan-300">${formatPercent(pctTspm)}</div>
          </div>
        </div>
      `;
    }

    // 1B. CONTRIBUTION BY CH / CHANNEL (SLIDE 1)
    const chBox = document.getElementById('srRepChannelBarsBox');
    if (chBox) {
      if (!Array.isArray(chList) || chList.length === 0) {
        chBox.innerHTML = `<div class="text-slate-300">-</div>`;
      } else {
        const chColors = ['bg-cyan-400', 'bg-amber-400', 'bg-emerald-400', 'bg-purple-400'];
        chBox.innerHTML = chList.map((c, idx) => {
          const pct = sumBio > 0 ? (c.bio / sumBio) * 100 : 0;
          const barC = chColors[idx % chColors.length];
          return `
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-14 font-bold text-slate-100 truncate shrink-0" title="${c.name}">${c.name}</span>
              <div class="flex-1 h-1.5 bg-slate-900/80 rounded-full overflow-hidden">
                <div class="h-full ${barC} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
              </div>
              <span class="font-bold text-white shrink-0">${formatBioNumber(c.bio)}</span>
              <span class="w-8 text-right text-cyan-200/80 shrink-0">(${pct.toFixed(0)}%)</span>
            </div>
          `;
        }).join('');
      }
    }

    // 1C. SEMUA WAREHOUSE (ALL WH) DI SLIDE 1
    const s1WhBox = document.getElementById('srRepS1WhAllBox');
    const s1WhCount = document.getElementById('srRepS1WhCountTag');
    if (s1WhCount) s1WhCount.textContent = `${Array.isArray(whList) ? whList.length : 0} WH`;
    if (s1WhBox) {
      if (!Array.isArray(whList) || whList.length === 0) {
        s1WhBox.innerHTML = `<div class="text-slate-300">-</div>`;
      } else {
        s1WhBox.innerHTML = whList.map((w, idx) => {
          const pct = sumBio > 0 ? (w.bio / sumBio) * 100 : 0;
          return `
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-4 font-bold text-amber-300 shrink-0">#${idx + 1}</span>
              <span class="flex-1 font-semibold text-slate-100 truncate" title="${w.name}">${w.name}</span>
              <span class="font-bold text-amber-200 shrink-0">${formatBioNumber(w.bio)} (${pct.toFixed(0)}%)</span>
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
            dirTag = `<span class="text-[9.5px] font-extrabold text-emerald-300 shrink-0">▲</span>`;
          } else if (gInfo.delta < 0) {
            dirTag = `<span class="text-[9.5px] font-extrabold text-rose-300 shrink-0">▼</span>`;
          }
        }
        return `
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-[152px] flex items-center gap-1.5 shrink-0 min-w-0">
              <span class="font-bold text-white truncate text-[11px]" title="${it.name}">${it.name}</span>
              <span class="px-1.5 py-0 text-[8.5px] font-extrabold border rounded-xs leading-tight shrink-0 ${it.badgeCls}">${it.group}</span>
              ${dirTag}
            </div>
            <div class="flex-1 h-2.5 bg-slate-900/80 rounded-full overflow-hidden">
              <div class="h-full ${it.barColor} rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
            </div>
            <span class="w-14 text-right font-extrabold text-white text-[11px] shrink-0">${formatBioNumber(it.val)}</span>
            <span class="w-9 text-right text-cyan-200/80 text-[10px] shrink-0">${pctText}</span>
          </div>
        `;
      }).join('');
    }

    // 3. GRAFIK TREN PROPORSIONAL + MATRIX STATISTIK DI BAWAHNYA
    const dailyBox = document.getElementById('srRepDailyChartBox');
    const trendMatrixEl = document.getElementById('srRepS1TrendMatrix');
    const buckets = trendData.buckets;

    if (trendMatrixEl) {
      if (buckets.length === 0) {
        trendMatrixEl.innerHTML = '';
      } else {
        let peakB = buckets[0];
        let lowB = buckets[0];
        buckets.forEach(b => {
          if (b.val > peakB.val) peakB = b;
          if (b.val < lowB.val) lowB = b;
        });
        const avgVal = sumBio / buckets.length;
        trendMatrixEl.innerHTML = `
          <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2 py-1">
            <div class="text-[8.5px] text-slate-400 uppercase">PEAK (${peakB.shortLabel})</div>
            <div class="text-emerald-300 font-extrabold">${formatBioNumber(peakB.val)} Bio</div>
          </div>
          <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2 py-1">
            <div class="text-[8.5px] text-slate-400 uppercase">LOWEST (${lowB.shortLabel})</div>
            <div class="text-rose-300 font-extrabold">${formatBioNumber(lowB.val)} Bio</div>
          </div>
          <div class="bg-slate-950/75 border border-slate-800 rounded-xs px-2 py-1">
            <div class="text-[8.5px] text-slate-400 uppercase">AVG / PERIOD</div>
            <div class="text-cyan-300 font-extrabold">${formatBioNumber(avgVal)} Bio</div>
          </div>
        `;
      }
    }

    if (dailyBox) {
      if (buckets.length === 0) {
        dailyBox.innerHTML = `<span class="text-[11px] text-slate-300">Tidak ada data tren</span>`;
      } else {
        const n = buckets.length;
        const rawMax = Math.max(...buckets.map(b => b.val || 0), 1);
        const stepUnit = rawMax <= 10 ? 2 : (rawMax <= 50 ? 10 : (rawMax <= 200 ? 50 : (rawMax <= 1000 ? 250 : 1000)));
        const yMax = Math.ceil(rawMax / stepUnit) * stepUnit;
        const yTicks = [0, Math.round(yMax / 2), yMax];

        const boxRect = dailyBox.getBoundingClientRect();
        const svgW = Math.max(440, Math.round(boxRect.width) || 500);
        const svgH = Math.max(155, Math.round(boxRect.height) || 175);
        const padLeft = 36;
        const padRight = 14;
        const padTop = 20;
        const padBottom = 20;
        const chartW = svgW - padLeft - padRight;
        const chartH = svgH - padTop - padBottom;
        const slotW = chartW / n;
        const barW = Math.min(28, Math.max(8, slotW * 0.46));
        const labelStep = n <= 15 ? 1 : (n <= 26 ? 2 : 3);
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
            <line x1="${padLeft}" y1="${gy.toFixed(1)}" x2="${svgW - padRight}" y2="${gy.toFixed(1)}" stroke="rgba(103,232,249,0.18)" stroke-width="1" />
            <text x="${padLeft - 6}" y="${(gy + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="#BAE6FD">${tVal}</text>
          `;
        }).join('');

        const barsSvg = points.map(p => `
          <rect x="${(p.cx - barW / 2).toFixed(1)}" y="${p.cy.toFixed(1)}" width="${barW.toFixed(1)}" height="${p.barH.toFixed(1)}"
            rx="3" fill="url(#srHoloBarGrad)" stroke="rgba(103, 232, 249, 0.45)" stroke-width="0.8">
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

        const areaSvg = areaPath ? `<path d="${areaPath}" fill="url(#srHoloTrendAreaGrad)" />` : '';
        const lineSvg = smoothPath ? `<path d="${smoothPath}" fill="none" stroke="#67E8F9" stroke-width="2.3" stroke-linecap="round" />` : '';

        const dotsSvg = points.map(p => `
          <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="3.2" fill="#FFFFFF" stroke="#22D3EE" stroke-width="1.4">
            <title>${p.fullLabel}: ${p.shortBio} Bio</title>
          </circle>
        `).join('');

        const valueLabelsSvg = points.map(p => {
          if (n > 20 && p.idx % 2 !== 0 && p.idx !== n - 1) return '';
          const labelY = Math.max(11, p.cy - 6);
          return `<text x="${p.cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#FFFFFF">${p.shortBio}</text>`;
        }).join('');

        const periodLabelsSvg = points.map(p => {
          const showLbl = (p.idx % labelStep === 0) || (p.idx === n - 1);
          if (!showLbl) return '';
          return `<text x="${p.cx.toFixed(1)}" y="${svgH - 4}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#BAE6FD">${p.shortLabel}</text>`;
        }).join('');

        dailyBox.innerHTML = `
          <svg viewBox="0 0 ${svgW} ${svgH}" class="w-full h-full">
            <defs>
              <linearGradient id="srHoloBarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="rgba(103, 232, 249, 0.36)" />
                <stop offset="100%" stop-color="rgba(56, 189, 248, 0.08)" />
              </linearGradient>
              <linearGradient id="srHoloTrendAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="rgba(34, 211, 238, 0.32)" />
                <stop offset="65%" stop-color="rgba(251, 191, 36, 0.12)" />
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

    renderSlides2And3Panels(metrics);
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
    srState.lastRecordedImageBlob = null;
    srState.lastRecordedVideoBlob = null;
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
    const amtEl = document.getElementById('srRepKpiAmt');
    if (bioEl) bioEl.textContent = '0,00';
    if (packEl) packEl.textContent = '0';
    if (trxSubEl) trxSubEl.textContent = '0 transactions • 0 SKUs';
    if (amtEl) amtEl.textContent = 'Rp 0';

    const curYr = defaultDateStr.slice(0, 4);
    renderUnifiedAnalyticsCharts({
      sumBio: 0, sumTspm: 0, sumPartner: 0,
      sumEsse: 0, sumJuara: 0, sumOtherTspm: 0,
      sumWin: 0, sumClimax: 0, sumOtherPartner: 0,
      dailyBioMap: {}, dateFrom: defaultDateStr, dateTo: defaultDateStr,
      periodSameLyBio: 0, ytdBio: 0, ytdLastYearBio: 0, ytdYear: curYr, ytdPrevYear: String(Number(curYr) - 1),
      eomProj: null, topRisingBrand: null, topDecliningBrand: null, top10SharePct: 0, familyGrowthMap: {},
      chList: [], regionList: [], whList: [], allBrandList: [], famList: [], regWsList: [], regNonWsList: [],
      filterInfo: { hasFilter: false, spokenScope: 'untuk seluruh wilayah', badgeText: 'Scope: ALL Data' }
    });

    updateTableHeaderStatusAndRender(true);
  };

  window.runSalesReportInquiry = async function (appendMore = false) {
    injectSalesReportSection();
    ensureWakeupAudioEl();
    prewarmSpeechEngine();
    window.stopSalesVoiceAnalysis(false);
    srState.lastRecordedImageBlob = null;
    srState.lastRecordedVideoBlob = null;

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
      const regWsDailyMap = {};
      const regWsMetaMap = {};
      const regNonWsDailyMap = {};
      const regNonWsMetaMap = {};
      const chDailyMap = {};
      const chMetaMap = {};
      const famDailyMap = {};
      const famMetaMap = {};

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

          const chUp = rCh.toUpperCase();
          if (chUp === 'WS' || (chUp.includes('WS') && !chUp.includes('NON'))) {
            if (!regWsDailyMap[rReg]) regWsDailyMap[rReg] = {};
            if (!regWsMetaMap[rReg]) regWsMetaMap[rReg] = { pack: 0, amt: 0, trx: 0 };
            if (rowIsoDate) regWsDailyMap[rReg][rowIsoDate] = (regWsDailyMap[rReg][rowIsoDate] || 0) + bio;
            regWsMetaMap[rReg].pack += qty;
            regWsMetaMap[rReg].amt += amt;
          } else if (chUp.includes('NON')) {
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
      const chList = computeEntityAnalytics(chDailyMap, chMetaMap, sortedDates);
      const famList = computeEntityAnalytics(famDailyMap, famMetaMap, sortedDates);
      const allBrandList = computeEntityAnalytics(brandDailyMap, brandMetaMap, sortedDates);
      const whList = computeEntityAnalytics(whDailyMap, whMetaMap, sortedDates);
      const regionList = computeEntityAnalytics(regDailyMap, regMetaMap, sortedDates);
      const regWsList = computeEntityAnalytics(regWsDailyMap, regWsMetaMap, sortedDates);
      const regNonWsList = computeEntityAnalytics(regNonWsDailyMap, regNonWsMetaMap, sortedDates);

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
          dateFrom === ytdStartIso ? Promise.resolve(recordsPool) : fetchMonthlyRecordsForRange(ytdStartIso, dateTo, false, true),
          fetchMonthlyRecordsForRange(lyStartIso < lySamePeriodFromIso ? lyStartIso : lySamePeriodFromIso, lyEndIso, false, true)
        ]);

        for (let i = 0; i < ytdCurrPool.length; i++) {
          const row = ytdCurrPool[i];
          if (!matchesAttributeFilters(row, filterCtx)) continue;
          const rIso = toIsoDateComparable(row);
          const bVal = Number(row['Bio']) || 0;
          if (rIso && rIso >= ytdStartIso && rIso <= dateTo) {
            ytdBio += bVal;
          }
          if (rIso && rIso >= monthStartIso && rIso <= dateTo) {
            mtdTargetMonthBio += bVal;
          }
        }

        for (let i = 0; i < ytdPrevPool.length; i++) {
          const row = ytdPrevPool[i];
          if (!matchesAttributeFilters(row, filterCtx)) continue;
          const rIso = toIsoDateComparable(row);
          const bVal = Number(row['Bio']) || 0;
          if (rIso && rIso >= lyStartIso && rIso <= lyEndIso) {
            ytdLastYearBio += bVal;
          }
          if (rIso && rIso >= lySamePeriodFromIso && rIso <= lyEndIso) {
            periodSameLyBio += bVal;
          }
        }

        srState.comparisonCache[compCacheKey] = { mtdTargetMonthBio, periodSameLyBio, ytdBio, ytdLastYearBio };
      }

      const { wdCount: totalWD } = countWorkingDaysMonToSat(tYrNum, tMoNum, null);
      const { wdCount: elapsedWD } = countWorkingDaysMonToSat(tYrNum, tMoNum, tDayNum);
      const safeElapsed = Math.max(1, elapsedWD);
      const avgPerWd = mtdTargetMonthBio / safeElapsed;
      const projectedBio = elapsedWD >= totalWD ? mtdTargetMonthBio : (avgPerWd * totalWD);

      const eomProj = {
        monthName: `${MONTH_NAMES_ID[tMoNum - 1]} ${tYrNum}`,
        elapsedWD,
        totalWD,
        isFullMonth: elapsedWD >= totalWD,
        mtdBio: mtdTargetMonthBio,
        avgPerWd,
        projectedBio
      };

      const filterInfo = buildActiveFilterContextSummary();
      const totalMatched = srState.filteredRecords.length;
      const initialSliceCount = Math.min(totalMatched, srState.pageSize);

      setRetrieveProgress(100, initialSliceCount, totalMatched, 'Data Retrieved!');

      document.getElementById('srRepKpiBio').textContent = formatBioNumber(sumBio);
      document.getElementById('srRepKpiPack').textContent = Math.round(sumPack).toLocaleString('id-ID');
      document.getElementById('srRepKpiTrxSub').textContent = `${totalMatched.toLocaleString('id-ID')} transactions • ${uniqueProductSet.size} SKUs`;
      document.getElementById('srRepKpiAmt').textContent = 'Rp ' + sumAmt.toLocaleString('id-ID');

      srState.lastMetrics = {
        sumBio, sumPack, sumAmt, uniqueCount: uniqueProductSet.size,
        sumTspm, sumPartner,
        sumEsse, sumJuara, sumOtherTspm,
        sumWin, sumClimax, sumOtherPartner,
        dailyBioMap, dateFrom, dateTo, totalRows: totalMatched,
        periodSameLyBio, ytdBio, ytdLastYearBio, ytdYear, ytdPrevYear,
        eomProj, topRisingBrand, topDecliningBrand, top10SharePct, familyGrowthMap,
        chList, regionList, whList, allBrandList, famList, regWsList, regNonWsList, filterInfo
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
      breadcrumb.textContent = '[RMUM20107A] Report MNT. > Sales Detail View';
    }

    const latestDateIso = await resolveLatestAvailableDataDate(true);
    window.resetSalesDetailViewState();

    await fetchMonthlyRecordsForRange(latestDateIso, latestDateIso, false, false);
  };

  window.openSalesmanSalesDetailView = window.__mountSalesmanDetailViewImpl;
})();
