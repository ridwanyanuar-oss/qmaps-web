// =========================================================================
// QMAPS MODULE: PROGRAM DETAIL VIEW (#tab-salesdetail) — STANDALONE qmaps-server
// File: qmaps/js/program-detail-view.js
// =========================================================================
(function () {
  if (window.__QMAPS_PROGRAM_VIEW_LOADED__) return;
  window.__QMAPS_PROGRAM_VIEW_LOADED__ = true;

  const API_ENDPOINT = '/api/program_detail', SYNC_TOKEN = 'QMAPS_SYNC_2027', SD_BATCH_LIMIT = 5000, SD_RENDER_BATCH = 50;
  let sdHeaders = [], sdAllLoadedRows = [], sdAllLoadedUniqIds = [], sdLoadedRows = [], sdLoadedUniqIds = [];
  let sdRenderedCount = 0, sdTotalMatched = 0, sdHasMore = false, sdFilterOptionsLoaded = false;
  let pdEditingUniqId = null, pdEditingRowIndex = -1, pdEditInitialSnapshot = '';

  const SD_MULTI_FILTERS = {
    amo: { id:'sdFilterAmo', label:'AMO', options:[], selected:new Set(), search:'', colCands:['AMO'] },
    wh: { id:'sdFilterWh', label:'WH', options:[], selected:new Set(), search:'', colCands:['WH','WAREHOUSE'] },
    region: { id:'sdFilterRegion', label:'REGION', options:[], selected:new Set(), search:'', colCands:['REGION','REG'] },
    salesMan: { id:'sdFilterSalesMan', label:'SALESMAN', options:[], selected:new Set(), search:'', colCands:['USERNAME','SALESMAN','NAMASR','NIK'] },
    custId: { id:'sdFilterCustId', label:'CUSTOMER', options:[], selected:new Set(), search:'', colCands:['CUSTOMER','CUSTID','CUSTOMERCODE'] },
    custName: { id:'sdFilterCustName', label:'COMPANY', options:[], selected:new Set(), search:'', colCands:['COMPANY','CUSTNAME','CUSTOMERNAME'] },
    program: { id:'sdFilterProgram', label:'PROGRAM', options:[], selected:new Set(), search:'', colCands:['PROGRAMNAME','PROGRAM'] },
    reward: { id:'sdFilterReward', label:'LOYALTY', options:[], selected:new Set(), search:'', colCands:['GIMMICKNAME','REWARD','LOYALTY'] }
  };

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const normHeader = h => String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const getSdColWidth = h => {
    const k = normHeader(h);
    if (k === 'TIMESTAMP' || k.includes('TIMESTAMP')) return 132;
    if (['DATE','TANGGAL','SALESDATE'].includes(k)) return 76;
    if (k === 'AMO') return 74;
    if (['WH','WAREHOUSE'].includes(k)) return 94;
    if (['REGION','REG'].includes(k)) return 48;
    if (k === 'NIK') return 68;
    if (['USERNAME','SALESMAN','NAMASR'].includes(k)) return 118;
    if (['CUSTOMER','CUSTID','CUSTOMERCODE'].includes(k)) return 74;
    if (['COMPANY','CUSTNAME','CUSTOMERNAME'].includes(k)) return 120;
    if (['PROGRAMNAME','PROGRAM'].includes(k)) return 102;
    if (['GIMMICKNAME','REWARD','LOYALTY'].includes(k)) return 92;
    if (k.includes('QTY')) return 66;
    if (['PDF','GENERATEPDF'].includes(k) || k.includes('FOTO') || k.includes('PHOTO') || k.includes('GIFTING')) return 78;
    return 90;
  };
  const extractDriveFileId = u => { const s = String(u || '').trim(); return s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1] || s.match(/[?&]id=([a-zA-Z0-9_-]+)/)?.[1] || ''; };
  const toDirectPdfDownloadUrl = u => { const s = String(u || '').trim(), id = /drive\.google\.com/i.test(s) ? extractDriveFileId(s) : ''; return id ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}` : s; };

  function setSdEmptyStateVisible(show) {
    const em = document.getElementById('sdEmptyState'), sb = document.getElementById('sdScrollContainer');
    if (em) { em.classList.toggle('hidden', !show); em.style.display = show ? 'flex' : 'none'; }
    if (sb) sb.classList.toggle('hidden', show);
  }

  // Dropdown Multi-Select Searchable
  const buildMultiSelectHtml = k => {
    const c = SD_MULTI_FILTERS[k];
    return `<div class="relative w-full" data-sd-ms="${k}"><button type="button" id="${c.id}_btn" onclick="toggleSdMultiDropdown('${k}',event)" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800 flex items-center justify-between gap-1 text-left cursor-pointer"><span id="${c.id}_label" class="truncate">ALL</span><svg class="w-3 h-3 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/></svg></button><div id="${c.id}_panel" onclick="event.stopPropagation()" class="hidden absolute left-0 right-0 top-full mt-0.5 z-[1200] bg-white border border-slate-400 rounded-xs shadow-lg p-1.5 min-w-[190px]"><input type="text" id="${c.id}_search" placeholder="Cari ${esc(c.label)}..." oninput="filterSdMultiOptions('${k}',this.value)" onkeyup="if(event.key==='Enter'){window.closeAllSdMultiDropdowns();window.runSalesDetailInquiry(false);}" class="w-full px-1.5 py-0.5 mb-1 text-[10px] border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500"/><div class="flex items-center justify-between px-0.5 pb-1 mb-1 border-b border-slate-200 text-[9.5px] font-bold"><button type="button" onclick="selectAllSdMulti('${k}')" class="text-sky-700 hover:underline cursor-pointer">Pilih Semua</button><button type="button" onclick="clearSdMulti('${k}')" class="text-rose-600 hover:underline cursor-pointer">ALL / Clear</button></div><div id="${c.id}_list" class="max-h-44 overflow-y-auto space-y-0.5 text-[10px]"></div></div></div>`;
  };
  function updateSdMultiLabel(k) {
    const c = SD_MULTI_FILTERS[k], l = document.getElementById(`${c.id}_label`); if (!l) return;
    if (!c.selected.size) { const q = String(c.search || '').trim(); l.textContent = q ? `"${q}"` : 'ALL'; l.title = q ? `Pencarian manual: ${q}` : 'ALL'; }
    else if (c.selected.size === 1) { const ok = [...c.selected][0], t = c.options.find(o => o.key === ok)?.label || ok; l.textContent = t; l.title = t; }
    else { l.textContent = `${c.selected.size} dipilih`; l.title = c.options.filter(o => c.selected.has(o.key)).map(o => o.label).join(', '); }
  }
  function renderSdMultiOptions(k) {
    const c = SD_MULTI_FILTERS[k], le = document.getElementById(`${c.id}_list`); if (!le) return;
    const q = String(c.search || '').trim().toUpperCase(), vis = q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.includes(q)) : c.options;
    le.innerHTML = vis.length ? vis.map(o => `<label class="flex items-center gap-1.5 px-1 py-0.5 rounded-xs hover:bg-slate-100 cursor-pointer select-none"><input type="checkbox" ${c.selected.has(o.key)?'checked':''} onchange="onSdMultiCheckChange('${k}','${esc(o.key)}',this.checked)" class="cursor-pointer shrink-0"/><span class="truncate" title="${esc(o.label)}">${esc(o.label)}</span></label>`).join('') : '<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>';
  }
  function populateSdMultiFilter(k, vals, merge = false) {
    const c = SD_MULTI_FILTERS[k]; if (!c) return;
    const isU = k === 'region', um = new Map();
    if (merge) c.options.forEach(o => um.set(o.key, o.label));
    (vals || []).forEach(v => { const s = String(v || '').trim(); if (s && s !== '-' && s !== '0') { const key = s.toUpperCase(); if (!um.has(key)) um.set(key, isU ? key : s); } });
    c.options = [...um.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([key, label]) => ({ key, label }));
    for (const key of [...c.selected]) if (!um.has(key)) c.selected.delete(key);
    updateSdMultiLabel(k); renderSdMultiOptions(k);
  }
  function populateRowBasedMultiFilters(rows) {
    if (!rows?.length || !sdHeaders.length) return;
    ['salesMan','custId','custName'].forEach(k => { const ci = sdHeaders.findIndex(h => SD_MULTI_FILTERS[k].colCands.includes(normHeader(h))); if (ci >= 0) populateSdMultiFilter(k, rows.map(r => r[ci] ?? ''), true); });
  }
  window.closeAllSdMultiDropdowns = () => Object.values(SD_MULTI_FILTERS).forEach(c => document.getElementById(`${c.id}_panel`)?.classList.add('hidden'));
  window.toggleSdMultiDropdown = (k, e) => { e?.stopPropagation(); const c = SD_MULTI_FILTERS[k], p = c && document.getElementById(`${c.id}_panel`); if (!p) return; const hid = p.classList.contains('hidden'); window.closeAllSdMultiDropdowns(); if (hid) { p.classList.remove('hidden'); document.getElementById(`${c.id}_search`)?.focus(); } };
  window.filterSdMultiOptions = (k, t) => { const c = SD_MULTI_FILTERS[k]; if (c) { c.search = String(t || ''); updateSdMultiLabel(k); renderSdMultiOptions(k); } };
  window.onSdMultiCheckChange = (k, key, chk) => { const c = SD_MULTI_FILTERS[k]; if (c) { chk ? c.selected.add(key) : c.selected.delete(key); updateSdMultiLabel(k); } };
  window.selectAllSdMulti = k => { const c = SD_MULTI_FILTERS[k]; if (!c) return; const q = String(c.search || '').trim().toUpperCase(); (q ? c.options.filter(o => o.label.toUpperCase().includes(q) || o.key.includes(q)) : c.options).forEach(o => c.selected.add(o.key)); updateSdMultiLabel(k); renderSdMultiOptions(k); };
  window.clearSdMulti = k => { const c = SD_MULTI_FILTERS[k]; if (!c) return; c.selected.clear(); c.search = ''; const s = document.getElementById(`${c.id}_search`); if (s) s.value = ''; updateSdMultiLabel(k); renderSdMultiOptions(k); };
  document.addEventListener('click', () => window.closeAllSdMultiDropdowns());

  function applyClientMultiFilters(rows, uniqIds) {
    const colIdx = {}; Object.keys(SD_MULTI_FILTERS).forEach(k => { colIdx[k] = sdHeaders.findIndex(h => SD_MULTI_FILTERS[k].colCands.includes(normHeader(h))); });
    const outRows = [], outIds = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || []; let ok = true;
      for (const k of Object.keys(SD_MULTI_FILTERS)) {
        const c = SD_MULTI_FILTERS[k], ci = colIdx[k]; if (ci < 0) continue;
        const v = String(r[ci] ?? '').trim().toUpperCase();
        if (c.selected.size > 0) { if (!c.selected.has(v)) { ok = false; break; } }
        else if (['salesMan','custId','custName'].includes(k)) { const q = String(c.search || '').trim().toUpperCase(); if (q && !v.includes(q)) { ok = false; break; } }
      }
      if (ok) { outRows.push(r); outIds.push(uniqIds[i]); }
    }
    return { rows: outRows, uniqIds: outIds };
  }

  function applyFilterOptions(fo) {
    if (!fo) return;
    ['amo','wh','region','program','reward'].forEach(k => populateSdMultiFilter(k, fo[k] || []));
    if (Array.isArray(fo.salesman)) populateSdMultiFilter('salesMan', fo.salesman);
    if (Array.isArray(fo.custId)) populateSdMultiFilter('custId', fo.custId);
    if (Array.isArray(fo.custName)) populateSdMultiFilter('custName', fo.custName);
    sdFilterOptionsLoaded = true;
  }

  async function preloadProgramFilterOptions(force = false) {
    if (sdFilterOptionsLoaded && !force) return;
    try {
      const r = await fetch(`${API_ENDPOINT}?offset=0&limit=1&_t=${Date.now()}`, { cache:'no-store' }); if (!r.ok) return;
      const res = await r.json();
      if (res?.success) { if (Array.isArray(res.headers) && res.headers.length && !sdHeaders.length) sdHeaders = res.headers; applyFilterOptions(res.filterOptions); }
    } catch (e) { console.warn('[ProgramDetail] Gagal memuat opsi filter:', e); }
  }

  function injectProgramDetailSection() {
    if (document.getElementById('tab-salesdetail')) return;
    const mainEl = document.querySelector('#appShell main') || document.body; if (!mainEl) return;
    const sec = document.createElement('section');
    sec.id = 'tab-salesdetail'; sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">📊 Program Detail View (qmaps-server)</span>
        <div class="flex items-center gap-1.5">
          <button type="button" id="sdInquiryBtn" onclick="runSalesDetailInquiry(false)" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg><span id="sdInquiryLabel">Inquiry</span></button>
          <button type="button" onclick="exportSalesDetailCsv()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
          <button type="button" id="sdPdfDownloadBtn" onclick="exportSalesDetailPdfZip()" class="px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs flex items-center gap-1"><span>Pdf</span></button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div class="bg-[#EDF2F7] border border-slate-300 rounded-xs p-1.5 grid grid-cols-1 md:grid-cols-5 gap-x-2.5 gap-y-1.5 text-[10px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">AMO</label>${buildMultiSelectHtml('amo')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">REGION</label>${buildMultiSelectHtml('region')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">CUSTOMER</label>${buildMultiSelectHtml('custId')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">PROGRAM</label>${buildMultiSelectHtml('program')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">Start Date</label><input type="date" id="sdFilterDateFrom" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800"/></div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">WH</label>${buildMultiSelectHtml('wh')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">SALESMAN</label>${buildMultiSelectHtml('salesMan')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">COMPANY</label>${buildMultiSelectHtml('custName')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">LOYALTY</label>${buildMultiSelectHtml('reward')}</div>
        <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold text-slate-700 shrink-0">End Date</label><input type="date" id="sdFilterDateTo" class="w-full px-1.5 py-0.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xs text-slate-800"/></div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]"><span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span><span>Program Detail (program_detail)</span><span id="sdShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span><span class="text-[9.5px] font-semibold text-slate-500">• Double-click baris untuk Edit</span></div>
        <div class="flex items-center gap-2 ml-auto"><span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 5,000 rows. Click "Add Inquiry" if total count is more than 5,000 rows.</span><button type="button" id="sdAddInquiryBtn" disabled onclick="runSalesDetailInquiry(true)" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">Additional Inquiry (+5,000)</button></div>
      </div>
      <div style="position:relative;flex:1;min-height:260px;" class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="sdEmptyState" style="position:absolute;top:0;left:0;right:0;bottom:0;z-index:15;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#ffffff;pointer-events:none;user-select:none;text-align:center;padding:16px;">
          <img src="assets/inquiry.gif" alt="Inquiry" onerror="if(!this.dataset.f){this.dataset.f='1';this.src='/assets/inquiry.gif';}else if(this.dataset.f==='1'){this.dataset.f='2';this.src='qmaps/assets/inquiry.gif';}" style="width:150px;max-width:45vw;height:auto;object-fit:contain;margin:0 auto 10px auto;display:block;"/>
          <div style="font-size:13px;font-weight:800;color:#2B547E;margin-bottom:4px;">📅 Filter Periode Wajib Dipilih</div>
          <p style="font-size:11px;color:#64748b;max-width:420px;line-height:1.45;margin:0;">Silakan tentukan <b>Start Date</b> / <b>End Date</b> terlebih dahulu, kemudian klik tombol <b>Inquiry</b> untuk menampilkan tabel rincian program detail dari <b>qmaps-server</b>.</p>
        </div>
        <div id="sdLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div><span class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Program Detail...</span>
          <div class="w-56 space-y-1 text-center"><div class="flex items-center justify-between text-[10px] font-mono font-extrabold"><span id="sdLoadingRowCounter" class="text-slate-700">0 / 5.000 rows</span><span id="sdLoadingPercentText" class="text-[#0284C7]">0%</span></div><div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70"><div id="sdLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div></div></div>
        </div>
        <div id="sdScrollContainer" onscroll="onSalesDetailScroll()" class="hidden w-full h-full overflow-x-auto overflow-y-auto"><table id="salesDetailTable" class="table-fixed border-collapse text-[10px] whitespace-nowrap"><thead id="salesDetailTableHead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead><tbody id="salesDetailTableBody" class="divide-y divide-slate-200 text-slate-700 bg-white"></tbody></table></div>
      </div>
      <div id="pdEditModal" onclick="closeProgramDetailEditModal()" class="hidden fixed inset-0 z-[1450] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4"><div onclick="event.stopPropagation()" class="w-full max-w-3xl bg-white border border-slate-400 rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"><div class="px-3.5 py-2 bg-[#1E3A5F] text-white flex items-center justify-between shrink-0"><span id="pdEditModalTitle" class="text-[12px] font-extrabold">✏️ Edit Program Detail</span><button type="button" onclick="closeProgramDetailEditModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">✕</button></div><div id="pdEditFieldsWrap" class="p-3.5 bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] overflow-y-auto"></div><div class="px-3.5 py-2.5 bg-[#E9EEF4] border-t border-slate-300 flex items-center justify-between gap-2 shrink-0"><span class="text-[10px] text-slate-500 font-semibold">Ubah data terlebih dahulu untuk mengaktifkan tombol Save.</span><div class="flex items-center gap-2"><button type="button" onclick="closeProgramDetailEditModal()" class="px-3 py-1 bg-white border border-slate-300 rounded-xs text-[11px] font-bold text-slate-700 cursor-pointer">Cancel</button><button type="button" id="pdEditSaveBtn" disabled onclick="saveProgramDetailEditModal()" class="px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors">💾 Save</button></div></div></div></div>`;
    mainEl.appendChild(sec);
  }

  // Modal Edit Helpers
  const getPdEditSnapshot = () => JSON.stringify([...document.querySelectorAll('#pdEditFieldsWrap [data-pd-col]')].map(el => String(el.value ?? '').trim()));
  const setPdEditSaveEnabled = on => { const b = document.getElementById('pdEditSaveBtn'); if (b) { b.disabled = !on; b.className = on ? 'px-3.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white rounded-xs text-[11px] font-bold cursor-pointer transition-colors' : 'px-3.5 py-1 bg-slate-300 text-slate-500 rounded-xs text-[11px] font-bold cursor-not-allowed transition-colors'; } };
  window.checkProgramDetailEditDirty = () => { const d = pdEditInitialSnapshot !== '' && getPdEditSnapshot() !== pdEditInitialSnapshot; setPdEditSaveEnabled(d); return d; };
  window.openProgramDetailEditModal = idx => {
    const row = sdLoadedRows[idx], uid = sdLoadedUniqIds[idx];
    if (!row || !uid) return typeof showToast === 'function' && showToast('ID baris tidak ditemukan. Pastikan worker.js sudah diperbarui dan di-deploy.', 'warning');
    pdEditingUniqId = uid; pdEditingRowIndex = idx;
    const te = document.getElementById('pdEditModalTitle'), w = document.getElementById('pdEditFieldsWrap'), m = document.getElementById('pdEditModal');
    if (te) te.textContent = `✏️ Edit Program Detail (#${idx + 1})`;
    if (w) w.innerHTML = sdHeaders.map((h, ci) => { const isQ = /qty/i.test(String(h)); return `<div><label class="block font-bold text-slate-700 mb-0.5">${esc(h)}</label><input type="${isQ?'number':'text'}" ${isQ?'step="any"':''} data-pd-col="${ci}" value="${esc(row[ci] ?? '')}" oninput="checkProgramDetailEditDirty()" onchange="checkProgramDetailEditDirty()" class="w-full px-2 py-1 bg-white border ${isQ?'border-sky-400 font-bold':'border-slate-300'} rounded-xs text-slate-800"/></div>`; }).join('');
    pdEditInitialSnapshot = getPdEditSnapshot(); setPdEditSaveEnabled(false); if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
  };
  window.closeProgramDetailEditModal = () => { pdEditingUniqId = null; pdEditingRowIndex = -1; pdEditInitialSnapshot = ''; setPdEditSaveEnabled(false); const m = document.getElementById('pdEditModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
  window.saveProgramDetailEditModal = async () => {
    if (!pdEditingUniqId || !window.checkProgramDetailEditDirty()) return;
    const rawRow = []; document.querySelectorAll('#pdEditFieldsWrap [data-pd-col]').forEach(el => { rawRow[+el.getAttribute('data-pd-col')] = String(el.value ?? '').trim(); });
    const ei = pdEditingRowIndex, eid = pdEditingUniqId; setPdEditSaveEnabled(false);
    try {
      const resp = await fetch(`${API_ENDPOINT}/${encodeURIComponent(eid)}`, { method:'PUT', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ headers:sdHeaders, rawRow }) });
      const res = await resp.json(); if (!resp.ok || !res.success) throw new Error(res.message || `HTTP ${resp.status}`);
      if (ei >= 0 && sdLoadedRows[ei]) { sdLoadedRows[ei] = rawRow; const ai = sdAllLoadedUniqIds.indexOf(eid); if (ai >= 0) sdAllLoadedRows[ai] = rawRow; window.renderSalesDetailTable(false); }
      window.closeProgramDetailEditModal(); window.dispatchEvent(new CustomEvent('qmaps:stock-reservation-updated'));
      typeof showToast === 'function' && showToast('Data Program Detail diperbarui & stok tersinkron otomatis!', 'success');
    } catch (err) { typeof showToast === 'function' && showToast('Gagal menyimpan: ' + err.message, 'error'); window.checkProgramDetailEditDirty(); }
  };

  function updateAddInquiryButtonState() {
    const ab = document.getElementById('sdAddInquiryBtn'), se = document.getElementById('sdShowingLabel');
    if (se) se.textContent = sdRenderedCount < sdLoadedRows.length ? `(tampil ${sdRenderedCount.toLocaleString('id-ID')} / ${sdLoadedRows.length.toLocaleString('id-ID')} rows • scroll untuk muat lagi)` : `(${sdLoadedRows.length.toLocaleString('id-ID')} / ${sdTotalMatched.toLocaleString('id-ID')} rows loaded)`;
    if (!ab) return;
    if (sdHasMore) { ab.disabled = false; ab.textContent = `Additional Inquiry (+${Math.min(SD_BATCH_LIMIT, sdTotalMatched - sdAllLoadedRows.length).toLocaleString('id-ID')})`; ab.className = 'px-2.5 py-0.5 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-600 text-[10px] font-bold rounded-xs cursor-pointer transition-colors shrink-0 shadow-2xs'; }
    else { ab.disabled = true; ab.textContent = 'Additional Inquiry'; ab.className = 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0'; }
  }
  function updateSdRealProgress(cur, tot, txt = '') {
    const st = Math.max(1, +tot || SD_BATCH_LIMIT), sc = Math.min(st, Math.max(0, +cur || 0)), pct = Math.min(100, Math.max(0, Math.round((sc / st) * 100)));
    const l = document.querySelector('#sdLoadingOverlay > span'), c = document.getElementById('sdLoadingRowCounter'), p = document.getElementById('sdLoadingPercentText'), b = document.getElementById('sdLoadingProgressBar');
    if (l && txt) l.textContent = txt; if (c) c.textContent = `${sc.toLocaleString('id-ID')} / ${st.toLocaleString('id-ID')} rows`; if (p) p.textContent = `${pct}%`; if (b) b.style.width = `${pct}%`;
  }
  function setSdInquiryState(on) {
    const b = document.getElementById('sdInquiryBtn'), a = document.getElementById('sdAddInquiryBtn'), o = document.getElementById('sdLoadingOverlay');
    if (b) { b.disabled = on; b.classList.toggle('bg-[#DC2626]', on); b.classList.toggle('text-[#FACC15]', on); b.classList.toggle('bg-[#4A5568]', !on); b.classList.toggle('text-white', !on); }
    if (a && on) a.disabled = true; if (o) { o.classList.toggle('hidden', !on); o.classList.toggle('flex', on); }
  }

  window.resetSalesDetailState = () => {
    sdAllLoadedRows = []; sdAllLoadedUniqIds = []; sdLoadedRows = []; sdLoadedUniqIds = []; sdRenderedCount = 0; sdTotalMatched = 0; sdHasMore = false; sdHeaders = []; sdFilterOptionsLoaded = false;
    Object.keys(SD_MULTI_FILTERS).forEach(k => clearSdMulti(k)); setSdEmptyStateVisible(true);
  };
  window.openSalesDetailView = async () => {
    injectProgramDetailSection(); window.closeOrgTableModule?.(); window.closeOrgChartModule?.();
    ['tab-mymenu-viewer','tab-database','tab-salesreport','tab-depstock','tab-distdetail','tab-product-mnt'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    ['utama','customer','laporan','profile'].forEach(t => document.getElementById(`tab-${t}`)?.classList.add('hidden'));
    const sec = document.getElementById('tab-salesdetail'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SMSRA003M1] Program Detail View';
    const today = new Date().toISOString().slice(0, 10), f = document.getElementById('sdFilterDateFrom'), t = document.getElementById('sdFilterDateTo');
    if (f && !f.value) f.value = today; if (t && !t.value) t.value = today;
    setSdEmptyStateVisible(sdLoadedRows.length === 0); updateAddInquiryButtonState(); await preloadProgramFilterOptions(true);
  };

  const getSingleApiParam = (k, fb = 'ALL') => { const c = SD_MULTI_FILTERS[k]; return c.selected.size === 1 ? [...c.selected][0] : (fb === '' && c.selected.size === 0 ? String(c.search || '').trim() : fb); };

  window.runSalesDetailInquiry = async (isAppend = false) => {
    window.closeAllSdMultiDropdowns();
    const df = (document.getElementById('sdFilterDateFrom')?.value || '').trim(), dt = (document.getElementById('sdFilterDateTo')?.value || '').trim();
    if (!df && !dt) { setSdEmptyStateVisible(true); return typeof showToast === 'function' && showToast('Silakan tentukan Start Date / End Date terlebih dahulu.', 'warning'); }
    if (!isAppend) { sdAllLoadedRows = []; sdAllLoadedUniqIds = []; sdLoadedRows = []; sdLoadedUniqIds = []; sdRenderedCount = 0; sdTotalMatched = 0; sdHasMore = false; }
    const off = isAppend ? sdAllLoadedRows.length : 0, est = isAppend && sdTotalMatched > 0 ? Math.min(sdTotalMatched, off + SD_BATCH_LIMIT) : (off + SD_BATCH_LIMIT);
    setSdEmptyStateVisible(false); setSdInquiryState(true); updateSdRealProgress(off, est, 'Menghubungi qmaps-server...');
    try {
      const q = new URLSearchParams({ amo:getSingleApiParam('amo','ALL'), wh:getSingleApiParam('wh','ALL'), region:getSingleApiParam('region','ALL'), salesMan:getSingleApiParam('salesMan',''), program:getSingleApiParam('program','ALL'), reward:getSingleApiParam('reward','ALL'), custId:getSingleApiParam('custId',''), custName:getSingleApiParam('custName',''), dateFrom:df, dateTo:dt, offset:String(off), limit:String(SD_BATCH_LIMIT), _t:String(Date.now()) });
      updateSdRealProgress(off + Math.round((est - off) * 0.4), est, 'Menarik data dari program_detail (qmaps-server)...');
      const resp = await fetch(`${API_ENDPOINT}?${q}`, { cache:'no-store' }); if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const res = await resp.json(); if (!res?.success) return typeof showToast === 'function' && showToast(res?.message || 'Gagal menarik data Program Detail dari qmaps-server.', 'error');
      if (Array.isArray(res.headers) && res.headers.length) sdHeaders = res.headers;
      applyFilterOptions(res.filterOptions);
      sdAllLoadedRows = sdAllLoadedRows.concat(Array.isArray(res.rows) ? res.rows : []);
      sdAllLoadedUniqIds = sdAllLoadedUniqIds.concat(Array.isArray(res.uniqIds) ? res.uniqIds : []);
      populateRowBasedMultiFilters(sdAllLoadedRows);
      const fil = applyClientMultiFilters(sdAllLoadedRows, sdAllLoadedUniqIds); sdLoadedRows = fil.rows; sdLoadedUniqIds = fil.uniqIds;
      sdTotalMatched = Number(res.totalMatched) || sdAllLoadedRows.length; sdHasMore = Boolean(res.hasMore);
      const cw = sdHeaders.map(getSdColWidth), tbl = document.getElementById('salesDetailTable'), th = document.getElementById('salesDetailTableHead');
      if (tbl) tbl.style.width = `${36 + cw.reduce((a, b) => a + b, 0)}px`;
      if (th) th.innerHTML = `<tr><th style="width:36px;min-width:36px;max-width:36px;" class="border-r border-slate-300 px-1 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1] align-middle">No</th>${sdHeaders.map((h, i) => `<th style="width:${cw[i]}px;min-width:${cw[i]}px;max-width:${cw[i]}px;" class="border-r border-slate-300 px-1.5 py-1.5 text-center whitespace-normal break-words leading-tight align-middle" title="${esc(h)}">${esc(h)}</th>`).join('')}</tr>`;
      if (!isAppend) { const sb = document.getElementById('sdScrollContainer'); if (sb) sb.scrollTop = 0; sdRenderedCount = 0; }
      window.renderSalesDetailTable(!isAppend); updateAddInquiryButtonState();
      updateSdRealProgress(sdAllLoadedRows.length, Math.max(1, sdAllLoadedRows.length), 'Selesai!'); await new Promise(r => setTimeout(r, 100));
      typeof showToast === 'function' && showToast(sdHasMore ? `Menampilkan ${sdLoadedRows.length.toLocaleString('id-ID')} baris tersaring. Klik "Additional Inquiry" untuk 5.000 baris berikutnya.` : `Total ${sdLoadedRows.length.toLocaleString('id-ID')} baris program berhasil dimuat.`, sdHasMore ? 'info' : 'success');
    } catch (err) { typeof showToast === 'function' && showToast('Error: ' + err.message, 'error'); }
    finally { setSdInquiryState(false); }
  };

  function buildSdRowHtml(i, cw) {
    const r = sdLoadedRows[i] || []; let cells = '';
    for (let ci = 0; ci < sdHeaders.length; ci++) {
      const vs = String(r[ci] ?? ''), hn = String(sdHeaders[ci] || '').trim().toUpperCase(), w = cw[ci], isL = /^https?:\/\//i.test(vs.trim()), isTs = normHeader(sdHeaders[ci]).includes('TIMESTAMP');
      cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-1.5 py-0.5 ${isTs?'whitespace-nowrap':'truncate'} text-slate-700" title="${esc(vs || '-')}">${isL ? `<a href="${esc(vs.trim())}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="text-blue-600 underline">${(hn==='PDF'||hn==='GENERATEPDF')?'Lihat PDF':'Lihat Foto'}</a>` : esc(vs || '-')}</td>`;
    }
    return `<tr ondblclick="openProgramDetailEditModal(${i})" class="bg-white hover:bg-slate-50 cursor-pointer" title="Double-click untuk Edit"><td style="width:36px;min-width:36px;max-width:36px;" class="border-r border-slate-200 px-1 py-0.5 text-center sticky left-0 z-10 bg-white font-semibold text-slate-600">${i + 1}</td>${cells}</tr>`;
  }
  function appendNextSdRows(batch = SD_RENDER_BATCH) {
    const tb = document.getElementById('salesDetailTableBody'); if (!tb || sdRenderedCount >= sdLoadedRows.length) return;
    document.getElementById('sdLazySentinel')?.remove();
    const cw = sdHeaders.map(getSdColWidth), end = Math.min(sdLoadedRows.length, sdRenderedCount + batch); let html = '';
    for (let i = sdRenderedCount; i < end; i++) html += buildSdRowHtml(i, cw);
    sdRenderedCount = end; if (html) tb.insertAdjacentHTML('beforeend', html);
    if (sdRenderedCount < sdLoadedRows.length) tb.insertAdjacentHTML('beforeend', `<tr id="sdLazySentinel"><td colspan="${(sdHeaders.length || 1) + 1}" class="py-2 text-center text-[10px] font-semibold text-slate-500 bg-white">Scroll ke bawah untuk menampilkan 50 baris berikutnya (${(sdLoadedRows.length - sdRenderedCount).toLocaleString('id-ID')} baris tersisa)...</td></tr>`);
    updateAddInquiryButtonState();
  }
  window.onSalesDetailScroll = () => { const sb = document.getElementById('sdScrollContainer'); if (sb && sdRenderedCount < sdLoadedRows.length && sb.scrollTop + sb.clientHeight >= sb.scrollHeight - 160) appendNextSdRows(SD_RENDER_BATCH); };
  window.renderSalesDetailTable = (reset = true) => {
    const tb = document.getElementById('salesDetailTableBody'); if (!tb) return;
    if (!sdLoadedRows.length) { sdRenderedCount = 0; tb.innerHTML = `<tr><td colspan="${(sdHeaders.length || 1) + 1}" class="py-10 text-center text-slate-400">Tidak ada data program di qmaps-server yang cocok dengan filter.</td></tr>`; return; }
    const keep = reset ? SD_RENDER_BATCH : Math.max(SD_RENDER_BATCH, sdRenderedCount); tb.innerHTML = ''; sdRenderedCount = 0; appendNextSdRows(keep);
  };

  window.exportSalesDetailCsv = async () => {
    if (!sdLoadedRows.length) return typeof showToast === 'function' && showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
    if (typeof XLSX === 'undefined') await window.loadExternalScriptOnce?.('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    if (typeof XLSX === 'undefined') return;
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No', ...sdHeaders], ...sdLoadedRows.map((r, i) => [i + 1, ...sdHeaders.map((_, ci) => r[ci] ?? '')])]), 'Program_Detail');
    XLSX.writeFile(wb, `Program_Detail_${sdLoadedRows.length}_rows_${new Date().toISOString().slice(0, 10)}.xlsx`);
    typeof showToast === 'function' && showToast(`File Excel (${sdLoadedRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
  };

  window.exportSalesDetailPdfZip = async () => {
    if (!sdLoadedRows.length) return typeof showToast === 'function' && showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
    if (typeof JSZip === 'undefined') await window.loadExternalScriptOnce?.('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    if (typeof JSZip === 'undefined') return;
    const n = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
    let pdfIdx = sdHeaders.findIndex(h => ['PDF','GENERATEPDF'].includes(n(h))); if (pdfIdx === -1 && sdHeaders.length > 16) pdfIdx = 16;
    if (pdfIdx === -1) return typeof showToast === 'function' && showToast('Kolom "Pdf" / "generatepdf" tidak ditemukan pada tabel.', 'error');
    const find = (ex, sub) => { const i = sdHeaders.findIndex(h => ex.includes(n(h))); return i >= 0 ? i : sdHeaders.findIndex(h => sub.some(x => n(h).includes(x))); };
    const dateIdx = find(['DATE','TANGGAL','SALESDATE','TIMESTAMP'], ['DATE','TANGGAL']), whIdx = find(['WH','WAREHOUSE'], ['WH']), regIdx = find(['REGION','REG','REGIONCODE'], ['REGION']), idIdx = find(['CUSTOMER','IDCUST','CUSTID','CUSTOMERCODE','ID'], ['UNIQID']);
    const san = (v, fb) => String(v || '').trim().replace(/[\\/:*?"<>|]/g, '-') || fb, used = new Set(), items = [];
    sdLoadedRows.forEach((row, i) => {
      const rawUrl = String(row[pdfIdx] || '').trim(); if (!/^https?:\/\//i.test(rawUrl)) return;
      const dF = san(dateIdx >= 0 ? String(row[dateIdx] || '').split(' ')[0] : '', 'TANPA_DATE'), wF = san(whIdx >= 0 ? row[whIdx] : '', 'TANPA_WH'), rF = san(regIdx >= 0 ? row[regIdx] : '', 'TANPA_REGION'), sid = san(idIdx >= 0 ? row[idIdx] : '', `Row_${i + 1}`);
      const folder = `${dF}/${wF}/${rF}`, base = `${sid}_${dF}_${rF}`; let fn = `${base}.pdf`, c = 2; while (used.has(`${folder}/${fn}`)) fn = `${base}_${c++}.pdf`; used.add(`${folder}/${fn}`);
      items.push({ url: toDirectPdfDownloadUrl(rawUrl), rawUrl, folder, fileName: fn });
    });
    if (!items.length) return typeof showToast === 'function' && showToast('Tidak ada link PDF valid pada kolom Pdf.', 'warning');
    const btn = document.getElementById('sdPdfDownloadBtn'), orig = btn ? btn.innerHTML : 'Pdf'; if (btn) btn.disabled = true;
    setSdInquiryState(true); updateSdRealProgress(0, items.length, 'Menyiapkan Unduhan PDF...');
    const zip = new JSZip(), root = zip.folder(`Program_Detail_PDF_${new Date().toISOString().slice(0, 10)}`); let okCnt = 0, doneCnt = 0, next = 0;
    try {
      const worker = async () => {
        while (next < items.length) {
          const it = items[next++]; let bytes = null;
          for (const u of [`/api/proxy-pdf?url=${encodeURIComponent(it.rawUrl)}`, it.url]) {
            try { const r = await fetch(u, u.startsWith('/') ? { cache:'no-store' } : undefined); if (r.ok) { const b = await r.arrayBuffer(); if (b.byteLength > 100) { bytes = new Uint8Array(b); break; } } } catch (_) {}
          }
          if (bytes) { root.folder(it.folder).file(it.fileName, bytes); okCnt++; }
          doneCnt++; updateSdRealProgress(doneCnt, items.length, `Mengunduh PDF (${doneCnt}/${items.length}) • ${it.folder}...`);
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, items.length) }, worker));
      if (!okCnt) return typeof showToast === 'function' && showToast('Gagal mengunduh file PDF. Pastikan worker.js dengan /api/proxy-pdf sudah di-deploy dan izin file Drive publik.', 'error');
      updateSdRealProgress(items.length, items.length, 'Membuat Folder ZIP per Region...');
      const a = document.createElement('a'); a.href = URL.createObjectURL(await zip.generateAsync({ type:'blob' })); a.download = `Program_Detail_PDF_${new Date().toISOString().slice(0, 10)}.zip`; a.click(); URL.revokeObjectURL(a.href);
      typeof showToast === 'function' && showToast(`Berhasil mengunduh ${okCnt} dari ${items.length} file PDF dalam folder per Region!`, 'success');
    } finally { setSdInquiryState(false); if (btn) { btn.disabled = false; btn.innerHTML = orig; } }
  };

  window.openProgramDetailView = window.openSalesDetailView;
  window.runProgramDetailInquiry = window.runSalesDetailInquiry;
  window.resetProgramDetailState = window.resetSalesDetailState;
  window.mountProgramDetailView = () => window.openSalesDetailView();
})();