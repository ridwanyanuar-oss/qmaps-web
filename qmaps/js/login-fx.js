// =========================================================================
// QMAPS MODULE: LOGIN VISUAL & AUDIO EFFECTS (DEFERRED)
// File: qmaps/js/login-fx.js
// Berisi: Listrik Merambat Keluar RY-CUBE & Holo-Click SFX + Percikan Klik
// =========================================================================

// 1. RY-CUBE DIAM + LISTRIK MERAMBAT KELUAR DARI DALAM BOX (JEDA 1.6 - 2.8s)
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
      const totalLen = 22 + Math.random() * 22;
      const segments = 6;
      const pts = [{ x: cx, y: cy }];

      for (let s = 1; s <= segments; s++) {
        const t = s / segments;
        const jitter = (Math.random() - 0.5) * 7;
        const perp = angle + Math.PI / 2;
        pts.push({
          x: cx + Math.cos(angle) * totalLen * t + Math.cos(perp) * jitter,
          y: cy + Math.sin(angle) * totalLen * t + Math.sin(perp) * jitter
        });
      }

      sparks.push({
        pts,
        progress: 0,
        extendSpeed: 0.08 + Math.random() * 0.04,
        life: 1.0,
        decay: 0.038 + Math.random() * 0.02,
        width: 0.75 + Math.random() * 0.55,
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
      nextBurstAt = now + 1600 + Math.random() * 1200;
    }

    ctx.clearRect(0, 0, SIZE, SIZE);

    let coreGlow = 0;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];

      // Tahap 1: merambat keluar dari dalam box
      if (sp.progress < 1) {
        sp.progress = Math.min(1, sp.progress + sp.extendSpeed);
      } else {
        // Tahap 2: tahan sebentar lalu memudar halus
        sp.life -= sp.decay;
      }

      if (sp.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }

      const exactIdx = sp.progress * (sp.pts.length - 1);
      const fullIdx = Math.floor(exactIdx);
      const frac = exactIdx - fullIdx;
      const tipX = fullIdx < sp.pts.length - 1
        ? sp.pts[fullIdx].x + (sp.pts[fullIdx + 1].x - sp.pts[fullIdx].x) * frac
        : sp.pts[sp.pts.length - 1].x;
      const tipY = fullIdx < sp.pts.length - 1
        ? sp.pts[fullIdx].y + (sp.pts[fullIdx + 1].y - sp.pts[fullIdx].y) * frac
        : sp.pts[sp.pts.length - 1].y;

      coreGlow = Math.max(coreGlow, sp.life * (1 - sp.progress * 0.55));

      ctx.save();
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = sp.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 6;

      ctx.beginPath();
      ctx.moveTo(sp.pts[0].x, sp.pts[0].y);
      for (let k = 1; k <= fullIdx; k++) {
        ctx.lineTo(sp.pts[k].x, sp.pts[k].y);
      }
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Titik ujung petir yang bergerak keluar
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 1.35 * sp.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Kilau lembut di inti dalam kubus saat listrik mulai menyembur keluar
    if (coreGlow > 0.02) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 14);
      g.addColorStop(0, `rgba(255, 255, 255, ${(coreGlow * 0.8).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(56, 189, 248, ${(coreGlow * 0.45).toFixed(3)})`);
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();

// 2. AUDIO HOLO-CLICK (SOFT VOLUME) + PERCIKAN LISTRIK TIPIS LOGIN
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
    sparkCanvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999;';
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
