// =========================================================================
// QMAPS MODULE: REPORT MNT. -> CM EC REPORT (CLOUDFLARE D1 + R2 + UPLOAD)
// File: qmaps/js/cm-ec-report-view.js
// =========================================================================
(function () {
  window.__QMAPS_CM_EC_REPORT_LOADED__ = true;
  const CM_EC_API = '/api/cm_ec', CM_EC_SYNC_API = '/api/sync/cm_ec', CM_EC_ARCH_API = '/api/cm_ec/archives', CM_EC_ARCH_GET = '/api/cm_ec/archive/', ORG_API = '/api/org-structure';
  const UPLOAD_VALID_PWD = '20210005', BATCH_RENDER_SIZE = 40, FIXED_PAGE_SIZE = 100000, CHUNK_SIZE = 300;
  const ALLOWED_WH_LIST = ['Banjarmasin_Wh', 'Batulicin_Wh', 'Hulu Sungai_Wh'], ALLOWED_CH_LIST = ['WS', 'NON WS'];
  const cmState = {
    rawRecords: [], filteredRecords: [], summaryRows: [], loadedCount: 0, renderedCount: 0, pageSize: FIXED_PAGE_SIZE,
    orgByRegionMap: {}, orgByNikMap: {}, orgByNameMap: {}, orgLoaded: false, hasQueried: false, isBusy: false,
    selectedMonths: new Set(), monthOptions: [], r2Months: new Set(), r2Cache: {}, d1Cache: null, cutoffYm: '', metaLoaded: false, pendingUpload: null
  };
  const CM_EC_COLUMNS = [
    { key:'Sales Date', label:'Sales Date', width:'5.5%', align:'center', type:'date', wrap:true }, { key:'Amo', label:'Amo', width:'6.3%', align:'left', type:'text', bold:true, wrap:true },
    { key:'Wh', label:'Wh', width:'7.5%', align:'left', type:'text', bold:true, wrap:true }, { key:'Region Code', label:'Reg', width:'3.2%', align:'center', type:'reg' },
    { key:'Employee ID', label:'Emp. ID', width:'5.3%', align:'center', type:'text' }, { key:'Employee Name', label:'Employee Name', width:'11.4%', align:'left', type:'text', wrap:true },
    { key:'Tetap outlet', label:'Outlet Tetap', width:'4.4%', align:'right', type:'int' }, { key:'CM(Tetap)(1)', label:'CM Tetap(1)', width:'4.5%', align:'right', type:'int' },
    { key:'EC(Tetap)(2)', label:'EC Tetap(2)', width:'4.5%', align:'right', type:'int' }, { key:'CM(Dummy)(3)', label:'CM Dum(3)', width:'4.4%', align:'right', type:'int' },
    { key:'EC(Dummy)(4)', label:'EC Dum(4)', width:'4.4%', align:'right', type:'int' }, { key:'CM Total (1+3)', label:'CM Total', width:'4.7%', align:'right', type:'int', bold:true },
    { key:'EC Total (2+4)', label:'EC Total', width:'4.7%', align:'right', type:'int', bold:true }, { key:'_strikeRate', label:'EC/CM %', width:'4.9%', align:'center', type:'pct' },
    { key:'_chGroup', label:'Ch', width:'5.3%', align:'center', type:'text', bold:true, wrap:true }, { key:'Channel(Low)', label:'Ch. Low', width:'6.2%', align:'left', type:'text', wrap:true },
    { key:'Sales Qty.', label:'Vol Pack', width:'5.3%', align:'right', type:'int', bold:true }, { key:'Sales Price', label:'Sales Price', width:'7.5%', align:'right', type:'int', bold:true }
  ];

  const fmtInt = v => Math.round(Number(v) || 0).toLocaleString('id-ID');
  const fmtPct = v => `${(Number(v) || 0).toFixed(1).replace('.', ',')}%`;
  const pctStyle = (v, dark) => { const n = Number(v) || 0; return dark ? `color:${n>=85?'#6EE7B7':n>=65?'#FCD34D':'#FDA4AF'};font-weight:700;` : `color:${n>=85?'#047857':n>=65?'#B45309':'#BE123C'};background:${n>=85?'#ECFDF5':n>=65?'#FFFBEB':'#FFF1F2'};font-weight:700;`; };
  const toTitleCaseWords = s => String(s || '').toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).trim();
  const isExcludedKaWarehouse = w => { const c = String(w || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c === 'KA' || c === 'KAWH'; };
  const normalizeAllowedWh = w => { const r = String(w || '').trim(); if (!r || r === '-') return ''; const u = r.toUpperCase(); if (u.startsWith('AMO ') || u.startsWith('AMO_')) return ''; const c = u.replace(/[^A-Z0-9]/g, ''); return c.includes('BANJARMASIN') ? 'Banjarmasin_Wh' : c.includes('BATULICIN') ? 'Batulicin_Wh' : c.includes('HULUSUNGAI') ? 'Hulu Sungai_Wh' : ''; };
  const normalizeChannelWsGroup = (chRaw, fb = '') => {
    const chk = v => { const c = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!c || c === '-' || c === 'ALL') return ''; return (c === 'WS' || c.includes('WHOLESALER')) ? 'WS' : (c === 'NONWS' || c.includes('RETAIL') || c.includes('HORECA') || c === 'MT' || c === 'GT') ? 'NON WS' : ''; };
    const p = chk(chRaw); if (p) return { group:p, isUnreg:false }; const s = chk(fb); return s ? { group:s, isUnreg:false } : { group:'NON WS', isUnreg:true };
  };
  const formatProperAmo = a => { const r = String(a || '').trim(); return (!r || r === '-') ? 'Banjarmasin' : toTitleCaseWords(r); };
  const parseNum = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : 0; const s = String(v ?? '').trim(); if (!s) return 0; const n = Number(/,\d{1,4}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
  const compareWhOrder = (a, b) => { const ia = ALLOWED_WH_LIST.indexOf(a), ib = ALLOWED_WH_LIST.indexOf(b); return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib); };
  const ensureXlsxLoaded = () => window.XLSX ? Promise.resolve(window.XLSX) : new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = () => fail(new Error('Gagal memuat SheetJS dari CDN.')); document.head.appendChild(s); });
  function normalizeDateParts(raw) {
    if (typeof raw === 'number' && raw > 25000) { const d = new Date(Math.round((raw - 25569) * 86400 * 1000)); if (!isNaN(d)) { const iso = d.toISOString().slice(0, 10), [y, mo, da] = iso.split('-'); return { display:`${da}/${mo}/${y}`, iso, ym:`${y}-${mo}` }; } }
    const s = String(raw || '').trim(); if (!s) return { display:'-', iso:'', ym:'' };
    let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) { const mo = m[2].padStart(2,'0'), d = m[3].padStart(2,'0'); return { display:`${d}/${mo}/${m[1]}`, iso:`${m[1]}-${mo}-${d}`, ym:`${m[1]}-${mo}` }; }
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) { const mo = m[1].padStart(2,'0'), d = m[2].padStart(2,'0'); return { display:`${d}/${mo}/${m[3]}`, iso:`${m[3]}-${mo}-${d}`, ym:`${m[3]}-${mo}` }; }
    return { display:s, iso:'', ym:'' };
  }
  function getMonthsInRange(fromIso, toIso) {
    const out = [], startYm = fromIso ? fromIso.slice(0, 7) : '', endYm = toIso ? toIso.slice(0, 7) : '';
    if (!startYm && !endYm) return out;
    if (startYm && !endYm) return cmState.monthOptions.filter(m => m >= startYm);
    if (!startYm && endYm) return cmState.monthOptions.filter(m => m <= endYm);
    let [y, m] = startYm.split('-').map(Number); const [ey, em] = endYm.split('-').map(Number);
    for (let i = 0; i < 120 && (y < ey || (y === ey && m <= em)); i++) { out.push(`${y}-${String(m).padStart(2,'0')}`); if (++m > 12) { m = 1; y++; } }
    return out;
  }

  function syncCmEcAddInquiryBtnState() {
    const b = document.getElementById('cmEcAddInquiryBtn'); if (!b) return;
    const more = cmState.hasQueried && cmState.loadedCount < cmState.filteredRecords.length;
    b.disabled = cmState.isBusy || !more;
    b.className = (!cmState.isBusy && more) ? 'px-2.5 py-0.5 bg-[#3A5F85] hover:bg-[#2B547E] text-white border border-[#3A5F85] text-[10px] font-bold rounded-xs cursor-pointer shrink-0' : 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0';
  }
  function setCmEcDataButtonsEnabled(hasData) {
    const ok = Boolean(hasData) && !cmState.isBusy, sb = document.getElementById('cmEcSummarizeBtn'), eb = document.getElementById('cmEcExportBtn');
    if (sb) { sb.disabled = !ok; sb.className = ok ? 'px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs transition-colors' : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed'; sb.title = ok ? 'Tampilkan ringkasan CM EC by Warehouse, Leader & Region' : 'Klik Inquiry terlebih dahulu untuk mengaktifkan Summarize'; }
    if (eb) { eb.disabled = !ok; eb.className = ok ? 'px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs' : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-not-allowed'; eb.title = ok ? 'Export tabel CM EC ke CSV/Excel' : 'Klik Inquiry terlebih dahulu untuk mengaktifkan Excel'; }
  }
  function setCmEcPageLocked(locked) {
    cmState.isBusy = Boolean(locked); window.__CMEC_IS_BUSY__ = cmState.isBusy;
    document.getElementById('cmEcPageLockOverlay')?.classList.toggle('hidden', !locked);
    const sec = document.getElementById('tab-cmecreport'); if (!sec) return;
    sec.querySelectorAll('button, input, select').forEach(el => {
      if (el.closest('#cmEcUploadPwdModal')) return;
      if (locked) { if (!el.hasAttribute('data-prev-disabled')) el.setAttribute('data-prev-disabled', el.disabled ? '1' : '0'); el.disabled = true; }
      else { el.disabled = el.getAttribute('data-prev-disabled') === '1'; el.removeAttribute('data-prev-disabled'); }
    });
    if (!locked) { syncCmEcAddInquiryBtnState(); setCmEcDataButtonsEnabled(cmState.hasQueried && cmState.filteredRecords.length > 0); }
  }
  const showCmEcLoadingOverlay = (show, text) => {
    const ov = document.getElementById('cmEcLoadingOverlay'), lt = document.getElementById('cmEcLoadingText');
    if (show) { const pb = document.getElementById('cmEcPeriodPromptBox'); if (pb) { pb.classList.add('hidden'); pb.style.display = 'none'; } const dw = document.getElementById('cmEcDetailSectionWrap'); if (dw) { dw.classList.remove('hidden'); dw.classList.add('flex'); } }
    if (text && lt) lt.textContent = text;
    setCmEcPageLocked(show); if (ov) { ov.classList.toggle('hidden', !show); ov.style.display = show ? 'flex' : 'none'; }
  };

  function ensureSummaryModalOnBody() {
    let m = document.getElementById('cmEcSummaryModal'); if (m) return m;
    m = document.createElement('div'); m.id = 'cmEcSummaryModal';
    m.style.cssText = 'display:none;position:fixed;inset:0;width:100vw;height:100vh;z-index:99999;background:#F1F5F9;flex-direction:column;overflow:hidden;';
    m.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 10px;background:#1E3A5F;color:#FFFFFF;border-bottom:1px solid #0F294A;flex-shrink:0;">
        <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:11.5px;white-space:nowrap;">
          <span>∑</span><span>Summarize — CM EC Report</span>
          <span id="cmEcSummarySubtitle" style="font-size:10px;font-weight:500;color:#BAE6FD;"></span>
          <span style="display:inline-flex;align-items:center;gap:6px;margin-left:8px;font-size:9.5px;font-weight:700;background:rgba(255,255,255,0.12);padding:2px 7px;border-radius:3px;">
            <span style="color:#6EE7B7;">● ≥85%</span><span style="color:#FCD34D;">● 65-84%</span><span style="color:#FDA4AF;">● &lt;65%</span>
          </span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" onclick="exportCmEcSummaryCsv()" style="padding:2px 10px;background:#FFFFFF;color:#1E293B;border:1px solid #CBD5E1;border-radius:3px;font-size:10.5px;font-weight:700;cursor:pointer;">Excel</button>
          <button type="button" onclick="closeCmEcSummaryModal()" style="padding:2px 10px;background:#D96B6B;color:#FFFFFF;border:1px solid #B91C1C;border-radius:3px;font-size:10.5px;font-weight:700;cursor:pointer;">Close</button>
        </div>
      </div>
      <div style="flex:1;padding:3px;overflow:auto;background:#F1F5F9;display:flex;flex-direction:column;">
        <div style="width:100%;background:#FFFFFF;border:1px solid #94A3B8;overflow:auto;flex:1;">
          <table id="cmEcSummaryTable" style="width:100%;height:100%;border-collapse:collapse;font-size:9.5px;line-height:1.15;">
            <thead style="position:sticky;top:0;z-index:10;background:#1E3A5F;color:#FFFFFF;font-weight:800;">
              <tr>
                <th style="width:10%;padding:3px 6px;border-right:1px solid #475569;text-align:left;">WH</th>
                <th style="width:8%;padding:3px 4px;border-right:1px solid #475569;text-align:center;">CH</th>
                <th style="width:7%;padding:3px 4px;border-right:1px solid #475569;text-align:center;">REGION</th>
                <th style="width:20%;padding:3px 6px;border-right:1px solid #475569;text-align:left;">NAMA / LEADER</th>
                <th style="width:8%;padding:3px 6px;border-right:1px solid #475569;text-align:right;">Outlet Tetap</th>
                <th style="width:7%;padding:3px 6px;border-right:1px solid #475569;text-align:right;">CM</th>
                <th style="width:7%;padding:3px 6px;border-right:1px solid #475569;text-align:right;">%CM</th>
                <th style="width:7%;padding:3px 6px;border-right:1px solid #475569;text-align:right;">EC</th>
                <th style="width:7%;padding:3px 6px;border-right:1px solid #475569;text-align:right;">%EC</th>
                <th style="width:10%;padding:3px 6px;border-right:1px solid #475569;text-align:right;">Vol Pack</th>
                <th style="width:9%;padding:3px 6px;text-align:right;">Dropsize</th>
              </tr>
            </thead>
            <tbody id="cmEcSummaryTableBody"></tbody>
          </table>
        </div>
      </div>`;
    document.body.appendChild(m); return m;
  }

  window.openCmEcSummaryModal = () => {
    if (cmState.isBusy) return;
    if (!cmState.hasQueried || !cmState.summaryRows?.length) return typeof showToast === 'function' && showToast('Pilih periode dan klik Inquiry terlebih dahulu untuk melihat Summarize.', 'warning');
    const m = ensureSummaryModalOnBody(), sub = document.getElementById('cmEcSummarySubtitle');
    if (sub) { const ms = [...cmState.selectedMonths].sort(); sub.textContent = ms.length ? `(${ms.join(', ')})` : ''; }
    m.style.display = 'flex';
  };
  window.closeCmEcSummaryModal = () => { const m = document.getElementById('cmEcSummaryModal'); if (m) m.style.display = 'none'; };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = document.getElementById('cmEcSummaryModal'); if (m && m.style.display !== 'none') window.closeCmEcSummaryModal(); } });

  window.syncCmEcUploadSubmitState = () => {
    const pwd = (document.getElementById('cmEcUploadPwdInput')?.value || '').trim();
    const btn = document.getElementById('cmEcUploadConfirmBtn'), errEl = document.getElementById('cmEcUploadErr');
    if (errEl && pwd) { errEl.textContent = ''; errEl.classList.add('hidden'); }
    if (!btn) return;
    const on = pwd.length > 0; btn.disabled = !on;
    btn.style.background = on ? '#059669' : '#CBD5E1'; btn.style.color = on ? '#FFFFFF' : '#64748B';
    btn.style.border = on ? '1px solid #047857' : '1px solid #94A3B8'; btn.style.cursor = on ? 'pointer' : 'not-allowed';
  };

  async function ensureOrgWhMappingLoaded() {
    if (cmState.orgLoaded && Object.keys(cmState.orgByRegionMap).length) return;
    try {
      const res = await fetch(`${ORG_API}?_t=${Date.now()}`, { cache:'no-store' }); if (!res.ok) return;
      const j = await res.json(), users = Array.isArray(j) ? j : (j?.users || j?.rows || j?.data || []);
      users.forEach(u => {
        const nik = String(u.nik || '').trim(), regC = String(u.region || '').trim().toUpperCase(), rawWh = String(u.wh || '').trim();
        const isKa = isExcludedKaWarehouse(rawWh), whV = isKa ? 'KA_Wh' : normalizeAllowedWh(rawWh), emp = String(u.name_sr || u.name || '').trim().toUpperCase();
        const leader = String(u.direct_structure || u.leader || u.leader_name || u.spv || u.name_spv || u.supervisor || u.manager || u.atasan || '').trim();
        if (!whV) return; const info = { wh:whV, amo:formatProperAmo(u.amo), channel:String(u.channel || u.chanel || '').trim(), leader, isKa };
        if (regC && regC !== '-') cmState.orgByRegionMap[regC] = info;
        if (nik && nik !== '-') { cmState.orgByNikMap[nik] = info; if (/^\d+$/.test(nik)) cmState.orgByNikMap[String(+nik)] = info; }
        if (emp && emp !== '-' && !emp.includes('BACKUP') && !emp.includes('VACANT')) cmState.orgByNameMap[emp] = info;
      });
      if (users.length) cmState.orgLoaded = true;
    } catch (_) {}
  }

  function injectCmEcSection() {
    ensureSummaryModalOnBody();
    if (document.getElementById('tab-cmecreport')) return;
    const mainEl = document.querySelector('#appShell main') || document.body, sec = document.createElement('section');
    sec.id = 'tab-cmecreport'; sec.className = 'hidden relative flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11.5px] font-extrabold text-[#2B547E]">📊 CM EC Report <span class="text-[9.5px] font-semibold text-slate-500 ml-1">(D1 + R2)</span></span>
        <div class="flex items-center gap-1.5">
          <input type="file" id="cmEcUploadInput" accept=".xlsx,.xls,.csv" class="hidden" onchange="onCmEcUploadFileSelected(this)" />
          <button type="button" id="cmEcInquiryBtn" onclick="runCmEcReportInquiry(false)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10.5px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg><span id="cmEcInquiryLabel">Inquiry</span></button>
          <button type="button" id="cmEcSummarizeBtn" disabled onclick="openCmEcSummaryModal()" class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs flex items-center gap-1 cursor-not-allowed"><span>∑</span><span>Summarize</span></button>
          <button type="button" id="cmEcUploadBtn" onclick="triggerCmEcUploadPicker()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs" title="Upload Excel/CSV CM EC (row 2 s/d baris terakhir)">Upload</button>
          <button type="button" id="cmEcExportBtn" disabled onclick="exportCmEcReportCsv()" class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10.5px] font-bold rounded-xs cursor-not-allowed" title="Klik Inquiry terlebih dahulu untuk mengaktifkan Excel">Excel</button>
          <button type="button" onclick="if(!window.__CMEC_IS_BUSY__){resetCmEcReportState();switchTab('utama');}" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10.5px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-1.5 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-15 text-right font-semibold text-slate-700 shrink-0">AMO</label><select id="cmEcFilterAmo" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-15 text-right font-semibold text-slate-700 shrink-0">Channel</label><select id="cmEcFilterCh" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800"><option value="ALL">ALL</option><option value="WS">WS</option><option value="NON WS">NON WS</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-15 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="cmEcFilterDateFrom" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800" /></div>
        <div class="flex items-center gap-1.5 relative" data-cmec-month-wrap><label class="w-15 text-right font-semibold text-slate-700 shrink-0">Month</label><div class="relative w-full min-w-0"><button type="button" id="cmEcMonthBtn" onclick="toggleCmEcMonthDropdown(event)" class="w-full px-2 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs text-left font-bold text-slate-800 flex items-center justify-between gap-1 cursor-pointer truncate"><span id="cmEcMonthLabel" class="truncate">Pilih Month...</span><span class="text-[8px] text-slate-500 shrink-0">▾</span></button><div id="cmEcMonthPanel" onclick="event.stopPropagation()" class="hidden absolute left-0 mt-0.5 w-52 max-h-60 bg-white border border-slate-400 rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10.5px]"><div class="p-1.5 bg-[#E9EEF4] border-b border-slate-300 flex items-center justify-between gap-1 font-bold"><button type="button" onclick="selectAllCmEcMonths(true)" class="px-1.5 py-0.5 bg-[#3A5F85] text-white rounded-xs cursor-pointer">Select All</button><button type="button" onclick="selectAllCmEcMonths(false)" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear</button></div><div id="cmEcMonthList" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-44"></div></div></div></div>
        <div class="flex items-center gap-1.5"><label class="w-15 text-right font-semibold text-slate-700 shrink-0">WH</label><select id="cmEcFilterWh" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-amber-400 rounded-xs font-bold text-slate-800"><option value="ALL">ALL</option><option value="Banjarmasin_Wh">Banjarmasin_Wh</option><option value="Batulicin_Wh">Batulicin_Wh</option><option value="Hulu Sungai_Wh">Hulu Sungai_Wh</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-15 text-right font-semibold text-slate-700 shrink-0">Region</label><select id="cmEcFilterReg" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="ALL">ALL</option></select></div>
        <div class="flex items-center gap-1.5"><label class="w-15 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="cmEcFilterDateTo" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs font-semibold text-slate-800" /></div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9.5px]">▶</span><span>CM EC Report</span><span id="cmEcShowingLabel" class="ml-1 font-semibold text-slate-600">(0 / 0 rows loaded)</span><span id="cmEcRenderProgressLabel" class="ml-1 font-semibold text-slate-500 text-[10px]"></span></div>
        <div class="flex items-center gap-2 ml-auto"><span class="text-[10px] font-semibold text-blue-700 hidden xl:inline">※ Data is retrieved upto 100,000 rows. Click "Add Inquiry" if total count is more than 100,000 rows.</span><button type="button" id="cmEcAddInquiryBtn" disabled onclick="runCmEcReportInquiry(true)" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed shrink-0">Additional Inquiry (+100,000)</button></div>
      </div>
      <div id="cmEcPeriodPromptBox" style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;" class="flex-1 min-h-[200px] bg-white border border-dashed border-slate-400 rounded-xs flex flex-col items-center justify-center gap-1.5 text-slate-500 p-6 select-none">
        <img src="assets/inquiry.gif" alt="Inquiry" onerror="if(!this.dataset.f){this.dataset.f='1';this.src='/assets/inquiry.gif';}else if(this.dataset.f==='1'){this.dataset.f='2';this.src='qmaps/assets/inquiry.gif';}" style="width:150px;max-width:45vw;height:auto;object-fit:contain;margin:0 auto 10px auto;display:block;" />
        <span class="text-[12.5px] font-extrabold text-[#2B547E]">📅 Filter Periode Wajib Dipilih</span>
        <span class="text-[11px] max-w-md">Silakan pilih minimal satu <b>Month</b> atau tentukan <b>Start Date / End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel ringkasan dan rincian call made.</span>
      </div>
      <div id="cmEcDetailSectionWrap" class="hidden relative w-full flex-1 min-h-[150px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="cmEcLoadingOverlay" style="display:none;" class="hidden absolute inset-0 z-30 bg-white/95 flex-col items-center justify-center gap-2 px-4"><div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span id="cmEcLoadingText" class="text-[11.5px] font-extrabold text-[#2B547E]">Loading CM EC Report from Cloudflare D1 & R2...</span></div>
        <div id="cmEcTableScrollWrap" onscroll="onCmEcProgressiveScroll()" class="w-full h-full overflow-x-auto lg:overflow-x-hidden overflow-y-auto"><table class="w-full table-fixed border-collapse text-[10px]"><thead id="cmEcTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead><tbody id="cmEcTableBody" class="divide-y divide-slate-200 text-slate-700"></tbody></table></div>
      </div>
      <div id="cmEcUploadPwdModal" class="hidden fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4"><div class="w-full max-w-sm bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden text-[11px]"><div class="px-3 py-2 bg-[#1E3A5F] text-white font-extrabold flex items-center justify-between"><span>🔐 Konfirmasi Password Upload CM EC</span><button type="button" onclick="closeCmEcUploadPwdModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button></div><div class="p-3 space-y-2.5"><div id="cmEcUploadMeta" class="text-[10.5px] bg-slate-50 border border-slate-200 rounded-xs p-2 text-slate-700 leading-relaxed"></div><div><label class="block text-[10px] font-bold text-slate-700 mb-1">Masukkan Password Admin Upload:</label><input type="password" id="cmEcUploadPwdInput" autocomplete="new-password" oninput="syncCmEcUploadSubmitState()" onkeyup="if(event.key==='Enter'&&!document.getElementById('cmEcUploadConfirmBtn')?.disabled)confirmCmEcUpload()" placeholder="Password / Admin Token..." class="w-full px-2 py-1.5 border border-slate-400 rounded-xs outline-none focus:border-[#1E3A5F]" /></div><div id="cmEcUploadErr" class="hidden text-[10px] font-bold text-rose-600"></div><div class="flex justify-end gap-1.5 pt-1"><button type="button" onclick="closeCmEcUploadPwdModal()" style="padding:5px 14px;background:#FFFFFF;color:#334155;border:1px solid #94A3B8;border-radius:3px;font-weight:700;cursor:pointer;">Cancel</button><button type="button" id="cmEcUploadConfirmBtn" disabled onclick="confirmCmEcUpload()" style="padding:5px 14px;background:#CBD5E1;color:#64748B;border:1px solid #94A3B8;border-radius:3px;font-weight:700;cursor:not-allowed;">Submit</button></div></div></div></div>
      <div id="cmEcPageLockOverlay" class="hidden absolute inset-0 z-[100] bg-slate-900/10 cursor-wait"></div>`;
    mainEl.appendChild(sec);
    const th = document.getElementById('cmEcTableHead'); if (th) th.innerHTML = `<tr>${CM_EC_COLUMNS.map(c => `<th style="width:${c.width};text-align:${c.align};" class="px-1 py-1 border-r border-slate-300 whitespace-normal break-words leading-tight text-[9.5px]">${c.label}</th>`).join('')}</tr>`;
  }

  const parseCsvText = text => {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), rows = [];
    const splitLine = line => { const res = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (ch === '"') { if (q && line[i+1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === ',' && !q) { res.push(cur); cur = ''; } else cur += ch; } res.push(cur); return res; };
    for (const ln of lines) { if (!ln.trim()) continue; rows.push(splitLine(ln)); } return rows;
  };
  const isEmptyRow = arr => !Array.isArray(arr) || arr.every(v => v === null || v === undefined || String(v).trim() === '');

  window.triggerCmEcUploadPicker = () => { if (cmState.isBusy) return; const el = document.getElementById('cmEcUploadInput'); if (el) { el.value = ''; el.click(); } };
  window.closeCmEcUploadPwdModal = () => { cmState.pendingUpload = null; const m = document.getElementById('cmEcUploadPwdModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };

  window.onCmEcUploadFileSelected = async inputEl => {
    const file = inputEl?.files?.[0]; if (!file) return;
    try {
      let matrix = [];
      if (/\.csv$/i.test(file.name)) matrix = parseCsvText(await file.text());
      else {
        await ensureXlsxLoaded();
        const wb = window.XLSX.read(await file.arrayBuffer(), { type:'array', cellDates:false });
        const sheetName = wb.SheetNames.find(s => /cm[_\s-]?ec/i.test(s)) || wb.SheetNames[0];
        matrix = window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header:1, defval:'', raw:true });
      }
      if (!matrix || matrix.length < 2) throw new Error('File kosong atau tidak memiliki data di baris ke-2.');
      const headers = matrix[0].map(h => String(h ?? '').trim()), rows = [], dateSet = new Set();
      for (let i = 1; i < matrix.length; i++) {
        const arr = matrix[i]; if (isEmptyRow(arr)) continue;
        const obj = {}; headers.forEach((h, ci) => { if (h) obj[h] = arr[ci] ?? ''; });
        const dt = normalizeDateParts(obj['Sales Date'] ?? obj.sales_date ?? obj['Date'] ?? '');
        if (!dt.iso) continue;
        obj['Sales Date'] = dt.iso; obj.sales_date = dt.iso; obj.sales_ym = dt.ym; dateSet.add(dt.iso); rows.push(obj);
      }
      if (!rows.length) throw new Error('Tidak ada baris valid dengan kolom "Sales Date" mulai baris ke-2.');
      const dates = [...dateSet].sort(); cmState.pendingUpload = { fileName:file.name, rows, dates };
      const meta = document.getElementById('cmEcUploadMeta'), errEl = document.getElementById('cmEcUploadErr'), pwdEl = document.getElementById('cmEcUploadPwdInput'), modal = document.getElementById('cmEcUploadPwdModal');
      if (meta) meta.innerHTML = `<div><b>File:</b> ${file.name}</div><div><b>Jumlah Baris (Row 2+):</b> ${rows.length.toLocaleString('id-ID')} baris</div><div><b>Tanggal yang di-replace (${dates.length}):</b> ${dates.slice(0,5).join(', ')}${dates.length > 5 ? ', ...' : ''}</div>`;
      if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
      if (pwdEl) pwdEl.value = '';
      window.syncCmEcUploadSubmitState();
      if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); setTimeout(() => pwdEl?.focus(), 60); }
    } catch (e) { typeof showToast === 'function' ? showToast('Gagal membaca file CM EC: ' + e.message, 'error') : alert(e.message); }
  };

  window.confirmCmEcUpload = async () => {
    const p = cmState.pendingUpload; if (!p) return;
    const pwd = (document.getElementById('cmEcUploadPwdInput')?.value || '').trim(), errEl = document.getElementById('cmEcUploadErr');
    if (pwd !== UPLOAD_VALID_PWD) { if (errEl) { errEl.textContent = 'Password salah! Masukkan password yang valid.'; errEl.classList.remove('hidden'); } return; }
    const m = document.getElementById('cmEcUploadPwdModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    cmState.pendingUpload = null;
    showCmEcLoadingOverlay(true, `Mengupload ${p.rows.length.toLocaleString('id-ID')} baris CM EC ke Cloudflare D1...`);
    try {
      let totalIns = 0;
      for (let i = 0; i < p.rows.length; i += CHUNK_SIZE) {
        const chunk = p.rows.slice(i, i + CHUNK_SIZE);
        const res = await fetch(CM_EC_SYNC_API, {
          method:'POST', headers:{ 'Content-Type':'application/json', 'Authorization':`Bearer ${pwd}`, 'x-admin-key':pwd },
          body: JSON.stringify({ rows:chunk, replace_dates: i === 0 ? p.dates : [], skip_r2_archive: i + CHUNK_SIZE < p.rows.length })
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || (!j.ok && !j.success)) throw new Error(j.message || j.error || `HTTP ${res.status}`);
        totalIns += Number(j.inserted || chunk.length);
        const lt = document.getElementById('cmEcLoadingText');
        if (lt) lt.textContent = `Uploading CM EC: ${Math.min(i + chunk.length, p.rows.length).toLocaleString('id-ID')} / ${p.rows.length.toLocaleString('id-ID')} baris...`;
      }
      cmState.d1Cache = null; cmState.r2Cache = {};
      p.dates.forEach(d => cmState.selectedMonths.add(d.slice(0, 7)));
      updateCmEcMonthButtonLabel(); showCmEcLoadingOverlay(false);
      typeof showToast === 'function' && showToast(`Upload sukses: ${totalIns.toLocaleString('id-ID')} baris (${p.dates.length} tanggal di-update).`, 'success');
      await window.runCmEcReportInquiry(false);
    } catch (e) { showCmEcLoadingOverlay(false); typeof showToast === 'function' ? showToast('Upload gagal: ' + e.message, 'error') : alert('Upload gagal: ' + e.message); }
  };

  window.toggleCmEcMonthDropdown = e => { if (cmState.isBusy) return; e?.stopPropagation(); const p = document.getElementById('cmEcMonthPanel'); if (!p) return; const o = p.classList.contains('hidden'); p.classList.toggle('hidden', !o); p.classList.toggle('flex', o); if (o) renderCmEcMonthOptions(); };
  document.addEventListener('click', e => { if (!e.target.closest('[data-cmec-month-wrap]')) { const p = document.getElementById('cmEcMonthPanel'); if (p) { p.classList.add('hidden'); p.classList.remove('flex'); } } });
  const updateCmEcMonthButtonLabel = () => { const l = document.getElementById('cmEcMonthLabel'); if (!l) return; const a = [...cmState.selectedMonths].sort(); l.textContent = !a.length ? 'Pilih Month...' : a.length === 1 ? a[0] : `${a.length} dipilih (${a[0]}...)`; };
  window.toggleCmEcMonthOption = (ym, c) => { if (cmState.isBusy) return; c ? cmState.selectedMonths.add(ym) : cmState.selectedMonths.delete(ym); updateCmEcMonthButtonLabel(); };
  window.selectAllCmEcMonths = all => { if (cmState.isBusy) return; cmState.selectedMonths.clear(); if (all) cmState.monthOptions.forEach(m => cmState.selectedMonths.add(m)); updateCmEcMonthButtonLabel(); renderCmEcMonthOptions(); };
  const renderCmEcMonthOptions = () => { const el = document.getElementById('cmEcMonthList'); if (el) el.innerHTML = cmState.monthOptions.length ? cmState.monthOptions.map(ym => `<label class="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-xs hover:bg-blue-50 cursor-pointer select-none"><span class="flex items-center gap-1.5"><input type="checkbox" ${cmState.selectedMonths.has(ym)?'checked':''} onchange="toggleCmEcMonthOption('${ym}',this.checked)" class="rounded-xs accent-[#3A5F85]" /><span class="font-semibold text-slate-700">${ym}</span></span><span class="px-1 rounded text-[8.5px] font-bold ${cmState.r2Months.has(ym)?'bg-teal-100 text-teal-800':'bg-sky-100 text-sky-800'}">${cmState.r2Months.has(ym)?'R2':'D1'}</span></label>`).join('') : '<div class="py-2 text-center text-slate-400">Memuat bulan...</div>'; };

  function resolveOrgAndChannel(empId, regCode, empName, d1Amo, d1Wh, chH, chM, chL) {
    const nk = String(empName || '').trim().toUpperCase(), oN = empId ? cmState.orgByNikMap[empId] : null, oR = regCode ? cmState.orgByRegionMap[regCode] : null;
    const oNm = (nk && !nk.includes('BACKUP')) ? cmState.orgByNameMap[nk] : null, m = oN || oR || oNm || null;
    if (isExcludedKaWarehouse(d1Wh) || (m && m.isKa)) return { skipKa:true };
    const wh = normalizeAllowedWh(d1Wh) || (m && ALLOWED_WH_LIST.includes(m.wh) ? m.wh : 'Unregistered');
    const ch = normalizeChannelWsGroup(chM || chH || chL, (m && m.channel) || '');
    return { skipKa:false, wh, amo:formatProperAmo(d1Amo || m?.amo), leader:(m && m.leader) || 'Unassigned', chGroup:ch.group, isUnregEntity:wh === 'Unregistered', isUnregChannel:ch.isUnreg };
  }

  function mapCmEcRows(rawRows) {
    const out = [];
    for (const r of (rawRows || [])) {
      const dt = normalizeDateParts(r['Sales Date'] || r.sales_date);
      const regC = String(r['Reg'] || r['Region Code'] || r['Region'] || r.region_code || '').trim().toUpperCase();
      const empId = String(r['Emp. ID'] || r['Employee ID'] || r.employee_id || '').trim(), empNm = String(r['Employee Name'] || r.employee_name || '').trim();
      const chH = String(r['Channel(High)'] || r.channel_high || '').trim(), chM = String(r['Channel(Mid)'] || r.channel_mid || r['Ch'] || '').trim(), chL = String(r['Ch. Low'] || r['Channel(Low)'] || r.channel_low || '').trim();
      const rv = resolveOrgAndChannel(empId, regC, empNm, r['Amo'] || r['Org. Name'] || r.org_name, r['Wh'] || r.wh, chH, chM, chL);
      if (rv.skipKa) continue;
      const cmT = parseNum(r['CM Total'] ?? r['CM Total (1+3)'] ?? r.cm_total), ecT = parseNum(r['EC Total'] ?? r['EC Total (2+4)'] ?? r.ec_total);
      out.push({
        'Sales Date':dt.display, '_isoDate':dt.iso, '_ym':dt.ym, '_leader':rv.leader, '_chGroup':rv.chGroup, '_isUnregEntity':rv.isUnregEntity, '_isUnregChannel':rv.isUnregChannel,
        'Amo':rv.amo, 'Wh':rv.wh, 'Region Code':regC||'-', 'Employee ID':empId||'-', 'Employee Name':empNm||'-',
        'Tetap outlet':parseNum(r['Outlet Tetap'] ?? r['Tetap outlet'] ?? r.tetap_outlet), 'CM(Tetap)(1)':parseNum(r['CM Tetap(1)'] ?? r['CM(Tetap)(1)'] ?? r.cm_tetap),
        'EC(Tetap)(2)':parseNum(r['EC Tetap(2)'] ?? r['EC(Tetap)(2)'] ?? r.ec_tetap), 'CM(Dummy)(3)':parseNum(r['CM Dum(3)'] ?? r['CM(Dummy)(3)'] ?? r.cm_dummy),
        'EC(Dummy)(4)':parseNum(r['EC Dum(4)'] ?? r['EC(Dummy)(4)'] ?? r.ec_dummy), 'CM Total (1+3)':cmT, 'EC Total (2+4)':ecT, '_strikeRate':cmT>0?Math.round((ecT/cmT)*100):0,
        'Channel(High)':chH, 'Channel(Mid)':chM, 'Channel(Low)':chL, 'Sales Qty.':parseNum(r['Vol Pack'] ?? r['Sales Qty.'] ?? r.sales_qty), 'Sales Price':parseNum(r['Sales Price'] ?? r.sales_price)
      });
    }
    return out;
  }

  async function loadD1Rows() {
    const res = await fetch(`${CM_EC_API}?limit=${FIXED_PAGE_SIZE}&_t=${Date.now()}`, { cache:'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json(); if (!j?.ok && !j?.success) throw new Error(j?.error || j?.message || 'Gagal membaca /api/cm_ec');
    cmState.d1Cache = mapCmEcRows(j.rows || []); return cmState.d1Cache;
  }

  async function ensureMonthMeta(force = false) {
    await ensureOrgWhMappingLoaded();
    const yms = new Set(cmState.monthOptions);
    const [archRes, d1Res] = await Promise.allSettled([
      (!cmState.metaLoaded || force) ? fetch(`${CM_EC_ARCH_API}?_t=${Date.now()}`, { cache:'no-store' }).then(r => r.json()) : Promise.resolve(null),
      (cmState.d1Cache === null || force) ? loadD1Rows() : Promise.resolve(cmState.d1Cache)
    ]);
    if (archRes.status === 'fulfilled' && archRes.value?.ok) {
      cmState.cutoffYm = String(archRes.value.cutoffYm || '').trim(); if (cmState.cutoffYm) yms.add(cmState.cutoffYm);
      cmState.r2Months = new Set((archRes.value.files || []).map(f => String(f.ym || '').trim()).filter(Boolean));
      cmState.r2Months.forEach(m => yms.add(m)); cmState.metaLoaded = true;
    }
    if (d1Res.status === 'fulfilled' && Array.isArray(d1Res.value)) d1Res.value.forEach(r => { if (r._ym) yms.add(r._ym); });
    cmState.monthOptions = [...yms].sort().reverse(); populateCmEcFilters(cmState.d1Cache || []);
  }

  async function fetchCmEcHybrid(targetYms) {
    await ensureOrgWhMappingLoaded(); await loadD1Rows();
    const needR2 = targetYms.filter(ym => cmState.r2Months.has(ym) && !cmState.r2Cache[ym]);
    if (needR2.length) {
      await Promise.all(needR2.map(async ym => {
        const res = await fetch(`${CM_EC_ARCH_GET}${encodeURIComponent(ym)}?_t=${Date.now()}`, { cache:'no-store' }); if (!res.ok) return;
        const j = await res.json(); cmState.r2Cache[ym] = mapCmEcRows(Array.isArray(j) ? j : (j?.rows || j?.data || []));
      }));
    }
    const merged = [], seenR2 = new Set();
    for (const ym of targetYms) { if (cmState.r2Cache[ym]?.length) { merged.push(...cmState.r2Cache[ym]); seenR2.add(ym); } }
    for (const r of (cmState.d1Cache || [])) { if (!seenR2.has(r._ym)) merged.push(r); }
    cmState.rawRecords = merged; populateCmEcFilters(merged); return merged;
  }

  function populateCmEcFilters(rows) {
    const amos = new Set(), regs = new Set();
    rows.forEach(r => { if (r['Amo'] && r['Amo'] !== '-') amos.add(r['Amo']); if (r['Region Code'] && r['Region Code'] !== '-') regs.add(r['Region Code']); });
    const fill = (id, arr) => { const el = document.getElementById(id); if (!el) return; const cur = el.value; el.innerHTML = '<option value="ALL">ALL</option>' + arr.map(v => `<option value="${v}">${v}</option>`).join(''); if (arr.includes(cur)) el.value = cur; };
    fill('cmEcFilterAmo', [...amos].sort()); fill('cmEcFilterWh', ALLOWED_WH_LIST); fill('cmEcFilterCh', ALLOWED_CH_LIST); fill('cmEcFilterReg', [...regs].sort());
    renderCmEcMonthOptions();
  }

  const finalizeSum = it => ({ ...it, pctCm:it.tetap>0?(it.cm/it.tetap)*100:0, pctEc:it.cm>0?(it.ec/it.cm)*100:0, dropsize:it.ec>0?(it.volPack/it.ec):0 });
  function buildAndRenderSummaryTable(rows) {
    ensureSummaryModalOnBody();
    const tbody = document.getElementById('cmEcSummaryTableBody'), tbl = document.getElementById('cmEcSummaryTable'); if (!tbody) return;
    if (!cmState.hasQueried || !rows.length) { tbody.innerHTML = ''; cmState.summaryRows = []; return setCmEcDataButtonsEnabled(false); }
    const mk = (wh, reg, nama, rowType, chSet) => ({ wh, reg, nama, rowType, chs:chSet || new Set(), tetap:0, cm:0, ec:0, volPack:0 });
    const whMap = {}, grand = mk('★ TOTAL AMO', 'GRAND', 'TOTAL AMO', 'GRAND');
    rows.forEach(r => {
      const wn = ALLOWED_WH_LIST.includes(r['Wh']) ? r['Wh'] : 'Unregistered', ld = r._leader || 'Unassigned';
      const cn = r._chGroup === 'WS' ? 'WS' : 'NON WS', rg = r['Region Code'] || '-', emp = r['Employee Name'] || '-';
      if (!whMap[wn]) whMap[wn] = { ...mk(wn, 'SUBTOTAL', wn, 'SUBTOTAL'), leaders:{} };
      if (!whMap[wn].leaders[ld]) whMap[wn].leaders[ld] = { ...mk(wn, 'SUB', ld, 'LEADER'), regs:{} };
      const rKey = `${rg}|${cn}`;
      if (!whMap[wn].leaders[ld].regs[rKey]) whMap[wn].leaders[ld].regs[rKey] = mk(wn, rg, emp, 'REG', new Set([cn]));
      const t = +r['Tetap outlet'] || 0, c = +r['CM Total (1+3)'] || 0, e = +r['EC Total (2+4)'] || 0, p = +r['Sales Qty.'] || 0;
      [whMap[wn], whMap[wn].leaders[ld], whMap[wn].leaders[ld].regs[rKey], grand].forEach(o => { o.chs.add(cn); o.tetap += t; o.cm += c; o.ec += e; o.volPack += p; });
    });
    const flat = [];
    Object.values(whMap).sort((a, b) => compareWhOrder(a.wh, b.wh)).forEach(w => {
      Object.values(w.leaders).sort((a, b) => a.nama.localeCompare(b.nama)).forEach(l => {
        Object.values(l.regs).sort((a, b) => a.reg.localeCompare(b.reg) || a.nama.localeCompare(b.nama)).forEach(rg => flat.push(finalizeSum({ ...rg, chText:[...rg.chs].join(', ') })));
        flat.push(finalizeSum({ ...l, chText:[...l.chs].sort().join(', ') }));
      });
      flat.push(finalizeSum({ ...w, reg:'SUBTOTAL', nama:'', chText:[...w.chs].sort().join(', ') }));
    });
    flat.push(finalizeSum({ ...grand, chText:[...grand.chs].sort().join(', ') }));
    cmState.summaryRows = flat;
    const tight = flat.length > 30, py = tight ? '1px' : '2px', fs = tight ? '9px' : '9.5px';
    if (tbl) tbl.style.fontSize = fs;
    tbody.innerHTML = flat.map(s => {
      const isG = s.rowType === 'GRAND', isS = s.rowType === 'SUBTOTAL', isL = s.rowType === 'LEADER', dark = isG || isS;
      const bg = isG ? '#0F294A' : isS ? '#1E3A5F' : isL ? '#DBEAFE' : '#FFFFFF';
      const fg = dark ? '#FFFFFF' : isL ? '#1E3A5F' : '#1E293B';
      const bd = dark ? '#475569' : '#CBD5E1', fw = (dark || isL) ? '700' : '400';
      const bt = isG ? '2px solid #F59E0B' : `1px solid ${bd}`;
      return `<tr style="background:${bg};color:${fg};font-weight:${fw};border-top:${bt};border-bottom:1px solid ${bd};">` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:left;${isG?'color:#FCD34D;':''}">${s.wh}</td>` +
        `<td style="padding:${py} 4px;border-right:1px solid ${bd};text-align:center;">${s.chText}</td>` +
        `<td style="padding:${py} 4px;border-right:1px solid ${bd};text-align:center;${isL?'font-style:italic;':''}">${s.reg}</td>` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s.nama}</td>` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:right;font-family:monospace;">${fmtInt(s.tetap)}</td>` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:right;font-family:monospace;">${fmtInt(s.cm)}</td>` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:right;${pctStyle(s.pctCm, dark)}">${fmtPct(s.pctCm)}</td>` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:right;font-family:monospace;">${fmtInt(s.ec)}</td>` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:right;${pctStyle(s.pctEc, dark)}">${fmtPct(s.pctEc)}</td>` +
        `<td style="padding:${py} 6px;border-right:1px solid ${bd};text-align:right;font-family:monospace;">${fmtInt(s.volPack)}</td>` +
        `<td style="padding:${py} 6px;text-align:right;font-family:monospace;">${s.dropsize.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})}</td></tr>`;
    }).join('');
    setCmEcDataButtonsEnabled(true);
  }

  function formatCmCell(col, row) {
    const val = row[col.key];
    if (col.type === 'reg') return row._isUnregEntity ? `<span title="Region / NIK belum terdaftar" class="inline-flex items-center gap-0.5 font-bold text-amber-700">${val||'-'}<span class="px-0.5 rounded-xs bg-amber-100 border border-amber-300 text-[8px] leading-none">!</span></span>` : String(val || '-');
    if (col.type === 'pct') { const p = +val || 0; return `<span class="px-1 py-0.2 rounded-xs border font-bold text-[9px] ${p>=85?'bg-emerald-50 text-emerald-700 border-emerald-300':p>=65?'bg-amber-50 text-amber-800 border-amber-300':'bg-rose-50 text-rose-700 border-rose-300'}">${p}%</span>`; }
    return col.type === 'int' ? fmtInt(val) : (val !== undefined && val !== null && val !== '' ? String(val) : '-');
  }
  const buildRowHtml = (r, idx) => `<tr class="${r._isUnregEntity?'bg-amber-50/40':idx%2?'bg-slate-50/70':'bg-white'} hover:bg-blue-50/70">${CM_EC_COLUMNS.map(c => `<td style="width:${c.width};text-align:${c.align};" class="px-1 py-0.5 border-r border-slate-200 ${c.wrap?'whitespace-normal break-words leading-tight':'whitespace-nowrap'} ${c.bold?'font-bold text-slate-900':''}">${formatCmCell(c, r)}</td>`).join('')}</tr>`;
  const updateProgressBadge = () => {
    const se = document.getElementById('cmEcShowingLabel'), pe = document.getElementById('cmEcRenderProgressLabel');
    if (se) se.textContent = `(${cmState.loadedCount.toLocaleString('id-ID')} / ${cmState.filteredRecords.length.toLocaleString('id-ID')} rows loaded)`;
    if (pe) pe.textContent = (!cmState.hasQueried || !cmState.loadedCount) ? '' : cmState.renderedCount < cmState.loadedCount ? `• Tergambar ${cmState.renderedCount.toLocaleString('id-ID')} dari ${cmState.loadedCount.toLocaleString('id-ID')} baris (scroll ke bawah untuk memuat lanjutan)` : `• Seluruh ${cmState.loadedCount.toLocaleString('id-ID')} baris telah tergambar`;
  };
  function appendNextCmEcBatch(reset = false) {
    const tb = document.getElementById('cmEcTableBody'); if (!tb) return;
    if (reset) { tb.innerHTML = ''; cmState.renderedCount = 0; }
    if (cmState.loadedCount <= 0) { if (cmState.hasQueried) tb.innerHTML = `<tr><td colspan="${CM_EC_COLUMNS.length}" class="py-10 text-center text-slate-400 font-semibold">Tidak ada data sesuai filter periode yang dipilih.</td></tr>`; return updateProgressBadge(); }
    if (cmState.renderedCount >= cmState.loadedCount) return updateProgressBadge();
    const end = Math.min(cmState.loadedCount, cmState.renderedCount + BATCH_RENDER_SIZE); let html = '';
    for (let i = cmState.renderedCount; i < end; i++) html += buildRowHtml(cmState.filteredRecords[i], i);
    tb.insertAdjacentHTML('beforeend', html); cmState.renderedCount = end; updateProgressBadge();
  }
  window.onCmEcProgressiveScroll = () => { if (!cmState.isBusy && cmState.hasQueried && cmState.renderedCount < cmState.loadedCount) { const w = document.getElementById('cmEcTableScrollWrap'); if (w && w.scrollTop + w.clientHeight >= w.scrollHeight - 120) appendNextCmEcBatch(false); } };
  const updateTableAndRender = (resetTop = true, done = null) => { syncCmEcAddInquiryBtnState(); const w = document.getElementById('cmEcTableScrollWrap'); if (resetTop && w) w.scrollTop = 0; appendNextCmEcBatch(resetTop); done?.(); };

  window.runCmEcReportInquiry = async (appendMore = false) => {
    if (cmState.isBusy) return; injectCmEcSection();
    const fFrom = (document.getElementById('cmEcFilterDateFrom')?.value || '').trim(), fTo = (document.getElementById('cmEcFilterDateTo')?.value || '').trim();
    if (!cmState.selectedMonths.size && !fFrom && !fTo) return typeof showToast === 'function' && showToast('Pilih filter periode (Month atau Start/End Date) terlebih dahulu!', 'warning');
    window.closeCmEcSummaryModal(); const mp = document.getElementById('cmEcMonthPanel'); if (mp) { mp.classList.add('hidden'); mp.classList.remove('flex'); }
    const lbl = document.getElementById('cmEcInquiryLabel');
    showCmEcLoadingOverlay(true, appendMore ? 'Loading Additional Rows...' : 'Loading CM EC Report from Cloudflare D1 & R2...');
    if (lbl) lbl.textContent = 'Retrieving...'; await new Promise(r => requestAnimationFrame(r));
    try {
      if (appendMore) { cmState.loadedCount = Math.min(cmState.filteredRecords.length, cmState.loadedCount + cmState.pageSize); await new Promise(r => requestAnimationFrame(r)); return updateTableAndRender(false, () => showCmEcLoadingOverlay(false)); }
      const targetYms = cmState.selectedMonths.size ? [...cmState.selectedMonths] : getMonthsInRange(fFrom, fTo);
      await fetchCmEcHybrid(targetYms);
      const fAmo = document.getElementById('cmEcFilterAmo')?.value || 'ALL', fWh = document.getElementById('cmEcFilterWh')?.value || 'ALL', fReg = document.getElementById('cmEcFilterReg')?.value || 'ALL', fCh = document.getElementById('cmEcFilterCh')?.value || 'ALL';
      cmState.filteredRecords = cmState.rawRecords.filter(r =>
        (fAmo === 'ALL' || r['Amo'] === fAmo) && (fWh === 'ALL' || r['Wh'] === fWh) && (fReg === 'ALL' || r['Region Code'] === fReg) && (fCh === 'ALL' || r._chGroup === fCh) &&
        (!cmState.selectedMonths.size || cmState.selectedMonths.has(r._ym)) && (!fFrom || !r._isoDate || r._isoDate >= fFrom) && (!fTo || !r._isoDate || r._isoDate <= fTo)
      ).sort((a, b) => { const dA = a._isoDate || '', dB = b._isoDate || ''; return dA === dB ? 0 : !dA ? 1 : !dB ? -1 : dB.localeCompare(dA); });
      cmState.hasQueried = true; cmState.loadedCount = Math.min(cmState.filteredRecords.length, cmState.pageSize);
      buildAndRenderSummaryTable(cmState.filteredRecords); updateTableAndRender(true, () => showCmEcLoadingOverlay(false));
    } catch (err) { showCmEcLoadingOverlay(false); typeof showToast === 'function' && showToast('Gagal memuat CM EC Report: ' + err.message, 'error'); }
    finally { if (cmState.isBusy) showCmEcLoadingOverlay(false); if (lbl) lbl.textContent = 'Inquiry'; }
  };

  window.resetCmEcReportState = () => {
    if (cmState.isBusy) return;
    cmState.filteredRecords = []; cmState.summaryRows = []; cmState.loadedCount = 0; cmState.renderedCount = 0; cmState.hasQueried = false; cmState.selectedMonths.clear(); updateCmEcMonthButtonLabel();
    ['cmEcFilterAmo','cmEcFilterWh','cmEcFilterReg','cmEcFilterCh'].forEach(id => { const el = document.getElementById(id); if (el) el.value = 'ALL'; });
    ['cmEcFilterDateFrom','cmEcFilterDateTo'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    window.closeCmEcSummaryModal(); window.closeCmEcUploadPwdModal(); setCmEcDataButtonsEnabled(false); syncCmEcAddInquiryBtnState();
    const dw = document.getElementById('cmEcDetailSectionWrap'); if (dw) { dw.classList.add('hidden'); dw.classList.remove('flex'); }
    const pb = document.getElementById('cmEcPeriodPromptBox'); if (pb) { pb.classList.remove('hidden'); pb.style.display = 'flex'; }
    updateProgressBadge();
  };

  const sumCsvLines = () => [['WH','CH','REGION','NAMA / LEADER','Outlet Tetap','CM','%CM','EC','%EC','Vol Pack','Dropsize'].join(','), ...cmState.summaryRows.map(s => [`"${(s.wh||'').replace(/"/g,'""')}"`, `"${s.chText||''}"`, `"${(s.reg||'').replace(/"/g,'""')}"`, `"${(s.nama||'').replace(/"/g,'""')}"`, Math.round(s.tetap), Math.round(s.cm), `"${s.pctCm.toFixed(1)}%"`, Math.round(s.ec), `"${s.pctEc.toFixed(1)}%"`, Math.round(s.volPack), s.dropsize.toFixed(1)].join(','))];
  window.exportCmEcSummaryCsv = () => {
    if (!cmState.summaryRows.length) return typeof showToast === 'function' && showToast('Tidak ada data Summarize untuk di-export.', 'warning');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + sumCsvLines().join('\n')], { type:'text/csv;charset=utf-8;' })); a.download = `CM_EC_Summary_${new Date().toISOString().slice(0,10)}.csv`; a.click();
  };
  window.exportCmEcReportCsv = () => {
    if (cmState.isBusy) return;
    if (!cmState.hasQueried || !cmState.filteredRecords.length) return typeof showToast === 'function' && showToast('Pilih periode dan klik Inquiry terlebih dahulu sebelum export Excel.', 'warning');
    const dLines = [CM_EC_COLUMNS.map(c => c.label).join(','), ...cmState.filteredRecords.map(r => CM_EC_COLUMNS.map(c => `"${String(c.type==='pct'?r._strikeRate+'%':(r[c.key]??'')).replace(/"/g,'""')}"`).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + [...sumCsvLines(), '', ...dLines].join('\n')], { type:'text/csv;charset=utf-8;' })); a.download = `CM_EC_Report_${new Date().toISOString().slice(0,10)}.csv`; a.click();
  };

  window.mountCmEcReportView = async () => {
    injectCmEcSection();
    const mainEl = document.querySelector('#appShell main'); if (mainEl) { mainEl.classList.remove('overflow-y-auto'); mainEl.classList.add('overflow-hidden','relative'); }
    document.querySelectorAll('#appShell main > section').forEach(s => { s.classList.add('hidden'); s.classList.remove('flex'); });
    const sec = document.getElementById('tab-cmecreport'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = 'Report MNT. > CM EC Report';
    window.resetCmEcReportState(); ensureMonthMeta(true).catch(() => {});
  };
})();