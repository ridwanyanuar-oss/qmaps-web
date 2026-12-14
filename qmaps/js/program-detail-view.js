// =========================================================================
// QMAPS MODULE: PROGRAM DETAIL VIEW (#tab-salesdetail)
// =========================================================================
(function () {
  window.__QMAPS_PROGRAM_VIEW_LOADED__ = true;

  function loadScriptFallback(src) {
    if (typeof window.loadExternalScriptOnce === 'function') {
      return window.loadExternalScriptOnce(src);
    }
    return new Promise((resolve) => {
      const cleanSrc = src.split('?')[0];
      if (document.querySelector(`script[src^="${cleanSrc}"]`)) {
        resolve(true);
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  function injectProgramDetailSection() {
    if (document.getElementById('tab-salesdetail')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    if (!mainEl) return;

    const sec = document.createElement('section');
    sec.id = 'tab-salesdetail';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📊 Salesman Program Detail View</span>
        <div class="flex items-center gap-1.5">
          <button type="button" id="sdInquiryBtn" onclick="if(typeof runSalesDetailInquiry==='function') runSalesDetailInquiry(false)"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="sdInquiryLabel">Inquiry</span>
          </button>
          <button type="button" onclick="if(typeof exportSalesDetailCsv==='function') exportSalesDetailCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" id="sdPdfDownloadBtn" onclick="if(typeof exportSalesDetailPdfZip==='function') exportSalesDetailPdfZip()"
            class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs flex items-center gap-1">
            <span>Pdf</span>
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">AMO</label><select id="sdFilterAmo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">REGION</label><select id="sdFilterRegion" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label><input type="text" id="sdFilterCustId" onkeyup="if(event.key==='Enter' && typeof runSalesDetailInquiry==='function') runSalesDetailInquiry(false)" placeholder="CUSTOMER..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">PROGRAM</label><select id="sdFilterProgram" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="sdFilterDateFrom" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">WH</label><select id="sdFilterWh" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">SALESMAN</label><input type="text" id="sdFilterSalesMan" onkeyup="if(event.key==='Enter' && typeof runSalesDetailInquiry==='function') runSalesDetailInquiry(false)" placeholder="NIK / Nama Salesman..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label><input type="text" id="sdFilterCustName" onkeyup="if(event.key==='Enter' && typeof runSalesDetailInquiry==='function') runSalesDetailInquiry(false)" placeholder="COMPANY..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">LOYALTY</label><select id="sdFilterReward" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="sdFilterDateTo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-semibold text-slate-800" /></div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Salesman Program Detail</span>
          <span id="sdShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 5,000 rows. Click "Add Inquiry" if total count is more than 5,000 rows.</span>
          <button type="button" id="sdAddInquiryBtn" disabled onclick="if(typeof runSalesDetailInquiry==='function') runSalesDetailInquiry(true)" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">Additional Inquiry (+5,000)</button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="sdLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Program Detail...</span>
          <div class="w-56 space-y-1 text-center">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="sdLoadingRowCounter" class="text-slate-700">0 / 5.000 rows</span>
              <span id="sdLoadingPercentText" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="sdLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div>
            </div>
          </div>
        </div>
        <div id="sdScrollContainer" onscroll="if(typeof renderSalesDetailTable==='function') renderSalesDetailTable()" class="w-full h-full overflow-x-scroll overflow-y-scroll">
          <table id="salesDetailTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="salesDetailTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="salesDetailTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td class="py-10 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  window.mountProgramDetailView = async function () {
    injectProgramDetailSection();

    // Sembunyikan semua tab lain & tampilkan #tab-salesdetail secara eksplisit
    ['utama', 'profile'].forEach(t => {
      document.getElementById(`tab-${t}`)?.classList.add('hidden');
    });
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesreport', 'tab-depstock', 'tab-distdetail', 'tab-org-chart', 'tab-org-table'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('hidden');
        el.classList.remove('flex');
      }
    });

    const sec = document.getElementById('tab-salesdetail');
    if (sec) {
      sec.classList.remove('hidden');
      sec.classList.add('flex');
    }

    if (!window.__QMAPS_ERP_REPORTS_LOADED__) {
      await loadScriptFallback('js/erp-reports.js?v=202612141628');
    }

    if (typeof window.openSalesDetailView === 'function') {
      window.openSalesDetailView();
    } else if (typeof showToast === 'function') {
      showToast('Modul js/erp-reports.js belum ditemukan di server.', 'error');
    }
  };
})();
