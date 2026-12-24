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
    // Hapus tombol lama di header atau floating dock jika masih ada
    document.getElementById('btnSdvDownloadStudio')?.remove();
    document.getElementById('qmsSdvFloatingDock')?.remove();

    const studioSection = document.querySelector(
      '#tab-qmaps-studio, #qmapsStudioSection, [id*="qms"][id*="Root"], [id*="studio" i]:not(#sidebarQmapsStudioItem)'
    ) || document.querySelector('#appShell main');

    if (!studioSection) return;

    // Cari tombol/item menu samping yang bertuliskan "Cloudflare"
    const candidates = Array.from(studioSection.querySelectorAll('button, a, [role="button"], li'));
    const cfItem = candidates.find((el) => {
      const text = (el.textContent || '').trim().toLowerCase();
      return text === 'cloudflare' || (text.includes('cloudflare') && el.children.length <= 2);
    });

    const btnHtml = `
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

    if (cfItem) {
      // Samakan kelas tampilan dengan item menu Cloudflare jika tersedia
      const targetNode = cfItem.tagName === 'LI' ? cfItem : (cfItem.closest('li') || cfItem);
      if (targetNode.tagName === 'LI') {
        targetNode.insertAdjacentHTML('afterend', `<li class="list-none">${btnHtml}</li>`);
      } else {
        targetNode.insertAdjacentHTML('afterend', btnHtml);
      }
      return;
    }

    // Fallback jika teks "Cloudflare" belum selesai dirender
    setTimeout(() => {
      if (!document.getElementById('btnSdvDownloadStudio')) {
        const retryCandidates = Array.from(studioSection.querySelectorAll('button, a, [role="button"], li'));
        const retryCf = retryCandidates.find((el) => (el.textContent || '').trim().toLowerCase().includes('cloudflare'));
        if (retryCf) {
          const targetNode = retryCf.tagName === 'LI' ? retryCf : (retryCf.closest('li') || retryCf);
          targetNode.insertAdjacentHTML('afterend', targetNode.tagName === 'LI' ? `<li class="list-none">${btnHtml}</li>` : btnHtml);
        }
      }
    }, 250);
  }

  window.openQmapsStudioModule = async function () {
    try {
      for (const src of FILES) await loadOne(src);
      document.getElementById('qmsLoaderErrBox')?.remove();
      if (typeof window.__qmsOpenStudioImpl !== 'function') {
        throw new Error('Fungsi __qmsOpenStudioImpl tidak ditemukan di qmaps-studio-core.js');
      }
      window.__qmsOpenStudioImpl();

      // Pasang tombol 'SDV Download' tepat di bawah menu Cloudflare
      setTimeout(attachSdvDownloadButtonToStudio, 80);
    } catch (err) {
      console.error('[QMS LOADER ERROR]', err);
      showLoaderError(err?.message || String(err));
    }
  };
})();