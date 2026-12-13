// =========================================================================
// QMAPS MODULE: ANALYTICAL ASSISTANT & PREDICTIVE ENGINE (STANDALONE)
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
    currentPayload: null // Menyimpan { metrics, records, filterInfo } dari Sales Detail View
  };

  const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  // =========================================================================
  // 1. PREDICTIVE ANALYTICS ENGINE (PUSAT RUMUS PREDIKSI - MUDAH DIUBAH)
  // =========================================================================
  const PREDICTIVE_ENGINE = {
    // Hitung hari kerja (Senin - Sabtu). Ubah logika ini jika ada libur nasional/kebijakan manajemen.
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

    // Proyeksi Closing Akhir Bulan (EOM) + Rentang Skenario (Optimis / Moderat / Konservatif)
    calculateEomProjection(dateToIso, mtdBio, dailyBioMap) {
      const [yr, mo, dy] = dateToIso.split('-').map(Number);
      const { wdCount: totalWD } = this.countWorkingDays(yr, mo, null);
      const { wdCount: elapsedWD } = this.countWorkingDays(yr, mo, dy);
      const remainingWD = Math.max(0, totalWD - elapsedWD);
      const isFullMonth = elapsedWD >= totalWD;

      const safeElapsed = Math.max(1, elapsedWD);
      const avgPerWd = mtdBio / safeElapsed;

      // Hitung tren 3 hari terakhir untuk proyeksi momentum (Predictive Momentum)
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

  // Ekspos ke global agar bisa dipanggil langsung saat Inquiry selesai
  window.QmapsPredictiveEngine = PREDICTIVE_ENGINE;

  // =========================================================================
  // 2. FORMATTER HELPER
  // =========================================================================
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

  // =========================================================================
  // 3. CSS & DOM INJECTION (TRANSPARENT HOLOGRAM + VOICE WAVE)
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
        z-index: 90;
        display: none;
        flex-direction: column;
        justify-content: space-between;
        padding: 8px 14px 0 14px;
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
        background: linear-gradient(180deg, rgba(7, 17, 32, 0.88) 0%, rgba(10, 24, 44, 0.84) 100%);
        border: 1px solid rgba(56, 189, 248, 0.42);
        border-radius: 10px;
        padding: 6px 10px;
        box-shadow: 0 4px 18px rgba(2, 8, 20, 0.35);
      }
      .sr-holo-glass {
        position: relative;
        z-index: 2;
        background: linear-gradient(165deg, rgba(11, 26, 46, 0.85) 0%, rgba(7, 17, 32, 0.90) 100%);
        border: 1px solid rgba(56, 189, 248, 0.44);
        box-shadow: 0 6px 20px rgba(2, 8, 20, 0.34), inset 0 1px 0 rgba(186, 230, 253, 0.22);
      }
      .sr-num { font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }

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
        background: rgba(7, 18, 36, 0.84);
        border: 1px solid rgba(103, 232, 249, 0.55);
        box-shadow: 0 0 36px rgba(34, 211, 238, 0.35), inset 0 0 16px rgba(56, 189, 248, 0.22);
      }
      .sr-wave-bar {
        width: 5px;
        height: 16px;
        border-radius: 999px;
        background: linear-gradient(180deg, #67E8F9 0%, #38BDF8 50%, #818CF8 100%);
        animation: srVoiceWavePulse 0.9s ease-in-out infinite;
      }
      @keyframes srVoiceWavePulse {
        0%, 100% { height: 14px; opacity: 0.55; }
        50% { height: 54px; opacity: 1; }
      }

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
    `;
    document.head.appendChild(styleEl);
  }

  function ensureAssistantOverlayDom() {
    if (document.getElementById('srRepHoloOverlay')) return;
    injectAssistantStyles();
    const host = document.getElementById('appShell') || document.body;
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

        <div class="relative z-10 flex flex-wrap items-center justify-between gap-2 py-1 shrink-0">
          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" id="srRepSlideTab_1" onclick="QmapsAnalyticalAssistant.switchSlide(1, true, true)"
              class="px-3.5 py-1 rounded-full bg-cyan-500/30 text-cyan-100 border border-cyan-300 font-bold text-[11px] cursor-pointer shadow-[0_0_10px_rgba(34,211,238,0.3)]">
              1. Overview &amp; Trend
            </button>
            <button type="button" id="srRepSlideTab_2" onclick="QmapsAnalyticalAssistant.switchSlide(2, true, true)"
              class="px-3.5 py-1 rounded-full bg-slate-950/75 hover:bg-cyan-950/80 text-slate-200 hover:text-cyan-200 border border-cyan-500/35 font-semibold text-[11px] cursor-pointer transition-colors">
              2. Brand, WH, CH &amp; Region Matrix
            </button>
          </div>
          <span id="srRepBaselineLegendPill" class="px-2.5 py-0.5 rounded-full bg-slate-950/85 border border-cyan-400/40 text-cyan-200 font-semibold text-[10px] sr-num">
            Baseline: Same-Period YoY &amp; Predictive Run-Rate
          </span>
        </div>

        <div class="relative z-10 flex-1 min-h-0 flex flex-col justify-between overflow-hidden py-0.5">
          <!-- SLIDE 1 -->
          <div id="srRepSlide_1" class="flex-1 flex flex-col gap-2.5 min-h-0">
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
              <div id="srRepCardBio" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-emerald-400/20 border border-emerald-300/60 text-emerald-300 flex items-center justify-center shrink-0 font-black text-sm">BIO</div>
                <div class="min-w-0">
                  <div class="text-[10.5px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL VOLUME BIO</div>
                  <div id="srRepKpiBio" class="font-extrabold text-white text-[21px] leading-tight sr-num">0,00</div>
                  <div id="srRepKpiBioSub" class="text-[10.5px] font-semibold text-emerald-300 sr-num truncate">vs LY Same Period: -</div>
                </div>
              </div>

              <div id="srRepCardEom" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-cyan-400/20 border border-cyan-300/60 text-cyan-200 flex items-center justify-center shrink-0 font-black text-xs">EOM</div>
                <div class="min-w-0 flex-1">
                  <div id="srRepKpiEomTitle" class="text-[10px] font-extrabold text-cyan-200 uppercase tracking-wider truncate">POTENSI CLOSING EOM (WD)</div>
                  <div class="flex items-baseline gap-2">
                    <span id="srRepKpiEomVal" class="font-extrabold text-cyan-300 text-[21px] leading-tight sr-num">0,00</span>
                    <span id="srRepKpiEomSub" class="text-[10px] font-semibold text-slate-200 sr-num truncate">0/0 WD</span>
                  </div>
                  <div id="srRepKpiEomMomentum" class="text-[9px] text-amber-200/95 leading-tight truncate">
                    *Menyesuaikan perubahan WD aktual manajemen
                  </div>
                </div>
              </div>

              <div id="srRepCardPack" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-sky-400/20 border border-sky-300/60 text-sky-300 flex items-center justify-center shrink-0 font-black text-xs">PK</div>
                <div class="min-w-0">
                  <div class="text-[10.5px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL VOLUME PACK</div>
                  <div id="srRepKpiPack" class="font-extrabold text-white text-[21px] leading-tight sr-num">0</div>
                  <div id="srRepKpiTrxSub" class="text-[10.5px] font-semibold text-sky-300 sr-num truncate">0 transactions • 0 SKUs</div>
                </div>
              </div>

              <div id="srRepCardAmt" class="sr-pres-item sr-holo-glass rounded-xl px-3.5 py-2 flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 flex items-center justify-center shrink-0 font-extrabold text-[11.5px]">IDR</div>
                <div class="min-w-0">
                  <div class="text-[10.5px] font-bold text-cyan-200/90 uppercase tracking-wider truncate">TOTAL AMOUNT (IDR)</div>
                  <div id="srRepKpiAmt" class="font-extrabold text-emerald-300 text-[19.5px] leading-tight sr-num truncate">Rp 0</div>
                  <div class="text-[10px] font-semibold text-amber-200/85 truncate">Gross Revenue</div>
                </div>
              </div>
            </div>

            <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch min-h-0">
              <div id="srRepFactoryPanel" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl px-4 py-3 flex flex-col justify-between overflow-hidden min-h-0">
                <div class="text-[11.5px] font-extrabold text-cyan-200 uppercase tracking-wide shrink-0">FACTORY, CH &amp; ALL WH</div>
                <div id="srRepFactoryPieBox" class="flex items-center justify-center my-auto py-1 shrink-0"></div>
                <div class="flex items-center justify-center gap-3 text-[11px] font-bold text-slate-100 pb-1.5 border-b border-cyan-400/25 sr-num shrink-0">
                  <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#38BDF8] inline-block"></span><span id="srRepLegendTspm">TSPM: 0,00</span></span>
                  <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#FBBF24] inline-block"></span><span id="srRepLegendPartner">PARTNER: 0,00</span></span>
                </div>
                <div class="pt-1.5 flex flex-col gap-1.5 shrink-0">
                  <div class="text-[10px] font-extrabold text-cyan-200 uppercase">BY CHANNEL (CH)</div>
                  <div id="srRepChannelBarsBox" class="space-y-1.5 text-[11.5px] sr-num"></div>
                </div>
                <div class="pt-1.5 mt-1.5 border-t border-cyan-400/25 flex-1 flex flex-col min-h-0 overflow-hidden">
                  <div class="flex items-center justify-between text-[10px] font-extrabold text-amber-200 uppercase mb-1 shrink-0">
                    <span>ALL WAREHOUSE (WH)</span>
                    <span id="srRepS1WhCountTag" class="text-cyan-200">0 WH</span>
                  </div>
                  <div id="srRepS1WhAllBox" class="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[11.5px] sr-num"></div>
                </div>
              </div>

              <div id="srRepBrandPanel" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl px-4 py-3 flex flex-col justify-between min-h-0">
                <div class="flex items-center justify-between mb-1.5 shrink-0">
                  <span class="text-[11.5px] font-extrabold text-cyan-200 uppercase tracking-wide">VOLUME &amp; SHARE BY BRAND FAMILY</span>
                  <span class="text-[11px] text-cyan-100/85 font-bold">Bio / %</span>
                </div>
                <div id="srRepBrandChartBox" class="flex-1 flex flex-col justify-around gap-1.5 text-[12px] sr-num my-auto"></div>
                <div class="mt-2 pt-2 border-t border-cyan-400/25 grid grid-cols-1 gap-1.5 text-[11px] sr-num shrink-0">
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

              <div id="srRepTrendPanel" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl px-4 py-3 flex flex-col justify-between min-h-0">
                <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1 shrink-0">
                  <span id="srRepTrendPanelTitle" class="text-[11.5px] font-extrabold text-cyan-200 uppercase tracking-wide truncate">DAILY VOLUME TREND (BIO)</span>
                  <div class="flex items-center gap-1.5 flex-wrap shrink-0 sr-num">
                    <span id="srRepSeqCompBadge" class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-100 font-bold text-[10px]">PoP: -</span>
                    <span id="srRepYtdBadge" class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-bold text-[10px]">YTD: 0,00 vs LY: 0,00</span>
                  </div>
                </div>
                <div id="srRepDailyChartBox" class="w-full flex-1 min-h-0 flex items-center justify-center overflow-hidden"></div>
                <div id="srRepS1TrendMatrix" class="mt-2 pt-2 border-t border-cyan-400/25 grid grid-cols-3 gap-2 text-[10.5px] sr-num shrink-0"></div>
              </div>
            </div>
          </div>

          <!-- SLIDE 2 -->
          <div id="srRepSlide_2" class="hidden flex-1 grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch min-h-0">
            <div id="srRepSlide2Col1" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
              <div class="flex items-center justify-between text-[11px] pb-1.5 border-b border-cyan-400/25 shrink-0">
                <span class="font-extrabold text-cyan-200 uppercase tracking-wider">BY BRAND ALL (SEMUA SKU)</span>
                <span id="srRepTop10ShareBadge" class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[9.5px] font-bold sr-num">Top 10: 0%</span>
              </div>
              <div class="mt-1.5 grid grid-cols-3 gap-1.5 shrink-0 sr-num">
                <div class="bg-slate-950/80 border border-amber-400/40 rounded-md p-1.5">
                  <div class="text-[8.5px] text-amber-300 uppercase font-bold">👑 #1 LEADER</div>
                  <div id="srRepS2TopBrandName" class="text-[10.5px] font-extrabold text-white truncate">-</div>
                  <div id="srRepS2TopBrandVal" class="text-[9px] text-amber-200 font-semibold truncate">-</div>
                </div>
                <div class="bg-slate-950/80 border border-emerald-400/40 rounded-md p-1.5">
                  <div class="text-[8.5px] text-emerald-300 uppercase font-bold">▲ TOP 10 NAIK</div>
                  <div id="srRepS2RiseBrandName" class="text-[10.5px] font-extrabold text-white truncate">-</div>
                  <div id="srRepS2RiseBrandVal" class="text-[9px] text-emerald-300 font-semibold truncate">-</div>
                </div>
                <div class="bg-slate-950/80 border border-rose-400/40 rounded-md p-1.5">
                  <div class="text-[8.5px] text-rose-300 uppercase font-bold">▼ TOP 10 TURUN</div>
                  <div id="srRepS2DropBrandName" class="text-[10.5px] font-extrabold text-white truncate">-</div>
                  <div id="srRepS2DropBrandVal" class="text-[9px] text-rose-300 font-semibold truncate">-</div>
                </div>
              </div>
              <div id="srRepAllBrandListBox" class="flex-1 overflow-y-auto space-y-1.5 mt-2 pr-1 sr-num"></div>
            </div>

            <div id="srRepSlide2Col2" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
              <div class="flex-1 flex flex-col min-h-0 overflow-hidden">
                <div class="flex items-center justify-between text-[10.5px] pb-1 border-b border-cyan-400/25 shrink-0">
                  <span class="font-extrabold text-amber-300 uppercase tracking-wide">BRAND FAMILY PER WAREHOUSE</span>
                  <span class="text-[9.5px] text-cyan-200 font-bold">ESSE • WIN • CLIMAX • JUARA</span>
                </div>
                <div id="srRepWhBrandFamMatrixBox" class="flex-1 overflow-y-auto space-y-1.5 mt-1.5 pr-1 sr-num"></div>
              </div>
              <div class="mt-2 pt-2 border-t border-cyan-400/25 flex-1 flex flex-col min-h-0 overflow-hidden">
                <div class="flex items-center justify-between text-[10.5px] mb-1 shrink-0">
                  <span class="font-extrabold text-cyan-200 uppercase tracking-wide">BY WAREHOUSE (DoD INSIGHT)</span>
                  <span id="srRepAllWhDodBadge" class="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[9px] font-bold sr-num">All WH: -</span>
                </div>
                <div id="srRepWhDetailListBox" class="flex-1 overflow-y-auto space-y-1.5 pr-1 sr-num"></div>
              </div>
            </div>

            <div id="srRepSlide2Col3" class="sr-pres-item sr-holo-glass lg:col-span-4 rounded-xl p-3 flex flex-col justify-between overflow-hidden min-h-0">
              <div class="flex-1 flex flex-col min-h-0 overflow-hidden">
                <div class="flex items-center justify-between gap-1 pb-1 border-b border-cyan-400/25 shrink-0">
                  <span class="text-[10.5px] font-extrabold text-cyan-200 uppercase tracking-wide">BY REGION (DoD INSIGHT)</span>
                  <span id="srRepAllRegDodBadge" class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-300/50 text-cyan-100 text-[9px] font-bold sr-num">All Reg: -</span>
                </div>
                <div id="srRepRegDetailListBox" class="flex-1 overflow-y-auto space-y-1 mt-1.5 pr-1 sr-num"></div>
              </div>
              <div class="mt-1.5 pt-1.5 border-t border-cyan-400/25 grid grid-cols-2 gap-2 shrink-0 sr-num">
                <div class="bg-slate-950/80 border border-sky-400/35 rounded-md p-2">
                  <div class="text-[9.5px] font-extrabold text-sky-300 uppercase mb-1">TOP 5 REG WS</div>
                  <div id="srRepTop5RegWsBox" class="space-y-0.5 text-[9.5px]"></div>
                </div>
                <div class="bg-slate-950/80 border border-amber-400/35 rounded-md p-2">
                  <div class="text-[9.5px] font-extrabold text-amber-300 uppercase mb-1">TOP 5 REG NON WS</div>
                  <div id="srRepTop5RegNonWsBox" class="space-y-0.5 text-[9.5px]"></div>
                </div>
              </div>
              <div class="mt-1.5 pt-1.5 border-t border-cyan-400/25 shrink-0">
                <div class="text-[9.5px] font-extrabold text-emerald-300 uppercase mb-1">BY CHANNEL (CH) &amp; FACTORY DoD</div>
                <div id="srRepS2ChDetailBox" class="space-y-1 text-[10px] sr-num"></div>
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
  // 4. PUBLIC API UNTUK DIHUBUNGKAN DENGAN SALES DETAIL VIEW
  // =========================================================================
  window.QmapsAnalyticalAssistant = {
    init() {
      ensureAssistantOverlayDom();
    },

    updateMetrics(metrics) {
      ensureAssistantOverlayDom();
      aaState.currentPayload = metrics;
      aaState.lastRecordedImageBlob = null;
      aaState.lastRecordedVideoBlob = null;
      // Delegasikan render chart & kartu ke fungsi renderer utama jika tersedia
      if (typeof window.__renderAnalyticalAssistantPanels === 'function') {
        window.__renderAnalyticalAssistantPanels(metrics);
      }
    },

    setVisible(show, autoPlay = false) {
      ensureAssistantOverlayDom();
      aaState.isShown = Boolean(show);
      const overlay = document.getElementById('srRepHoloOverlay');
      if (!overlay) return;

      if (aaState.isShown) {
        overlay.classList.add('is-open');
        if (typeof window.__playAssistantWoosh === 'function') window.__playAssistantWoosh();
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

    switchSlide(slideNum, isUserClick = false, withWoosh = true) {
      if (typeof window.__switchAssistantSlideImpl === 'function') {
        window.__switchAssistantSlideImpl(slideNum, isUserClick, withWoosh);
      }
    },

    startOrResumeVoice(forceRestart = false, onComplete = null) {
      if (typeof window.__startAssistantVoiceImpl === 'function') {
        window.__startAssistantVoiceImpl(forceRestart, onComplete);
      }
    },

    pauseVoice() {
      if (typeof window.__pauseAssistantVoiceImpl === 'function') {
        window.__pauseAssistantVoiceImpl();
      }
    },

    stopVoice(playWakeup = false) {
      if (typeof window.__stopAssistantVoiceImpl === 'function') {
        window.__stopAssistantVoiceImpl(playWakeup);
      }
    },

    recordImage() {
      if (typeof window.__recordAssistantImageImpl === 'function') {
        window.__recordAssistantImageImpl();
      }
    },

    recordVideo() {
      if (typeof window.__recordAssistantVideoImpl === 'function') {
        window.__recordAssistantVideoImpl();
      }
    },

    toggleWaMenu(e) {
      if (e) e.stopPropagation();
      document.getElementById('srRepWaShareDropdown')?.classList.toggle('hidden');
    },

    shareToWhatsApp(type) {
      if (typeof window.__shareAssistantToWaImpl === 'function') {
        window.__shareAssistantToWaImpl(type);
      }
    }
  };
})();
