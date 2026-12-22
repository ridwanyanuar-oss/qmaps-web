// =========================================================================
// QMAPS MODULE: FACE AUTH STYLES (SEPARATED FROM face-auth.js)
// =========================================================================
(function () {
  if (window.__QMAPS_FACE_AUTH_STYLES_LOADED__) return;
  window.__QMAPS_FACE_AUTH_STYLES_LOADED__ = true;

  window.injectBiometricScannerStyles = function (bodyHoloLoopMs = 5000) {
    if (document.getElementById('qmapsBiometricHudStyles')) return;
    const style = document.createElement('style');
    style.id = 'qmapsBiometricHudStyles';
    style.textContent = `
      @keyframes qmapsLaserSweep {
        0%   { top: 4%; opacity: 0.25; }
        12%  { opacity: 1; }
        50%  { top: 94%; opacity: 1; }
        88%  { opacity: 1; }
        100% { top: 4%; opacity: 0.25; }
      }
      @keyframes qmapsReactorPulse {
        0%, 100% {
          box-shadow:
            0 0 0 2px rgba(226, 232, 240, 0.7),
            0 0 26px rgba(56, 189, 248, 0.45),
            0 0 60px rgba(14, 165, 233, 0.25),
            inset 0 0 32px rgba(56, 189, 248, 0.35);
        }
        50% {
          box-shadow:
            0 0 0 3px rgba(248, 250, 252, 0.95),
            0 0 48px rgba(56, 189, 248, 0.9),
            0 0 90px rgba(14, 165, 233, 0.5),
            inset 0 0 48px rgba(125, 211, 252, 0.6);
        }
      }
      @keyframes qmapsSpinCW  { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      @keyframes qmapsSpinCCW { 0% { transform: rotate(360deg); } 100% { transform: rotate(0deg); } }
      @keyframes qmapsCueLeft {
        0%, 100% { transform: translate(-50%, -50%) translateX(8px); opacity: 0.75; }
        50%      { transform: translate(-50%, -50%) translateX(-14px); opacity: 1; }
      }
      @keyframes qmapsCueRight {
        0%, 100% { transform: translate(-50%, -50%) translateX(-8px); opacity: 0.75; }
        50%      { transform: translate(-50%, -50%) translateX(14px); opacity: 1; }
      }
      @keyframes qmapsCueVertical {
        0%, 100% { transform: translate(-50%, -50%) scale(0.92); opacity: 0.78; }
        50%      { transform: translate(-50%, -50%) scale(1.16); opacity: 1; }
      }
      @keyframes qmapsGeoPing {
        0%   { transform: translate(-50%, -50%) scale(0.6); opacity: 0.95; }
        100% { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }
      }
      @keyframes qmapsHeartBeat {
        0%   { transform: scale(1.0); }
        14%  { transform: scale(1.16); }
        28%  { transform: scale(1.02); }
        42%  { transform: scale(1.10); }
        68%  { transform: scale(1.0); }
        100% { transform: scale(1.0); }
      }
      @keyframes qmapsHeartGlow {
        0%, 100% { opacity: 0.32; transform: scale(0.9); }
        18%      { opacity: 0.98; transform: scale(1.22); }
        44%      { opacity: 0.75; transform: scale(1.08); }
      }
      @keyframes qmapsHoloRevealOnce {
        0% {
          opacity: 0;
          filter: blur(18px) drop-shadow(0 0 28px rgba(56, 189, 248, 0.95)) contrast(1.12) brightness(0.45);
          transform: scale(0.94) translateZ(0);
        }
        100% {
          opacity: 0.96;
          filter: blur(0px) drop-shadow(0 0 18px rgba(56, 189, 248, 0.78)) contrast(1.18) brightness(1.12);
          transform: scale(1.0) translateZ(0);
        }
      }
      @keyframes qmapsHoloSteadyGlow {
        0%, 100% {
          opacity: 0.94;
          filter: blur(0px) drop-shadow(0 0 16px rgba(56, 189, 248, 0.70)) contrast(1.18) brightness(1.08);
          transform: scale(1.0) translateZ(0);
        }
        50% {
          opacity: 0.99;
          filter: blur(0px) drop-shadow(0 0 24px rgba(56, 189, 248, 0.90)) contrast(1.22) brightness(1.15);
          transform: scale(1.015) translateZ(0);
        }
      }
      @keyframes qmapsHoloBaseGlow {
        0%, 100% { opacity: 0.35; transform: translateX(-50%) scaleX(0.86); }
        50%      { opacity: 0.92; transform: translateX(-50%) scaleX(1.04); }
      }

      .qmaps-scanner-row {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        gap: 6px;
      }
      .qmaps-vitals-heart-panel {
        position: relative;
        z-index: 9;
        padding: 4px 6px 8px;
        margin-top: 6px;
        background: transparent;
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 16px;
        pointer-events: none;
        flex-shrink: 0;
        opacity: 0;
        visibility: hidden;
        transform: translateY(6px) scale(0.96);
        transition: opacity 0.28s ease, transform 0.28s ease, visibility 0.28s ease;
      }
      .qmaps-vitals-heart-panel.is-visible {
        opacity: 1;
        visibility: visible;
        transform: translateY(0) scale(1);
      }
      .qmaps-stats-left-col {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: center;
        gap: 3.5px;
        min-width: 138px;
        text-align: right;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }
      .qmaps-stat-line {
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.06em;
        color: #e0f2fe;
        line-height: 1.25;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
        white-space: nowrap;
      }
      .qmaps-stat-line .stat-lbl { color: #7dd3fc; font-size: 8.5px; margin-right: 4px; }
      .qmaps-heart-center-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }
      .qmaps-heart-stage {
        position: relative;
        width: 150px;
        height: 150px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .qmaps-heart-glow {
        position: absolute;
        inset: 10px;
        border-radius: 9999px;
        background: radial-gradient(circle, rgba(244, 63, 94, 0.52) 0%, rgba(244, 63, 94, 0) 72%);
        pointer-events: none;
        animation: qmapsHeartGlow var(--beat-dur, 0.83s) ease-in-out infinite;
      }
      .qmaps-heart-img {
        position: relative;
        z-index: 2;
        width: 100%;
        height: 100%;
        object-fit: contain;
        filter: drop-shadow(0 0 18px rgba(244, 63, 94, 0.78));
        transform-origin: center center;
        animation: qmapsHeartBeat var(--beat-dur, 0.83s) ease-in-out infinite;
      }
      #faEcgCanvas { width: 185px; height: 36px; margin-top: 2px; display: block; }
      .qmaps-bpm-readout {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 26px;
        font-weight: 900;
        line-height: 1.05;
        color: #ff6b81;
        text-shadow: 0 0 14px rgba(244, 63, 94, 0.9), 0 2px 6px rgba(0, 0, 0, 0.95);
        text-align: right;
      }
      .qmaps-bpm-unit {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.14em;
        color: #fecdd3;
        margin-left: 3px;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
      }
      .qmaps-heart-status-badges {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 3px;
        margin: 2px 0;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 8.5px;
        font-weight: 900;
        letter-spacing: 0.08em;
      }
      .qmaps-status-pill {
        padding: 2px 8px;
        border-radius: 9999px;
        background: rgba(2, 6, 23, 0.72);
        border: 1px solid rgba(52, 211, 153, 0.75);
        color: #6ee7b7;
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
      }
      .qmaps-status-pill.is-warn { border-color: rgba(251, 191, 36, 0.85); color: #fde68a; }
      .qmaps-status-pill.is-err  { border-color: rgba(251, 113, 133, 0.9); color: #fda4af; }
      .qmaps-vital-val.is-warn { color: #fde68a; }
      .qmaps-vital-val.is-err  { color: #fda4af; }
      .qmaps-vital-val.is-ok   { color: #6ee7b7; }
      .qmaps-vital-val.is-info { color: #bae6fd; }

      .qmaps-body-holo-col {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 128px;
        height: 218px;
        flex-shrink: 0;
        overflow: visible;
      }
      .qmaps-body-holo-scale {
        position: relative;
        z-index: 2;
        width: 100%;
        height: 100%;
        transform-origin: center bottom;
        transition: transform 0.6s ease;
        will-change: transform;
      }
      .qmaps-body-holo-img {
        position: relative;
        height: 100%;
        width: 100%;
        object-fit: contain;
        mix-blend-mode: screen;
        opacity: 0;
        filter: blur(18px);
        pointer-events: none;
        will-change: opacity, filter, transform;
      }
      .qmaps-body-holo-col.is-active .qmaps-body-holo-img {
        animation:
          qmapsHoloRevealOnce 0.85s ease-out forwards,
          qmapsHoloSteadyGlow 4.5s ease-in-out 0.85s infinite;
      }
      .qmaps-holo-base-ring {
        position: absolute;
        left: 50%;
        bottom: 2px;
        width: 86px;
        height: 18px;
        border-radius: 9999px;
        border: 2px solid rgba(125, 211, 252, 0.85);
        background: radial-gradient(ellipse at center, rgba(56, 189, 248, 0.45) 0%, rgba(14, 165, 233, 0.10) 60%, transparent 100%);
        box-shadow: 0 0 18px rgba(56, 189, 248, 0.78), inset 0 0 12px rgba(125, 211, 252, 0.58);
        transform: translateX(-50%);
        opacity: 0;
        z-index: 1;
        pointer-events: none;
        transition: opacity 0.45s ease;
      }
      .qmaps-body-holo-col.is-active .qmaps-holo-base-ring {
        animation: qmapsHoloBaseGlow ${bodyHoloLoopMs}ms ease-in-out infinite;
      }

      .qmaps-tele-side {
        position: fixed;
        top: 52%;
        transform: translateY(-50%);
        z-index: 9;
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-width: 175px;
        pointer-events: none;
      }
      .qmaps-tele-side-left  { left: 14px; align-items: flex-start; }
      .qmaps-tele-side-right { right: 14px; align-items: flex-end; }

      .qmaps-geo-bg-layer {
        position: fixed;
        inset: 0;
        display: flex;
        width: 100vw;
        height: 100vh;
        z-index: 1;
        overflow: hidden;
        background: #020817;
      }
      .qmaps-geo-half { position: relative; width: 50vw; height: 100vh; overflow: hidden; }
      .qmaps-geo-half-left {
        background:
          radial-gradient(circle at 20% 25%, rgba(255,255,255,0.55) 0 1px, transparent 1.5px),
          radial-gradient(circle at 75% 18%, rgba(255,255,255,0.45) 0 1px, transparent 1.5px),
          radial-gradient(circle at 82% 72%, rgba(255,255,255,0.5) 0 1px, transparent 1.5px),
          radial-gradient(circle at 18% 80%, rgba(255,255,255,0.4) 0 1px, transparent 1.5px),
          radial-gradient(circle at 42% 50%, #0b2447 0%, #020817 65%, #00030a 100%);
        border-right: 1px solid rgba(56, 189, 248, 0.35);
      }
      .qmaps-geo-half-right { background: #020817; }
      .qmaps-geo-half-map,
      .qmaps-geo-half-map canvas,
      .qmaps-geo-half-right .leaflet-container { width: 100% !important; height: 100% !important; display: block; }
      .qmaps-geo-half-right .leaflet-container { background: #020817; }
      .qmaps-geo-half-right .leaflet-tile-pane {
        filter: invert(100%) hue-rotate(190deg) brightness(0.84) contrast(1.08) saturate(0.72);
      }
      .qmaps-geo-vignette {
        position: fixed;
        inset: 0;
        z-index: 2;
        pointer-events: none;
        background:
          radial-gradient(circle at 50% 44%, rgba(2, 6, 23, 0.62) 0%, rgba(2, 6, 23, 0.28) 38%, rgba(1, 3, 8, 0.56) 100%),
          linear-gradient(180deg, rgba(2, 6, 23, 0.72) 0%, rgba(2, 6, 23, 0.14) 22%, rgba(2, 6, 23, 0.18) 76%, rgba(2, 6, 23, 0.85) 100%);
      }
      .qmaps-geo-hud-tag {
        position: fixed;
        bottom: 10px;
        z-index: 9;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 5px 11px;
        border-radius: 10px;
        background: rgba(2, 6, 23, 0.78);
        border: 1px solid rgba(56, 189, 248, 0.45);
        backdrop-filter: blur(8px);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.1em;
        color: #e0f2fe;
        box-shadow: 0 0 18px rgba(14, 165, 233, 0.25);
        pointer-events: none;
      }
      .qmaps-geo-hud-tag-left  { left: 16px; }
      .qmaps-geo-hud-tag-right { right: 16px; }
      .qmaps-geo-badge {
        font-size: 8.5px;
        padding: 1px 6px;
        border-radius: 9999px;
        background: rgba(16, 185, 129, 0.22);
        border: 1px solid rgba(52, 211, 153, 0.75);
        color: #6ee7b7;
      }
      .qmaps-geo-badge.is-spinning {
        background: rgba(56, 189, 248, 0.22);
        border-color: rgba(125, 211, 252, 0.85);
        color: #bae6fd;
      }
      .qmaps-geo-crosshair {
        position: absolute;
        left: 50%; top: 50%;
        width: 12px; height: 12px;
        border-radius: 9999px;
        transform: translate(-50%, -50%);
        background: #38bdf8;
        border: 2px solid #ffffff;
        box-shadow: 0 0 14px #38bdf8;
        pointer-events: none;
        z-index: 430;
      }
      .qmaps-geo-ping {
        position: absolute;
        left: 50%; top: 50%;
        width: 24px; height: 24px;
        border-radius: 9999px;
        border: 2px solid #34d399;
        pointer-events: none;
        z-index: 425;
        animation: qmapsGeoPing 1.6s ease-out infinite;
      }

      #faFullScreenDataCanvas { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 4; }
      .qmaps-terminal-log {
        position: fixed;
        left: 16px; top: 80px;
        z-index: 9;
        width: min(280px, 38vw);
        pointer-events: none;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9px;
        line-height: 1.45;
        color: #7dd3fc;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
        background: linear-gradient(90deg, rgba(2, 6, 23, 0.65) 0%, rgba(2, 6, 23, 0) 100%);
        padding: 5px 10px;
        border-left: 2px solid rgba(56, 189, 248, 0.75);
      }
      .qmaps-terminal-log .log-ok   { color: #6ee7b7; }
      .qmaps-terminal-log .log-warn { color: #fde68a; }
      .qmaps-terminal-log .log-err  { color: #fda4af; }
      .qmaps-session-watermark {
        position: fixed;
        right: 16px; top: 80px;
        z-index: 9;
        pointer-events: none;
        text-align: right;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 8.5px;
        line-height: 1.45;
        letter-spacing: 0.1em;
        color: rgba(186, 230, 253, 0.72);
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
      }

      .qmaps-face-modal-card {
        position: relative;
        z-index: 6;
        width: 100vw; max-width: 100vw;
        height: 100vh; max-height: 100vh;
        display: flex;
        flex-direction: column;
        background: transparent;
      }
      .qmaps-chrome-header {
        position: relative;
        z-index: 10;
        background: linear-gradient(90deg, rgba(9, 14, 23, 0.86) 0%, rgba(30, 41, 59, 0.72) 22%, rgba(12, 44, 77, 0.78) 50%, rgba(30, 41, 59, 0.72) 78%, rgba(9, 14, 23, 0.86) 100%);
        border-bottom: 1.5px solid rgba(186, 230, 253, 0.45);
        box-shadow: inset 0 -1px 0 rgba(56, 189, 248, 0.45), 0 4px 18px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(8px);
      }
      .qmaps-face-modal-body {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-start;
        gap: 6px;
        padding: 8px 16px 40px;
        position: relative;
        z-index: 8;
        overflow-y: auto;
        overflow-x: hidden;
      }
      .qmaps-hud-circle {
        position: relative;
        width: min(70vw, 48vh);
        height: min(70vw, 48vh);
        border-radius: 9999px;
        overflow: hidden;
        background: #010409;
        flex-shrink: 0;
        border: 3px solid rgba(226, 232, 240, 0.85);
      }
      .qmaps-hud-circle-enroll { width: min(66vw, 44vh); height: min(66vw, 44vh); }
      .qmaps-zoom-stage { position: absolute; inset: 0; width: 100%; height: 100%; transform-origin: center center; will-change: transform; }
      .qmaps-hud-ring-active { animation: qmapsReactorPulse 1.7s ease-in-out infinite; }
      .qmaps-video-xray   { filter: grayscale(100%) contrast(1.85) brightness(0.62) sepia(24%) hue-rotate(165deg) saturate(2.1); transition: filter 0.35s ease; }
      .qmaps-video-normal { filter: grayscale(18%) contrast(1.1) brightness(1.0); transition: filter 0.35s ease; }
      #faOverlayCanvas { mix-blend-mode: screen; }
      .qmaps-scan-grid {
        background-image:
          linear-gradient(rgba(125, 211, 252, 0.11) 1px, transparent 1px),
          linear-gradient(90deg, rgba(125, 211, 252, 0.11) 1px, transparent 1px);
        background-size: 18px 18px;
      }
      .qmaps-scanlines {
        background: repeating-linear-gradient(to bottom, rgba(255,255,255,0) 0px, rgba(255,255,255,0) 2px, rgba(56,189,248,0.08) 3px);
      }
      .qmaps-laser-beam {
        position: absolute; left: 0; right: 0; height: 4px;
        background: linear-gradient(90deg, transparent 0%, #0ea5e9 15%, #ffffff 50%, #0ea5e9 85%, transparent 100%);
        box-shadow: 0 0 22px 5px rgba(56, 189, 248, 0.95), 0 -18px 34px rgba(14, 165, 233, 0.45);
        animation: qmapsLaserSweep 1.85s ease-in-out infinite;
        z-index: 26; pointer-events: none;
      }
      .qmaps-reactor-ring-1 { pointer-events: none; position: absolute; inset: 4px; border-radius: 9999px; border: 2px dashed rgba(226, 232, 240, 0.78); animation: qmapsSpinCW 12s linear infinite; z-index: 22; }
      .qmaps-reactor-ring-2 { pointer-events: none; position: absolute; inset: 14px; border-radius: 9999px; border: 3px solid transparent; border-top-color: rgba(56, 189, 248, 0.9); border-bottom-color: rgba(186, 230, 253, 0.85); animation: qmapsSpinCCW 5.5s linear infinite; z-index: 22; }
      .qmaps-reactor-ring-3 { pointer-events: none; position: absolute; inset: 24px; border-radius: 9999px; border: 1px dotted rgba(125, 211, 252, 0.65); animation: qmapsSpinCW 8s linear infinite; z-index: 22; }
      .qmaps-direction-cue {
        position: absolute; left: 50%; top: 50%;
        transform: translate(-50%, -50%);
        z-index: 30; pointer-events: none;
        display: none; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
        text-shadow: 0 0 18px rgba(56, 189, 248, 0.95), 0 0 36px rgba(14, 165, 233, 0.8);
      }
      .qmaps-direction-cue.is-visible { display: flex; }
      .qmaps-direction-cue .cue-arrow { font-size: clamp(44px, 7vw, 66px); line-height: 1; font-weight: 900; color: #f0f9ff; filter: drop-shadow(0 0 14px rgba(56, 189, 248, 0.95)); }
      .qmaps-direction-cue .cue-text {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px; font-weight: 900; letter-spacing: 0.16em;
        color: #e0f2fe; background: rgba(2, 6, 23, 0.72);
        border: 1px solid rgba(56, 189, 248, 0.75);
        padding: 3px 10px; border-radius: 9999px;
      }
      .qmaps-direction-cue.cue-left   { left: 20%; animation: qmapsCueLeft 0.9s ease-in-out infinite; }
      .qmaps-direction-cue.cue-right  { left: 80%; animation: qmapsCueRight 0.9s ease-in-out infinite; }
      .qmaps-direction-cue.cue-mouth  { top: 76%;  animation: qmapsCueVertical 0.95s ease-in-out infinite; }
      .qmaps-direction-cue.cue-center { top: 42%;  animation: qmapsCueVertical 0.95s ease-in-out infinite; }

      .qmaps-liveness-banner {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: clamp(12px, 1.5vw, 17px);
        font-weight: 900; letter-spacing: 0.12em;
        padding: 4px 18px; border-radius: 9999px;
        background: rgba(14, 165, 233, 0.28);
        border: 2px solid rgba(56, 189, 248, 0.92);
        color: #f0f9ff;
        box-shadow: 0 0 22px rgba(56, 189, 248, 0.5);
        text-shadow: 0 0 12px rgba(56, 189, 248, 0.75);
        text-align: center; backdrop-filter: blur(6px);
        min-height: 28px; flex-shrink: 0;
      }
      .qmaps-liveness-banner.is-ok   { background: rgba(16, 185, 129, 0.28); border-color: rgba(52, 211, 153, 0.95); color: #a7f3d0; }
      .qmaps-liveness-banner.is-fail { background: rgba(225, 29, 72, 0.3);   border-color: rgba(251, 113, 133, 0.95); color: #fecdd3; }
      .qmaps-camera-status {
        margin-top: 2px; text-align: center;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: clamp(12px, 1.35vw, 15px);
        font-weight: 800; letter-spacing: 0.08em;
        color: #bae6fd; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.95);
        flex-shrink: 0;
      }
      .qmaps-tele-chip {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 9px; font-weight: 800; letter-spacing: 0.07em;
        padding: 3px 8px; border-radius: 4px;
        background: linear-gradient(180deg, rgba(15, 23, 42, 0.88), rgba(2, 6, 23, 0.92));
        border: 1px solid rgba(148, 163, 184, 0.45);
        color: #94a3b8; transition: all 0.22s ease;
        backdrop-filter: blur(4px); white-space: nowrap;
      }
      .qmaps-tele-chip.is-locked { color: #f0f9ff; background: linear-gradient(180deg, rgba(14, 165, 233, 0.48), rgba(2, 132, 199, 0.42)); border-color: rgba(125, 211, 252, 0.95); box-shadow: 0 0 12px rgba(56, 189, 248, 0.55); }
      .qmaps-tele-chip.is-ok     { color: #ecfdf5; background: linear-gradient(180deg, rgba(16, 185, 129, 0.48), rgba(5, 150, 105, 0.42)); border-color: rgba(52, 211, 153, 0.95); box-shadow: 0 0 14px rgba(16, 185, 129, 0.55); }
      .qmaps-tele-chip.is-warn   { color: #fef3c7; background: rgba(180, 83, 9, 0.45); border-color: rgba(251, 191, 36, 0.9); }
      .qmaps-tele-chip.is-fail   { color: #fff1f2; background: rgba(225, 29, 72, 0.44); border-color: rgba(251, 113, 133, 0.95); }

      @media (max-width: 768px) {
        .qmaps-hud-circle { width: min(74vw, 40vh); height: min(74vw, 40vh); }
        .qmaps-vitals-heart-panel { gap: 8px; }
        .qmaps-stats-left-col { min-width: 102px; gap: 2px; }
        .qmaps-stat-line { font-size: 8px; }
        .qmaps-bpm-readout { font-size: 20px; }
        .qmaps-heart-stage { width: 96px; height: 96px; }
        #faEcgCanvas { width: 120px; height: 28px; }
        .qmaps-body-holo-col { width: 82px; height: 150px; }
        .qmaps-holo-base-ring { width: 58px; height: 13px; }
        .qmaps-tele-side, .qmaps-terminal-log, .qmaps-session-watermark { display: none; }
        .qmaps-geo-hud-tag { font-size: 8.5px; padding: 4px 8px; bottom: 8px; }
        .qmaps-geo-hud-tag-left { left: 8px; }
        .qmaps-geo-hud-tag-right { right: 8px; }
      }

      /* Penyesuaian otomatis saat browser TIDAK fullscreen */
      @media (max-height: 780px) and (min-width: 769px) {
        .qmaps-face-modal-body { gap: 4px; padding: 4px 16px 36px; }
        .qmaps-liveness-banner { font-size: 13px; padding: 3px 16px; min-height: 24px; }
        .qmaps-hud-circle { width: min(60vw, 39vh); height: min(60vw, 39vh); }
        .qmaps-camera-status { font-size: 12px; margin-top: 0; }
        .qmaps-vitals-heart-panel { margin-top: 2px; padding: 0 6px 4px; gap: 14px; }
        .qmaps-stats-left-col { gap: 1.5px; }
        .qmaps-bpm-readout { font-size: 21px; }
        .qmaps-stat-line { font-size: 8.5px; line-height: 1.15; }
        .qmaps-status-pill { padding: 1px 6px; font-size: 7.5px; }
        .qmaps-heart-stage { width: 118px; height: 118px; }
        #faEcgCanvas { width: 165px; height: 28px; }
        .qmaps-body-holo-col { width: 108px; height: 176px; }
      }
    `;
    document.head.appendChild(style);
  };
})();
