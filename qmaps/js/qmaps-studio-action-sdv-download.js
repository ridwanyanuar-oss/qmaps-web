// =========================================================================
// QMAPS MODULE: SDV DOWNLOAD ACTION (STUDIO EDITOR ONLY + CUT-OFF INFO)
// File: qmaps/js/qmaps-studio-action-sdv-download.js
// =========================================================================
(function () {
  window.__QMAPS_SDV_DOWNLOAD_LOADED__ = true;

  const normDt = v => {
    const s = String(v || '').trim(); if (!s) return '';
    let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}` : s.slice(0, 10);
  };
  const fmtDt = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || '—'); };
  const maxIsoFromRows = (rows, ks) => {
    let best = '';
    for (const r of (rows || [])) {
      for (const k of ks) { const d = normDt(r?.[k]); if (d && d > best) { best = d; break; } }
    }
    return best;
  };

  async function fetchSdvCutoffs() {
    const out = { sales_detail:'', cm_ec:'', dep_stock_status:'' };
    const Q = window.QMS || {}, cf = Q.getCfCfg?.() || {};
    if (Q.cfFetch && cf.accountId && cf.dbId && cf.token) {
      try {
        const sql = `SELECT 'sales_detail' AS tbl, MAX(sales_date) AS dt FROM sales_detail UNION ALL SELECT 'cm_ec', MAX(sales_date) FROM cm_ec UNION ALL SELECT 'dep_stock_status', MAX(NULLIF(date,'')) FROM dep_stock_status;`;
        const j = await Q.cfFetch(`/accounts/${encodeURIComponent(cf.accountId)}/d1/database/${encodeURIComponent(cf.dbId)}/query`, 'POST', { sql });
        for (const r of (j?.result?.[0]?.results || [])) if (r?.tbl && r.tbl in out) out[r.tbl] = normDt(r.dt);
        if (out.sales_detail || out.cm_ec || out.dep_stock_status) return out;
      } catch (_) {}
    }
    const ts = Date.now();
    const jobs = [
      ['sales_detail', `/api/sales-detail?limit=100000&_t=${ts}`, ['Sales Date','sales_date']],
      ['cm_ec', `/api/cm_ec?limit=100000&_t=${ts}`, ['Sales Date','sales_date']],
      ['dep_stock_status', `/api/dep_stock_status?limit=5000&_t=${ts}`, ['Date','date','updated_at']]
    ];
    await Promise.allSettled(jobs.map(async ([k, url, ks]) => {
      const r = await fetch(url, { cache:'no-store' }); if (!r.ok) return;
      const j = await r.json(); out[k] = maxIsoFromRows(j?.rows || j?.data || (Array.isArray(j) ? j : []), ks);
    }));
    return out;
  }

  window.runSdvDownload = () => {
    window.showToast?.('Running SDV Download on your laptop...', 'info');
    window.location.href = 'qmaps-smdv://run';
  };
  window.openSdvDownloadModal = window.runSdvDownload;
  window.closeSdvConfirmModal = () => document.getElementById('qmsSdvConfirmModal')?.remove();
  window.executeSdvDownloadConfirmed = () => { window.closeSdvConfirmModal(); window.runSdvDownload(); };

  window.confirmSdvDownloadAction = () => {
    window.closeSdvConfirmModal();
    const w = document.createElement('div'); w.id = 'qmsSdvConfirmModal';
    w.className = 'fixed inset-0 z-[200] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4';
    w.onclick = e => { if (e.target === w) window.closeSdvConfirmModal(); };
    const row = (lbl, id) => `<div class="flex items-center justify-between px-2.5 py-1 border-b border-slate-200 last:border-b-0"><span class="font-semibold text-slate-600">${lbl}</span><span id="${id}" class="font-bold text-[#1E3A5F]">Memuat...</span></div>`;
    w.innerHTML = `<div class="w-full max-w-sm bg-white border border-slate-300 rounded-lg shadow-2xl overflow-hidden text-slate-800">
      <div class="px-4 py-2.5 bg-[#1E3A5F] text-white flex items-center justify-between"><span class="text-[11px] font-extrabold">Execution Confirmation</span><button type="button" onclick="window.closeSdvConfirmModal()" class="text-white/80 hover:text-white text-sm font-bold cursor-pointer">✕</button></div>
      <div class="p-4 space-y-2.5 text-[11px]">
        <div><div class="font-bold text-slate-900">Run SDV Download?</div><p class="text-slate-600 mt-0.5">Modul <b>SDV Download &amp; Upload</b> akan dijalankan. Cek tanggal cut-off data terakhir di bawah sebelum klik <b>Execute</b>:</p></div>
        <div class="bg-[#F8FAFC] border border-slate-300 rounded overflow-hidden text-[10.5px]">
          <div class="px-2.5 py-1 bg-[#E9EEF4] border-b border-slate-300 font-extrabold text-[#1E3A5F]">Cut-off Data Terbaru (D1)</div>
          ${row('sales_detail', 'qmsSdvCoSales')}
          ${row('cm_ec', 'qmsSdvCoCmEc')}
          ${row('dep_stock_status', 'qmsSdvCoDss')}
        </div>
      </div>
      <div class="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2"><button type="button" onclick="window.closeSdvConfirmModal()" class="px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded text-[10.5px] font-bold cursor-pointer">Cancel</button><button type="button" onclick="window.executeSdvDownloadConfirmed()" class="px-3.5 py-1 bg-[#1E3A5F] hover:bg-[#2B547E] text-white rounded text-[10.5px] font-bold cursor-pointer">Execute</button></div>
    </div>`;
    document.body.appendChild(w);
    fetchSdvCutoffs().then(d => {
      const set = (id, v) => { const el = document.getElementById(id); if (el) { el.textContent = v ? fmtDt(v) : 'Kosong / —'; el.className = `font-bold ${v ? 'text-emerald-700' : 'text-slate-400'}`; } };
      set('qmsSdvCoSales', d.sales_detail); set('qmsSdvCoCmEc', d.cm_ec); set('qmsSdvCoDss', d.dep_stock_status);
    });
  };

  window.getSdvDownloadButtonHtml = () => `<button id="btnSdvDownloadStudio" type="button" onclick="window.confirmSdvDownloadAction()" title="Run SDV Download" class="w-full px-3 py-2 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700 flex items-center gap-2.5 cursor-pointer transition"><span class="text-amber-500 text-sm leading-none">⚡</span><span>SDV Download</span></button>`;
  window.mountSdvDownloadButton = containerElOrId => {
    const c = typeof containerElOrId === 'string' ? document.getElementById(containerElOrId) : containerElOrId;
    if (c && !c.querySelector('#btnSdvDownloadStudio')) c.insertAdjacentHTML('beforeend', window.getSdvDownloadButtonHtml());
  };
})();