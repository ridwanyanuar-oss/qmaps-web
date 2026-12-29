// =========================================================================
// QMAPS MODULE: ORG CHART VIEW (TRUE SPHERE CLEAR BUBBLES + GRID + POP ALL)
// File: qmaps/js/org-chart-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_ORG_CHART_VIEW_LOADED__) return;
  window.__QMAPS_ORG_CHART_VIEW_LOADED__ = true;

  const IDLE_RESUME_MS = 30000, SLIDE_INTERVAL_MS = 5200;
  let manualZoomMultiplier = 1, currentSlideIdx = 0, presentationDeck = [], orgUsersByNik = new Map();
  let autoplayDelayTimer = null, autoplaySlideTimer = null, idleResumeTimer = null, popTimer = null;
  let autoplayStoppedByUser = false, autoplayManuallyPaused = false, isTransitioning = false, audioCtx = null;
  let bgPointerRaf = null, bgTargetX = 0, bgTargetY = 0, bgCurrentX = 0, bgCurrentY = 0, bgSpotX = 50, bgSpotY = 35;
  let bblRaf = null, bblList = [], bblSparks = [], bblT = 0;

  const api = () => window.__QMAPS_ORG_API__ || {};

  const BUBBLE_CSS = `
    @keyframes qorgBubbleBlowIn{
      0%{opacity:0;transform:scale(.08) translateY(14px)}
      52%{opacity:.96;transform:scale(1.06,.95) translateY(-3px)}
      76%{opacity:1;transform:scale(.97,1.03) translateY(2px)}
      100%{opacity:1;transform:scale(1) translateY(0)}
    }
    @keyframes qorgBubblePopOut{
      0%{opacity:1;transform:scale(1);filter:blur(0)}
      45%{opacity:.82;transform:scale(1.13,.92);filter:blur(.6px)}
      100%{opacity:0;transform:scale(1.42);filter:blur(5px)}
    }
    @keyframes qorgStemReveal{0%,50%{opacity:0;transform:scaleY(0)}100%{opacity:1;transform:scaleY(1)}}
    @keyframes qorgBarReveal{0%,54%{opacity:0;transform:scaleX(0)}100%{opacity:1;transform:scaleX(1)}}
    #qorgBubbleCanvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:22}
    .qorg-blow-in{animation:qorgBubbleBlowIn .82s cubic-bezier(.22,1,.36,1) var(--bd,0ms) both;will-change:transform,opacity}
    .qorg-slide-scaler.is-popping .qorg-sphere-card,
    .qorg-slide-scaler.is-popping .qorg-member-sphere{animation:qorgBubblePopOut .4s ease-out var(--pd,0ms) forwards!important}
    .qorg-slide-scaler.is-popping .qorg-stem-anim,
    .qorg-slide-scaler.is-popping .qorg-bar-anim,
    .qorg-slide-scaler.is-popping .qorg-glass-grid-box,
    .qorg-slide-scaler.is-popping .qorg-full-members-box{opacity:0!important;transition:opacity .24s ease!important}
    .qorg-stem-anim{transform-origin:top center;animation:qorgStemReveal .95s ease-out both}
    .qorg-bar-anim{transform-origin:center center;animation:qorgBarReveal .95s ease-out both}

    /* === CLEAR GLOSSY CRYSTAL GLASS BUBBLES (LIGHT MODE) === */
    #qorgGlassShellRoot .qorg-sphere-card,
    #qorgGlassShellRoot .qorg-member-sphere{
      position:relative!important;overflow:hidden!important;border-radius:50%!important;aspect-ratio:1/1!important;
      display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;text-align:center!important;
      padding:10px!important;box-sizing:border-box!important;cursor:pointer;user-select:none;flex-shrink:0!important;
      backdrop-filter:blur(10px) saturate(112%);-webkit-backdrop-filter:blur(10px) saturate(112%);
      background:
        radial-gradient(circle at 28% 20%,rgba(255,255,255,.92) 0%,rgba(255,255,255,.28) 28%,transparent 52%),
        radial-gradient(circle at 76% 82%,rgba(125,211,252,.28) 0%,rgba(224,242,254,.10) 45%,transparent 70%),
        linear-gradient(145deg,rgba(255,255,255,.46) 0%,rgba(240,249,255,.20) 56%,rgba(255,255,255,.38) 100%)!important;
      border:1.5px solid rgba(255,255,255,.96)!important;
      box-shadow:
        0 10px 24px rgba(15,23,42,.10),
        inset 0 5px 14px rgba(255,255,255,.96),
        inset -6px -10px 18px rgba(125,211,252,.30),
        inset 4px 5px 12px rgba(255,255,255,.72),
        0 0 0 1px rgba(125,211,252,.40)!important;
      transition:transform .2s ease,box-shadow .2s ease!important;
    }
    #qorgGlassShellRoot .qorg-sphere-card::before,
    #qorgGlassShellRoot .qorg-member-sphere::before{
      content:'';position:absolute;top:6%;left:17%;width:48%;height:26%;border-radius:50%;transform:rotate(-24deg);pointer-events:none;
      background:radial-gradient(ellipse at center,rgba(255,255,255,.96) 0%,rgba(255,255,255,.18) 56%,rgba(255,255,255,0) 78%);
    }
    #qorgGlassShellRoot .qorg-sphere-card::after,
    #qorgGlassShellRoot .qorg-member-sphere::after{
      content:'';position:absolute;inset:0;border-radius:50%;pointer-events:none;
      background:
        radial-gradient(circle at 24% 22%,rgba(255,255,255,1) 0 3.5px,transparent 7px),
        radial-gradient(circle at 79% 77%,rgba(255,255,255,.78) 0 6px,transparent 24%);
    }
    #qorgGlassShellRoot .qorg-sphere-card:hover,
    #qorgGlassShellRoot .qorg-member-sphere:hover{
      transform:scale(1.06)!important;
      box-shadow:0 16px 32px rgba(2,132,199,.22),inset 0 5px 16px rgba(255,255,255,1),inset -6px -10px 20px rgba(56,189,248,.42),0 0 0 2px rgba(56,189,248,.75)!important;
    }
    #qorgGlassShellRoot .qorg-sphere-card.is-hero-manager{width:176px;height:176px}
    #qorgGlassShellRoot .qorg-sphere-card.is-hero-leader{width:190px;height:190px}
    #qorgGlassShellRoot .qorg-sphere-card.is-leaders-only-mgr{width:200px;height:200px}
    #qorgGlassShellRoot .qorg-sphere-card.is-leaders-only-item{width:162px;height:162px}
    #qorgGlassShellRoot .qorg-sphere-card.is-branch-leader{width:128px;height:128px}
    #qorgGlassShellRoot .qorg-sphere-card.is-team-member{width:168px;height:168px}
    #qorgGlassShellRoot .qorg-member-sphere{width:92px;height:92px;padding:6px!important}
    #qorgGlassShellRoot .qorg-glass-grid-box,
    #qorgGlassShellRoot .qorg-full-members-box{
      background:rgba(255,255,255,.12)!important;border:1px solid rgba(255,255,255,.45)!important;
      backdrop-filter:blur(4px);box-shadow:inset 0 1px 10px rgba(255,255,255,.32)!important;
    }
    #qorgGlassShellRoot .qorg-full-branch-col{width:200px!important}
    #qorgGlassShellRoot .qorg-full-members-grid{display:grid;grid-template-columns:repeat(2,92px);justify-content:center;gap:6px;width:100%}
    #qorgGlassShellRoot .qorg-team-grid{display:grid;gap:18px;justify-content:center;align-items:center}

    /* === CLEAR GLOSSY CRYSTAL GLASS BUBBLES (DARK MODE) === */
    #qorgGlassShellRoot[data-qorg-theme="dark"] .qorg-sphere-card,
    #qorgGlassShellRoot[data-qorg-theme="dark"] .qorg-member-sphere{
      background:
        radial-gradient(circle at 28% 20%,rgba(255,255,255,.38) 0%,rgba(186,230,253,.14) 30%,transparent 56%),
        radial-gradient(circle at 76% 82%,rgba(56,189,248,.24) 0%,transparent 65%),
        linear-gradient(145deg,rgba(15,23,42,.42) 0%,rgba(30,58,138,.22) 55%,rgba(15,23,42,.48) 100%)!important;
      border:1.5px solid rgba(224,242,254,.68)!important;
      box-shadow:0 12px 26px rgba(2,6,23,.52),inset 0 4px 14px rgba(255,255,255,.36),inset -6px -10px 18px rgba(56,189,248,.32),0 0 0 1px rgba(125,211,252,.36)!important;
    }
    #qorgGlassShellRoot[data-qorg-theme="dark"] .qorg-glass-grid-box,
    #qorgGlassShellRoot[data-qorg-theme="dark"] .qorg-full-members-box{
      background:rgba(15,23,42,.18)!important;border:1px solid rgba(186,230,253,.22)!important;
      box-shadow:inset 0 1px 10px rgba(125,211,252,.08)!important;
    }
  `;

  function injectBubbleStyles() {
    let s = document.getElementById('qmapsOrgBubbleStyles');
    if (!s) { s = document.createElement('style'); s.id = 'qmapsOrgBubbleStyles'; document.head.appendChild(s); }
    s.textContent = BUBBLE_CSS;
  }

  function drawGlassBubble(ctx, b, t) {
    const { x, y, r, phase, blur, alpha, isDrop } = b;
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = Math.max(0, alpha);
    if (blur > 0) ctx.filter = `blur(${blur}px)`;
    if (isDrop) {
      const dg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      dg.addColorStop(0, 'rgba(255,255,255,0.96)'); dg.addColorStop(0.6, 'rgba(186,230,253,0.74)'); dg.addColorStop(1, 'rgba(125,211,252,0.18)');
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = dg; ctx.fill(); ctx.restore(); return;
    }
    const wobX = 1 + Math.sin(t * 1.9 + phase) * 0.03, wobY = 1 - Math.sin(t * 1.9 + phase) * 0.03;
    ctx.scale(wobX, wobY);
    const body = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r);
    body.addColorStop(0, 'rgba(255,255,255,0.03)'); body.addColorStop(0.7, 'rgba(186,230,253,0.08)');
    body.addColorStop(0.92, 'rgba(125,211,252,0.22)'); body.addColorStop(1, 'rgba(255,255,255,0.88)');
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = body; ctx.fill();
    ctx.lineWidth = Math.max(0.8, r * 0.04); ctx.strokeStyle = 'rgba(224,242,254,0.88)'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.beginPath(); ctx.arc(-r * 0.34, -r * 0.38, Math.max(1.2, r * 0.11), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(224,242,254,0.78)'; ctx.beginPath(); ctx.arc(r * 0.38, r * 0.4, Math.max(0.8, r * 0.055), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function emitBurst(cx, cy, count, big = false) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45, spd = (big ? 1.8 : 1.3) + Math.random() * 3.6;
      const isDrop = i % 2 === 0;
      bblSparks.push({ x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - (isDrop ? 1.1 : 0.7), r: isDrop ? 2 + Math.random() * 3.4 : 4.5 + Math.random() * (big ? 10 : 7), phase: Math.random() * 6.28, blur: 0, alpha: 0.94, life: 1, isDrop });
    }
  }

  function spawnPopAllBubbles() {
    const cv = document.getElementById('qorgBubbleCanvas'); if (!cv) return;
    const cvR = cv.getBoundingClientRect();
    document.querySelectorAll('#qorgFitBox .qorg-sphere-card, #qorgFitBox .qorg-member-sphere').forEach(el => {
      const r = el.getBoundingClientRect();
      emitBurst(r.left - cvR.left + r.width / 2, r.top - cvR.top + r.height / 2, r.width > 120 ? 10 : 5, r.width > 120);
    });
    bblList.forEach(b => emitBurst(b.x, b.y, 6, b.r > 24));
    bblList = [];
  }

  function seedAmbientBubbles(w, h) {
    bblList = Array.from({ length: 10 }, (_, i) => {
      const far = i < 4, r = far ? 14 + Math.random() * 20 : 22 + Math.random() * 34;
      return { x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * (far ? 0.3 : 0.55), vy: -(far ? 0.16 + Math.random() * 0.22 : 0.24 + Math.random() * 0.36), r, phase: Math.random() * 6.28, blur: far ? 2 : 0, alpha: far ? 0.36 : 0.62, isDrop: false };
    });
  }

  function stopBubbleCanvas() { if (bblRaf) { cancelAnimationFrame(bblRaf); bblRaf = null; } }
  function startBubbleCanvas() {
    stopBubbleCanvas();
    const cv = document.getElementById('qorgBubbleCanvas'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), r = cv.parentElement?.getBoundingClientRect();
      if (!r?.width || !r?.height) return;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize(); seedAmbientBubbles(cv.clientWidth || 1200, cv.clientHeight || 600);

    const tick = () => {
      const sec = document.getElementById('tab-org-chart');
      if (!cv.isConnected || !sec || sec.classList.contains('hidden')) { stopBubbleCanvas(); return; }
      const w = cv.clientWidth || 1, h = cv.clientHeight || 1;
      if (Math.abs(cv.width - w * Math.min(2, window.devicePixelRatio || 1)) > 20) resize();
      bblT += 0.016; ctx.clearRect(0, 0, w, h);
      for (const b of bblList) {
        b.x += b.vx + Math.sin(bblT * 0.9 + b.phase) * 0.2; b.y += b.vy;
        if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); }
        if (b.x + b.r > w) { b.x = w - b.r; b.vx = -Math.abs(b.vx); }
        if (b.y + b.r < -10) { b.y = h + b.r; b.x = Math.random() * w; }
        drawGlassBubble(ctx, b, bblT);
      }
      for (let i = bblSparks.length - 1; i >= 0; i--) {
        const p = bblSparks[i];
        p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy = p.isDrop ? p.vy * 0.96 + 0.11 : p.vy * 0.97 - 0.03;
        p.life -= p.isDrop ? 0.022 : 0.016;
        if (p.life <= 0) { bblSparks.splice(i, 1); continue; }
        p.alpha = p.life * 0.9; drawGlassBubble(ctx, p, bblT * 1.4);
      }
      bblRaf = requestAnimationFrame(tick);
    };
    bblRaf = requestAnimationFrame(tick);
  }

  function playSingleBloop(freq = 370, vol = 0.15) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq * 0.72, now);
      o.frequency.exponentialRampToValueAtTime(freq * 1.58, now + 0.06);
      o.frequency.exponentialRampToValueAtTime(freq * 1.08, now + 0.16);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      o.connect(g); g.connect(audioCtx.destination); o.start(now); o.stop(now + 0.22);
    } catch (_) {}
  }

  function clearPopTimer() { if (popTimer) { clearTimeout(popTimer); popTimer = null; } isTransitioning = false; }

  window.openOrgUserReadOnly = function (nik) {
    const raw = orgUsersByNik.get(String(nik || '').trim()); if (!raw) return;
    window.stopOrgTeamAutoplay(true, false); clearPopTimer(); stopBubbleCanvas(); api().playSound?.();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    const read = api().readColVal;
    window.mountUserInformationView?.({
      nik: read(raw, ['nik','Nik']), name: read(raw, ['name_sr','name','Name']) || read(raw, ['nik','Nik']),
      position: read(raw, ['position','Position']), region: read(raw, ['region','Region']),
      amo: read(raw, ['amo','Amo']), wh: read(raw, ['wh','Wh']), unit: read(raw, ['unit','UNIT']),
      whatsapp: read(raw, ['sr_whatsapp','whatsapp','Whatsapp']), email: read(raw, ['email','Email','EMAIL']),
      loginDate: read(raw, ['login_date','Login Date','loginDate']), loginLocation: read(raw, ['login_location','Login Location','loginLocation']),
      profileUrl: read(raw, ['profile_url','Profile','profileUrl'])
    });
  };

  const buildBgHtml = () => `
    <div id="qorgInteractiveBg" class="qorg-corporate-motion-bg" aria-hidden="true">
      <div class="qorg-bg-interactive-spot"></div><div class="qorg-bg-pulse-wave"></div>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" class="qorg-corp-svg-stage">
        <defs>
          <linearGradient id="corpRibbonLight" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" style="stop-color:var(--qorg-rib-1a);stop-opacity:0.92"/><stop offset="28%" style="stop-color:var(--qorg-rib-1b);stop-opacity:0.98"/><stop offset="72%" style="stop-color:var(--qorg-rib-1c);stop-opacity:0.96"/><stop offset="100%" style="stop-color:var(--qorg-rib-1d);stop-opacity:0.88"/></linearGradient>
          <linearGradient id="corpRibbonSoft" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" style="stop-color:var(--qorg-rib-2a);stop-opacity:0.86"/><stop offset="45%" style="stop-color:var(--qorg-rib-2b);stop-opacity:0.95"/><stop offset="85%" style="stop-color:var(--qorg-rib-2c);stop-opacity:0.98"/><stop offset="100%" style="stop-color:var(--qorg-rib-2d);stop-opacity:0.88"/></linearGradient>
        </defs>
        <g class="qorg-parallax-layer-1"><g class="qorg-ribbon-track-1"><path d="M -120,0 Q 720,95 1240,68 L 1240,210 Q 720,235 -120,145 Z" fill="url(#corpRibbonLight)"/><path d="M 1180,82 Q 1460,65 1740,25 L 1740,175 Q 1460,215 1180,228 Z" fill="url(#corpRibbonSoft)"/></g></g>
        <g class="qorg-parallax-layer-2"><g class="qorg-ribbon-track-2"><path d="M -140,135 Q 680,225 1360,185 L 1360,395 Q 680,435 -140,345 Z" fill="url(#corpRibbonSoft)"/><path d="M 1310,192 Q 1540,175 1760,145 L 1760,335 Q 1540,365 1310,382 Z" fill="url(#corpRibbonLight)"/></g></g>
        <g class="qorg-parallax-layer-4"><g class="qorg-ribbon-track-4"><path d="M -100,295 Q 150,318 390,322 L 390,545 Q 150,540 -100,515 Z" fill="url(#corpRibbonLight)"/><path d="M 1505,310 Q 1630,300 1740,285 L 1740,515 Q 1630,528 1505,535 Z" fill="url(#corpRibbonLight)"/></g></g>
        <g class="qorg-parallax-layer-3"><g class="qorg-ribbon-track-3"><path d="M -140,475 Q 760,445 1740,515 L 1740,745 Q 760,675 -140,715 Z" fill="url(#corpRibbonLight)"/><path d="M -140,705 Q 760,665 1740,735 L 1740,865 Q 760,795 -140,845 Z" fill="url(#corpRibbonSoft)"/></g></g>
      </svg>
    </div><canvas id="qorgBubbleCanvas" aria-hidden="true"></canvas>`;

  const shortPos = (p) => String(p || '').toUpperCase().replace(/\s+/g, ' ').trim().replace(/\bADMIN\b/g, 'ADM');
  const normWh = (w) => {
    const s = String(w || '').toUpperCase().replace(/_WH$/i, '').replace(/\s+/g, ' ').trim();
    if (!s || s === '-' || s === 'ALL' || s === 'ALL REGION' || s.startsWith('AMO')) return '';
    return s.includes('BANJARMASIN') ? 'BANJARMASIN' : (s.includes('BATULICIN') ? 'BATULICIN' : ((s.includes('HULU SUNGAI') || s.includes('HULUSUNGAI')) ? 'HULU SUNGAI' : s));
  };
  const delayStyle = (i) => `--bd:${Math.min(440, i * 42)}ms;--pd:${Math.min(120, i * 12)}ms;`;

  function avatarHtml(photoUrl, name, size, ring = '#0284C7') {
    if (/^https?:\/\//i.test(photoUrl || '')) {
      return `<div style="position:relative;z-index:2;width:${size}px;height:${size}px;border-radius:50%;padding:2px;background:linear-gradient(135deg,#FFF,${ring});flex-shrink:0;box-shadow:0 2px 8px rgba(15,23,42,.18);"><img src="${photoUrl}" loading="lazy" referrerpolicy="no-referrer" alt="${name}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;background:#1E293B;"/></div>`;
    }
    const init = String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
    return `<div style="position:relative;z-index:2;width:${size}px;height:${size}px;border-radius:50%;padding:2px;background:linear-gradient(135deg,#FFF,${ring});flex-shrink:0;box-shadow:0 2px 8px rgba(15,23,42,.14);"><div style="width:100%;height:100%;border-radius:50%;background:linear-gradient(135deg,rgba(255,255,255,.94),rgba(224,242,254,.84));color:#1E3A5F;font-size:${Math.max(8, Math.round(size * 0.36))}px;font-weight:900;display:flex;align-items:center;justify-content:center;">${init}</div></div>`;
  }

  function buildSummaryBar(users) {
    const whSet = new Set(), posCounts = new Map();
    users.forEach(u => {
      const w = normWh(api().readColVal(u, ['wh', 'Wh'])); if (w) whSet.add(w);
      const p = api().readColVal(u, ['position', 'Position']).toUpperCase().replace(/\s+/g, ' ').trim();
      if (p && p !== '-') posCounts.set(p, (posCounts.get(p) || 0) + 1);
    });
    const prio = ['AREA MANAGER','FMS','CHIEF ADMIN','HOD','SPV-WS','SPV-RT','SPV-MO','SR-WS','SR-RT','SR-MO','MD','DRIVER','ADMIN SALES & MARKETING','ADMIN FINANCE','ADMIN WAREHOUSE'];
    const sorted = [...posCounts.keys()].sort((a, b) => {
      const ia = prio.indexOf(a), ib = prio.indexOf(b);
      return (ia !== -1 && ib !== -1) ? ia - ib : (ia !== -1 ? -1 : (ib !== -1 ? 1 : a.localeCompare(b)));
    });
    const pills = sorted.map(p => {
      const c = p === 'AREA MANAGER' ? '#0369A1' : ((p === 'HOD' || p.startsWith('SPV') || p === 'FMS' || p === 'CHIEF ADMIN') ? '#2563EB' : (p === 'DRIVER' ? '#0D9488' : '#0284C7'));
      return `<span class="qorg-glass-stat-pill"><span class="pos-lbl">${shortPos(p)}:</span><b style="color:${c};">${posCounts.get(p)}</b></span>`;
    }).join('');
    return `<div style="display:flex;flex-wrap:nowrap;align-items:center;gap:2.5px;width:100%;">
      <span class="qorg-glass-stat-pill" style="border-color:#38BDF8;"><span>🏢 WH:</span><b class="qorg-txt-accent">${whSet.size || 3} WH</b></span>${pills}
      <span class="qorg-glass-stat-pill" style="background:#0F172A;border-color:rgba(255,255,255,0.35);color:#FFF;"><span>👥 TOTAL:</span><b style="color:#7DD3FC;">${users.length}</b></span>
      <div id="qorgLeaderHighlightPill" onclick="toggleOrgAutoplayState()" title="Play / Pause Autoplay" class="qorg-leader-highlight-pill is-playing"><span style="color:#7DD3FC;">★</span><span id="qorgLeaderHighlightText"></span></div>
    </div>`;
  }

  function buildHierarchy(users) {
    const read = api().readColVal, rank = api().getSortRank;
    const nodeMap = new Map(), nameToNik = new Map(); let amNik = '';
    users.forEach(u => {
      const nik = read(u, ['nik', 'Nik']); if (!nik) return;
      const name = read(u, ['name_sr', 'name', 'Name']) || nik, position = read(u, ['position', 'Position']) || '-';
      if (position.toUpperCase().includes('AREA MANAGER')) amNik = nik;
      nodeMap.set(nik, { nik, nikLeader: read(u, ['nik_leader','Nik Leader','nikLeader']), leaderName: read(u, ['leader','Leader']), name, position, amo: read(u, ['amo','Amo']), wh: read(u, ['wh','Wh']), region: read(u, ['region','Region']), unit: read(u, ['unit','UNIT']), profileUrl: read(u, ['profile_url','Profile','profileUrl']), raw: u, children: [] });
      nameToNik.set(name.toUpperCase(), nik);
    });
    const roots = [];
    nodeMap.forEach(n => {
      let parentNik = (n.position.toUpperCase() === 'FMS' && (!n.nikLeader || n.nikLeader === n.nik) && amNik) ? amNik : (nameToNik.get((n.leaderName || '').toUpperCase()) || (nodeMap.has(n.nikLeader) ? n.nikLeader : ''));
      if (parentNik && parentNik !== n.nik && nodeMap.has(parentNik)) nodeMap.get(parentNik).children.push(n); else roots.push(n);
    });
    const sort = (arr) => { arr.sort((a, b) => rank(a.raw) - rank(b.raw) || (a.region || '').localeCompare(b.region || '') || a.name.localeCompare(b.name)); arr.forEach(n => sort(n.children)); };
    sort(roots);
    roots.sort((a, b) => (b.position.toUpperCase().includes('AREA MANAGER') ? 1 : 0) - (a.position.toUpperCase().includes('AREA MANAGER') ? 1 : 0) || b.children.length - a.children.length || a.name.localeCompare(b.name));
    return roots;
  }

  function resolveMeta(m) {
    let name = String(m.name || '').trim(); const reg = String(m.region || '').trim(), wh = m.wh ? m.wh.replace(/_WH$/i, '').trim() : '';
    const isRegName = reg && reg.length > 4 && reg.includes(' ');
    if (isRegName && name.endsWith('.') && reg.toUpperCase().startsWith(name.replace(/\.+$/, '').toUpperCase())) name = reg;
    return { name: name || m.nik, sub: (isRegName ? [wh, m.unit] : [reg, wh, m.unit]).filter(Boolean).join(' • ') || m.nik };
  }

  const pickCols = (n) => (n <= 2 ? n : (n <= 4 ? n : (n <= 6 ? 3 : (n <= 12 ? 4 : Math.min(6, Math.ceil(Math.sqrt(n * 1.6)))))));

  function renderSlide() {
    const slide = presentationDeck[currentSlideIdx]; if (!slide) return '';
    if (slide.type === 'full_hierarchy') {
      const m = slide.manager, escM = m.nik.replace(/'/g, "\\'"), tot = slide.leaders.length;
      const cols = slide.leaders.map((l, ci) => {
        const escL = l.nik.replace(/'/g, "\\'"), mems = l.children || [];
        const rows = mems.map((x, mi) => {
          const info = resolveMeta(x);
          return `<div onclick="event.stopPropagation(); openOrgUserReadOnly('${x.nik.replace(/'/g, "\\'")}')" title="Lihat User Information" class="qorg-member-sphere qorg-blow-in" style="${delayStyle(ci + mi + 2)}">${avatarHtml(x.profileUrl, info.name, 26)}<div style="position:relative;z-index:2;max-width:78px;line-height:1.1;"><div class="qorg-txt-primary" style="font-size:8px;font-weight:900;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${info.name}</div><div class="qorg-txt-accent" style="font-size:7px;font-weight:800;margin-top:1px;">${shortPos(x.position)}</div></div></div>`;
        }).join('');
        return `<div class="qorg-full-branch-col"><div onclick="openOrgUserReadOnly('${escL}')" title="Lihat User Information" class="qorg-sphere-card is-branch-leader qorg-blow-in" style="${delayStyle(ci + 1)}">${avatarHtml(l.profileUrl, l.name, 42, '#1E3A8A')}<span style="position:relative;z-index:2;margin-top:4px;padding:1px 7px;border-radius:9999px;background:#1E3A8A;color:#FFF;font-size:7.5px;font-weight:800;">${shortPos(l.position)}</span><div class="qorg-txt-primary" style="position:relative;z-index:2;font-size:9.5px;font-weight:900;line-height:1.15;margin-top:2px;max-width:104px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${l.name}</div><div class="qorg-txt-secondary" style="position:relative;z-index:2;font-size:7.5px;font-weight:700;">(${mems.length})</div></div>${mems.length ? `<div class="qorg-glass-stem-v qorg-stem-anim" style="height:10px;"></div><div class="qorg-full-members-box"><div class="qorg-full-members-grid">${rows}</div></div>` : ''}</div>`;
      }).join('');
      return `<div id="qorgSlideScaler" class="qorg-slide-scaler"><div onclick="openOrgUserReadOnly('${escM}')" title="Lihat User Information" class="qorg-sphere-card is-hero-manager qorg-blow-in" style="${delayStyle(0)}">${avatarHtml(m.profileUrl, m.name, 68, '#0284C7')}<div style="position:relative;z-index:2;margin-top:5px;padding:1.5px 10px;border-radius:9999px;background:linear-gradient(90deg,#0F172A,#0284C7);color:#FFF;font-size:8.5px;font-weight:900;">👑 ${m.position}</div><div class="qorg-txt-primary" style="position:relative;z-index:2;font-size:13px;font-weight:900;line-height:1.15;margin-top:3px;max-width:142px;">${m.name}</div><div class="qorg-txt-accent" style="position:relative;z-index:2;font-size:8.5px;font-weight:800;">${tot} Leader</div></div><div class="qorg-glass-stem-v qorg-stem-anim" style="height:12px;"></div><div class="qorg-bar-anim" style="width:calc(100% - 200px);height:2.5px;background:linear-gradient(90deg,rgba(2,132,199,0.35),rgba(56,189,248,0.85),rgba(2,132,199,0.35));border-radius:9999px;margin-bottom:8px;"></div><div class="qorg-full-tree-cols">${cols}</div></div>`;
    }
    if (slide.type === 'leaders_only') {
      const m = slide.manager, escM = m.nik.replace(/'/g, "\\'"), tot = slide.leaders.length;
      const leaderCards = slide.leaders.map((l, ci) => {
        const mems = (l.children || []).length;
        return `<div onclick="openOrgUserReadOnly('${l.nik.replace(/'/g, "\\'")}')" title="Lihat User Information" class="qorg-sphere-card is-leaders-only-item qorg-blow-in" style="${delayStyle(ci + 1)}">${avatarHtml(l.profileUrl, l.name, 56, '#1E3A8A')}<span style="position:relative;z-index:2;margin-top:5px;padding:1.5px 9px;border-radius:9999px;background:#1E3A8A;color:#FFF;font-size:8.5px;font-weight:800;">${shortPos(l.position)}</span><div class="qorg-txt-primary" style="position:relative;z-index:2;font-size:11px;font-weight:900;line-height:1.15;margin-top:3px;max-width:130px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${l.name}</div><div class="qorg-txt-secondary" style="position:relative;z-index:2;font-size:8.5px;font-weight:700;">👥 ${mems} Tim</div></div>`;
      }).join('');
      const cols = Math.min(8, Math.max(2, tot <= 5 ? tot : Math.ceil(tot / (tot > 8 ? 2 : 1))));
      return `<div id="qorgSlideScaler" class="qorg-slide-scaler"><div onclick="openOrgUserReadOnly('${escM}')" title="Lihat User Information" class="qorg-sphere-card is-leaders-only-mgr qorg-blow-in" style="${delayStyle(0)}">${avatarHtml(m.profileUrl, m.name, 78, '#0284C7')}<div style="position:relative;z-index:2;margin-top:6px;padding:2px 12px;border-radius:9999px;background:linear-gradient(90deg,#0F172A,#0284C7);color:#FFF;font-size:9px;font-weight:900;">👑 ${m.position}</div><div class="qorg-txt-primary" style="position:relative;z-index:2;font-size:14.5px;font-weight:900;line-height:1.15;margin-top:3px;max-width:162px;">${m.name}</div><div class="qorg-txt-accent" style="position:relative;z-index:2;font-size:9px;font-weight:800;">${tot} Leader</div></div><div class="qorg-glass-stem-v qorg-stem-anim" style="height:18px;"></div><div class="qorg-bar-anim" style="width:calc(100% - 162px);height:2.5px;background:linear-gradient(90deg,rgba(2,132,199,0.35),rgba(56,189,248,0.85),rgba(2,132,199,0.35));border-radius:9999px;margin-bottom:14px;"></div><div class="qorg-team-grid" style="grid-template-columns:repeat(${cols},162px);gap:16px;">${leaderCards}</div></div>`;
    }
    const l = slide.leader, mems = slide.members || [], tot = mems.length, cols = pickCols(tot);
    const cards = !tot ? `<div class="qorg-txt-secondary" style="padding:28px 60px;font-size:14px;font-weight:800;">Belum ada anggota tim di bawah ${l.name}.</div>` : mems.map((x, mi) => {
      const info = resolveMeta(x);
      return `<div onclick="openOrgUserReadOnly('${x.nik.replace(/'/g, "\\'")}')" title="Lihat User Information" class="qorg-sphere-card is-team-member qorg-blow-in" style="${delayStyle(mi + 1)}">${avatarHtml(x.profileUrl, info.name, 58)}<span style="position:relative;z-index:2;margin-top:5px;padding:1.5px 9px;border-radius:9999px;background:#1E3A8A;color:#FFF;font-size:8.5px;font-weight:800;">${shortPos(x.position)}</span><div class="qorg-txt-primary" style="position:relative;z-index:2;font-size:11.5px;font-weight:900;line-height:1.15;margin-top:3px;max-width:136px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${info.name}</div><div class="qorg-txt-secondary" style="position:relative;z-index:2;font-size:8.5px;font-weight:700;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${info.sub}</div></div>`;
    }).join('');
    return `<div id="qorgSlideScaler" class="qorg-slide-scaler"><div onclick="openOrgUserReadOnly('${l.nik.replace(/'/g, "\\'")}')" title="Lihat User Information" class="qorg-sphere-card is-hero-leader qorg-blow-in" style="${delayStyle(0)}">${avatarHtml(l.profileUrl, l.name, 74)}<span style="position:relative;z-index:2;margin-top:5px;padding:2px 11px;border-radius:9999px;background:linear-gradient(90deg,#1E3A8A,#0284C7);color:#FFF;font-size:9px;font-weight:900;">${shortPos(l.position)}</span><div class="qorg-txt-primary" style="position:relative;z-index:2;font-size:14px;font-weight:900;line-height:1.15;margin-top:3px;max-width:154px;">${l.name}</div><div class="qorg-txt-secondary" style="position:relative;z-index:2;font-size:9px;font-weight:700;">👥 ${tot} Tim</div></div><div class="qorg-glass-stem-v qorg-stem-anim" style="height:16px;"></div><div class="qorg-glass-grid-box qorg-bar-anim" style="padding:20px 24px;border-radius:42px;"><div class="qorg-team-grid" style="${tot ? `grid-template-columns:repeat(${cols},168px);` : 'display:flex;'}">${cards}</div></div></div>`;
  }

  window.fitCurrentSlideToFrame = function () {
    const vp = document.getElementById('qorgScrollViewport'), fb = document.getElementById('qorgFitBox'), sc = document.getElementById('qorgSlideScaler');
    if (!vp || !fb || !sc) return;
    sc.style.transform = 'scale(1)';
    const rw = sc.scrollWidth || sc.offsetWidth || 1, rh = sc.scrollHeight || sc.offsetHeight || 1;
    const fs = Math.max(0.25, Number((Math.min(1.45, Math.min(Math.max(300, vp.clientWidth - 28) / rw, Math.max(220, vp.clientHeight - 40) / rh)) * manualZoomMultiplier).toFixed(4)));
    fb.style.width = `${Math.ceil(rw * fs)}px`; fb.style.height = `${Math.ceil(rh * fs)}px`; sc.style.transform = `scale(${fs})`;
  };

  function updateStage() {
    injectBubbleStyles();
    const cv = document.getElementById('qorgBubbleCanvas');
    if (cv && !bblList.length) seedAmbientBubbles(cv.clientWidth || 1200, cv.clientHeight || 600);
    const fb = document.getElementById('qorgFitBox'); if (fb) fb.innerHTML = renderSlide();
    const s = presentationDeck[currentSlideIdx], ht = document.getElementById('qorgLeaderHighlightText');
    if (ht && s) ht.innerHTML = `<span style="color:#7DD3FC;">${s.highlightRole}:</span> <span style="color:#FFFFFF;">${s.highlightName}</span>`;
    const bg = document.getElementById('qorgInteractiveBg'); if (bg) { bg.classList.add('is-slide-pulse'); setTimeout(() => bg.classList.remove('is-slide-pulse'), 420); }
    playSingleBloop(380, 0.15);
    api().syncTheme?.(); requestAnimationFrame(() => window.fitCurrentSlideToFrame());
  }

  function clearIdle() { if (idleResumeTimer) { clearTimeout(idleResumeTimer); idleResumeTimer = null; } }
  window.scheduleOrgIdleResume = function () {
    clearIdle(); if (autoplayManuallyPaused || presentationDeck.length <= 1) return;
    const sec = document.getElementById('tab-org-chart'); if (!sec || sec.classList.contains('hidden')) return;
    idleResumeTimer = setTimeout(() => {
      idleResumeTimer = null;
      if (autoplayManuallyPaused || document.getElementById('tab-org-chart')?.classList.contains('hidden')) return;
      if (document.getElementById('orgEditModal') && !document.getElementById('orgEditModal').classList.contains('hidden')) return window.scheduleOrgIdleResume();
      window.goToOrgPresentationSlide(currentSlideIdx + 1, false);
      window.startOrgTeamAutoplay(true, true);
    }, IDLE_RESUME_MS);
  };

  window.goToOrgPresentationSlide = (idx, isManual = true) => {
    if (isManual) { window.stopOrgTeamAutoplay(true, true); api().playSound?.(); }
    if (!presentationDeck.length || isTransitioning) return;
    const total = presentationDeck.length, next = ((idx % total) + total) % total;
    const sc = document.getElementById('qorgSlideScaler');
    if (sc) {
      isTransitioning = true;
      sc.classList.add('is-popping');
      spawnPopAllBubbles();
      popTimer = setTimeout(() => { isTransitioning = false; currentSlideIdx = next; manualZoomMultiplier = 1; updateStage(); }, 390);
    } else {
      currentSlideIdx = next; manualZoomMultiplier = 1; updateStage();
    }
  };
  window.nextOrgPresentationSlide = () => window.goToOrgPresentationSlide(currentSlideIdx + 1, true);
  window.prevOrgPresentationSlide = () => window.goToOrgPresentationSlide(currentSlideIdx - 1, true);
  window.toggleOrgAutoplayState = () => {
    api().playSound?.();
    if (autoplayDelayTimer || autoplaySlideTimer) { autoplayManuallyPaused = true; window.stopOrgTeamAutoplay(true, false); }
    else { autoplayManuallyPaused = false; window.startOrgTeamAutoplay(true, true); }
  };
  window.stopOrgTeamAutoplay = (byUser = true, allowIdle = true) => {
    if (autoplayDelayTimer) { clearTimeout(autoplayDelayTimer); autoplayDelayTimer = null; }
    if (autoplaySlideTimer) { clearInterval(autoplaySlideTimer); autoplaySlideTimer = null; }
    if (byUser) autoplayStoppedByUser = true;
    const pill = document.getElementById('qorgLeaderHighlightPill');
    if (pill) { pill.classList.remove('is-playing'); pill.classList.add('is-paused'); }
    if (byUser && allowIdle && !autoplayManuallyPaused) window.scheduleOrgIdleResume(); else if (!allowIdle) clearIdle();
  };
  window.startOrgTeamAutoplay = (reset = false, immediate = false) => {
    if (reset) { autoplayStoppedByUser = false; autoplayManuallyPaused = false; }
    if (autoplayStoppedByUser || autoplayManuallyPaused || presentationDeck.length <= 1) return;
    clearIdle(); window.stopOrgTeamAutoplay(false, false);
    const pill = document.getElementById('qorgLeaderHighlightPill');
    if (pill) { pill.classList.remove('is-paused'); pill.classList.add('is-playing'); }
    const begin = () => {
      if (autoplayStoppedByUser || autoplayManuallyPaused) return;
      autoplaySlideTimer = setInterval(() => {
        if (autoplayStoppedByUser || autoplayManuallyPaused || document.getElementById('tab-org-chart')?.classList.contains('hidden')) return window.stopOrgTeamAutoplay(false, false);
        window.goToOrgPresentationSlide(currentSlideIdx + 1, false);
      }, SLIDE_INTERVAL_MS);
    };
    immediate ? begin() : (autoplayDelayTimer = setTimeout(begin, 3000));
  };
  window.replayOrgAutoSlide = () => { api().playSound?.(); window.startOrgTeamAutoplay(true, true); };
  window.zoomOrgChart = (d) => { window.stopOrgTeamAutoplay(true, true); api().playSound?.(); manualZoomMultiplier = Math.min(1.6, Math.max(0.7, Number((manualZoomMultiplier + d).toFixed(2)))); window.fitCurrentSlideToFrame(); };
  window.fitOrgChartToFrame = () => { window.stopOrgTeamAutoplay(true, true); api().playSound?.(); manualZoomMultiplier = 1; window.fitCurrentSlideToFrame(); };
  window.toggleOrgFullScreen = () => {
    window.stopOrgTeamAutoplay(true, true); api().playSound?.();
    const sec = document.getElementById('tab-org-chart'); if (!sec) return;
    if (!document.fullscreenElement) sec.requestFullscreen?.().catch(() => {}); else document.exitFullscreen?.().catch(() => {});
  };

  function bindShellEvents() {
    const shell = document.getElementById('qorgGlassShellRoot'); if (!shell) return;
    if (shell.dataset.bgParallaxBound !== '1') {
      shell.dataset.bgParallaxBound = '1';
      const step = () => {
        bgPointerRaf = null; const bg = document.getElementById('qorgInteractiveBg'); if (!bg) return;
        bgCurrentX += (bgTargetX - bgCurrentX) * 0.16; bgCurrentY += (bgTargetY - bgCurrentY) * 0.16;
        bg.style.setProperty('--mx', `${bgCurrentX.toFixed(1)}px`); bg.style.setProperty('--my', `${bgCurrentY.toFixed(1)}px`);
        bg.style.setProperty('--sx', `${bgSpotX.toFixed(1)}%`); bg.style.setProperty('--sy', `${bgSpotY.toFixed(1)}%`);
        if (Math.abs(bgTargetX - bgCurrentX) > 0.2 || Math.abs(bgTargetY - bgCurrentY) > 0.2) bgPointerRaf = requestAnimationFrame(step);
      };
      shell.addEventListener('pointermove', (e) => {
        const r = shell.getBoundingClientRect(); if (!r.width || !r.height) return;
        bgTargetX = (((e.clientX - r.left) / r.width) - 0.5) * 36; bgTargetY = (((e.clientY - r.top) / r.height) - 0.5) * 24;
        bgSpotX = ((e.clientX - r.left) / r.width) * 100; bgSpotY = ((e.clientY - r.top) / r.height) * 100;
        if (!bgPointerRaf) bgPointerRaf = requestAnimationFrame(step);
      }, { passive: true });
      shell.addEventListener('pointerleave', () => { bgTargetX = bgTargetY = 0; if (!bgPointerRaf) bgPointerRaf = requestAnimationFrame(step); }, { passive: true });
    }
    if (shell.dataset.idleBound !== '1') {
      shell.dataset.idleBound = '1'; let ignore = true; setTimeout(() => { ignore = false; }, 650);
      const act = (e) => {
        if ((ignore && e.type === 'mousemove') || document.getElementById('tab-org-chart')?.classList.contains('hidden')) return;
        if (e.target?.closest?.('#qorgLeaderHighlightPill')) return;
        if (autoplayDelayTimer || autoplaySlideTimer) window.stopOrgTeamAutoplay(true, true); else if (!autoplayManuallyPaused) window.scheduleOrgIdleResume();
      };
      ['mousemove','pointerdown','wheel','touchstart'].forEach(ev => shell.addEventListener(ev, act, { passive: true }));
      window.addEventListener('keydown', act, { passive: true });
    }
  }

  window.renderOrgChartDeck = function (host, users, themeAttr) {
    injectBubbleStyles(); clearPopTimer();
    orgUsersByNik = new Map();
    (users || []).forEach(u => { const n = api().readColVal(u, ['nik','Nik']); if (n) orgUsersByNik.set(String(n).trim(), u); });
    const roots = buildHierarchy(users), top = roots.find(r => r.position.toUpperCase().includes('AREA MANAGER')) || roots[0];
    presentationDeck = top ? [
      { slideNumber: 1, title: `${shortPos(top.position)} — ${top.name}`, highlightName: top.name, highlightRole: shortPos(top.position), type: 'full_hierarchy', manager: top, leaders: top.children || [] },
      { slideNumber: 2, title: `${shortPos(top.position)} & Leaders`, highlightName: `${(top.children || []).length} LEADER`, highlightRole: shortPos(top.position), type: 'leaders_only', manager: top, leaders: top.children || [] },
      ...(top.children || []).map((l, i) => ({ slideNumber: i + 3, title: `${shortPos(l.position)} — ${l.name}`, highlightName: l.name, highlightRole: shortPos(l.position), type: 'leader_team', manager: top, leader: l, members: l.children || [] }))
    ] : [];
    if (!presentationDeck.length) { host.innerHTML = `<div class="qorg-glass-shell" data-qorg-theme="${themeAttr}">${buildBgHtml()}<div class="qorg-txt-secondary" style="position:relative;z-index:10;flex:1;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">Data Structure kosong.</div></div>`; startBubbleCanvas(); return; }
    if (currentSlideIdx >= presentationDeck.length) currentSlideIdx = 0;
    host.innerHTML = `<div id="qorgGlassShellRoot" class="qorg-glass-shell" data-qorg-theme="${themeAttr}">${buildBgHtml()}<div class="qorg-glass-summary-bar">${buildSummaryBar(users)}</div><div style="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;"><button type="button" onclick="toggleOrgFullScreen()" title="Full Screen" class="qorg-mini-fs-btn"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg></button><div id="qorgScrollViewport" class="qorg-scroll-viewport"><div id="qorgFitBox" class="qorg-fit-box"></div></div><div class="qorg-bottom-slide-dock"><button type="button" onclick="prevOrgPresentationSlide()" class="qorg-bottom-slide-btn">◀</button><span class="qorg-bottom-slide-sep"></span><button type="button" onclick="nextOrgPresentationSlide()" class="qorg-bottom-slide-btn">▶</button></div></div></div>`;
    api().syncTheme?.(); startBubbleCanvas(); updateStage(); bindShellEvents(); window.startOrgTeamAutoplay(true, false);
  };

  window.resetOrgDeckState = function () { currentSlideIdx = 0; manualZoomMultiplier = 1; autoplayStoppedByUser = false; autoplayManuallyPaused = false; clearPopTimer(); };
  window.pauseOrgDeck = function () { autoplayManuallyPaused = true; window.stopOrgTeamAutoplay(true, false); clearPopTimer(); stopBubbleCanvas(); };

  document.addEventListener('fullscreenchange', () => { if (document.getElementById('qorgScrollViewport')) setTimeout(() => window.fitCurrentSlideToFrame(), 140); });
  window.addEventListener('resize', () => { if (document.getElementById('tab-org-chart')?.classList.contains('flex')) window.fitCurrentSlideToFrame(); });
})();