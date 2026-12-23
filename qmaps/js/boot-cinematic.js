// ==========================================================================
// QMAPS MODULE: CINEMATIC BOOT LOADER & CREDENTIAL VERIFICATION OVERLAY
// (FULL ORIGINAL AUDIO: MP3 + OPTIMUS RESONANCE + HOLO-LOAD CLEAN SYNC)
// + LARGE STATIC RY-CUBE WITH OUTWARD ELECTRIC SPARKS & CRISP HTML BRANDING
// ==========================================================================
(function () {
  window.__QMAPS_BOOT_CINEMATIC_LOADED__ = true;

  const CINEMATIC_CSS = `
    #qmapsBootOverlay, #qmapsVerifyOverlay {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      background: radial-gradient(circle at 50% 46%, #112236 0%, #070f1b 60%, #03060c 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      transition: opacity 0.85s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.85s ease;
    }
    #qmapsBootOverlay.boot-fade-out, #qmapsVerifyOverlay.is-exiting {
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
    #qmapsBootOverlay.boot-fade-out .boot-stage {
      transform: scale(1.1);
      filter: blur(6px) brightness(1.15);
      transition: transform 0.85s cubic-bezier(0.22, 1, 0.36, 1), filter 0.85s ease;
    }
    #qmapsVerifyOverlay { display: none; opacity: 0; visibility: hidden; pointer-events: none; }
    #qmapsVerifyOverlay.is-visible { display: flex !important; opacity: 1 !important; visibility: visible !important; pointer-events: all !important; }

    .boot-stage, .vboot-stage {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 36px;
      position: relative;
      padding: 28px 52px;
      overflow: visible;
      transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .boot-circle-supernova {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 680px;
      height: 680px;
      border-radius: 50%;
      transform: translate(-50%, -50%) scale(0.05);
      background: radial-gradient(circle at 50% 50%, rgba(255,255,255,1) 0%, rgba(224,242,254,0.92) 16%, rgba(56,189,248,0.65) 34%, rgba(14,165,233,0.22) 52%, rgba(14,165,233,0) 68%);
      mix-blend-mode: screen;
      opacity: 0;
      pointer-events: none;
      z-index: 4;
      animation: circleGrowExplodeFade 2.15s cubic-bezier(0.22, 1, 0.36, 1) 0.1s forwards;
    }
    .boot-shockwave {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 64px;
      height: 64px;
      border-radius: 50%;
      transform: translate(-50%, -50%) scale(0.2);
      border: 2px solid rgba(224, 242, 254, 0.95);
      box-shadow: 0 0 28px rgba(56, 189, 248, 0.8), inset 0 0 18px rgba(56, 189, 248, 0.6);
      opacity: 0;
      pointer-events: none;
      z-index: 5;
    }
    .boot-shockwave.is-flashing { animation: circleShockwaveOut 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-mech-ring {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 250px;
      height: 250px;
      border-radius: 50%;
      transform: translate(-50%, -50%) scale(1.35);
      border: 1.5px solid rgba(125, 211, 252, 0.85);
      box-shadow: 0 0 22px rgba(56, 189, 248, 0.7), inset 0 0 16px rgba(224, 242, 254, 0.45);
      opacity: 0;
      pointer-events: none;
      z-index: 5;
    }
    .boot-mech-ring.is-snapping { animation: mechRingSnap 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-impact-flash, .vboot-impact-flash {
      position: absolute;
      left: 50%;
      top: 46%;
      width: 150vmax;
      height: 150vmax;
      border-radius: 50%;
      transform: translate(-50%, -50%) scale(0.3);
      background: radial-gradient(circle at 50% 50%, rgba(255,255,255,0.95) 0%, rgba(186,230,253,0.6) 24%, rgba(56,189,248,0.25) 46%, rgba(56,189,248,0) 68%);
      opacity: 0;
      pointer-events: none;
      mix-blend-mode: screen;
      z-index: 10;
    }
    .boot-impact-flash.is-flashing, .vboot-impact-flash.is-flashing { animation: circularFlashFadeOut 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-impact-flash.is-portal-exit { animation: circularPortalExit 0.85s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

    .boot-logo-left {
      display: flex; align-items: center; justify-content: center; position: relative; z-index: 6;
      opacity: 0; transform: translateX(-150px) scale(0.9);
      animation: luxurySlideLeft 0.95s cubic-bezier(0.16, 1, 0.3, 1) 0.05s forwards;
    }
    .boot-logo-right {
      display: flex; align-items: center; justify-content: center; position: relative; z-index: 6;
      opacity: 0; transform: translateX(150px) scale(0.9);
      animation: luxurySlideRight 0.95s cubic-bezier(0.16, 1, 0.3, 1) 0.05s forwards;
    }
    .boot-divider-morph {
      position: relative; width: 40px; height: 155px; display: flex; align-items: center; justify-content: center; z-index: 7; pointer-events: none;
    }
    .boot-beat-line {
      position: absolute; width: 2.5px; height: 0px; border-radius: 9999px;
      background: linear-gradient(180deg, transparent, rgba(56,189,248,0.85), #ffffff, rgba(56,189,248,0.85), transparent);
      box-shadow: 0 0 18px rgba(125, 211, 252, 0.95); opacity: 0;
      transform-origin: center center;
      animation: expandBeatLine 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.88s forwards;
    }
    .boot-beat-line.is-beating { animation: beatLinePulse 0.16s ease-out forwards; height: 76px; opacity: 1; }
    .boot-beat-line.is-shrinking { animation: beatLineShrinkToClaw 0.24s cubic-bezier(0.4, 0, 0.2, 1) forwards; }

    .boot-claw-group { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; transform: rotate(0deg) scale(0.2); opacity: 0; }
    .boot-claw-group.is-morphed { animation: morphIntoClawAngle 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .boot-claw-blade, .vboot-claw-blade {
      position: absolute; width: 2.5px; height: 100%; border-radius: 9999px;
      background: linear-gradient(180deg, transparent 0%, rgba(56,189,248,0.85) 20%, #ffffff 50%, rgba(56,189,248,0.85) 80%, transparent 100%);
      box-shadow: 0 0 14px #38bdf8, 0 0 26px rgba(224,242,254,0.95);
      clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%);
      transform-origin: center center;
    }
    .boot-claw-group.is-morphed .boot-claw-blade.blade-center { height: 165px; width: 3px; animation: clawSlowExtend 2.55s cubic-bezier(0.22, 1, 0.36, 1) 0.04s forwards; }
    .boot-claw-group.is-morphed .boot-claw-blade.blade-left   { left: 6px; height: 126px; width: 2px; animation: clawSlowExtend 2.45s cubic-bezier(0.22, 1, 0.36, 1) 0.14s forwards; }
    .boot-claw-group.is-morphed .boot-claw-blade.blade-right  { right: 6px; height: 126px; width: 2px; animation: clawSlowExtend 2.45s cubic-bezier(0.22, 1, 0.36, 1) 0.24s forwards; }
    .boot-claw-spark {
      position: absolute; width: 4px; height: 40px; border-radius: 9999px;
      background: linear-gradient(180deg, transparent, #ffffff, #7dd3fc, transparent);
      box-shadow: 0 0 16px #ffffff, 0 0 28px #38bdf8; top: -15%; opacity: 0;
    }
    .boot-claw-group.is-morphed .boot-claw-spark { animation: clawSlowSparkGlide 2.45s cubic-bezier(0.25, 0.1, 0.25, 1) 0.15s forwards; }

    .boot-real-logo, .vboot-logo { max-height: 76px; width: auto; object-fit: contain; position: relative; z-index: 6; filter: drop-shadow(0 6px 20px rgba(56, 189, 248, 0.25)); }
    .boot-real-logo.is-energized { animation: elegantLogoPulse 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    #qmapsVerifyOverlay.is-granted .vboot-logo { filter: drop-shadow(0 0 26px rgba(110, 231, 183, 0.92)) brightness(1.18); }
    #qmapsVerifyOverlay.is-denied .vboot-logo { filter: drop-shadow(0 0 24px rgba(248, 113, 113, 0.85)); }

    .vboot-claw-group { position: relative; width: 36px; height: 145px; display: flex; align-items: center; justify-content: center; transform: rotate(25deg); z-index: 7; }
    .vboot-claw-blade.c-center { width: 3px; height: 155px; }
    .vboot-claw-blade.c-left   { left: 5px; width: 2px; height: 118px; }
    .vboot-claw-blade.c-right  { right: 5px; width: 2px; height: 118px; }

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

    /* RY-CUBE Besar di Bawah "WELCOME TO THE Q-MAPS SYSTEM" + Listrik Tengah + Teks HTML Tajam */
    .boot-ry-cube-wrap {
      position: relative;
      z-index: 6;
      margin-top: 22px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      opacity: 0;
      transform: scale(0.9);
      animation: bootCubeFadeIn 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.35s forwards;
    }
    .boot-ry-cube-stage {
      position: relative;
      width: clamp(112px, 15vw, 150px);
      height: clamp(112px, 15vw, 150px);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .boot-ry-cube-img {
      position: relative;
      z-index: 1;
      width: 100%;
      height: 100%;
      object-fit: contain;
      filter: drop-shadow(0 0 18px rgba(56, 189, 248, 0.65));
      animation: bootCubeGlow 2.4s ease-in-out infinite alternate;
    }
    #bootRyCubeElectricCanvas {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 240px;
      height: 240px;
      transform: translate(-50%, -50%);
      pointer-events: none;
      z-index: 2;
    }
    .boot-ry-title {
      margin-top: 10px;
      font-family: 'Orbitron', 'Inter', 'Segoe UI', system-ui, sans-serif;
      font-size: clamp(13px, 1.5vw, 17px);
      font-weight: 800;
      letter-spacing: 0.24em;
      color: #f8fafc;
      text-transform: uppercase;
      text-align: center;
      line-height: 1.2;
      text-shadow: 0 0 14px rgba(56, 189, 248, 0.72), 0 0 4px rgba(255, 255, 255, 0.45);
    }
    .boot-ry-sub {
      margin-top: 4px;
      font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
      font-size: clamp(8.5px, 0.9vw, 10.5px);
      font-weight: 600;
      letter-spacing: 0.30em;
      color: #7dd3fc;
      text-transform: uppercase;
      text-align: center;
      opacity: 0.92;
      text-shadow: 0 0 10px rgba(56, 189, 248, 0.55);
    }
    @keyframes bootCubeFadeIn {
      to { opacity: 1; transform: scale(1); }
    }
    @keyframes bootCubeGlow {
      from { filter: drop-shadow(0 0 12px rgba(56, 189, 248, 0.55)); }
      to   { filter: drop-shadow(0 0 26px rgba(125, 211, 252, 0.95)); }
    }

    /* Loading Bar Full-Width Tanpa Kotak — Gaya FBI / CIA Security Terminal */
    .vboot-auto-progress-wrap {
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      margin-top: 32px;
      position: relative;
      z-index: 15;
      width: calc(100% - clamp(40px, 8vw, 140px));
      max-width: none;
      padding: 8px 0;
      background: transparent;
      border: none;
      border-radius: 0;
      box-shadow: none;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      overflow: visible;
    }
    .vboot-sec-header {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: clamp(10px, 1.1vw, 12.5px);
      font-weight: 700;
      letter-spacing: 0.24em;
      color: #6ee7b7;
      text-transform: uppercase;
      opacity: 0.92;
    }
    .vboot-sec-badge {
      padding: 2px 8px;
      border: 1px solid rgba(251, 191, 36, 0.55);
      background: transparent;
      color: #fde68a;
      border-radius: 2px;
    }
    .vboot-auto-progress-track {
      position: relative;
      width: 100%;
      height: 14px;
      border-radius: 2px;
      background: rgba(2, 6, 23, 0.72);
      border-top: 1px solid rgba(52, 211, 153, 0.55);
      border-bottom: 1px solid rgba(52, 211, 153, 0.55);
      overflow: hidden;
      box-shadow: 0 0 18px rgba(16, 185, 129, 0.18), inset 0 0 12px rgba(0, 0, 0, 0.85);
    }
    .vboot-auto-progress-fill {
      width: 0%;
      height: 100%;
      background: repeating-linear-gradient(
        -55deg,
        #10b981 0px,
        #10b981 10px,
        #34d399 10px,
        #34d399 18px
      );
      box-shadow: 0 0 24px rgba(52, 211, 153, 0.95), 0 0 10px rgba(167, 243, 208, 0.85);
      transition: width 0.08s linear;
    }
    .vboot-auto-progress-label {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: clamp(18px, 2.6vw, 32px);
      font-weight: 900;
      letter-spacing: 0.16em;
      color: #a7f3d0;
      text-shadow: 0 0 18px rgba(16, 185, 129, 0.75);
      text-transform: uppercase;
    }
    .vboot-auto-progress-pct {
      color: #fde68a;
      text-shadow: 0 0 14px rgba(251, 191, 36, 0.65);
      flex-shrink: 0;
    }
    .vboot-sec-sublog {
      width: 100%;
      text-align: left;
      font-size: clamp(10px, 1.15vw, 13px);
      letter-spacing: 0.2em;
      color: #7dd3fc;
      opacity: 0.88;
      text-transform: uppercase;
    }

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
    @keyframes circularPortalExit { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.35); } 26% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.1); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.35); } }
    @keyframes circleShockwaveOut { 0% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.2); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(11); } }
    @keyframes qSpinHud { to { transform: rotate(360deg); } }
    @keyframes qSpinHudRev { to { transform: rotate(-360deg); } }
    @keyframes qPulseCore { from { transform: scale(0.85); opacity: 0.7; } to { transform: scale(1.15); opacity: 1; } }
    @keyframes qSwipeScan { 0% { left: -55%; } 100% { left: 110%; } }
  `;

  function injectCinematicStyles() {
    if (document.getElementById('qmapsCinematicStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsCinematicStyles';
    st.textContent = CINEMATIC_CSS;
    document.head.appendChild(st);
  }

  function ensureAudioElements() {
    if (!document.getElementById('bootTransformSfx')) {
      document.body.insertAdjacentHTML('beforeend', `
        <audio id="bootTransformSfx" preload="auto">
          <source src="transform.mp3" type="audio/mpeg">
          <source src="/transform.mp3" type="audio/mpeg">
          <source src="qmaps/transform.mp3" type="audio/mpeg">
        </audio>
        <audio id="bootWhooshSfx" preload="auto">
          <source src="boot-whoosh.mp3" type="audio/mpeg">
          <source src="/boot-whoosh.mp3" type="audio/mpeg">
          <source src="qmaps/boot-whoosh.mp3" type="audio/mpeg">
        </audio>
        <audio id="bootHoloLoadSfx" preload="auto">
          <source src="assets/holo-load.mp3" type="audio/mpeg">
          <source src="/assets/holo-load.mp3" type="audio/mpeg">
          <source src="qmaps/assets/holo-load.mp3" type="audio/mpeg">
        </audio>
      `);
    }
  }

  function fadeAudioVolume(audioEl, targetVol, durationMs = 280) {
    if (!audioEl || audioEl.paused) return;
    const startVol = audioEl.volume;
    const steps = 12;
    const stepTime = durationMs / steps;
    let currentStep = 0;
    const timer = setInterval(() => {
      currentStep++;
      const ratio = currentStep / steps;
      audioEl.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ratio));
      if (currentStep >= steps) clearInterval(timer);
    }, stepTime);
  }

  function stopHoloLoadAudio() {
    const el = document.getElementById('bootHoloLoadSfx');
    if (!el) return;
    try {
      el.pause();
      el.currentTime = 0;
    } catch (_) {}
  }

  function stopOtherVerifyAudio() {
    ['bootWhooshSfx', 'bootTransformSfx'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      try {
        el.pause();
        el.currentTime = 0;
      } catch (_) {}
    });
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (_) {}
  }

  function playSynthFallback(mode) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;

      if (mode === 'whoosh') {
        const dur = 0.85;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(240, now);
        bp.frequency.exponentialRampToValueAtTime(1850, now + dur * 0.55);
        bp.frequency.exponentialRampToValueAtTime(180, now + dur);
        bp.Q.value = 1.6;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.36, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        src.start(now);
      } else {
        const beats = [
          { t: 0.000, f1: 720,  f2: 260,  d: 0.13, gain: 0.40 },
          { t: 0.145, f1: 310,  f2: 880,  d: 0.13, gain: 0.38 },
          { t: 0.290, f1: 920,  f2: 280,  d: 0.13, gain: 0.42 },
          { t: 0.435, f1: 340,  f2: 980,  d: 0.13, gain: 0.40 },
          { t: 0.580, f1: 1040, f2: 260,  d: 0.13, gain: 0.44 },
          { t: 0.725, f1: 380,  f2: 1120, d: 0.13, gain: 0.42 },
          { t: 0.870, f1: 1160, f2: 210,  d: 0.14, gain: 0.46 },
          { t: 1.015, f1: 1240, f2: 135,  d: 0.22, gain: 0.54 }
        ];
        beats.forEach(b => {
          const osc = ctx.createOscillator();
          const bp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(b.f1, now + b.t);
          osc.frequency.exponentialRampToValueAtTime(b.f2, now + b.t + b.d);
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime((b.f1 + b.f2) * 0.65, now + b.t);
          bp.Q.value = 6.0;
          g.gain.setValueAtTime(0.001, now + b.t);
          g.gain.exponentialRampToValueAtTime(b.gain, now + b.t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, now + b.t + b.d);
          osc.connect(bp);
          bp.connect(g);
          g.connect(ctx.destination);
          osc.start(now + b.t);
          osc.stop(now + b.t + b.d + 0.02);
        });
      }
    } catch (_) {}
  }

  function playPortalExitWhoosh() {
    ensureAudioElements();
    const aWhoosh = document.getElementById('bootWhooshSfx');
    if (aWhoosh && aWhoosh.readyState >= 2) {
      try {
        aWhoosh.pause();
        aWhoosh.currentTime = 0;
        aWhoosh.volume = 0.65;
        aWhoosh.playbackRate = 1.18;
        aWhoosh.play().catch(() => playSynthFallback('whoosh'));
        setTimeout(() => fadeAudioVolume(aWhoosh, 0, 620), 260);
        return;
      } catch (_) {}
    }
    playSynthFallback('whoosh');
  }

  function triggerOptimusCyberneticResonance(durationSec = 2.0) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;

      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(44, now);
      sub.frequency.linearRampToValueAtTime(36, now + durationSec);
      subG.gain.setValueAtTime(0.001, now);
      subG.gain.exponentialRampToValueAtTime(0.36, now + 0.06);
      subG.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      sub.connect(subG);
      subG.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + durationSec + 0.05);

      const rasp = ctx.createOscillator();
      const raspFilter = ctx.createBiquadFilter();
      const raspG = ctx.createGain();
      rasp.type = 'sawtooth';
      rasp.frequency.setValueAtTime(64, now);
      rasp.frequency.linearRampToValueAtTime(55, now + durationSec);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(30, now);
      lfoGain.gain.setValueAtTime(10, now);
      lfo.connect(lfoGain);
      lfoGain.connect(rasp.frequency);

      raspFilter.type = 'bandpass';
      raspFilter.frequency.setValueAtTime(185, now);
      raspFilter.Q.value = 4.2;

      raspG.gain.setValueAtTime(0.001, now);
      raspG.gain.exponentialRampToValueAtTime(0.22, now + 0.05);
      raspG.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      rasp.connect(raspFilter);
      raspFilter.connect(raspG);
      raspG.connect(ctx.destination);

      lfo.start(now);
      rasp.start(now);
      lfo.stop(now + durationSec + 0.05);
      rasp.stop(now + durationSec + 0.05);
    } catch (_) {}
  }

  let initialBootPlayed = false;

  window.startQmapsInitialBootLoader = function () {
    if (initialBootPlayed) return;
    initialBootPlayed = true;
    injectCinematicStyles();
    ensureAudioElements();

    if (!document.getElementById('qmapsBootOverlay')) {
      document.body.insertAdjacentHTML('beforeend', `
        <div id="qmapsBootOverlay" aria-hidden="true">
          <div id="bootImpactFlash" class="boot-impact-flash"></div>
          <div class="boot-stage">
            <div id="bootShockwave" class="boot-shockwave"></div>
            <div id="bootMechRing" class="boot-mech-ring"></div>
            <div class="boot-circle-supernova"></div>
            <div class="boot-logo-left"><img src="qmapsportal.png" alt="Q-MAPS Portal" class="boot-real-logo" /></div>
            <div class="boot-divider-morph">
              <div id="bootBeatLine" class="boot-beat-line"></div>
              <div id="bootClawGroup" class="boot-claw-group">
                <div class="boot-claw-blade blade-left"></div>
                <div class="boot-claw-blade blade-center"></div>
                <div class="boot-claw-blade blade-right"></div>
                <div class="boot-claw-spark"></div>
              </div>
            </div>
            <div class="boot-logo-right"><img src="logo-ktng.png" alt="KT&G TSPM" class="boot-real-logo" /></div>
          </div>
          <div class="boot-hud-spinner-wrap">
            <div class="boot-hud-ring-outer"></div>
            <div class="boot-hud-ring-inner"></div>
            <div class="boot-hud-core"></div>
          </div>
          <div class="boot-subtitle">WELCOME TO THE Q-MAPS SYSTEM</div>
          <div class="boot-swipe-bar"></div>
          <div class="boot-ry-cube-wrap">
            <div class="boot-ry-cube-stage">
              <canvas id="bootRyCubeElectricCanvas" aria-hidden="true"></canvas>
              <img src="assets/ry-cube.png" alt="RY-CUBE" class="boot-ry-cube-img" />
            </div>
            <div class="boot-ry-title">RY CUBE TECHNOLOGY</div>
            <div class="boot-ry-sub">ARCHITECTING FUTURE SYSTEMS</div>
          </div>
        </div>
      `);
    }

    let whooshStarted = false;
    let transformStarted = false;
    let voiceStarted = false;
    let bootDismissed = false;

    function triggerElegantLogoEnergize() {
      document.querySelectorAll('#qmapsBootOverlay .boot-real-logo').forEach(img => {
        img.classList.remove('is-energized');
        void img.offsetWidth;
        img.classList.add('is-energized');
      });
    }

    function triggerMechanicalBeat(step) {
      if (bootDismissed) return;
      const ring = document.getElementById('bootMechRing');
      const beatLine = document.getElementById('bootBeatLine');
      const leftLogo = document.querySelector('#qmapsBootOverlay .boot-logo-left .boot-real-logo');
      const rightLogo = document.querySelector('#qmapsBootOverlay .boot-logo-right .boot-real-logo');

      if (ring) { ring.classList.remove('is-snapping'); void ring.offsetWidth; ring.classList.add('is-snapping'); }
      if (beatLine && !beatLine.classList.contains('is-shrinking')) {
        beatLine.classList.remove('is-beating');
        void beatLine.offsetWidth;
        beatLine.classList.add('is-beating');
      }

      const isFinalLock = step === 8;
      const targetLogos = isFinalLock ? [leftLogo, rightLogo] : (step % 2 === 1 ? [leftLogo] : [rightLogo]);
      targetLogos.forEach((logo, idx) => {
        if (!logo || !logo.animate) return;
        const shiftX = isFinalLock ? (idx === 0 ? 4.5 : -4.5) : (step % 2 === 1 ? 5 : -5);
        const scaleVal = isFinalLock ? 1.06 : 1.034;
        logo.animate([
          { transform: 'translateX(0) scale(1)', filter: 'drop-shadow(0 0 18px rgba(186,230,253,0.85)) brightness(1.25)' },
          { transform: `translateX(${shiftX}px) scale(${scaleVal})`, filter: 'drop-shadow(0 0 26px rgba(56,189,248,1)) brightness(1.42)' },
          { transform: 'translateX(0) scale(1)', filter: 'drop-shadow(0 6px 20px rgba(56,189,248,0.3)) brightness(1)' }
        ], { duration: isFinalLock ? 210 : 145, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
      });
    }

    function morphBeatLineIntoClaw() {
      const beatLine = document.getElementById('bootBeatLine');
      const clawGroup = document.getElementById('bootClawGroup');
      if (beatLine) { beatLine.classList.remove('is-beating'); beatLine.classList.add('is-shrinking'); }
      if (clawGroup) {
        setTimeout(() => {
          clawGroup.classList.remove('is-morphed');
          void clawGroup.offsetWidth;
          clawGroup.classList.add('is-morphed');
        }, 120);
      }
    }

    function schedule8BeatsThenMorphToClaw() {
      [0, 145, 290, 435, 580, 725, 870, 1015].forEach((delayMs, index) => {
        setTimeout(() => triggerMechanicalBeat(index + 1), delayMs);
      });
      setTimeout(morphBeatLineIntoClaw, 1120);
    }

    function triggerVisualFlash(mode = 'impact') {
      const flash = document.getElementById('bootImpactFlash');
      const wave = document.getElementById('bootShockwave');
      if (flash) {
        flash.classList.remove('is-flashing', 'is-portal-exit');
        void flash.offsetWidth;
        flash.classList.add(mode === 'exit' ? 'is-portal-exit' : 'is-flashing');
      }
      if (wave && mode === 'impact') {
        wave.classList.remove('is-flashing');
        void wave.offsetWidth;
        wave.classList.add('is-flashing');
      }
      if (mode === 'impact') {
        triggerElegantLogoEnergize();
        schedule8BeatsThenMorphToClaw();
      }
    }

    function startBootRyCubeElectric() {
      const canvas = document.getElementById('bootRyCubeElectricCanvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const SIZE = 240;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(SIZE * dpr);
      canvas.height = Math.floor(SIZE * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cx = SIZE / 2;
      const cy = SIZE / 2;
      let sparks = [];
      let nextBurstAt = 0;

      function spawnSparks() {
        const branches = 4 + Math.floor(Math.random() * 3);
        for (let b = 0; b < branches; b++) {
          const angle = Math.random() * Math.PI * 2;
          const totalLen = 36 + Math.random() * 52;
          const segments = 7;
          const pts = [{ x: cx, y: cy }];

          for (let s = 1; s <= segments; s++) {
            const t = s / segments;
            const jitter = (Math.random() - 0.5) * 14;
            const perp = angle + Math.PI / 2;
            pts.push({
              x: cx + Math.cos(angle) * totalLen * t + Math.cos(perp) * jitter,
              y: cy + Math.sin(angle) * totalLen * t + Math.sin(perp) * jitter
            });
          }

          sparks.push({
            pts,
            progress: 0,
            extendSpeed: 0.065 + Math.random() * 0.035,
            life: 1.0,
            decay: 0.035 + Math.random() * 0.02,
            width: 1.0 + Math.random() * 1.1,
            color: Math.random() > 0.35 ? '#7dd3fc' : '#ffffff'
          });
        }
      }

      function render(now) {
        if (bootDismissed || !document.getElementById('qmapsBootOverlay')) {
          ctx.clearRect(0, 0, SIZE, SIZE);
          return;
        }

        if (now >= nextBurstAt) {
          spawnSparks();
          nextBurstAt = now + 950 + Math.random() * 550;
        }

        ctx.clearRect(0, 0, SIZE, SIZE);

        let coreGlow = 0;
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          if (sp.progress < 1) {
            sp.progress = Math.min(1, sp.progress + sp.extendSpeed);
          } else {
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

          coreGlow = Math.max(coreGlow, sp.life * (1 - sp.progress * 0.5));

          ctx.save();
          ctx.globalAlpha = Math.max(0, sp.life);
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = sp.width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 12;

          ctx.beginPath();
          ctx.moveTo(sp.pts[0].x, sp.pts[0].y);
          for (let k = 1; k <= fullIdx; k++) {
            ctx.lineTo(sp.pts[k].x, sp.pts[k].y);
          }
          ctx.lineTo(tipX, tipY);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(tipX, tipY, 2.8 * sp.life, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (coreGlow > 0.02) {
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 34);
          g.addColorStop(0, `rgba(255, 255, 255, ${(coreGlow * 0.85).toFixed(3)})`);
          g.addColorStop(0.45, `rgba(56, 189, 248, ${(coreGlow * 0.45).toFixed(3)})`);
          g.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, 34, 0, Math.PI * 2);
          ctx.fill();
        }

        requestAnimationFrame(render);
      }

      requestAnimationFrame(render);
    }

    const dismissBoot = () => {
      if (bootDismissed) return;
      bootDismissed = true;
      const el = document.getElementById('qmapsBootOverlay');
      if (!el) {
        if (typeof window.onQmapsBootComplete === 'function') window.onQmapsBootComplete(true);
        return;
      }
      triggerElegantLogoEnergize();
      playPortalExitWhoosh();
      triggerVisualFlash('exit');
      setTimeout(() => {
        el.classList.add('boot-fade-out');
        if (typeof window.onQmapsBootComplete === 'function') window.onQmapsBootComplete(true);
        setTimeout(() => {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 850);
      }, 120);
    };

    function startLogoSlideWhoosh() {
      if (whooshStarted) return;
      const aWhoosh = document.getElementById('bootWhooshSfx');
      if (aWhoosh) {
        aWhoosh.volume = 0.52;
        aWhoosh.playbackRate = 1.18;
        const p = aWhoosh.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { whooshStarted = true; })
           .catch(() => { if (!whooshStarted) { whooshStarted = true; playSynthFallback('whoosh'); } });
          return;
        }
      }
      whooshStarted = true;
      playSynthFallback('whoosh');
    }

    function startLogoCollisionTransform() {
      triggerVisualFlash('impact');
      if (transformStarted) return;
      const aTransform = document.getElementById('bootTransformSfx');
      if (aTransform) {
        aTransform.volume = 0.78;
        aTransform.playbackRate = 0.94;
        const p = aTransform.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { transformStarted = true; })
           .catch(() => { if (!transformStarted) { transformStarted = true; playSynthFallback('transform'); } });
          return;
        }
      }
      transformStarted = true;
      playSynthFallback('transform');
    }

    function speakOptimusPrime() {
      if (voiceStarted) return;
      try {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();

        const aWhoosh = document.getElementById('bootWhooshSfx');
        const aTransform = document.getElementById('bootTransformSfx');

        const voices = window.speechSynthesis.getVoices();
        const optimusVoice =
          voices.find(v => /en-US/i.test(v.lang) && /Microsoft Mark|Microsoft David|Guy|Christopher|Eric|Alex/i.test(v.name)) ||
          voices.find(v => /en-GB/i.test(v.lang) && /George|Daniel|Arthur|Male/i.test(v.name)) ||
          voices.find(v => /en-US/i.test(v.lang) && !/Female|Zira|Jenny|Aria|Samantha/i.test(v.name)) ||
          voices.find(v => /en/i.test(v.lang));

        const part1 = new SpeechSynthesisUtterance('Welcome...');
        const part2 = new SpeechSynthesisUtterance('to the Q-MAPS System.');

        [part1, part2].forEach(u => {
          u.lang = 'en-US';
          u.pitch = 0.04;
          u.rate = 0.86;
          u.volume = 1.0;
          if (optimusVoice) u.voice = optimusVoice;
        });

        part1.onstart = () => {
          voiceStarted = true;
          fadeAudioVolume(aWhoosh, 0.08, 220);
          fadeAudioVolume(aTransform, 0.14, 220);
          triggerOptimusCyberneticResonance(0.95);
        };

        part1.onend = () => {
          setTimeout(() => {
            triggerOptimusCyberneticResonance(1.55);
            window.speechSynthesis.speak(part2);
          }, 90);
        };

        part2.onend = () => {
          fadeAudioVolume(aTransform, 0, 220);
          setTimeout(dismissBoot, 180);
        };

        window.speechSynthesis.speak(part1);
      } catch (_) {}
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        if (!voiceStarted) speakOptimusPrime();
      };
    }

    setTimeout(startLogoSlideWhoosh, 50);
    startBootRyCubeElectric();
    setTimeout(startLogoCollisionTransform, 950);
    setTimeout(speakOptimusPrime, 2120);

    const unlockOptimusAudio = () => {
      if (!whooshStarted) startLogoSlideWhoosh();
      if (!transformStarted) startLogoCollisionTransform();
      if (!voiceStarted) speakOptimusPrime();
      window.removeEventListener('pointerdown', unlockOptimusAudio);
      window.removeEventListener('keydown', unlockOptimusAudio);
    };
    window.addEventListener('pointerdown', unlockOptimusAudio, { once: true });
    window.addEventListener('keydown', unlockOptimusAudio, { once: true });

    setTimeout(dismissBoot, 5200);
  };

  // =======================================================================
  // VERIFICATION OVERLAY (AUTO-ENTER + HOLO-LOAD.MP3 BERSIH — FULL-WIDTH BAR)
  // =======================================================================
  let verifyResult = null;
  let autoProgressTimer = null;
  let autoReturnTimer = null;

  function clearAutoProgressTimer() {
    if (autoProgressTimer) {
      clearInterval(autoProgressTimer);
      autoProgressTimer = null;
    }
    if (autoReturnTimer) {
      clearTimeout(autoReturnTimer);
      autoReturnTimer = null;
    }
    stopHoloLoadAudio();
  }

  function speakOptimusLine(text) {
    try {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const voices = window.speechSynthesis.getVoices();
      const optimusVoice =
        voices.find(v => /en-US/i.test(v.lang) && /Microsoft Mark|Microsoft David|Guy|Christopher|Eric|Alex/i.test(v.name)) ||
        voices.find(v => /en-GB/i.test(v.lang) && /George|Daniel|Arthur|Male/i.test(v.name)) ||
        voices.find(v => /en-US/i.test(v.lang) && !/Female|Zira|Jenny|Aria|Samantha/i.test(v.name)) ||
        voices.find(v => /en/i.test(v.lang));

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.pitch = 0.04;
      utter.rate = 0.84;
      utter.volume = 1.0;
      if (optimusVoice) utter.voice = optimusVoice;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  function confirmAndCloseVerifyOverlay() {
    if (!verifyResult) return;
    clearAutoProgressTimer();
    stopOtherVerifyAudio();
    const isValid = verifyResult === 'granted';
    verifyResult = null;
    const overlay = document.getElementById('qmapsVerifyOverlay');
    const wrap = document.getElementById('vbootAutoProgressWrap');
    const flash = document.getElementById('vbootImpactFlash');
    if (wrap) wrap.style.display = 'none';
    if (flash) {
      flash.classList.remove('is-flashing');
      void flash.offsetWidth;
      flash.classList.add('is-flashing');
    }
    overlay?.classList.remove('is-visible', 'is-granted', 'is-denied');

    setTimeout(() => {
      speakOptimusLine(isValid ? 'Welcome to the Q-MAPS System.' : 'Your credential is not valid.');
    }, 280);

    if (typeof window.onQmapsOverlayOkConfirmed === 'function') {
      window.onQmapsOverlayOkConfirmed(isValid);
    }
  }

  function updateProgressBarVisual(pct, fill, textEl, pctEl, logEl) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    fill.style.width = `${clamped}%`;
    if (pctEl) pctEl.textContent = `${clamped}%`;

    if (textEl) {
      textEl.textContent = clamped >= 100 ? 'ACCESS GRANTED • READY' : 'INITIALIZING PORTAL...';
    }
    if (logEl) {
      if (clamped < 28) logEl.textContent = '> DECRYPTING BIOMETRIC TOKEN...';
      else if (clamped < 55) logEl.textContent = '> VERIFYING SECURITY CLEARANCE [OK]';
      else if (clamped < 82) logEl.textContent = '> ESTABLISHING ENCRYPTED UPLINK...';
      else if (clamped < 100) logEl.textContent = '> SYNCING TACTICAL MAP & TELEMETRY...';
      else logEl.textContent = '> AUTHORIZATION COMPLETE. ENTERING PORTAL.';
    }
  }

  function startAutoEnterProgressBar(fallbackDurationMs = 2400) {
    clearAutoProgressTimer();
    stopOtherVerifyAudio();
    ensureAudioElements();

    const wrap = document.getElementById('vbootAutoProgressWrap');
    const fill = document.getElementById('vbootAutoProgressFill');
    const textEl = document.getElementById('vbootAutoProgressText');
    const pctEl = document.getElementById('vbootAutoProgressPct');
    const logEl = document.getElementById('vbootSecSublog');
    const holoAudio = document.getElementById('bootHoloLoadSfx');
    if (!wrap || !fill) return;

    wrap.style.display = 'flex';
    updateProgressBarVisual(0, fill, textEl, pctEl, logEl);

    let finished = false;
    let usingAudioClock = false;
    const startTime = Date.now();

    const finishNow = () => {
      if (finished) return;
      finished = true;
      updateProgressBarVisual(100, fill, textEl, pctEl, logEl);
      clearAutoProgressTimer();
      confirmAndCloseVerifyOverlay();
    };

    if (holoAudio) {
      try {
        holoAudio.currentTime = 0;
        holoAudio.volume = 0.9;
        holoAudio.onended = finishNow;
        const p = holoAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { usingAudioClock = true; }).catch(() => { usingAudioClock = false; });
        } else {
          usingAudioClock = true;
        }
      } catch (_) {
        usingAudioClock = false;
      }
    }

    autoProgressTimer = setInterval(() => {
      if (!verifyResult || verifyResult !== 'granted') {
        clearAutoProgressTimer();
        return;
      }

      if (usingAudioClock && holoAudio && isFinite(holoAudio.duration) && holoAudio.duration > 0.1) {
        const pct = (holoAudio.currentTime / holoAudio.duration) * 100;
        updateProgressBarVisual(pct, fill, textEl, pctEl, logEl);
        if (holoAudio.ended || pct >= 99.5) finishNow();
      } else {
        const elapsed = Date.now() - startTime;
        const pct = (elapsed / fallbackDurationMs) * 100;
        updateProgressBarVisual(pct, fill, textEl, pctEl, logEl);
        if (pct >= 100) finishNow();
      }
    }, 30);
  }

  function ensureVerifyOverlayDom() {
    injectCinematicStyles();
    ensureAudioElements();
    if (document.getElementById('qmapsVerifyOverlay')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="qmapsVerifyOverlay" aria-hidden="true">
        <div id="vbootImpactFlash" class="vboot-impact-flash"></div>
        <div class="vboot-stage">
          <img src="qmapsportal.png" alt="Q-MAPS Portal" class="vboot-logo" />
          <div class="vboot-claw-group">
            <div class="vboot-claw-blade c-left"></div>
            <div class="vboot-claw-blade c-center"></div>
            <div class="vboot-claw-blade c-right"></div>
          </div>
          <img src="logo-ktng.png" alt="KT&G TSPM" class="vboot-logo" />
        </div>
        <div class="vboot-spinner-wrap"><div class="vboot-ring-outer"></div><div class="vboot-ring-inner"></div><div class="vboot-core"></div></div>
        <div id="vbootStatusText" class="vboot-status-text">VERIFYING YOUR CREDENTIAL...</div>
        <div id="vbootSubDetail" style="margin-top:6px;font-size:11px;letter-spacing:0.14em;color:#94a3b8;text-align:center;">PLEASE WAIT WHILE SYSTEM CHECKS YOUR EMPLOYEE ID</div>
        <div class="vboot-swipe-bar"></div>
        <div id="vbootAutoProgressWrap" class="vboot-auto-progress-wrap">
          <div class="vboot-sec-header">
            <span>● SECURE UPLINK // AES-256</span>
            <span class="vboot-sec-badge">CLEARANCE LVL-5</span>
          </div>
          <div class="vboot-auto-progress-track">
            <div id="vbootAutoProgressFill" class="vboot-auto-progress-fill"></div>
          </div>
          <div id="vbootAutoProgressLabel" class="vboot-auto-progress-label">
            <span id="vbootAutoProgressText">INITIALIZING PORTAL...</span>
            <span id="vbootAutoProgressPct" class="vboot-auto-progress-pct">0%</span>
          </div>
          <div id="vbootSecSublog" class="vboot-sec-sublog">&gt; AWAITING HANDSHAKE...</div>
        </div>
      </div>
    `);
  }

  window.startQmapsVerificationOverlay = function () {
    document.getElementById('qmapsBootOverlay')?.remove();
    ensureVerifyOverlayDom();
    clearAutoProgressTimer();
    verifyResult = null;
    const overlay = document.getElementById('qmapsVerifyOverlay');
    const statusEl = document.getElementById('vbootStatusText');
    const subEl = document.getElementById('vbootSubDetail');
    const wrap = document.getElementById('vbootAutoProgressWrap');
    if (wrap) wrap.style.display = 'none';
    if (statusEl) { statusEl.textContent = 'VERIFYING YOUR CREDENTIAL...'; statusEl.style.color = '#e0f2fe'; }
    if (subEl) subEl.textContent = 'PLEASE WAIT WHILE SYSTEM CHECKS YOUR EMPLOYEE ID';
    overlay?.classList.remove('is-granted', 'is-denied');
    overlay?.classList.add('is-visible');
    stopOtherVerifyAudio();
  };

  window.finishQmapsVerification = function (isValid) {
    ensureVerifyOverlayDom();
    clearAutoProgressTimer();
    verifyResult = isValid ? 'granted' : 'denied';
    const overlay = document.getElementById('qmapsVerifyOverlay');
    const statusEl = document.getElementById('vbootStatusText');
    const subEl = document.getElementById('vbootSubDetail');
    const wrap = document.getElementById('vbootAutoProgressWrap');
    if (overlay) {
      overlay.classList.toggle('is-granted', isValid);
      overlay.classList.toggle('is-denied', !isValid);
    }
    if (statusEl) {
      statusEl.textContent = isValid ? 'YOUR CREDENTIALS HAVE BEEN VERIFIED.' : 'YOUR CREDENTIAL IS NOT VALID.';
      statusEl.style.color = isValid ? '#a7f3d0' : '#fecaca';
    }
    if (subEl) subEl.textContent = isValid ? 'ACCESS GRANTED — AUTO ENTERING PORTAL' : 'RETURNING TO LOGIN SCREEN...';
    if (isValid) {
      startAutoEnterProgressBar(2400);
    } else {
      if (wrap) wrap.style.display = 'none';
      speakOptimusLine('Your credential is not valid.');
      autoReturnTimer = setTimeout(confirmAndCloseVerifyOverlay, 2400);
    }
  };
})();
