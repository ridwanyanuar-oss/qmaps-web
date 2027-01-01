// ==========================================================================
// QMAPS MODULE: MOBILE CINEMATIC BOOT LOADER & VERIFICATION OVERLAY
// (PORTRAIT NATIVE + 3 CLAW + SHOCKWAVE/SUPERNOVA + LOGO FIXED)
// ==========================================================================
(function () {
  window.__QMAPS_BOOT_CINEMATIC_LOADED__ = true;
  const VOL = { welcome: 0.20, optimus: 0.08, whoosh: 0.06, transform: 0.09, duckWhoosh: 0.01, duckTransform: 0.018, holoLoad: 0.15, crack: 0.20, tts: 0.12 };

  const CSS = `
    #qmapsBootOverlay,#qmapsVerifyOverlay{position:fixed;inset:0;z-index:2147483647;background:radial-gradient(circle at 50% 45%,#112236 0%,#070f1b 62%,#03060c 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px;overflow:hidden;transition:opacity .22s ease-out,visibility .22s ease-out}
    #qmapsBootOverlay.boot-fade-out,#qmapsVerifyOverlay.is-exiting{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
    #qmapsVerifyOverlay{display:none;opacity:0;visibility:hidden;pointer-events:none}
    #qmapsVerifyOverlay.is-visible{display:flex!important;opacity:1!important;visibility:visible!important;pointer-events:all!important}
    #bootEarthCrackCanvas{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2}
    .mb-supernova{position:absolute;left:50%;top:50%;width:420px;height:420px;border-radius:50%;transform:translate(-50%,-50%) scale(.05);background:radial-gradient(circle,#fff 0%,rgba(224,242,254,.92) 18%,rgba(56,189,248,.62) 38%,rgba(14,165,233,.2) 55%,transparent 70%);mix-blend-mode:screen;opacity:0;pointer-events:none;z-index:4;animation:mbNova 1.95s cubic-bezier(.22,1,.36,1) .08s forwards}
    .mb-shockwave{position:absolute;left:50%;top:50%;width:48px;height:48px;border-radius:50%;transform:translate(-50%,-50%) scale(.2);border:2px solid rgba(224,242,254,.95);box-shadow:0 0 24px rgba(56,189,248,.85),inset 0 0 14px rgba(56,189,248,.6);opacity:0;pointer-events:none;z-index:5}
    .mb-shockwave.go{animation:mbWave .9s cubic-bezier(.16,1,.3,1) forwards}
    .mb-mech-ring{position:absolute;left:50%;top:50%;width:190px;height:190px;border-radius:50%;transform:translate(-50%,-50%) scale(1.35);border:1.5px solid rgba(125,211,252,.85);box-shadow:0 0 18px rgba(56,189,248,.7),inset 0 0 12px rgba(224,242,254,.45);opacity:0;pointer-events:none;z-index:5}
    .mb-mech-ring.snap{animation:mbSnap .28s cubic-bezier(.16,1,.3,1) forwards}
    .mb-flash{position:absolute;left:50%;top:46%;width:160vmax;height:160vmax;border-radius:50%;transform:translate(-50%,-50%) scale(.3);background:radial-gradient(circle,rgba(255,255,255,.98) 0%,rgba(186,230,253,.75) 26%,rgba(56,189,248,.35) 50%,transparent 70%);opacity:0;pointer-events:none;mix-blend-mode:screen;z-index:20}
    .mb-flash.go{animation:mbFlash .88s cubic-bezier(.16,1,.3,1) forwards}
    .mb-flash.fast{animation:mbFlashFast .16s ease-out forwards}
    .mb-stage{position:relative;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;max-width:340px;background:transparent!important}
    .mb-logo{max-width:68vw;max-height:46px;width:auto;height:auto;object-fit:contain;position:relative;z-index:6;filter:drop-shadow(0 0 14px rgba(56,189,248,.42))}
    .mb-logo.kt{max-width:44vw;max-height:34px}
    .mb-logo-top{opacity:0;transform:translateY(-46px) scale(.9);animation:mbInY .82s cubic-bezier(.16,1,.3,1) .05s forwards}
    .mb-logo-bot{opacity:0;transform:translateY(46px) scale(.9);animation:mbInY .82s cubic-bezier(.16,1,.3,1) .05s forwards}
    .mb-logo.pulse{opacity:1!important;transform:translateY(0) scale(1);animation:mbLogoPulse .95s cubic-bezier(.22,1,.36,1) forwards}
    .mb-claw-slot{position:relative;width:36px;height:86px;display:flex;align-items:center;justify-content:center;z-index:7;pointer-events:none}
    .mb-beat-line{position:absolute;width:2.5px;height:0;border-radius:99px;background:linear-gradient(180deg,transparent,rgba(56,189,248,.85),#fff,rgba(56,189,248,.85),transparent);box-shadow:0 0 16px rgba(125,211,252,.95);opacity:0;animation:mbBeatIn .5s cubic-bezier(.22,1,.36,1) .82s forwards}
    .mb-beat-line.beat{animation:mbBeatPulse .15s ease-out forwards;height:52px;opacity:1}
    .mb-beat-line.shrink{animation:mbBeatShrink .22s cubic-bezier(.4,0,.2,1) forwards}
    .mb-claw{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:0;transform:rotate(0deg) scale(.2);transition:opacity .26s,transform .26s,filter .26s}
    .mb-claw.on{animation:mbClawIn .4s cubic-bezier(.16,1,.3,1) forwards}
    .mb-claw.shatter{opacity:0!important;transform:rotate(25deg) scale(1.25)!important;filter:blur(3px) brightness(1.8)!important}
    .mb-blade{position:absolute;border-radius:99px;background:linear-gradient(180deg,transparent 0%,rgba(56,189,248,.88) 18%,#fff 50%,rgba(56,189,248,.88) 82%,transparent 100%);box-shadow:0 0 12px #38bdf8,0 0 22px rgba(224,242,254,.95);clip-path:polygon(50% 0%,100% 50%,50% 100%,0% 50%);transform-origin:center center}
    .mb-claw.on .mb-blade.c{width:2.8px;height:94px;animation:mbExtend 2.2s cubic-bezier(.22,1,.36,1) .04s forwards}
    .mb-claw.on .mb-blade.l{left:5px;width:2px;height:72px;animation:mbExtend 2.1s cubic-bezier(.22,1,.36,1) .12s forwards}
    .mb-claw.on .mb-blade.r{right:5px;width:2px;height:72px;animation:mbExtend 2.1s cubic-bezier(.22,1,.36,1) .2s forwards}
    .mb-claw-static{position:relative;width:30px;height:76px;display:flex;align-items:center;justify-content:center;transform:rotate(25deg);z-index:7}
    .mb-claw-static .mb-blade.c{width:2.6px;height:80px}.mb-claw-static .mb-blade.l{left:4px;width:1.8px;height:60px}.mb-claw-static .mb-blade.r{right:4px;width:1.8px;height:60px}
    .mb-spark{position:absolute;width:3.5px;height:28px;border-radius:99px;background:linear-gradient(180deg,transparent,#fff,#7dd3fc,transparent);box-shadow:0 0 14px #fff,0 0 24px #38bdf8;top:-15%;opacity:0}
    .mb-claw.on .mb-spark{animation:mbSpark 2.1s cubic-bezier(.25,.1,.25,1) .14s forwards}
    .mb-spin{position:relative;z-index:6;margin-top:18px;width:38px;height:38px;display:flex;align-items:center;justify-content:center}
    .mb-r1{position:absolute;inset:0;border-radius:50%;border:1.5px solid rgba(56,189,248,.16);border-top-color:#38bdf8;border-right-color:rgba(186,230,253,.65);animation:mbRot 1.15s linear infinite}
    .mb-r2{position:absolute;inset:6px;border-radius:50%;border:1.5px solid transparent;border-bottom-color:#7dd3fc;border-left-color:rgba(224,242,254,.55);animation:mbRotR 1.65s linear infinite}
    .mb-core{width:6px;height:6px;border-radius:50%;background:#e0f2fe;box-shadow:0 0 10px #38bdf8}
    #qmapsVerifyOverlay.is-granted .mb-core{background:#34d399;box-shadow:0 0 14px #10b981}
    #qmapsVerifyOverlay.is-denied .mb-core{background:#f87171;box-shadow:0 0 14px #ef4444}
    .mb-sub{position:relative;z-index:6;margin-top:12px;font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#e0f2fe;text-shadow:0 0 10px rgba(56,189,248,.45),0 2px 6px #000;text-align:center}
    .mb-bar{position:relative;z-index:6;margin-top:10px;width:160px;height:1.5px;background:rgba(56,189,248,.18);border-radius:99px;overflow:hidden}
    .mb-bar::after{content:"";position:absolute;top:0;left:-50%;width:50%;height:100%;background:linear-gradient(90deg,transparent,#38bdf8,#fff,transparent);animation:mbScan 1.35s ease-in-out infinite}
    .mb-ry{position:relative;z-index:6;margin-top:18px;display:flex;flex-direction:column;align-items:center;gap:4px;opacity:0;transform:scale(.92);animation:mbCubeIn .75s cubic-bezier(.22,1,.36,1) .3s forwards;background:transparent!important}
    .mb-ry-pow{font-size:8px;font-weight:700;letter-spacing:.28em;color:#7dd3fc;text-transform:uppercase;text-shadow:0 0 8px rgba(56,189,248,.5),0 2px 5px #000}
    .mb-ry-box{position:relative;width:66px;height:66px;display:flex;align-items:center;justify-content:center}
    .mb-ry-box img{position:relative;z-index:1;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 0 12px rgba(56,189,248,.65))}
    #bootRyCubeElectricCanvas{position:absolute;left:50%;top:50%;width:128px;height:128px;transform:translate(-50%,-50%);pointer-events:none;z-index:2}
    .mb-ry-t{font-size:11.5px;font-weight:800;letter-spacing:.18em;color:#f8fafc;text-transform:uppercase;text-shadow:0 0 10px rgba(56,189,248,.65),0 2px 5px #000}
    .mb-ry-s{font-size:7.5px;font-weight:600;letter-spacing:.22em;color:#7dd3fc;text-transform:uppercase;opacity:.9;text-shadow:0 2px 5px #000}
    .mv-prog{display:none;flex-direction:column;align-items:center;gap:10px;margin-top:20px;width:88vw;max-width:340px;position:relative;z-index:15}
    .mv-track{width:100%;height:10px;border-radius:2px;background:rgba(2,6,23,.75);border:1px solid rgba(52,211,153,.55);overflow:hidden}
    .mv-fill{width:0%;height:100%;background:repeating-linear-gradient(-55deg,#10b981 0,#10b981 8px,#34d399 8px,#34d399 14px);box-shadow:0 0 16px rgba(52,211,153,.9);transition:width .08s linear}
    .mv-lbl{width:100%;display:flex;justify-content:space-between;font-size:13px;font-weight:900;letter-spacing:.12em;color:#a7f3d0;text-shadow:0 0 12px rgba(16,185,129,.7)}
    .mv-log{width:100%;font-size:9px;letter-spacing:.14em;color:#7dd3fc;text-align:left;opacity:.9}
    @keyframes mbInY{to{opacity:1;transform:translateY(0) scale(1)}}
    @keyframes mbLogoPulse{0%{opacity:1;transform:translateY(0) scale(1)}35%{opacity:1;transform:translateY(0) scale(1.05);filter:drop-shadow(0 0 22px rgba(186,230,253,.9)) brightness(1.22)}100%{opacity:1;transform:translateY(0) scale(1)}}
    @keyframes mbCubeIn{to{opacity:1;transform:scale(1)}}
    @keyframes mbBeatIn{from{height:0;opacity:0}to{height:52px;opacity:1}}
    @keyframes mbBeatPulse{0%{transform:scaleY(1.28) scaleX(2.1);box-shadow:0 0 24px #fff,0 0 36px #38bdf8}100%{transform:scaleY(.95) scaleX(1)}}
    @keyframes mbBeatShrink{0%{height:52px;opacity:1;transform:rotate(0)}65%{height:12px;opacity:1;transform:rotate(18deg)}100%{height:4px;opacity:0;transform:rotate(25deg)}}
    @keyframes mbClawIn{0%{opacity:.4;transform:rotate(8deg) scale(.25)}100%{opacity:1;transform:rotate(25deg) scale(1)}}
    @keyframes mbExtend{0%{opacity:.5;transform:scaleY(.15)}22%{opacity:.95;transform:scaleY(.55)}100%{opacity:1;transform:scaleY(1.12)}}
    @keyframes mbSpark{0%{top:-12%;opacity:0}18%{opacity:1}85%{opacity:.9}100%{top:96%;opacity:0}}
    @keyframes mbNova{0%{opacity:.12;transform:translate(-50%,-50%) scale(.05)}35%{opacity:.85;transform:translate(-50%,-50%) scale(.6)}45%{opacity:1;transform:translate(-50%,-50%) scale(1.65)}100%{opacity:0;transform:translate(-50%,-50%) scale(2.2)}}
    @keyframes mbWave{0%{opacity:.95;transform:translate(-50%,-50%) scale(.2)}100%{opacity:0;transform:translate(-50%,-50%) scale(10)}}
    @keyframes mbSnap{0%{opacity:.9;transform:translate(-50%,-50%) scale(1.4)}100%{opacity:0;transform:translate(-50%,-50%) scale(.22)}}
    @keyframes mbFlash{0%{opacity:0;transform:translate(-50%,-50%) scale(.25)}18%{opacity:.95;transform:translate(-50%,-50%) scale(.95)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.3)}}
    @keyframes mbFlashFast{0%{opacity:0;transform:translate(-50%,-50%) scale(.6)}45%{opacity:1;transform:translate(-50%,-50%) scale(1.35)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}}
    @keyframes mbRot{to{transform:rotate(360deg)}}@keyframes mbRotR{to{transform:rotate(-360deg)}}
    @keyframes mbScan{0%{left:-55%}100%{left:110%}}
  `;

  const ensureCss = () => { if (!document.getElementById('qmapsMobBootCss')) { const s = document.createElement('style'); s.id = 'qmapsMobBootCss'; s.textContent = CSS; document.head.appendChild(s); } };
  const ensureAudio = () => {
    if (!document.getElementById('bootWelcomeSfx')) document.body.insertAdjacentHTML('beforeend', `<audio id="bootWelcomeSfx" preload="auto" playsinline><source src="assets/welcome.mp3" type="audio/mpeg"><source src="/assets/welcome.mp3" type="audio/mpeg"></audio>`);
    if (!document.getElementById('bootOptimusMp3')) document.body.insertAdjacentHTML('beforeend', `
      <audio id="bootOptimusMp3" preload="auto" playsinline><source src="qmaps/optimus.mp3" type="audio/mpeg"><source src="/qmaps/optimus.mp3" type="audio/mpeg"><source src="optimus.mp3" type="audio/mpeg"></audio>
      <audio id="bootTransformSfx" preload="auto" playsinline><source src="transform.mp3" type="audio/mpeg"><source src="/transform.mp3" type="audio/mpeg"><source src="qmaps/transform.mp3" type="audio/mpeg"></audio>
      <audio id="bootWhooshSfx" preload="auto" playsinline><source src="boot-whoosh.mp3" type="audio/mpeg"><source src="/boot-whoosh.mp3" type="audio/mpeg"><source src="qmaps/boot-whoosh.mp3" type="audio/mpeg"></audio>
      <audio id="bootHoloLoadSfx" preload="auto" playsinline><source src="assets/holo-load.mp3" type="audio/mpeg"><source src="/assets/holo-load.mp3" type="audio/mpeg"><source src="qmaps/assets/holo-load.mp3" type="audio/mpeg"></audio>
    `);
  };

  function fadeVol(el, target, dur = 420, done = null) {
    if (!el) return done?.();
    if (el.__fRaf) cancelAnimationFrame(el.__fRaf);
    const v0 = el.volume, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / Math.max(1, dur));
      el.volume = Math.max(0, Math.min(1, v0 + (target - v0) * (1 - Math.pow(1 - t, 3))));
      if (t < 1 && !el.paused) el.__fRaf = requestAnimationFrame(step); else { el.__fRaf = null; done?.(); }
    };
    el.__fRaf = requestAnimationFrame(step);
  }
  const stopId = id => { const e = document.getElementById(id); if (!e) return; if (e.__fRaf) cancelAnimationFrame(e.__fRaf); try { e.pause(); e.currentTime = 0; } catch (_) {} };
  const stopAll = () => { ['bootWhooshSfx','bootTransformSfx','bootOptimusMp3','bootWelcomeSfx','bootHoloLoadSfx'].forEach(stopId); try { window.speechSynthesis?.cancel(); } catch (_) {} };

  let qCtx = null, dCurve = null;
  function playCrack(intensity = 1, panVal = 0) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!qCtx) qCtx = new AC(); if (qCtx.state === 'suspended') qCtx.resume();
      if (!dCurve) { dCurve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = (i * 2) / 256 - 1; dCurve[i] = (91 * x * 20 * Math.PI / 180) / (Math.PI + 88 * Math.abs(x)); } }
      const now = qCtx.currentTime, dur = 0.52 + Math.random() * 0.16, pan = qCtx.createStereoPanner();
      pan.pan.value = Math.max(-0.85, Math.min(0.85, panVal)); pan.connect(qCtx.destination);
      const buf = qCtx.createBuffer(1, Math.floor(qCtx.sampleRate * dur), qCtx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) { const k = i / d.length; d[i] = (Math.random() * 2 - 1) * (Math.sin(k * 90) > 0.35 ? 1 : 0.42) * Math.pow(1 - k, 1.15); }
      const src = qCtx.createBufferSource(), lp = qCtx.createBiquadFilter(), ws = qCtx.createWaveShaper(), g = qCtx.createGain();
      src.buffer = buf; lp.type = 'lowpass'; lp.frequency.setValueAtTime(240 + intensity * 120, now); lp.frequency.exponentialRampToValueAtTime(62, now + dur); lp.Q.value = 2.2;
      ws.curve = dCurve; ws.oversample = '2x';
      g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(VOL.crack * intensity, now + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(lp); lp.connect(ws); ws.connect(g); g.connect(pan); src.start(now);
    } catch (_) {}
  }

  let played = false;
  window.startQmapsInitialBootLoader = function () {
    if (played) return; played = true; ensureCss(); ensureAudio();
    if (!document.getElementById('qmapsBootOverlay')) {
      document.body.insertAdjacentHTML('beforeend', `
        <div id="qmapsBootOverlay" aria-hidden="true">
          <div id="mbFlash" class="mb-flash"></div>
          <canvas id="bootEarthCrackCanvas" aria-hidden="true"></canvas>
          <div class="mb-stage">
            <div id="mbWave" class="mb-shockwave"></div>
            <div id="mbRing" class="mb-mech-ring"></div>
            <div class="mb-supernova"></div>
            <img src="qmapsportal.png" alt="Q-MAPS Portal" class="mb-logo mb-logo-top" />
            <div class="mb-claw-slot">
              <div id="mbBeat" class="mb-beat-line"></div>
              <div id="mbClaw" class="mb-claw"><span class="mb-blade l"></span><span class="mb-blade c"></span><span class="mb-blade r"></span><span class="mb-spark"></span></div>
            </div>
            <img src="logo-ktng.png" alt="KT&G TSPM" class="mb-logo kt mb-logo-bot" />
          </div>
          <div class="mb-spin"><div class="mb-r1"></div><div class="mb-r2"></div><div class="mb-core"></div></div>
          <div class="mb-sub">WELCOME TO THE Q-MAPS SYSTEM</div>
          <div class="mb-bar"></div>
          <div class="mb-ry">
            <div class="mb-ry-pow">POWER BY :</div>
            <div class="mb-ry-box"><canvas id="bootRyCubeElectricCanvas" aria-hidden="true"></canvas><img src="assets/ry-cube.png" alt="RY-CUBE" /></div>
            <div class="mb-ry-t">RY CUBE TECHNOLOGY</div>
            <div class="mb-ry-s">ARCHITECTING FUTURE SYSTEMS</div>
          </div>
        </div>
      `);
    }

    let dismissed = false, exiting = false, voiceOn = false, optOn = false, crackOn = false, exitT = null, fbT = null;

    function startCracks() {
      if (crackOn || dismissed) return; crackOn = true;
      const cv = document.getElementById('bootEarthCrackCanvas'); if (!cv) return;
      const ctx = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.max(4, Math.round(w / 140)), rows = Math.max(6, Math.round(h / 150)), cw = w / cols, ch = h / rows, g = [];
      for (let r = 0; r <= rows; r++) { g[r] = []; for (let c = 0; c <= cols; c++) g[r][c] = { x: c * cw + (c && c < cols ? (Math.random() - 0.5) * cw * 0.7 : 0), y: r * ch + (r && r < rows ? (Math.random() - 0.5) * ch * 0.7 : 0) }; }
      const diag = Math.hypot(w, h) || 1, cracks = [];
      const push = (p0, p1, width, segs = 6) => {
        const dx = p1.x - p0.x, dy = p1.y - p0.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, pts = [p0];
        for (let i = 1; i < segs; i++) { const t = i / segs, j = (Math.random() - 0.5) * 12; pts.push({ x: p0.x + dx * t + nx * j, y: p0.y + dy * t + ny * j }); }
        pts.push(p1);
        cracks.push({ pts, width, startMs: (Math.hypot((p0.x + p1.x) * 0.5, h - (p0.y + p1.y) * 0.5) / diag) * 1450 + Math.random() * 140, dur: 220 + Math.random() * 120 });
      };
      for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
        if (c < cols) push(g[r][c], g[r][c + 1], 1.8 + Math.random() * 2);
        if (r < rows) push(g[r][c], g[r + 1][c], 1.8 + Math.random() * 2);
        if (c < cols && r < rows && Math.random() > 0.35) push(g[r][c], g[r + 1][c + 1], 1.1 + Math.random() * 1.4, 5);
      }
      [{d:0,p:-.7,i:1},{d:360,p:-.2,i:.88},{d:720,p:.25,i:.85},{d:1080,p:.7,i:.92}].forEach(wv => setTimeout(() => !dismissed && playCrack(wv.i, wv.p), wv.d));
      const tr = (pts, frac, ox, oy) => {
        const m = Math.max(0.05, Math.min(pts.length - 1, frac * (pts.length - 1))), fi = Math.floor(m), f = m - fi;
        ctx.beginPath(); ctx.moveTo(pts[0].x + ox, pts[0].y + oy);
        for (let k = 1; k <= fi; k++) ctx.lineTo(pts[k].x + ox, pts[k].y + oy);
        if (fi < pts.length - 1) ctx.lineTo(pts[fi].x + (pts[fi + 1].x - pts[fi].x) * f + ox, pts[fi].y + (pts[fi + 1].y - pts[fi].y) * f + oy);
        ctx.stroke();
      };
      const t0 = performance.now();
      const render = now => {
        if (dismissed || !document.getElementById('qmapsBootOverlay')) return ctx.clearRect(0, 0, w, h);
        const el = now - t0; ctx.clearRect(0, 0, w, h); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const c of cracks) {
          const loc = el - c.startMs; if (loc < 0) continue; const f = Math.min(1, loc / c.dur);
          ctx.globalAlpha = 0.28; ctx.strokeStyle = '#6ea8b0'; ctx.lineWidth = c.width + 2; tr(c.pts, f, -1, -1);
          ctx.globalAlpha = 0.96; ctx.strokeStyle = '#020406'; ctx.lineWidth = Math.max(0.75, c.width * 0.88); tr(c.pts, f, 0, 0);
        }
        ctx.globalAlpha = 1; requestAnimationFrame(render);
      };
      requestAnimationFrame(render);
    }

    function startCubeFx() {
      const cv = document.getElementById('bootRyCubeElectricCanvas'); if (!cv) return;
      const ctx = cv.getContext('2d'), S = 128, dpr = Math.min(devicePixelRatio || 1, 2), cx = S / 2, cy = S / 2;
      cv.width = cv.height = S * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let sparks = [], nextAt = 0;
      const render = now => {
        if (dismissed || !document.getElementById('qmapsBootOverlay')) return ctx.clearRect(0, 0, S, S);
        if (now >= nextAt) {
          for (let b = 0; b < 4; b++) {
            const ang = Math.random() * Math.PI * 2, len = 18 + Math.random() * 28, pts = [{ x: cx, y: cy }];
            for (let s = 1; s <= 5; s++) { const t = s / 5, j = (Math.random() - 0.5) * 8; pts.push({ x: cx + Math.cos(ang) * len * t + Math.cos(ang + 1.57) * j, y: cy + Math.sin(ang) * len * t + Math.sin(ang + 1.57) * j }); }
            sparks.push({ pts, p: 0, life: 1, col: Math.random() > 0.35 ? '#7dd3fc' : '#fff' });
          }
          nextAt = now + 900 + Math.random() * 500;
        }
        ctx.clearRect(0, 0, S, S);
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i]; s.p < 1 ? (s.p = Math.min(1, s.p + 0.08)) : (s.life -= 0.045);
          if (s.life <= 0) { sparks.splice(i, 1); continue; }
          const n = Math.max(1, Math.floor(s.p * (s.pts.length - 1)));
          ctx.save(); ctx.globalAlpha = s.life; ctx.strokeStyle = s.col; ctx.lineWidth = 1.1; ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.moveTo(s.pts[0].x, s.pts[0].y); for (let k = 1; k <= n; k++) ctx.lineTo(s.pts[k].x, s.pts[k].y); ctx.stroke(); ctx.restore();
        }
        requestAnimationFrame(render);
      };
      requestAnimationFrame(render);
    }

    const triggerBeat = () => {
      const r = document.getElementById('mbRing'), b = document.getElementById('mbBeat');
      if (r) { r.classList.remove('snap'); void r.offsetWidth; r.classList.add('snap'); }
      if (b && !b.classList.contains('shrink')) { b.classList.remove('beat'); void b.offsetWidth; b.classList.add('beat'); }
    };
    const playOpt = () => {
      if (optOn || dismissed) return; optOn = true;
      const o = document.getElementById('bootOptimusMp3'); if (!o) return;
      try { o.currentTime = 0; o.volume = 0.004; o.playbackRate = 1.03; o.play?.().then(() => fadeVol(o, VOL.optimus, 300)).catch(() => {}); } catch (_) {}
    };
    const exitToLogin = () => {
      if (exiting || dismissed) return; exiting = true; clearTimeout(exitT); clearTimeout(fbT);
      const el = document.getElementById('qmapsBootOverlay'); if (!el) return window.onQmapsBootComplete?.(true);
      document.getElementById('mbClaw')?.classList.add('shatter');
      setTimeout(() => {
        if (dismissed) return; dismissed = true;
        ['bootWelcomeSfx','bootOptimusMp3'].forEach(id => { const a = document.getElementById(id); if (a && !a.paused) fadeVol(a, 0, 220, () => stopId(id)); });
        const fl = document.getElementById('mbFlash'); if (fl) { fl.classList.remove('go','fast'); void fl.offsetWidth; fl.classList.add('fast'); }
        setTimeout(() => { el.classList.add('boot-fade-out'); window.onQmapsBootComplete?.(true); setTimeout(() => el.remove(), 240); }, 100);
      }, 280);
    };
    const playWelcome = () => {
      if (voiceOn || dismissed) return;
      const w = document.getElementById('bootWelcomeSfx'), aw = document.getElementById('bootWhooshSfx'), at = document.getElementById('bootTransformSfx');
      const duck = () => { voiceOn = true; fadeVol(aw, VOL.duckWhoosh, 400); fadeVol(at, VOL.duckTransform, 400); };
      if (w) {
        try {
          w.currentTime = 0; w.volume = 0.004;
          w.ontimeupdate = () => {
            if (!isFinite(w.duration) || w.duration <= 0.4) return;
            if (!optOn && (w.currentTime / w.duration) >= 0.15) playOpt();
            if (w.duration > 0.8 && w.currentTime >= w.duration - 0.55) { fadeVol(w, 0, 420); fadeVol(at, 0, 380); fadeVol(aw, 0, 380); clearTimeout(exitT); exitT = setTimeout(exitToLogin, 120); }
          };
          w.onended = () => { w.ontimeupdate = null; exitToLogin(); };
          w.play?.().then(() => { duck(); fadeVol(w, VOL.welcome, 520); }).catch(() => { duck(); setTimeout(playOpt, 300); exitT = setTimeout(exitToLogin, 1600); });
          return;
        } catch (_) {}
      }
      exitT = setTimeout(exitToLogin, 1600);
    };

    startCubeFx();
    setTimeout(() => { const a = document.getElementById('bootWhooshSfx'); if (a) { a.volume = VOL.whoosh; a.play?.().catch(() => {}); } }, 50);
    setTimeout(() => {
      const fl = document.getElementById('mbFlash'), wv = document.getElementById('mbWave');
      if (fl) { fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); }
      if (wv) { wv.classList.remove('go'); void wv.offsetWidth; wv.classList.add('go'); }
      document.querySelectorAll('#qmapsBootOverlay .mb-logo').forEach(im => { im.classList.remove('pulse'); void im.offsetWidth; im.classList.add('pulse'); });
      const a = document.getElementById('bootTransformSfx'); if (a) { a.volume = VOL.transform; a.play?.().catch(() => {}); }
      [0, 140, 280, 420, 560, 700, 840, 980].forEach(d => setTimeout(triggerBeat, d));
      setTimeout(() => {
        const b = document.getElementById('mbBeat'), cl = document.getElementById('mbClaw');
        if (b) { b.classList.remove('beat'); b.classList.add('shrink'); }
        if (cl) setTimeout(() => { cl.classList.remove('on'); void cl.offsetWidth; cl.classList.add('on'); }, 110);
      }, 1050);
      setTimeout(startCracks, 850);
    }, 850);
    setTimeout(playWelcome, 2000);
    setTimeout(exitToLogin, 4900);
    fbT = setTimeout(exitToLogin, 6800);
  };

  let vRes = null, pTimer = null, rTimer = null;
  const clearP = () => { if (pTimer) { clearInterval(pTimer); pTimer = null; } if (rTimer) { clearTimeout(rTimer); rTimer = null; } stopId('bootHoloLoadSfx'); };
  const playWelcomeDash = () => {
    ensureAudio(); const w = document.getElementById('bootWelcomeSfx'); if (!w) return;
    try { w.pause(); w.currentTime = 0; w.volume = 0.004; w.ontimeupdate = null; w.onended = null; w.play?.().then(() => fadeVol(w, VOL.welcome, 300)).catch(() => {}); } catch (_) {}
  };
  const closeVerify = () => {
    if (!vRes) return; clearP(); stopAll();
    const ok = vRes === 'granted'; vRes = null;
    const ov = document.getElementById('qmapsVerifyOverlay'), wp = document.getElementById('mvProg');
    if (wp) wp.style.display = 'none';
    ov?.classList.remove('is-visible','is-granted','is-denied');
    if (ok) setTimeout(playWelcomeDash, 220);
    window.onQmapsOverlayOkConfirmed?.(ok);
  };
  const ensureVerify = () => {
    ensureCss(); ensureAudio(); if (document.getElementById('qmapsVerifyOverlay')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="qmapsVerifyOverlay" aria-hidden="true">
        <div class="mb-stage"><img src="qmapsportal.png" alt="Q-MAPS" class="mb-logo" /><div class="mb-claw-static"><span class="mb-blade l"></span><span class="mb-blade c"></span><span class="mb-blade r"></span></div><img src="logo-ktng.png" alt="KT&G" class="mb-logo kt" /></div>
        <div class="mb-spin"><div class="mb-r1"></div><div class="mb-r2"></div><div class="mb-core"></div></div>
        <div id="mvStatus" class="mb-sub">VERIFYING CREDENTIAL...</div>
        <div class="mb-bar"></div>
        <div id="mvProg" class="mv-prog">
          <div class="mv-track"><div id="mvFill" class="mv-fill"></div></div>
          <div class="mv-lbl"><span id="mvText">INITIALIZING...</span><span id="mvPct">0%</span></div>
          <div id="mvLog" class="mv-log">&gt; AWAITING HANDSHAKE...</div>
        </div>
      </div>
    `);
  };
  window.startQmapsVerificationOverlay = () => {
    document.getElementById('qmapsBootOverlay')?.remove(); ensureVerify(); clearP(); vRes = null;
    const wp = document.getElementById('mvProg'), st = document.getElementById('mvStatus');
    if (wp) wp.style.display = 'none'; if (st) { st.textContent = 'VERIFYING CREDENTIAL...'; st.style.color = '#e0f2fe'; }
    document.getElementById('qmapsVerifyOverlay')?.classList.remove('is-granted','is-denied');
    document.getElementById('qmapsVerifyOverlay')?.classList.add('is-visible'); stopAll();
  };
  window.finishQmapsVerification = ok => {
    ensureVerify(); clearP(); vRes = ok ? 'granted' : 'denied';
    const ov = document.getElementById('qmapsVerifyOverlay'), st = document.getElementById('mvStatus'), wp = document.getElementById('mvProg');
    const fl = document.getElementById('mvFill'), tx = document.getElementById('mvText'), pc = document.getElementById('mvPct'), lg = document.getElementById('mvLog');
    ov?.classList.toggle('is-granted', ok); ov?.classList.toggle('is-denied', !ok);
    if (st) { st.textContent = ok ? 'CREDENTIALS VERIFIED' : 'CREDENTIAL NOT VALID'; st.style.color = ok ? '#a7f3d0' : '#fecaca'; }
    if (!ok) { if (wp) wp.style.display = 'none'; rTimer = setTimeout(closeVerify, 2000); return; }
    if (wp) wp.style.display = 'flex';
    const h = document.getElementById('bootHoloLoadSfx'), t0 = Date.now(); let done = false, useClk = false;
    const upd = p => {
      const c = Math.max(0, Math.min(100, Math.round(p)));
      if (fl) fl.style.width = c + '%'; if (pc) pc.textContent = c + '%';
      if (tx) tx.textContent = c >= 100 ? 'ACCESS GRANTED' : 'INITIALIZING...';
      if (lg) lg.textContent = c < 40 ? '> DECRYPTING BIOMETRIC TOKEN...' : c < 80 ? '> ESTABLISHING UPLINK...' : '> ENTERING MOBILE PORTAL...';
    };
    const fin = () => { if (done) return; done = true; upd(100); clearP(); closeVerify(); };
    if (h) { try { h.currentTime = 0; h.volume = 0.004; h.onended = fin; h.play?.().then(() => { useClk = true; fadeVol(h, VOL.holoLoad, 280); }).catch(() => {}); } catch (_) {} }
    pTimer = setInterval(() => {
      if (vRes !== 'granted') return clearP();
      const pct = (useClk && h && isFinite(h.duration) && h.duration > 0.1) ? (h.currentTime / h.duration) * 100 : ((Date.now() - t0) / 2200) * 100;
      upd(pct); if (pct >= 99.5 || h?.ended) fin();
    }, 30);
  };
})();
