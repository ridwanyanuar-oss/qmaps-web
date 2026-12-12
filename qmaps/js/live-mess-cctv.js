// =========================================================================
// QMAPS MODULE: CONTROL MONITORING -> LIVE MESS CCTV & VIEWER
// =========================================================================
(function () {
  window.__QMAPS_CCTV_MODULE_LOADED__ = true;

  const CCTV_STYLES = `
    #cctvScannerOverlay {
      position: absolute;
      inset: 0;
      z-index: 30;
      background: radial-gradient(circle at 50% 48%, #22060c 0%, #0d0205 62%, #030001 100%);
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      transition: opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.65s ease;
    }
    #cctvScannerOverlay.is-active { display: flex; opacity: 1; visibility: visible; }
    #cctvScannerOverlay.is-fading { opacity: 0; visibility: hidden; pointer-events: none; }
    #cctvScannerOverlay::before {
      content: "";
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(to right, rgba(244, 63, 94, 0.08) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(244, 63, 94, 0.08) 1px, transparent 1px);
      background-size: 36px 36px;
      mask-image: radial-gradient(circle at 50% 50%, black 40%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 50% 50%, black 40%, transparent 85%);
      pointer-events: none;
    }
    .ir-scan-beam {
      position: absolute;
      left: 0;
      right: 0;
      height: 3px;
      background: linear-gradient(90deg, transparent 0%, #ef4444 18%, #fecdd3 50%, #ef4444 82%, transparent 100%);
      box-shadow: 0 0 18px 4px rgba(239, 68, 68, 0.9), 0 0 42px 12px rgba(220, 38, 38, 0.45);
      z-index: 8;
      pointer-events: none;
      animation: irBeamSweep 2.4s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite alternate;
    }
    .ir-scan-beam::after {
      content: "";
      position: absolute;
      left: 5%;
      right: 5%;
      top: -28px;
      height: 58px;
      background: radial-gradient(ellipse at center, rgba(239, 68, 68, 0.28) 0%, transparent 72%);
    }
    .ir-stage {
      position: relative;
      z-index: 6;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 28px;
      padding: 20px 36px;
    }
    .ir-aura-circle {
      position: absolute;
      width: 440px;
      height: 440px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(239, 68, 68, 0.25) 0%, rgba(185, 28, 28, 0.08) 45%, transparent 70%);
      animation: irPulseAura 1.8s ease-in-out infinite alternate;
      pointer-events: none;
    }
    .ir-logo {
      max-height: 62px;
      width: auto;
      object-fit: contain;
      filter: drop-shadow(0 0 16px rgba(248, 113, 113, 0.55));
    }
    .ir-claw-divider {
      position: relative;
      width: 28px;
      height: 115px;
      display: flex;
      align-items: center;
      justify-content: center;
      transform: rotate(25deg);
    }
    .ir-claw-divider span {
      position: absolute;
      border-radius: 9999px;
      background: linear-gradient(180deg, transparent, #ef4444 22%, #fff1f2 50%, #ef4444 78%, transparent);
      box-shadow: 0 0 12px #ef4444, 0 0 22px rgba(254, 205, 211, 0.85);
      clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%);
    }
    .ir-claw-divider span:nth-child(1) { left: 4px; width: 2px; height: 92px; }
    .ir-claw-divider span:nth-child(2) { width: 2.5px; height: 122px; }
    .ir-claw-divider span:nth-child(3) { right: 4px; width: 2px; height: 92px; }
    .ir-lens-ring {
      margin-top: 24px;
      position: relative;
      z-index: 6;
      width: 46px;
      height: 46px;
      border-radius: 50%;
      border: 1.5px solid rgba(248, 113, 113, 0.35);
      border-top-color: #ef4444;
      border-bottom-color: #fca5a5;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 0 18px rgba(239, 68, 68, 0.45);
      animation: irSpin 1.3s linear infinite;
    }
    .ir-lens-core {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #ef4444;
      box-shadow: 0 0 12px #ef4444, 0 0 24px #fecdd3;
      animation: irCoreBlink 0.9s ease-in-out infinite alternate;
    }
    .ir-status-title {
      margin-top: 16px;
      position: relative;
      z-index: 6;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.3em;
      text-transform: uppercase;
      color: #ffe4e6;
      text-shadow: 0 0 14px rgba(239, 68, 68, 0.85);
      animation: irTextPulse 1.1s ease-in-out infinite alternate;
    }
    .ir-status-sub {
      margin-top: 6px;
      position: relative;
      z-index: 6;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: #fda4af;
    }
    .ir-bracket {
      position: absolute;
      width: 24px;
      height: 24px;
      border-color: rgba(248, 113, 113, 0.75);
      border-style: solid;
      z-index: 7;
      pointer-events: none;
    }
    .ir-bracket.tl { top: 18px; left: 18px; border-width: 2px 0 0 2px; }
    .ir-bracket.tr { top: 18px; right: 18px; border-width: 2px 2px 0 0; }
    .ir-bracket.bl { bottom: 18px; left: 18px; border-width: 0 0 2px 2px; }
    .ir-bracket.br { bottom: 18px; right: 18px; border-width: 0 2px 2px 0; }
    @keyframes irBeamSweep { 0% { top: 6%; } 100% { top: 94%; } }
    @keyframes irPulseAura { from { transform: scale(0.92); opacity: 0.65; } to { transform: scale(1.08); opacity: 1; } }
    @keyframes irCoreBlink { from { transform: scale(0.8); opacity: 0.75; } to { transform: scale(1.2); opacity: 1; } }
    @keyframes irTextPulse { from { opacity: 0.72; } to { opacity: 1; } }
    @keyframes irSpin { to { transform: rotate(360deg); } }
  `;

  window.QMAPS_CCTV_LOCATIONS = [
    // WH Banjarmasin
    { wh: 'Banjarmasin', label: 'Mess Asam-Asam (In Door)', lat: -3.9182, lng: 115.0725, loc: 'Asam-Asam, Tanah Laut' },
    { wh: 'Banjarmasin', label: 'Mess Asam-Asam (Out Door)', lat: -3.9188, lng: 115.0732, loc: 'Asam-Asam, Tanah Laut' },
    { wh: 'Banjarmasin', label: 'Mess Kapuas (In Door)', lat: -3.0085, lng: 114.3876, loc: 'Kuala Kapuas, Kalteng' },
    { wh: 'Banjarmasin', label: 'Mess Kapuas (Out Door)', lat: -3.0091, lng: 114.3883, loc: 'Kuala Kapuas, Kalteng' },
    { wh: 'Banjarmasin', label: 'Mess Karang Anyar (In Door)', lat: -3.4425, lng: 114.8124, loc: 'Karang Anyar, Banjarbaru' },
    { wh: 'Banjarmasin', label: 'Mess Karang Anyar (Out Door)', lat: -3.4431, lng: 114.8130, loc: 'Karang Anyar, Banjarbaru' },
    { wh: 'Banjarmasin', label: 'Mess Pelaihari (In Door)', lat: -3.8021, lng: 114.7642, loc: 'Pelaihari, Tanah Laut' },
    { wh: 'Banjarmasin', label: 'Mess Pelaihari (Out Door)', lat: -3.8027, lng: 114.7649, loc: 'Pelaihari, Tanah Laut' },
    // WH Batulicin
    { wh: 'Batulicin', label: 'Cantung 2', lat: -3.0645, lng: 116.0124, loc: 'Cantung, Kotabaru' },
    { wh: 'Batulicin', label: 'Cantung', lat: -3.0652, lng: 116.0131, loc: 'Cantung, Kotabaru' },
    { wh: 'Batulicin', label: 'Kotabaru 2', lat: -3.2375, lng: 116.2248, loc: 'Pulau Laut, Kotabaru' },
    { wh: 'Batulicin', label: 'Kotabaru', lat: -3.2382, lng: 116.2255, loc: 'Pulau Laut, Kotabaru' },
    { wh: 'Batulicin', label: 'Lontar', lat: -3.9812, lng: 116.0485, loc: 'Lontar, Pulau Laut Barat' },
    { wh: 'Batulicin', label: 'Lontar 2', lat: -3.9819, lng: 116.0492, loc: 'Lontar, Pulau Laut Barat' },
    { wh: 'Batulicin', label: 'Sungai Danau 2', lat: -3.7764, lng: 115.3942, loc: 'Sungai Danau, Satui' },
    { wh: 'Batulicin', label: 'Sungai Danau', lat: -3.7771, lng: 115.3949, loc: 'Sungai Danau, Satui' },
    // WH Hulu Sungai
    { wh: 'Hulu Sungai', label: 'IP Camera Outdoor PTZ With Cloud Sim', lat: -2.4185, lng: 115.2492, loc: 'Area Hulu Sungai' },
    { wh: 'Hulu Sungai', label: 'Mess Ampah 1', lat: -1.8024, lng: 115.1542, loc: 'Ampah, Barito Timur' },
    { wh: 'Hulu Sungai', label: 'Mess Ampah 2', lat: -1.8031, lng: 115.1549, loc: 'Ampah, Barito Timur' },
    { wh: 'Hulu Sungai', label: 'Mess Amuntai', lat: -2.4172, lng: 115.2485, loc: 'Amuntai, HSU' },
    { wh: 'Hulu Sungai', label: 'Mess Amuntai 2', lat: -2.4179, lng: 115.2491, loc: 'Amuntai, HSU' },
    { wh: 'Hulu Sungai', label: 'Mess Bontok 1', lat: -1.7215, lng: 114.8432, loc: 'Buntok, Barito Selatan' },
    { wh: 'Hulu Sungai', label: 'Mess Bontok 2', lat: -1.7222, lng: 114.8439, loc: 'Buntok, Barito Selatan' },
    { wh: 'Hulu Sungai', label: 'Mess Muara Teweh 1', lat: -0.9542, lng: 114.8965, loc: 'Muara Teweh, Barito Utara' },
    { wh: 'Hulu Sungai', label: 'Mess Muara Teweh 2', lat: -0.9549, lng: 114.8972, loc: 'Muara Teweh, Barito Utara' },
    { wh: 'Hulu Sungai', label: 'Mess Rantau', lat: -2.9365, lng: 115.1432, loc: 'Rantau, Tapin' },
    { wh: 'Hulu Sungai', label: 'Mess Tanjung 2', lat: -2.1642, lng: 115.3821, loc: 'Tanjung, Tabalong' },
    { wh: 'Hulu Sungai', label: 'Mess Tanjung 1', lat: -2.1635, lng: 115.3814, loc: 'Tanjung, Tabalong' }
  ];

  function injectCctvViewerDom() {
    if (!document.getElementById('cctvInfraredScannerStyles')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'cctvInfraredScannerStyles';
      styleEl.textContent = CCTV_STYLES;
      document.head.appendChild(styleEl);
    }

    if (document.getElementById('tab-mymenu-viewer')) return;
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    const sec = document.createElement('section');
    sec.id = 'tab-mymenu-viewer';
    sec.className = 'hidden flex-1 flex-col min-h-0 h-full overflow-hidden p-2 gap-1.5';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1 flex items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-xs font-extrabold text-[#2B547E] truncate" id="myMenuViewerTitle">📄 Document Viewer</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="closeCctvViewerModule(); switchTab('utama')"
            class="px-2.5 py-0.5 bg-slate-600 hover:bg-slate-700 text-white text-[10px] font-bold rounded-xs transition cursor-pointer">
            ✕ Tutup Viewer
          </button>
        </div>
      </div>

      <div class="flex-1 min-h-[520px] h-[calc(100vh-118px)] w-full bg-slate-950 border border-slate-300 rounded-xs overflow-hidden relative shadow-xs">
        <div id="cctvScannerOverlay" aria-hidden="true">
          <span class="ir-bracket tl"></span>
          <span class="ir-bracket tr"></span>
          <span class="ir-bracket bl"></span>
          <span class="ir-bracket br"></span>
          <div class="ir-scan-beam"></div>

          <div class="ir-stage">
            <div class="ir-aura-circle"></div>
            <img src="qmapsportal.png" alt="Q-MAPS" class="ir-logo" />
            <div class="ir-claw-divider">
              <span></span><span></span><span></span>
            </div>
            <img src="logo-ktng.png" alt="KT&G TSPM" class="ir-logo" />
          </div>

          <div class="ir-lens-ring">
            <div class="ir-lens-core"></div>
          </div>
          <div class="ir-status-title">WAITING FOR CONNECTION...</div>
          <div class="ir-status-sub">INFRARED OPTICS &amp; X-RAY STREAM INITIALIZING</div>
        </div>

        <iframe id="myMenuViewerFrame" src="about:blank" scrolling="yes"
          allow="autoplay; fullscreen; camera; microphone; encrypted-media; clipboard-read; clipboard-write"
          class="w-full h-full border-0 block overflow-hidden" allowfullscreen></iframe>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  let cctvXrayFailSafeTimer = null;

  function stopCctvXrayScannerAudio() {
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (_) {}
  }

  function playRetroRobotVoice() {
    stopCctvXrayScannerAudio();
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;
        const beep = ctx.createOscillator();
        const gain = ctx.createGain();
        beep.type = 'square';
        beep.frequency.setValueAtTime(880, now);
        beep.frequency.setValueAtTime(1120, now + 0.08);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.18);
        beep.connect(gain);
        gain.connect(ctx.destination);
        beep.start(now);
        beep.stop(now + 0.19);
      }
    } catch (_) {}

    try {
      if (!('speechSynthesis' in window)) return;
      const speakNow = () => {
        const utter = new SpeechSynthesisUtterance('Waiting... for... connection.');
        utter.lang = 'en-US';
        utter.pitch = 0.55;
        utter.rate = 0.82;
        utter.volume = 1.0;
        const voices = window.speechSynthesis.getVoices();
        const roboticVoice =
          voices.find(v => /david|mark|alex|daniel|fred|google uk english male|microsoft/i.test(v.name) && /en/i.test(v.lang)) ||
          voices.find(v => /en/i.test(v.lang));
        if (roboticVoice) utter.voice = roboticVoice;
        window.speechSynthesis.speak(utter);
      };
      if (window.speechSynthesis.getVoices().length === 0) {
        window.speechSynthesis.onvoiceschanged = () => {
          window.speechSynthesis.onvoiceschanged = null;
          speakNow();
        };
      } else {
        setTimeout(speakNow, 180);
      }
    } catch (_) {}
  }

  function showCctvScannerOverlay(frameEl) {
    const scannerEl = document.getElementById('cctvScannerOverlay');
    if (!scannerEl) return;
    if (cctvXrayFailSafeTimer) clearTimeout(cctvXrayFailSafeTimer);
    stopCctvXrayScannerAudio();

    if (frameEl) {
      frameEl.style.opacity = '0';
      frameEl.style.visibility = 'hidden';
      frameEl.style.transition = 'opacity 0.55s ease';
    }
    scannerEl.classList.remove('is-fading');
    scannerEl.classList.add('is-active');
    playRetroRobotVoice();

    cctvXrayFailSafeTimer = setTimeout(() => {
      stopCctvXrayScannerAudio();
      cctvXrayFailSafeTimer = null;
      if (frameEl) {
        frameEl.style.visibility = 'visible';
        frameEl.style.opacity = '1';
      }
      scannerEl.classList.add('is-fading');
      setTimeout(() => scannerEl.classList.remove('is-active', 'is-fading'), 680);
    }, 5500);
  }

  function hideCctvScannerOverlayImmediately() {
    stopCctvXrayScannerAudio();
    if (cctvXrayFailSafeTimer) {
      clearTimeout(cctvXrayFailSafeTimer);
      cctvXrayFailSafeTimer = null;
    }
    document.getElementById('cctvScannerOverlay')?.classList.remove('is-active', 'is-fading');
    const frameEl = document.getElementById('myMenuViewerFrame');
    if (frameEl) {
      frameEl.style.visibility = 'visible';
      frameEl.style.opacity = '1';
    }
  }

  function toEmbeddableUrl(rawUrl) {
    if (!rawUrl) return '';
    if (rawUrl.includes('sharepoint.com') && !rawUrl.includes('action=embedview')) {
      return rawUrl + (rawUrl.includes('?') ? '&action=embedview&wdAllowInteractivity=True' : '?action=embedview&wdAllowInteractivity=True');
    }
    return rawUrl;
  }

  window.closeCctvViewerModule = function () {
    hideCctvScannerOverlayImmediately();
    const viewerSection = document.getElementById('tab-mymenu-viewer');
    if (viewerSection) {
      viewerSection.classList.add('hidden');
      viewerSection.classList.remove('flex');
    }
    const frame = document.getElementById('myMenuViewerFrame');
    if (frame && frame.src && frame.src !== 'about:blank') {
      frame.src = 'about:blank';
    }
  };

  window.openMyMenuItem = function (name, rawUrl) {
    injectCctvViewerDom();

    const viewerSection = document.getElementById('tab-mymenu-viewer');
    const frame = document.getElementById('myMenuViewerFrame');
    const titleEl = document.getElementById('myMenuViewerTitle');
    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    const mainEl = document.querySelector('#appShell main');

    ['tab-database', 'tab-salesdetail', 'tab-salesreport', 'tab-org-chart', 'tab-org-table'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'profile'].forEach(t => {
      document.getElementById(`tab-${t}`)?.classList.add('hidden');
    });

    if (mainEl) {
      mainEl.classList.remove('overflow-y-auto');
      mainEl.classList.add('overflow-hidden');
    }
    if (viewerSection) {
      viewerSection.classList.remove('hidden');
      viewerSection.classList.add('flex');
    }

    const isCctv = String(name || '').toLowerCase().includes('cctv');
    if (titleEl) titleEl.textContent = isCctv ? `📹 ${name}` : `📄 ${name}`;
    if (breadcrumb) {
      breadcrumb.textContent = isCctv
        ? `[RMUM20106A] Control Monitoring > ${name}`
        : `[RMUM20105A] My Menu > ${name}`;
    }

    if (frame) {
      frame.onload = null;
      if (isCctv) showCctvScannerOverlay(frame);
      else hideCctvScannerOverlayImmediately();
      frame.src = toEmbeddableUrl(rawUrl);
    }
  };

  window.openWarehouseCctvSession = function (forcedWh = '') {
    const u = (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
    const pos = String(u.position || '').toUpperCase().trim();
    const isAreaMgr = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos);

    let whSession = String(forcedWh || (!isAreaMgr ? u.wh : '') || '').trim();
    if (/banjarmasin/i.test(whSession)) whSession = 'Banjarmasin';
    else if (/batulicin/i.test(whSession)) whSession = 'Batulicin';
    else if (/hulu\s*sungai/i.test(whSession)) whSession = 'Hulu Sungai';
    else if (!isAreaMgr) whSession = 'Banjarmasin';

    const queryParams = new URLSearchParams();
    if (whSession) queryParams.set('wh', whSession);
    queryParams.set('scope', isAreaMgr ? 'ALL' : 'LOCKED');

    const targetUrl = `https://cctv.ktng.asia/playback?${queryParams.toString()}`;
    const titleLabel = whSession ? `Live Mess CCTV • Sesi WH ${whSession}` : 'Live Mess CCTV • All Warehouse';
    window.openMyMenuItem(titleLabel, targetUrl);
  };

  window.openCctvFromMap = function (whName) {
    if (window.gojekMap) window.gojekMap.closePopup();
    const cctvLeaf = document.querySelector('[data-sidebar-leaf="cctv-bardi"]');
    if (cctvLeaf && typeof selectSidebarLeaf === 'function') {
      selectSidebarLeaf(cctvLeaf);
    }
    window.openWarehouseCctvSession(whName);
  };

  // Render Pin Kamera CCTV pada Peta Leaflet (jika layer CCTV tersedia)
  window.renderCctvPointsOnMap = function (targetLayer) {
    const layer = targetLayer || window.cctvMarkersLayer;
    if (!window.gojekMap || !layer) return;
    layer.clearLayers();

    const pos = String((state.currentUser && state.currentUser.position) || '').toUpperCase().trim();
    const userWh = String((state.currentUser && state.currentUser.wh) || '').toUpperCase().trim();
    const z = window.gojekMap.getZoom();
    const zScale = z >= 16 ? 1 : (z >= 13 ? 0.75 : 0.5);

    const visibleCams = window.QMAPS_CCTV_LOCATIONS.filter(cam => {
      if (['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(pos)) return true;
      if (!userWh) return true;
      return userWh.includes(cam.wh.toUpperCase());
    });

    visibleCams.forEach(cam => {
      const cctvPinHtml = `
        <div style="width:28px;height:28px;border-radius:999px;background:radial-gradient(circle at 35% 35%, #0284c7 0%, #0f172a 100%);border:2px solid #38bdf8;box-shadow:0 2px 8px rgba(2,132,199,0.75);display:flex;align-items:center;justify-content:center;color:#ffffff;cursor:pointer;transform:scale(${zScale});" title="${cam.label}">
          📹
        </div>
      `;
      const cctvIcon = L.divIcon({
        html: cctvPinHtml,
        className: 'gojek-vehicle-wrapper',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      const safeWh = cam.wh.replace(/'/g, "\\'");
      L.marker([cam.lat, cam.lng], { icon: cctvIcon, zIndexOffset: 850 })
        .bindPopup(`
          <div style="font-family:system-ui,sans-serif;min-width:190px;">
            <span style="background:#0284c7;color:#fff;font-size:9px;font-weight:800;padding:2px 7px;border-radius:999px;">📹 CCTV MESS • ${cam.wh.toUpperCase()}</span>
            <div style="font-size:12px;font-weight:800;color:#0f172a;margin-top:4px;">${cam.label}</div>
            <div style="font-size:10px;color:#475569;margin-top:2px;">📍 ${cam.loc}</div>
            <button type="button" onclick="openCctvFromMap('${safeWh}')"
              style="margin-top:8px;width:100%;padding:5px 8px;border-radius:7px;background:#0284c7;color:#fff;border:none;font-size:10px;font-weight:800;cursor:pointer;">
              ▶ Buka Live CCTV
            </button>
          </div>
        `)
        .addTo(layer);
    });
  };
})();
