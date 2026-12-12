// =========================================================================
// QMAPS MODULE: CINEMATIC BOOT LOADER & CREDENTIAL VERIFICATION OVERLAY
// =========================================================================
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

    .boot-real-logo, .vboot-logo { max-height: 76px; width: auto; object-fit: contain; position: relative; z-index: 6; filter: drop-shadow(0 6px 20px rgba(56, 189, 248, 0.28)); }
    .boot-real-logo.is-energized { animation: elegantLogoPulse 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    .vboot-claw-group { position: relative; width: 36px; height: 145px; display: flex; align-items: center; justify-content: center; transform: rotate(25deg); z-index: 7; }
    .vboot-claw-blade.c-center { width: 3px; height: 155px; }
    .vboot-claw-blade.c-left   { left: 5px; width: 2px; height: 118px; }
    .vboot-claw-blade.c-right  { right: 5px; width: 2px; height: 118px; }

    .boot-hud-spinner-wrap, .vboot-spinner-wrap { margin-top: 34px; position: relative; z-index: 6; width: 42px; height: 42px; display: flex; align-items: center; justify-content: center; }
    .boot-hud-ring-outer, .vboot-ring-outer { position: absolute; inset: 0; border-radius: 50%; border: 1.5px solid rgba(56,189,248,0.16); border-top-color: #38bdf8; border-right-color: rgba(186,230,253,0.65); animation: qSpinHud 1.15s linear infinite; }
    .boot-hud-ring-inner, .vboot-ring-inner { position: absolute; inset: 7px; border-radius: 50%; border: 1.5px solid transparent; border-bottom-color: #7dd3fc; border-left-color: rgba(224,242,254,0.55); animation: qSpinHudRev 1.7s linear infinite; }
    .boot-hud-core, .vboot-core { width: 7px; height: 7px; border-radius: 50%; background: #e0f2fe; box-shadow: 0 0 10px #38bdf8, 0 0 18px #ffffff; }
    .boot-subtitle, .vboot-status-text { margin-top: 15px; position: relative; z-index: 6; font-size: 12px; font-weight: 700; letter-spacing: 0.28em; text-transform: uppercase; color: #e0f2fe; text-align: center; padding: 0 20px; }
    .boot-swipe-bar, .vboot-swipe-bar { margin-top: 12px; position: relative; z-index: 6; width: 190px; height: 1.5px; background: rgba(56,189,248,0.15); border-radius: 9999px; overflow: hidden; }
    .boot-swipe-bar::after, .vboot-swipe-bar::after { content: ""; position: absolute; top: 0; left: -50%; width: 50%; height: 100%; background: linear-gradient(90deg, transparent, #38bdf8, #ffffff, #38bdf8, transparent); animation: qSwipeScan 1.35s linear infinite; }

    @keyframes luxurySlideLeft { 0% { opacity: 0; transform: translateX(-150px) scale(0.9); filter: blur(6px); } 100% { opacity: 1; transform: translateX(0) scale(1); filter: blur(0); } }
    @keyframes luxurySlideRight { 0% { opacity: 0; transform: translateX(150px) scale(0.9); filter: blur(6px); } 100% { opacity: 1; transform: translateX(0) scale(1); filter: blur(0); } }
    @keyframes elegantLogoPulse { 0% { transform: scale(1); } 35% { transform: scale(1.045); filter: drop-shadow(0 0 26px rgba(186,230,253,0.9)) brightness(1.22); } 100% { transform: scale(1); } }
    @keyframes expandBeatLine { from { height: 0px; opacity: 0; } to { height: 76px; opacity: 1; } }
    @keyframes beatLinePulse { 0% { transform: scaleY(1.28) scaleX(2.2); } 100% { transform: scaleY(0.95) scaleX(1); } }
    @keyframes beatLineShrinkToClaw { 0% { height: 76px; opacity: 1; transform: scaleY(1) rotate(0deg); } 65% { height: 14px; opacity: 1; transform: scaleY(0.2) rotate(18deg); } 100% { height: 4px; opacity: 0; transform: scaleY(0.05) rotate(25deg); } }
    @keyframes morphIntoClawAngle { 0% { opacity: 0.4; transform: rotate(8deg) scale(0.25); } 100% { opacity: 1; transform: rotate(25deg) scale(1); } }
    @keyframes clawSlowExtend { 0% { opacity: 0.5; transform: scaleY(0.12); } 22% { opacity: 0.95; transform: scaleY(0.5); } 100% { opacity: 1; transform: scaleY(1.12); } }
    @keyframes clawSlowSparkGlide { 0% { top: -12%; opacity: 0; } 18% { opacity: 1; } 85% { opacity: 0.9; } 100% { top: 96%; opacity: 0; } }
    @keyframes mechRingSnap { 0% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.42); } 65% { opacity: 0.7; transform: translate(-50%, -50%) scale(0.42); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(0.22); } }
    @keyframes circleGrowExplodeFade { 0% { opacity: 0.12; transform: translate(-50%, -50%) scale(0.05); } 42% { opacity: 1; transform: translate(-50%, -50%) scale(1.75); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(2.4); } }
    @keyframes circularFlashFadeOut { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.25); } 16% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.95); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.3); } }
    @keyframes circularPortalExit { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.35); } 26% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.1); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.35); } }
    @keyframes circleShockwaveOut { 0% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.2); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(11); } }
    @keyframes qSpinHud { to { transform: rotate(360deg); } }
    @keyframes qSpinHudRev { to { transform: rotate(-360deg); } }
    @keyframes qSwipeScan { 0% { left: -55%; } 100% { left: 110%; } }
  `;

  function injectCinematicStyles() {
    if (document.getElementById('qmapsCinematicStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsCinematicStyles';
    st.textContent = CINEMATIC_CSS;
    document.head.appendChild(st);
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
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.setValueAtTime(240, now); bp.frequency.exponentialRampToValueAtTime(1850, now + dur * 0.55); bp.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.32, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(bp); bp.connect(g); g.connect(ctx.destination);
        src.start(now);
      } else {
        const beats = [
          { t: 0.000, f1: 720, f2: 260, d: 0.13, gain: 0.35 },
          { t: 0.145, f1: 310, f2: 880, d: 0.13, gain: 0.34 },
          { t: 0.290, f1: 920, f2: 280, d: 0.13, gain: 0.36 },
          { t: 0.435, f1: 340, f2: 980, d: 0.13, gain: 0.35 },
          { t: 0.580, f1: 1040, f2: 260, d: 0.13, gain: 0.38 },
          { t: 0.725, f1: 380, f2: 1120, d: 0.13, gain: 0.36 },
          { t: 0.870, f1: 1160, f2: 210, d: 0.14, gain: 0.40 },
          { t: 1.015, f1: 1240, f2: 135, d: 0.22, gain: 0.46 }
        ];
        beats.forEach(b => {
          const osc = ctx.createOscillator();
          const bp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(b.f1, now + b.t);
          osc.frequency.exponentialRampToValueAtTime(b.f2, now + b.t + b.d);
          bp.type = 'bandpass'; bp.frequency.setValueAtTime((b.f1 + b.f2) * 0.65, now + b.t); bp.Q.value = 6.0;
          g.gain.setValueAtTime(0.001, now + b.t);
          g.gain.exponentialRampToValueAtTime(b.gain, now + b.t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, now + b.t + b.d);
          osc.connect(bp); bp.connect(g); g.connect(ctx.destination);
          osc.start(now + b.t); osc.stop(now + b.t + b.d + 0.02);
        });
      }
    } catch (_) {}
  }

  function speakOptimusLine(text, onDone = null) {
    try {
      if (!('speechSynthesis' in window)) { if (onDone) setTimeout(onDone, 600); return; }
      window.speechSynthesis.cancel();
      const voices = window.speechSynthesis.getVoices();
      const optimusVoice =
        voices.find(v => /en-US/i.test(v.lang) && /Microsoft Mark|Microsoft David|Guy|Christopher|Eric|Alex/i.test(v.name)) ||
        voices.find(v => /en/i.test(v.lang));
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.pitch = 0.04;
      utter.rate = 0.85;
      utter.volume = 1.0;
      if (optimusVoice) utter.voice = optimusVoice;
      if (onDone) utter.onend = onDone;
      window.speechSynthesis.speak(utter);
    } catch (_) {
      if (onDone) setTimeout(onDone, 600);
    }
  }

  let initialBootPlayed = false;

  window.startQmapsInitialBootLoader = function () {
    if (initialBootPlayed) return;
    initialBootPlayed = true;
    injectCinematicStyles();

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
        </div>
      `);
    }

    let bootDismissed = false;
    const dismissBoot = () => {
      if (bootDismissed) return;
      bootDismissed = true;
      const el = document.getElementById('qmapsBootOverlay');
      if (!el) return;
      const flash = document.getElementById('bootImpactFlash');
      if (flash) { flash.classList.remove('is-flashing'); flash.classList.add('is-portal-exit'); }
      playSynthFallback('whoosh');
      setTimeout(() => {
        el.classList.add('boot-fade-out');
        setTimeout(() => el.remove(), 850);
      }, 160);
    };

    // 0.05s: Logo meluncur masuk + Whoosh
    setTimeout(() => playSynthFallback('whoosh'), 50);

    // 0.95s: 8 ketukan mekanikal + morph garis cakar
    setTimeout(() => {
      const flash = document.getElementById('bootImpactFlash');
      const wave = document.getElementById('bootShockwave');
      flash?.classList.add('is-flashing');
      wave?.classList.add('is-flashing');
      playSynthFallback('transform');

      const beatOffsets = [0, 145, 290, 435, 580, 725, 870, 1015];
      beatOffsets.forEach(delay => {
        setTimeout(() => {
          const ring = document.getElementById('bootMechRing');
          const line = document.getElementById('bootBeatLine');
          if (ring) { ring.classList.remove('is-snapping'); void ring.offsetWidth; ring.classList.add('is-snapping'); }
          if (line && !line.classList.contains('is-shrinking')) { line.classList.remove('is-beating'); void line.offsetWidth; line.classList.add('is-beating'); }
        }, delay);
      });

      setTimeout(() => {
        const line = document.getElementById('bootBeatLine');
        const claw = document.getElementById('bootClawGroup');
        line?.classList.remove('is-beating');
        line?.classList.add('is-shrinking');
        setTimeout(() => claw?.classList.add('is-morphed'), 120);
      }, 1120);
    }, 950);

    // 2.15s: Suara Optimus Prime
    setTimeout(() => {
      speakOptimusLine('Welcome... to the Q-MAPS System.', () => setTimeout(dismissBoot, 250));
    }, 2150);

    // Failsafe tutup setelah 5.2 detik
    setTimeout(dismissBoot, 5200);
  };

  let verifyResult = null;

  function ensureVerifyOverlayDom() {
    injectCinematicStyles();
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
        <button type="button" id="vbootOkBtn" style="display:none;position:relative;z-index:20;margin-top:24px;min-width:168px;padding:12px 40px;border-radius:9999px;border:1.5px solid rgba(125,211,252,0.85);background:linear-gradient(135deg,rgba(14,165,233,0.4),rgba(2,132,199,0.65));color:#ffffff;font-size:13px;font-weight:800;letter-spacing:0.28em;text-transform:uppercase;cursor:pointer;">OK</button>
      </div>
    `);

    document.getElementById('vbootOkBtn')?.addEventListener('click', () => {
      if (!verifyResult) return;
      const isValid = verifyResult === 'granted';
      verifyResult = null;
      const overlay = document.getElementById('qmapsVerifyOverlay');
      overlay?.classList.remove('is-visible');
      playSynthFallback('whoosh');
      speakOptimusLine(isValid ? 'Welcome back... to the Q-MAPS System.' : 'Your credential is not valid.');
      if (typeof window.onQmapsOverlayOkConfirmed === 'function') {
        window.onQmapsOverlayOkConfirmed(isValid);
      }
    });
  }

  window.startQmapsVerificationOverlay = function () {
    document.getElementById('qmapsBootOverlay')?.remove();
    ensureVerifyOverlayDom();
    verifyResult = null;
    const overlay = document.getElementById('qmapsVerifyOverlay');
    const statusEl = document.getElementById('vbootStatusText');
    const subEl = document.getElementById('vbootSubDetail');
    const okBtn = document.getElementById('vbootOkBtn');
    if (okBtn) okBtn.style.display = 'none';
    if (statusEl) { statusEl.textContent = 'VERIFYING YOUR CREDENTIAL...'; statusEl.style.color = '#e0f2fe'; }
    if (subEl) subEl.textContent = 'PLEASE WAIT WHILE SYSTEM CHECKS YOUR EMPLOYEE ID';
    overlay?.classList.add('is-visible');
    playSynthFallback('whoosh');
    speakOptimusLine('Verifying your credential...');
  };

  window.finishQmapsVerification = function (isValid) {
    ensureVerifyOverlayDom();
    verifyResult = isValid ? 'granted' : 'denied';
    const statusEl = document.getElementById('vbootStatusText');
    const subEl = document.getElementById('vbootSubDetail');
    const okBtn = document.getElementById('vbootOkBtn');
    if (statusEl) {
      statusEl.textContent = isValid ? 'CREDENTIAL VERIFIED • VALID' : 'YOUR CREDENTIAL IS NOT VALID.';
      statusEl.style.color = isValid ? '#a7f3d0' : '#fecaca';
    }
    if (subEl) subEl.textContent = isValid ? 'ACCESS GRANTED — CLICK OK TO ENTER PORTAL' : 'CLICK OK TO RETURN TO LOGIN SCREEN';
    if (okBtn) {
      okBtn.style.display = 'inline-block';
      setTimeout(() => okBtn.focus(), 60);
    }
    if (isValid) playSynthFallback('transform');
  };
})();
