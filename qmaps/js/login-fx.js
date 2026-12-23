// =========================================================================
// QMAPS MODULE: LOGIN VISUAL & AUDIO EFFECTS (DEFERRED)
// File: qmaps/js/login-fx.js
// Berisi: Listrik Tengah RY-CUBE & Holo-Click SFX + Percikan Klik
// =========================================================================

// 1. RY-CUBE DIAM + PERCIKAN LISTRIK TIPIS DARI TENGAH (JEDA 1.8 - 3.2s)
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
