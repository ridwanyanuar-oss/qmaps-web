// ==========================================================================
// QMAPS MODULE: CINEMATIC BOOT LOADER & CREDENTIAL VERIFICATION OVERLAY
// (TAPERED CRACKS AVOID CLAWS + TRANSFORMER.MP3 AT 30% WELCOME + NO SHAKE)
// ==========================================================================
(function () {
  window.__QMAPS_BOOT_CINEMATIC_LOADED__ = true;
  const VOL = { welcome: 0.20, transformer: 0.14, whoosh: 0.06, whooshExit: 0.08, transform: 0.09, duckWhoosh: 0.01, duckTransform: 0.018, holoLoad: 0.15, holoClick: 0.16, crack: 0.14, tts: 0.12, sub: 0.035, rasp: 0.018 };

  const CINEMATIC_CSS = `
    #qmapsBootOverlay, #qmapsVerifyOverlay { position: fixed; inset: 0; z-index: 2147483647; background: radial-gradient(circle at 50% 46%, #112236 0%, #070f1b 60%, #03060c 100%); display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; transition: opacity 0.22s ease-out, visibility 0.22s ease-out; }
    #qmapsBootOverlay.boot-fade-out, #qmapsVerifyOverlay.is-exiting { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }
    #qmapsVerifyOverlay { display: none; opacity: 0; visibility: hidden; pointer-events: none; }
    #qmapsVerifyOverlay.is-visible { display: flex !important; opacity: 1 !important; visibility: visible !important; pointer-events: all !important; }
    #bootEarthCrackCanvas { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 2; }
    .boot-stage, .vboot-stage { display: flex; align-items: center; justify-content: center; gap: 36px; position: relative; padding: 28px 52px; overflow: visible; z-index: 6; }
    .boot-circle-supernova { position: absolute; left: 50%; top: 50%; width: 680px; height: 680px; border-radius: 50%; transform: translate(-50%, -50%) scale(0.05); background: radial-gradient(circle at 50% 50%, rgba(255,255,255,1) 0%, rgba(224,242,254,0.92) 16%, rgba(56,189,248,0.65) 34%, rgba(14,165,233,0.22) 52%, rgba(14,165,233,0) 68%); mix-blend-mode: screen; opacity: 0; pointer-events: none; z-index: 4; animation: circleGrowExplodeFade 2.15s cubic-bezier(0.22, 1, 0.36, 1) 0.1s forwards; }
    .boot-shockwave { position: absolute; left: 50%; top: 50%; width: 64px; height: 64px; border-radius: 50%; transform: translate(-50%, -50%) scale(0.2); border: 2px solid rgba(224, 242, 254, 0.95); box-shadow: 0 0 28px rgba(56, 189, 248, 0.8), inset 0 0 18px rgba(56, 189, 248, 0.6); opacity: 0; pointer-events: none; z-index: 5; }
    .boot-shockwave.is-flashing { animation: circleShockwaveOut 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-mech-ring { position: absolute; left: 50%; top: 50%; width: 250px; height: 250px; border-radius: 50%; transform: translate(-50%, -50%) scale(1.35); border: 1.5px solid rgba(125, 211, 252, 0.85); box-shadow: 0 0 22px rgba(56, 189, 248, 0.7), inset 0 0 16px rgba(224, 242, 254, 0.45); opacity: 0; pointer-events: none; z-index: 5; }
    .boot-mech-ring.is-snapping { animation: mechRingSnap 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-impact-flash, .vboot-impact-flash { position: absolute; left: 50%; top: 46%; width: 150vmax; height: 150vmax; border-radius: 50%; transform: translate(-50%, -50%) scale(0.3); background: radial-gradient(circle at 50% 50%, rgba(255,255,255,0.98) 0%, rgba(186,230,253,0.75) 26%, rgba(56,189,248,0.35) 50%, rgba(56,189,248,0) 70%); opacity: 0; pointer-events: none; mix-blend-mode: screen; z-index: 20; }
    .boot-impact-flash.is-flashing, .vboot-impact-flash.is-flashing { animation: circularFlashFadeOut 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-impact-flash.is-super-fast { animation: superFastFlash 0.16s ease-out forwards; }
    .boot-logo-left { display: flex; align-items: center; justify-content: center; position: relative; z-index: 6; opacity: 0; transform: translateX(-150px) scale(0.9); animation: luxurySlideLeft 0.95s cubic-bezier(0.16, 1, 0.3, 1) 0.05s forwards; }
    .boot-logo-right { display: flex; align-items: center; justify-content: center; position: relative; z-index: 6; opacity: 0; transform: translateX(150px) scale(0.9); animation: luxurySlideRight 0.95s cubic-bezier(0.16, 1, 0.3, 1) 0.05s forwards; }
    .boot-divider-morph { position: relative; width: 40px; height: 155px; display: flex; align-items: center; justify-content: center; z-index: 7; pointer-events: none; }
    .boot-beat-line { position: absolute; width: 2.5px; height: 0px; border-radius: 9999px; background: linear-gradient(180deg, transparent, rgba(56,189,248,0.85), #ffffff, rgba(56,189,248,0.85), transparent); box-shadow: 0 0 18px rgba(125, 211, 252, 0.95); opacity: 0; transform-origin: center center; animation: expandBeatLine 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.88s forwards; }
    .boot-beat-line.is-beating { animation: beatLinePulse 0.16s ease-out forwards; height: 76px; opacity: 1; }
    .boot-beat-line.is-shrinking { animation: beatLineShrinkToClaw 0.24s cubic-bezier(0.4, 0, 0.2, 1) forwards; }
    .boot-claw-group { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; transform: rotate(0deg) scale(0.2); opacity: 0; transition: opacity 0.28s ease, transform 0.28s ease, filter 0.28s ease; }
    .boot-claw-group.is-morphed { animation: morphIntoClawAngle 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-claw-group.is-shattering { opacity: 0 !important; transform: rotate(25deg) scale(1.22) !important; filter: blur(3px) brightness(1.8) !important; }
    .boot-claw-blade, .vboot-claw-blade { position: absolute; width: 2.5px; height: 100%; border-radius: 9999px; background: linear-gradient(180deg, transparent 0%, rgba(56,189,248,0.85) 20%, #ffffff 50%, rgba(56,189,248,0.85) 80%, transparent 100%); box-shadow: 0 0 14px #38bdf8, 0 0 26px rgba(224,242,254,0.95); clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%); transform-origin: center center; }
    .boot-claw-group.is-morphed .boot-claw-blade.blade-center { height: 165px; width: 3px; animation: clawSlowExtend 2.55s cubic-bezier(0.22, 1, 0.36, 1) 0.04s forwards; }
    .boot-claw-group.is-morphed .boot-claw-blade.blade-left   { left: 6px; height: 126px; width: 2px; animation: clawSlowExtend 2.45s cubic-bezier(0.22, 1, 0.36, 1) 0.14s forwards; }
    .boot-claw-group.is-morphed .boot-claw-blade.blade-right  { right: 6px; height: 126px; width: 2px; animation: clawSlowExtend 2.45s cubic-bezier(0.22, 1, 0.36, 1) 0.24s forwards; }
    .boot-claw-spark { position: absolute; width: 4px; height: 40px; border-radius: 9999px; background: linear-gradient(180deg, transparent, #ffffff, #7dd3fc, transparent); box-shadow: 0 0 16px #ffffff, 0 0 28px #38bdf8; top: -15%; opacity: 0; }
    .boot-claw-group.is-morphed .boot-claw-spark { animation: clawSlowSparkGlide 2.45s cubic-bezier(0.25, 0.1, 0.25, 1) 0.15s forwards; }
    .boot-real-logo, .vboot-logo { max-height: 76px; width: auto; object-fit: contain; position: relative; z-index: 6; filter: drop-shadow(0 6px 20px rgba(56, 189, 248, 0.25)); }
    .boot-real-logo.is-energized { animation: elegantLogoPulse 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    #qmapsVerifyOverlay.is-granted .vboot-logo { filter: drop-shadow(0 0 26px rgba(110, 231, 183, 0.92)) brightness(1.18); }
    #qmapsVerifyOverlay.is-denied .vboot-logo { filter: drop-shadow(0 0 24px rgba(248, 113, 113, 0.85)); }
    .vboot-claw-group { position: relative; width: 36px; height: 145px; display: flex; align-items: center; justify-content: center; transform: rotate(25deg); z-index: 7; }
    .vboot-claw-blade.c-center { width: 3px; height: 155px; } .vboot-claw-blade.c-left { left: 5px; width: 2px; height: 118px; } .vboot-claw-blade.c-right { right: 5px; width: 2px; height: 118px; }
    .boot-hud-spinner-wrap, .vboot-spinner-wrap { margin-top: 38px; position: relative; z-index: 6; width: 42px; height: 42px; display: flex; align-items: center; justify-content: center; }
    .boot-hud-ring-outer, .vboot-ring-outer { position: absolute; inset: 0; border-radius: 50%; border: 1.5px solid rgba(56,189,248,0.16); border-top-color: #38bdf8; border-right-color: rgba(186,230,253,0.65); box-shadow: 0 0 14px rgba(56,189,248,0.3); animation: qSpinHud 1.15s linear infinite; }
    .boot-hud-ring-inner, .vboot-ring-inner { position: absolute; inset: 7px; border-radius: 50%; border: 1.5px solid transparent; border-bottom-color: #7dd3fc; border-left-color: rgba(224,242,254,0.55); animation: qSpinHudRev 1.7s linear infinite; }
    .boot-hud-core, .vboot-core { width: 7px; height: 7px; border-radius: 50%; background: #e0f2fe; box-shadow: 0 0 10px #38bdf8, 0 0 18px rgba(255,255,255,0.85); animation: qPulseCore 1.05s ease-in-out infinite alternate; }
    #qmapsVerifyOverlay.is-granted .vboot-core { background: #34d399; box-shadow: 0 0 14px #10b981, 0 0 24px #a7f3d0; }
    #qmapsVerifyOverlay.is-denied .vboot-core { background: #f87171; box-shadow: 0 0 14px #ef4444, 0 0 24px #fecaca; }
    .boot-subtitle, .vboot-status-text { margin-top: 15px; position: relative; z-index: 6; font-size: 11px; font-weight: 600; letter-spacing: 0.32em; text-transform: uppercase; color: #e0f2fe; text-shadow: 0 0 12px rgba(56,189,248,0.45); text-align: center; padding: 0 20px; }
    .vboot-status-text { font-size: 13px; font-weight: 800; letter-spacing: 0.25em; }
    .boot-swipe-bar, .vboot-swipe-bar { margin-top: 12px; position: relative; z-index: 6; width: 190px; height: 1.5px; background: rgba(56,189,248,0.15); border-radius: 9999px; overflow: hidden; }
    .boot-swipe-bar::after, .vboot-swipe-bar::after { content: ""; position: absolute; top: 0; left: -50%; width: 50%; height: 100%; background: linear-gradient(90deg, transparent, rgba(56,189,248,0.85), #ffffff, rgba(56,189,248,0.85), transparent); animation: qSwipeScan 1.4s cubic-bezier(0.4, 0, 0.2, 1) infinite; }
    .boot-ry-cube-wrap { position: relative; z-index: 6; margin-top: 18px; display: flex; flex-direction: column; align-items: center; justify-content: center; opacity: 0; transform: scale(0.9); animation: bootCubeFadeIn 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.35s forwards; }
    .boot-ry-powered { margin-bottom: 6px; font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; font-size: clamp(7.5px, 0.85vw, 9px); font-weight: 700; letter-spacing: 0.28em; color: #7dd3fc; text-transform: uppercase; text-align: center; opacity: 0.88; text-shadow: 0 0 8px rgba(56, 189, 248, 0.5); }
    .boot-ry-cube-stage { position: relative; width: clamp(64px, 10vw, 88px); height: clamp(64px, 10vw, 88px); display: flex; align-items: center; justify-content: center; }
    .boot-ry-cube-img { position: relative; z-index: 1; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 0 14px rgba(56, 189, 248, 0.6)); animation: bootCubeGlow 2.4s ease-in-out infinite alternate; }
    #bootRyCubeElectricCanvas { position: absolute; left: 50%; top: 50%; width: 150px; height: 150px; transform: translate(-50%, -50%); pointer-events: none; z-index: 2; }
    .boot-ry-title { margin-top: 8px; font-family: 'Orbitron', 'Inter', 'Segoe UI', system-ui, sans-serif; font-size: clamp(11.5px, 1.3vw, 14px); font-weight: 800; letter-spacing: 0.22em; color: #f8fafc; text-transform: uppercase; text-align: center; line-height: 1.2; text-shadow: 0 0 12px rgba(56, 189, 248, 0.68), 0 0 4px rgba(255, 255, 255, 0.4); }
    .boot-ry-sub { margin-top: 3px; font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; font-size: clamp(7.5px, 0.8vw, 9px); font-weight: 600; letter-spacing: 0.28em; color: #7dd3fc; text-transform: uppercase; text-align: center; opacity: 0.9; text-shadow: 0 0 8px rgba(56, 189, 248, 0.5); }
    .vboot-auto-progress-wrap { display: none; flex-direction: column; align-items: center; gap: 12px; margin-top: 32px; position: relative; z-index: 15; width: calc(100% - clamp(40px, 8vw, 140px)); padding: 8px 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; overflow: visible; }
    .vboot-sec-header { width: 100%; display: flex; align-items: center; justify-content: space-between; font-size: clamp(10px, 1.1vw, 12.5px); font-weight: 700; letter-spacing: 0.24em; color: #6ee7b7; text-transform: uppercase; opacity: 0.92; }
    .vboot-sec-badge { padding: 2px 8px; border: 1px solid rgba(251, 191, 36, 0.55); color: #fde68a; border-radius: 2px; }
    .vboot-auto-progress-track { position: relative; width: 100%; height: 14px; border-radius: 2px; background: rgba(2, 6, 23, 0.72); border-top: 1px solid rgba(52, 211, 153, 0.55); border-bottom: 1px solid rgba(52, 211, 153, 0.55); overflow: hidden; box-shadow: 0 0 18px rgba(16, 185, 129, 0.18), inset 0 0 12px rgba(0, 0, 0, 0.85); }
    .vboot-auto-progress-fill { width: 0%; height: 100%; background: repeating-linear-gradient(-55deg, #10b981 0px, #10b981 10px, #34d399 10px, #34d399 18px); box-shadow: 0 0 24px rgba(52, 211, 153, 0.95), 0 0 10px rgba(167, 243, 208, 0.85); transition: width 0.08s linear; }
    .vboot-auto-progress-label { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: clamp(18px, 2.6vw, 32px); font-weight: 900; letter-spacing: 0.16em; color: #a7f3d0; text-shadow: 0 0 18px rgba(16, 185, 129, 0.75); text-transform: uppercase; }
    .vboot-auto-progress-pct { color: #fde68a; text-shadow: 0 0 14px rgba(251, 191, 36, 0.65); flex-shrink: 0; }
    .vboot-sec-sublog { width: 100%; text-align: left; font-size: clamp(10px, 1.15vw, 13px); letter-spacing: 0.2em; color: #7dd3fc; opacity: 0.88; text-transform: uppercase; }
    @keyframes bootCubeFadeIn { to { opacity: 1; transform: scale(1); } }
    @keyframes bootCubeGlow { from { filter: drop-shadow(0 0 10px rgba(56, 189, 248, 0.5)); } to { filter: drop-shadow(0 0 20px rgba(125, 211, 252, 0.9)); } }
    @keyframes luxurySlideLeft { 0% { opacity: 0; transform: translateX(-150px) scale(0.9); filter: blur(6px); } 100% { opacity: 1; transform: translateX(0) scale(1); filter: blur(0); } }
    @keyframes luxurySlideRight { 0% { opacity: 0; transform: translateX(150px) scale(0.9); filter: blur(6px); } 100% { opacity: 1; transform: translateX(0) scale(1); filter: blur(0); } }
    @keyframes elegantLogoPulse { 0% { transform: scale(1); filter: drop-shadow(0 6px 20px rgba(56,189,248,0.25)); } 35% { transform: scale(1.045); filter: drop-shadow(0 0 26px rgba(186,230,253,0.9)) brightness(1.22); } 100% { transform: scale(1); filter: drop-shadow(0 6px 20px rgba(56,189,248,0.3)); } }
    @keyframes expandBeatLine { from { height: 0px; opacity: 0; } to { height: 76px; opacity: 1; } }
    @keyframes beatLinePulse { 0% { transform: scaleY(1.28) scaleX(2.2); box-shadow: 0 0 28px #ffffff, 0 0 42px #38bdf8; } 100% { transform: scaleY(0.95) scaleX(1); box-shadow: 0 0 16px rgba(125,211,252,0.9); } }
    @keyframes beatLineShrinkToClaw { 0% { height: 76px; opacity: 1; transform: scaleY(1) rotate(0deg); } 65% { height: 14px; opacity: 1; transform: scaleY(0.2) rotate(18deg); box-shadow: 0 0 34px #ffffff; } 100% { height: 4px; opacity: 0; transform: scaleY(0.05) rotate(25deg); } }
    @keyframes morphIntoClawAngle { 0% { opacity: 0.4; transform: rotate(8deg) scale(0.25); } 100% { opacity: 1; transform: rotate(25deg) scale(1); } }
    @keyframes clawSlowExtend { 0% { opacity: 0.5; transform: scaleY(0.12); } 22% { opacity: 0.95; transform: scaleY(0.5); } 100% { opacity: 1; transform: scaleY(1.12); } }
    @keyframes clawSlowSparkGlide { 0% { top: -12%; opacity: 0; } 18% { opacity: 1; } 85% { opacity: 0.9; } 100% { top: 96%; opacity: 0; } }
    @keyframes mechRingSnap { 0% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.42); border-width: 2px; } 65% { opacity: 0.7; transform: translate(-50%, -50%) scale(0.42); border-width: 1.5px; } 100% { opacity: 0; transform: translate(-50%, -50%) scale(0.22); } }
    @keyframes circleGrowExplodeFade { 0% { opacity: 0.12; transform: translate(-50%, -50%) scale(0.05); } 18% { opacity: 0.55; transform: translate(-50%, -50%) scale(0.28); } 34% { opacity: 0.85; transform: translate(-50%, -50%) scale(0.58); } 42% { opacity: 1; transform: translate(-50%, -50%) scale(1.75); } 68% { opacity: 0.42; transform: translate(-50%, -50%) scale(2.15); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(2.4); } }
    @keyframes circularFlashFadeOut { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.25); } 16% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.95); } 50% { opacity: 0.35; transform: translate(-50%, -50%) scale(1.15); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.3); } }
    @keyframes superFastFlash { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.6); } 45% { opacity: 1; transform: translate(-50%, -50%) scale(1.35); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.65); } }
    @keyframes circleShockwaveOut { 0% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.2); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(11); } }
    @keyframes qSpinHud { to { transform: rotate(360deg); } } @keyframes qSpinHudRev { to { transform: rotate(-360deg); } }
    @keyframes qPulseCore { from { transform: scale(0.85); opacity: 0.7; } to { transform: scale(1.15); opacity: 1; } } @keyframes qSwipeScan { 0% { left: -55%; } 100% { left: 110%; } }
  `;

  const injectCinematicStyles = () => { if (!document.getElementById('qmapsCinematicStyles')) { const s = document.createElement('style'); s.id = 'qmapsCinematicStyles'; s.textContent = CINEMATIC_CSS; document.head.appendChild(s); } };
  const ensureAudioElements = () => {
    if (document.getElementById('bootWelcomeSfx')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <audio id="bootWelcomeSfx" preload="auto"><source src="assets/welcome.mp3" type="audio/mpeg"><source src="/assets/welcome.mp3" type="audio/mpeg"></audio>
      <audio id="bootTransformerMp3" preload="auto"><source src="qmaps/transformer.mp3" type="audio/mpeg"><source src="/qmaps/transformer.mp3" type="audio/mpeg"><source src="transformer.mp3" type="audio/mpeg"></audio>
      <audio id="bootTransformSfx" preload="auto"><source src="transform.mp3" type="audio/mpeg"><source src="/transform.mp3" type="audio/mpeg"><source src="qmaps/transform.mp3" type="audio/mpeg"></audio>
      <audio id="bootWhooshSfx" preload="auto"><source src="boot-whoosh.mp3" type="audio/mpeg"><source src="/boot-whoosh.mp3" type="audio/mpeg"><source src="qmaps/boot-whoosh.mp3" type="audio/mpeg"></audio>
      <audio id="bootHoloLoadSfx" preload="auto"><source src="assets/holo-load.mp3" type="audio/mpeg"><source src="/assets/holo-load.mp3" type="audio/mpeg"><source src="qmaps/assets/holo-load.mp3" type="audio/mpeg"></audio>
      <audio id="bootHoloClickSfx" preload="auto"><source src="assets/holo-click.mp3" type="audio/mpeg"><source src="/assets/holo-click.mp3" type="audio/mpeg"><source src="qmaps/assets/holo-click.mp3" type="audio/mpeg"></audio>
    `);
  };

  function fadeAudioVolume(el, targetVol, dur = 480, onDone = null) {
    if (!el) return onDone?.();
    if (el.__fadeRaf) { cancelAnimationFrame(el.__fadeRaf); el.__fadeRaf = null; }
    const v0 = el.volume, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / Math.max(1, dur));
      el.volume = Math.max(0, Math.min(1, v0 + (targetVol - v0) * (1 - Math.pow(1 - t, 3))));
      if (t < 1 && !el.paused) el.__fadeRaf = requestAnimationFrame(step); else { el.__fadeRaf = null; onDone?.(); }
    };
    el.__fadeRaf = requestAnimationFrame(step);
  }

  let welcomeSpatial = null, quakeAudioCtx = null, distCurve = null;
  const getQuakeCtx = () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      if (!quakeAudioCtx) quakeAudioCtx = new AC();
      if (quakeAudioCtx.state === 'suspended') quakeAudioCtx.resume();
      return quakeAudioCtx;
    } catch (_) { return null; }
  };
  const makeDistCurve = (amt = 85) => {
    if (distCurve) return distCurve;
    const n = 256, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; c[i] = ((3 + amt) * x * 20 * (Math.PI / 180)) / (Math.PI + amt * Math.abs(x)); }
    return (distCurve = c);
  };

  function attachWelcomeSpatial(el) {
    if (welcomeSpatial || !el) return welcomeSpatial;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      const ctx = new AC(), src = ctx.createMediaElementSource(el), pan = ctx.createStereoPanner();
      const dL = ctx.createDelay(0.5), dR = ctx.createDelay(0.5), lp = ctx.createBiquadFilter(), spreadG = ctx.createGain(), pL = ctx.createStereoPanner(), pR = ctx.createStereoPanner();
      dL.delayTime.value = 0.045; dR.delayTime.value = 0.075; lp.type = 'lowpass'; lp.frequency.value = 2600; pL.pan.value = -0.85; pR.pan.value = 0.85; spreadG.gain.value = 0.001;
      src.connect(pan); pan.connect(ctx.destination); src.connect(lp); lp.connect(dL); lp.connect(dR); dL.connect(pL); dR.connect(pR); pL.connect(spreadG); pR.connect(spreadG); spreadG.connect(ctx.destination);
      return (welcomeSpatial = { ctx, pan, spreadG });
    } catch (_) { return null; }
  }
  function runWelcomeSpatialSweep(el) {
    const sp = attachWelcomeSpatial(el); if (!sp) return;
    try {
      if (sp.ctx.state === 'suspended') sp.ctx.resume();
      const d = isFinite(el.duration) && el.duration > 0.6 ? el.duration : 2.8, t = sp.ctx.currentTime, p = sp.pan.pan, s = sp.spreadG.gain;
      p.cancelScheduledValues(t); s.cancelScheduledValues(t);
      p.setValueAtTime(-0.88, t); p.linearRampToValueAtTime(0.88, t + d * 0.34); p.linearRampToValueAtTime(-0.72, t + d * 0.64); p.linearRampToValueAtTime(0, t + d * 0.88);
      s.setValueAtTime(0.001, t); s.linearRampToValueAtTime(0.14, t + d * 0.45); s.linearRampToValueAtTime(0.32, t + d * 0.78); s.linearRampToValueAtTime(0.001, t + d + 0.15);
    } catch (_) {}
  }

  const stopAudioId = id => { const el = document.getElementById(id); if (!el) return; if (el.__fadeRaf) { cancelAnimationFrame(el.__fadeRaf); el.__fadeRaf = null; } try { el.pause(); el.currentTime = 0; } catch (_) {} };
  const stopHoloLoadAudio = () => stopAudioId('bootHoloLoadSfx');
  const stopOtherVerifyAudio = () => { ['bootWhooshSfx', 'bootTransformSfx', 'bootTransformerMp3', 'bootWelcomeSfx', 'bootHoloClickSfx'].forEach(stopAudioId); try { window.speechSynthesis?.cancel(); } catch (_) {} };

  function playLongHoloClick() {
    ensureAudioElements();
    const a = document.getElementById('bootHoloClickSfx'); if (!a) return;
    try {
      a.pause(); a.currentTime = 0; a.volume = 0.01; a.playbackRate = 0.72;
      const p = a.play(), go = () => fadeAudioVolume(a, VOL.holoClick, 80, () => setTimeout(() => fadeAudioVolume(a, 0, 260), 420));
      p?.then ? p.then(go).catch(() => {}) : go();
    } catch (_) {}
  }

  function playDeepCrackBurst(intensity = 1, panVal = 0) {
    const ctx = getQuakeCtx(); if (!ctx) return;
    try {
      const now = ctx.currentTime, dur = 0.56 + Math.random() * 0.18;
      const pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-0.9, Math.min(0.9, panVal)); pan.connect(ctx.destination);
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const k = i / data.length;
        data[i] = (Math.random() * 2 - 1) * (Math.sin(k * 90 + Math.random() * 1.4) > 0.35 ? 1.0 : 0.42) * Math.pow(1 - k, 1.15);
      }
      const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), ws = ctx.createWaveShaper(), ng = ctx.createGain();
      src.buffer = buf; lp.type = 'lowpass'; lp.frequency.setValueAtTime(240 + intensity * 120, now); lp.frequency.exponentialRampToValueAtTime(62, now + dur); lp.Q.value = 2.2;
      ws.curve = makeDistCurve(88); ws.oversample = '2x';
      ng.gain.setValueAtTime(0.001, now); ng.gain.linearRampToValueAtTime(VOL.crack * intensity, now + 0.085); ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(lp); lp.connect(ws); ws.connect(ng); ng.connect(pan); src.start(now);

      const sub = ctx.createOscillator(), subLp = ctx.createBiquadFilter(), sg = ctx.createGain();
      sub.type = 'sawtooth'; sub.frequency.setValueAtTime(44 + Math.random() * 8, now); sub.frequency.exponentialRampToValueAtTime(18, now + dur);
      subLp.type = 'lowpass'; subLp.frequency.value = 88;
      sg.gain.setValueAtTime(0.001, now); sg.gain.linearRampToValueAtTime(VOL.crack * 0.9 * intensity, now + 0.095); sg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      sub.connect(subLp); subLp.connect(sg); sg.connect(pan); sub.start(now); sub.stop(now + dur + 0.04);
    } catch (_) {}
  }

  function playSynthFallback(mode) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = new AC(); if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      if (mode === 'whoosh') {
        const dur = 0.85, buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate), data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
        const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = buf; bp.type = 'bandpass'; bp.frequency.setValueAtTime(240, now); bp.frequency.exponentialRampToValueAtTime(1850, now + dur * 0.55); bp.frequency.exponentialRampToValueAtTime(180, now + dur); bp.Q.value = 1.6;
        g.gain.setValueAtTime(0.001, now); g.gain.exponentialRampToValueAtTime(VOL.whoosh, now + 0.16); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start(now);
      } else {
        [[0,.13,.035],[.145,.13,.035],[.29,.13,.04],[.435,.13,.035],[.58,.13,.045],[.725,.13,.04],[.87,.14,.045],[1.015,.22,.055]].forEach(([t, d, gain], i) => {
          const osc = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
          osc.type = 'sawtooth'; osc.frequency.setValueAtTime(i % 2 ? 320 : 880, now + t); osc.frequency.exponentialRampToValueAtTime(i === 7 ? 135 : 240, now + t + d);
          bp.type = 'bandpass'; bp.frequency.setValueAtTime(560, now + t); bp.Q.value = 6.0;
          g.gain.setValueAtTime(0.001, now + t); g.gain.exponentialRampToValueAtTime(gain, now + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
          osc.connect(bp); bp.connect(g); g.connect(ctx.destination); osc.start(now + t); osc.stop(now + t + d + 0.02);
        });
      }
    } catch (_) {}
  }

  function triggerOptimusCyberneticResonance(durationSec = 1.6) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = new AC(); if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const sub = ctx.createOscillator(), subG = ctx.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(44, now); sub.frequency.linearRampToValueAtTime(36, now + durationSec);
      subG.gain.setValueAtTime(0.001, now); subG.gain.exponentialRampToValueAtTime(VOL.sub, now + 0.28); subG.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      sub.connect(subG); subG.connect(ctx.destination); sub.start(now); sub.stop(now + durationSec + 0.05);
      const rasp = ctx.createOscillator(), raspFilter = ctx.createBiquadFilter(), raspG = ctx.createGain(), lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
      rasp.type = 'sawtooth'; rasp.frequency.setValueAtTime(64, now); rasp.frequency.linearRampToValueAtTime(55, now + durationSec);
      lfo.frequency.setValueAtTime(28, now); lfoGain.gain.setValueAtTime(8, now); lfo.connect(lfoGain); lfoGain.connect(rasp.frequency);
      raspFilter.type = 'bandpass'; raspFilter.frequency.setValueAtTime(175, now); raspFilter.Q.value = 4.2;
      raspG.gain.setValueAtTime(0.001, now); raspG.gain.exponentialRampToValueAtTime(VOL.rasp, now + 0.25); raspG.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      rasp.connect(raspFilter); raspFilter.connect(raspG); raspG.connect(ctx.destination);
      lfo.start(now); rasp.start(now); lfo.stop(now + durationSec + 0.05); rasp.stop(now + durationSec + 0.05);
    } catch (_) {}
  }

  let initialBootPlayed = false;

  window.startQmapsInitialBootLoader = function () {
    if (initialBootPlayed) return;
    initialBootPlayed = true;
    injectCinematicStyles(); ensureAudioElements();

    if (!document.getElementById('qmapsBootOverlay')) {
      document.body.insertAdjacentHTML('beforeend', `
        <div id="qmapsBootOverlay" aria-hidden="true">
          <div id="bootImpactFlash" class="boot-impact-flash"></div>
          <canvas id="bootEarthCrackCanvas" aria-hidden="true"></canvas>
          <div class="boot-stage">
            <div id="bootShockwave" class="boot-shockwave"></div><div id="bootMechRing" class="boot-mech-ring"></div><div class="boot-circle-supernova"></div>
            <div class="boot-logo-left"><img src="qmapsportal.png" alt="Q-MAPS Portal" class="boot-real-logo" /></div>
            <div class="boot-divider-morph"><div id="bootBeatLine" class="boot-beat-line"></div><div id="bootClawGroup" class="boot-claw-group"><div class="boot-claw-blade blade-left"></div><div class="boot-claw-blade blade-center"></div><div class="boot-claw-blade blade-right"></div><div class="boot-claw-spark"></div></div></div>
            <div class="boot-logo-right"><img src="logo-ktng.png" alt="KT&G TSPM" class="boot-real-logo" /></div>
          </div>
          <div class="boot-hud-spinner-wrap"><div class="boot-hud-ring-outer"></div><div class="boot-hud-ring-inner"></div><div class="boot-hud-core"></div></div>
          <div class="boot-subtitle">WELCOME TO THE Q-MAPS SYSTEM</div>
          <div class="boot-swipe-bar"></div>
          <div class="boot-ry-cube-wrap">
            <div class="boot-ry-powered">POWER BY :</div>
            <div class="boot-ry-cube-stage"><canvas id="bootRyCubeElectricCanvas" aria-hidden="true"></canvas><img src="assets/ry-cube.png" alt="RY-CUBE" class="boot-ry-cube-img" /></div>
            <div class="boot-ry-title">RY CUBE TECHNOLOGY</div><div class="boot-ry-sub">ARCHITECTING FUTURE SYSTEMS</div>
          </div>
        </div>
      `);
    }

    let whooshStarted = false, transformStarted = false, voiceStarted = false, transformer30Started = false, quakeStarted = false, exitStarted = false, bootDismissed = false, exitTimer = null, fallbackDismissTimer = null, welcomeFadeOutStarted = false;

    const triggerElegantLogoEnergize = () => document.querySelectorAll('#qmapsBootOverlay .boot-real-logo').forEach(img => { img.classList.remove('is-energized'); void img.offsetWidth; img.classList.add('is-energized'); });

    // Retakan lancip merata di seluruh layar, bebas tumpuk dengan 3 cakar, logo, teks & cube
    function startEarthquakeCracksSequence() {
      if (quakeStarted || bootDismissed) return;
      quakeStarted = true;
      const cv = document.getElementById('bootEarthCrackCanvas'); if (!cv) return;
      const ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth, h = window.innerHeight;
      cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const PAD = 24;
      const masks = [...document.querySelectorAll('#qmapsBootOverlay .boot-stage, #qmapsBootOverlay .boot-real-logo, #qmapsBootOverlay .boot-divider-morph, #qmapsBootOverlay #bootClawGroup, #qmapsBootOverlay .boot-subtitle, #qmapsBootOverlay .boot-ry-cube-wrap, #qmapsBootOverlay .boot-hud-spinner-wrap, #qmapsBootOverlay .boot-swipe-bar')]
        .map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
      const hitsUI = (x, y) => masks.some(r => x > r.left - PAD && x < r.right + PAD && y > r.top - PAD && y < r.bottom + PAD);

      const fissures = [];
      const genPath = (x0, y0, ang, len, segs, jit) => {
        const pts = [{ x: x0, y: y0 }]; let cx = x0, cy = y0, step = len / segs, a = ang;
        for (let i = 1; i <= segs; i++) {
          a += (Math.random() - 0.5) * 0.28;
          const p = a + Math.PI / 2, off = (Math.random() - 0.5) * jit;
          const nx = cx + Math.cos(a) * step + Math.cos(p) * off, ny = cy + Math.sin(a) * step + Math.sin(p) * off;
          if (hitsUI(nx, ny)) break;
          pts.push({ x: nx, y: ny }); cx = nx; cy = ny;
        }
        return pts;
      };
      const addFissure = (x0, y0, ang, len, segs, jit, baseW, startMs) => {
        if (hitsUI(x0, y0)) return [];
        const pts = genPath(x0, y0, ang, len, segs, jit);
        if (pts.length >= 2) fissures.push({ pts, baseW, startMs, drawDur: 230 + Math.random() * 140 });
        return pts;
      };
      const drawTaper = (pts, endFrac, w0, ox, oy, fill) => {
        const maxSeg = Math.max(0.05, Math.min(pts.length - 1, endFrac * (pts.length - 1)));
        const full = Math.floor(maxSeg), frac = maxSeg - full, sub = pts.slice(0, full + 1);
        if (full < pts.length - 1 && frac > 0.01) sub.push({ x: pts[full].x + (pts[full + 1].x - pts[full].x) * frac, y: pts[full].y + (pts[full + 1].y - pts[full].y) * frac });
        if (sub.length < 2) return;
        const left = [], right = [], denom = Math.max(1, sub.length - 1);
        for (let i = 0; i < sub.length; i++) {
          const prev = sub[Math.max(0, i - 1)], next = sub[Math.min(sub.length - 1, i + 1)];
          const dx = next.x - prev.x, dy = next.y - prev.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
          const hw = Math.pow(1 - i / denom, 1.35) * w0 * 0.5;
          left.push([sub[i].x + ox + nx * hw, sub[i].y + oy + ny * hw]);
          right.push([sub[i].x + ox - nx * hw, sub[i].y + oy - ny * hw]);
        }
        ctx.beginPath(); ctx.moveTo(left[0][0], left[0][1]);
        for (let i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1]);
        for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
        ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      };
      const branch = (pts, parentAng, baseW, startMs) => {
        if (pts.length < 5) return;
        [Math.floor(pts.length * 0.36), Math.floor(pts.length * 0.66)].forEach((idx, k) => {
          const p = pts[idx]; if (!p) return;
          const bAng = parentAng + (k % 2 ? 0.58 : -0.58) + (Math.random() - 0.5) * 0.2;
          const bPts = addFissure(p.x, p.y, bAng, Math.min(w, h) * (0.24 + Math.random() * 0.14), 7, 18, baseW * 0.62, startMs + 110 + k * 60);
          if (bPts.length >= 4) { const mp = bPts[Math.floor(bPts.length * 0.5)]; addFissure(mp.x, mp.y, bAng + (k % 2 ? -0.52 : 0.52), Math.min(w, h) * 0.13, 5, 12, baseW * 0.38, startMs + 190 + k * 50); }
        });
      };

      const diag = Math.hypot(w, h), diagAng = Math.atan2(-h, w);
      [
        { delay: 0,    pan: -0.85, int: 1.0,  x: 0,        y: h,        ang: diagAng - 0.24, len: diag * 0.36, bw: 4.8 },
        { delay: 320,  pan: -0.60, int: 0.88, x: 0,        y: h * 0.42, ang: -0.18,          len: w * 0.34,    bw: 4.2 },
        { delay: 640,  pan: -0.25, int: 0.82, x: w * 0.08, y: 0,        ang: 0.42,           len: diag * 0.28, bw: 4.0 },
        { delay: 960,  pan:  0.22, int: 0.85, x: w * 0.62, y: 0,        ang: 2.38,           len: diag * 0.26, bw: 4.2 },
        { delay: 1280, pan:  0.62, int: 0.90, x: w,        y: h * 0.22, ang: 2.95,           len: w * 0.32,    bw: 4.4 },
        { delay: 1600, pan:  0.85, int: 0.92, x: w,        y: h * 0.92, ang: -2.42,          len: diag * 0.34, bw: 4.6 }
      ].forEach(wv => {
        branch(addFissure(wv.x, wv.y, wv.ang, wv.len, 11, 28, wv.bw, wv.delay), wv.ang, wv.bw, wv.delay);
        setTimeout(() => { if (!bootDismissed) playDeepCrackBurst(wv.int, wv.pan); }, wv.delay);
      });

      const t0 = performance.now();
      function render(now) {
        if (bootDismissed || !document.getElementById('qmapsBootOverlay')) return ctx.clearRect(0, 0, w, h);
        const elapsed = now - t0; ctx.clearRect(0, 0, w, h);
        for (const f of fissures) {
          const local = elapsed - f.startMs; if (local < 0) continue;
          const prog = Math.min(1, local / f.drawDur);
          ctx.save();
          ctx.globalAlpha = 0.88; drawTaper(f.pts, prog, f.baseW + 3.0, 1.8, 2.0, 'rgba(0,0,0,0.92)');
          ctx.globalAlpha = 0.50; drawTaper(f.pts, prog, f.baseW + 1.0, -0.8, -0.8, 'rgba(148,163,184,0.8)');
          ctx.globalAlpha = 0.92; ctx.shadowColor = 'rgba(226,232,240,0.45)'; ctx.shadowBlur = 3;
          drawTaper(f.pts, prog, f.baseW * 0.72, 0, 0, '#f8fafc');
          ctx.restore();
        }
        requestAnimationFrame(render);
      }
      requestAnimationFrame(render);
    }

    function triggerMechanicalBeat(step) {
      if (bootDismissed) return;
      const ring = document.getElementById('bootMechRing'), beatLine = document.getElementById('bootBeatLine');
      const leftLogo = document.querySelector('#qmapsBootOverlay .boot-logo-left .boot-real-logo'), rightLogo = document.querySelector('#qmapsBootOverlay .boot-logo-right .boot-real-logo');
      if (ring) { ring.classList.remove('is-snapping'); void ring.offsetWidth; ring.classList.add('is-snapping'); }
      if (beatLine && !beatLine.classList.contains('is-shrinking')) { beatLine.classList.remove('is-beating'); void beatLine.offsetWidth; beatLine.classList.add('is-beating'); }
      const isFinalLock = step === 8;
      (isFinalLock ? [leftLogo, rightLogo] : [step % 2 === 1 ? leftLogo : rightLogo]).forEach((logo, idx) => {
        if (!logo?.animate) return;
        const shiftX = isFinalLock ? (idx === 0 ? 4.5 : -4.5) : (step % 2 === 1 ? 5 : -5);
        logo.animate([{ transform: 'translateX(0) scale(1)', filter: 'drop-shadow(0 0 18px rgba(186,230,253,0.85)) brightness(1.25)' }, { transform: `translateX(${shiftX}px) scale(${isFinalLock ? 1.06 : 1.034})`, filter: 'drop-shadow(0 0 26px rgba(56,189,248,1)) brightness(1.42)' }, { transform: 'translateX(0) scale(1)', filter: 'drop-shadow(0 6px 20px rgba(56,189,248,0.3)) brightness(1)' }], { duration: isFinalLock ? 210 : 145, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
      });
    }
    function schedule8BeatsThenMorphToClaw() {
      [0, 145, 290, 435, 580, 725, 870, 1015].forEach((d, i) => setTimeout(() => triggerMechanicalBeat(i + 1), d));
      setTimeout(() => {
        const beatLine = document.getElementById('bootBeatLine'), clawGroup = document.getElementById('bootClawGroup');
        if (beatLine) { beatLine.classList.remove('is-beating'); beatLine.classList.add('is-shrinking'); }
        if (clawGroup) setTimeout(() => { clawGroup.classList.remove('is-morphed'); void clawGroup.offsetWidth; clawGroup.classList.add('is-morphed'); }, 120);
      }, 1120);
    }
    function triggerVisualFlash(mode = 'impact') {
      const flash = document.getElementById('bootImpactFlash'), wave = document.getElementById('bootShockwave');
      if (flash) { flash.classList.remove('is-flashing', 'is-super-fast'); void flash.offsetWidth; flash.classList.add(mode === 'fast' ? 'is-super-fast' : 'is-flashing'); }
      if (wave && mode === 'impact') {
        wave.classList.remove('is-flashing'); void wave.offsetWidth; wave.classList.add('is-flashing');
        triggerElegantLogoEnergize(); schedule8BeatsThenMorphToClaw();
        setTimeout(startEarthquakeCracksSequence, 950);
      }
    }
    function startBootRyCubeElectric() {
      const canvas = document.getElementById('bootRyCubeElectricCanvas'); if (!canvas) return;
      const ctx = canvas.getContext('2d'), SIZE = 150, dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(SIZE * dpr); canvas.height = Math.floor(SIZE * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cx = SIZE / 2, cy = SIZE / 2; let sparks = [], nextBurstAt = 0;
      function render(now) {
        if (bootDismissed || !document.getElementById('qmapsBootOverlay')) return ctx.clearRect(0, 0, SIZE, SIZE);
        if (now >= nextBurstAt) {
          for (let b = 0; b < 4 + Math.floor(Math.random() * 3); b++) {
            const angle = Math.random() * Math.PI * 2, totalLen = 22 + Math.random() * 34, pts = [{ x: cx, y: cy }];
            for (let s = 1; s <= 6; s++) { const t = s / 6, jitter = (Math.random() - 0.5) * 10, perp = angle + Math.PI / 2; pts.push({ x: cx + Math.cos(angle) * totalLen * t + Math.cos(perp) * jitter, y: cy + Math.sin(angle) * totalLen * t + Math.sin(perp) * jitter }); }
            sparks.push({ pts, progress: 0, extendSpeed: 0.065 + Math.random() * 0.035, life: 1, decay: 0.035 + Math.random() * 0.02, width: 0.9 + Math.random() * 0.85, color: Math.random() > 0.35 ? '#7dd3fc' : '#ffffff' });
          }
          nextBurstAt = now + 950 + Math.random() * 550;
        }
        ctx.clearRect(0, 0, SIZE, SIZE); let coreGlow = 0;
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i]; sp.progress < 1 ? (sp.progress = Math.min(1, sp.progress + sp.extendSpeed)) : (sp.life -= sp.decay);
          if (sp.life <= 0) { sparks.splice(i, 1); continue; }
          const exactIdx = sp.progress * (sp.pts.length - 1), fullIdx = Math.floor(exactIdx), frac = exactIdx - fullIdx;
          const tipX = fullIdx < sp.pts.length - 1 ? sp.pts[fullIdx].x + (sp.pts[fullIdx + 1].x - sp.pts[fullIdx].x) * frac : sp.pts[sp.pts.length - 1].x;
          const tipY = fullIdx < sp.pts.length - 1 ? sp.pts[fullIdx].y + (sp.pts[fullIdx + 1].y - sp.pts[fullIdx].y) * frac : sp.pts[sp.pts.length - 1].y;
          coreGlow = Math.max(coreGlow, sp.life * (1 - sp.progress * 0.5));
          ctx.save(); ctx.globalAlpha = Math.max(0, sp.life); ctx.strokeStyle = sp.color; ctx.lineWidth = sp.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 10;
          ctx.beginPath(); ctx.moveTo(sp.pts[0].x, sp.pts[0].y); for (let k = 1; k <= fullIdx; k++) ctx.lineTo(sp.pts[k].x, sp.pts[k].y); ctx.lineTo(tipX, tipY); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(tipX, tipY, 2.0 * sp.life, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
        if (coreGlow > 0.02) { const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22); g.addColorStop(0, `rgba(255,255,255,${(coreGlow * 0.85).toFixed(3)})`); g.addColorStop(0.45, `rgba(56,189,248,${(coreGlow * 0.45).toFixed(3)})`); g.addColorStop(1, 'rgba(56,189,248,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill(); }
        requestAnimationFrame(render);
      }
      requestAnimationFrame(render);
    }

    const triggerTransformerBehindWelcome = () => {
      if (transformer30Started || bootDismissed) return;
      transformer30Started = true;
      const tAudio = document.getElementById('bootTransformerMp3'); if (!tAudio) return;
      try {
        tAudio.currentTime = 0; tAudio.volume = 0.004;
        const p = tAudio.play();
        if (p?.then) p.then(() => fadeAudioVolume(tAudio, VOL.transformer, 380)).catch(() => {});
        else fadeAudioVolume(tAudio, VOL.transformer, 380);
      } catch (_) {}
    };

    const triggerFastExitToRiseUp = () => {
      if (exitStarted || bootDismissed) return;
      exitStarted = true; clearTimeout(fallbackDismissTimer); clearTimeout(exitTimer);
      const el = document.getElementById('qmapsBootOverlay');
      if (!el) return window.onQmapsBootComplete?.(true);
      document.getElementById('bootClawGroup')?.classList.add('is-shattering');
      playLongHoloClick();
      setTimeout(() => {
        if (bootDismissed) return; bootDismissed = true;
        ['bootWelcomeSfx', 'bootTransformerMp3'].forEach(id => { const a = document.getElementById(id); if (a && !a.paused) fadeAudioVolume(a, 0, 220, () => stopAudioId(id)); });
        triggerVisualFlash('fast');
        setTimeout(() => {
          el.classList.add('boot-fade-out');
          window.onQmapsBootComplete?.(true);
          setTimeout(() => el.parentNode?.removeChild(el), 240);
        }, 90);
      }, 420);
    };
    const scheduleExitAfterWelcome = (delayMs = 120) => { clearTimeout(exitTimer); exitTimer = setTimeout(triggerFastExitToRiseUp, delayMs); };

    function startLogoSlideWhoosh() {
      if (whooshStarted) return;
      const aWhoosh = document.getElementById('bootWhooshSfx');
      if (aWhoosh) { aWhoosh.volume = 0.003; aWhoosh.playbackRate = 1.12; const p = aWhoosh.play(); if (p?.then) return p.then(() => { whooshStarted = true; fadeAudioVolume(aWhoosh, VOL.whoosh, 260); }).catch(() => { if (!whooshStarted) { whooshStarted = true; playSynthFallback('whoosh'); } }); }
      whooshStarted = true; playSynthFallback('whoosh');
    }
    function startLogoCollisionTransform() {
      triggerVisualFlash('impact'); if (transformStarted) return;
      const aTransform = document.getElementById('bootTransformSfx');
      if (aTransform) { aTransform.volume = 0.003; aTransform.playbackRate = 0.94; const p = aTransform.play(); if (p?.then) return p.then(() => { transformStarted = true; fadeAudioVolume(aTransform, VOL.transform, 200); }).catch(() => { if (!transformStarted) { transformStarted = true; playSynthFallback('transform'); } }); }
      transformStarted = true; playSynthFallback('transform');
    }

    function playWelcomeAudio() {
      if (voiceStarted || bootDismissed) return;
      const aWhoosh = document.getElementById('bootWhooshSfx'), aTransform = document.getElementById('bootTransformSfx'), wAudio = document.getElementById('bootWelcomeSfx');
      const duckAndResonance = () => { voiceStarted = true; fadeAudioVolume(aWhoosh, VOL.duckWhoosh, 480); fadeAudioVolume(aTransform, VOL.duckTransform, 480); triggerOptimusCyberneticResonance(1.5); };
      const fallbackTts = () => {
        if (!('speechSynthesis' in window)) return scheduleExitAfterWelcome(600);
        try {
          window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance('Welcome to the Q-MAPS System.');
          u.lang = 'en-US'; u.pitch = 0.16; u.rate = 0.90; u.volume = VOL.tts;
          u.onstart = () => { duckAndResonance(); setTimeout(triggerTransformerBehindWelcome, 650); };
          u.onend = u.onerror = () => { fadeAudioVolume(aTransform, 0, 320); scheduleExitAfterWelcome(120); };
          window.speechSynthesis.speak(u);
        } catch (_) { scheduleExitAfterWelcome(600); }
      };
      if (wAudio) {
        try {
          wAudio.currentTime = 0; wAudio.volume = 0.003; welcomeFadeOutStarted = false; transformer30Started = false;
          wAudio.ontimeupdate = () => {
            if (!isFinite(wAudio.duration) || wAudio.duration <= 0.5) return;
            // Saat welcome.mp3 mencapai 30%, sambut dengan qmaps/transformer.mp3 di belakangnya
            if (!transformer30Started && (wAudio.currentTime / wAudio.duration) >= 0.30) {
              triggerTransformerBehindWelcome();
            }
            if (!welcomeFadeOutStarted && wAudio.duration > 0.8 && wAudio.currentTime >= wAudio.duration - 0.65) {
              welcomeFadeOutStarted = true;
              fadeAudioVolume(wAudio, 0, 520); fadeAudioVolume(aTransform, 0, 460); fadeAudioVolume(aWhoosh, 0, 460);
              scheduleExitAfterWelcome(80);
            }
          };
          wAudio.onended = () => { wAudio.ontimeupdate = null; fadeAudioVolume(aTransform, 0, 320); fadeAudioVolume(aWhoosh, 0, 320); scheduleExitAfterWelcome(0); };
          wAudio.onerror = fallbackTts;
          const p = wAudio.play();
          if (p?.then) p.then(() => { duckAndResonance(); runWelcomeSpatialSweep(wAudio); fadeAudioVolume(wAudio, VOL.welcome, 720); }).catch(fallbackTts);
          else { duckAndResonance(); runWelcomeSpatialSweep(wAudio); fadeAudioVolume(wAudio, VOL.welcome, 720); }
          return;
        } catch (_) {}
      }
      fallbackTts();
    }

    setTimeout(startLogoSlideWhoosh, 50); startBootRyCubeElectric();
    setTimeout(startLogoCollisionTransform, 950); setTimeout(playWelcomeAudio, 2000);
    setTimeout(triggerFastExitToRiseUp, 4650);
    const unlockBootAudio = () => { if (!whooshStarted) startLogoSlideWhoosh(); if (!transformStarted) startLogoCollisionTransform(); if (!voiceStarted) playWelcomeAudio(); window.removeEventListener('pointerdown', unlockBootAudio); window.removeEventListener('keydown', unlockBootAudio); };
    window.addEventListener('pointerdown', unlockBootAudio, { once: true }); window.addEventListener('keydown', unlockBootAudio, { once: true });
    fallbackDismissTimer = setTimeout(triggerFastExitToRiseUp, 6800);
  };

  let verifyResult = null, autoProgressTimer = null, autoReturnTimer = null;
  function clearAutoProgressTimer() { if (autoProgressTimer) { clearInterval(autoProgressTimer); autoProgressTimer = null; } if (autoReturnTimer) { clearTimeout(autoReturnTimer); autoReturnTimer = null; } stopHoloLoadAudio(); }
  function speakOptimusLine(text) {
    try { if (!('speechSynthesis' in window)) return; window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.pitch = 0.16; u.rate = 0.90; u.volume = VOL.tts; window.speechSynthesis.speak(u); } catch (_) {}
  }
  function confirmAndCloseVerifyOverlay() {
    if (!verifyResult) return; clearAutoProgressTimer(); stopOtherVerifyAudio();
    const isValid = verifyResult === 'granted'; verifyResult = null;
    const overlay = document.getElementById('qmapsVerifyOverlay'), wrap = document.getElementById('vbootAutoProgressWrap'), flash = document.getElementById('vbootImpactFlash');
    if (wrap) wrap.style.display = 'none';
    if (flash) { flash.classList.remove('is-flashing'); void flash.offsetWidth; flash.classList.add('is-flashing'); }
    overlay?.classList.remove('is-visible', 'is-granted', 'is-denied');
    setTimeout(() => speakOptimusLine(isValid ? 'Welcome to the Q-MAPS System.' : 'Your credential is not valid.'), 280);
    window.onQmapsOverlayOkConfirmed?.(isValid);
  }
  function updateProgressBarVisual(pct, fill, textEl, pctEl, logEl) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct))); fill.style.width = `${clamped}%`;
    if (pctEl) pctEl.textContent = `${clamped}%`;
    if (textEl) textEl.textContent = clamped >= 100 ? 'ACCESS GRANTED • READY' : 'INITIALIZING PORTAL...';
    if (logEl) logEl.textContent = clamped < 28 ? '> DECRYPTING BIOMETRIC TOKEN...' : clamped < 55 ? '> VERIFYING SECURITY CLEARANCE [OK]' : clamped < 82 ? '> ESTABLISHING ENCRYPTED UPLINK...' : clamped < 100 ? '> SYNCING TACTICAL MAP & TELEMETRY...' : '> AUTHORIZATION COMPLETE. ENTERING PORTAL.';
  }
  function startAutoEnterProgressBar(fallbackDurationMs = 2400) {
    clearAutoProgressTimer(); stopOtherVerifyAudio(); ensureAudioElements();
    const wrap = document.getElementById('vbootAutoProgressWrap'), fill = document.getElementById('vbootAutoProgressFill'), textEl = document.getElementById('vbootAutoProgressText'), pctEl = document.getElementById('vbootAutoProgressPct'), logEl = document.getElementById('vbootSecSublog'), holoAudio = document.getElementById('bootHoloLoadSfx');
    if (!wrap || !fill) return;
    wrap.style.display = 'flex'; updateProgressBarVisual(0, fill, textEl, pctEl, logEl);
    let finished = false, usingAudioClock = false; const startTime = Date.now();
    const finishNow = () => { if (finished) return; finished = true; updateProgressBarVisual(100, fill, textEl, pctEl, logEl); clearAutoProgressTimer(); confirmAndCloseVerifyOverlay(); };
    if (holoAudio) {
      try {
        holoAudio.currentTime = 0; holoAudio.volume = 0.003; holoAudio.onended = finishNow;
        const p = holoAudio.play();
        if (p?.then) p.then(() => { usingAudioClock = true; fadeAudioVolume(holoAudio, VOL.holoLoad, 320); }).catch(() => { usingAudioClock = false; });
        else { usingAudioClock = true; fadeAudioVolume(holoAudio, VOL.holoLoad, 320); }
      } catch (_) {}
    }
    autoProgressTimer = setInterval(() => {
      if (verifyResult !== 'granted') return clearAutoProgressTimer();
      if (usingAudioClock && holoAudio && isFinite(holoAudio.duration) && holoAudio.duration > 0.1) {
        const pct = (holoAudio.currentTime / holoAudio.duration) * 100; updateProgressBarVisual(pct, fill, textEl, pctEl, logEl);
        if (holoAudio.ended || pct >= 99.5) finishNow();
      } else {
        const pct = ((Date.now() - startTime) / fallbackDurationMs) * 100; updateProgressBarVisual(pct, fill, textEl, pctEl, logEl);
        if (pct >= 100) finishNow();
      }
    }, 30);
  }
  function ensureVerifyOverlayDom() {
    injectCinematicStyles(); ensureAudioElements();
    if (document.getElementById('qmapsVerifyOverlay')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="qmapsVerifyOverlay" aria-hidden="true">
        <div id="vbootImpactFlash" class="vboot-impact-flash"></div>
        <div class="vboot-stage"><img src="qmapsportal.png" alt="Q-MAPS Portal" class="vboot-logo" /><div class="vboot-claw-group"><div class="vboot-claw-blade c-left"></div><div class="vboot-claw-blade c-center"></div><div class="vboot-claw-blade c-right"></div></div><img src="logo-ktng.png" alt="KT&G TSPM" class="vboot-logo" /></div>
        <div class="vboot-spinner-wrap"><div class="vboot-ring-outer"></div><div class="vboot-ring-inner"></div><div class="vboot-core"></div></div>
        <div id="vbootStatusText" class="vboot-status-text">VERIFYING YOUR CREDENTIAL...</div>
        <div id="vbootSubDetail" style="margin-top:6px;font-size:11px;letter-spacing:0.14em;color:#94a3b8;text-align:center;">PLEASE WAIT WHILE SYSTEM CHECKS YOUR EMPLOYEE ID</div>
        <div class="vboot-swipe-bar"></div>
        <div id="vbootAutoProgressWrap" class="vboot-auto-progress-wrap">
          <div class="vboot-sec-header"><span>● SECURE UPLINK // AES-256</span><span class="vboot-sec-badge">CLEARANCE LVL-5</span></div>
          <div class="vboot-auto-progress-track"><div id="vbootAutoProgressFill" class="vboot-auto-progress-fill"></div></div>
          <div id="vbootAutoProgressLabel" class="vboot-auto-progress-label"><span id="vbootAutoProgressText">INITIALIZING PORTAL...</span><span id="vbootAutoProgressPct" class="vboot-auto-progress-pct">0%</span></div>
          <div id="vbootSecSublog" class="vboot-sec-sublog">&gt; AWAITING HANDSHAKE...</div>
        </div>
      </div>
    `);
  }
  window.startQmapsVerificationOverlay = function () {
    document.getElementById('qmapsBootOverlay')?.remove(); ensureVerifyOverlayDom(); clearAutoProgressTimer(); verifyResult = null;
    const overlay = document.getElementById('qmapsVerifyOverlay'), statusEl = document.getElementById('vbootStatusText'), subEl = document.getElementById('vbootSubDetail'), wrap = document.getElementById('vbootAutoProgressWrap');
    if (wrap) wrap.style.display = 'none';
    if (statusEl) { statusEl.textContent = 'VERIFYING YOUR CREDENTIAL...'; statusEl.style.color = '#e0f2fe'; }
    if (subEl) subEl.textContent = 'PLEASE WAIT WHILE SYSTEM CHECKS YOUR EMPLOYEE ID';
    overlay?.classList.remove('is-granted', 'is-denied'); overlay?.classList.add('is-visible'); stopOtherVerifyAudio();
  };
  window.finishQmapsVerification = function (isValid) {
    ensureVerifyOverlayDom(); clearAutoProgressTimer(); verifyResult = isValid ? 'granted' : 'denied';
    const overlay = document.getElementById('qmapsVerifyOverlay'), statusEl = document.getElementById('vbootStatusText'), subEl = document.getElementById('vbootSubDetail'), wrap = document.getElementById('vbootAutoProgressWrap');
    overlay?.classList.toggle('is-granted', isValid); overlay?.classList.toggle('is-denied', !isValid);
    if (statusEl) { statusEl.textContent = isValid ? 'YOUR CREDENTIALS HAVE BEEN VERIFIED.' : 'YOUR CREDENTIAL IS NOT VALID.'; statusEl.style.color = isValid ? '#a7f3d0' : '#fecaca'; }
    if (subEl) subEl.textContent = isValid ? 'ACCESS GRANTED — AUTO ENTERING PORTAL' : 'RETURNING TO LOGIN SCREEN...';
    if (isValid) startAutoEnterProgressBar(2400);
    else { if (wrap) wrap.style.display = 'none'; speakOptimusLine('Your credential is not valid.'); autoReturnTimer = setTimeout(confirmAndCloseVerifyOverlay, 2400); }
  };
})();
