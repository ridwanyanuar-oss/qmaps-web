// =========================================================================
// QMAPS MODULE: SDV DOWNLOAD ACTION (STUDIO EDITOR ONLY)
// File: qmaps/js/qmaps-studio-action-sdv-download.js
// =========================================================================
(function () {
  window.__QMAPS_SDV_DOWNLOAD_LOADED__ = true;

  window.runSdvDownload = function () {
    if (typeof showToast === 'function') {
      showToast('Running SDV Download on your laptop...', 'info');
    }
    window.location.href = 'qmaps-smdv://run';
  };

  window.openSdvDownloadModal = window.runSdvDownload;

  window.getSdvDownloadButtonHtml = function () {
    return `
      <button
        id="btnSdvDownloadStudio"
        type="button"
        onclick="window.confirmSdvDownloadAction ? window.confirmSdvDownloadAction() : window.runSdvDownload()"
        title="Run SDV Download"
        class="w-full px-3 py-2 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700 flex items-center gap-2.5 cursor-pointer transition">
        <span class="text-amber-500 text-sm leading-none">⚡</span>
        <span>SDV Download</span>
      </button>
    `;
  };

  window.mountSdvDownloadButton = function (containerElOrId) {
    const container = typeof containerElOrId === 'string'
      ? document.getElementById(containerElOrId)
      : containerElOrId;
    if (!container || container.querySelector('#btnSdvDownloadStudio')) return;
    container.insertAdjacentHTML('beforeend', window.getSdvDownloadButtonHtml());
  };
})();