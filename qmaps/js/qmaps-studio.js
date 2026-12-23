// =========================================================================
// QMAPS MASTER STUDIO — MODULAR LOADER
// File: qmaps/js/qmaps-studio.js
// =========================================================================
(function () {
  window.__QMAPS_STUDIO_LOADED__ = true;
  const FILES = [
    'js/qmaps-studio-core.js',
    'js/qmaps-studio-data.js',
    'js/qmaps-studio-ux.js',
    'js/qmaps-studio-github.js',
    'js/qmaps-studio-cf.js'
  ];

  function loadOne(src) {
    if (typeof window.loadExternalScriptOnce === 'function') {
      return window.loadExternalScriptOnce(src);
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Gagal memuat: ${src}`));
      document.head.appendChild(s);
    });
  }

  function showLoaderError(msg) {
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;
    let box = document.getElementById('qmsLoaderErrBox');
    if (!box) { box = document.createElement('div'); box.id = 'qmsLoaderErrBox'; mainEl.appendChild(box); }
    box.className = 'm-4 p-4 rounded border border-rose-300 bg-rose-50 text-rose-800 text-xs font-mono space-y-1';
    box.innerHTML = `<div class="font-bold text-sm">✕ Gagal membuka Q-MAPS Master Studio</div><div>${msg}</div>`;
  }

  window.openQmapsStudioModule = async function () {
    try {
      for (const src of FILES) await loadOne(src);
      document.getElementById('qmsLoaderErrBox')?.remove();
      if (typeof window.__qmsOpenStudioImpl !== 'function') {
        throw new Error('Fungsi __qmsOpenStudioImpl tidak ditemukan di qmaps-studio-core.js');
      }
      window.__qmsOpenStudioImpl();
    } catch (err) {
      console.error('[QMS LOADER ERROR]', err);
      showLoaderError(err?.message || String(err));
    }
  };
})();
