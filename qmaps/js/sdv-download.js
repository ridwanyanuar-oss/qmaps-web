// =========================================================================
// QMAPS MODULE: SDV DOWNLOAD BUTTON & DATE PICKER MODAL (STUDIO EDITOR ONLY)
// File: qmaps/js/sdv-download.js
// =========================================================================
(function () {
  window.__QMAPS_SDV_DOWNLOAD_LOADED__ = true;

  function getTodayISO() {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d - tzOffset).toISOString().slice(0, 10);
  }

  function ensureSdvDownloadModal() {
    if (document.getElementById('sdvDownloadDateModal')) return;

    const modalHtml = `
      <div id="sdvDownloadDateModal" class="hidden fixed inset-0 z-[100000] bg-slate-950/60 backdrop-blur-xs items-center justify-center p-4 font-sans">
        <div class="w-full max-w-[340px] rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div class="px-4 py-3 bg-[#24415E] text-white flex items-center justify-between">
            <div class="flex items-center gap-1.5 font-extrabold text-xs">
              <span>⚡</span><span>SDV Download — Pilih Periode</span>
            </div>
            <button type="button" onclick="window.closeSdvDownloadModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-[10px] flex items-center justify-center cursor-pointer">✕</button>
          </div>
          <div class="p-4 space-y-3 text-xs">
            <p class="text-[11px] text-slate-500">
              Pilih tanggal awal dan tanggal akhir untuk mengisi <strong>Sales Date</strong> di G-NIS:
            </p>
            <div>
              <label for="sdvStartDateInput" class="block text-[11px] font-bold text-slate-700 mb-1">Start Date (Tanggal Awal)</label>
              <input id="sdvStartDateInput" type="date" class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] font-mono text-xs focus:outline-none focus:border-amber-500" />
            </div>
            <div>
              <label for="sdvEndDateInput" class="block text-[11px] font-bold text-slate-700 mb-1">End Date (Tanggal Akhir)</label>
              <input id="sdvEndDateInput" type="date" class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-[#FFFBEB] font-mono text-xs focus:outline-none focus:border-amber-500" />
            </div>
            <div class="pt-2 flex items-center justify-end gap-2">
              <button type="button" onclick="window.closeSdvDownloadModal()" class="px-3 py-1.5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer">Batal</button>
              <button type="button" onclick="window.confirmAndRunSdvDownload()" class="px-3.5 py-1.5 rounded bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold text-[11px] cursor-pointer">OK &amp; Jalankan</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  window.openSdvDownloadModal = function () {
    ensureSdvDownloadModal();
    const today = getTodayISO();
    const startEl = document.getElementById('sdvStartDateInput');
    const endEl = document.getElementById('sdvEndDateInput');
    if (startEl && !startEl.value) startEl.value = today;
    if (endEl && !endEl.value) endEl.value = today;

    const modal = document.getElementById('sdvDownloadDateModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeSdvDownloadModal = function () {
    const modal = document.getElementById('sdvDownloadDateModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.confirmAndRunSdvDownload = function () {
    const start = document.getElementById('sdvStartDateInput')?.value || '';
    const end = document.getElementById('sdvEndDateInput')?.value || '';

    if (!start || !end) {
      if (typeof showToast === 'function') showToast('Start Date dan End Date wajib diisi.', 'warning');
      else alert('Start Date dan End Date wajib diisi.');
      return;
    }
    if (start > end) {
      if (typeof showToast === 'function') showToast('Start Date tidak boleh lebih besar dari End Date.', 'warning');
      else alert('Start Date tidak boleh lebih besar dari End Date.');
      return;
    }

    window.closeSdvDownloadModal();

    if (typeof showToast === 'function') {
      showToast(`Menjalankan SDV Download (${start} s/d ${end}) di laptop Anda...`, 'info');
    }

    // Kirim tanggal ke Windows protocol handler -> run_smdv_full_cycle.bat -> SMDV_Automation.py
    window.location.href = `qmaps-smdv://run?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
  };

  // Helper untuk menampilkan tombol 'SDV Download' di dalam container Studio Editor
  window.getSdvDownloadButtonHtml = function () {
    return `
      <button
        id="btnSdvDownloadStudio"
        type="button"
        onclick="window.openSdvDownloadModal()"
        title="Jalankan SDV Download & Upload ke Q-MAPS"
        class="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-500 text-slate-950 font-extrabold text-[10px] inline-flex items-center gap-1 cursor-pointer transition shadow-xs">
        <span>⚡</span><span>SDV Download</span>
      </button>
    `;
  };

  window.mountSdvDownloadButton = function (containerElOrId) {
    const container = typeof containerElOrId === 'string'
      ? document.getElementById(containerElOrId)
      : containerElOrId;
    if (!container) return;
    if (container.querySelector('#btnSdvDownloadStudio')) return;
    container.insertAdjacentHTML('beforeend', window.getSdvDownloadButtonHtml());
  };
})();