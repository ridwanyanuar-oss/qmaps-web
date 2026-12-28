// =========================================================================
// QMAPS EXTENSION MODULE: ADVANCED AUTOMATIC HUMAN INTELLIGENCE & AURA HUD
// Non-destructive drop-in module for js/face-auth.js
// ZERO Forms | ZERO Manual Input | ZERO Paid API | 100% Local Processing
// =========================================================================
(function () {
  if (window.__QMAPS_INTEL_HUD_LOADED__) return;
  window.__QMAPS_INTEL_HUD_LOADED__ = true;

  const SCAN_STEPS = [
    'SYSTEM INITIALIZATION',
    'CAMERA ACTIVATION',
    'FACIAL RECOGNITION',
    '3D FACIAL MAPPING',
    'BIOLOGICAL SIGNAL ANALYSIS',
    'HUMAN ANATOMY VISUALIZATION',
    'HORMONAL SYSTEM VISUALIZATION',
    'DNA & CHROMOSOME VISUALIZATION',
    'NEURAL NETWORK VISUALIZATION',
    'AURA GENERATION',
    'HUMAN INTELLIGENCE ANALYSIS',
    'LIFE TRAJECTORY VISUALIZATION',
    'FINAL SCANNING REPORT'
  ];

  const AURA_SPECTRUM = {
    BLUE:   { hex: '#38bdf8', rgba: 'rgba(56, 189, 248, 0.55)', label: 'Calmness' },
    RED:    { hex: '#f43f5e', rgba: 'rgba(244, 63, 94, 0.55)',  label: 'Energy' },
    PURPLE: { hex: '#a855f7', rgba: 'rgba(168, 85, 247, 0.55)', label: 'Creativity' },
    GREEN:  { hex: '#10b981', rgba: 'rgba(16, 185, 129, 0.55)', label: 'Balance' },
    GOLD:   { hex: '#f59e0b', rgba: 'rgba(245, 158, 11, 0.55)', label: 'Ambition' },
    WHITE:  { hex: '#f8fafc', rgba: 'rgba(248, 250, 252, 0.55)',label: 'Clarity' }
  };

  let state = {
    activeModal: null,
    stepIdx: 0,
    stepTimer: null,
    rafId: null,
    holoCanvas: null,
    holoCtx: null,
    panelOpen: false,
    activeTab: 'bio',
    currentAuraKey: 'BLUE',
    movementEnergy: 0,
    trackingFrames: 0,
    visibleFrames: 0,
    lastBoxCenter: null,
    lastScanReport: null,
    particles: [],
    impulses: []
  };

  // =========================================================================
  // 1. INJECT CSS FUTURISTIK (RESPONSIVE DESKTOP & MOBILE)
  // =========================================================================
  function injectIntelStyles() {
    if (document.getElementById('qmapsIntelHudStyles')) return;
    const style = document.createElement('style');
    style.id = 'qmapsIntelHudStyles';
    style.textContent = `
      /* Aura Field + Hormonal + Neural Canvas di atas Hologram Tubuh */
      #faIntelHoloCanvas {
        position: absolute;
        inset: -14px;
        width: calc(100% + 28px);
        height: calc(100% + 28px);
        pointer-events: none;
        z-index: 4;
      }

      /* Progress Bar 13-Tahap Otomatis di Tengah Header Atas (tidak menumpuk banner) */
      #faIntelSeqBar {
        position: fixed;
        top: 12px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 12px;
        border-radius: 9999px;
        background: rgba(2, 6, 23, 0.84);
        border: 1px solid rgba(56, 189, 248, 0.45);
        backdrop-filter: blur(8px);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #e0f2fe;
        box-shadow: 0 0 18px rgba(14, 165, 233, 0.25);
        pointer-events: none;
        max-width: calc(100vw - 380px);
        white-space: nowrap;
      }
      #faIntelSeqTrack {
        width: 72px;
        height: 4px;
        border-radius: 9999px;
        background: rgba(148, 163, 184, 0.25);
        overflow: hidden;
      }
      #faIntelSeqFill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #0ea5e9, #34d399);
        transition: width 0.35s ease;
      }

      /* Tombol Toggle Dashboard Kanan Bawah */
      #faIntelToggleBtn {
        position: fixed;
        right: 16px;
        bottom: 42px;
        z-index: 15;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 10px;
        background: rgba(2, 6, 23, 0.88);
        border: 1px solid rgba(56, 189, 248, 0.72);
        color: #e0f2fe;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 900;
        letter-spacing: 0.08em;
        cursor: pointer;
        box-shadow: 0 0 20px rgba(14, 165, 233, 0.35);
        backdrop-filter: blur(8px);
        transition: all 0.2s ease;
      }
      #faIntelToggleBtn:hover {
        background: rgba(14, 165, 233, 0.35);
        border-color: #bae6fd;
      }

      /* Expandable Advanced HUD Drawer */
      #faIntelDrawer {
        position: fixed;
        right: 16px;
        bottom: 84px;
        z-index: 15;
        width: min(410px, calc(100vw - 32px));
        max-height: min(68vh, 520px);
        display: flex;
        flex-direction: column;
        border-radius: 14px;
        background: rgba(2, 6, 23, 0.94);
        border: 1px solid rgba(56, 189, 248, 0.55);
        box-shadow: 0 0 40px rgba(2, 132, 199, 0.4);
        backdrop-filter: blur(14px);
        color: #e0f2fe;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        overflow: hidden;
        opacity: 0;
        visibility: hidden;
        transform: translateY(12px) scale(0.97);
        transition: all 0.25s ease;
      }
      #faIntelDrawer.is-open {
        opacity: 1;
        visibility: visible;
        transform: translateY(0) scale(1);
      }
      .qi-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 12px;
        border-bottom: 1px solid rgba(56, 189, 248, 0.3);
        background: rgba(12, 44, 77, 0.45);
      }
      .qi-title {
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 0.14em;
        color: #bae6fd;
      }
      .qi-close {
        background: transparent;
        border: none;
        color: #cbd5e1;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
      }
      .qi-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        padding: 8px 10px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      }
      .qi-tab {
        font-size: 8.5px;
        font-weight: 800;
        padding: 4px 7px;
        border-radius: 6px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(15, 23, 42, 0.7);
        color: #94a3b8;
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .qi-tab.is-active {
        color: #f0f9ff;
        border-color: #38bdf8;
        background: rgba(14, 165, 233, 0.32);
      }
      .qi-body {
        padding: 10px 12px;
        overflow-y: auto;
        font-size: 9.5px;
        line-height: 1.45;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .qi-card {
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(15, 23, 42, 0.75);
        border: 1px solid rgba(56, 189, 248, 0.22);
      }
      .qi-card-title {
        font-size: 9px;
        font-weight: 900;
        letter-spacing: 0.08em;
        color: #7dd3fc;
        margin-bottom: 4px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .qi-badge {
        font-size: 7.5px;
        padding: 1px 5px;
        border-radius: 9999px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        color: #cbd5e1;
        white-space: nowrap;
      }
      .qi-badge.is-actual { border-color: #34d399; color: #6ee7b7; }
      .qi-badge.is-exp    { border-color: #fbbf24; color: #fde68a; }
      .qi-badge.is-art    { border-color: #c084fc; color: #e9d5ff; }
      .qi-badge.is-none   { border-color: #fb7185; color: #fda4af; }
      .qi-row {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 2px 0;
        border-bottom: 1px dashed rgba(148, 163, 184, 0.14);
      }
      .qi-row:last-child { border-bottom: none; }
      .qi-note {
        font-size: 8px;
        color: #94a3b8;
        margin-top: 4px;
        line-height: 1.35;
      }
      .qi-footer {
        padding: 8px 12px;
        border-top: 1px solid rgba(56, 189, 248, 0.25);
        display: flex;
        gap: 6px;
      }
      .qi-export-btn {
        flex: 1;
        padding: 7px 10px;
        border-radius: 8px;
        border: 1px solid #34d399;
        background: linear-gradient(90deg, rgba(16, 185, 129, 0.35), rgba(14, 165, 233, 0.35));
        color: #ecfdf5;
        font-family: inherit;
        font-size: 9px;
        font-weight: 900;
        letter-spacing: 0.08em;
        cursor: pointer;
      }
      .qi-export-btn:hover { filter: brightness(1.15); }
      .qi-dna-box {
        width: 100%;
        height: 82px;
        display: block;
      }
      @media (max-width: 768px) {
        #faIntelSeqBar { top: 48px; max-width: 92vw; font-size: 8px; }
        #faIntelSeqTrack { width: 42px; }
        #faIntelToggleBtn { right: 10px; bottom: 38px; font-size: 8.5px; padding: 6px 9px; }
        #faIntelDrawer { right: 10px; bottom: 76px; width: calc(100vw - 20px); max-height: 60vh; }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 2. PEMBACAAN METRIK AKTUAL DARI DOM EXISTING (TANPA ANGKA RANDOM!)
  // =========================================================================
  function readExistingMetrics() {
    const txt = (id) => (document.getElementById(id)?.textContent || '').trim();
    const bpmText = txt('faHeartBpmVal');
    const bpm = /^\d+$/.test(bpmText) ? Number(bpmText) : null;
    const sharp = txt('faChipSharp').replace('SHARP:', '').trim() || 'WAIT';
    const glare = txt('faChipGlare').replace('GLARE:', '').trim() || 'WAIT';
    const blink = txt('faChipBlink').replace('BLINK:', '').trim() || '0';
    const sym = txt('faChipSym').replace('SYM:', '').trim() || '--%';
    const dist = txt('faChipDist').replace('DIST:', '').trim() || '--CM';
    const match = txt('faChipMatch').replace('MATCH:', '').trim() || '--%';
    const age = txt('faEstAgeVal') || '-- THN';
    const gender = txt('faEstGenderVal') || 'WAIT';
    const hrv = txt('faVitalStressVal') || 'WAIT';
    const resp = txt('faVitalRespVal') || '-- RPM';
    const fatigue = txt('faVitalFatigueVal') || 'ALERT';
    const bodyFat = txt('faBodyFatVal') || '--%';
    const bodyWater = txt('faBodyWaterVal') || '--%';
    const panelVisible = Boolean(document.getElementById('faVitalsHeartPanel')?.classList.contains('is-visible'));

    // Hitung stabilitas tracking aktual dari rasio frame wajah terlihat
    const stabilityPct = state.trackingFrames > 0
      ? Math.round((state.visibleFrames / state.trackingFrames) * 100)
      : 0;

    return {
      bpm, sharp, glare, blink, sym, dist, match,
      age, gender, hrv, resp, fatigue, bodyFat, bodyWater,
      panelVisible, stabilityPct
    };
  }

  // Tentukan warna aura secara deterministik dari metrik visual aktual
  function resolveAuraKey(m) {
    if (!m.panelVisible) return 'BLUE';
    if (m.glare === 'CLEAR' && m.sharp === 'HIGH' && m.stabilityPct >= 85) return 'WHITE';
    if (m.bpm && m.bpm >= 95) return 'RED';
    if (m.sharp === 'HIGH' && m.bpm && m.bpm >= 60 && m.bpm <= 76) return 'BLUE';
    if (m.bpm && m.bpm > 76 && m.bpm < 95 && m.glare === 'CLEAR') return 'GREEN';
    if (m.sharp === 'MED') return 'PURPLE';
    return 'GOLD';
  }

  // =========================================================================
  // 3. CANVAS OVERLAY: AURA + ENDOKRIN/HORMON + NEURAL IMPULSE
  // =========================================================================
  function initHoloParticles() {
    state.particles = [];
    for (let i = 0; i < 24; i++) {
      state.particles.push({
        lane: i % 3, // 0: tengah (arteri), 1: kiri, 2: kanan
        t: i / 24,
        speed: 0.004 + (i % 4) * 0.0014,
        kind: i % 5 // 5 hormon
      });
    }
    state.impulses = [];
    for (let i = 0; i < 8; i++) {
      state.impulses.push({
        side: i % 2 === 0 ? -1 : 1,
        t: i / 8,
        speed: 0.011 + (i % 3) * 0.003
      });
    }
  }

  function drawHoloIntelOverlay(timeSec) {
    const c = state.holoCanvas;
    const ctx = state.holoCtx;
    if (!c || !ctx) return;

    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);

    const m = readExistingMetrics();
    state.trackingFrames++;
    if (m.panelVisible) state.visibleFrames++;
    state.currentAuraKey = resolveAuraKey(m);
    const aura = AURA_SPECTRUM[state.currentAuraKey];

    if (!m.panelVisible) return;

    const cx = w / 2;
    const cy = h / 2;

    // 1. AURA ENERGY FIELD (ARTISTIC VISUALIZATION)
    const pulse = 0.88 + Math.sin(timeSec * 2.1) * 0.12;
    const auraGrad = ctx.createRadialGradient(cx, cy, w * 0.12, cx, cy, w * 0.49 * pulse);
    auraGrad.addColorStop(0, 'rgba(0,0,0,0)');
    auraGrad.addColorStop(0.55, aura.rgba.replace('0.55', '0.18'));
    auraGrad.addColorStop(0.85, aura.rgba.replace('0.55', '0.32'));
    auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = aura.rgba.replace('0.55', '0.45');
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.34 * pulse, h * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 2. NEURAL IMPULSE (Otak -> Tulang Belakang -> Anggota Tubuh)
    ctx.save();
    const brainY = h * 0.14;
    const spineBottomY = h * 0.56;
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, brainY);
    ctx.lineTo(cx, spineBottomY);
    ctx.stroke();

    // Titik otak bercahaya
    ctx.fillStyle = '#38bdf8';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(cx, brainY, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Impuls listrik bergerak dari otak ke seluruh tubuh
    state.impulses.forEach(imp => {
      imp.t = (imp.t + imp.speed) % 1;
      const y = brainY + imp.t * (h * 0.72);
      const spread = imp.t < 0.25 ? 0 : (imp.t < 0.55 ? imp.side * (imp.t - 0.25) * 85 : imp.side * 12);
      const x = cx + spread;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // 3. HORMONAL & ENDOCRINE MOLECULES (NOT MEASURED - ANATOMICAL VISUALIZATION)
    const hormoneColors = ['#f43f5e', '#f59e0b', '#38bdf8', '#a855f7', '#10b981'];
    // Titik kelenjar adrenal (simbolis di area pinggang)
    ctx.save();
    ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(cx - 10, h * 0.44, 2.3, 0, Math.PI * 2);
    ctx.arc(cx + 10, h * 0.44, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Molekul hormon bergerak di jalur pembuluh darah
    state.particles.forEach(p => {
      p.t = (p.t + p.speed) % 1;
      const laneOffset = p.lane === 0 ? 0 : (p.lane === 1 ? -14 : 14);
      const wave = Math.sin(p.t * Math.PI * 4 + timeSec) * 4;
      const x = cx + laneOffset + wave;
      const y = h * 0.16 + p.t * (h * 0.72);
      ctx.fillStyle = hormoneColors[p.kind];
      ctx.shadowColor = hormoneColors[p.kind];
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // Mini DNA & Chromosome 3D-style Canvas di dalam drawer
  function drawMiniDnaCanvas(timeSec) {
    const c = document.getElementById('qiDnaCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);

    // Helix horizontal berputar
    const steps = 26;
    const dx = (w - 90) / steps;
    const cy = h / 2;
    for (let i = 0; i < steps; i++) {
      const x = 14 + i * dx;
      const ph = timeSec * 2.2 + i * 0.45;
      const y1 = cy + Math.sin(ph) * 20;
      const y2 = cy - Math.sin(ph) * 20;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(x, y1, Math.cos(ph) > 0 ? 2.6 : 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(x, y2, Math.cos(ph) < 0 ? 2.6 : 1.7, 0, Math.PI * 2); ctx.fill();
    }

    // Skema Kromosom X (simbolis)
    const kx = w - 40;
    const ky = cy;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(kx - 10, ky - 22); ctx.quadraticCurveTo(kx, ky, kx + 10, ky + 22);
    ctx.moveTo(kx + 10, ky - 22); ctx.quadraticCurveTo(kx, ky, kx - 10, ky + 22);
    ctx.stroke();
    ctx.font = '700 8px ui-monospace, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('CHR (SIM)', kx - 20, h - 4);
  }

  // =========================================================================
  // 4. RENDER EXPANDABLE DASHBOARD PANELS & EXPORT REPORT
  // =========================================================================
  function buildReportObject() {
    const m = readExistingMetrics();
    const aura = AURA_SPECTRUM[state.currentAuraKey];
    return {
      system: 'QMAPS MICRO SCANNING SYSTEM — AUTOMATIC HUMAN INTELLIGENCE & AURA ANALYZER',
      timestamp: new Date().toISOString(),
      privacy: 'Processed locally in browser. No biometric data uploaded by this module.',
      biological_analysis: {
        tracking_stability_pct: { value: m.stabilityPct, type: 'ACTUAL MEASUREMENT' },
        image_sharpness: { value: m.sharp, type: 'ACTUAL MEASUREMENT' },
        lighting_glare: { value: m.glare, type: 'ACTUAL MEASUREMENT' },
        blink_frequency: { value: m.blink, type: 'ACTUAL MEASUREMENT' },
        facial_symmetry: { value: m.sym, type: 'ACTUAL MEASUREMENT' },
        camera_distance: { value: m.dist, type: 'EXPERIMENTAL ESTIMATION' },
        heart_rate_rppg_bpm: { value: m.bpm ?? 'N/A', type: 'EXPERIMENTAL ESTIMATION (NON-MEDICAL)' },
        respiration_est: { value: m.resp, type: 'EXPERIMENTAL ESTIMATION (NON-MEDICAL)' },
        age_estimation_ai: { value: m.age, type: 'EXPERIMENTAL ESTIMATION' },
        gender_estimation_ai: { value: m.gender, type: 'EXPERIMENTAL ESTIMATION' }
      },
      aura_visualization: {
        color: state.currentAuraKey,
        meaning: aura.label,
        type: 'ARTISTIC VISUALIZATION',
        note: 'Derived algorithmically from visual/lighting/stability metrics, not supernatural energy.'
      },
      hormonal_system: {
        status: 'NOT MEASURED',
        visualized_organs: ['Adrenal Glands', 'Endocrine System'],
        visualized_molecules: ['Adrenaline', 'Cortisol', 'Testosterone', 'Dopamine', 'Serotonin']
      },
      dna_and_chromosome: {
        genetic_data: 'NOT MEASURED',
        note: 'Camera scanning cannot read DNA, chromosomes, ancestry, or mutations.'
      },
      neural_intelligence: {
        status: 'SIMULATION ONLY (NOT EEG/BRAIN MEASUREMENT)'
      },
      human_profile: {
        iq_personality_morality: 'NOT ASSESSED',
        note: 'No psychological conclusions are inferred from facial features.'
      },
      life_trajectory: {
        type: 'GENERAL SCENARIO (NOT PERSONAL PREDICTION)',
        horizons: ['1 YEAR', '3 YEARS', '5 YEARS'],
        scenarios: ['OPTIMISTIC FUTURE', 'REALISTIC FUTURE', 'CHALLENGING FUTURE']
      }
    };
  }

  function exportFullReport() {
    const report = buildReportObject();
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `QMAPS-SCAN-REPORT-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function renderTabContent(tab) {
    const body = document.getElementById('qiDrawerBody');
    if (!body) return;
    const m = readExistingMetrics();
    const aura = AURA_SPECTRUM[state.currentAuraKey];

    if (tab === 'bio') {
      body.innerHTML = `
        <div class="qi-card">
          <div class="qi-card-title">HUMAN BIOLOGICAL PROFILE <span class="qi-badge is-actual">ACTUAL / EXP</span></div>
          <div class="qi-row"><span>Tracking Stability</span><strong>${m.stabilityPct}%</strong></div>
          <div class="qi-row"><span>Image Sharpness</span><strong>${m.sharp}</strong></div>
          <div class="qi-row"><span>Lighting / Glare</span><strong>${m.glare}</strong></div>
          <div class="qi-row"><span>Blink Frequency</span><strong>${m.blink}</strong></div>
          <div class="qi-row"><span>Distance (Est)</span><strong>${m.dist}</strong></div>
          <div class="qi-row"><span>Heart Rate (rPPG)</span><strong>${m.bpm ?? '--'} BPM</strong></div>
          <div class="qi-row"><span>Respiration (Est)</span><strong>${m.resp}</strong></div>
          <div class="qi-row"><span>Age / Gender (AI)</span><strong>${m.age} • ${m.gender}</strong></div>
          <div class="qi-note">rPPG, usia, dan gender bersifat EXPERIMENTAL ESTIMATION (non-medis).</div>
        </div>
        <div class="qi-card">
          <div class="qi-card-title">SCANNING CONFIDENCE & RELIABILITY <span class="qi-badge is-actual">LIVE</span></div>
          <div class="qi-row"><span>Face Match</span><strong>${m.match}</strong></div>
          <div class="qi-row"><span>Signal Quality</span><strong>${m.sharp === 'HIGH' && m.glare === 'CLEAR' ? 'HIGH' : 'MODERATE'}</strong></div>
          <div class="qi-row"><span>Data Reliability</span><strong>${m.stabilityPct >= 80 ? 'STABLE' : 'ADJUSTING'}</strong></div>
        </div>
      `;
    } else if (tab === 'aura') {
      body.innerHTML = `
        <div class="qi-card">
          <div class="qi-card-title">AURA VISUALIZATION <span class="qi-badge is-art">ARTISTIC</span></div>
          <div class="qi-row"><span>Active Spectrum</span><strong style="color:${aura.hex};">${state.currentAuraKey} (${aura.label})</strong></div>
          <div class="qi-row"><span>Trigger Basis</span><strong>Lighting, Sharpness & Stability</strong></div>
          <div class="qi-note">Spektrum: BLUE (Calmness), RED (Energy), PURPLE (Creativity), GREEN (Balance), GOLD (Ambition), WHITE (Clarity). Visualisasi simbolis, bukan energi supranatural.</div>
        </div>
      `;
    } else if (tab === 'hormone') {
      body.innerHTML = `
        <div class="qi-card">
          <div class="qi-card-title">HORMONAL & ENDOCRINE SYSTEM <span class="qi-badge is-none">NOT MEASURED</span></div>
          <div class="qi-row"><span>Adrenal Glands</span><strong>ANATOMY ACTIVE</strong></div>
          <div class="qi-row"><span>Adrenaline / Cortisol</span><strong>NOT MEASURED</strong></div>
          <div class="qi-row"><span>Testosterone</span><strong>NOT MEASURED</strong></div>
          <div class="qi-row"><span>Dopamine / Serotonin</span><strong>NOT MEASURED</strong></div>
          <div class="qi-note">Visualisasi molekul aktif pada hologram tubuh. Kamera tidak dapat mengukur kadar hormon tanpa uji laboratorium.</div>
        </div>
      `;
    } else if (tab === 'dna') {
      body.innerHTML = `
        <div class="qi-card">
          <div class="qi-card-title">DNA & CHROMOSOME <span class="qi-badge is-none">NOT MEASURED</span></div>
          <canvas id="qiDnaCanvas" class="qi-dna-box" width="360" height="82"></canvas>
          <div class="qi-row"><span>Genetic Data</span><strong>NOT MEASURED</strong></div>
          <div class="qi-row"><span>Ancestry / Mutations</span><strong>NOT AVAILABLE</strong></div>
          <div class="qi-note">Animasi heliks & kromosom hanya visualisasi edukatif/artistik.</div>
        </div>
      `;
    } else if (tab === 'neural') {
      body.innerHTML = `
        <div class="qi-card">
          <div class="qi-card-title">NEURAL INTELLIGENCE <span class="qi-badge is-art">SIMULATION</span></div>
          <div class="qi-row"><span>Brain-to-Body Impulse</span><strong>ANIMATED ON HOLOGRAM</strong></div>
          <div class="qi-row"><span>EEG / Brain Activity</span><strong>NOT MEASURED</strong></div>
          <div class="qi-row"><span>IQ / Personality / Morality</span><strong>NOT ASSESSED</strong></div>
          <div class="qi-note">Tidak ada kesimpulan kecerdasan atau karakter psikologis yang diambil dari wajah.</div>
        </div>
      `;
    } else if (tab === 'future') {
      body.innerHTML = `
        <div class="qi-card">
          <div class="qi-card-title">LIFE TRAJECTORY <span class="qi-badge is-exp">GENERAL SCENARIO</span></div>
          <div class="qi-row"><span>1 YEAR — Optimistic</span><strong>Fokus skill & kebiasaan stabil</strong></div>
          <div class="qi-row"><span>1 YEAR — Realistic</span><strong>Progres bertahap & adaptasi</strong></div>
          <div class="qi-row"><span>1 YEAR — Challenging</span><strong>Evaluasi ulang prioritas</strong></div>
          <div class="qi-row"><span>3–5 YEARS — Optimistic</span><strong>Ekspansi karier & finansial</strong></div>
          <div class="qi-row"><span>3–5 YEARS — Realistic</span><strong>Keseimbangan & konsistensi</strong></div>
          <div class="qi-row"><span>3–5 YEARS — Challenging</span><strong>Resiliensi menghadapi risiko</strong></div>
          <div class="qi-note">GENERAL SCENARIO: Bukan prediksi personal masa depan dari wajah.</div>
        </div>
      `;
    }
  }

  // =========================================================================
  // 5. OTOMATIS PASANG KE MODAL #qmapsFaceAuthModal
  // =========================================================================
  function mountIntoModal(modalEl) {
    if (!modalEl || modalEl.dataset.qiMounted === '1') return;
    modalEl.dataset.qiMounted = '1';
    state.activeModal = modalEl;
    state.stepIdx = 0;
    state.trackingFrames = 0;
    state.visibleFrames = 0;
    initHoloParticles();

    // A. Sequence Progress Bar (13 Tahap Otomatis)
    const seqBar = document.createElement('div');
    seqBar.id = 'faIntelSeqBar';
    seqBar.innerHTML = `
      <span id="faIntelSeqText">1/13 ${SCAN_STEPS[0]}</span>
      <div id="faIntelSeqTrack"><div id="faIntelSeqFill"></div></div>
    `;
    modalEl.appendChild(seqBar);

    // B. Overlay Canvas di atas Hologram Tubuh (#faBodyHoloCol)
    const holoCol = modalEl.querySelector('#faBodyHoloCol');
    if (holoCol) {
      const c = document.createElement('canvas');
      c.id = 'faIntelHoloCanvas';
      c.width = 156;
      c.height = 246;
      holoCol.appendChild(c);
      state.holoCanvas = c;
      state.holoCtx = c.getContext('2d');
    }

    // C. Tombol & Expandable Advanced HUD Drawer
    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'faIntelToggleBtn';
    toggleBtn.type = 'button';
    toggleBtn.textContent = '◈ INTEL & AURA HUD';
    modalEl.appendChild(toggleBtn);

    const drawer = document.createElement('div');
    drawer.id = 'faIntelDrawer';
    drawer.innerHTML = `
      <div class="qi-header">
        <span class="qi-title">ADVANCED HUMAN INTELLIGENCE HUD</span>
        <button type="button" class="qi-close" id="qiCloseBtn">✕</button>
      </div>
      <div class="qi-tabs">
        <button type="button" class="qi-tab is-active" data-tab="bio">BIO PROFILE</button>
        <button type="button" class="qi-tab" data-tab="aura">AURA</button>
        <button type="button" class="qi-tab" data-tab="hormone">HORMON</button>
        <button type="button" class="qi-tab" data-tab="dna">DNA</button>
        <button type="button" class="qi-tab" data-tab="neural">NEURAL</button>
        <button type="button" class="qi-tab" data-tab="future">TRAJECTORY</button>
      </div>
      <div id="qiDrawerBody" class="qi-body"></div>
      <div class="qi-footer">
        <button type="button" class="qi-export-btn" id="qiExportBtn">⬇ EXPORT FULL SCANNING REPORT</button>
      </div>
    `;
    modalEl.appendChild(drawer);

    toggleBtn.addEventListener('click', () => {
      state.panelOpen = !state.panelOpen;
      drawer.classList.toggle('is-open', state.panelOpen);
      if (state.panelOpen) renderTabContent(state.activeTab);
    });
    drawer.querySelector('#qiCloseBtn').addEventListener('click', () => {
      state.panelOpen = false;
      drawer.classList.remove('is-open');
    });
    drawer.querySelector('#qiExportBtn').addEventListener('click', exportFullReport);
    drawer.querySelectorAll('.qi-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        drawer.querySelectorAll('.qi-tab').forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.activeTab = btn.dataset.tab;
        renderTabContent(state.activeTab);
      });
    });

    // D. Jalankan urutan 13 tahap otomatis
    if (state.stepTimer) clearInterval(state.stepTimer);
    state.stepTimer = setInterval(() => {
      if (!document.getElementById('qmapsFaceAuthModal')) {
        cleanup();
        return;
      }
      if (state.stepIdx < SCAN_STEPS.length - 1) {
        state.stepIdx++;
      }
      const txtEl = document.getElementById('faIntelSeqText');
      const fillEl = document.getElementById('faIntelSeqFill');
      if (txtEl) txtEl.textContent = `${state.stepIdx + 1}/13 ${SCAN_STEPS[state.stepIdx]}`;
      if (fillEl) fillEl.style.width = `${Math.round(((state.stepIdx + 1) / SCAN_STEPS.length) * 100)}%`;
      if (state.panelOpen && state.activeTab === 'bio') renderTabContent('bio');
    }, 1150);

    // E. Loop Animasi Sinkron (Aura + Hormon + Neural + Mini DNA)
    let lastTabTick = 0;
    const tick = (nowTs) => {
      if (!document.getElementById('qmapsFaceAuthModal')) {
        cleanup();
        return;
      }
      const timeSec = (nowTs || performance.now()) * 0.001;
      drawHoloIntelOverlay(timeSec);
      if (state.panelOpen && state.activeTab === 'dna') drawMiniDnaCanvas(timeSec);
      if (state.panelOpen && state.activeTab === 'aura' && nowTs - lastTabTick > 900) {
        lastTabTick = nowTs;
        renderTabContent('aura');
      }
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  }

  function cleanup() {
    if (state.stepTimer) { clearInterval(state.stepTimer); state.stepTimer = null; }
    if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = null; }
    state.activeModal = null;
    state.holoCanvas = null;
    state.holoCtx = null;
    state.panelOpen = false;
  }

  // Pantau kemunculan modal kamera secara otomatis
  injectIntelStyles();
  const observer = new MutationObserver(() => {
    const modal = document.getElementById('qmapsFaceAuthModal');
    if (modal && modal.dataset.qiMounted !== '1') {
      mountIntoModal(modal);
    } else if (!modal && state.activeModal) {
      cleanup();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
