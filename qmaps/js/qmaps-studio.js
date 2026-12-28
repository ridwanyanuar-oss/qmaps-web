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
    'js/sdv-download.js',
    'js/speed-monitor.js'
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

  function attachStudioExtraButtons() {
    // Hapus tombol lama jika masih ada
    document.getElementById('btnSdvDownloadStudio')?.remove();
    document.getElementById('btnSpeedMonitorStudio')?.remove();
    document.getElementById('qmsSdvFloatingDock')?.remove();

    const studioSection = document.querySelector(
      '#tab-qmaps-studio, #qmapsStudioSection, [id*="qms"][id*="Root"], [id*="studio" i]:not(#sidebarQmapsStudioItem)'
    ) || document.querySelector('#appShell main');

    if (!studioSection) return;

    const sdvBtnHtml = `
      <button
        id="btnSdvDownloadStudio"
        type="button"
        onclick="window.openSdvDownloadModal()"
        title="Jalankan SDV Download & Upload ke Q-MAPS"
        class="w-full px-3 py-2 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700 flex items-center gap-2.5 cursor-pointer transition">
        <span class="text-amber-500 text-sm leading-none">⚡</span>
        <span>SDV Download</span>
      </button>
    `;

    const speedBtnHtml = `
      <button
        id="btnSpeedMonitorStudio"
        type="button"
        onclick="window.openStudioSpeedView()"
        title="Ukur kecepatan Cloudflare (Worker, D1, R2) & GitHub"
        class="w-full px-3 py-2 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700 flex items-center gap-2.5 cursor-pointer transition">
        <span class="text-sky-600 text-sm leading-none">🚀</span>
        <span>Speed</span>
      </button>
    `;

    const insertAfterCloudflare = () => {
      const candidates = Array.from(studioSection.querySelectorAll('button, a, [role="button"], li'));
      const cfItem = candidates.find((el) => {
        const text = (el.textContent || '').trim().toLowerCase();
        return text === 'cloudflare' || (text.includes('cloudflare') && el.children.length <= 2);
      });
      if (!cfItem) return false;

      const targetNode = cfItem.tagName === 'LI' ? cfItem : (cfItem.closest('li') || cfItem);
      const markup = targetNode.tagName === 'LI'
        ? `<li class="list-none">${sdvBtnHtml}</li><li class="list-none">${speedBtnHtml}</li>`
        : `${sdvBtnHtml}${speedBtnHtml}`;
      targetNode.insertAdjacentHTML('afterend', markup);
      return true;
    };

    if (!insertAfterCloudflare()) {
      setTimeout(() => {
        if (!document.getElementById('btnSdvDownloadStudio') || !document.getElementById('btnSpeedMonitorStudio')) {
          insertAfterCloudflare();
        }
      }, 250);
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

      // Pasang tombol 'SDV Download' dan 'Speed' tepat di bawah menu Cloudflare
      setTimeout(attachStudioExtraButtons, 80);
    } catch (err) {
      console.error('[QMS LOADER ERROR]', err);
      showLoaderError(err?.message || String(err));
    }
  };
})();