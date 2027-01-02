// =========================================================================
// QMAPS MODULE: CALLSHEET (CUST_DETAIL + WS. NAME + CHECKLIST PERIOD MMM-YYYY)
// File: qmaps/js/callsheet-view.js
// =========================================================================
(function () {
  window.__QMAPS_CALLSHEET_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const K_CFG = 'qm_cs_cfg_v3', K_DATA = 'qm_cs_entries_v3';
  const MONS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const $ = id => document.getElementById(id);

  const nowD = new Date(Date.now() + 8 * 36e5), curY = nowD.getUTCFullYear(), curM = nowD.getUTCMonth();
  const PERIOD_OPTS = [curY, curY - 1].flatMap(y => MONS.map((mn, i) => ({ val: `${String(i + 1).padStart(2, '0')}-${String(y).slice(-2)}`, label: `${mn}-${y}`, y, m: i })));
  const curLabel = `${MONS[curM]}-${curY}`;
  const periodToRange = list => {
    const picked = PERIOD_OPTS.filter(o => list.includes(o.label)).sort((a, b) => a.y - b.y || a.m - b.m);
    if (!picked.length) return { start: `${curY}-${String(curM + 1).padStart(2, '0')}-01`, end: `${curY}-${String(curM + 1).padStart(2, '0')}-31` };
    const f = picked[0], l = picked[picked.length - 1], last = new Date(Date.UTC(l.y, l.m + 1, 0)).getUTCDate();
    return { start: `${f.y}-${String(f.m + 1).padStart(2, '0')}-01`, end: `${l.y}-${String(l.m + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}` };
  };

  const defCfg = () => ({
    periods: [curLabel], targetMode: 'Target Harian',
    extraCols: [
      { id:'vol', label:'Volume', target:10, unit:'Pack', on:true },
      { id:'dist', label:'Distribusi', target:1, unit:'SKU', on:true },
      { id:'cm', label:'CM', target:1, unit:'Call', on:true },
      { id:'ec', label:'EC', target:1, unit:'Call', on:true }
    ],
    breakdowns: ['Target Harian', 'Target Bulanan']
  });
  const loadCfg = () => {
    try {
      const v = JSON.parse(localStorage.getItem(K_CFG) || 'null');
      return v && Array.isArray(v.extraCols) ? { ...defCfg(), ...v, periods: Array.isArray(v.periods) && v.periods.length ? v.periods : [curLabel] } : defCfg();
    } catch { return defCfg(); }
  };
  const saveCfg = c => { try { localStorage.setItem(K_CFG, JSON.stringify(c)); } catch {} };
  const loadEntries = () => { try { return JSON.parse(localStorage.getItem(K_DATA) || '{}'); } catch { return {}; } };
  const saveEntries = d => { try { localStorage.setItem(K_DATA, JSON.stringify(d)); } catch {} };

  let cfg = loadCfg(), entries = loadEntries(), rows = [], filtered = [];
  const pKey = () => cfg.periods.slice().sort().join('_') || curLabel;
  const pText = () => cfg.periods.length === 1 ? cfg.periods[0] : cfg.periods.length === PERIOD_OPTS.length ? 'ALL PERIODE' : `${cfg.periods.length} Periode`;
  const getVal = (custId, colId, field, fb = 0) => entries[pKey()]?.[custId]?.[colId]?.[field] ?? fb;
  const setVal = (custId, colId, field, val) => {
    const pk = pKey(); entries[pk] = entries[pk] || {}; entries[pk][custId] = entries[pk][custId] || {};
    entries[pk][custId][colId] = entries[pk][custId][colId] || {};
    entries[pk][custId][colId][field] = Number(val) || 0; saveEntries(entries);
  };

  function ensureSection() {
    let sec = $('tab-callsheet');
    if (sec) return sec;
    const main = document.querySelector('#appShell main'); if (!main) return null;
    main.insertAdjacentHTML('beforeend', `
      <section id="tab-callsheet" class="hidden flex-1 flex-col min-w-0 min-h-0 overflow-hidden p-2.5 gap-2 bg-[#eef3f8] text-[10.5px]">
        <div class="bg-[#dce6f2] border border-[#a5b7cd] rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span class="text-[11px] font-extrabold text-[#16345d]">▸ Callsheet — Target &amp; Pencapaian Per Outlet</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" id="csInqBtn" class="px-2.5 py-1 bg-[#1d4b8a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Inquiry</button>
            <button type="button" id="csCfgBtn" class="sap-btn px-2.5 py-1 text-[10px] font-bold rounded-xs cursor-pointer">⚙ Setting</button>
            <button type="button" id="csExpBtn" class="sap-btn px-2.5 py-1 text-[10px] font-bold rounded-xs cursor-pointer">Export CSV</button>
            <button type="button" onclick="window.switchTab('utama')" class="px-2.5 py-1 bg-[#d65a5a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
          </div>
        </div>
        <div class="bg-[#f4f7fb] border border-[#a5b7cd] rounded-xs p-2 grid grid-cols-2 md:grid-cols-5 gap-2 shrink-0">
          <div class="relative" id="csPerWrap">
            <label class="block text-[9px] font-bold text-[#1c3557]">PERIODE</label>
            <button type="button" id="csPerBtn" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-[#9eb1c8] rounded-xs font-bold flex items-center justify-between gap-1 cursor-pointer"><span id="csPerLbl" class="truncate">${esc(pText())}</span><span class="text-[8px]">▼</span></button>
            <div id="csPerMenu" class="hidden absolute left-0 top-full mt-1 w-44 max-h-56 overflow-y-auto bg-white border border-[#7c98ba] rounded-xs shadow-xl z-50 p-1 space-y-0.5"></div>
          </div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">BREAKDOWN</label><select id="csBd" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">WH</label><select id="csWh" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">REGION</label><select id="csReg" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">CARI OUTLET</label><input id="csQ" type="text" placeholder="Customer / Company..." class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"></div>
        </div>
        <div id="csSummary" class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-bold text-[#16345d] shrink-0"></div>
        <div class="relative flex-1 min-h-0 bg-white border border-[#9eb1c8] rounded-xs overflow-hidden">
          <div class="w-full h-full overflow-auto">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead id="csHead" class="sticky top-0 z-10 bg-[#dce6f2] text-[#16345d] font-extrabold border-b border-[#9eb1c8]"></thead>
              <tbody id="csBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
            </table>
          </div>
        </div>
      </section>
      <div id="csCfgModal" class="hidden fixed inset-0 z-[9995] bg-slate-950/55 flex items-center justify-center p-3">
        <div class="w-full max-w-lg bg-white border border-[#7c98ba] rounded-xs shadow-2xl overflow-hidden text-[10.5px]">
          <div class="bg-[#1d4b8a] text-white px-3 py-2 flex items-center justify-between font-bold"><span>⚙ Setting Kolom Tambahan &amp; Target Breakdown</span><button type="button" id="csCfgClose" class="cursor-pointer">✕</button></div>
          <div class="p-3 space-y-2.5 max-h-[75vh] overflow-y-auto">
            <div class="flex items-center justify-between gap-2"><span class="font-bold text-[#16345d]">Daftar Kolom KPI (Volume / Distribusi / CM / EC / Custom)</span><button type="button" id="csAddCol" class="sap-btn px-2 py-0.5 text-[9.5px] font-bold rounded-xs cursor-pointer">+ Tambah Kolom</button></div>
            <div id="csColList" class="space-y-1.5"></div>
            <div class="border-t pt-2"><label class="block font-bold text-[#16345d] mb-1">Target Breakdown (pisahkan koma)</label><input id="csBdInput" class="w-full px-2 py-1 border border-[#9eb1c8] rounded-xs" placeholder="Target Harian, Target Mingguan, Target Bulanan"></div>
          </div>
          <div class="bg-[#f4f7fb] border-t px-3 py-2 flex justify-end gap-2"><button type="button" id="csCfgSave" class="px-3 py-1 bg-[#1d4b8a] text-white font-bold rounded-xs cursor-pointer">Simpan Setting</button></div>
        </div>
      </div>`);

    renderPerMenu();
    $('csPerBtn').onclick = e => { e.stopPropagation(); $('csPerMenu').classList.toggle('hidden'); };
    document.addEventListener('pointerdown', e => { if (!e.target.closest('#csPerWrap')) $('csPerMenu')?.classList.add('hidden'); });
    $('csInqBtn').onclick = () => window.runCallsheetInquiry(true);
    $('csCfgBtn').onclick = openCfgModal;
    $('csCfgClose').onclick = () => $('csCfgModal').classList.add('hidden');
    $('csAddCol').onclick = () => { cfg.extraCols.push({ id:'c'+Date.now(), label:'KPI '+(cfg.extraCols.length+1), target:0, unit:'', on:true }); renderCfgCols(); };
    $('csCfgSave').onclick = saveCfgModal;
    $('csExpBtn').onclick = exportCsv;
    $('csBd').onchange = () => { cfg.targetMode = $('csBd').value; saveCfg(cfg); renderTable(); };
    ['csWh','csReg'].forEach(id => $(id).onchange = applyFilter);
    $('csQ').oninput = applyFilter;
    return $('tab-callsheet');
  }

  function renderPerMenu() {
    const m = $('csPerMenu'); if (!m) return;
    const allOn = cfg.periods.length === PERIOD_OPTS.length;
    m.innerHTML = `<label class="flex items-center gap-1.5 px-1.5 py-1 border-b border-slate-200 font-bold text-[#1d4b8a] cursor-pointer hover:bg-sky-50"><input type="checkbox" id="csPerAll" ${allOn ? 'checked' : ''}><span>Pilih Semua</span></label>` +
      PERIOD_OPTS.map(o => `<label class="flex items-center gap-1.5 px-1.5 py-0.5 rounded-xs cursor-pointer hover:bg-[#eef4fb]"><input type="checkbox" data-per="${o.label}" ${cfg.periods.includes(o.label) ? 'checked' : ''}><span>${o.label}</span></label>`).join('');
    $('csPerLbl').textContent = pText();
    $('csPerAll').onchange = e => { cfg.periods = e.target.checked ? PERIOD_OPTS.map(o => o.label) : [curLabel]; saveCfg(cfg); renderPerMenu(); renderTable(); };
    m.querySelectorAll('input[data-per]').forEach(cb => cb.onchange = () => {
      const sel = [...m.querySelectorAll('input[data-per]:checked')].map(x => x.dataset.per);
      if (!sel.length) { cb.checked = true; return; }
      cfg.periods = sel; saveCfg(cfg); $('csPerLbl').textContent = pText();
      $('csPerAll').checked = sel.length === PERIOD_OPTS.length; renderTable();
    });
  }

  function renderCfgCols() {
    $('csColList').innerHTML = cfg.extraCols.map((c, i) => `
      <div class="grid grid-cols-[24px_1fr_72px_62px_28px] gap-1 items-center">
        <input type="checkbox" data-ci="${i}" data-f="on" ${c.on ? 'checked' : ''}>
        <input type="text" data-ci="${i}" data-f="label" value="${esc(c.label)}" class="px-1.5 py-0.5 border border-[#9eb1c8] rounded-xs">
        <input type="number" data-ci="${i}" data-f="target" value="${c.target}" placeholder="Target" class="px-1.5 py-0.5 border border-[#9eb1c8] rounded-xs text-right">
        <input type="text" data-ci="${i}" data-f="unit" value="${esc(c.unit)}" placeholder="Unit" class="px-1.5 py-0.5 border border-[#9eb1c8] rounded-xs">
        <button type="button" data-del="${i}" class="px-1 py-0.5 bg-rose-100 text-rose-700 rounded-xs font-bold cursor-pointer">✕</button>
      </div>`).join('');
    $('csColList').querySelectorAll('[data-ci]').forEach(el => el.oninput = () => { const c = cfg.extraCols[el.dataset.ci], f = el.dataset.f; c[f] = f === 'on' ? el.checked : f === 'target' ? (Number(el.value) || 0) : el.value; });
    $('csColList').querySelectorAll('[data-del]').forEach(el => el.onclick = () => { cfg.extraCols.splice(Number(el.dataset.del), 1); renderCfgCols(); });
  }
  function openCfgModal() { renderCfgCols(); $('csBdInput').value = cfg.breakdowns.join(', '); $('csCfgModal').classList.remove('hidden'); }
  function saveCfgModal() {
    cfg.breakdowns = ($('csBdInput').value || 'Target Harian').split(',').map(s => s.trim()).filter(Boolean);
    if (!cfg.breakdowns.length) cfg.breakdowns = ['Target Harian'];
    if (!cfg.breakdowns.includes(cfg.targetMode)) cfg.targetMode = cfg.breakdowns[0];
    saveCfg(cfg); fillBdSelect(); $('csCfgModal').classList.add('hidden'); renderTable();
    window.showToast?.('Setting Callsheet disimpan!', 'success');
  }
  const fillBdSelect = () => { const el = $('csBd'); if (el) el.innerHTML = cfg.breakdowns.map(b => `<option value="${esc(b)}" ${b === cfg.targetMode ? 'selected' : ''}>${esc(b)}</option>`).join(''); };

  const fmtCust8 = v => { const s = String(v ?? '').trim(); return /^\d+$/.test(s) && s.length < 8 ? s.padStart(8, '0') : s; };
  const normRow = r => ({
    wh: String(r['Ws. Name'] || r.ws_name || r.wsName || r['WH'] || r.wh || r.warehouse || '-').trim(),
    region: String(r.region || r.Region || r.REGION || r.reg || '-').trim(),
    customer: fmtCust8(r.customer ?? r.Customer ?? r['Customer'] ?? r.cust_id ?? r['Cust. ID'] ?? r.outlet_id ?? ''),
    company: String(r.company || r.Company || r['Company'] || r.cust_name || r['Cust. Name'] || r.outlet_name || '-').trim(),
    vol: Number(r.volume || r.vol || 0), dist: Number(r.distribution || r.dist || 0),
    cm: Number(r.cm || 0), ec: Number(r.ec || 0)
  });

  window.runCallsheetInquiry = async function (showMsg = false) {
    const rng = periodToRange(cfg.periods), pVals = PERIOD_OPTS.filter(o => cfg.periods.includes(o.label)).map(o => o.val).join(',');
    $('csBody').innerHTML = `<tr><td colspan="20" class="p-4 text-center text-slate-500">Memuat data cust_detail...</td></tr>`;
    try {
      const qs = `periods=${encodeURIComponent(pVals)}&start_date=${rng.start}&end_date=${rng.end}&limit=5000&_t=${Date.now()}`;
      const res = await fetch(`${API_BASE}/api/cust_detail?${qs}`, { cache:'no-store' });
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data) ? data : (data.rows || data.data || []);
      rows = list.map(normRow).filter(x => x.customer || x.company !== '-');
      const whs = [...new Set(rows.map(x => x.wh).filter(Boolean))].sort();
      const regs = [...new Set(rows.map(x => x.region).filter(Boolean))].sort();
      $('csWh').innerHTML = `<option value="ALL">ALL</option>` + whs.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
      $('csReg').innerHTML = `<option value="ALL">ALL</option>` + regs.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
      applyFilter();
      if (showMsg) window.showToast?.(`Callsheet dimuat (${rows.length} outlet)`, 'success');
    } catch (e) {
      $('csBody').innerHTML = `<tr><td colspan="20" class="p-4 text-center text-rose-600 font-bold">Gagal memuat cust_detail: ${esc(e.message)}</td></tr>`;
    }
  };

  function applyFilter() {
    const wh = $('csWh')?.value || 'ALL', reg = $('csReg')?.value || 'ALL', q = ($('csQ')?.value || '').trim().toLowerCase();
    filtered = rows.filter(r => (wh === 'ALL' || r.wh === wh) && (reg === 'ALL' || r.region === reg) && (!q || r.customer.toLowerCase().includes(q) || r.company.toLowerCase().includes(q)));
    renderTable();
  }

  function renderTable() {
    const cols = cfg.extraCols.filter(c => c.on);
    $('csHead').innerHTML = `<tr>
      <th class="px-2 py-1 border-r border-[#a5b7cd] text-left">WH</th>
      <th class="px-2 py-1 border-r border-[#a5b7cd] text-left">REGION</th>
      <th class="px-2 py-1 border-r border-[#a5b7cd] text-left">CUSTOMER</th>
      <th class="px-2 py-1 border-r border-[#a5b7cd] text-left">COMPANY</th>
      ${cols.map(c => `<th class="px-2 py-1 border-r border-[#a5b7cd] text-center" colspan="3">${esc(c.label)} (${esc(cfg.targetMode)})</th>`).join('')}
    </tr><tr class="bg-[#e8eff7] text-[9px]">
      <th colspan="4" class="border-r border-[#a5b7cd]"></th>
      ${cols.map(() => `<th class="px-1 py-0.5 border-r border-[#c2d0e0]">TGT</th><th class="px-1 py-0.5 border-r border-[#c2d0e0]">ACT</th><th class="px-1 py-0.5 border-r border-[#a5b7cd]">ACH%</th>`).join('')}
    </tr>`;
    let sumT = 0, sumA = 0;
    const html = filtered.slice(0, 500).map(r => {
      const cells = cols.map(c => {
        const apiAct = c.id === 'vol' ? r.vol : c.id === 'dist' ? r.dist : c.id === 'cm' ? r.cm : c.id === 'ec' ? r.ec : 0;
        const tgt = getVal(r.customer, c.id, 't', c.target), act = getVal(r.customer, c.id, 'a', apiAct);
        const pct = tgt > 0 ? Math.round((act / tgt) * 100) : (act > 0 ? 100 : 0);
        sumT += tgt; sumA += act;
        const cls = pct >= 100 ? 'text-emerald-700 bg-emerald-50' : pct >= 70 ? 'text-amber-700 bg-amber-50' : 'text-rose-700 bg-rose-50';
        return `<td class="p-0 border-r border-[#e2e8f0]"><input type="number" data-id="${esc(r.customer)}" data-c="${esc(c.id)}" data-f="t" value="${tgt}" class="w-12 px-1 py-0.5 text-right bg-transparent focus:bg-[#FFF9DB] outline-none"></td>
                <td class="p-0 border-r border-[#e2e8f0]"><input type="number" data-id="${esc(r.customer)}" data-c="${esc(c.id)}" data-f="a" value="${act}" class="w-12 px-1 py-0.5 text-right bg-transparent focus:bg-sky-50 outline-none"></td>
                <td class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-right font-bold ${cls}">${pct}%</td>`;
      }).join('');
      return `<tr class="hover:bg-[#f4f8fc]"><td class="px-2 py-0.5 border-r">${esc(r.wh)}</td><td class="px-2 py-0.5 border-r">${esc(r.region)}</td><td class="px-2 py-0.5 border-r font-mono font-bold">${esc(r.customer)}</td><td class="px-2 py-0.5 border-r font-bold">${esc(r.company)}</td>${cells}</tr>`;
    }).join('');
    $('csBody').innerHTML = html || `<tr><td colspan="20" class="p-4 text-center text-slate-400">Tidak ada outlet sesuai filter.</td></tr>`;
    $('csBody').querySelectorAll('input[data-id]').forEach(inp => inp.onchange = () => { setVal(inp.dataset.id, inp.dataset.c, inp.dataset.f, inp.value); renderTable(); });
    const totPct = sumT > 0 ? ((sumA / sumT) * 100).toFixed(1) : '0.0';
    $('csSummary').innerHTML = `<span>Outlet: ${filtered.length} / ${rows.length} | Periode: ${esc(cfg.periods.join(', '))} | Kolom Aktif: ${cols.length}</span><span class="px-2 py-0.5 rounded-xs bg-[#1d4b8a] text-white">Total Target: ${sumT.toLocaleString('id-ID')} • Actual: ${sumA.toLocaleString('id-ID')} (${totPct}%)</span>`;
  }

  function exportCsv() {
    const cols = cfg.extraCols.filter(c => c.on);
    const hdr = ['WH','REGION','CUSTOMER','COMPANY', ...cols.flatMap(c => [`${c.label}_TGT`,`${c.label}_ACT`,`${c.label}_ACH%`])];
    const lines = [hdr.join(',')];
    filtered.forEach(r => {
      const vals = cols.flatMap(c => {
        const tgt = getVal(r.customer, c.id, 't', c.target), act = getVal(r.customer, c.id, 'a', c.id==='vol'?r.vol:c.id==='dist'?r.dist:c.id==='cm'?r.cm:c.id==='ec'?r.ec:0);
        return [tgt, act, tgt > 0 ? Math.round((act / tgt) * 100) + '%' : '0%'];
      });
      lines.push([r.wh, r.region, r.customer, r.company, ...vals].map(v => `"${String(v).replace(/"/g,'""')}"`).join(','));
    });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type:'text/csv;charset=utf-8;' }));
    a.download = `Callsheet_${pKey()}.csv`; a.click();
  }

  window.mountCallsheetView = function () {
    const sec = ensureSection(); if (!sec) return;
    sec.classList.remove('hidden'); sec.classList.add('flex');
    renderPerMenu(); fillBdSelect();
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20102A] Field Operation > Callsheet');
    if (!rows.length) window.runCallsheetInquiry(false); else renderTable();
  };
})();