// =========================================================================
// QMAPS MASTER STUDIO — MODULAR LOADER
// File: qmaps/js/qmaps-studio.js
// Memuat: core, github, dan cloudflare (termasuk worker.js Editor & Deploy)
// =========================================================================
(function () {
  window.__QMAPS_STUDIO_LOADED__ = true;
  const VER = '202612240300';
  const FILES = [
    `js/qmaps-studio-core.js?v=202612231917${VER}`,
    `js/qmaps-studio-github.js?v=202612231917${VER}`,
    `js/qmaps-studio-cf.js?v=202612231917${VER}`
  ];

  async function ensureStudioModules() {
    if (window.__QMS_CORE_READY__ && window.__QMS_GH_READY__ && window.__QMS_CF_READY__) return true;
    for (const src of FILES) {
      if (typeof window.loadExternalScriptOnce === 'function') {
        await window.loadExternalScriptOnce(src);
      } else {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = src;
          s.onload = resolve;
          s.onerror = reject;
          document.head.appendChild(s);
        });
      }
    }
    return true;
  }

  window.openQmapsStudioModule = async function () {
    await ensureStudioModules();
    if (typeof window.__qmsOpenStudioImpl === 'function') {
      window.__qmsOpenStudioImpl();
    }
  };
})();