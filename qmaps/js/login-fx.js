// =========================================================================
// QMAPS MODULE: LOGIN VISUAL & AUDIO EFFECTS (DEFERRED)
// File: qmaps/js/login-fx.js
// Berisi: Orbit Listrik Logo Q, Listrik Tengah RY-CUBE, & Holo-Click SFX
// =========================================================================

// 1. LISTRIK SMOOTH LOOPING: ORBIT Q (NO CIRCLE LINE) -> KELUAR ANGKA 7
(function setupQmapsLogoOrbitAndStrike() {
  const img = document.getElementById('qmapsPortalLogoImg');
  const canvas = document.getElementById('qmapsLogoSparkCanvas');
  if (!img || !canvas) return;

  const Q_CENTER_X_PCT = 0.112;
  const Q_CENTER_Y_PCT = 0.505;
  const GAP_START_PCT  = 0.168;
  const OVERFLOW_RIGHT = 60;
  const END_EXTRA_PX   = 46;
  const GAP_MID_Y_PCT  = 0.505;

  const ORBIT_MS  = 2200;
  const STRIKE_MS = 1450;
  const REST_MS   = 650;
  const CYCLE_MS  = ORBIT_MS + STRIKE_MS + REST_MS;

  const ctx = canvas.getContext('2d');
  let currentBolt = null;
  let lastCycleIdx = -1;
  let startedAt = 0;

  function isLoginScreenActive() {
    const el = document.getElementById('loginScreen');
    if (!el) return false;
    const style = window.getComputedStyle(el);
    return !el.classList.contains('hidden') && style.display !== 'none' && style.visibility !== 'hidden';
  }

  function syncSize() {
    const rect = img.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;
    const totalW = rect.width + OVERFLOW_RIGHT;
    const totalH = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const tw = Math.floor(totalW * dpr);
    const th = Math.floor(totalH * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return { imgW: rect.width, imgH: rect.height, totalW, totalH };
  }

  function createBranch(startX, startY, angle, length, segments, spreadY) {
    const pts = [{ x: startX, y: startY }];
    let cx = startX;
    let cy = startY;
    const stepLen = length / segments;
    for (let i = 1; i <= segments; i++) {
      cx += Math.cos(angle) * stepLen + (Math.random() - 0.5) * 3.5;
      cy += Math.sin(angle) * stepLen + (Math.random() - 0.5) * spreadY;
      pts.push({ x: cx, y: cy });
    }
    return pts;
  }

  function generateStrikeBolt(imgW, imgH) {
    const x1 = imgW * GAP_START_PCT;
    const x2 = imgW + END_EXTRA_PX;
    const midY = imgH * GAP_MID_Y_PCT;
    const mainSegs = 24;
    const mainPts = [];

    for (let i = 0; i <= mainSegs; i++) {
      const t = i / mainSegs;
      const x = x1 + (x2 - x1) * t;
      const jitter = (i === 0 || i === mainSegs) ? 0 : (Math.random() - 0.5) * (imgH * 0.16);
      mainPts.push({ x, y: midY + jitter });
    }

    const branches = [];
    const branchCount = 5 + Math.floor(Math.random() * 2);
    for (let b = 0; b < branchCount; b++) {
      const idx = 2 + Math.floor(Math.random() * (mainSegs - 3));
      const origin = mainPts[idx];
      const upOrDown = Math.random() > 0.5 ? 1 : -1;
      const angle = upOrDown * (0.28 + Math.random() * 0.48);
      const len = imgH * (0.14 + Math.random() * 0.18);
      const bPts = createBranch(origin.x, origin.y, angle, len, 4, imgH * 0.06);
      branches.push({ pts: bPts, triggerAt: idx / mainSegs, width: 0.45 + Math.random() * 0.25 });

      if (Math.random() > 0.5 && bPts.length > 2) {
        const subOrigin = bPts[1 + Math.floor(Math.random() * (bPts.length - 2))];
        const subAngle = angle + (Math.random() > 0.5 ? 0.35 : -0.35);
        branches.push({
          pts: createBranch(subOrigin.x, subOrigin.y, subAngle, len * 0.45, 3, imgH * 0.035),
          triggerAt: idx / mainSegs + 0.03,
          width: 0.3
        });
      }
    }

    return { mainPts, branches };
  }

  function strokeTaperedPath(pts, color, baseWidth, blur, alpha) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 6;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = color;

    for (let i = 0; i < pts.length - 1; i++) {
      const t = i / (pts.length - 1);
      const taper = Math.max(0.18, 1 - t * 0.82);
      ctx.globalAlpha = alpha * (0.45 + taper * 0.55);
      ctx.lineWidth = Math.max(0.25, baseWidth * taper);
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function strokeMainPath(pts, color, width, blur, alpha) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 8;
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.restore();
  }

  function renderOrbitOnQ(imgW, imgH, u) {
    const cx = imgW * Q_CENTER_X_PCT;
    const cy = imgH * Q_CENTER_Y_PCT;
    const r = imgH * 0.365;

    const envelope = Math.min(1, u / 0.14) * Math.min(1, (1 - u) / 0.12 + 0.35);
    const angle = u * Math.PI * 2 * 1.35 - Math.PI / 2;
    const tailArc = 1.45;
    const steps = 18;
    const pts = [];

    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const a = angle - tailArc * (1 - frac);
      const jitter = (Math.sin(u * 40 + i * 2.7) * 0.5 + (Math.random() - 0.5) * 0.7) * (imgH * 0.025);
      pts.push({
        x: cx + Math.cos(a) * (r + jitter),
        y: cy + Math.sin(a) * (r + jitter)
      });
    }

    strokeMainPath(pts, '#38bdf8', 1.4, 8, 0.8 * envelope);
    strokeMainPath(pts, '#ffffff', 0.55, 3, 0.96 * envelope);

    const head = pts[pts.length - 1];
    ctx.save();
    ctx.globalAlpha = 0.95 * envelope;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function renderStrikeAndFlash(imgW, imgH, s, cycleIdx) {
    if (!currentBolt || lastCycleIdx !== cycleIdx) {
      currentBolt = generateStrikeBolt(imgW, imgH);
      lastCycleIdx = cycleIdx;
    }

    const extendT = Math.min(1, s / 0.24);
    const easedExtend = 1 - Math.pow(1 - extendT, 2.6);
    const fadeOut = s < 0.24 ? 1 : Math.pow(1 - (s - 0.24) / 0.76, 1.6);
    const alpha = Math.max(0, Math.min(1, fadeOut));

    const flashAlpha = Math.sin(Math.min(1, s / 0.55) * Math.PI) * 0.14;
    if (flashAlpha > 0.004) {
      const xStart = imgW * GAP_START_PCT;
      const spanW = (imgW + END_EXTRA_PX) - xStart;
      const grad = ctx.createLinearGradient(xStart, imgH * 0.5, imgW + END_EXTRA_PX, imgH * 0.5);
      grad.addColorStop(0, `rgba(56, 189, 248, ${(flashAlpha * 1.1).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(224, 242, 254, ${(flashAlpha * 0.75).toFixed(3)})`);
      grad.addColorStop(0.88, `rgba(56, 189, 248, ${(flashAlpha * 0.95).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.save();
      ctx.fillStyle = grad;
      ctx.filter = 'blur(8px)';
      ctx.fillRect(xStart, imgH * 0.22, spanW, imgH * 0.56);
      ctx.restore();
    }

    const visibleCount = Math.max(2, Math.round(easedExtend * currentBolt.mainPts.length));
    const visiblePts = currentBolt.mainPts.slice(0, visibleCount);

    currentBolt.branches.forEach((br) => {
      if (easedExtend >= br.triggerAt) {
        strokeTaperedPath(br.pts, '#38bdf8', br.width + 0.55, 6, alpha * 0.58);
        strokeTaperedPath(br.pts, '#e0f2fe', br.width * 0.55, 2, alpha * 0.85);
      }
    });

    strokeMainPath(visiblePts, '#38bdf8', 1.45, 8, alpha * 0.84);
    strokeMainPath(visiblePts, '#ffffff', 0.55, 3, alpha * 0.96);

    const start = visiblePts[0];
    const tip = visiblePts[visiblePts.length - 1];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(start.x, start.y, 1.2, 0, Math.PI * 2);
    ctx.arc(tip.x, tip.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render(now) {
    if (document.hidden || !isLoginScreenActive()) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setTimeout(() => requestAnimationFrame(render), 500);
      return;
    }

    if (!startedAt) startedAt = now;
    const size = syncSize();

    if (size) {
      const elapsed = now - startedAt;
      const cycleIdx = Math.floor(elapsed / CYCLE_MS);
      const t = elapsed % CYCLE_MS;

      ctx.clearRect(0, 0, size.totalW, size.totalH);

      if (t < ORBIT_MS) {
        renderOrbitOnQ(size.imgW, size.imgH, t / ORBIT_MS);
      } else if (t < ORBIT_MS + STRIKE_MS) {
        renderStrikeAndFlash(size.imgW, size.imgH, (t - ORBIT_MS) / STRIKE_MS, cycleIdx);
      }
    }

    requestAnimationFrame(render);
  }

  window.addEventListener('resize', syncSize);
  requestAnimationFrame(render);
})();

// 2. RY-CUBE DIAM + PERCIKAN LISTRIK TIPIS DARI TENGAH (JEDA 1.8 - 3.2s)
(function setupRyCubeCenterElectric() {
  const canvas = document.getElementById('ryCubeElectricCanvas');
  if (!canvas) return;

  function isLoginScreenActive() {
    const el = document.getElementById('loginScreen');
    if (!el) return false;
    const style = window.getComputedStyle(el);
    return !el.classList.contains('hidden') && style.display !== 'none' && style.visibility !== 'hidden';
  }

  const ctx = canvas.getContext('2d');
  const SIZE = 96;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(SIZE * dpr);
  canvas.height = Math.floor(SIZE * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cx = SIZE / 2;
  const cy = SIZE / 2;
  let sparks = [];
  let nextBurstAt = 0;

  function spawnCenterSparks() {
    const branchCount = 3 + Math.floor(Math.random() * 2);
    for (let b = 0; b < branchCount; b++) {
      const angle = Math.random() * Math.PI * 2;
      const totalLen = 18 + Math.random() * 20;
      const segments = 4;
      const pts = [{ x: cx, y: cy }];

      for (let s = 1; s <= segments; s++) {
        const t = s / segments;
        const jitter = (Math.random() - 0.5) * 8;
        const perp = angle + Math.PI / 2;
        pts.push({
          x: cx + Math.cos(angle) * totalLen * t + Math.cos(perp) * jitter,
          y: cy + Math.sin(angle) * totalLen * t + Math.sin(perp) * jitter
        });
      }

      sparks.push({
        pts,
        life: 1.0,
        decay: 0.065 + Math.random() * 0.03,
        width: 0.7 + Math.random() * 0.55,
        color: Math.random() > 0.35 ? '#7dd3fc' : '#ffffff'
      });
    }
  }

  function render(now) {
    if (document.hidden || !isLoginScreenActive()) {
      ctx.clearRect(0, 0, SIZE, SIZE);
      setTimeout(() => requestAnimationFrame(render), 500);
      return;
    }

    if (now >= nextBurstAt) {
      spawnCenterSparks();
      nextBurstAt = now + 1800 + Math.random() * 1400;
    }

    ctx.clearRect(0, 0, SIZE, SIZE);

    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life -= sp.decay;
      if (sp.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = sp.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 5;

      ctx.beginPath();
      sp.pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 1.3 * sp.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();

// 3. AUDIO HOLO-CLICK (SOFT VOLUME) + PERCIKAN LISTRIK TIPIS LOGIN
(function setupLoginHoloSound() {
  const HOLO_SOUND_URL = 'assets/holo-click.mp3';
  const MOVE_THROTTLE_MS = 240;
  const MOVE_MIN_DISTANCE_PX = 18;

  let baseAudio = null;
  let lastMoveSoundAt = 0;
  let lastClickSoundAt = 0;
  let lastX = null;
  let lastY = null;

  let sparkCanvas = null;
  let sparkCtx = null;
  let sparks = [];
  let sparkRafId = null;

  function isLoginScreenActive() {
    const el = document.getElementById('loginScreen');
    if (!el) return false;
    const style = window.getComputedStyle(el);
    return !el.classList.contains('hidden') && style.display !== 'none' && style.visibility !== 'hidden';
  }

  function ensureSparkCanvas() {
    if (sparkCanvas && document.body.contains(sparkCanvas)) return;
    sparkCanvas = document.createElement('canvas');
    sparkCanvas.id = 'holoClickSparkCanvas';
    sparkCanvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:60;';
    document.body.appendChild(sparkCanvas);
    sparkCtx = sparkCanvas.getContext('2d');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sparkCanvas.width = Math.floor(window.innerWidth * dpr);
      sparkCanvas.height = Math.floor(window.innerHeight * dpr);
      sparkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
  }

  function spawnElectricSparks(x, y, intensity = 'soft') {
    if (!isLoginScreenActive()) return;
    ensureSparkCanvas();

    const isClick = intensity === 'click';
    const branchCount = isClick ? 6 : 3;
    const maxLen = isClick ? 30 : 18;
    const minLen = isClick ? 12 : 7;

    for (let i = 0; i < branchCount; i++) {
      const baseAngle = Math.random() * Math.PI * 2;
      const totalLen = minLen + Math.random() * (maxLen - minLen);
      const segments = isClick ? 4 : 3;
      const points = [{ x, y }];

      for (let s = 1; s <= segments; s++) {
        const t = s / segments;
        const jitter = (Math.random() - 0.5) * (isClick ? 8 : 5);
        const perpAngle = baseAngle + Math.PI / 2;
        points.push({
          x: x + Math.cos(baseAngle) * totalLen * t + Math.cos(perpAngle) * jitter,
          y: y + Math.sin(baseAngle) * totalLen * t + Math.sin(perpAngle) * jitter
        });
      }

      sparks.push({
        points,
        life: 1.0,
        decay: isClick ? 0.08 : 0.11,
        width: isClick ? (0.9 + Math.random() * 0.7) : (0.6 + Math.random() * 0.45),
        color: Math.random() > 0.35 ? '#7dd3fc' : '#e0f2fe'
      });
    }

    if (!sparkRafId) {
      sparkRafId = requestAnimationFrame(renderSparks);
    }
  }

  function renderSparks() {
    if (!sparkCtx || !sparkCanvas) {
      sparkRafId = null;
      return;
    }

    sparkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (document.hidden || !isLoginScreenActive()) {
      sparks = [];
      sparkRafId = null;
      return;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life -= sp.decay;
      if (sp.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }

      sparkCtx.save();
      sparkCtx.globalAlpha = Math.max(0, sp.life);
      sparkCtx.strokeStyle = sp.color;
      sparkCtx.lineWidth = sp.width;
      sparkCtx.lineCap = 'round';
      sparkCtx.lineJoin = 'round';
      sparkCtx.shadowColor = '#38bdf8';
      sparkCtx.shadowBlur = 7;

      sparkCtx.beginPath();
      sp.points.forEach((pt, idx) => {
        if (idx === 0) sparkCtx.moveTo(pt.x, pt.y);
        else sparkCtx.lineTo(pt.x, pt.y);
      });
      sparkCtx.stroke();

      const origin = sp.points[0];
      sparkCtx.fillStyle = '#ffffff';
      sparkCtx.beginPath();
      sparkCtx.arc(origin.x, origin.y, 1.3 * sp.life, 0, Math.PI * 2);
      sparkCtx.fill();
      sparkCtx.restore();
    }

    if (sparks.length > 0) {
      sparkRafId = requestAnimationFrame(renderSparks);
    } else {
      sparkRafId = null;
    }
  }

  function initHoloAudio() {
    if (!baseAudio) {
      baseAudio = new Audio(HOLO_SOUND_URL);
      baseAudio.preload = 'auto';
      baseAudio.volume = 0.18;
    }
    return baseAudio;
  }

  function playHoloSound(volume = 0.18, x = null, y = null, intensity = 'soft') {
    if (!isLoginScreenActive()) return;
    try {
      const src = initHoloAudio();
      const sfx = src.cloneNode();
      sfx.volume = volume;
      const p = sfx.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}

    let sx = x;
    let sy = y;
    if (sx === null || sy === null) {
      const active = document.activeElement;
      if (active && active !== document.body && active.getBoundingClientRect) {
        const rect = active.getBoundingClientRect();
        sx = rect.left + rect.width * (0.2 + Math.random() * 0.6);
        sy = rect.top + rect.height * 0.5;
      } else {
        sx = lastX !== null ? lastX : window.innerWidth / 2;
        sy = lastY !== null ? lastY : window.innerHeight / 2;
      }
    }
    spawnElectricSparks(sx, sy, intensity);
  }

  document.addEventListener('pointerdown', (e) => {
    if (!isLoginScreenActive()) return;
    const now = Date.now();
    if (now - lastClickSoundAt < 70) return;
    lastClickSoundAt = now;
    lastX = e.clientX;
    lastY = e.clientY;
    playHoloSound(0.18, e.clientX, e.clientY, 'click');
  }, { passive: true, capture: true });

  document.addEventListener('mousemove', (e) => {
    if (!isLoginScreenActive()) return;
    const now = Date.now();

    if (lastX === null || lastY === null) {
      lastX = e.clientX;
      lastY = e.clientY;
      return;
    }

    const dist = Math.hypot(e.clientX - lastX, e.clientY - lastY);
    if (dist < MOVE_MIN_DISTANCE_PX) return;
    if (now - lastMoveSoundAt < MOVE_THROTTLE_MS) return;

    lastX = e.clientX;
    lastY = e.clientY;
    lastMoveSoundAt = now;
    playHoloSound(0.06, e.clientX, e.clientY, 'soft');
  }, { passive: true });

  document.addEventListener('keydown', () => {
    if (!isLoginScreenActive()) return;
    const now = Date.now();
    if (now - lastClickSoundAt < 80) return;
    lastClickSoundAt = now;
    playHoloSound(0.10, null, null, 'soft');
  }, { passive: true });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initHoloAudio();
      ensureSparkCanvas();
    });
  } else {
    initHoloAudio();
    ensureSparkCanvas();
  }
})();
