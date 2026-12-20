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
  const IDLE_RESUME_MS = 30000;

  let orgTblRaw = [];
  let orgTblFiltered = [];
  let manualZoomMultiplier = 1;
  let currentSlideIdx = 0;
  let slideDirection = 'next';
  let presentationDeck = [];
  let autoplayDelayTimer = null;
  let autoplaySlideTimer = null;
  let idleResumeTimer = null;
  let autoplayStoppedByUser = false;
  let autoplayManuallyPaused = false;

  let hasUnsavedAccessChanges = false;
  let lastWakeupPlayTs = 0;
  let orgAudioCtx = null;
  let orgWakeupMissing = false;

  let corpBgmCtx = null;
  let corpBgmMasterGain = null;
  let corpBgmStepTimer = null;
  let corpBgmStepIdx = 0;
  let isCorpBgmPlaying = false;

  let bgPointerRaf = null;
  let bgTargetX = 0;
  let bgTargetY = 0;
  let bgCurrentX = 0;
  let bgCurrentY = 0;
  let bgSpotX = 50;
  let bgSpotY = 35;

  const ORG_TBL_COLS = [
    { label: 'Amo', keys: ['amo', 'Amo', 'A'], width: 78, freeze: true },
    { label: 'Wh', keys: ['wh', 'Wh', 'B'], width: 98, freeze: true },
    { label: 'Chanel', keys: ['ch', 'CH', 'chanel', 'channel', 'M'], width: 48, freeze: true },
    { label: 'Nik Leader', keys: ['nik_leader', 'Nik Leader', 'nikLeader', 'G'], width: 72, freeze: true },
    { label: 'Leader', keys: ['leader', 'Leader', 'H'], width: 112, freeze: true },
    { label: 'Region', keys: ['region', 'Region', 'D'], width: 58, freeze: true, freezeEnd: true },
    { label: 'Nik Sr', keys: ['nik', 'Nik', 'E'], width: 72 },
    { label: 'Name Sr', keys: ['name', 'Name', 'name_sr', 'F'], width: 132 },
    { label: 'Position', keys: ['position', 'Position', 'C'], width: 92 },
    { label: 'Nik Driver', keys: ['nik_driver', 'Nik Driver', 'nikDriver', 'I'], width: 72 },
    { label: 'Driver', keys: ['driver', 'Driver', 'J'], width: 110 },
    { label: 'In-Out', keys: ['in_out', 'IN-OUT', 'inOut', 'K'], width: 56 },
    { label: 'Unit', keys: ['unit', 'UNIT', 'L'], width: 56 },
    { label: 'Sr Whatsapp', keys: ['whatsapp', 'Whatsapp', 'sr_whatsapp', 'O'], width: 98 },
    { label: 'Login Date', keys: ['login_date', 'Login Date', 'loginDate', 'W'], width: 88 },
    { label: 'Device Registration', keys: ['device_registration', 'Device Registration', 'deviceRegistration', 'X'], width: 118 },
    { label: 'Login Location', keys: ['login_location', 'Login Location', 'loginLocation', 'Y'], width: 118 },
    { label: 'Profile', keys: ['profile_url', 'Profile', 'profileUrl', 'N'], width: 72 },
    { label: 'Face_Descriptor', keys: ['face_descriptor', 'Face_Descriptor', 'Face Descriptor', 'faceDescriptor'], width: 145 }
  ];

  // Hitung offset `left` tiap kolom yang di-freeze (No = 32px)
  let __freezeLeftCursor = 32;
  ORG_TBL_COLS.forEach(col => {
    if (col.freeze) {
      col.left = __freezeLeftCursor;
      __freezeLeftCursor += col.width;
    }
  });

  // Auto-width kolom Region sesuai teks terpanjang + hitung ulang offset freeze
  function recalcRegionWidthAndFreezeOffsets(rows) {
    const regionCol = ORG_TBL_COLS.find(c => c.label === 'Region');
    if (regionCol && Array.isArray(rows) && rows.length > 0) {
      let maxLen = 'Region'.length;
      rows.forEach(r => {
        const val = readColVal(r, regionCol.keys);
        if (val && val.length > maxLen) maxLen = val.length;
      });
      // ~6.2px per karakter + 14px padding (min 58px, max 220px)
      regionCol.width = Math.min(220, Math.max(58, Math.ceil(maxLen * 6.2) + 14));
    }

    let cursor = 32; // Lebar kolom "No" = 32px
    ORG_TBL_COLS.forEach(col => {
      if (col.freeze) {
        col.left = cursor;
        cursor += col.width;
      }
    });
  }

  // =========================================================================
  // AUTO-DISCOVERY KOLOM HAK AKSES DARI SIDEBAR MENU (TANPA HARDCODE)
  // =========================================================================
  const LEGACY_LEAF_TO_PERM = {
    'utama':       { key: 'map',    label: 'Live Map',     width: 78 },
    'database':    { key: 'cust',   label: 'Cust Inquiry', width: 88 },
    'salesdetail': { key: 'prog',   label: 'Program View', width: 92 },
    'cctv-bardi':  { key: 'cctv',   label: 'Live CCTV',    width: 78 },
    'org-table':   { key: 'sysMgr', label: 'System Mgr',   width: 84 },
    'user-mgmt':   { key: 'sysMgr', label: 'System Mgr',   width: 84 }
  };

  function getDynamicMenuAccessCols() {
    const dynamicCols = [];
    const seenKeys = new Set();

    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const leafKey = String(btn.getAttribute('data-sidebar-leaf') || '').trim();
      // system-arch dikunci khusus NIK 20210005, profile tetap terbuka untuk logout
      if (!leafKey || leafKey === 'system-arch' || leafKey === 'profile') return;

      const legacy = LEGACY_LEAF_TO_PERM[leafKey];
      const permKey = legacy ? legacy.key : `menu_${leafKey.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      if (seenKeys.has(permKey)) return;
      seenKeys.add(permKey);

      const textSpan = btn.querySelector('span:last-child');
      const rawLabel = ((textSpan && textSpan.dataset.origLabel) || btn.textContent || leafKey)
        .replace(/[≡📹🎮◈]/g, '')
        .trim();

      const label = legacy ? legacy.label : rawLabel;
      const width = legacy ? legacy.width : Math.min(132, Math.max(82, (label.length * 7) + 22));

      dynamicCols.push({
        type: 'perm',
        key: permKey,
        leafKey,
        label,
        width
      });
    });

    // Fallback jika sidebar belum sempat ter-mount
    if (dynamicCols.length === 0) {
      return [
        { type: 'scope', key: 'scope', label: 'Scope Data', width: 105 },
        { type: 'perm', key: 'map', leafKey: 'utama', label: 'Live Map', width: 78 },
        { type: 'perm', key: 'cust', leafKey: 'database', label: 'Cust Inquiry', width: 88 },
        { type: 'perm', key: 'prog', leafKey: 'salesdetail', label: 'Program View', width: 92 },
        { type: 'perm', key: 'cctv', leafKey: 'cctv-bardi', label: 'Live CCTV', width: 78 },
        { type: 'perm', key: 'sysMgr', leafKey: 'org-table', label: 'System Mgr', width: 84 },
        { type: 'status', key: 'status', label: 'Account Status', width: 108 }
      ];
    }

    return [
      { type: 'scope', key: 'scope', label: 'Scope Data', width: 105 },
      ...dynamicCols,
      { type: 'status', key: 'status', label: 'Account Status', width: 108 }
    ];
  }

  function getDefaultPermValueForKey(permKey, pos) {
    const p = String(pos || '').toUpperCase().trim();
    const isTop = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(p);
    const isLeader = isTop || p === 'HOD' || p.startsWith('SPV');
    if (permKey === 'sysMgr') return isTop;
    if (permKey === 'cctv' || permKey === 'menu_workforcesim') return isLeader;
    return true;
  }

  function getDefaultPermsForPos(pos) {
    const p = String(pos || '').toUpperCase().trim();
    const isTop = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(p);
    const isLeader = isTop || p === 'HOD' || p.startsWith('SPV');
    const perms = {
      scope: isTop ? 'ALL REGION' : (p === 'HOD' ? 'WH SCOPE' : (isLeader ? 'TEAM REG' : 'OWN REG')),
      map: true, cust: true, prog: true,
      cctv: isLeader, sysMgr: isTop, status: 'ACTIVE'
    };
    getDynamicMenuAccessCols().forEach(col => {
      if (col.type === 'perm' && perms[col.key] === undefined) {
        perms[col.key] = getDefaultPermValueForKey(col.key, p);
      }
    });
    return perms;
  }

  window.applyCurrentUserAccessControls = function (userArg) {
    let userObj = userArg || ((typeof state !== 'undefined' && state.currentUser) ? state.currentUser : null);
    if (!userObj) {
      try { userObj = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) {}
    }
    const nik = String(userObj?.nik || '').trim();
    if (!nik) return true;

    const saved = loadSavedPerms();
    const userPerms = saved[nik];
    if (!userPerms) return true;

    document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]').forEach(btn => {
      const leafKey = String(btn.getAttribute('data-sidebar-leaf') || '').trim();
      if (!leafKey || leafKey === 'system-arch' || leafKey === 'profile') return;
      const legacy = LEGACY_LEAF_TO_PERM[leafKey];
      const permKey = legacy ? legacy.key : `menu_${leafKey.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      if (userPerms[permKey] === false) {
        const li = btn.closest('li') || btn;
        li.classList.add('hidden');
      }
    });

    return true;
  };

  // =========================================================================
  // 0. SINKRONISASI TEMA DARK / LIGHT OTOMATIS (ORG CHART & USER MGMT TABLE)
  // =========================================================================
  function isAppDarkThemeActive() {
    try {
      const saved = String(localStorage.getItem('qmaps_theme_mode') || '').toLowerCase();
      if (saved === 'dark') return true;
      const htmlEl = document.documentElement;
      const bodyEl = document.body;
      const shellEl = document.getElementById('appShell');
      if (
        htmlEl?.classList.contains('dark') ||
        htmlEl?.classList.contains('dark-mode') ||
        htmlEl?.dataset?.theme === 'dark' ||
        bodyEl?.classList.contains('dark') ||
        bodyEl?.classList.contains('dark-mode') ||
        bodyEl?.dataset?.theme === 'dark' ||
        shellEl?.classList.contains('dark') ||
        shellEl?.classList.contains('dark-mode') ||
        shellEl?.dataset?.theme === 'dark'
      ) {
        return true;
      }
      const themeLbl = document.getElementById('quickThemeLabel');
      if (themeLbl && /dark/i.test(themeLbl.textContent || '')) return true;
    } catch (_) {}
    return false;
  }

  function syncOrgChartThemeMode() {
    const modeStr = isAppDarkThemeActive() ? 'dark' : 'light';
    const rootShell = document.getElementById('qorgGlassShellRoot');
    const orgTab = document.getElementById('tab-org-chart');
    const orgTblTab = document.getElementById('tab-org-table');
    const orgModal = document.getElementById('orgEditModal');
    if (rootShell) rootShell.setAttribute('data-qorg-theme', modeStr);
    if (orgTab) orgTab.setAttribute('data-qorg-theme', modeStr);
    if (orgTblTab) orgTblTab.setAttribute('data-qorg-theme', modeStr);
    if (orgModal) orgModal.setAttribute('data-qorg-theme', modeStr);
    setSaveAccessDirty(hasUnsavedAccessChanges);
  }

  function bindOrgThemeSyncWatcher() {
    if (window.__QMAPS_ORG_THEME_WATCHER__) return;
    window.__QMAPS_ORG_THEME_WATCHER__ = true;

    const obs = new MutationObserver(() => syncOrgChartThemeMode());
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    if (document.body) {
      obs.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    }

    document.addEventListener('click', (e) => {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('#quickThemeSwitchBtn')) {
        setTimeout(syncOrgChartThemeMode, 30);
      }
    }, true);

    window.addEventListener('storage', (e) => {
      if (e.key === 'qmaps_theme_mode') syncOrgChartThemeMode();
    });
  }

  // =========================================================================
  // 0A. LUXURY CORPORATE AMBIENT BACKSOUND ENGINE
  // =========================================================================
  function startLuxuryCorporateBacksound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      if (!corpBgmCtx || corpBgmCtx.state === 'closed') {
        corpBgmCtx = new AudioCtx();
      }
      if (corpBgmCtx.state === 'suspended') {
        corpBgmCtx.resume().catch(() => {});
      }

      if (isCorpBgmPlaying) return;
      isCorpBgmPlaying = true;

      corpBgmMasterGain = corpBgmCtx.createGain();
      corpBgmMasterGain.gain.setValueAtTime(0.0001, corpBgmCtx.currentTime);
      corpBgmMasterGain.gain.exponentialRampToValueAtTime(0.175, corpBgmCtx.currentTime + 1.2);
      corpBgmMasterGain.connect(corpBgmCtx.destination);

      const chords = [
        { pad: [130.81, 196.00, 246.94, 293.66, 329.63], arp: [523.25, 659.25, 783.99, 987.77] },
        { pad: [110.00, 164.81, 220.00, 261.63, 329.63], arp: [493.88, 659.25, 783.99, 987.77] },
        { pad: [174.61, 220.00, 261.63, 329.63, 392.00], arp: [523.25, 659.25, 783.99, 1046.50] },
        { pad: [196.00, 246.94, 293.66, 329.63, 440.00], arp: [587.33, 659.25, 880.00, 1174.66] }
      ];

      const playLuxuryBar = () => {
        if (!isCorpBgmPlaying || !corpBgmCtx || !corpBgmMasterGain) return;
        if (corpBgmCtx.state === 'suspended') {
          corpBgmCtx.resume().catch(() => {});
        }

        const now = corpBgmCtx.currentTime;
        const barDur = 3.6;
        const entry = chords[corpBgmStepIdx % chords.length];
        corpBgmStepIdx++;

        const filter = corpBgmCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1080, now);
        filter.Q.setValueAtTime(0.75, now);
        filter.connect(corpBgmMasterGain);

        entry.pad.forEach((freq, i) => {
          const osc = corpBgmCtx.createOscillator();
          const g = corpBgmCtx.createGain();
          osc.type = i === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          osc.detune.setValueAtTime((i % 2 === 0 ? 1 : -1) * 3.5, now);

          const peak = i === 0 ? 0.30 : 0.145;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(peak, now + 0.8);
          g.gain.setValueAtTime(peak * 0.92, now + barDur - 0.85);
          g.gain.exponentialRampToValueAtTime(0.0001, now + barDur + 0.25);

          osc.connect(g);
          g.connect(filter);
          osc.start(now);
          osc.stop(now + barDur + 0.3);
        });

        entry.arp.forEach((freq, idx) => {
          const t0 = now + 0.25 + idx * 0.78;
          const osc = corpBgmCtx.createOscillator();
          const g = corpBgmCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);

          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.11, t0 + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);

          osc.connect(g);
          g.connect(corpBgmMasterGain);
          osc.start(t0);
          osc.stop(t0 + 1.4);
        });
      };

      playLuxuryBar();
      corpBgmStepTimer = setInterval(playLuxuryBar, 3600);
    } catch (_) {}
  }

  function stopLuxuryCorporateBacksound() {
    isCorpBgmPlaying = false;
    if (corpBgmStepTimer) {
      clearInterval(corpBgmStepTimer);
      corpBgmStepTimer = null;
    }
    if (corpBgmCtx && corpBgmMasterGain) {
      try {
        const now = corpBgmCtx.currentTime;
        corpBgmMasterGain.gain.cancelScheduledValues(now);
        corpBgmMasterGain.gain.setValueAtTime(Math.max(0.0001, corpBgmMasterGain.gain.value), now);
        corpBgmMasterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      } catch (_) {}
    }
  }

  // =========================================================================
  // 0B. AUDIO ENGINE: WAKEUP.MP3
  // =========================================================================
  function ensureWakeupAudioEl() {
    let el = document.getElementById('srWakeupSfx');
    if (!el) {
      el = document.createElement('audio');
      el.id = 'srWakeupSfx';
      el.preload = 'none';
      el.src = 'wakeup.mp3';
      el.addEventListener('error', () => {
        orgWakeupMissing = true;
      }, { once: true });
      document.body.appendChild(el);
    }
    return el;
  }

  function playWakeupSynthFallback() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!orgAudioCtx || orgAudioCtx.state === 'closed') {
        orgAudioCtx = new AudioCtx();
      }
      if (orgAudioCtx.state === 'suspended') {
        orgAudioCtx.resume().catch(() => {});
      }
      const now = orgAudioCtx.currentTime;
      const notes = [
        { freq: 523.25, start: 0.00, dur: 0.18, peak: 0.11 },
        { freq: 659.25, start: 0.05, dur: 0.20, peak: 0.12 },
        { freq: 783.99, start: 0.10, dur: 0.22, peak: 0.13 },
        { freq: 1046.50, start: 0.15, dur: 0.32, peak: 0.15 }
      ];
      notes.forEach(n => {
        const osc = orgAudioCtx.createOscillator();
        const gain = orgAudioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(orgAudioCtx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    } catch (_) {}
  }

  function playOrgWakeupSound(force = false) {
    if (typeof window.playPortalWakeupSound === 'function') {
      window.playPortalWakeupSound(force);
      return;
    }

    const now = Date.now();
    if (!force && now - lastWakeupPlayTs < 110) return;
    lastWakeupPlayTs = now;

    if (orgWakeupMissing) {
      playWakeupSynthFallback();
      return;
    }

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
  // 0C. PENGATUR WARNA TOMBOL SAVE ACCESS (LIGHT & DARK ADAPTIVE)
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
    const isDark = isAppDarkThemeActive();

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

      if (isSaving || !hasUnsavedAccessChanges) {
        btn.disabled = true;
        btn.classList.remove(...activeClasses);
        btn.classList.add(...grayClasses);
        if (isDark) {
          btn.style.backgroundColor = '#1E293B';
          btn.style.borderColor = '#334155';
          btn.style.color = '#64748B';
        } else {
          btn.style.backgroundColor = '#CBD5E1';
          btn.style.borderColor = '#CBD5E1';
          btn.style.color = '#64748B';
        }
        btn.style.cursor = 'not-allowed';
        btn.title = isSaving ? 'Menyimpan...' : 'Belum ada penambahan atau perubahan data';
        return;
      }

      btn.disabled = false;
      btn.classList.remove(...grayClasses);
      btn.classList.add('bg-[#2B547E]', 'hover:bg-[#1E3A5F]', 'border-[#2B547E]', 'text-white', 'cursor-pointer', 'shadow-xs');
      btn.style.backgroundColor = '';
      btn.style.borderColor = '';
      btn.style.color = '';
      btn.style.cursor = 'pointer';
      btn.title = 'Simpan perubahan hak akses';
    });
  }

  window.setSaveAccessDirty = setSaveAccessDirty;

  // =========================================================================
  // 1. CSS GPU-ACCELERATED + DARK/LIGHT ADAPTIVE (ORG CHART & USER MGMT TABLE)
  // =========================================================================
  function ensureOrgChartStyles() {
    if (document.getElementById('qmapsOrgTreeStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsOrgTreeStyles';
    st.textContent = `
      @keyframes qorgFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes qorgPanelGlideRight {
        0%, 100% { transform: translate3d(-3.5%, 0, 0); }
        50% { transform: translate3d(3.5%, 0, 0); }
      }
      @keyframes qorgPanelGlideLeft {
        0%, 100% { transform: translate3d(3.5%, 0, 0); }
        50% { transform: translate3d(-3.5%, 0, 0); }
      }
      @keyframes qorgLeaderHighlightPulse {
        0%, 100% { box-shadow: 0 2px 8px rgba(2, 132, 199, 0.28), 0 0 0 1.2px rgba(250, 204, 21, 0.65); }
        50% { box-shadow: 0 3px 12px rgba(14, 165, 233, 0.48), 0 0 0 1.8px rgba(250, 204, 21, 0.95); }
      }

      /* Variabel Tema Default (LIGHT) */
      .qorg-glass-shell {
        --qorg-bg-grad: linear-gradient(180deg, #E2E8F0 0%, #F8FAFC 35%, #F1F5F9 70%, #CBD5E1 100%);
        --qorg-rib-1a: #E2E8F0;
        --qorg-rib-1b: #FFFFFF;
        --qorg-rib-1c: #F8FAFC;
        --qorg-rib-1d: #CBD5E1;
        --qorg-rib-2a: #CBD5E1;
        --qorg-rib-2b: #F1F5F9;
        --qorg-rib-2c: #FFFFFF;
        --qorg-rib-2d: #E2E8F0;
        --qorg-spot-color: rgba(56, 189, 248, 0.20);
        --qorg-summary-bg: rgba(255, 255, 255, 0.95);
        --qorg-summary-border: rgba(203, 213, 225, 0.85);
        --qorg-pill-bg: #FFFFFF;
        --qorg-pill-border: #E2E8F0;
        --qorg-pill-label: #475569;
        --qorg-pill-text: #1E293B;
        --qorg-card-bg: rgba(255, 255, 255, 0.92);
        --qorg-card-hover-bg: #FFFFFF;
        --qorg-card-border: rgba(255, 255, 255, 0.98);
        --qorg-hero-mgr-bg: linear-gradient(135deg, #FFFFFF 0%, #E0F2FE 100%);
        --qorg-hero-ldr-bg: linear-gradient(135deg, #FFFFFF 0%, #E0F2FE 100%);
        --qorg-grid-box-bg: rgba(255, 255, 255, 0.72);
        --qorg-members-box-bg: rgba(255, 255, 255, 0.78);
        --qorg-member-row-bg: #FFFFFF;
        --qorg-member-row-border: #E2E8F0;
        --qorg-drv-card-bg: #F0F9FF;
        --qorg-pair-wrap-bg: rgba(255, 255, 255, 0.65);
        --qorg-text-primary: #0F172A;
        --qorg-text-secondary: #475569;
        --qorg-text-accent: #0369A1;
        --qorg-text-drv: #0D9488;
        --qorg-arrow-bg: rgba(255, 255, 255, 0.92);
        --qorg-arrow-text: #1E3A5F;

        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        background: var(--qorg-bg-grad);
      }

      /* Variabel Tema DARK */
      .qorg-glass-shell[data-qorg-theme="dark"],
      html.dark .qorg-glass-shell,
      body.dark .qorg-glass-shell,
      .dark .qorg-glass-shell {
        --qorg-bg-grad: linear-gradient(180deg, #020617 0%, #091326 38%, #0F172A 72%, #020617 100%);
        --qorg-rib-1a: #0B162C;
        --qorg-rib-1b: #1E293B;
        --qorg-rib-1c: #16233B;
        --qorg-rib-1d: #091122;
        --qorg-rib-2a: #091224;
        --qorg-rib-2b: #17253E;
        --qorg-rib-2c: #233554;
        --qorg-rib-2d: #0D1930;
        --qorg-spot-color: rgba(56, 189, 248, 0.24);
        --qorg-summary-bg: rgba(15, 23, 42, 0.95);
        --qorg-summary-border: rgba(56, 189, 248, 0.28);
        --qorg-pill-bg: #1E293B;
        --qorg-pill-border: rgba(148, 163, 184, 0.28);
        --qorg-pill-label: #CBD5E1;
        --qorg-pill-text: #F8FAFC;
        --qorg-card-bg: rgba(15, 23, 42, 0.90);
        --qorg-card-hover-bg: #1E293B;
        --qorg-card-border: rgba(56, 189, 248, 0.34);
        --qorg-hero-mgr-bg: linear-gradient(135deg, #0F172A 0%, #0C4A6E 100%);
        --qorg-hero-ldr-bg: linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%);
        --qorg-grid-box-bg: rgba(15, 23, 42, 0.72);
        --qorg-members-box-bg: rgba(15, 23, 42, 0.80);
        --qorg-member-row-bg: #1E293B;
        --qorg-member-row-border: rgba(56, 189, 248, 0.25);
        --qorg-drv-card-bg: #0D2A38;
        --qorg-pair-wrap-bg: rgba(15, 23, 42, 0.68);
        --qorg-text-primary: #F8FAFC;
        --qorg-text-secondary: #CBD5E1;
        --qorg-text-accent: #38BDF8;
        --qorg-text-drv: #2DD4BF;
        --qorg-arrow-bg: rgba(15, 23, 42, 0.92);
        --qorg-arrow-text: #7DD3FC;
      }

      /* Dark Mode untuk Header Tab Org Chart */
      #tab-org-chart[data-qorg-theme="dark"],
      html.dark #tab-org-chart,
      body.dark #tab-org-chart {
        background-color: #020617 !important;
      }
      #tab-org-chart[data-qorg-theme="dark"] > div > div:first-child,
      html.dark #tab-org-chart > div > div:first-child {
        background-color: #0F172A !important;
        border-color: #1E293B !important;
        color: #7DD3FC !important;
      }
      #tab-org-chart[data-qorg-theme="dark"] > div > div:first-child span,
      html.dark #tab-org-chart > div > div:first-child span {
        color: #7DD3FC !important;
      }

      /* =====================================================================
         DARK MODE ADAPTIVE UNTUK USER MANAGEMENT TABLE (#tab-org-table)
         ===================================================================== */
      #tab-org-table[data-qorg-theme="dark"],
      html.dark #tab-org-table,
      body.dark #tab-org-table {
        background-color: #020617 !important;
        color: #E2E8F0 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] > div:first-child,
      html.dark #tab-org-table > div:first-child {
        background-color: #0F172A !important;
        border-color: #1E293B !important;
      }
      #tab-org-table[data-qorg-theme="dark"] > div:nth-child(2),
      html.dark #tab-org-table > div:nth-child(2) {
        background-color: #0B1324 !important;
        border-color: #1E293B !important;
        color: #CBD5E1 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] > div:nth-child(2) label,
      html.dark #tab-org-table > div:nth-child(2) label {
        color: #CBD5E1 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] > div:nth-child(2) select,
      html.dark #tab-org-table > div:nth-child(2) select {
        background-color: #0F172A !important;
        border-color: #334155 !important;
        color: #F8FAFC !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblShowingLabel,
      html.dark #tab-org-table #orgTblShowingLabel {
        color: #94A3B8 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] > div:last-child,
      html.dark #tab-org-table > div:last-child {
        background-color: #09111F !important;
        border-color: #1E293B !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead,
      html.dark #tab-org-table #orgTblHead {
        background-color: #0F172A !important;
        color: #7DD3FC !important;
        border-bottom-color: #334155 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th,
      html.dark #tab-org-table #orgTblHead th {
        background-color: #0F172A !important;
        color: #7DD3FC !important;
        border-color: #1E293B !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th:first-child,
      html.dark #tab-org-table #orgTblHead th:first-child {
        background-color: #1E293B !important;
        color: #F8FAFC !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th.qorg-access-th,
      html.dark #tab-org-table #orgTblHead th.qorg-access-th {
        background-color: #112240 !important;
        color: #38BDF8 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody,
      html.dark #tab-org-table #orgTblBody {
        background-color: #09111F !important;
        color: #E2E8F0 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr,
      html.dark #tab-org-table #orgTblBody tr {
        background-color: #09111F !important;
        border-color: #1E293B !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:nth-child(even),
      html.dark #tab-org-table #orgTblBody tr:nth-child(even) {
        background-color: #0D172A !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:hover,
      html.dark #tab-org-table #orgTblBody tr:hover {
        background-color: #172A46 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td,
      html.dark #tab-org-table #orgTblBody td {
        border-color: #1E293B !important;
        color: #E2E8F0 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td:first-child,
      html.dark #tab-org-table #orgTblBody td:first-child {
        background-color: #0F172A !important;
        color: #94A3B8 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td.qorg-col-highlight,
      html.dark #tab-org-table #orgTblBody td.qorg-col-highlight {
        background-color: rgba(16, 185, 129, 0.12) !important;
        color: #6EE7B7 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody select.qorg-scope-select,
      html.dark #tab-org-table #orgTblBody select.qorg-scope-select {
        background-color: #0C4A6E !important;
        border-color: #0284C7 !important;
        color: #E0F2FE !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody select.qorg-status-active,
      html.dark #tab-org-table #orgTblBody select.qorg-status-active {
        background-color: rgba(16, 185, 129, 0.18) !important;
        border-color: rgba(52, 211, 153, 0.45) !important;
        color: #6EE7B7 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody select.qorg-status-suspended,
      html.dark #tab-org-table #orgTblBody select.qorg-status-suspended {
        background-color: rgba(244, 63, 94, 0.20) !important;
        border-color: rgba(251, 113, 133, 0.45) !important;
        color: #FDA4AF !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody a,
      html.dark #tab-org-table #orgTblBody a {
        color: #38BDF8 !important;
      }

      /* Dark Mode Modal Edit / Add User (#orgEditModal) */
      #orgEditModal[data-qorg-theme="dark"] > div,
      html.dark #orgEditModal > div {
        background-color: #0F172A !important;
        border-color: #334155 !important;
      }
      #orgEditModal[data-qorg-theme="dark"] form,
      html.dark #orgEditModal form {
        background-color: #0B1324 !important;
        color: #E2E8F0 !important;
      }
      #orgEditModal[data-qorg-theme="dark"] label,
      html.dark #orgEditModal label {
        color: #CBD5E1 !important;
      }
      #orgEditModal[data-qorg-theme="dark"] input,
      #orgEditModal[data-qorg-theme="dark"] select,
      html.dark #orgEditModal input,
      html.dark #orgEditModal select {
        background-color: #1E293B !important;
        border-color: #334155 !important;
        color: #F8FAFC !important;
      }
      #orgEditModal[data-qorg-theme="dark"] #editOrgAccessContainer label.qorg-perm-chip,
      html.dark #orgEditModal #editOrgAccessContainer label.qorg-perm-chip {
        background-color: #1E293B !important;
        border-color: #334155 !important;
        color: #E2E8F0 !important;
      }

      /* === TABEL USER MGMT RAPAT & FIX STACKING CONTEXT HEADER FREEZE === */
      #orgTblGrid {
        font-size: 9.5px !important;
        line-height: 1.15 !important;
      }
      #orgTblGrid th,
      #orgTblGrid td {
        padding: 3px 5px !important;
        height: 22px;
        box-sizing: border-box;
      }
      #orgTblHead {
        position: sticky !important;
        top: 0 !important;
        z-index: 40 !important;
      }
      #orgTblHead th.qorg-freeze-th {
        position: sticky;
        top: 0;
        z-index: 50 !important;
        background-color: #D9E2EC;
      }
      #orgTblBody td.qorg-freeze-td {
        position: sticky;
        z-index: 10 !important;
        background-color: #FFFFFF;
      }
      #orgTblBody tr:nth-child(even) td.qorg-freeze-td {
        background-color: #F8FAFC;
      }
      #orgTblBody td.qorg-freeze-td.qorg-col-highlight {
        background-color: #E6F4EA;
      }
      #orgTblBody tr:hover td.qorg-freeze-td {
        background-color: #EBF4FF;
      }
      #orgTblGrid .qorg-freeze-end {
        border-right: 2px solid #64748B !important;
        box-shadow: 2px 0 5px -2px rgba(15, 23, 42, 0.22);
      }

      /* Dark Mode Freeze Background (Solid agar teks di belakang tidak tembus) */
      #tab-org-table[data-qorg-theme="dark"] #orgTblHead th.qorg-freeze-th,
      html.dark #tab-org-table #orgTblHead th.qorg-freeze-th {
        background-color: #0F172A !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td.qorg-freeze-td,
      html.dark #tab-org-table #orgTblBody td.qorg-freeze-td {
        background-color: #09111F !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:nth-child(even) td.qorg-freeze-td,
      html.dark #tab-org-table #orgTblBody tr:nth-child(even) td.qorg-freeze-td {
        background-color: #0D172A !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody td.qorg-freeze-td.qorg-col-highlight,
      html.dark #tab-org-table #orgTblBody td.qorg-freeze-td.qorg-col-highlight {
        background-color: #0D2620 !important;
      }
      #tab-org-table[data-qorg-theme="dark"] #orgTblBody tr:hover td.qorg-freeze-td,
      html.dark #tab-org-table #orgTblBody tr:hover td.qorg-freeze-td {
        background-color: #172A46 !important;
      }

      /* Interactive Moving Background */
      .qorg-corporate-motion-bg {
        --mx: 0px;
        --my: 0px;
        --sx: 50%;
        --sy: 35%;
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 1;
        overflow: hidden;
        user-select: none;
        background: var(--qorg-bg-grad);
        contain: strict;
      }
      .qorg-bg-interactive-spot {
        position: absolute;
        inset: 0;
        background: radial-gradient(
          520px circle at var(--sx) var(--sy),
          var(--qorg-spot-color) 0%,
          transparent 70%
        );
      }
      .qorg-bg-pulse-wave {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 50% 45%, rgba(56, 189, 248, 0.22) 0%, transparent 60%);
        opacity: 0;
        transition: opacity 0.35s ease;
      }
      .qorg-corporate-motion-bg.is-slide-pulse .qorg-bg-pulse-wave {
        opacity: 1;
      }

      .qorg-corp-svg-stage {
        position: absolute;
        inset: -3% -8%;
        width: 116%;
        height: 106%;
      }
      .qorg-parallax-layer-1 { transform: translate3d(calc(var(--mx) * 0.45), calc(var(--my) * 0.35), 0); will-change: transform; }
      .qorg-parallax-layer-2 { transform: translate3d(calc(var(--mx) * -0.75), calc(var(--my) * 0.50), 0); will-change: transform; }
      .qorg-parallax-layer-3 { transform: translate3d(calc(var(--mx) * 0.95), calc(var(--my) * -0.55), 0); will-change: transform; }
      .qorg-parallax-layer-4 { transform: translate3d(calc(var(--mx) * -1.10), calc(var(--my) * -0.40), 0); will-change: transform; }

      .qorg-ribbon-track-1 { animation: qorgPanelGlideRight 18s ease-in-out infinite; will-change: transform; }
      .qorg-ribbon-track-2 { animation: qorgPanelGlideLeft 22s ease-in-out infinite; will-change: transform; }
      .qorg-ribbon-track-3 { animation: qorgPanelGlideRight 26s ease-in-out infinite; will-change: transform; }
      .qorg-ribbon-track-4 { animation: qorgPanelGlideLeft 20s ease-in-out infinite; will-change: transform; }

      .qorg-glass-summary-bar {
        position: relative;
        flex-shrink: 0;
        display: flex;
        flex-wrap: nowrap;
        align-items: center;
        justify-content: space-between;
        gap: 2.5px;
        padding: 3.5px 6px;
        overflow-x: auto;
        overflow-y: hidden;
        white-space: nowrap;
        scrollbar-width: none;
        background: var(--qorg-summary-bg);
        border-bottom: 1.5px solid var(--qorg-summary-border);
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
        z-index: 25;
      }
      .qorg-glass-summary-bar::-webkit-scrollbar { display: none; }
      .qorg-glass-stat-pill {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
        gap: 2px;
        padding: 1px 4.5px;
        border-radius: 9999px;
        background: var(--qorg-pill-bg);
        border: 1px solid var(--qorg-pill-border);
        font-size: 7.8px;
        font-weight: 800;
        color: var(--qorg-pill-text);
        white-space: nowrap;
      }
      .qorg-glass-stat-pill .pos-lbl { color: var(--qorg-pill-label); }

      .qorg-leader-highlight-pill {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
        gap: 3.5px;
        margin-left: auto;
        position: sticky;
        right: 0;
        z-index: 6;
        padding: 1.5px 8px;
        border-radius: 9999px;
        background: linear-gradient(90deg, #0F172A 0%, #1E3A8A 55%, #0284C7 100%);
        border: 1.2px solid #FACC15;
        color: #FFFFFF;
        font-size: 8px;
        font-weight: 900;
        letter-spacing: 0.02em;
        cursor: pointer;
        white-space: nowrap;
      }
      .qorg-leader-highlight-pill.is-playing {
        animation: qorgLeaderHighlightPulse 2.4s ease-in-out infinite;
      }
      .qorg-leader-highlight-pill.is-paused {
        background: linear-gradient(90deg, #1E293B 0%, #334155 100%);
        border-color: #38BDF8;
      }

      .qorg-mini-fs-btn {
        position: absolute;
        top: 6px;
        right: 8px;
        width: 24px;
        height: 22px;
        border-radius: 7px;
        background: var(--qorg-arrow-bg);
        border: 1px solid var(--qorg-card-border);
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
        color: var(--qorg-arrow-text);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        z-index: 36;
        padding: 0;
        transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease, border-color 0.15s ease;
      }
      .qorg-mini-fs-btn:hover {
        background: #0284C7;
        border-color: #38BDF8;
        color: #FFFFFF;
        transform: scale(1.06);
      }
      .qorg-mini-fs-btn:active {
        transform: scale(0.95);
      }

      .qorg-bottom-slide-dock {
        position: absolute;
        bottom: 7px;
        left: 50%;
        transform: translateX(-50%);
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 5px;
        border-radius: 9999px;
        background: var(--qorg-arrow-bg);
        border: 1px solid var(--qorg-card-border);
        box-shadow: 0 3px 10px rgba(15, 23, 42, 0.18);
        z-index: 35;
      }
      .qorg-bottom-slide-btn {
        width: 24px;
        height: 18px;
        border-radius: 9999px;
        background: transparent;
        border: none;
        color: var(--qorg-arrow-text);
        font-size: 9.5px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;
      }
      .qorg-bottom-slide-btn:hover {
        background: #0284C7;
        color: #FFFFFF;
        transform: scale(1.08);
      }
      .qorg-bottom-slide-btn:active {
        transform: scale(0.94);
      }
      .qorg-bottom-slide-sep {
        width: 1px;
        height: 11px;
        background: var(--qorg-pill-border);
      }

      .qorg-scroll-viewport {
        position: relative;
        z-index: 10;
        flex: 1;
        width: 100%;
        height: 100%;
        overflow: auto !important;
        display: grid;
        place-items: center;
        padding: 16px 16px 32px 16px;
        box-sizing: border-box;
        scrollbar-width: thin;
        scrollbar-color: rgba(56, 189, 248, 0.42) transparent;
      }
      .qorg-scroll-viewport::-webkit-scrollbar { width: 8px; height: 8px; }
      .qorg-scroll-viewport::-webkit-scrollbar-track { background: transparent; }
      .qorg-scroll-viewport::-webkit-scrollbar-thumb {
        background: rgba(56, 189, 248, 0.36);
        border-radius: 9999px;
      }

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
        will-change: transform;
      }
      .qorg-slide-scaler.anim-next,
      .qorg-slide-scaler.anim-prev {
        animation: qorgFadeIn 0.28s ease both;
      }

      .qorg-crystal-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 13px;
        border-radius: 18px;
        background: var(--qorg-card-bg);
        border: 1.5px solid var(--qorg-card-border);
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.10);
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
      }
      .qorg-crystal-card:hover {
        transform: translateY(-2px);
        background: var(--qorg-card-hover-bg);
        box-shadow: 0 8px 20px rgba(2, 132, 199, 0.24), 0 0 0 2px rgba(56, 189, 248, 0.75);
      }
      .qorg-crystal-card.is-hero-manager {
        padding: 11px 24px;
        border-radius: 22px;
        background: var(--qorg-hero-mgr-bg);
        border: 2px solid var(--qorg-card-border);
        box-shadow: 0 10px 26px rgba(14, 116, 144, 0.18), 0 0 0 2.5px rgba(250, 204, 21, 0.55);
      }
      .qorg-crystal-card.is-hero-leader {
        padding: 12px 22px;
        border-radius: 22px;
        background: var(--qorg-hero-ldr-bg);
        border: 2px solid #38BDF8;
        box-shadow: 0 10px 26px rgba(2, 132, 199, 0.22), 0 0 0 2.5px rgba(250, 204, 21, 0.55);
      }
      .qorg-crystal-card.is-driver-card {
        background: var(--qorg-drv-card-bg);
      }

      .qorg-member-row-item {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px 7px;
        border-radius: 10px;
        background: var(--qorg-member-row-bg);
        border: 1px solid var(--qorg-member-row-border);
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
        cursor: pointer;
      }
      .qorg-member-row-item:hover {
        border-color: #38BDF8;
      }
      .qorg-pair-wrap-box {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px;
        border-radius: 22px;
        background: var(--qorg-pair-wrap-bg);
        border: 1px solid var(--qorg-card-border);
        box-sizing: border-box;
      }

      .qorg-txt-primary { color: var(--qorg-text-primary); }
      .qorg-txt-secondary { color: var(--qorg-text-secondary); }
      .qorg-txt-accent { color: var(--qorg-text-accent); }
      .qorg-txt-drv { color: var(--qorg-text-drv); }

      .qorg-glass-stem-v {
        width: 3px;
        height: 16px;
        background: linear-gradient(180deg, rgba(2, 132, 199, 0.85), rgba(56, 189, 248, 0.95));
        border-radius: 9999px;
      }
      .qorg-glass-grid-box {
        padding: 14px;
        border-radius: 24px;
        background: var(--qorg-grid-box-bg);
        border: 1.5px solid var(--qorg-card-border);
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      }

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
        background: var(--qorg-members-box-bg);
        border: 1.5px solid var(--qorg-card-border);
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
        box-sizing: border-box;
      }
    `;
    document.head.appendChild(st);
  }

  function buildCorporateAnimatedBackgroundHtml() {
    return `
      <div id="qorgInteractiveBg" class="qorg-corporate-motion-bg" aria-hidden="true">
        <div class="qorg-bg-interactive-spot"></div>
        <div class="qorg-bg-pulse-wave"></div>

        <svg viewBox="0 0 1600 900" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" class="qorg-corp-svg-stage">
          <defs>
            <linearGradient id="corpRibbonLight" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" style="stop-color:var(--qorg-rib-1a);stop-opacity:0.92"/>
              <stop offset="28%" style="stop-color:var(--qorg-rib-1b);stop-opacity:0.98"/>
              <stop offset="72%" style="stop-color:var(--qorg-rib-1c);stop-opacity:0.96"/>
              <stop offset="100%" style="stop-color:var(--qorg-rib-1d);stop-opacity:0.88"/>
            </linearGradient>
            <linearGradient id="corpRibbonSoft" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" style="stop-color:var(--qorg-rib-2a);stop-opacity:0.86"/>
              <stop offset="45%" style="stop-color:var(--qorg-rib-2b);stop-opacity:0.95"/>
              <stop offset="85%" style="stop-color:var(--qorg-rib-2c);stop-opacity:0.98"/>
              <stop offset="100%" style="stop-color:var(--qorg-rib-2d);stop-opacity:0.88"/>
            </linearGradient>
          </defs>

          <g class="qorg-parallax-layer-1">
            <g class="qorg-ribbon-track-1">
              <path d="M -120,0 Q 720,95 1240,68 L 1240,210 Q 720,235 -120,145 Z" fill="url(#corpRibbonLight)" />
              <path d="M 1180,82 Q 1460,65 1740,25 L 1740,175 Q 1460,215 1180,228 Z" fill="url(#corpRibbonSoft)" />
            </g>
          </g>

          <g class="qorg-parallax-layer-2">
            <g class="qorg-ribbon-track-2">
              <path d="M -140,135 Q 680,225 1360,185 L 1360,395 Q 680,435 -140,345 Z" fill="url(#corpRibbonSoft)" />
              <path d="M 1310,192 Q 1540,175 1760,145 L 1760,335 Q 1540,365 1310,382 Z" fill="url(#corpRibbonLight)" />
            </g>
          </g>

          <g class="qorg-parallax-layer-4">
            <g class="qorg-ribbon-track-4">
              <path d="M -100,295 Q 150,318 390,322 L 390,545 Q 150,540 -100,515 Z" fill="url(#corpRibbonLight)" />
              <path d="M 1505,310 Q 1630,300 1740,285 L 1740,515 Q 1630,528 1505,535 Z" fill="url(#corpRibbonLight)" />
            </g>
          </g>

          <g class="qorg-parallax-layer-3">
            <g class="qorg-ribbon-track-3">
              <path d="M -140,475 Q 760,445 1740,515 L 1740,745 Q 760,675 -140,715 Z" fill="url(#corpRibbonLight)" />
              <path d="M -140,705 Q 760,665 1740,735 L 1740,865 Q 760,795 -140,845 Z" fill="url(#corpRibbonSoft)" />
            </g>
          </g>
        </svg>
      </div>
    `;
  }

  function triggerInteractiveBackgroundPulse() {
    const bg = document.getElementById('qorgInteractiveBg');
    if (!bg) return;
    bg.classList.add('is-slide-pulse');
    setTimeout(() => bg.classList.remove('is-slide-pulse'), 380);
  }

  function bindInteractiveBackgroundParallax() {
    const shell = document.getElementById('qorgGlassShellRoot');
    if (!shell || shell.dataset.bgParallaxBound === '1') return;
    shell.dataset.bgParallaxBound = '1';

    const updateParallaxFrame = () => {
      bgPointerRaf = null;
      const bg = document.getElementById('qorgInteractiveBg');
      if (!bg) return;

      bgCurrentX += (bgTargetX - bgCurrentX) * 0.16;
      bgCurrentY += (bgTargetY - bgCurrentY) * 0.16;

      bg.style.setProperty('--mx', `${bgCurrentX.toFixed(1)}px`);
      bg.style.setProperty('--my', `${bgCurrentY.toFixed(1)}px`);
      bg.style.setProperty('--sx', `${bgSpotX.toFixed(1)}%`);
      bg.style.setProperty('--sy', `${bgSpotY.toFixed(1)}%`);

      if (Math.abs(bgTargetX - bgCurrentX) > 0.2 || Math.abs(bgTargetY - bgCurrentY) > 0.2) {
        bgPointerRaf = requestAnimationFrame(updateParallaxFrame);
      }
    };

    const onPointerMove = (e) => {
      const rect = shell.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const normX = ((e.clientX - rect.left) / rect.width) - 0.5;
      const normY = ((e.clientY - rect.top) / rect.height) - 0.5;
      bgTargetX = normX * 36;
      bgTargetY = normY * 24;
      bgSpotX = ((e.clientX - rect.left) / rect.width) * 100;
      bgSpotY = ((e.clientY - rect.top) / rect.height) * 100;

      if (!bgPointerRaf) {
        bgPointerRaf = requestAnimationFrame(updateParallaxFrame);
      }
    };

    const onPointerLeave = () => {
      bgTargetX = 0;
      bgTargetY = 0;
      if (!bgPointerRaf) {
        bgPointerRaf = requestAnimationFrame(updateParallaxFrame);
      }
    };

    shell.addEventListener('pointermove', onPointerMove, { passive: true });
    shell.addEventListener('pointerleave', onPointerLeave, { passive: true });
  }

  function canCurrentUserEditOrg() {
    let userObj = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : null;
    if (!userObj) {
      try { userObj = JSON.parse(localStorage.getItem('qmaps_logged_user') || 'null'); } catch (_) {}
    }
    const pos = String(userObj?.position || '').toUpperCase().trim();
    return ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);
  }

  function renderEditModalAccessFields(perms, posVal) {
    const container = document.getElementById('editOrgAccessContainer');
    if (!container) return;

    const accessCols = getDynamicMenuAccessCols();
    const p = perms || getDefaultPermsForPos(posVal || '');
    const scopeOptions = ['ALL REGION', 'AMO SCOPE', 'WH SCOPE', 'TEAM REG', 'OWN REG'];
    const curScope = String(p.scope || getDefaultPermsForPos(posVal || '').scope).toUpperCase();
    const isAct = (p.status || 'ACTIVE') === 'ACTIVE';

    const menuCheckboxesHtml = accessCols
      .filter(c => c.type === 'perm')
      .map(col => {
        const checked = p[col.key] !== undefined ? Boolean(p[col.key]) : getDefaultPermValueForKey(col.key, posVal);
        return `
          <label class="qorg-perm-chip flex items-center gap-1.5 px-2 py-1 rounded-xs bg-white border border-slate-300 cursor-pointer select-none">
            <input type="checkbox" data-edit-perm-key="${col.key}" ${checked ? 'checked' : ''} class="cursor-pointer accent-[#2B547E]" />
            <span class="truncate text-[10px] font-semibold" title="${col.label}">${col.label}</span>
          </label>
        `;
      }).join('');

    container.innerHTML = `
      <div class="pt-2 border-t border-slate-300 space-y-2">
        <div class="text-[10.5px] font-extrabold text-[#2B547E]">🔐 Scope &amp; Hak Akses Menu</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="block font-bold text-slate-600 mb-0.5">Scope Data</label>
            <select id="editOrgScope" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800 font-semibold">
              ${scopeOptions.map(opt => `<option value="${opt}" ${curScope === opt ? 'selected' : ''}>${opt}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-0.5">Account Status</label>
            <select id="editOrgStatus" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800 font-extrabold">
              <option value="ACTIVE" ${isAct ? 'selected' : ''}>ACTIVE</option>
              <option value="SUSPENDED" ${!isAct ? 'selected' : ''}>SUSPENDED</option>
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
          ${menuCheckboxesHtml}
        </div>
      </div>
    `;
  }

  function ensureOrgEditModalInjected() {
    if (!canCurrentUserEditOrg()) return;
    if (document.getElementById('orgEditModal')) return;
    const themeAttr = isAppDarkThemeActive() ? 'dark' : 'light';
    const modalHtml = `
      <div id="orgEditModal" data-qorg-theme="${themeAttr}" class="hidden fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
        <div class="bg-white border border-slate-400 rounded-xs shadow-xl w-full max-w-3xl overflow-hidden text-[11px]">
          <div class="bg-[#2B547E] text-white px-3.5 py-2 font-bold flex items-center justify-between">
            <span id="orgEditModalTitle">✏️ Edit Data Organization Structure</span>
            <button type="button" onclick="closeOrgEditModal()" class="text-white/80 hover:text-white font-bold cursor-pointer">✕</button>
          </div>
          <form id="orgEditForm" onsubmit="saveOrgRowEdit(event)" class="p-3.5 space-y-2.5 max-h-[82vh] overflow-y-auto bg-[#F8FAFC]">
            <input type="hidden" id="editOrgOriginalNik" />
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              <div><label class="block font-bold text-slate-600 mb-0.5">NIK SR (Key)</label><input type="text" id="editOrgNik" required class="w-full px-2 py-1 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Name Sr</label><input type="text" id="editOrgNameSr" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Position</label><input type="text" id="editOrgPosition" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Amo</label><input type="text" id="editOrgAmo" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Wh</label><input type="text" id="editOrgWh" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Channel (CH)</label><select id="editOrgChanel" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="WS">WS</option><option value="RT">RT</option><option value="MO">MO</option><option value="ADMIN">ADMIN</option><option value="MARKETING">MARKETING</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Region</label><input type="text" id="editOrgRegion" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Unit</label><select id="editOrgUnit" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="VAN">VAN</option><option value="MOTOR">MOTOR</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">In-Out</label><select id="editOrgInOut" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="INNER">INNER</option><option value="OUTER">OUTER</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Nik Leader</label><input type="text" id="editOrgNikLeader" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Leader</label><input type="text" id="editOrgLeader" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Sr Whatsapp</label><input type="text" id="editOrgWhatsapp" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Nik Driver</label><input type="text" id="editOrgNikDriver" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Driver</label><input type="text" id="editOrgDriver" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Login Date</label><input type="text" id="editOrgLoginDate" placeholder="-" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Device Registration</label><input type="text" id="editOrgDeviceReg" placeholder="-" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800 font-mono text-[10px]" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Login Location</label><input type="text" id="editOrgLoginLocation" placeholder="lat, lng" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800 font-mono text-[10px]" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Profile (URL Foto)</label><input type="text" id="editOrgProfileUrl" placeholder="https://..." class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div class="sm:col-span-2 md:col-span-3"><label class="block font-bold text-slate-600 mb-0.5">Face_Descriptor</label><input type="text" id="editOrgFaceDescriptor" placeholder="-" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800 font-mono text-[10px]" /></div>
            </div>

            <!-- Container Dinamis: Scope Data, Account Status & Checklist Hak Akses Menu -->
            <div id="editOrgAccessContainer"></div>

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
        login_location: readColVal(rowObj, ['Login Location', 'login_location', 'Y']),
        face_descriptor: readColVal(rowObj, ['Face_Descriptor', 'Face Descriptor', 'face_descriptor', 'faceDescriptor'])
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
  // 3. NORMALISASI WAREHOUSE (3 WH) & POSITION SUMMARY 1 BARIS
  // =========================================================================
  function normalizeWarehouseName(whRaw) {
    const s = String(whRaw || '').toUpperCase().replace(/_WH$/i, '').replace(/\s+/g, ' ').trim();
    if (!s || s === '-' || s === 'ALL' || s === 'ALL REGION' || s.startsWith('AMO')) return '';
    if (s.includes('BANJARMASIN')) return 'BANJARMASIN';
    if (s.includes('BATULICIN')) return 'BATULICIN';
    if (s.includes('HULU SUNGAI') || s.includes('HULUSUNGAI')) return 'HULU SUNGAI';
    return s;
  }

  function formatShortPositionLabel(posRaw) {
    return String(posRaw || '')
      .toUpperCase()
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\bADMIN\b/g, 'ADM');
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
      const shortPos = formatShortPositionLabel(pos);
      let badgeColor = '#0284C7';
      if (pos === 'AREA MANAGER') badgeColor = '#F59E0B';
      else if (pos === 'HOD' || pos.startsWith('SPV') || pos === 'FMS' || pos === 'CHIEF ADMIN') badgeColor = '#3B82F6';
      else if (pos === 'DRIVER') badgeColor = '#14B8A6';

      return `
        <span class="qorg-glass-stat-pill">
          <span class="pos-lbl">${shortPos}:</span>
          <b style="color:${badgeColor};">${cnt}</b>
        </span>
      `;
    }).join('');

    return `
      <div style="display:flex;flex-wrap:nowrap;align-items:center;gap:2.5px;width:100%;">
        <span class="qorg-glass-stat-pill" style="border-color:#38BDF8;">
          <span>🏢 WH:</span>
          <b class="qorg-txt-accent">${whCount} WH</b>
        </span>
        ${posPillsHtml}
        <span class="qorg-glass-stat-pill" style="background:#0F172A;border-color:rgba(255,255,255,0.35);color:#FFFFFF;">
          <span>👥 TOTAL:</span>
          <b style="color:#FACC15;">${users.length}</b>
        </span>

        <div id="qorgLeaderHighlightPill" onclick="toggleOrgAutoplayState()"
          title="Klik untuk Play / Pause Autoplay & Backsound (Otomatis jalan lagi setelah 30 detik diam)"
          class="qorg-leader-highlight-pill is-playing">
          <span style="color:#FACC15;">★</span>
          <span id="qorgLeaderHighlightText"></span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 4. BUILD PRESENTATION DECK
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
        <div style="width:${sizePx}px;height:${sizePx}px;border-radius:9999px;padding:2px;background:linear-gradient(135deg,#FFFFFF 0%,${ringColor} 100%);flex-shrink:0;">
          <img src="${photoUrl}" loading="lazy" referrerpolicy="no-referrer" alt="${name}" style="width:100%;height:100%;border-radius:9999px;object-fit:cover;background:#1E293B;" />
        </div>
      `;
    }
    const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
    return `
      <div style="width:${sizePx}px;height:${sizePx}px;border-radius:9999px;padding:2px;background:linear-gradient(135deg,#FFFFFF 0%,${ringColor} 100%);flex-shrink:0;">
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

    deck.push({
      slideNumber: 1,
      title: `${formatShortPositionLabel(topExec.position)} — ${topExec.name}`,
      highlightName: topExec.name,
      highlightRole: formatShortPositionLabel(topExec.position),
      subtitle: `Full Hierarchy (${leaders.length} Leaders & All Teams)`,
      type: 'full_hierarchy',
      manager: topExec,
      leaders
    });

    leaders.forEach((ldr, idx) => {
      const whClean = ldr.wh ? ldr.wh.replace(/_WH$/i, '') : (ldr.amo || 'BANJARMASIN');
      deck.push({
        slideNumber: idx + 2,
        title: `${formatShortPositionLabel(ldr.position)} — ${ldr.name}`,
        highlightName: ldr.name,
        highlightRole: formatShortPositionLabel(ldr.position),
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
              class="qorg-member-row-item">
              ${renderGlassAvatarHtml(m.profileUrl, info.displayName, 25, '#0284C7')}
              <div style="min-width:0;flex:1;text-align:left;">
                <div class="qorg-txt-primary" style="font-size:10px;font-weight:900;line-height:1.15;word-break:break-word;">${info.displayName}</div>
                <div class="qorg-txt-accent" style="font-size:8.8px;font-weight:800;line-height:1.12;margin-top:0.5px;">
                  ${formatShortPositionLabel(m.position)}${m.region && !m.region.includes(' ') ? ' • ' + m.region : ''}
                </div>
                ${hasDriver ? `<div class="qorg-txt-drv" style="font-size:8.3px;font-weight:700;line-height:1.12;">🚚 ${m.driver}</div>` : ''}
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
                  ${formatShortPositionLabel(ldr.position)}
                </span>
                <div class="qorg-txt-primary" style="font-size:12px;font-weight:900;line-height:1.15;margin-top:2px;word-break:break-word;">
                  ${ldr.name}
                </div>
                <div class="qorg-txt-secondary" style="font-size:9px;font-weight:700;">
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
          <div ondblclick="openOrgEditModal('${escMgrNik}')"
            title="${mgr.name} (${mgr.position}) • Klik 2x untuk Edit"
            class="qorg-crystal-card is-hero-manager">
            ${renderGlassAvatarHtml(mgr.profileUrl, mgr.name, 60, '#F59E0B')}
            <div>
              <div style="display:inline-flex;align-items:center;gap:5px;padding:2px 12px;border-radius:9999px;background:linear-gradient(90deg,#F59E0B,#FACC15);color:#0F172A;font-size:10.5px;font-weight:900;">
                <span>👑</span><span>${mgr.position}</span>
              </div>
              <div class="qorg-txt-primary" style="font-size:18px;font-weight:900;line-height:1.15;margin-top:2px;">
                ${mgr.name}
              </div>
              <div class="qorg-txt-accent" style="font-size:11px;font-weight:800;">
                📍 ${mgrWh} &nbsp;•&nbsp; ${slide.leaders.length} Leader &amp; Seluruh Tim
              </div>
            </div>
          </div>

          <div class="qorg-glass-stem-v" style="height:12px;"></div>
          <div style="width:calc(100% - 224px);height:2.5px;background:linear-gradient(90deg,rgba(2,132,199,0.35),rgba(56,189,248,0.85),rgba(2,132,199,0.35));border-radius:9999px;margin-bottom:8px;"></div>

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
      ? `<div class="qorg-txt-secondary" style="text-align:center;padding:28px 60px;font-size:15px;font-weight:800;">Belum ada anggota tim terdaftar di bawah ${ldr.name}.</div>`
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
                  ${formatShortPositionLabel(m.position)}
                </span>
                <div class="qorg-txt-primary" style="font-size:14.5px;font-weight:900;line-height:1.2;margin-top:3px;word-break:break-word;">
                  ${info.displayName}
                </div>
                <div class="qorg-txt-secondary" style="font-size:11.5px;font-weight:700;margin-top:1.5px;word-break:break-word;">
                  ${info.displaySub}
                </div>
              </div>
            </div>
          `;

          if (!hasDriver) return srBox;

          const drvBox = `
            <div ondblclick="openOrgEditModal('${escMemNik}')"
              title="Driver: ${m.driver} • Klik 2x untuk Edit"
              class="qorg-crystal-card is-driver-card" style="width:228px;flex-shrink:0;padding:11px 13px;">
              ${renderGlassAvatarHtml('', m.driver, 44, '#0D9488')}
              <div style="min-width:0;flex:1;text-align:left;">
                <span style="display:inline-block;padding:2px 9px;border-radius:9999px;background:#0D9488;color:#FFFFFF;font-size:9.8px;font-weight:800;">
                  DRIVER
                </span>
                <div class="qorg-txt-primary" style="font-size:13.5px;font-weight:900;line-height:1.2;margin-top:3px;word-break:break-word;">
                  ${m.driver}
                </div>
                <div class="qorg-txt-drv" style="font-size:11px;font-weight:700;margin-top:1px;">
                  Unit: ${m.unit || 'VAN'}
                </div>
              </div>
            </div>
          `;

          return `
            <div class="qorg-pair-wrap-box">
              ${srBox}
              <div class="qorg-txt-accent" style="font-size:14px;font-weight:900;flex-shrink:0;">↔</div>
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
        <div ondblclick="openOrgEditModal('${escLdrNik}')"
          title="${ldr.name} (${ldr.position}) • Klik 2x untuk Edit"
          class="qorg-crystal-card is-hero-leader">
          ${renderGlassAvatarHtml(ldr.profileUrl, ldr.name, 74, '#0284C7')}
          <div style="text-align:left;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="padding:2.5px 12px;border-radius:9999px;background:linear-gradient(90deg,#1E3A8A,#0284C7);color:#FFFFFF;font-size:11px;font-weight:900;">
                ${formatShortPositionLabel(ldr.position)}
              </span>
              <span class="qorg-txt-accent" style="font-size:11px;font-weight:800;">
                Direct Report to ${slide.manager.name}
              </span>
            </div>
            <div class="qorg-txt-primary" style="font-size:20px;font-weight:900;line-height:1.18;margin-top:3px;">
              ${ldr.name}
            </div>
            <div class="qorg-txt-secondary" style="font-size:12.5px;font-weight:800;margin-top:2px;">
              📍 Warehouse ${ldrWh} &nbsp;•&nbsp; 👥 ${members.length} Anggota Tim
            </div>
          </div>
        </div>

        <div class="qorg-glass-stem-v"></div>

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

    const availW = Math.max(300, vp.clientWidth - 36);
    const availH = Math.max(220, vp.clientHeight - 44);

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
    const highlightTxtEl = document.getElementById('qorgLeaderHighlightText');

    if (highlightTxtEl && slide) {
      highlightTxtEl.innerHTML = `<span style="color:#7DD3FC;">${slide.highlightRole}:</span> <span style="color:#FACC15;">${slide.highlightName}</span>`;
    }

    triggerInteractiveBackgroundPulse();
    syncOrgChartThemeMode();

    requestAnimationFrame(() => {
      window.fitCurrentSlideToFrame();
    });
  }

  // =========================================================================
  // 5. AUTOPLAY & AUTO-RESUME SETELAH 30 DETIK TIDAK ADA PERGERAKAN
  // =========================================================================
  function clearIdleResumeTimer() {
    if (idleResumeTimer) {
      clearTimeout(idleResumeTimer);
      idleResumeTimer = null;
    }
  }

  function scheduleIdleAutoplayResume() {
    clearIdleResumeTimer();
    if (autoplayManuallyPaused) return;
    const sec = document.getElementById('tab-org-chart');
    if (!sec || sec.classList.contains('hidden')) return;
    if (presentationDeck.length <= 1) return;

    idleResumeTimer = setTimeout(() => {
      idleResumeTimer = null;
      if (autoplayManuallyPaused) return;
      const activeSec = document.getElementById('tab-org-chart');
      if (!activeSec || activeSec.classList.contains('hidden')) return;
      if (document.getElementById('orgEditModal') && !document.getElementById('orgEditModal').classList.contains('hidden')) {
        scheduleIdleAutoplayResume();
        return;
      }

      window.goToOrgPresentationSlide(currentSlideIdx + 1, false);
      window.startOrgTeamAutoplay(true, true);
    }, IDLE_RESUME_MS);
  }

  window.goToOrgPresentationSlide = function(targetIdx, isManual = true) {
    if (isManual) {
      window.stopOrgTeamAutoplay(true, true);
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
      autoplayManuallyPaused = true;
      window.stopOrgTeamAutoplay(true, false);
    } else {
      autoplayManuallyPaused = false;
      window.startOrgTeamAutoplay(true, true);
    }
  };

  window.stopOrgTeamAutoplay = function(byUserInteraction = true, allowIdleResume = true) {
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
    stopLuxuryCorporateBacksound();
    const pill = document.getElementById('qorgLeaderHighlightPill');
    if (pill) {
      pill.classList.remove('is-playing');
      pill.classList.add('is-paused');
    }

    if (byUserInteraction && allowIdleResume && !autoplayManuallyPaused) {
      scheduleIdleAutoplayResume();
    } else if (!allowIdleResume) {
      clearIdleResumeTimer();
    }
  };

  window.startOrgTeamAutoplay = function(resetStopFlag = false, immediateStart = false) {
    if (resetStopFlag) {
      autoplayStoppedByUser = false;
      autoplayManuallyPaused = false;
    }
    if (autoplayStoppedByUser || autoplayManuallyPaused) return;

    clearIdleResumeTimer();
    window.stopOrgTeamAutoplay(false, false);

    const sec = document.getElementById('tab-org-chart');
    if (!sec || sec.classList.contains('hidden')) return;
    if (presentationDeck.length <= 1) return;

    const pill = document.getElementById('qorgLeaderHighlightPill');
    if (pill) {
      pill.classList.remove('is-paused');
      pill.classList.add('is-playing');
    }

    startLuxuryCorporateBacksound();

    const beginSlideInterval = () => {
      if (autoplayStoppedByUser || autoplayManuallyPaused) return;
      const curSec = document.getElementById('tab-org-chart');
      if (!curSec || curSec.classList.contains('hidden')) return;

      autoplaySlideTimer = setInterval(() => {
        const activeSec = document.getElementById('tab-org-chart');
        if (autoplayStoppedByUser || autoplayManuallyPaused || !activeSec || activeSec.classList.contains('hidden')) {
          window.stopOrgTeamAutoplay(false, false);
          return;
        }
        window.goToOrgPresentationSlide(currentSlideIdx + 1, false);
      }, 3600);
    };

    if (immediateStart) {
      beginSlideInterval();
    } else {
      autoplayDelayTimer = setTimeout(beginSlideInterval, 3000);
    }
  };

  // =========================================================================
  // 6. IDLE DETECTION (30 DETIK) & HEADER CONTROLS
  // =========================================================================
  function bindIdleStopListeners() {
    const shell = document.getElementById('qorgGlassShellRoot');
    if (!shell || shell.dataset.idleBound === '1') return;
    shell.dataset.idleBound = '1';

    let ignoreInitialNoise = true;
    setTimeout(() => { ignoreInitialNoise = false; }, 650);

    const handleUserActivity = (e) => {
      if (ignoreInitialNoise && e.type === 'mousemove') return;

      const sec = document.getElementById('tab-org-chart');
      if (!sec || sec.classList.contains('hidden')) return;

      if (e.target && typeof e.target.closest === 'function' && e.target.closest('#qorgLeaderHighlightPill')) {
        return;
      }

      if (autoplayDelayTimer || autoplaySlideTimer) {
        window.stopOrgTeamAutoplay(true, true);
      } else if (!autoplayManuallyPaused) {
        scheduleIdleAutoplayResume();
      }
    };

    shell.addEventListener('mousemove', handleUserActivity, { passive: true });
    shell.addEventListener('pointerdown', handleUserActivity, { passive: true });
    shell.addEventListener('wheel', handleUserActivity, { passive: true });
    shell.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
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
          autoplayManuallyPaused = true;
          window.stopOrgTeamAutoplay(true, false);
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

  function renderDeckIntoHost(host, users, themeAttr) {
    const motionBgHtml = buildCorporateAnimatedBackgroundHtml();
    const roots = buildOrgHierarchyTree(users);
    presentationDeck = buildPresentationDeckFromRoots(roots);

    if (presentationDeck.length === 0) {
      host.innerHTML = `<div class="qorg-glass-shell" data-qorg-theme="${themeAttr}">${motionBgHtml}<div class="qorg-txt-secondary" style="position:relative;z-index:10;flex:1;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">Data Structure kosong.</div></div>`;
      return;
    }

    if (currentSlideIdx >= presentationDeck.length) currentSlideIdx = 0;
    const summaryBarHtml = buildExecutiveSummaryBarHtml(users);

    host.innerHTML = `
      <div id="qorgGlassShellRoot" class="qorg-glass-shell" data-qorg-theme="${themeAttr}">
        ${motionBgHtml}

        <div class="qorg-glass-summary-bar">
          ${summaryBarHtml}
        </div>

        <div style="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;">
          <button type="button" onclick="toggleOrgFullScreen()" title="Full Screen" class="qorg-mini-fs-btn">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
            </svg>
          </button>

          <div id="qorgScrollViewport" class="qorg-scroll-viewport">
            <div id="qorgFitBox" class="qorg-fit-box"></div>
          </div>

          <div class="qorg-bottom-slide-dock">
            <button type="button" onclick="prevOrgPresentationSlide()" title="Slide Sebelumnya" class="qorg-bottom-slide-btn">◀</button>
            <span class="qorg-bottom-slide-sep"></span>
            <button type="button" onclick="nextOrgPresentationSlide()" title="Slide Berikutnya" class="qorg-bottom-slide-btn">▶</button>
          </div>
        </div>
      </div>
    `;

    syncOrgChartThemeMode();
    updateDeckStageAndIndicators();
    bindIdleStopListeners();
    bindInteractiveBackgroundParallax();
    window.startOrgTeamAutoplay(true, false);
  }

  window.loadAndRenderOrgChart = async function(forceRefresh = false) {
    ensureOrgChartStyles();
    ensureWakeupAudioEl();
    bindGlobalModuleActionAudio();
    bindOrgThemeSyncWatcher();
    bindOrgHeaderButtons();
    const host = getOrgChartHostContainer();
    if (!host) return;

    const themeAttr = isAppDarkThemeActive() ? 'dark' : 'light';

    if (orgTblRaw.length > 0) {
      renderDeckIntoHost(host, orgTblRaw, themeAttr);
      if (forceRefresh) {
        fetchOrgStructureUsers(true).then(freshUsers => {
          if (freshUsers && freshUsers.length > 0 && document.getElementById('tab-org-chart')?.classList.contains('flex')) {
            renderDeckIntoHost(host, freshUsers, isAppDarkThemeActive() ? 'dark' : 'light');
          }
        }).catch(() => {});
      }
      return;
    }

    const motionBgHtml = buildCorporateAnimatedBackgroundHtml();
    host.innerHTML = `
      <div class="qorg-glass-shell" data-qorg-theme="${themeAttr}">
        ${motionBgHtml}
        <div class="qorg-txt-primary" style="position:relative;z-index:10;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <div style="font-size:12px;font-weight:800;letter-spacing:0.04em;">MEMUAT ORGANIZATION PRESENTATION...</div>
        </div>
      </div>
    `;

    try {
      const users = await fetchOrgStructureUsers(true);
      renderDeckIntoHost(host, users, isAppDarkThemeActive() ? 'dark' : 'light');
      playOrgWakeupSound();
    } catch (err) {
      host.innerHTML = `<div class="qorg-glass-shell" data-qorg-theme="${themeAttr}">${motionBgHtml}<div style="position:relative;z-index:10;flex:1;display:flex;align-items:center;justify-content:center;color:#F43F5E;font-size:12px;font-weight:700;">Gagal memuat Structure: ${err.message}</div></div>`;
    }
  };

  window.replayOrgAutoSlide = function() {
    playOrgWakeupSound();
    window.startOrgTeamAutoplay(true, true);
  };

  window.syncOrgChartSheet = async function() {
    window.stopOrgTeamAutoplay(true, true);
    playOrgWakeupSound();
    const host = getOrgChartHostContainer();
    try {
      const users = await fetchOrgStructureUsers(true);
      if (host) renderDeckIntoHost(host, users, isAppDarkThemeActive() ? 'dark' : 'light');
      if (typeof showToast === 'function') showToast('Data Organization Structure diperbarui.', 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal sync: ' + err.message, 'error');
    }
  };

  window.zoomOrgChart = function(delta) {
    window.stopOrgTeamAutoplay(true, true);
    playOrgWakeupSound();
    manualZoomMultiplier = Math.min(1.6, Math.max(0.7, Number((manualZoomMultiplier + delta).toFixed(2))));
    window.fitCurrentSlideToFrame();
  };

  window.fitOrgChartToFrame = function() {
    window.stopOrgTeamAutoplay(true, true);
    playOrgWakeupSound();
    manualZoomMultiplier = 1;
    window.fitCurrentSlideToFrame();
  };

  window.toggleOrgFullScreen = function() {
    window.stopOrgTeamAutoplay(true, true);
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
  // 7. PERMISSIONS & MODULE NAVIGATION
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
    autoplayManuallyPaused = true;
    window.stopOrgTeamAutoplay(true, false);
    const sec = document.getElementById('tab-org-chart');
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); }
  };

  window.openOrgChartModule = function() {
    ensureOrgChartStyles();
    ensureOrgEditModalInjected();
    ensureWakeupAudioEl();
    bindGlobalModuleActionAudio();
    bindOrgThemeSyncWatcher();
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
    syncOrgChartThemeMode();

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SYSMA001M1] System Manager > Organization Structure & Reporting Line.';

    currentSlideIdx = 0;
    manualZoomMultiplier = 1;
    autoplayStoppedByUser = false;
    autoplayManuallyPaused = false;
    playOrgWakeupSound();
    window.loadAndRenderOrgChart(true);
  };

  window.closeOrgTableModule = function(withSound = true) {
    if (withSound) playOrgWakeupSound();
    const sec = document.getElementById('tab-org-table');
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); }
  };

  window.openUserManagementModule = function() {
    autoplayManuallyPaused = true;
    window.stopOrgTeamAutoplay(true, false);
    ensureOrgChartStyles();
    ensureOrgEditModalInjected();
    ensureWakeupAudioEl();
    bindGlobalModuleActionAudio();
    bindOrgThemeSyncWatcher();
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
    syncOrgChartThemeMode();

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SYSMA002M1] System Manager > User Management & Access Control.';

    setSaveAccessDirty(false);
    playOrgWakeupSound();
    window.runOrgTableInquiry(false);
  };

  // =========================================================================
  // 8. USER MANAGEMENT TABLE ([SYSMA002M1]) — COMPACT, FREEZE & DINAMIS
  // =========================================================================
  window.runOrgTableInquiry = async function(notify = true, resetDirty = true) {
    if (notify) playOrgWakeupSound();
    if (resetDirty) setSaveAccessDirty(false);

    ensureOrgChartStyles();
    bindOrgThemeSyncWatcher();

    const accessCols = getDynamicMenuAccessCols();
    const tbody = document.getElementById('orgTblBody');
    const btn = document.getElementById('orgTblInquiryBtn');
    const totalColsCount = ORG_TBL_COLS.length + accessCols.length + 1;
    if (btn) btn.disabled = true;

    if (tbody && orgTblRaw.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-10 text-center text-blue-600 font-bold">Memuat data Structure...</td></tr>`;
    }

    try {
      await fetchOrgStructureUsers(true);
      recalcRegionWidthAndFreezeOffsets(orgTblRaw);

      const orgColsWidth = ORG_TBL_COLS.reduce((sum, c) => sum + c.width, 0);
      const accessWidth = accessCols.reduce((sum, c) => sum + c.width, 0);
      const tbl = document.getElementById('orgTblGrid');
      if (tbl) tbl.style.width = `${32 + orgColsWidth + accessWidth}px`;

      const thead = document.getElementById('orgTblHead');
      if (thead) {
        thead.innerHTML = `
          <tr>
            <th style="width:32px;min-width:32px;max-width:32px;left:0;" class="qorg-freeze-th border-r border-slate-300 text-center bg-[#CBD5E1]">No</th>
            ${ORG_TBL_COLS.map(c => {
              const freezeCls = c.freeze ? `qorg-freeze-th${c.freezeEnd ? ' qorg-freeze-end' : ''}` : '';
              const freezeStyle = c.freeze ? `left:${c.left}px;` : '';
              return `<th style="width:${c.width}px;min-width:${c.width}px;max-width:${c.width}px;${freezeStyle}" class="${freezeCls} border-r border-slate-300 text-center truncate" title="${c.label}">${c.label}</th>`;
            }).join('')}
            ${accessCols.map(c => `<th style="width:${c.width}px;min-width:${c.width}px;max-width:${c.width}px;" class="qorg-access-th border-r border-slate-300 text-center bg-[#C7D8EA] truncate" title="${c.label}">${c.label}</th>`).join('')}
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
      syncOrgChartThemeMode();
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

    const accessCols = getDynamicMenuAccessCols();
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
    const totalColsCount = ORG_TBL_COLS.length + accessCols.length + 1;

    if (orgTblFiltered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-8 text-center text-slate-400">Tidak ada data struktur organisasi yang cocok dengan filter.</td></tr>`;
      return;
    }

    const scopeDataOptions = ['ALL REGION', 'AMO SCOPE', 'WH SCOPE', 'TEAM REG', 'OWN REG'];

    tbody.innerHTML = orgTblFiltered.map((row, idx) => {
      const cells = ORG_TBL_COLS.map((col, cIdx) => {
        const val = readColVal(row, col.keys);
        const bgClass = cIdx < 3 ? 'qorg-col-highlight bg-[#E6F4EA] font-semibold text-slate-800' : '';
        const freezeCls = col.freeze ? `qorg-freeze-td${col.freezeEnd ? ' qorg-freeze-end' : ''}` : '';
        const freezeStyle = col.freeze ? `left:${col.left}px;` : '';
        const isLink = col.label === 'Profile' && /^https?:\/\//i.test(val);
        const content = isLink ? `<a href="${val}" target="_blank" onclick="event.stopPropagation(); playOrgWakeupSound();" class="text-blue-600 underline font-semibold">Lihat Foto</a>` : (val || '-');
        const extraCls = col.label === 'Face_Descriptor' ? ' font-mono text-[9px]' : '';
        return `<td style="width:${col.width}px;min-width:${col.width}px;max-width:${col.width}px;${freezeStyle}" class="${freezeCls} border-r border-slate-200 truncate ${bgClass}${extraCls}" title="${val || '-'}">${content}</td>`;
      }).join('');

      const nikKey = readColVal(row, ['nik', 'Nik']).replace(/'/g, "\\'");
      const posVal = readColVal(row, ['position', 'Position']);
      const p = row._perms || getDefaultPermsForPos(posVal);
      const isAct = p.status === 'ACTIVE';
      const curScope = String(p.scope || getDefaultPermsForPos(posVal).scope).toUpperCase();

      const accessCells = accessCols.map(col => {
        const wStyle = `width:${col.width}px;min-width:${col.width}px;max-width:${col.width}px;`;
        if (col.type === 'scope') {
          return `
            <td style="${wStyle}" ondblclick="event.stopPropagation()" class="border-r border-slate-200 text-center">
              <select onchange="toggleOrgAccessPerm('${nikKey}','scope',this.value)" class="qorg-scope-select w-full px-1 py-0.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-800 text-[9px] font-bold cursor-pointer">
                ${scopeDataOptions.map(opt => `<option value="${opt}" ${curScope === opt ? 'selected' : ''}>${opt}</option>`).join('')}
              </select>
            </td>
          `;
        }
        if (col.type === 'status') {
          return `
            <td style="${wStyle}" ondblclick="event.stopPropagation()" class="border-r border-slate-200 text-center">
              <select onchange="toggleOrgAccessPerm('${nikKey}','status',this.value)" class="${isAct ? 'qorg-status-active bg-emerald-50 border-emerald-300 text-emerald-700' : 'qorg-status-suspended bg-rose-50 border-rose-300 text-rose-700'} px-1.5 py-0.5 rounded-xs border text-[9px] font-extrabold cursor-pointer">
                <option value="ACTIVE" ${isAct ? 'selected' : ''}>ACTIVE</option>
                <option value="SUSPENDED" ${!isAct ? 'selected' : ''}>SUSPENDED</option>
              </select>
            </td>
          `;
        }
        const checked = p[col.key] !== undefined ? Boolean(p[col.key]) : getDefaultPermValueForKey(col.key, posVal);
        return `
          <td style="${wStyle}" ondblclick="event.stopPropagation()" class="border-r border-slate-200 text-center">
            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','${col.key}',this.checked)" class="cursor-pointer accent-[#2B547E]" />
          </td>
        `;
      }).join('');

      return `
        <tr ondblclick="openOrgEditModal('${nikKey}')" title="Klik dua kali untuk mengedit data user" class="hover:bg-[#EBF4FF] cursor-pointer select-none">
          <td style="width:32px;min-width:32px;max-width:32px;left:0;" class="qorg-freeze-td border-r border-slate-200 text-center font-bold text-slate-600">${idx + 1}</td>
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
    const accessCols = getDynamicMenuAccessCols();
    const sheetData = [
      ['No', ...ORG_TBL_COLS.map(c => c.label), ...accessCols.map(c => c.label)],
      ...orgTblFiltered.map((row, i) => {
        const posVal = readColVal(row, ['position', 'Position']);
        const p = row._perms || getDefaultPermsForPos(posVal);
        return [
          i + 1,
          ...ORG_TBL_COLS.map(c => readColVal(row, c.keys)),
          ...accessCols.map(col => {
            if (col.type === 'scope') return p.scope || '';
            if (col.type === 'status') return p.status || 'ACTIVE';
            const allowed = p[col.key] !== undefined ? Boolean(p[col.key]) : getDefaultPermValueForKey(col.key, posVal);
            return allowed ? 'YES' : 'NO';
          })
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
    window.stopOrgTeamAutoplay(true, true);
    playOrgWakeupSound();
    ensureOrgEditModalInjected();
    syncOrgChartThemeMode();
    document.getElementById('orgEditForm')?.reset();
    document.getElementById('editOrgOriginalNik').value = '';
    const titleEl = document.getElementById('orgEditModalTitle');
    if (titleEl) titleEl.textContent = '➕ Tambah User Baru Organization Structure';
    renderEditModalAccessFields(null, '');
    document.getElementById('orgEditModal').classList.remove('hidden');
  };

  window.openOrgEditModal = function(nik) {
    if (!canCurrentUserEditOrg()) return;
    window.stopOrgTeamAutoplay(true, true);
    playOrgWakeupSound();
    ensureOrgEditModalInjected();
    syncOrgChartThemeMode();
    const row = orgTblRaw.find(u => readColVal(u, ['nik', 'Nik']) === String(nik));
    if (!row) return;

    const titleEl = document.getElementById('orgEditModalTitle');
    if (titleEl) titleEl.textContent = '✏️ Edit Data Organization Structure';

    const posVal = readColVal(row, ['position', 'Position']);

    document.getElementById('editOrgOriginalNik').value = readColVal(row, ['nik', 'Nik']);
    document.getElementById('editOrgNik').value = readColVal(row, ['nik', 'Nik']);
    document.getElementById('editOrgNameSr').value = readColVal(row, ['name_sr', 'name', 'Name']);
    document.getElementById('editOrgAmo').value = readColVal(row, ['amo', 'Amo']);
    document.getElementById('editOrgWh').value = readColVal(row, ['wh', 'Wh']);
    document.getElementById('editOrgChanel').value = readColVal(row, ['chanel', 'channel', 'ch', 'CH']).toUpperCase();
    document.getElementById('editOrgPosition').value = posVal;
    document.getElementById('editOrgRegion').value = readColVal(row, ['region', 'Region']);
    document.getElementById('editOrgUnit').value = readColVal(row, ['unit', 'UNIT']).toUpperCase();
    document.getElementById('editOrgNikLeader').value = readColVal(row, ['nik_leader', 'Nik Leader', 'nikLeader']);
    document.getElementById('editOrgLeader').value = readColVal(row, ['leader', 'Leader']);
    document.getElementById('editOrgNikDriver').value = readColVal(row, ['nik_driver', 'Nik Driver', 'nikDriver']);
    document.getElementById('editOrgDriver').value = readColVal(row, ['driver', 'Driver']);
    document.getElementById('editOrgInOut').value = readColVal(row, ['in_out', 'IN-OUT', 'inOut']).toUpperCase() || '';
    document.getElementById('editOrgWhatsapp').value = readColVal(row, ['sr_whatsapp', 'whatsapp', 'Whatsapp']);
    document.getElementById('editOrgLoginDate').value = readColVal(row, ['login_date', 'Login Date', 'loginDate']);
    document.getElementById('editOrgDeviceReg').value = readColVal(row, ['device_registration', 'Device Registration', 'deviceRegistration']);
    document.getElementById('editOrgLoginLocation').value = readColVal(row, ['login_location', 'Login Location', 'loginLocation']);
    document.getElementById('editOrgProfileUrl').value = readColVal(row, ['profile_url', 'Profile', 'profileUrl']);
    document.getElementById('editOrgFaceDescriptor').value = readColVal(row, ['face_descriptor', 'Face_Descriptor', 'Face Descriptor', 'faceDescriptor']);

    renderEditModalAccessFields(row._perms, posVal);
    document.getElementById('orgEditModal').classList.remove('hidden');
  };

  window.closeOrgEditModal = function() {
    playOrgWakeupSound();
    document.getElementById('orgEditModal')?.classList.add('hidden');
    scheduleIdleAutoplayResume();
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
      sr_whatsapp: document.getElementById('editOrgWhatsapp').value.trim(),
      login_date: document.getElementById('editOrgLoginDate').value.trim(),
      device_registration: document.getElementById('editOrgDeviceReg').value.trim(),
      login_location: document.getElementById('editOrgLoginLocation').value.trim(),
      profile_url: document.getElementById('editOrgProfileUrl').value.trim(),
      face_descriptor: (document.getElementById('editOrgFaceDescriptor')?.value || '').trim()
    };

    const updatedPerms = {
      scope: document.getElementById('editOrgScope')?.value || 'OWN REG',
      status: document.getElementById('editOrgStatus')?.value || 'ACTIVE'
    };
    document.querySelectorAll('#editOrgAccessContainer [data-edit-perm-key]').forEach(cb => {
      const k = cb.getAttribute('data-edit-perm-key');
      if (k) updatedPerms[k] = Boolean(cb.checked);
    });

    const isNewUser = !payload.originalNik;
    const d1Endpoint = isNewUser ? 'https://ktng.asia/api/org-structure/add' : 'https://ktng.asia/api/org-structure/update';
    const gsAction = isNewUser ? 'addOrgRow' : 'updateOrgRow';

    try {
      const savedPerms = loadSavedPerms();
      if (payload.nik) {
        savedPerms[payload.nik] = { ...(savedPerms[payload.nik] || {}), ...updatedPerms };
        try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(savedPerms)); } catch (_) {}
      }

      if (typeof callAppsScript === 'function') {
        await callAppsScript({ action: gsAction, data: JSON.stringify(payload) }).catch(() => {});
      }

      await fetch(d1Endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});

      await fetch('https://ktng.asia/api/org-structure/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: savedPerms })
      }).catch(() => {});

      if (typeof window.applyCurrentUserAccessControls === 'function') {
        window.applyCurrentUserAccessControls();
      }

      window.closeOrgEditModal();
      await window.runOrgTableInquiry(false, false);

      setSaveAccessDirty(false);

      if (document.getElementById('tab-org-chart')?.classList.contains('flex')) {
        await window.loadAndRenderOrgChart(true);
      }
      if (typeof showToast === 'function') {
        showToast(isNewUser ? 'User baru & hak akses ditambahkan!' : 'Semua data & hak akses diperbarui!', 'success');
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
      bindOrgThemeSyncWatcher();
      syncOrgChartThemeMode();
      setSaveAccessDirty(false);
    });
  } else {
    bindGlobalModuleActionAudio();
    bindOrgThemeSyncWatcher();
    syncOrgChartThemeMode();
    setSaveAccessDirty(false);
  }
})();
