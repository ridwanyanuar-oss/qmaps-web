// =========================================================================
// QMAPS MASTER STUDIO — MODULAR LOADER (ACTION LIST + SDV CONFIRM + SPEED)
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
    'js/qmaps-studio-speed-monitor.js'
  ];

  let __qmsSidebarObserver = null, __qmsActionNavBound = false;

  function loadOne(src) {
    if (typeof window.loadExternalScriptOnce === 'function') return window.loadExternalScriptOnce(src);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.onload = resolve;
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

  function findStudioLayout() {
    const sideNav = document.getElementById('asSideNav');
    const studioRoot = document.getElementById('tab-qmaps-studio');
    const sidebar = sideNav ? (sideNav.closest('aside') || sideNav.parentElement) : null;
    if (!sidebar || !sidebar.parentElement) return null;
    const contentPane = Array.from(sidebar.parentElement.children).find(
      (ch) => ch !== sidebar && ch.tagName !== 'SCRIPT' && ch.tagName !== 'HEADER'
    ) || (studioRoot ? studioRoot.querySelector('main') : null);
    return contentPane ? { sidebar, contentPane } : null;
  }

  function setActionBtnActive(active) {
    const b = document.getElementById('btnActionListStudio'); if (!b) return;
    b.className = active
      ? 'w-full px-3 py-2 rounded-lg text-left text-[12px] font-bold bg-amber-50 text-amber-700 flex items-center gap-2.5 cursor-pointer transition'
      : 'w-full px-3 py-2 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700 flex items-center gap-2.5 cursor-pointer transition';
  }

  function restoreStudioContentFromAction() {
    document.getElementById('qmsActionPane')?.remove();
    document.querySelectorAll('[data-qms-act-hidden]').forEach((ch) => {
      ch.style.display = ch.getAttribute('data-qms-act-prev-display') || '';
      ch.removeAttribute('data-qms-act-hidden');
      ch.removeAttribute('data-qms-act-prev-display');
    });
    setActionBtnActive(false);
  }

  function bindGlobalActionRestore() {
    if (__qmsActionNavBound) return;
    __qmsActionNavBound = true;
    document.addEventListener('click', (e) => {
      if (!document.getElementById('qmsActionPane')) return;
      const btn = e.target.closest('button, a');
      if (!btn || btn.id === 'btnActionListStudio' || btn.closest('#qmsActionPane') || btn.closest('#qmsSdvConfirmModal')) return;
      const layout = findStudioLayout();
      if (layout && layout.sidebar.contains(btn)) restoreStudioContentFromAction();
    }, true);
  }

  // Pop-up Konfirmasi SDV Download (Cancel / Execution)
  window.closeSdvConfirmModal = function () {
    document.getElementById('qmsSdvConfirmModal')?.remove();
  };

  window.executeSdvDownloadConfirmed = function () {
    window.closeSdvConfirmModal();
    if (typeof window.openSdvDownloadModal === 'function') {
      window.openSdvDownloadModal();
    } else {
      console.warn('[QMS Action] window.openSdvDownloadModal belum tersedia.');
    }
  };

  window.confirmSdvDownloadAction = function () {
    window.closeSdvConfirmModal();
    const wrap = document.createElement('div');
    wrap.id = 'qmsSdvConfirmModal';
    wrap.className = 'fixed inset-0 z-[200] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4';
    wrap.onclick = (e) => { if (e.target === wrap) window.closeSdvConfirmModal(); };
    wrap.innerHTML = `
      <div class="w-full max-w-sm bg-white border border-slate-300 rounded-lg shadow-2xl overflow-hidden text-slate-800">
        <div class="px-4 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between">
          <span class="text-[12px] font-extrabold flex items-center gap-2"><span>⚡</span><span>Konfirmasi Eksekusi</span></span>
          <button type="button" onclick="window.closeSdvConfirmModal()" class="text-white/80 hover:text-white text-sm font-bold cursor-pointer">✕</button>
        </div>
        <div class="p-4 space-y-1.5 text-[12px]">
          <div class="font-bold text-slate-900">Jalankan SDV Download?</div>
          <p class="text-[11px] text-slate-600 leading-relaxed">Proses ini akan membuka modul <b>SDV Download & Upload</b> ke Q-MAPS. Pilih <b>Execution</b> untuk melanjutkan atau <b>Cancel</b> untuk membatalkan.</p>
        </div>
        <div class="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" onclick="window.closeSdvConfirmModal()"
            class="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-md text-[11px] font-bold cursor-pointer">
            Cancel
          </button>
          <button type="button" onclick="window.executeSdvDownloadConfirmed()"
            class="px-3.5 py-1.5 bg-[#1E3A5F] hover:bg-[#2B547E] text-white rounded-md text-[11px] font-bold cursor-pointer shadow-xs">
            Execution
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
  };

  // Halaman Daftar Action di panel kanan Master Studio
  window.openStudioActionView = function () {
    const layout = findStudioLayout();
    if (!layout) return console.warn('[QMS Action] Panel kanan Master Studio tidak ditemukan.');
    const { contentPane } = layout;

    // Tutup panel Speed jika sedang terbuka
    document.getElementById('qmsSpeedPane')?.remove();
    const spdBtn = document.getElementById('btnSpeedMonitorStudio');
    if (spdBtn) {
      spdBtn.className = 'w-full px-3 py-2 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700 flex items-center gap-2.5 cursor-pointer transition';
    }

    restoreStudioContentFromAction();
    Array.from(contentPane.children).forEach((ch) => {
      ch.setAttribute('data-qms-act-prev-display', ch.style.display || '');
      ch.setAttribute('data-qms-act-hidden', '1');
      ch.style.display = 'none';
    });

    const pane = document.createElement('div');
    pane.id = 'qmsActionPane';
    pane.className = 'w-full h-full flex flex-col gap-3 p-3 overflow-y-auto bg-[#F8FAFC] text-slate-800 relative z-0';
    pane.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-3 py-1.5 flex items-center justify-between">
        <span class="text-[12px] font-extrabold text-[#1E3A5F]">⚡ Action — Daftar Eksekusi</span>
        <span class="text-[10px] font-semibold text-slate-500">1 Action tersedia</span>
      </div>
      <div class="bg-white border border-slate-300 rounded-xs overflow-hidden shadow-2xs">
        <table class="w-full border-collapse text-[11px]">
          <thead class="bg-[#D9E2EC] text-[#1E3A5F] font-bold border-b border-slate-300">
            <tr>
              <th class="px-3 py-1.5 text-left">Action</th>
              <th class="px-3 py-1.5 text-left">Keterangan</th>
              <th class="px-3 py-1.5 text-right w-32">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            <tr class="hover:bg-amber-50/50">
              <td class="px-3 py-2.5 font-bold text-slate-900 flex items-center gap-2">
                <span class="text-amber-500">⚡</span>
                <span>SDV Download</span>
              </td>
              <td class="px-3 py-2.5 text-slate-600">Jalankan proses SDV Download & Upload ke Q-MAPS</td>
              <td class="px-3 py-2.5 text-right">
                <button type="button" onclick="window.confirmSdvDownloadAction()"
                  class="px-3 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white text-[10.5px] font-bold rounded-xs cursor-pointer">
                  Run
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
    contentPane.appendChild(pane);
    setActionBtnActive(true);
    bindGlobalActionRestore();
    const bc = document.getElementById('gnisBreadcrumbTitle');
    if (bc) bc.textContent = '[MASTER STUDIO] System > Action';
  };

  function findStudioRoot() {
    return document.querySelector(
      '#tab-qmaps-studio, #qmapsStudioSection, [id*="qms"][id*="Root"], [id*="studio" i]:not(#sidebarQmapsStudioItem)'
    ) || document.querySelector('#appShell main');
  }

  function attachStudioExtraButtons() {
    document.getElementById('btnSdvDownloadStudio')?.remove();
    document.getElementById('qmsSdvFloatingDock')?.remove();
    const studioSection = findStudioRoot();
    if (!studioSection) return false;

    const hasAct = Boolean(document.getElementById('btnActionListStudio'));
    const hasSpd = Boolean(document.getElementById('btnSpeedMonitorStudio'));
    if (hasAct && hasSpd) return true;

    const candidates = Array.from(studioSection.querySelectorAll('button, a, [role="button"], li'));
    const cfItem = candidates.find((el) => {
      const text = (el.textContent || '').trim().toLowerCase();
      return text === 'cloudflare' || (text.includes('cloudflare') && el.children.length <= 2);
    });
    if (!cfItem) return false;

    const targetNode = cfItem.tagName === 'LI' ? cfItem : (cfItem.closest('li') || cfItem);
    const isLi = targetNode.tagName === 'LI';

    let markup = '';
    if (!hasAct) {
      const isActActive = Boolean(document.getElementById('qmsActionPane'));
      const actHtml = `
        <button id="btnActionListStudio" type="button" onclick="window.openStudioActionView()"
          title="Buka daftar Action (SDV Download, dll.)"
          class="w-full px-3 py-2 rounded-lg text-left text-[12px] ${isActActive ? 'font-bold bg-amber-50 text-amber-700' : 'font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700'} flex items-center gap-2.5 cursor-pointer transition">
          <span class="text-amber-500 text-sm leading-none">⚡</span>
          <span>Action</span>
        </button>`;
      markup += isLi ? `<li class="list-none">${actHtml}</li>` : actHtml;
    }
    if (!hasSpd) {
      const isSpdActive = Boolean(document.getElementById('qmsSpeedPane'));
      const spdHtml = `
        <button id="btnSpeedMonitorStudio" type="button" onclick="window.openStudioSpeedView()"
          title="Ukur kecepatan Cloudflare (Worker, D1, R2) & GitHub"
          class="w-full px-3 py-2 rounded-lg text-left text-[12px] ${isSpdActive ? 'font-bold bg-sky-50 text-sky-700' : 'font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700'} flex items-center gap-2.5 cursor-pointer transition">
          <span class="text-sky-600 text-sm leading-none">🚀</span>
          <span>Speed</span>
        </button>`;
      markup += isLi ? `<li class="list-none">${spdHtml}</li>` : spdHtml;
    }

    if (markup) targetNode.insertAdjacentHTML('afterend', markup);
    return true;
  }

  function startSidebarObserver() {
    if (__qmsSidebarObserver) __qmsSidebarObserver.disconnect();
    const root = findStudioRoot();
    if (!root) return;
    let scheduled = false;
    __qmsSidebarObserver = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; attachStudioExtraButtons(); });
    });
    __qmsSidebarObserver.observe(root, { childList: true, subtree: true });
  }

  window.openQmapsStudioModule = async function () {
    try {
      for (const src of FILES) await loadOne(src);
      document.getElementById('qmsLoaderErrBox')?.remove();
      if (typeof window.__qmsOpenStudioImpl !== 'function') {
        throw new Error('Fungsi __qmsOpenStudioImpl tidak ditemukan di qmaps-studio-core.js');
      }
      window.__qmsOpenStudioImpl();
      setTimeout(() => { attachStudioExtraButtons(); startSidebarObserver(); }, 80);
    } catch (err) {
      console.error('[QMS LOADER ERROR]', err);
      showLoaderError(err?.message || String(err));
    }
  };
})();