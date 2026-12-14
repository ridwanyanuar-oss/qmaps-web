(function() {
  if (window.__QMAPS_ORG_SYSTEM_LOADED__) return;
  window.__QMAPS_ORG_SYSTEM_LOADED__ = true;

  const SHEET_IDS = [
    '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqISI',
    '1UMqNSufnXIdksa_9_Gk47iaF7MSQNBdtg_UUCDUqISI',
    '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI'
  ];
  const LVL_GID = '517037410';
  const PERM_STORAGE_KEY = 'qmaps_user_permissions_v1';

  let orgTblRaw = [];
  let orgTblFiltered = [];
  let manualZoomMultiplier = 1; // 1 = 100% Fit To Frame
  let isSwapMenuOpen = false;   // Default awal: HIDE (dapat dibuka via handle ▲/▼ di atas)
  let currentSlideIdx = 0;      // 0 = Full Tree Ridwan Yanuar s/d Bawah, 1..N = Per Leader + Team
  let slideDirection = 'next';
  let presentationDeck = [];
  let autoplayDelayTimer = null;
  let autoplaySlideTimer = null;
  let autoplayStoppedByUser = false;

  // Status perubahan data/akses untuk mengatur warna tombol Save Access
  let hasUnsavedAccessChanges = false;
  let lastWakeupPlayTs = 0;

  const ORG_TBL_COLS = [
    { label: 'Amo', keys: ['amo', 'Amo', 'A'] },
    { label: 'Wh', keys: ['wh', 'Wh', 'B'] },
    { label: 'Chanel', keys: ['ch', 'CH', 'chanel', 'channel', 'M'] },
    { label: 'Nik Leader', keys: ['nik_leader', 'Nik Leader', 'nikLeader', 'G'] },
    { label: 'Leader', keys: ['leader', 'Leader', 'H'] },
    { label: 'Region', keys: ['region', 'Region', 'D'] },
    { label: 'Nik Sr', keys: ['nik', 'Nik', 'E'] },
    { label: 'Name Sr', keys: ['name', 'Name', 'name_sr', 'F'] },
    { label: 'Position', keys: ['position', 'Position', 'C'] },
    { label: 'Nik Driver', keys: ['nik_driver', 'Nik Driver', 'nikDriver', 'I'] },
    { label: 'Driver', keys: ['driver', 'Driver', 'J'] },
    { label: 'In-Out', keys: ['in_out', 'IN-OUT', 'inOut', 'K'] },
    { label: 'Unit', keys: ['unit', 'UNIT', 'L'] },
    { label: 'Sr Whatsapp', keys: ['whatsapp', 'Whatsapp', 'sr_whatsapp', 'O'] },
    { label: 'Login Date', keys: ['login_date', 'Login Date', 'loginDate', 'W'] },
    { label: 'Device Registration', keys: ['device_registration', 'Device Registration', 'deviceRegistration', 'X'] },
    { label: 'Login Location', keys: ['login_location', 'Login Location', 'loginLocation', 'Y'] },
    { label: 'Profile', keys: ['profile_url', 'Profile', 'profileUrl', 'N'] }
  ];

  const ACCESS_COLS = [
    { label: 'Scope Data', width: 105 },
    { label: 'Live Map', width: 72 },
    { label: 'Cust Inquiry', width: 82 },
    { label: 'Program View', width: 88 },
    { label: 'Live CCTV', width: 75 },
    { label: 'System Mgr', width: 80 },
    { label: 'Account Status', width: 108 }
  ];

  // =========================================================================
  // 0. AUDIO ENGINE: WAKEUP.MP3 PADA SETIAP TINDAKAN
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
        { freq: 523.25, start: 0.00, dur: 0.24, peak: 0.13 },
        { freq: 659.25, start: 0.07, dur: 0.26, peak: 0.14 },
        { freq: 783.99, start: 0.14, dur: 0.30, peak: 0.15 },
        { freq: 1046.50, start: 0.21, dur: 0.52, peak: 0.18 }
      ];
      notes.forEach(n => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    } catch (_) {}
  }

  function playOrgWakeupSound(force = false) {
    const now = Date.now();
    if (!force && now - lastWakeupPlayTs < 90) return;
    lastWakeupPlayTs = now;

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

  window.playOrgWakeupSound = playOrgWakeupSound;

  // Delegasi suara wakeup.mp3 pada setiap interaksi di modul Org Chart & User Management
  function bindGlobalModuleActionAudio() {
    if (window.__QMAPS_ORG_AUDIO_BOUND__) return;
    window.__QMAPS_ORG_AUDIO_BOUND__ = true;

    const handleActionEvent = (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      const inOrgModule = target.closest('#tab-org-table, #tab-org-chart, #orgEditModal');
      if (!inOrgModule) return;

      if (e.type === 'click') {
        const interactive = target.closest('button, a, select, input[type="checkbox"], [onclick], [ondblclick]');
        if (interactive && !interactive.disabled) {
          playOrgWakeupSound();
        }
      } else if (e.type === 'change') {
        const inputEl = target.closest('select, input');
        if (inputEl && !inputEl.disabled) {
          playOrgWakeupSound();
        }
      }
    };

    document.addEventListener('click', handleActionEvent, true);
    document.addEventListener('change', handleActionEvent, true);
  }

  // =========================================================================
  // 0B. PENGATUR WARNA TOMBOL SAVE ACCESS (ABU-ABU JIKA BELUM ADA PERUBAHAN)
  // =========================================================================
  function getSaveAccessButtons() {
    const found = new Set();
    ['orgTblSaveAccessBtn', 'saveOrgAccessBtn', 'btnSaveAccess', 'btn-save-access'].forEach(id => {
      const el = document.getElementById(id);
      if (el) found.add(el);
    });

    document.querySelectorAll('button').forEach(btn => {
      const onclickAttr = (btn.getAttribute('onclick') || '').toLowerCase();
      const txt = (btn.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (onclickAttr.includes('saveorgaccesspermissions') || txt.includes('save access')) {
        found.add(btn);
      }
    });

    return [...found];
  }

  function setSaveAccessDirty(isDirty, isSaving = false) {
    hasUnsavedAccessChanges = Boolean(isDirty);
    const buttons = getSaveAccessButtons();

    buttons.forEach(btn => {
      const activeClasses = [
        'bg-[#2B547E]', 'hover:bg-[#1E3A5F]',
        'bg-emerald-600', 'hover:bg-emerald-700',
        'bg-blue-600', 'hover:bg-blue-700',
        'bg-sky-600', 'hover:bg-sky-700',
        'border-[#2B547E]', 'border-emerald-700', 'border-blue-700',
        'text-white', 'cursor-pointer', 'shadow-xs'
      ];
      const grayClasses = [
        'bg-slate-300', 'hover:bg-slate-300',
        'border-slate-300', 'text-slate-500',
        'cursor-not-allowed', 'opacity-80'
      ];

      if (isSaving) {
        btn.disabled = true;
        btn.classList.remove(...activeClasses);
        btn.classList.add(...grayClasses);
        btn.style.backgroundColor = '#CBD5E1';
        btn.style.borderColor = '#CBD5E1';
        btn.style.color = '#64748B';
        btn.style.cursor = 'not-allowed';
        return;
      }

      if (hasUnsavedAccessChanges) {
        btn.disabled = false;
        btn.classList.remove(...grayClasses);
        btn.classList.add('bg-[#2B547E]', 'hover:bg-[#1E3A5F]', 'border-[#2B547E]', 'text-white', 'cursor-pointer', 'shadow-xs');
        btn.style.backgroundColor = '';
        btn.style.borderColor = '';
        btn.style.color = '';
        btn.style.cursor = 'pointer';
        btn.title = 'Simpan perubahan hak akses';
      } else {
        btn.disabled = true;
        btn.classList.remove(...activeClasses);
        btn.classList.add(...grayClasses);
        btn.style.backgroundColor = '#CBD5E1';
        btn.style.borderColor = '#CBD5E1';
        btn.style.color = '#64748B';
        btn.style.cursor = 'not-allowed';
        btn.title = 'Belum ada penambahan atau perubahan data';
      }
    });
  }

  window.setSaveAccessDirty = setSaveAccessDirty;

  // =========================================================================
  // 1. CSS TEMA SOFT GLASS BENING, PETA INDONESIA WATERMARK & ZERO-CLIPPING
  // =========================================================================
  function ensureOrgChartStyles() {
    if (document.getElementById('qmapsOrgTreeStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsOrgTreeStyles';
    st.textContent = `
      @keyframes qorgSlideFromRight {
        from { opacity: 0; filter: blur(4px); }
        to { opacity: 1; filter: blur(0); }
      }
      @keyframes qorgSlideFromLeft {
        from { opacity: 0; filter: blur(4px); }
        to { opacity: 1; filter: blur(0); }
      }
      @keyframes qorgCrystalAura {
        0%, 100% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
      }

      /* Latar Soft Glass Bening */
      .qorg-glass-shell {
        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        background:
          radial-gradient(circle at 16% 18%, rgba(186, 230, 253, 0.65) 0%, transparent 45%),
          radial-gradient(circle at 84% 22%, rgba(224, 242, 254, 0.75) 0%, transparent 48%),
          radial-gradient(circle at 50% 85%, rgba(191, 219, 254, 0.58) 0%, transparent 55%),
          linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 48%, #E0F2FE 100%);
        background-size: 140% 140%;
        animation: qorgCrystalAura 18s ease infinite;
      }

      /* Watermark Background Peta Indonesia Transparan di Semua Page */
      .qorg-bg-watermark {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px 42px;
        opacity: 0.13;
        user-select: none;
      }
      .qorg-bg-watermark img.wm-indo-map,
      .qorg-bg-watermark svg.wm-indo-map {
        width: min(86vw, 1140px);
        max-height: 82%;
        height: auto;
        object-fit: contain;
        filter: drop-shadow(0 8px 22px rgba(15, 23, 42, 0.18));
      }

      /* Top Summary Bar + Indikator Slide di Samping TOTAL */
      .qorg-glass-summary-bar {
        position: relative;
        flex-shrink: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
        padding: 5px 14px;
        background: rgba(255, 255, 255, 0.72);
        backdrop-filter: blur(18px) saturate(175%);
        -webkit-backdrop-filter: blur(18px) saturate(175%);
        border-bottom: 1.5px solid rgba(255, 255, 255, 0.95);
        box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
        z-index: 25;
      }
      .qorg-glass-stat-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8.5px;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.98);
        box-shadow: 0 1.5px 5px rgba(15, 23, 42, 0.05), inset 0 1px 0 #FFFFFF;
        font-size: 9.8px;
        font-weight: 800;
        color: #1E293B;
      }

      /* Indikator Slide Menyatu di Samping TOTAL */
      .qorg-inline-slide-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 2.5px 11px;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.92);
        border: 1.5px solid rgba(56, 189, 248, 0.6);
        box-shadow: 0 2px 8px rgba(2, 132, 199, 0.12), inset 0 1px 0 #FFFFFF;
      }
      .qorg-dot-pill {
        width: 7px;
        height: 7px;
        border-radius: 9999px;
        background: rgba(100, 116, 139, 0.35);
        cursor: pointer;
        transition: all 0.2s ease;
      }
      .qorg-dot-pill.is-active {
        width: 18px;
        background: #0284C7;
      }

      /* Tombol Slide Tipis Transparent Soft Glass Bening di Dalam Frame Struktur */
      .qorg-glass-side-arrow {
        position: absolute;
        top: 54%;
        transform: translateY(-50%);
        width: 24px;
        height: 68px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.42);
        backdrop-filter: blur(14px) saturate(180%);
        -webkit-backdrop-filter: blur(14px) saturate(180%);
        border: 1px solid rgba(255, 255, 255, 0.92);
        box-shadow:
          0 6px 18px rgba(15, 23, 42, 0.10),
          inset 0 1px 1px rgba(255, 255, 255, 0.98);
        color: #1E3A5F;
        font-size: 13px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        z-index: 35;
        padding: 0;
        transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .qorg-glass-side-arrow:hover {
        width: 28px;
        background: rgba(255, 255, 255, 0.88);
        border-color: #38BDF8;
        color: #0284C7;
        transform: translateY(-50%) scale(1.04);
        box-shadow: 0 10px 24px rgba(2, 132, 199, 0.22), inset 0 1px 0 #FFFFFF;
      }
      .qorg-glass-side-arrow:active {
        transform: translateY(-50%) scale(0.95);
      }
      .qorg-glass-side-arrow.is-left { left: 6px; }
      .qorg-glass-side-arrow.is-right { right: 6px; }

      /* Swap Menu Horizontal di Bagian Atas Dalam Frame Struktur (Default: Hide) */
      .qorg-top-control-drawer {
        position: absolute;
        top: 0;
        left: 50%;
        transform: translate(-50%, -100%);
        z-index: 40;
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;
        background: rgba(255, 255, 255, 0.88);
        backdrop-filter: blur(18px) saturate(180%);
        -webkit-backdrop-filter: blur(18px) saturate(180%);
        border: 1.5px solid rgba(255, 255, 255, 0.96);
        border-top: none;
        border-bottom-left-radius: 14px;
        border-bottom-right-radius: 14px;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14);
        transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .qorg-top-control-drawer.is-open { transform: translate(-50%, 0); }
      .qorg-top-control-handle {
        position: absolute;
        bottom: -18px;
        left: 50%;
        transform: translateX(-50%);
        width: 52px;
        height: 18px;
        background: rgba(255, 255, 255, 0.84);
        backdrop-filter: blur(14px);
        border: 1px solid rgba(255, 255, 255, 0.96);
        border-top: none;
        border-bottom-left-radius: 10px;
        border-bottom-right-radius: 10px;
        color: #1E3A5F;
        font-size: 9px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 4px 10px rgba(15, 23, 42, 0.10);
      }
      .qorg-top-control-handle:hover {
        background: rgba(255, 255, 255, 0.98);
        color: #0284C7;
      }
      .qorg-map-btn {
        min-width: 44px;
        height: 32px;
        padding: 0 8px;
        border-radius: 9px;
        background: rgba(255, 255, 255, 0.88);
        border: 1px solid rgba(203, 213, 225, 0.85);
        color: #1E3A5F;
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 4px;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .qorg-map-btn:hover {
        background: #0284C7;
        border-color: #0284C7;
        color: #FFFFFF;
      }
      .qorg-map-btn span.ico { font-size: 12px; line-height: 1; }
      .qorg-map-btn span.lbl { font-size: 8.5px; font-weight: 800; letter-spacing: 0.03em; }

      /* Viewport Scrollable dengan Safe Grid Centering (Tidak Pernah Memotong Top/Left) */
      .qorg-scroll-viewport {
        position: relative;
        z-index: 10;
        flex: 1;
        width: 100%;
        height: 100%;
        overflow: auto !important;
        display: grid;
        place-items: center;
        padding: 22px 38px 14px 38px;
        box-sizing: border-box;
        scrollbar-width: thin;
        scrollbar-color: rgba(39, 72, 107, 0.42) transparent;
      }
      .qorg-scroll-viewport::-webkit-scrollbar { width: 8px; height: 8px; }
      .qorg-scroll-viewport::-webkit-scrollbar-track { background: transparent; }
      .qorg-scroll-viewport::-webkit-scrollbar-thumb {
        background: rgba(39, 72, 107, 0.36);
        border-radius: 9999px;
      }

      /* Kotak Pembungkus Skala Eksak (Top-Left Origin) */
      .qorg-fit-box {
        position: relative;
        overflow: visible;
        margin: auto;
      }
      .qorg-slide-scaler {
        position: absolute;
        top: 0;
        left: 0;
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        transform-origin: top left;
        transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .qorg-slide-scaler.anim-next {
        animation: qorgSlideFromRight 0.38s ease both;
      }
      .qorg-slide-scaler.anim-prev {
        animation: qorgSlideFromLeft 0.38s ease both;
      }

      /* Kartu Soft Glass Bening */
      .qorg-crystal-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 13px;
        border-radius: 18px;
        background: rgba(255, 255, 255, 0.68);
        backdrop-filter: blur(18px) saturate(180%);
        -webkit-backdrop-filter: blur(18px) saturate(180%);
        border: 1.5px solid rgba(255, 255, 255, 0.96);
        box-shadow:
          0 8px 22px rgba(15, 23, 42, 0.08),
          inset 0 1px 1px rgba(255, 255, 255, 0.98);
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
      }
      .qorg-crystal-card:hover {
        transform: translateY(-2px);
        background: rgba(255, 255, 255, 0.92);
        box-shadow: 0 12px 28px rgba(2, 132, 199, 0.22), 0 0 0 2px rgba(56, 189, 248, 0.75);
      }
      .qorg-crystal-card.is-hero-manager {
        padding: 11px 24px;
        border-radius: 22px;
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.90) 0%, rgba(224, 242, 254, 0.82) 100%);
        border: 2px solid #FFFFFF;
        box-shadow:
          0 14px 34px rgba(14, 116, 144, 0.16),
          0 0 0 3px rgba(250, 204, 21, 0.52),
          inset 0 2px 2px #FFFFFF;
      }
      .qorg-crystal-card.is-hero-leader {
        padding: 12px 22px;
        border-radius: 22px;
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.90) 0%, rgba(240, 249, 255, 0.82) 100%);
        border: 2px solid #FFFFFF;
        box-shadow:
          0 14px 32px rgba(2, 132, 199, 0.16),
          0 0 0 2px rgba(56, 189, 248, 0.45),
          inset 0 2px 2px #FFFFFF;
      }

      /* Konektor & Panel Glass */
      .qorg-glass-stem-v {
        width: 3px;
        height: 16px;
        background: linear-gradient(180deg, rgba(2, 132, 199, 0.80), rgba(255, 255, 255, 0.98));
        border-radius: 9999px;
      }
      .qorg-glass-grid-box {
        padding: 14px;
        border-radius: 24px;
        background: rgba(255, 255, 255, 0.48);
        backdrop-filter: blur(18px) saturate(165%);
        -webkit-backdrop-filter: blur(18px) saturate(165%);
        border: 1.5px solid rgba(255, 255, 255, 0.92);
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08), inset 0 1px 0 #FFFFFF;
      }

      /* Kolom Tim pada Slide 1 (Semua dari Ridwan Yanuar s/d Bawah) */
      .qorg-full-tree-cols {
        display: flex;
        align-items: flex-start;
        justify-content: center;
        gap: 10px;
      }
      .qorg-full-branch-col {
        width: 224px;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .qorg-full-members-box {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 4.5px;
        padding: 7px;
        border-radius: 15px;
        background: rgba(255, 255, 255, 0.56);
        backdrop-filter: blur(14px);
        border: 1.5px solid rgba(255, 255, 255, 0.94);
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.07);
        box-sizing: border-box;
      }
    `;
    document.head.appendChild(st);
  }

  function buildIndonesiaMapWatermarkHtml() {
    // Mendukung file PNG transparan (peta-indonesia.png) dengan fallback otomatis SVG siluet Peta Indonesia transparan
    return `
      <div class="qorg-bg-watermark" aria-hidden="true">
        <img src="peta-indonesia.png"
          onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='block';"
          alt="" class="wm-indo-map" />
        <svg viewBox="0 0 1000 380" fill="#3B4859" xmlns="http://www.w3.org/2000/svg" class="wm-indo-map" style="display:none;">
          <!-- Sumatra & Kepulauan Riau/Bangka Belitung -->
          <path d="M18,52 L42,60 L78,72 L106,96 L138,128 L168,162 L198,195 L226,222 L236,238 L224,248 L202,238 L172,216 L142,188 L112,158 L84,126 L56,96 L28,74 L14,60 Z"/>
          <path d="M168,118 L184,116 L188,128 L172,130 Z"/>
          <path d="M232,186 L252,184 L256,198 L236,200 Z"/>
          <path d="M262,196 L276,195 L278,207 L264,208 Z"/>
          <!-- Jawa & Madura -->
          <path d="M242,256 L276,254 L318,260 L362,265 L402,266 L432,272 L442,282 L424,288 L392,284 L352,282 L310,278 L270,272 L240,266 Z"/>
          <path d="M398,255 L424,255 L426,262 L400,262 Z"/>
          <!-- Kalimantan -->
          <path d="M316,126 L342,132 L374,124 L408,116 L438,94 L462,74 L484,82 L494,104 L514,118 L522,132 L500,140 L488,158 L480,182 L462,202 L434,208 L406,202 L378,194 L350,188 L328,176 L316,154 Z"/>
          <!-- Sulawesi -->
          <path d="M536,144 L558,132 L592,126 L628,118 L652,106 L658,116 L636,130 L602,138 L572,144 L564,162 L588,158 L612,152 L616,162 L588,172 L578,184 L598,198 L612,216 L598,224 L580,206 L564,196 L558,224 L544,230 L536,206 L538,178 L532,160 Z"/>
          <!-- Bali & Nusa Tenggara -->
          <path d="M448,278 L464,277 L466,286 L450,287 Z"/>
          <path d="M472,279 L492,278 L494,288 L474,289 Z"/>
          <path d="M500,281 L534,280 L536,290 L502,291 Z"/>
          <path d="M544,284 L574,283 L576,292 L546,293 Z"/>
          <path d="M524,298 L554,300 L552,312 L522,308 Z"/>
          <path d="M586,286 L618,285 L620,294 L588,295 Z"/>
          <path d="M604,312 L644,296 L652,306 L614,322 Z"/>
          <!-- Maluku & Halmahera -->
          <path d="M694,116 L712,110 L718,128 L732,124 L736,136 L716,144 L718,162 L704,164 L698,142 Z"/>
          <path d="M716,184 L758,182 L762,194 L718,196 Z"/>
          <path d="M684,186 L706,186 L708,196 L686,196 Z"/>
          <!-- Papua -->
          <path d="M786,174 L818,168 L838,182 L866,176 L902,166 L938,174 L976,192 L988,208 L988,266 L962,262 L942,272 L922,264 L938,248 L912,232 L878,224 L844,216 L814,206 L792,194 Z"/>
        </svg>
      </div>
    `;
  }

  function canCurrentUserEditOrg() {
    let userObj = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : null;
    if (!userObj) {
      try { userObj = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) {}
    }
    const pos = String(userObj?.position || '').toUpperCase().trim();
    return ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
  }

  function ensureOrgEditModalInjected() {
    if (!canCurrentUserEditOrg()) return;
    if (document.getElementById('orgEditModal')) return;
    const modalHtml = `
      <div id="orgEditModal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4">
        <div class="bg-white border border-slate-400 rounded-xs shadow-xl w-full max-w-2xl overflow-hidden text-[11px]">
          <div class="bg-[#2B547E] text-white px-3.5 py-2 font-bold flex items-center justify-between">
            <span id="orgEditModalTitle">✏️ Edit Data Organization Structure</span>
            <button type="button" onclick="closeOrgEditModal()" class="text-white/80 hover:text-white font-bold cursor-pointer">✕</button>
          </div>
          <form id="orgEditForm" onsubmit="saveOrgRowEdit(event)" class="p-3.5 space-y-2.5 max-h-[78vh] overflow-y-auto bg-[#F8FAFC]">
            <input type="hidden" id="editOrgOriginalNik" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="block font-bold text-slate-600 mb-0.5">NIK SR (Key)</label><input type="text" id="editOrgNik" required class="w-full px-2 py-1 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Name Sr</label><input type="text" id="editOrgNameSr" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Amo</label><input type="text" id="editOrgAmo" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Wh</label><input type="text" id="editOrgWh" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Channel (CH)</label><select id="editOrgChanel" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="WS">WS</option><option value="RT">RT</option><option value="MO">MO</option><option value="ADMIN">ADMIN</option><option value="MARKETING">MARKETING</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Position</label><input type="text" id="editOrgPosition" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Region</label><input type="text" id="editOrgRegion" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Unit</label><select id="editOrgUnit" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="VAN">VAN</option><option value="MOTOR">MOTOR</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Nik Leader</label><input type="text" id="editOrgNikLeader" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Leader</label><input type="text" id="editOrgLeader" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Nik Driver</label><input type="text" id="editOrgNikDriver" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Driver</label><input type="text" id="editOrgDriver" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">In-Out</label><select id="editOrgInOut" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="INNER">INNER</option><option value="OUTER">OUTER</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Sr Whatsapp</label><input type="text" id="editOrgWhatsapp" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
            </div>
            <div class="pt-2 border-t border-slate-300 flex justify-end gap-2">
              <button type="button" onclick="closeOrgEditModal()" class="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-xs cursor-pointer">Batal</button>
              <button type="submit" id="saveOrgEditBtn" class="px-4 py-1.5 bg-[#2B547E] hover:bg-[#1E3A5F] text-white font-bold rounded-xs cursor-pointer shadow-xs">💾 Simpan</button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  function loadSavedPerms() {
    try { return JSON.parse(localStorage.getItem(PERM_STORAGE_KEY) || '{}'); } catch (_) { return {}; }
  }

  function getDefaultPermsForPos(pos) {
    const p = String(pos || '').toUpperCase().trim();
    const isTop = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(p);
    const isLeader = isTop || p === 'HOD' || p.startsWith('SPV');
    return {
      scope: isTop ? 'ALL REGION' : (p === 'HOD' ? 'WH SCOPE' : (isLeader ? 'TEAM REG' : 'OWN REG')),
      map: true, cust: true, prog: true,
      cctv: isLeader, sysMgr: isTop, status: 'ACTIVE'
    };
  }

  function readColVal(row, keys) {
    if (!row || typeof row !== 'object') return '';
    for (const k of keys) {
      const val = row[k];
      if (val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== '-') {
        return String(val).trim();
      }
    }
    return '';
  }

  function isFieldStaffRow(row) {
    const pos = readColVal(row, ['position', 'Position']).toUpperCase();
    return pos === 'SR' || pos.startsWith('SR-') || pos.startsWith('SR ') || pos === 'MD';
  }

  function fillOrgFilterSelect(selectId, values) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const prev = sel.value || 'ALL';
    sel.innerHTML = '<option value="ALL">ALL</option>';
    [...new Set(values.map(v => String(v || '').trim()).filter(v => v && v !== '-' && v !== '0'))]
      .sort((a, b) => a.localeCompare(b))
      .forEach(v => {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = v;
        sel.appendChild(opt);
      });
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }

  // =========================================================================
  // 2. FETCH DATA LANGSUNG DARI GOOGLE SHEET TAB "Lvl" (SOURCE: Structure)
  // =========================================================================
  function normalizeGvizCell(cell) {
    if (!cell) return '';
    if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
      return String(cell.f).trim();
    }
    if (cell.v === undefined || cell.v === null) return '';
    return String(cell.v).trim();
  }

  function colIndexToLetter(idx) {
    let n = idx + 1;
    let s = '';
    while (n > 0) {
      const mod = (n - 1) % 26;
      s = String.fromCharCode(65 + mod) + s;
      n = Math.floor((n - mod) / 26);
    }
    return s;
  }

  async function tryFetchGvizUrl(gvizUrl) {
    const res = await fetch(gvizUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const jsonMatch = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
    if (!jsonMatch) throw new Error('Akses Sheet belum Anyone with the link (Viewer)');

    const payload = JSON.parse(jsonMatch[1]);
    if (payload.status === 'error') {
      throw new Error((payload.errors && payload.errors[0]?.detailed_message) || 'GViz error');
    }

    const table = payload.table || {};
    const cols = table.cols || [];
    const rows = table.rows || [];

    const mapped = [];
    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i].c || [];
      const rowObj = {};
      for (let cIdx = 0; cIdx < Math.max(cols.length, cells.length); cIdx++) {
        const val = normalizeGvizCell(cells[cIdx]);
        const letter = (cols[cIdx] && cols[cIdx].id) ? String(cols[cIdx].id).trim() : colIndexToLetter(cIdx);
        const label = (cols[cIdx] && cols[cIdx].label) ? String(cols[cIdx].label).trim() : '';
        if (letter) rowObj[letter] = val;
        if (label) rowObj[label] = val;
      }

      const nik = readColVal(rowObj, ['Nik', 'nik', 'E']);
      const name = readColVal(rowObj, ['Name', 'name', 'name_sr', 'F']);
      const pos = readColVal(rowObj, ['Position', 'position', 'C']);

      if ((!nik && !name) || nik.toUpperCase() === 'NIK' || name.toUpperCase() === 'NAME') continue;

      mapped.push({
        amo: readColVal(rowObj, ['Amo', 'amo', 'A']),
        wh: readColVal(rowObj, ['Wh', 'wh', 'B']),
        position: pos,
        region: readColVal(rowObj, ['Region', 'region', 'D']),
        nik,
        name_sr: name,
        name,
        nik_leader: readColVal(rowObj, ['Nik Leader', 'nik_leader', 'nikLeader', 'G']),
        leader: readColVal(rowObj, ['Leader', 'leader', 'H']),
        nik_driver: readColVal(rowObj, ['Nik Driver', 'nik_driver', 'nikDriver', 'I']),
        driver: readColVal(rowObj, ['Driver', 'driver', 'J']),
        in_out: readColVal(rowObj, ['IN-OUT', 'in_out', 'inOut', 'K']),
        unit: readColVal(rowObj, ['UNIT', 'unit', 'L']),
        chanel: readColVal(rowObj, ['CH', 'ch', 'chanel', 'channel', 'M']),
        profile_url: readColVal(rowObj, ['Profile', 'profile_url', 'profileUrl', 'N']),
        sr_whatsapp: readColVal(rowObj, ['Whatsapp', 'whatsapp', 'sr_whatsapp', 'O']),
        login_date: readColVal(rowObj, ['Login Date', 'login_date', 'W']),
        device_registration: readColVal(rowObj, ['Device Registration', 'device_registration', 'X']),
        login_location: readColVal(rowObj, ['Login Location', 'login_location', 'Y'])
      });
    }
    return mapped;
  }

  async function fetchFromGoogleSheetLvl() {
    let lastErr = null;
    for (const sid of SHEET_IDS) {
      const candidates = [
        `https://docs.google.com/spreadsheets/d/${sid}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`,
        `https://docs.google.com/spreadsheets/d/${sid}/gviz/tq?tqx=out:json&gid=${LVL_GID}&headers=1&_t=${Date.now()}`
      ];
      for (const url of candidates) {
        try {
          const rows = await tryFetchGvizUrl(url);
          if (rows && rows.length > 0) return rows;
        } catch (err) {
          lastErr = err;
        }
      }
    }
    throw lastErr || new Error('Structure tidak dapat dibaca');
  }

  async function fetchOrgStructureUsers(forceRefresh = false) {
    if (!forceRefresh && orgTblRaw.length > 0) return orgTblRaw;

    let rawRows = [];
    let sourceLabel = 'Structure';
    let sheetErrMsg = '';

    try {
      rawRows = await fetchFromGoogleSheetLvl();
    } catch (err) {
      sheetErrMsg = err?.message || 'Gagal akses Structure';
      rawRows = [];
    }

    if (rawRows.length === 0 && typeof callAppsScript === 'function') {
      try {
        const gsRes = await callAppsScript({ action: 'getOrgStructure' });
        if (gsRes && Array.isArray(gsRes.users)) {
          rawRows = gsRes.users;
          sourceLabel = 'Structure';
        }
      } catch (_) {}
    }

    if (rawRows.length === 0) {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      rawRows = Array.isArray(json.users) ? json.users : [];
      sourceLabel = sheetErrMsg ? `Structure (${sheetErrMsg})` : 'Structure';
    }

    const savedPerms = loadSavedPerms();
    orgTblRaw = rawRows.map(row => {
      const item = { ...row };
      if (!readColVal(item, ['chanel', 'channel', 'ch', 'CH'])) {
        const pos = readColVal(item, ['position', 'Position']).toUpperCase();
        if (pos.includes('-')) item.chanel = pos.split('-')[1] || '';
      }
      const nik = readColVal(item, ['nik', 'Nik']);
      const def = getDefaultPermsForPos(readColVal(item, ['position', 'Position']));
      item._perms = savedPerms[nik] ? { ...def, ...savedPerms[nik] } : def;
      item._sourceLabel = sourceLabel;
      return item;
    });

    return orgTblRaw;
  }

  // =========================================================================
  // 3. NORMALISASI WAREHOUSE (3 WH) & SUMMARY BAR + SLIDE INDICATOR DI SAMPING TOTAL
  // =========================================================================
  function normalizeWarehouseName(whRaw) {
    const s = String(whRaw || '').toUpperCase().replace(/_WH$/i, '').replace(/\s+/g, ' ').trim();
    if (!s || s === '-' || s === 'ALL' || s === 'ALL REGION' || s.startsWith('AMO')) return '';
    if (s.includes('BANJARMASIN')) return 'BANJARMASIN';
    if (s.includes('BATULICIN')) return 'BATULICIN';
    if (s.includes('HULU SUNGAI') || s.includes('HULUSUNGAI')) return 'HULU SUNGAI';
    return s;
  }

  function buildExecutiveSummaryBarHtml(users) {
    const whSet = new Set();
    users.forEach(u => {
      const w = normalizeWarehouseName(readColVal(u, ['wh', 'Wh']));
      if (w) whSet.add(w);
    });
    const whCount = whSet.size || 3;

    const posCounts = new Map();
    users.forEach(u => {
      const p = readColVal(u, ['position', 'Position']).toUpperCase().replace(/\s+/g, ' ').trim();
      if (!p || p === '-') return;
      posCounts.set(p, (posCounts.get(p) || 0) + 1);
    });

    const posPriority = [
      'AREA MANAGER', 'FMS', 'CHIEF ADMIN', 'HOD', 'SPV-WS', 'SPV-RT', 'SPV-MO',
      'SR-WS', 'SR-RT', 'SR-MO', 'MD', 'DRIVER', 'ADMIN SALES & MARKETING', 'ADMIN FINANCE', 'ADMIN WAREHOUSE'
    ];

    const sortedPositions = [...posCounts.keys()].sort((a, b) => {
      const ia = posPriority.indexOf(a);
      const ib = posPriority.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

    const posPillsHtml = sortedPositions.map(pos => {
      const cnt = posCounts.get(pos) || 0;
      let badgeColor = '#0284C7';
      if (pos === 'AREA MANAGER') badgeColor = '#D97706';
      else if (pos === 'HOD' || pos.startsWith('SPV') || pos === 'FMS' || pos === 'CHIEF ADMIN') badgeColor = '#1E3A8A';
      else if (pos === 'DRIVER') badgeColor = '#0D9488';

      return `
        <span class="qorg-glass-stat-pill">
          <span style="color:#475569;">${pos}:</span>
          <b style="color:${badgeColor};">${cnt}</b>
        </span>
      `;
    }).join('');

    return `
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4.5px;">
        <span class="qorg-glass-stat-pill" style="background:rgba(224,242,254,0.92);border-color:#7DD3FC;">
          <span>🏢 WAREHOUSE:</span>
          <b style="color:#0369A1;">${whCount} WH</b>
        </span>
        ${posPillsHtml}
        <span class="qorg-glass-stat-pill" style="background:rgba(15,23,42,0.90);border-color:rgba(255,255,255,0.45);color:#FFFFFF;">
          <span>👥 TOTAL:</span>
          <b style="color:#FACC15;">${users.length}</b>
        </span>

        <!-- Indikator Halaman Slide di Samping TOTAL agar Hemat Ruang -->
        <div class="qorg-inline-slide-pill">
          <span id="qorgSlideCounter" style="font-size:10px;font-weight:900;color:#0284C7;">SLIDE 1 / ${presentationDeck.length}</span>
          <span id="qorgAutoStatusPill" onclick="toggleOrgAutoplayState()" title="Klik untuk Play/Pause Autoplay"
            style="padding:1.5px 7px;border-radius:9999px;background:rgba(16,185,129,0.18);color:#047857;font-size:8.5px;font-weight:900;letter-spacing:0.05em;cursor:pointer;">
            AUTOPLAY
          </span>
          <span id="qorgSlideTitle" style="font-size:10.5px;font-weight:800;color:#0F172A;"></span>
          <div id="qorgSlideDots" style="display:flex;align-items:center;gap:3.5px;"></div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 4. BUILD PRESENTATION DECK:
  //    SLIDE 1 = FULL STRUCTURE RIDWAN YANUAR S/D PALING BAWAH
  //    SLIDE 2..N = MASING-MASING LEADER + TIMNYA (FIT TO FRAME)
  // =========================================================================
  function resolveCleanDisplayNameAndMeta(member) {
    const rawName = String(member.name || '').trim();
    const rawRegion = String(member.region || '').trim();
    const whClean = member.wh ? member.wh.replace(/_WH$/i, '').trim() : '';

    let displayName = rawName;
    let displaySub = '';

    const isRegionPersonName = rawRegion && rawRegion.length > 4 && rawRegion.includes(' ');
    if (isRegionPersonName) {
      if (rawName.endsWith('.') && rawRegion.toUpperCase().startsWith(rawName.replace(/\.+$/, '').toUpperCase())) {
        displayName = rawRegion;
      }
      displaySub = [whClean, member.unit].filter(Boolean).join(' • ');
    } else {
      displaySub = [rawRegion, whClean, member.unit].filter(Boolean).join(' • ');
    }

    return {
      displayName: displayName || member.nik,
      displaySub: displaySub || member.nik
    };
  }

  function buildOrgHierarchyTree(users) {
    const nodeMap = new Map();
    const nameToNikMap = new Map();
    let areaManagerNik = '';

    users.forEach(u => {
      const nik = readColVal(u, ['nik', 'Nik']);
      if (!nik) return;
      const name = readColVal(u, ['name_sr', 'name', 'Name']) || nik;
      const position = readColVal(u, ['position', 'Position']) || '-';
      if (position.toUpperCase().includes('AREA MANAGER')) {
        areaManagerNik = nik;
      }
      const node = {
        nik,
        nikLeader: readColVal(u, ['nik_leader', 'Nik Leader', 'nikLeader']),
        leaderName: readColVal(u, ['leader', 'Leader']),
        name,
        position,
        amo: readColVal(u, ['amo', 'Amo']),
        wh: readColVal(u, ['wh', 'Wh']),
        chanel: readColVal(u, ['chanel', 'channel', 'ch', 'CH']),
        region: readColVal(u, ['region', 'Region']),
        unit: readColVal(u, ['unit', 'UNIT']),
        nikDriver: readColVal(u, ['nik_driver', 'Nik Driver', 'nikDriver']),
        driver: readColVal(u, ['driver', 'Driver']),
        profileUrl: readColVal(u, ['profile_url', 'Profile', 'profileUrl']),
        raw: u,
        children: []
      };
      nodeMap.set(nik, node);
      nameToNikMap.set(name.toUpperCase(), nik);
    });

    const roots = [];
    nodeMap.forEach(node => {
      const posUp = node.position.toUpperCase();
      let parentNik = '';

      if (posUp === 'FMS' && (!node.nikLeader || node.nikLeader === node.nik) && areaManagerNik) {
        parentNik = areaManagerNik;
      } else {
        const byNameNik = node.leaderName ? (nameToNikMap.get(node.leaderName.toUpperCase()) || '') : '';
        if (byNameNik && byNameNik !== node.nik) {
          parentNik = byNameNik;
        } else if (node.nikLeader && node.nikLeader !== node.nik && nodeMap.has(node.nikLeader)) {
          parentNik = node.nikLeader;
        }
      }

      if (parentNik && parentNik !== node.nik && nodeMap.has(parentNik)) {
        nodeMap.get(parentNik).children.push(node);
      } else {
        roots.push(node);
      }
    });

    const sortNodes = (arr) => {
      arr.sort((a, b) => {
        const rDiff = getOrgTableSortRank(a.raw) - getOrgTableSortRank(b.raw);
        if (rDiff !== 0) return rDiff;
        const regDiff = (a.region || '').localeCompare(b.region || '');
        if (regDiff !== 0) return regDiff;
        return a.name.localeCompare(b.name);
      });
      arr.forEach(n => sortNodes(n.children));
    };
    sortNodes(roots);
    return roots;
  }

  function renderGlassAvatarHtml(photoUrl, name, sizePx, ringColor = '#0284C7') {
    const hasPhoto = /^https?:\/\//i.test(photoUrl || '');
    if (hasPhoto) {
      return `
        <div style="width:${sizePx}px;height:${sizePx}px;border-radius:9999px;padding:2px;background:linear-gradient(135deg,#FFFFFF 0%,${ringColor} 100%);box-shadow:0 3px 10px rgba(15,23,42,0.14);flex-shrink:0;">
          <img src="${photoUrl}" referrerpolicy="no-referrer" alt="${name}" style="width:100%;height:100%;border-radius:9999px;object-fit:cover;background:#F1F5F9;" />
        </div>
      `;
    }
    const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
    return `
      <div style="width:${sizePx}px;height:${sizePx}px;border-radius:9999px;padding:2px;background:linear-gradient(135deg,#FFFFFF 0%,${ringColor} 100%);box-shadow:0 3px 10px rgba(15,23,42,0.14);flex-shrink:0;">
        <div style="width:100%;height:100%;border-radius:9999px;background:linear-gradient(135deg,#F8FAFC 0%,#E0F2FE 100%);color:#1E3A5F;font-size:${Math.max(9, Math.round(sizePx * 0.35))}px;font-weight:900;display:flex;align-items:center;justify-content:center;">
          ${initials}
        </div>
      </div>
    `;
  }

  function buildPresentationDeckFromRoots(roots) {
    const topExec = roots[0];
    if (!topExec) return [];

    const leaders = topExec.children || [];
    const deck = [];

    // SLIDE 1: FULL STRUCTURE DARI RIDWAN YANUAR SAMPAI KE YANG PALING BAWAH
    deck.push({
      slideNumber: 1,
      title: `ALL STRUCTURE — ${topExec.name}`,
      subtitle: `Full Hierarchy (${leaders.length} Leaders & All Teams)`,
      type: 'full_hierarchy',
      manager: topExec,
      leaders
    });

    // SLIDE 2..N: MASING-MASING LEADER DI BAWAH MANAGER BESERTA TIMNYA
    leaders.forEach((ldr, idx) => {
      const whClean = ldr.wh ? ldr.wh.replace(/_WH$/i, '') : (ldr.amo || 'BANJARMASIN');
      deck.push({
        slideNumber: idx + 2,
        title: `${ldr.position} — ${ldr.name}`,
        subtitle: `WH ${whClean} • ${ldr.children ? ldr.children.length : 0} Anggota`,
        type: 'leader_team',
        manager: topExec,
        leader: ldr,
        members: ldr.children || []
      });
    });

    return deck;
  }

  function renderCurrentSlidePageHtml() {
    const slide = presentationDeck[currentSlideIdx];
    if (!slide) return '';

    const animClass = slideDirection === 'prev' ? 'anim-prev' : 'anim-next';

    if (slide.type === 'full_hierarchy') {
      const mgr = slide.manager;
      const escMgrNik = mgr.nik.replace(/'/g, "\\'");
      const mgrWh = mgr.wh ? mgr.wh.replace(/_WH$/i, '') : (mgr.amo || 'AMO BANJARMASIN');

      const branchColumnsHtml = slide.leaders.map((ldr, idx) => {
        const escLdrNik = ldr.nik.replace(/'/g, "\\'");
        const whClean = ldr.wh ? ldr.wh.replace(/_WH$/i, '') : (ldr.amo || '-');
        const members = ldr.children || [];
        const targetSlide = idx + 1;

        const memberRowsHtml = members.map(m => {
          const escMemNik = m.nik.replace(/'/g, "\\'");
          const hasDriver = m.driver && m.driver !== '-' && m.driver !== '0';
          const info = resolveCleanDisplayNameAndMeta(m);

          return `
            <div ondblclick="event.stopPropagation(); openOrgEditModal('${escMemNik}')"
              title="${info.displayName} (${m.position})${hasDriver ? ' • Driver: ' + m.driver : ''}"
              style="display:flex;align-items:center;gap:6px;padding:4px 7px;border-radius:10px;background:rgba(255,255,255,0.88);border:1px solid #FFFFFF;box-shadow:0 1px 4px rgba(15,23,42,0.05);cursor:pointer;">
              ${renderGlassAvatarHtml(m.profileUrl, info.displayName, 25, '#0284C7')}
              <div style="min-width:0;flex:1;text-align:left;">
                <div style="font-size:10px;font-weight:900;color:#0F172A;line-height:1.15;word-break:break-word;">${info.displayName}</div>
                <div style="font-size:8.8px;font-weight:800;color:#0369A1;line-height:1.12;margin-top:0.5px;">
                  ${m.position}${m.region && !m.region.includes(' ') ? ' • ' + m.region : ''}
                </div>
                ${hasDriver ? `<div style="font-size:8.3px;font-weight:700;color:#0D9488;line-height:1.12;">🚚 ${m.driver}</div>` : ''}
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="qorg-full-branch-col">
            <div onclick="goToOrgPresentationSlide(${targetSlide}, true)"
              ondblclick="event.stopPropagation(); openOrgEditModal('${escLdrNik}')"
              title="Klik untuk buka Slide ${ldr.name} • Klik 2x untuk Edit"
              class="qorg-crystal-card" style="width:100%;padding:7px 9px;">
              ${renderGlassAvatarHtml(ldr.profileUrl, ldr.name, 38, '#1E3A8A')}
              <div style="min-width:0;flex:1;text-align:left;">
                <span style="display:inline-block;padding:1px 7px;border-radius:9999px;background:#1E3A8A;color:#FFFFFF;font-size:8.8px;font-weight:800;">
                  ${ldr.position}
                </span>
                <div style="font-size:12px;font-weight:900;color:#0F172A;line-height:1.15;margin-top:2px;word-break:break-word;">
                  ${ldr.name}
                </div>
                <div style="font-size:9px;font-weight:700;color:#475569;">
                  📍 ${whClean} (${members.length})
                </div>
              </div>
            </div>

            ${members.length > 0 ? `
              <div class="qorg-glass-stem-v" style="height:10px;"></div>
              <div class="qorg-full-members-box">
                ${memberRowsHtml}
              </div>
            ` : ''}
          </div>
        `;
      }).join('');

      return `
        <div id="qorgSlideScaler" class="qorg-slide-scaler ${animClass}">
          <!-- Puncak: Ridwan Yanuar (Area Manager) -->
          <div ondblclick="openOrgEditModal('${escMgrNik}')"
            title="${mgr.name} (${mgr.position}) • Klik 2x untuk Edit"
            class="qorg-crystal-card is-hero-manager">
            ${renderGlassAvatarHtml(mgr.profileUrl, mgr.name, 60, '#F59E0B')}
            <div>
              <div style="display:inline-flex;align-items:center;gap:5px;padding:2px 12px;border-radius:9999px;background:linear-gradient(90deg,#F59E0B,#FACC15);color:#0F172A;font-size:10.5px;font-weight:900;">
                <span>👑</span><span>${mgr.position}</span>
              </div>
              <div style="font-size:18px;font-weight:900;color:#0F172A;line-height:1.15;margin-top:2px;">
                ${mgr.name}
              </div>
              <div style="font-size:11px;font-weight:800;color:#0369A1;">
                📍 ${mgrWh} &nbsp;•&nbsp; ${slide.leaders.length} Leader &amp; Seluruh Tim
              </div>
            </div>
          </div>

          <div class="qorg-glass-stem-v" style="height:12px;"></div>
          <div style="width:calc(100% - 224px);height:2.5px;background:linear-gradient(90deg,rgba(2,132,199,0.35),rgba(2,132,199,0.85),rgba(2,132,199,0.35));border-radius:9999px;margin-bottom:8px;"></div>

          <div class="qorg-full-tree-cols">
            ${branchColumnsHtml}
          </div>
        </div>
      `;
    }

    const ldr = slide.leader;
    const escLdrNik = ldr.nik.replace(/'/g, "\\'");
    const ldrWh = ldr.wh ? ldr.wh.replace(/_WH$/i, '') : (ldr.amo || 'BANJARMASIN');
    const members = slide.members || [];

    const membersGridHtml = members.length === 0
      ? `<div style="text-align:center;padding:28px 60px;font-size:15px;font-weight:800;color:#64748B;">Belum ada anggota tim terdaftar di bawah ${ldr.name}.</div>`
      : members.map(m => {
          const escMemNik = m.nik.replace(/'/g, "\\'");
          const hasDriver = m.driver && m.driver !== '-' && m.driver !== '0';
          const info = resolveCleanDisplayNameAndMeta(m);

          const srBox = `
            <div ondblclick="openOrgEditModal('${escMemNik}')"
              title="${info.displayName} (${m.position}) • Klik 2x untuk Edit"
              class="qorg-crystal-card" style="flex:1;min-width:0;padding:11px 14px;">
              ${renderGlassAvatarHtml(m.profileUrl, info.displayName, 52, '#0284C7')}
              <div style="min-width:0;flex:1;text-align:left;">
                <span style="display:inline-block;padding:2px 10px;border-radius:9999px;background:#1E3A8A;color:#FFFFFF;font-size:10px;font-weight:800;">
                  ${m.position}
                </span>
                <div style="font-size:14.5px;font-weight:900;color:#0F172A;line-height:1.2;margin-top:3px;word-break:break-word;">
                  ${info.displayName}
                </div>
                <div style="font-size:11.5px;font-weight:700;color:#475569;margin-top:1.5px;word-break:break-word;">
                  ${info.displaySub}
                </div>
              </div>
            </div>
          `;

          if (!hasDriver) return srBox;

          const drvBox = `
            <div ondblclick="openOrgEditModal('${escMemNik}')"
              title="Driver: ${m.driver} • Klik 2x untuk Edit"
              class="qorg-crystal-card" style="width:228px;flex-shrink:0;padding:11px 13px;background:rgba(240,249,255,0.78);">
              ${renderGlassAvatarHtml('', m.driver, 44, '#0D9488')}
              <div style="min-width:0;flex:1;text-align:left;">
                <span style="display:inline-block;padding:2px 9px;border-radius:9999px;background:#0D9488;color:#FFFFFF;font-size:9.8px;font-weight:800;">
                  DRIVER
                </span>
                <div style="font-size:13.5px;font-weight:900;color:#0F172A;line-height:1.2;margin-top:3px;word-break:break-word;">
                  ${m.driver}
                </div>
                <div style="font-size:11px;font-weight:700;color:#0F766E;margin-top:1px;">
                  Unit: ${m.unit || 'VAN'}
                </div>
              </div>
            </div>
          `;

          return `
            <div style="display:flex;align-items:center;gap:8px;padding:7px;border-radius:22px;background:rgba(255,255,255,0.40);border:1px solid rgba(255,255,255,0.85);box-sizing:border-box;">
              ${srBox}
              <div style="font-size:14px;font-weight:900;color:#0284C7;flex-shrink:0;">↔</div>
              ${drvBox}
            </div>
          `;
        }).join('');

    const hasAnyDriver = members.some(m => m.driver && m.driver !== '-' && m.driver !== '0');
    const colCount = hasAnyDriver ? (members.length >= 4 ? 2 : 1) : Math.min(4, Math.max(2, Math.ceil(members.length / 2)));
    const gridTemplate = hasAnyDriver
      ? `repeat(${colCount}, minmax(510px, 1fr))`
      : `repeat(${colCount}, minmax(275px, 1fr))`;

    return `
      <div id="qorgSlideScaler" class="qorg-slide-scaler ${animClass}">
        <!-- Leader Header Card -->
        <div ondblclick="openOrgEditModal('${escLdrNik}')"
          title="${ldr.name} (${ldr.position}) • Klik 2x untuk Edit"
          class="qorg-crystal-card is-hero-leader">
          ${renderGlassAvatarHtml(ldr.profileUrl, ldr.name, 74, '#0284C7')}
          <div style="text-align:left;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="padding:2.5px 12px;border-radius:9999px;background:linear-gradient(90deg,#1E3A8A,#0284C7);color:#FFFFFF;font-size:11px;font-weight:900;">
                ${ldr.position}
              </span>
              <span style="font-size:11px;font-weight:800;color:#0369A1;">
                Direct Report to ${slide.manager.name}
              </span>
            </div>
            <div style="font-size:20px;font-weight:900;color:#0F172A;line-height:1.18;margin-top:3px;">
              ${ldr.name}
            </div>
            <div style="font-size:12.5px;font-weight:800;color:#334155;margin-top:2px;">
              📍 Warehouse ${ldrWh} &nbsp;•&nbsp; 👥 ${members.length} Anggota Tim
            </div>
          </div>
        </div>

        <div class="qorg-glass-stem-v"></div>

        <!-- Grid Anggota Tim -->
        <div class="qorg-glass-grid-box">
          <div style="display:grid;grid-template-columns:${gridTemplate};gap:12px;">
            ${membersGridHtml}
          </div>
        </div>
      </div>
    `;
  }

  window.fitCurrentSlideToFrame = function() {
    const vp = document.getElementById('qorgScrollViewport');
    const fitBox = document.getElementById('qorgFitBox');
    const scaler = document.getElementById('qorgSlideScaler');
    if (!vp || !fitBox || !scaler) return;

    scaler.style.transform = 'scale(1)';
    const rawW = scaler.offsetWidth || 1;
    const rawH = scaler.offsetHeight || 1;

    const availW = Math.max(300, vp.clientWidth - 82);
    const availH = Math.max(220, vp.clientHeight - 36);

    const baseFitScale = Math.min(1.08, Math.min(availW / rawW, availH / rawH));
    const finalScale = Math.max(0.25, Number((baseFitScale * manualZoomMultiplier).toFixed(4)));

    fitBox.style.width = `${Math.ceil(rawW * finalScale)}px`;
    fitBox.style.height = `${Math.ceil(rawH * finalScale)}px`;
    scaler.style.transform = `scale(${finalScale})`;
  };

  function updateDeckStageAndIndicators() {
    const fitBox = document.getElementById('qorgFitBox');
    if (fitBox) {
      fitBox.innerHTML = renderCurrentSlidePageHtml();
    }

    const slide = presentationDeck[currentSlideIdx];
    const counterEl = document.getElementById('qorgSlideCounter');
    const titleEl = document.getElementById('qorgSlideTitle');
    const dotsEl = document.getElementById('qorgSlideDots');

    if (counterEl && slide) {
      counterEl.textContent = `SLIDE ${currentSlideIdx + 1} / ${presentationDeck.length}`;
    }
    if (titleEl && slide) {
      titleEl.textContent = `${slide.title}`;
    }
    if (dotsEl) {
      dotsEl.innerHTML = presentationDeck.map((_, i) => `
        <span onclick="goToOrgPresentationSlide(${i}, true)"
          title="Slide ${i + 1}"
          class="qorg-dot-pill ${i === currentSlideIdx ? 'is-active' : ''}"></span>
      `).join('');
    }

    requestAnimationFrame(() => {
      window.fitCurrentSlideToFrame();
    });
  }

  window.goToOrgPresentationSlide = function(targetIdx, isManual = true) {
    if (isManual) {
      window.stopOrgTeamAutoplay(true);
      playOrgWakeupSound();
    }
    if (!presentationDeck.length) return;
    const total = presentationDeck.length;
    const nextIdx = ((targetIdx % total) + total) % total;
    slideDirection = nextIdx >= currentSlideIdx ? 'next' : 'prev';
    if (currentSlideIdx === total - 1 && nextIdx === 0) slideDirection = 'next';
    if (currentSlideIdx === 0 && nextIdx === total - 1) slideDirection = 'prev';

    currentSlideIdx = nextIdx;
    manualZoomMultiplier = 1;
    updateDeckStageAndIndicators();
  };

  window.nextOrgPresentationSlide = function() {
    window.goToOrgPresentationSlide(currentSlideIdx + 1, true);
  };

  window.prevOrgPresentationSlide = function() {
    window.goToOrgPresentationSlide(currentSlideIdx - 1, true);
  };

  window.toggleOrgAutoplayState = function() {
    playOrgWakeupSound();
    if (autoplayDelayTimer || autoplaySlideTimer) {
      window.stopOrgTeamAutoplay(true);
    } else {
      window.startOrgTeamAutoplay(true);
    }
  };

  window.stopOrgTeamAutoplay = function(byUserInteraction = true) {
    if (autoplayDelayTimer) {
      clearTimeout(autoplayDelayTimer);
      autoplayDelayTimer = null;
    }
    if (autoplaySlideTimer) {
      clearInterval(autoplaySlideTimer);
      autoplaySlideTimer = null;
    }
    if (byUserInteraction) {
      autoplayStoppedByUser = true;
    }
    const badge = document.getElementById('qorgAutoStatusPill');
    if (badge) {
      badge.textContent = 'PAUSED';
      badge.style.background = 'rgba(100, 116, 139, 0.16)';
      badge.style.color = '#475569';
    }
  };

  window.startOrgTeamAutoplay = function(resetStopFlag = false) {
    if (resetStopFlag) autoplayStoppedByUser = false;
    if (autoplayStoppedByUser) return;

    window.stopOrgTeamAutoplay(false);
    const sec = document.getElementById('tab-org-chart');
    if (!sec || sec.classList.contains('hidden')) return;
    if (presentationDeck.length <= 1) return;

    const badge = document.getElementById('qorgAutoStatusPill');
    if (badge) {
      badge.textContent = 'AUTOPLAY';
      badge.style.background = 'rgba(16, 185, 129, 0.18)';
      badge.style.color = '#047857';
    }

    autoplayDelayTimer = setTimeout(() => {
      if (autoplayStoppedByUser) return;
      const curSec = document.getElementById('tab-org-chart');
      if (!curSec || curSec.classList.contains('hidden')) return;

      autoplaySlideTimer = setInterval(() => {
        const activeSec = document.getElementById('tab-org-chart');
        if (autoplayStoppedByUser || !activeSec || activeSec.classList.contains('hidden')) {
          window.stopOrgTeamAutoplay(false);
          return;
        }
        window.goToOrgPresentationSlide(currentSlideIdx + 1, false);
      }, 3600);
    }, 3000);
  };

  // =========================================================================
  // 5. SWAP MENU DRAWER ATAS & IDLE DETECTION
  // =========================================================================
  window.toggleOrgSwapDrawer = function() {
    window.stopOrgTeamAutoplay(true);
    isSwapMenuOpen = !isSwapMenuOpen;
    playOrgWakeupSound();
    const drawer = document.getElementById('qorgTopControlDrawer');
    const handle = document.getElementById('qorgTopControlHandle');
    if (drawer) drawer.classList.toggle('is-open', isSwapMenuOpen);
    if (handle) {
      handle.innerHTML = isSwapMenuOpen ? '▲' : '▼';
      handle.title = isSwapMenuOpen ? 'Sembunyikan Menu' : 'Tampilkan Menu';
    }
  };

  function bindIdleStopListeners() {
    const shell = document.getElementById('qorgGlassShellRoot');
    if (!shell || shell.dataset.idleBound === '1') return;
    shell.dataset.idleBound = '1';

    let ignoreInitialNoise = true;
    setTimeout(() => { ignoreInitialNoise = false; }, 650);

    const stopOnUserAction = (e) => {
      if (ignoreInitialNoise && e.type === 'mousemove') return;
      if (autoplayDelayTimer || autoplaySlideTimer) {
        window.stopOrgTeamAutoplay(true);
      }
    };

    shell.addEventListener('mousemove', stopOnUserAction, { passive: true });
    shell.addEventListener('pointerdown', stopOnUserAction, { passive: true });
    shell.addEventListener('wheel', stopOnUserAction, { passive: true });
    shell.addEventListener('touchstart', stopOnUserAction, { passive: true });
    window.addEventListener('keydown', stopOnUserAction, { passive: true });
  }

  function bindOrgHeaderButtons() {
    const sec = document.getElementById('tab-org-chart');
    if (!sec) return;
    sec.querySelectorAll('button').forEach(btn => {
      const txt = btn.textContent.trim().toLowerCase();
      if (txt.includes('expand') || txt.includes('collapse')) {
        btn.onclick = (e) => { e.preventDefault(); playOrgWakeupSound(); window.goToOrgPresentationSlide(0, true); };
      } else if (txt.includes('full')) {
        btn.onclick = (e) => { e.preventDefault(); window.toggleOrgFullScreen(); };
      } else if (txt === 'close') {
        btn.onclick = (e) => {
          e.preventDefault();
          window.stopOrgTeamAutoplay(true);
          playOrgWakeupSound();
          window.closeOrgChartModule();
          if (typeof switchTab === 'function') switchTab('utama');
        };
      }
    });
  }

  function getOrgChartHostContainer() {
    const sec = document.getElementById('tab-org-chart');
    if (!sec) return null;
    let host = document.getElementById('orgChartCanvas') ||
               document.getElementById('orgChartContainer') ||
               document.getElementById('orgChartViewport') ||
               sec.querySelector('.overflow-auto, .overflow-hidden.bg-white, .flex-1.bg-white');
    if (!host && sec.children.length >= 2) {
      host = sec.children[1];
    }
    return host;
  }

  window.loadAndRenderOrgChart = async function(forceRefresh = false) {
    ensureOrgChartStyles();
    ensureWakeupAudioEl();
    bindGlobalModuleActionAudio();
    bindOrgHeaderButtons();
    const host = getOrgChartHostContainer();
    if (!host) return;

    const watermarkHtml = buildIndonesiaMapWatermarkHtml();

    if (forceRefresh || orgTblRaw.length === 0) {
      host.innerHTML = `
        <div class="qorg-glass-shell">
          ${watermarkHtml}
          <div style="position:relative;z-index:10;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#1E3A5F;">
            <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#1E3A5F] animate-spin"></div>
            <div style="font-size:12px;font-weight:800;letter-spacing:0.04em;">MEMUAT ORGANIZATION PRESENTATION...</div>
          </div>
        </div>
      `;
    }

    try {
      const users = await fetchOrgStructureUsers(forceRefresh);
      const roots = buildOrgHierarchyTree(users);
      presentationDeck = buildPresentationDeckFromRoots(roots);

      if (presentationDeck.length === 0) {
        host.innerHTML = `<div class="qorg-glass-shell">${watermarkHtml}<div style="position:relative;z-index:10;flex:1;display:flex;align-items:center;justify-content:center;color:#64748B;font-size:12px;font-weight:700;">Data Structure kosong.</div></div>`;
        return;
      }

      if (currentSlideIdx >= presentationDeck.length) currentSlideIdx = 0;
      const summaryBarHtml = buildExecutiveSummaryBarHtml(users);

      host.innerHTML = `
        <div id="qorgGlassShellRoot" class="qorg-glass-shell">
          ${watermarkHtml}

          <!-- Summary Bar Soft Glass Bening + Indikator Slide di Samping TOTAL -->
          <div class="qorg-glass-summary-bar">
            ${summaryBarHtml}
          </div>

          <!-- Tombol Slide Tipis Transparent Soft Glass Bening di Dalam Frame Struktur -->
          <button type="button" onclick="prevOrgPresentationSlide()" title="Slide Sebelumnya" class="qorg-glass-side-arrow is-left">
            ◀
          </button>
          <button type="button" onclick="nextOrgPresentationSlide()" title="Slide Berikutnya" class="qorg-glass-side-arrow is-right">
            ▶
          </button>

          <!-- Area Viewport Utama dengan Menu Kontrol Horizontal di Bagian Atas -->
          <div style="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;">
            <div id="qorgTopControlDrawer" class="qorg-top-control-drawer ${isSwapMenuOpen ? 'is-open' : ''}">
              <button type="button" id="qorgTopControlHandle" onclick="toggleOrgSwapDrawer()"
                title="${isSwapMenuOpen ? 'Sembunyikan Menu' : 'Tampilkan Menu'}"
                class="qorg-top-control-handle">
                ${isSwapMenuOpen ? '▲' : '▼'}
              </button>
              <button type="button" onclick="goToOrgPresentationSlide(0, true)" title="Kembali ke Slide 1 (Full Structure)" class="qorg-map-btn">
                <span class="ico">👑</span><span class="lbl">SLIDE 1</span>
              </button>
              <button type="button" onclick="replayOrgAutoSlide()" title="Jalankan Autoplay Presentasi" class="qorg-map-btn">
                <span class="ico" style="color:#059669;">▶</span><span class="lbl">PLAY</span>
              </button>
              <button type="button" onclick="syncOrgChartSheet()" title="Sync Data Structure" class="qorg-map-btn">
                <span class="ico" style="color:#0284C7;">↻</span><span class="lbl">SYNC</span>
              </button>
              <button type="button" onclick="toggleOrgFullScreen()" title="Fullscreen Layar" class="qorg-map-btn">
                <span class="ico">⛶</span><span class="lbl">FULL</span>
              </button>
              <button type="button" onclick="zoomOrgChart(0.1)" title="Perbesar (+)" class="qorg-map-btn">
                <span class="ico" style="font-size:15px;font-weight:900;">+</span>
              </button>
              <button type="button" onclick="zoomOrgChart(-0.1)" title="Perkecil (−)" class="qorg-map-btn">
                <span class="ico" style="font-size:15px;font-weight:900;">−</span>
              </button>
            </div>

            <!-- Viewport Scrollable dengan Auto Fit-To-Frame -->
            <div id="qorgScrollViewport" class="qorg-scroll-viewport">
              <div id="qorgFitBox" class="qorg-fit-box"></div>
            </div>
          </div>
        </div>
      `;

      updateDeckStageAndIndicators();
      bindIdleStopListeners();
      playOrgWakeupSound();
      window.startOrgTeamAutoplay(true);
    } catch (err) {
      host.innerHTML = `<div class="qorg-glass-shell">${watermarkHtml}<div style="position:relative;z-index:10;flex:1;display:flex;align-items:center;justify-content:center;color:#E11D48;font-size:12px;font-weight:700;">Gagal memuat Structure: ${err.message}</div></div>`;
    }
  };

  window.replayOrgAutoSlide = function() {
    playOrgWakeupSound();
    window.startOrgTeamAutoplay(true);
  };

  window.syncOrgChartSheet = function() {
    window.stopOrgTeamAutoplay(true);
    playOrgWakeupSound();
    window.loadAndRenderOrgChart(true);
  };

  window.zoomOrgChart = function(delta) {
    window.stopOrgTeamAutoplay(true);
    playOrgWakeupSound();
    manualZoomMultiplier = Math.min(1.6, Math.max(0.7, Number((manualZoomMultiplier + delta).toFixed(2))));
    window.fitCurrentSlideToFrame();
  };

  window.fitOrgChartToFrame = function() {
    window.stopOrgTeamAutoplay(true);
    playOrgWakeupSound();
    manualZoomMultiplier = 1;
    window.fitCurrentSlideToFrame();
  };

  window.toggleOrgFullScreen = function() {
    window.stopOrgTeamAutoplay(true);
    playOrgWakeupSound();
    const sec = document.getElementById('tab-org-chart');
    if (!sec) return;
    if (!document.fullscreenElement) {
      sec.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  document.addEventListener('fullscreenchange', () => {
    if (document.getElementById('qorgScrollViewport')) {
      setTimeout(() => window.fitCurrentSlideToFrame(), 140);
    }
  });

  window.addEventListener('resize', () => {
    if (document.getElementById('tab-org-chart')?.classList.contains('flex')) {
      window.fitCurrentSlideToFrame();
    }
  });

  // =========================================================================
  // 6. PERMISSIONS & MODULE NAVIGATION
  // =========================================================================
  window.toggleOrgAccessPerm = function(nik, field, val) {
    playOrgWakeupSound();
    const item = orgTblRaw.find(u => readColVal(u, ['nik', 'Nik']) === String(nik));
    if (!item || !item._perms) return;

    if (item._perms[field] !== val) {
      item._perms[field] = val;
      setSaveAccessDirty(true);
    }

    if (field === 'status') window.filterOrgTableRows(false);
    if (field === 'scope' && typeof renderSrPointsOnMap === 'function') renderSrPointsOnMap();
  };

  window.saveOrgAccessPermissions = async function() {
    playOrgWakeupSound();
    if (!hasUnsavedAccessChanges) {
      setSaveAccessDirty(false);
      return;
    }

    setSaveAccessDirty(true, true);

    const map = {};
    orgTblRaw.forEach(u => {
      const nik = readColVal(u, ['nik', 'Nik']);
      if (nik && u._perms) map[nik] = u._perms;
    });
    try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(map)); } catch (_) {}

    if (typeof window.applyCurrentUserAccessControls === 'function') {
      window.applyCurrentUserAccessControls();
    }

    try {
      const resp = await fetch('https://ktng.asia/api/org-structure/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: map })
      });
      const json = await resp.json();
      if (json && json.success) {
        setSaveAccessDirty(false);
        if (typeof showToast === 'function') showToast('Hak akses & status akun tersimpan!', 'success');
        return;
      }
    } catch (_) {}

    setSaveAccessDirty(false);
    if (typeof showToast === 'function') {
      showToast('Hak akses disimpan ke penyimpanan lokal.', 'warning');
    }
  };

  window.closeOrgChartModule = function() {
    playOrgWakeupSound();
    window.stopOrgTeamAutoplay(true);
    const sec = document.getElementById('tab-org-chart');
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); }
  };

  window.openOrgChartModule = function() {
    ensureOrgEditModalInjected();
    ensureWakeupAudioEl();
    bindGlobalModuleActionAudio();
    window.closeOrgTableModule(false);
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const sec = document.getElementById('tab-org-chart');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SYSMA001M1] System Manager > Organization Structure & Reporting Line.';

    isSwapMenuOpen = false;
    currentSlideIdx = 0;
    manualZoomMultiplier = 1;
    autoplayStoppedByUser = false;
    playOrgWakeupSound();
    window.loadAndRenderOrgChart(true);
  };

  window.closeOrgTableModule = function(withSound = true) {
    if (withSound) playOrgWakeupSound();
    const sec = document.getElementById('tab-org-table');
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); }
  };

  window.openUserManagementModule = function() {
    window.stopOrgTeamAutoplay(true);
    ensureOrgEditModalInjected();
    ensureWakeupAudioEl();
    bindGlobalModuleActionAudio();
    window.closeOrgChartModule();
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const sec = document.getElementById('tab-org-table');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SYSMA002M1] System Manager > User Management & Access Control.';

    setSaveAccessDirty(false);
    playOrgWakeupSound();
    window.runOrgTableInquiry(false);
  };

  // =========================================================================
  // 7. USER MANAGEMENT TABLE ([SYSMA002M1])
  // =========================================================================
  window.runOrgTableInquiry = async function(notify = true, resetDirty = true) {
    if (notify) playOrgWakeupSound();
    if (resetDirty) setSaveAccessDirty(false);

    const tbody = document.getElementById('orgTblBody');
    const btn = document.getElementById('orgTblInquiryBtn');
    const totalColsCount = ORG_TBL_COLS.length + ACCESS_COLS.length + 1;
    if (btn) btn.disabled = true;

    if (tbody && orgTblRaw.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-10 text-center text-blue-600 font-bold">Memuat data Structure...</td></tr>`;
    }

    try {
      await fetchOrgStructureUsers(true);

      const accessWidth = ACCESS_COLS.reduce((sum, c) => sum + c.width, 0);
      const tbl = document.getElementById('orgTblGrid');
      if (tbl) tbl.style.width = `${40 + (ORG_TBL_COLS.length * 125) + accessWidth}px`;

      const thead = document.getElementById('orgTblHead');
      if (thead) {
        thead.innerHTML = `
          <tr>
            <th style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-300 px-2 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">No</th>
            ${ORG_TBL_COLS.map(c => `<th style="width:125px;min-width:125px;max-width:125px;" class="border-r border-slate-300 px-2.5 py-1.5 text-center truncate" title="${c.label}">${c.label}</th>`).join('')}
            ${ACCESS_COLS.map(c => `<th style="width:${c.width}px;min-width:${c.width}px;max-width:${c.width}px;" class="border-r border-slate-300 px-2 py-1.5 text-center bg-[#C7D8EA] truncate" title="${c.label}">${c.label}</th>`).join('')}
          </tr>
        `;
      }

      fillOrgFilterSelect('orgTblFilterAmo', orgTblRaw.map(u => readColVal(u, ['amo', 'Amo'])));
      fillOrgFilterSelect('orgTblFilterWh', orgTblRaw.map(u => readColVal(u, ['wh', 'Wh'])));

      const chSelect = document.getElementById('orgTblFilterChanel');
      if (chSelect) {
        const prevCh = chSelect.value || 'ALL';
        const chValues = [...new Set(['WS', 'RT', 'MO', ...orgTblRaw.map(u => readColVal(u, ['chanel', 'channel', 'ch', 'CH']).toUpperCase()).filter(Boolean)])];
        chSelect.innerHTML = `<option value="ALL">ALL</option>` + chValues.map(v => `<option value="${v}">${v}</option>`).join('');
        if (['ALL', ...chValues].includes(prevCh)) chSelect.value = prevCh;
      }

      const fieldRows = orgTblRaw.filter(isFieldStaffRow);
      fillOrgFilterSelect('orgTblFilterRegion', fieldRows.map(u => readColVal(u, ['region', 'Region'])));
      fillOrgFilterSelect('orgTblFilterLeader', orgTblRaw.map(u => readColVal(u, ['leader', 'Leader'])));
      fillOrgFilterSelect('orgTblFilterName', fieldRows.map(u => readColVal(u, ['name_sr', 'name', 'Name'])));
      fillOrgFilterSelect('orgTblFilterInOut', orgTblRaw.map(u => readColVal(u, ['in_out', 'IN-OUT', 'inOut'])));
      fillOrgFilterSelect('orgTblFilterUnit', ['VAN', 'MOTOR']);

      window.filterOrgTableRows(false);
      if (resetDirty) setSaveAccessDirty(false);

      if (notify && typeof showToast === 'function') {
        const src = orgTblRaw[0]?._sourceLabel || 'Structure';
        showToast(`Data ${src} diperbarui (${orgTblFiltered.length} baris).`, 'success');
      }
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-8 text-center text-rose-600 font-semibold">Gagal mengambil data: ${err.message}</td></tr>`;
      }
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  function getOrgTableSortRank(row) {
    const pos = readColVal(row, ['position', 'Position']).toUpperCase().replace(/\s+/g, ' ').trim();
    const wh  = readColVal(row, ['wh', 'Wh']).toUpperCase().replace(/\s+/g, ' ').trim();
    const amo = readColVal(row, ['amo', 'Amo']).toUpperCase().replace(/\s+/g, ' ').trim();

    if (pos === 'SR' || pos.startsWith('SR-') || pos.startsWith('SR ')) {
      let whRank = 9;
      if (wh.includes('BANJARMASIN')) whRank = 1;
      else if (wh.includes('BATULICIN')) whRank = 2;
      else if (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI')) whRank = 3;

      let posRank = 9;
      if (pos === 'SR-WS') posRank = 1;
      else if (pos === 'SR-RT') posRank = 2;
      else if (pos === 'SR-MO') posRank = 3;
      return (whRank * 10) + posRank;
    }

    if (pos === 'MD') return 50;
    if (pos === 'SPV-WS' && wh.includes('BANJARMASIN')) return 101;
    if (pos === 'SPV-RT' && wh.includes('BANJARMASIN')) return 102;
    if (pos === 'HOD' && wh.includes('BATULICIN')) return 103;
    if (pos === 'HOD' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 104;
    if (pos === 'SPV-RT' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 105;
    if (pos.startsWith('SPV')) return 106;
    if (pos === 'HOD') return 107;
    if (pos === 'AREA MANAGER' && amo.includes('BANJARMASIN')) return 108;
    if (pos === 'AREA MANAGER') return 109;
    if (pos === 'FMS') return 110;
    if (pos === 'CHIEF ADMIN') return 111;
    if (pos.startsWith('ADMIN')) return 112;
    return 199;
  }

  window.filterOrgTableRows = function(withSound = true) {
    if (withSound) playOrgWakeupSound();

    const fAmo = (document.getElementById('orgTblFilterAmo')?.value || 'ALL').toUpperCase();
    const fWh = (document.getElementById('orgTblFilterWh')?.value || 'ALL').toUpperCase();
    const fCh = (document.getElementById('orgTblFilterChanel')?.value || 'ALL').toUpperCase();
    const fReg = (document.getElementById('orgTblFilterRegion')?.value || 'ALL').toUpperCase();
    const fLeader = (document.getElementById('orgTblFilterLeader')?.value || 'ALL').toUpperCase();
    const fName = (document.getElementById('orgTblFilterName')?.value || 'ALL').toUpperCase();
    const fInOut = (document.getElementById('orgTblFilterInOut')?.value || 'ALL').toUpperCase();
    const fUnit = (document.getElementById('orgTblFilterUnit')?.value || 'ALL').toUpperCase();

    orgTblFiltered = orgTblRaw
      .filter(u => {
        if (fAmo !== 'ALL' && readColVal(u, ['amo', 'Amo']).toUpperCase() !== fAmo) return false;
        if (fWh !== 'ALL' && readColVal(u, ['wh', 'Wh']).toUpperCase() !== fWh) return false;
        if (fCh !== 'ALL' && readColVal(u, ['chanel', 'channel', 'ch', 'CH']).toUpperCase() !== fCh) return false;
        if (fReg !== 'ALL' && (!isFieldStaffRow(u) || readColVal(u, ['region', 'Region']).toUpperCase() !== fReg)) return false;
        if (fLeader !== 'ALL' && readColVal(u, ['leader', 'Leader']).toUpperCase() !== fLeader) return false;
        if (fName !== 'ALL' && (!isFieldStaffRow(u) || readColVal(u, ['name_sr', 'name', 'Name']).toUpperCase() !== fName)) return false;
        if (fInOut !== 'ALL' && readColVal(u, ['in_out', 'IN-OUT', 'inOut']).toUpperCase() !== fInOut) return false;
        if (fUnit !== 'ALL' && readColVal(u, ['unit', 'UNIT']).toUpperCase() !== fUnit) return false;
        return true;
      })
      .sort((a, b) => {
        const rankDiff = getOrgTableSortRank(a) - getOrgTableSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        const regDiff = readColVal(a, ['region', 'Region']).toUpperCase().localeCompare(readColVal(b, ['region', 'Region']).toUpperCase());
        if (regDiff !== 0) return regDiff;
        return readColVal(a, ['name_sr', 'name', 'Name']).toUpperCase().localeCompare(readColVal(b, ['name_sr', 'name', 'Name']).toUpperCase());
      });

    const lbl = document.getElementById('orgTblShowingLabel');
    const src = orgTblRaw[0]?._sourceLabel || '';
    if (lbl) {
      lbl.textContent = `(${orgTblFiltered.length} / ${orgTblRaw.length} rows loaded${src ? ' • ' + src : ''})`;
    }

    const tbody = document.getElementById('orgTblBody');
    if (!tbody) return;
    const totalColsCount = ORG_TBL_COLS.length + ACCESS_COLS.length + 1;

    if (orgTblFiltered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-8 text-center text-slate-400">Tidak ada data struktur organisasi yang cocok dengan filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = orgTblFiltered.map((row, idx) => {
      const cells = ORG_TBL_COLS.map((col, cIdx) => {
        const val = readColVal(row, col.keys);
        const bgClass = cIdx < 3 ? 'bg-[#E6F4EA] font-semibold text-slate-800' : '';
        const isLink = col.label === 'Profile' && /^https?:\/\//i.test(val);
        const content = isLink ? `<a href="${val}" target="_blank" onclick="event.stopPropagation(); playOrgWakeupSound();" class="text-blue-600 underline font-semibold">Lihat Foto</a>` : (val || '-');
        return `<td style="width:125px;min-width:125px;max-width:125px;" class="border-r border-slate-200 px-2.5 py-1 truncate ${bgClass}" title="${val || '-'}">${content}</td>`;
      }).join('');

      const nikKey = readColVal(row, ['nik', 'Nik']).replace(/'/g, "\\'");
      const p = row._perms || getDefaultPermsForPos(readColVal(row, ['position', 'Position']));
      const isAct = p.status === 'ACTIVE';
      const curScope = String(p.scope || getDefaultPermsForPos(readColVal(row, ['position', 'Position'])).scope).toUpperCase();
      const scopeDataOptions = ['ALL REGION', 'AMO SCOPE', 'WH SCOPE', 'TEAM REG', 'OWN REG'];

      const accessCells = `
        <td style="width:105px;min-width:105px;max-width:105px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-1.5 py-1 text-center">
          <select onchange="toggleOrgAccessPerm('${nikKey}','scope',this.value)" class="w-full px-1 py-0.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-800 text-[9.5px] font-bold cursor-pointer">
            ${scopeDataOptions.map(opt => `<option value="${opt}" ${curScope === opt ? 'selected' : ''}>${opt}</option>`).join('')}
          </select>
        </td>
        <td style="width:72px;min-width:72px;max-width:72px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.map ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','map',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:82px;min-width:82px;max-width:82px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.cust ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','cust',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:88px;min-width:88px;max-width:88px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.prog ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','prog',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:75px;min-width:75px;max-width:75px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.cctv ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','cctv',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:80px;min-width:80px;max-width:80px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.sysMgr ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','sysMgr',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:108px;min-width:108px;max-width:108px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-1.5 py-1 text-center">
          <select onchange="toggleOrgAccessPerm('${nikKey}','status',this.value)" class="px-1.5 py-0.5 rounded-xs border text-[9.5px] font-extrabold cursor-pointer ${isAct ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-rose-50 border-rose-300 text-rose-700'}">
            <option value="ACTIVE" ${isAct ? 'selected' : ''}>ACTIVE</option>
            <option value="SUSPENDED" ${!isAct ? 'selected' : ''}>SUSPENDED</option>
          </select>
        </td>
      `;

      return `
        <tr ondblclick="openOrgEditModal('${nikKey}')" title="Klik dua kali untuk mengedit data user" class="hover:bg-[#EBF4FF] cursor-pointer select-none">
          <td style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-200 px-2 py-1 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600">${idx + 1}</td>
          ${cells}
          ${accessCells}
        </tr>
      `;
    }).join('');
  };

  window.exportOrgTableExcel = async function() {
    playOrgWakeupSound();
    if (!orgTblFiltered.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-download.', 'warning');
      return;
    }
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    const sheetData = [
      ['No', ...ORG_TBL_COLS.map(c => c.label), 'Scope Data', 'Live Map', 'Cust Inquiry', 'Program View', 'Live CCTV', 'System Mgr', 'Account Status'],
      ...orgTblFiltered.map((row, i) => {
        const p = row._perms || getDefaultPermsForPos(readColVal(row, ['position', 'Position']));
        return [
          i + 1, ...ORG_TBL_COLS.map(c => readColVal(row, c.keys)),
          p.scope, p.map ? 'YES' : 'NO', p.cust ? 'YES' : 'NO', p.prog ? 'YES' : 'NO', p.cctv ? 'YES' : 'NO', p.sysMgr ? 'YES' : 'NO', p.status
        ];
      })
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Organization_Structure');
    XLSX.writeFile(wb, `Organization_Structure_${new Date().toISOString().slice(0, 10)}.xlsx`);
    if (typeof showToast === 'function') showToast(`File Excel (${orgTblFiltered.length} rows) berhasil di-download!`, 'success');
  };

  window.openOrgAddModal = function() {
    if (!canCurrentUserEditOrg()) return;
    window.stopOrgTeamAutoplay(true);
    playOrgWakeupSound();
    ensureOrgEditModalInjected();
    document.getElementById('orgEditForm')?.reset();
    document.getElementById('editOrgOriginalNik').value = '';
    const titleEl = document.getElementById('orgEditModalTitle');
    if (titleEl) titleEl.textContent = '➕ Tambah User Baru Organization Structure';
    document.getElementById('orgEditModal').classList.remove('hidden');
  };

  window.openOrgEditModal = function(nik) {
    if (!canCurrentUserEditOrg()) return;
    window.stopOrgTeamAutoplay(true);
    playOrgWakeupSound();
    ensureOrgEditModalInjected();
    const row = orgTblRaw.find(u => readColVal(u, ['nik', 'Nik']) === String(nik));
    if (!row) return;

    const titleEl = document.getElementById('orgEditModalTitle');
    if (titleEl) titleEl.textContent = '✏️ Edit Data Organization Structure';

    document.getElementById('editOrgOriginalNik').value = readColVal(row, ['nik', 'Nik']);
    document.getElementById('editOrgNik').value = readColVal(row, ['nik', 'Nik']);
    document.getElementById('editOrgNameSr').value = readColVal(row, ['name_sr', 'name', 'Name']);
    document.getElementById('editOrgAmo').value = readColVal(row, ['amo', 'Amo']);
    document.getElementById('editOrgWh').value = readColVal(row, ['wh', 'Wh']);
    document.getElementById('editOrgChanel').value = readColVal(row, ['chanel', 'channel', 'ch', 'CH']).toUpperCase();
    document.getElementById('editOrgPosition').value = readColVal(row, ['position', 'Position']);
    document.getElementById('editOrgRegion').value = readColVal(row, ['region', 'Region']);
    document.getElementById('editOrgUnit').value = readColVal(row, ['unit', 'UNIT']).toUpperCase();
    document.getElementById('editOrgNikLeader').value = readColVal(row, ['nik_leader', 'Nik Leader', 'nikLeader']);
    document.getElementById('editOrgLeader').value = readColVal(row, ['leader', 'Leader']);
    document.getElementById('editOrgNikDriver').value = readColVal(row, ['nik_driver', 'Nik Driver', 'nikDriver']);
    document.getElementById('editOrgDriver').value = readColVal(row, ['driver', 'Driver']);
    document.getElementById('editOrgInOut').value = readColVal(row, ['in_out', 'IN-OUT', 'inOut']).toUpperCase() || '';
    document.getElementById('editOrgWhatsapp').value = readColVal(row, ['sr_whatsapp', 'whatsapp', 'Whatsapp']);

    document.getElementById('orgEditModal').classList.remove('hidden');
  };

  window.closeOrgEditModal = function() {
    playOrgWakeupSound();
    document.getElementById('orgEditModal')?.classList.add('hidden');
  };

  window.saveOrgRowEdit = async function(e) {
    e.preventDefault();
    if (!canCurrentUserEditOrg()) return;
    playOrgWakeupSound();
    const btn = document.getElementById('saveOrgEditBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

    const payload = {
      originalNik: document.getElementById('editOrgOriginalNik').value.trim(),
      nik: document.getElementById('editOrgNik').value.trim(),
      name_sr: document.getElementById('editOrgNameSr').value.trim(),
      amo: document.getElementById('editOrgAmo').value.trim(),
      wh: document.getElementById('editOrgWh').value.trim(),
      chanel: document.getElementById('editOrgChanel').value.trim(),
      position: document.getElementById('editOrgPosition').value.trim(),
      region: document.getElementById('editOrgRegion').value.trim(),
      unit: document.getElementById('editOrgUnit').value.trim(),
      nik_leader: document.getElementById('editOrgNikLeader').value.trim(),
      leader: document.getElementById('editOrgLeader').value.trim(),
      nik_driver: document.getElementById('editOrgNikDriver').value.trim(),
      driver: document.getElementById('editOrgDriver').value.trim(),
      in_out: document.getElementById('editOrgInOut').value.trim(),
      sr_whatsapp: document.getElementById('editOrgWhatsapp').value.trim()
    };

    const isNewUser = !payload.originalNik;
    const d1Endpoint = isNewUser ? 'https://ktng.asia/api/org-structure/add' : 'https://ktng.asia/api/org-structure/update';
    const gsAction = isNewUser ? 'addOrgRow' : 'updateOrgRow';

    try {
      if (typeof callAppsScript === 'function') {
        await callAppsScript({ action: gsAction, data: JSON.stringify(payload) }).catch(() => {});
      }

      await fetch(d1Endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});

      window.closeOrgEditModal();
      await window.runOrgTableInquiry(false, false);

      if (isNewUser) {
        setSaveAccessDirty(true);
      } else {
        setSaveAccessDirty(hasUnsavedAccessChanges);
      }

      if (document.getElementById('tab-org-chart')?.classList.contains('flex')) {
        await window.loadAndRenderOrgChart(true);
      }
      if (typeof showToast === 'function') {
        showToast(isNewUser ? 'User baru ditambahkan!' : 'Data diperbarui!', 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan'; }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bindGlobalModuleActionAudio();
      setSaveAccessDirty(false);
    });
  } else {
    bindGlobalModuleActionAudio();
    setSaveAccessDirty(false);
  }
})();
