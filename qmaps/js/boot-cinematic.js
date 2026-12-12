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
      transition: opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.65s ease;
    }
    #qmapsBootOverlay.boot-fade-out, #qmapsVerifyOverlay.is-exiting {
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
    #qmapsVerifyOverlay { display: none; opacity: 0; visibility: hidden; pointer-events: none; }
    #qmapsVerifyOverlay.is-visible { display: flex !important; opacity: 1 !important; visibility: visible !important; pointer-events: all !important; }
    .boot-stage, .vboot-stage { display: flex; align-items: center; justify-content: center; gap: 34px; position: relative; padding: 28px 48px; }
    .boot-real-logo, .vboot-logo { max-height: 74px; width: auto; object-fit: contain; position: relative; z-index: 6; filter: drop-shadow(0 6px 20px rgba(56, 189, 248, 0.28)); }
    .vboot-claw-group { position: relative; width: 36px; height: 145px; display: flex; align-items: center; justify-content: center; transform: rotate(25deg); z-index: 7; }
    .vboot-claw-blade { position: absolute; border-radius: 9999px; background: linear-gradient(180deg, transparent 0%, rgba(56, 189, 248, 0.85) 20%, #ffffff 50%, rgba(56, 189, 248, 0.85) 80%, transparent 100%); box-shadow: 0 0 14px #38bdf8, 0 0 24px rgba(224, 242, 254, 0.95); clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%); }
    .vboot-claw-blade.c-center { width: 3px; height: 155px; }
    .vboot-claw-blade.c-left   { left: 5px; width: 2px; height: 118px; }
    .vboot-claw-blade.c-right  { right: 5px; width: 2px; height: 118px; }
    .boot-hud-spinner-wrap, .vboot-spinner-wrap { margin-top: 32px; position: relative; z-index: 6; width: 42px; height: 42px; display: flex; align-items: center; justify-content: center; }
    .boot-hud-ring-outer, .vboot-ring-outer { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(56, 189, 248, 0.18); border-top-color: #38bdf8; border-right-color: #bae6fd; animation: qSpinHud 1.05s linear infinite; }
    .boot-hud-core, .vboot-core { width: 8px; height: 8px; border-radius: 50%; background: #e0f2fe; box-shadow: 0 0 12px #38bdf8, 0 0 20px #ffffff; }
    .boot-subtitle, .vboot-status-text { margin-top: 16px; position: relative; z-index: 6; font-size: 13px; font-weight: 800; letter-spacing: 0.25em; text-transform: uppercase; color: #e0f2fe; text-align: center; padding: 0 20px; }
    .boot-swipe-bar, .vboot-swipe-bar { margin-top: 12px; position: relative; z-index: 6; width: 200px; height: 2px; background: rgba(56, 189, 248, 0.16); border-radius: 9999px; overflow: hidden; }
    .boot-swipe-bar::after, .vboot-swipe-bar::after { content: ""; position: absolute; top: 0; left: -50%; width: 50%; height: 100%; background: linear-gradient(90deg, transparent, #38bdf8, #ffffff, #38bdf8, transparent); animation: qSwipeScan 1.3s linear infinite; }
    @keyframes qSpinHud { to { transform: rotate(360deg); } }
    @keyframes qSwipeScan { 0% { left: -55%; } 100% { left: 110%; } }
  `;

  function injectCinematicStyles() {
    if (document.getElementById('qmapsCinematicStyles')) return;
    const st = document.createElement('style');
    st.id = 'qmapsCinematicStyles';
    st.textContent = CINEMATIC_CSS;
    document.head.appendChild(st);
  }

  function speakOptimusLine(text) {
    try {
      if (!('speechSynthesis' in window)) return;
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
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  window.startQmapsInitialBootLoader = function () {
    injectCinematicStyles();
    if (!document.getElementById('qmapsBootOverlay')) {
      document.body.insertAdjacentHTML('beforeend', `
        <div id="qmapsBootOverlay" aria-hidden="true">
          <div class="boot-stage">
            <img src="qmapsportal.png" alt="Q-MAPS Portal" class="boot-real-logo" />
            <div class="vboot-claw-group">
              <div class="vboot-claw-blade c-left"></div>
              <div class="vboot-claw-blade c-center"></div>
              <div class="vboot-claw-blade c-right"></div>
            </div>
            <img src="logo-ktng.png" alt="KT&G TSPM" class="boot-real-logo" />
          </div>
          <div class="boot-hud-spinner-wrap"><div class="boot-hud-ring-outer"></div><div class="boot-hud-core"></div></div>
          <div class="boot-subtitle">WELCOME TO THE Q-MAPS SYSTEM</div>
          <div class="boot-swipe-bar"></div>
        </div>
      `);
    }
    speakOptimusLine('Welcome to the Q-MAPS System.');
    setTimeout(() => {
      const el = document.getElementById('qmapsBootOverlay');
      if (el) {
        el.classList.add('boot-fade-out');
        setTimeout(() => el.remove(), 650);
      }
    }, 2400);
  };

  let verifyResult = null;

  function ensureVerifyOverlayDom() {
    injectCinematicStyles();
    if (document.getElementById('qmapsVerifyOverlay')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="qmapsVerifyOverlay" aria-hidden="true">
        <div class="vboot-stage">
          <img src="qmapsportal.png" alt="Q-MAPS Portal" class="vboot-logo" />
          <div class="vboot-claw-group">
            <div class="vboot-claw-blade c-left"></div>
            <div class="vboot-claw-blade c-center"></div>
            <div class="vboot-claw-blade c-right"></div>
          </div>
          <img src="logo-ktng.png" alt="KT&G TSPM" class="vboot-logo" />
        </div>
        <div class="vboot-spinner-wrap"><div class="vboot-ring-outer"></div><div class="vboot-core"></div></div>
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
      speakOptimusLine(isValid ? 'Welcome back to the Q-MAPS System.' : 'Your credential is not valid.');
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
  };
})();
