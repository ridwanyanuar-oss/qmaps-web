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
    'js/qmaps-studio-cf.js',
    'js/sdv-download.js'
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

  function attachSdvDownloadButtonToStudio() {
    if (typeof window.mountSdvDownloadButton !== 'function') return;

    // 1. Cari section Studio Editor yang sedang aktif/terlihat
    const studioSection = document.querySelector(
      '#tab-qmaps-studio, #qmapsStudioSection, [id*="qms"][id*="Root"], [id*="studio" i]:not(#sidebarQmapsStudioItem)'
    );

    if (studioSection) {
      // Coba masukkan ke header/toolbar di bagian atas Studio
      const toolbar = studioSection.querySelector(
        '[id*="toolbar" i], [id*="header" i] .flex, header, .flex.items-center.justify-between > div:last-child'
      );
      if (toolbar) {
        window.mountSdvDownloadButton(toolbar);
        return;
      }
      window.mountSdvDownloadButton(studioSection);
      return;
    }

    // 2. Fallback: bar mengambang rapi di kanan bawah khusus di dalam #appShell main
    const mainEl = document.querySelector('#appShell main');
    if (!mainEl) return;

    let dock = document.getElementById('qmsSdvFloatingDock');
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'qmsSdvFloatingDock';
      dock.className = 'fixed bottom-12 right-4 z-[9000] flex items-center gap-2';
      document.body.appendChild(dock);
    }
    dock.classList.remove('hidden');
    window.mountSdvDownloadButton(dock);

    // Sembunyikan otomatis jika user berpindah dari Studio Editor
    if (!window.__QMS_SDV_HIDE_HOOKED__ && typeof window.hideAllWorkspaceSections === 'function') {
      window.__QMS_SDV_HIDE_HOOKED__ = true;
      const origHideAll = window.hideAllWorkspaceSections;
      window.hideAllWorkspaceSections = function () {
        document.getElementById('qmsSdvFloatingDock')?.classList.add('hidden');
        return origHideAll.apply(this, arguments);
      };
    }
  }

  window.openQmapsStudioModule = async function () {
    try {
      for (const src of FILES) await loadOne(src);
      document.getElementById('qmsLoaderErrBox')?.remove();
      if (typeof window.__qmsOpenStudioImpl !== 'function') {
        throw new Error('Fungsi __qmsOpenStudioImpl tidak ditemukan di qmaps-studio-core.js');
      }
      window.__qmsOpenStudioImpl();

      // Pasang tombol 'SDV Download' setelah tampilan Studio selesai dirender
      setTimeout(attachSdvDownloadButtonToStudio, 80);
    } catch (err) {
      console.error('[QMS LOADER ERROR]', err);
      showLoaderError(err?.message || String(err));
    }
  };
})();