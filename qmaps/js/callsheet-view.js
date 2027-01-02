// =========================================================================
// QMAPS MODULE: CALLSHEET (FAST CACHE + R2/API LOOKUP + SCROLL RENDER)
// File: qmaps/js/callsheet-view.js
// =========================================================================
(function () {
  window.__QMAPS_CALLSHEET_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const K_CFG = 'qm_cs_cfg_v4', K_DATA = 'qm_cs_entries_v4', BATCH = 150;
  const MONS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const $ = id => document.getElementById(id);

  const nowD = new Date(Date.now() + 8 * 36e5), curY = nowD.getUTCFullYear(), curM = nowD.getUTCMonth();
  const PERIOD_OPTS = [curY, curY - 1].flatMap(y => MONS.map((mn, i) => ({
    val: `${String(i + 1).padStart(2, '0')}-${String(y).slice(-2)}`,
    label: `${mn}-${y}`, ym: `${y}-${String(i + 1).padStart(2, '0')}`, y, m: i
  })));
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
    brandFocus: [], breakdowns: ['Target Harian', 'Target Bulanan']
  });
  const loadCfg = () => {
    try {
      const v = JSON.parse(localStorage.getItem(K_CFG) || 'null');
      return v && Array.isArray(v.extraCols)
        ? { ...defCfg(), ...v, periods: Array.isArray(v.periods) && v.periods.length ? v.periods : [curLabel], brandFocus: Array.isArray(v.brandFocus) ? v.brandFocus : [] }
        : defCfg();
    } catch { return defCfg(); }
  };
  const saveCfg = c => { try { localStorage.setItem(K_CFG, JSON.stringify(c)); } catch {} };
  const loadEntries = () => { try { return JSON.parse(localStorage.getItem(K_DATA) || '{}'); } catch { return {}; } };
  const saveEntries = d => { try { localStorage.setItem(K_DATA, JSON.stringify(d)); } catch {} };

  let cfg = loadCfg(), entries = loadEntries(), rows = [], filtered = [], brandsLoaded = false, renderLimit = BATCH;
  let txAnySet = new Set(), txTspmSet = new Set(), txVolMap = new Map(), txRawCount = 0, txMatched = 0, txSrc = '-';
  const txCache = new Map();

  const pKey = () => cfg.periods.slice().sort().join('_') || curLabel;
  const pText = () => cfg.periods.length === 1 ? cfg.periods[0] : cfg.periods.length === PERIOD_OPTS.length ? 'ALL PERIODE' : `${cfg.periods.length} Periode`;
  const getVal = (custId, colId, field, fb = 0) => entries[pKey()]?.[custId]?.[colId]?.[field] ?? fb;
  const setVal = (custId, colId, field, val) => {
    const pk = pKey(); entries[pk] = entries[pk] || {}; entries[pk][custId] = entries[pk][custId] || {};
    entries[pk][custId][colId] = entries[pk][custId][colId] || {};
    entries[pk][custId][colId][field] = Number(val) || 0; saveEntries(entries);
  };
  const fmtCust8 = v => { const s = String(v ?? '').trim(); return /^\d+$/.test(s) && s.length < 8 ? s.padStart(8, '0') : s; };
  const extractList = j => Array.isArray(j) ? j : (j?.rows || j?.data || j?.items || j?.records || j?.result || []);
  const parseYm = raw => {
    const s = String(raw ?? '').trim(); if (!s) return '';
    let m;
    if ((m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(s))) return `${m[3]}-${m[2].padStart(2, '0')}`;
    if ((m = /^(\d{4})[-/](\d{1,2})/.exec(s))) return `${m[1]}-${m[2].padStart(2, '0')}`;
    if ((m = /^(\d{4})(\d{2})\d{2}$/.exec(s))) return `${m[1]}-${m[2]}`;
    if ((m = /^(\d{1,2})[-/](\d{4})$/.exec(s))) return `${m[2]}-${m[1].padStart(2, '0')}`;
    if ((m = /^(\d{1,2})-(\d{2})$/.exec(s))) return `20${m[2]}-${m[1].padStart(2, '0')}`;
    return '';
  };
  const badgeHtml = ok => ok
    ? `<span class="inline-block px-1.5 py-0.5 rounded-xs text-[8.5px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-300">Active</span>`
    : `<span class="inline-block px-1.5 py-0.5 rounded-xs text-[8.5px] font-extrabold text-rose-700 bg-rose-50 border border-rose-300">Inactive</span>`;

  function ensureSection() {
    let sec = $('tab-callsheet'); if (sec) return sec;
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
          <div><label class="block text-[9px] font-bold text-[#1c3557]">CARI OUTLET</label><input id="csQ" type="text" placeholder="Customer / Company / City..." class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"></div>
        </div>
        <div id="csSummary" class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-bold text-[#16345d] shrink-0"></div>
        <div class="relative flex-1 min-h-0 bg-white border border-[#9eb1c8] rounded-xs overflow-hidden">
          <div id="csScroll" class="w-full h-full overflow-auto">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead id="csHead" class="sticky top-0 z-10 bg-[#dce6f2] text-[#16345d] font-extrabold border-b border-[#9eb1c8]"></thead>
              <tbody id="csBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
            </table>
          </div>
        </div>
      </section>
      <div id="csCfgModal" class="hidden fixed inset-0 z-[9995] bg-slate-950/55 flex items-center justify-center p-3">
        <div class="w-full max-w-lg bg-white border border-[#7c98ba] rounded-xs shadow-2xl overflow-hidden text-[10.5px]">
          <div class="bg-[#1d4b8a] text-white px-3 py-2 flex items-center justify-between font-bold"><span>⚙ Setting Kolom KPI, Brand Focus &amp; Target Breakdown</span><button type="button" id="csCfgClose" class="cursor-pointer">✕</button></div>
          <div class="p-3 space-y-3 max-h-[75vh] overflow-y-auto">
            <div>
              <div class="flex items-center justify-between gap-2 mb-1.5"><span class="font-bold text-[#16345d]">Daftar Kolom KPI (Volume / Distribusi / CM / EC / Custom)</span><button type="button" id="csAddCol" class="sap-btn px-2 py-0.5 text-[9.5px] font-bold rounded-xs cursor-pointer">+ Tambah Kolom</button></div>
              <div id="csColList" class="space-y-1.5"></div>
            </div>
            <div class="border-t pt-2">
              <div class="flex items-center justify-between gap-2 mb-1.5"><span class="font-bold text-[#16345d]">Dist Brand Focus (centang untuk tampilkan kolom)</span><button type="button" id="csSyncBrandBtn" class="sap-btn px-2 py-0.5 text-[9.5px] font-bold rounded-xs cursor-pointer">↻ Tarik Brand</button></div>
              <div class="flex gap-1 mb-1.5"><input id="csNewBrand" type="text" placeholder="Tambah nama brand manual..." class="flex-1 px-2 py-0.5 border border-[#9eb1c8] rounded-xs"><button type="button" id="csAddBrand" class="px-2 py-0.5 bg-[#1d4b8a] text-white font-bold rounded-xs cursor-pointer">+ Brand</button></div>
              <div id="csBrandList" class="grid grid-cols-2 gap-1 max-h-36 overflow-y-auto p-1 bg-[#f8fafc] border border-[#cbd5e1] rounded-xs"></div>
            </div>
            <div class="border-t pt-2"><label class="block font-bold text-[#16345d] mb-1">Target Breakdown (pisahkan koma)</label><input id="csBdInput" class="w-full px-2 py-1 border border-[#9eb1c8] rounded-xs" placeholder="Target Harian, Target Mingguan, Target Bulanan"></div>
          </div>
          <div class="bg-[#f4f7fb] border-t px-3 py-2 flex justify-end gap-2"><button type="button" id="csCfgSave" class="px-3 py-1 bg-[#1d4b8a] text-white font-bold rounded-xs cursor-pointer">Simpan Setting</button></div>
        </div>
      </div>`);

    renderPerMenu();
    $('csPerBtn').onclick = e => { e.stopPropagation(); $('csPerMenu').classList.toggle('hidden'); };
    document.addEventListener('pointerdown', e => { if (!e.target.closest('#csPerWrap')) $('csPerMenu')?.classList.add('hidden'); });
    $('csInqBtn').onclick = () => window.runCallsheetInquiry(true, true);
    $('csCfgBtn').onclick = openCfgModal;
    $('csCfgClose').onclick = () => $('csCfgModal').classList.add('hidden');
    $('csAddCol').onclick = () => { cfg.extraCols.push({ id:'c'+Date.now(), label:'KPI '+(cfg.extraCols.length+1), target:0, unit:'', on:true }); renderCfgCols(); };
    $('csSyncBrandBtn').onclick = () => loadBrandsFromApi(true);
    $('csAddBrand').onclick = () => {
      const nm = ($('csNewBrand').value || '').trim(); if (!nm) return;
      if (!cfg.brandFocus.some(b => b.name.toLowerCase() === nm.toLowerCase())) cfg.brandFocus.push({ id:'b'+Date.now(), name:nm, on:true });
      $('csNewBrand').value = ''; renderCfgBrands();
    };
    $('csCfgSave').onclick = saveCfgModal;
    $('csExpBtn').onclick = exportCsv;
    $('csBd').onchange = () => { cfg.targetMode = $('csBd').value; saveCfg(cfg); renderRows(false); };
    ['csWh','csReg'].forEach(id => $(id).onchange = applyFilter);
    let qt; $('csQ').oninput = () => { clearTimeout(qt); qt = setTimeout(applyFilter, 120); };
    $('csScroll').onscroll = e => {
      const el = e.target;
      if (renderLimit < filtered.length && el.scrollTop + el.clientHeight >= el.scrollHeight - 240) {
        renderLimit = Math.min(filtered.length, renderLimit + BATCH);
        renderRows(true);
      }
    };
    return $('tab-callsheet');
  }

  function renderPerMenu() {
    const m = $('csPerMenu'); if (!m) return;
    const allOn = cfg.periods.length === PERIOD_OPTS.length;
    m.innerHTML = `<label class="flex items-center gap-1.5 px-1.5 py-1 border-b border-slate-200 font-bold text-[#1d4b8a] cursor-pointer hover:bg-sky-50"><input type="checkbox" id="csPerAll" ${allOn ? 'checked' : ''}><span>Pilih Semua</span></label>` +
      PERIOD_OPTS.map(o => `<label class="flex items-center gap-1.5 px-1.5 py-0.5 rounded-xs cursor-pointer hover:bg-[#eef4fb]"><input type="checkbox" data-per="${o.label}" ${cfg.periods.includes(o.label) ? 'checked' : ''}><span>${o.label}</span></label>`).join('');
    $('csPerLbl').textContent = pText();
    $('csPerAll').onchange = e => { cfg.periods = e.target.checked ? PERIOD_OPTS.map(o => o.label) : [curLabel]; saveCfg(cfg); renderPerMenu(); window.runCallsheetInquiry(false, false); };
    m.querySelectorAll('input[data-per]').forEach(cb => cb.onchange = () => {
      const sel = [...m.querySelectorAll('input[data-per]:checked')].map(x => x.dataset.per);
      if (!sel.length) { cb.checked = true; return; }
      cfg.periods = sel; saveCfg(cfg); $('csPerLbl').textContent = pText();
      $('csPerAll').checked = sel.length === PERIOD_OPTS.length; window.runCallsheetInquiry(false, false);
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

  function renderCfgBrands() {
    const el = $('csBrandList'); if (!el) return;
    if (!cfg.brandFocus.length) { el.innerHTML = `<div class="col-span-2 text-center text-slate-400 py-2">Belum ada brand. Klik "↻ Tarik Brand" atau tambah manual.</div>`; return; }
    el.innerHTML = cfg.brandFocus.map((b, i) => `
      <div class="flex items-center justify-between gap-1 px-1.5 py-0.5 bg-white border border-slate-200 rounded-xs">
        <label class="flex items-center gap-1.5 min-w-0 cursor-pointer flex-1"><input type="checkbox" data-bi="${i}" ${b.on ? 'checked' : ''}><span class="truncate font-semibold">${esc(b.name)}</span></label>
        <button type="button" data-bdel="${i}" class="text-rose-600 font-bold cursor-pointer px-1">✕</button>
      </div>`).join('');
    el.querySelectorAll('[data-bi]').forEach(cb => cb.onchange = () => { cfg.brandFocus[cb.dataset.bi].on = cb.checked; });
    el.querySelectorAll('[data-bdel]').forEach(btn => btn.onclick = () => { cfg.brandFocus.splice(Number(btn.dataset.bdel), 1); renderCfgBrands(); });
  }

  async function loadBrandsFromApi(showMsg = false) {
    try {
      const r = await fetch(`${API_BASE}/api/product_detail`, { cache:'no-store' });
      const list = extractList(await r.json().catch(() => ({})));
      const names = [...new Set(list.map(p => String(p.prod_name || p['Prod. Name'] || p.brand || p.prod_code || '').trim()).filter(Boolean))].sort();
      let added = 0;
      names.forEach(nm => { if (!cfg.brandFocus.some(b => b.name.toLowerCase() === nm.toLowerCase())) { cfg.brandFocus.push({ id:'b_' + nm.toLowerCase().replace(/[^a-z0-9]+/g, '_'), name:nm, on:false }); added++; } });
      brandsLoaded = true; saveCfg(cfg); renderCfgBrands();
      if (showMsg) window.showToast?.(`Brand diperbarui (+${added} baru)`, 'success');
    } catch { if (showMsg) window.showToast?.('Gagal tarik daftar brand', 'warning'); }
  }

  function openCfgModal() {
    renderCfgCols(); renderCfgBrands(); $('csBdInput').value = cfg.breakdowns.join(', ');
    $('csCfgModal').classList.remove('hidden');
    if (!brandsLoaded && !cfg.brandFocus.length) loadBrandsFromApi(false);
  }
  function saveCfgModal() {
    cfg.breakdowns = ($('csBdInput').value || 'Target Harian').split(',').map(s => s.trim()).filter(Boolean);
    if (!cfg.breakdowns.length) cfg.breakdowns = ['Target Harian'];
    if (!cfg.breakdowns.includes(cfg.targetMode)) cfg.targetMode = cfg.breakdowns[0];
    saveCfg(cfg); fillBdSelect(); $('csCfgModal').classList.add('hidden'); renderTable();
    window.showToast?.('Setting Callsheet disimpan!', 'success');
  }
  const fillBdSelect = () => { const el = $('csBd'); if (el) el.innerHTML = cfg.breakdowns.map(b => `<option value="${esc(b)}" ${b === cfg.targetMode ? 'selected' : ''}>${esc(b)}</option>`).join(''); };

  const normRow = r => ({
    wh: String(r['Ws. Name'] || r.ws_name || r.wsName || r['WH'] || r.wh || r.warehouse || '-').trim(),
    region: String(r.region || r.Region || r.REGION || r.reg || '-').trim(),
    city: String(r.city || r.City || r.CITY || r.kota || r.kabupaten || '-').trim(),
    ch: String(r.ch || r.Ch || r.CH || r.channel || r.Channel || r['Ch'] || r['Channel'] || '-').trim(),
    customer: fmtCust8(r.customer ?? r.Customer ?? r['Customer'] ?? r.cust_id ?? r['Cust. ID'] ?? r.outlet_id ?? ''),
    company: String(r.company || r.Company || r['Company'] || r.cust_name || r['Cust. Name'] || r.outlet_name || '-').trim(),
    vol: Number(r.volume || r.vol || 0), dist: Number(r.distribution || r.dist || 0),
    cm: Number(r.cm || 0), ec: Number(r.ec || 0)
  });

  // Lookup cepat: Memory Cache -> Global Sales Detail -> R2 -> API
  async function loadSalesTxSets(rng, pVals, force = false) {
    const pk = pKey();
    if (!force && txCache.has(pk)) {
      const c = txCache.get(pk); txAnySet = c.any; txTspmSet = c.tspm; txVolMap = c.vol; txRawCount = c.raw; txMatched = c.match; txSrc = c.src;
      return;
    }
    const any = new Set(), tspm = new Set(), vol = new Map();
    const ymSet = new Set(PERIOD_OPTS.filter(o => cfg.periods.includes(o.label)).map(o => o.ym));
    const mem = window.__SALES_DETAIL_ROWS__ || window.salesDetailRows || window.allSalesDetailData || null;
    let list = Array.isArray(mem) && mem.length ? mem : [], src = list.length ? 'MEM' : '-';
    if (!list.length) {
      const urls = [
        { u: `${API_BASE}/api/sales_detail?start_date=${rng.start}&end_date=${rng.end}&source=r2`, s: 'R2' },
        { u: `${API_BASE}/api/r2/sales_detail?start_date=${rng.start}&end_date=${rng.end}`, s: 'R2' },
        { u: `${API_BASE}/api/sales_detail?start_date=${rng.start}&end_date=${rng.end}`, s: 'API' },
        { u: `${API_BASE}/api/sales_detail?periods=${encodeURIComponent(pVals)}`, s: 'API' },
        { u: `${API_BASE}/api/sales_detail`, s: 'API' }
      ];
      for (const it of urls) {
        try {
          const res = await fetch(it.u, { cache:'no-store' }); if (!res.ok) continue;
          const arr = extractList(await res.json().catch(() => ({})));
          if (arr.length) { list = arr; src = it.s; break; }
        } catch {}
      }
    }
    let matched = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const cid = fmtCust8(s['Customer Code'] ?? s.customer_code ?? s.cust_code ?? s.customer ?? s.Customer ?? s.cust_id ?? '');
      if (!cid) continue;
      const ym = parseYm(s['Sales Date'] ?? s.sales_date ?? s.trx_date ?? s.date ?? s.period ?? '');
      if (ym && !ymSet.has(ym)) continue;
      const qRaw = s['Sales Qty.'] ?? s.sales_qty ?? s.qty ?? s.volume ?? s.vol;
      const qty = qRaw !== undefined && qRaw !== null && String(qRaw).trim() !== '' ? Number(String(qRaw).replace(/,/g, '')) : 1;
      if (Number.isFinite(qty) && qty <= 0) continue;
      matched++; any.add(cid);
      if (Number.isFinite(qty)) vol.set(cid, (vol.get(cid) || 0) + qty);
      if (String(s['FACTORY'] ?? s.factory ?? s.Factory ?? '').trim().toUpperCase() === 'TSPM') tspm.add(cid);
    }
    txAnySet = any; txTspmSet = tspm; txVolMap = vol; txRawCount = list.length; txMatched = matched; txSrc = src;
    txCache.set(pk, { any, tspm, vol, raw: list.length, match: matched, src });
  }

  const isOutletActive = r => txAnySet.has(r.customer) || r.vol > 0 || r.dist > 0 || r.cm > 0 || r.ec > 0 || ['vol','dist','cm','ec'].some(k => getVal(r.customer, k, 'a', 0) > 0);
  const isTspmActive = r => txTspmSet.has(r.customer);

  window.runCallsheetInquiry = async function (showMsg = false, force = false) {
    const rng = periodToRange(cfg.periods), pVals = PERIOD_OPTS.filter(o => cfg.periods.includes(o.label)).map(o => o.val).join(',');
    $('csBody').innerHTML = `<tr><td colspan="40" class="p-4 text-center text-slate-500">Memuat master cust_detail &amp; lookup sales_detail (R2/API)...</td></tr>`;
    try {
      const custP = (!force && rows.length)
        ? Promise.resolve(null)
        : fetch(`${API_BASE}/api/cust_detail`, { cache:'no-store' }).then(r => r.json()).catch(() => ({}));
      const [custJson] = await Promise.all([custP, loadSalesTxSets(rng, pVals, force)]);
      if (custJson) {
        rows = extractList(custJson).map(normRow).filter(x => x.customer || x.company !== '-');
        const whs = [...new Set(rows.map(x => x.wh).filter(Boolean))].sort();
        const regs = [...new Set(rows.map(x => x.region).filter(Boolean))].sort();
        $('csWh').innerHTML = `<option value="ALL">ALL</option>` + whs.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
        $('csReg').innerHTML = `<option value="ALL">ALL</option>` + regs.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
      }
      applyFilter();
      if (showMsg) window.showToast?.(`Callsheet dimuat (${rows.length} outlet • TX ${txMatched} [${txSrc}])`, 'success');
    } catch (e) {
      $('csBody').innerHTML = `<tr><td colspan="40" class="p-4 text-center text-rose-600 font-bold">Gagal memuat data: ${esc(e.message)}</td></tr>`;
    }
  };

  function applyFilter() {
    const wh = $('csWh')?.value || 'ALL', reg = $('csReg')?.value || 'ALL', q = ($('csQ')?.value || '').trim().toLowerCase();
    filtered = rows.filter(r => (wh === 'ALL' || r.wh === wh) && (reg === 'ALL' || r.region === reg) && (!q || r.customer.toLowerCase().includes(q) || r.company.toLowerCase().includes(q) || r.city.toLowerCase().includes(q) || r.ch.toLowerCase().includes(q)));
    renderLimit = BATCH;
    renderTable();
  }

  function renderTable() {
    const cols = cfg.extraCols.filter(c => c.on), bf = cfg.brandFocus.filter(b => b.on);
    $('csHead').innerHTML = `<tr>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">WH</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">REGION</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">CITY</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-center">CH</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">CUSTOMER</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">COMPANY</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-[#a5b7cd] text-center">OUTLET<br>ACTIVE</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-[#a5b7cd] text-center">TSPM<br>ACTIVE</th>
      ${bf.length ? `<th colspan="${bf.length}" class="px-2 py-1 border-r border-[#a5b7cd] text-center bg-[#cfe0f5]">DIST BRAND FOCUS</th>` : ''}
      ${cols.map(c => `<th class="px-2 py-1 border-r border-[#a5b7cd] text-center" colspan="3">${esc(c.label)} (${esc(cfg.targetMode)})</th>`).join('')}
    </tr><tr class="bg-[#e8eff7] text-[9px]">
      ${bf.map(b => `<th class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-center max-w-[90px] truncate" title="${esc(b.name)}">${esc(b.name)}</th>`).join('')}
      ${cols.map(() => `<th class="px-1 py-0.5 border-r border-[#c2d0e0]">TGT</th><th class="px-1 py-0.5 border-r border-[#c2d0e0]">ACT</th><th class="px-1 py-0.5 border-r border-[#a5b7cd]">ACH%</th>`).join('')}
    </tr>`;
    renderRows(false);
  }

  function renderRows() {
    const cols = cfg.extraCols.filter(c => c.on), bf = cfg.brandFocus.filter(b => b.on);
    let sumT = 0, sumA = 0, cntOA = 0, cntTA = 0;
    for (let i = 0; i < filtered.length; i++) {
      const r = filtered[i]; if (isOutletActive(r)) cntOA++; if (isTspmActive(r)) cntTA++;
      for (const c of cols) {
        const fbAct = c.id === 'vol' ? (txVolMap.get(r.customer) || r.vol) : c.id === 'dist' ? r.dist : c.id === 'cm' ? r.cm : c.id === 'ec' ? r.ec : 0;
        sumT += getVal(r.customer, c.id, 't', c.target); sumA += getVal(r.customer, c.id, 'a', fbAct);
      }
    }
    const html = filtered.slice(0, renderLimit).map(r => {
      const oa = isOutletActive(r), ta = isTspmActive(r);
      const bfCells = bf.map(b => {
        const on = Boolean(getVal(r.customer, '_bf', b.id, 0));
        return `<td class="px-1 py-0.5 border-r border-[#a5b7cd] text-center"><input type="checkbox" data-chk="1" data-id="${esc(r.customer)}" data-c="_bf" data-f="${esc(b.id)}" ${on ? 'checked' : ''} class="cursor-pointer"></td>`;
      }).join('');
      const cells = cols.map(c => {
        const fbAct = c.id === 'vol' ? (txVolMap.get(r.customer) || r.vol) : c.id === 'dist' ? r.dist : c.id === 'cm' ? r.cm : c.id === 'ec' ? r.ec : 0;
        const tgt = getVal(r.customer, c.id, 't', c.target), act = getVal(r.customer, c.id, 'a', fbAct);
        const pct = tgt > 0 ? Math.round((act / tgt) * 100) : (act > 0 ? 100 : 0);
        const cls = pct >= 100 ? 'text-emerald-700 bg-emerald-50' : pct >= 70 ? 'text-amber-700 bg-amber-50' : 'text-rose-700 bg-rose-50';
        return `<td class="p-0 border-r border-[#e2e8f0]"><input type="number" data-id="${esc(r.customer)}" data-c="${esc(c.id)}" data-f="t" value="${tgt}" class="w-12 px-1 py-0.5 text-right bg-transparent focus:bg-[#FFF9DB] outline-none"></td>
                <td class="p-0 border-r border-[#e2e8f0]"><input type="number" data-id="${esc(r.customer)}" data-c="${esc(c.id)}" data-f="a" value="${act}" class="w-12 px-1 py-0.5 text-right bg-transparent focus:bg-sky-50 outline-none"></td>
                <td class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-right font-bold ${cls}">${pct}%</td>`;
      }).join('');
      return `<tr class="hover:bg-[#f4f8fc]">
        <td class="px-2 py-0.5 border-r">${esc(r.wh)}</td>
        <td class="px-2 py-0.5 border-r">${esc(r.region)}</td>
        <td class="px-2 py-0.5 border-r">${esc(r.city)}</td>
        <td class="px-2 py-0.5 border-r text-center font-semibold">${esc(r.ch)}</td>
        <td class="px-2 py-0.5 border-r font-mono font-bold">${esc(r.customer)}</td>
        <td class="px-2 py-0.5 border-r font-bold">${esc(r.company)}</td>
        <td class="px-1.5 py-0.5 border-r text-center">${badgeHtml(oa)}</td>
        <td class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-center">${badgeHtml(ta)}</td>
        ${bfCells}${cells}
      </tr>`;
    }).join('');
    $('csBody').innerHTML = html || `<tr><td colspan="40" class="p-4 text-center text-slate-400">Tidak ada outlet sesuai filter.</td></tr>`;
    $('csBody').querySelectorAll('input[data-id]').forEach(inp => inp.onchange = () => {
      setVal(inp.dataset.id, inp.dataset.c, inp.dataset.f, inp.dataset.chk ? (inp.checked ? 1 : 0) : inp.value);
      if (!inp.dataset.chk) renderRows(false);
    });
    const totPct = sumT > 0 ? ((sumA / sumT) * 100).toFixed(1) : '0.0';
    $('csSummary').innerHTML = `<span>Outlet: ${Math.min(renderLimit, filtered.length)}/${filtered.length} (Master ${rows.length}) | <span class="text-emerald-700">Active: ${cntOA}</span> | <span class="text-emerald-700">TSPM: ${cntTA}</span> | TX: ${txMatched}/${txRawCount} [${txSrc}]</span><span class="px-2 py-0.5 rounded-xs bg-[#1d4b8a] text-white">Total Target: ${sumT.toLocaleString('id-ID')} • Actual: ${sumA.toLocaleString('id-ID')} (${totPct}%)</span>`;
  }

  function exportCsv() {
    const cols = cfg.extraCols.filter(c => c.on), bf = cfg.brandFocus.filter(b => b.on);
    const hdr = ['WH','REGION','CITY','CH','CUSTOMER','COMPANY','OUTLET_ACTIVE','TSPM_ACTIVE', ...bf.map(b => `DBF_${b.name}`), ...cols.flatMap(c => [`${c.label}_TGT`,`${c.label}_ACT`,`${c.label}_ACH%`])];
    const lines = [hdr.join(',')];
    filtered.forEach(r => {
      const oa = isOutletActive(r) ? 'Active' : 'Inactive', ta = isTspmActive(r) ? 'Active' : 'Inactive';
      const bfV = bf.map(b => getVal(r.customer, '_bf', b.id, 0) ? 'YES' : 'NO');
      const vals = cols.flatMap(c => {
        const fbAct = c.id === 'vol' ? (txVolMap.get(r.customer) || r.vol) : c.id === 'dist' ? r.dist : c.id === 'cm' ? r.cm : c.id === 'ec' ? r.ec : 0;
        const tgt = getVal(r.customer, c.id, 't', c.target), act = getVal(r.customer, c.id, 'a', fbAct);
        return [tgt, act, tgt > 0 ? Math.round((act / tgt) * 100) + '%' : '0%'];
      });
      lines.push([r.wh, r.region, r.city, r.ch, r.customer, r.company, oa, ta, ...bfV, ...vals].map(v => `"${String(v).replace(/"/g,'""')}"`).join(','));
    });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type:'text/csv;charset=utf-8;' }));
    a.download = `Callsheet_${pKey()}.csv`; a.click();
  }

  window.mountCallsheetView = function () {
    const sec = ensureSection(); if (!sec) return;
    sec.classList.remove('hidden'); sec.classList.add('flex');
    renderPerMenu(); fillBdSelect();
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20102A] Field Operation > Callsheet');
    if (!rows.length || !txCache.has(pKey())) window.runCallsheetInquiry(false, false); else renderTable();
  };
})();