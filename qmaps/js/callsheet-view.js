// =========================================================================
// QMAPS MODULE: DAILY CALLSHEET (CUST_DETAIL + L3M_BY_OUTLET + SUMMARIZE)
// File: qmaps/js/callsheet-view.js
// =========================================================================
(function () {
  window.__QMAPS_CALLSHEET_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const K_CFG = 'qm_cs_cfg_v6', BATCH = 150;
  const MONS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const FAM_KEYS = ['ESSE_FAM', 'JUARA_FAM', 'OTHER_TSPM', 'WIN_FAM', 'CLIMAX_FAM', 'OTHER_PARTNER'];
  const BD_LIST = ['Target Harian', 'Target Mingguan', 'Target Bulanan'];
  const BD_DIV = { 'Target Bulanan': 1, 'Target Mingguan': 4, 'Target Harian': 25 };

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const fmtBio = v => n(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sumFac = o => n(o?.TSPM) + n(o?.PARTNER);
  const sumFam = o => FAM_KEYS.reduce((a, k) => a + n(o?.[k]), 0);
  const fmtCust8 = v => { const s = String(v ?? '').trim(); return /^\d+$/.test(s) && s.length < 8 ? s.padStart(8, '0') : s; };
  const extractList = j => Array.isArray(j) ? j : (j?.rows || j?.data || j?.items || j?.records || []);
  const parseT = v => { try { return typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); } catch { return {}; } };

  const nowD = new Date(Date.now() + 8 * 36e5), curY = nowD.getUTCFullYear(), curM = nowD.getUTCMonth();
  const curYm = `${curY}-${String(curM + 1).padStart(2, '0')}`;
  const PERIOD_OPTS = [curY, curY - 1].flatMap(y => MONS.map((mn, i) => ({
    label: `${mn}-${y}`, ym: `${y}-${String(i + 1).padStart(2, '0')}`, y, m: i
  })));
  const curLabel = `${MONS[curM]}-${curY}`;

  const loadCfg = () => {
    try {
      const v = JSON.parse(localStorage.getItem(K_CFG) || 'null');
      return v ? { periods: Array.isArray(v.periods) && v.periods.length ? v.periods : [curLabel], targetMode: BD_LIST.includes(v.targetMode) ? v.targetMode : 'Target Harian' }
        : { periods: [curLabel], targetMode: 'Target Harian' };
    } catch { return { periods: [curLabel], targetMode: 'Target Harian' }; }
  };
  const saveCfg = c => { try { localStorage.setItem(K_CFG, JSON.stringify(c)); } catch {} };

  let cfg = loadCfg(), rows = [], filtered = [], prodMap = null, renderLimit = BATCH, sumTab = 'region';
  let txAnySet = new Set(), txTspmSet = new Set(), txRawCount = 0, txSrc = '-';
  let l3mOutletMap = {}, l3mLabel = '-', tgUsers = [], regToLeader = {};
  const monthTxCache = new Map();

  const pKey = () => cfg.periods.slice().sort().join('_') || curLabel;
  const pText = () => cfg.periods.length === 1 ? cfg.periods[0] : cfg.periods.length === PERIOD_OPTS.length ? 'ALL PERIODE' : `${cfg.periods.length} Periode`;
  const badgeHtml = ok => ok
    ? `<span class="inline-block px-1.5 py-0.5 rounded-xs text-[8.5px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-300">Active</span>`
    : `<span class="inline-block px-1.5 py-0.5 rounded-xs text-[8.5px] font-extrabold text-rose-700 bg-rose-50 border border-rose-300">Inactive</span>`;

  async function ensureProdMap(force = false) {
    if (!force && prodMap && Object.keys(prodMap).length) return prodMap;
    const map = {};
    try {
      const r = await fetch(`${API_BASE}/api/product_detail`, { cache:'no-store' });
      extractList(await r.json().catch(() => ({}))).forEach(p => {
        const code = String(p?.['Prod. Code'] || p?.prod_code || '').trim().toUpperCase();
        if (code) map[code] = { brand: String(p['Prod. Name'] || p.prod_name || p.brand || '').trim(), factory: String(p['FACTORY'] || p.factory || '').trim().toUpperCase() };
      });
    } catch {}
    return (prodMap = map);
  }

  async function loadL3mByOutlet() {
    l3mOutletMap = {}; l3mLabel = '-';
    try {
      const r = await fetch(`${API_BASE}/api/sales_detail/l3m_by_outlet?_t=${Date.now()}`, { cache:'no-store' });
      if (!r.ok) return;
      const j = await r.json().catch(() => ({}));
      l3mLabel = j.window_label || '-';
      (Array.isArray(j.rows) ? j.rows : []).forEach(x => { const cid = fmtCust8(x.customer_code); if (cid) l3mOutletMap[cid] = x; });
    } catch {}
  }

  async function loadTargetGoalRef() {
    regToLeader = {};
    try {
      const r = await fetch(`${API_BASE}/api/org-structure?_t=${Date.now()}`, { cache:'no-store' });
      const d = await r.json().catch(() => ({}));
      tgUsers = (d.users || []).filter(u => /^(SR-WS|SR-MO|SR-RT|SR)$/.test(String(u.position || u.role || '').trim().toUpperCase()))
        .map(u => {
          const wh = String(u.wh || '').trim().toUpperCase(), region = String(u.region || '').trim().toUpperCase();
          const leader = String(u.leader || u.leader_name || '-').trim();
          if (region && leader && leader !== '-') regToLeader[region] = leader;
          return { wh, region, leader, _t: parseT(u.targets_2027) };
        });
    } catch { tgUsers = []; }
  }

  function calcGoal(matchFn) {
    const yms = PERIOD_OPTS.filter(o => cfg.periods.includes(o.label)).map(o => o.ym);
    const div = BD_DIV[cfg.targetMode] || 1;
    let fac = 0, fam = 0;
    tgUsers.forEach(u => {
      if (!matchFn(u)) return;
      yms.forEach(ym => { const m = u._t?.[ym] || {}; fac += sumFac(m); fam += sumFam(m); });
    });
    return { fac: fac / div, fam: fam / div };
  }
  const calcGoalByWhReg = (wh = $('csWh')?.value || 'ALL', reg = $('csReg')?.value || 'ALL') => calcGoal(u => {
    const w = wh.toUpperCase().replace(/_WH$/i, ''), uw = u.wh.replace(/_WH$/i, '');
    return (wh === 'ALL' || w.includes(uw) || uw.includes(w)) && (reg === 'ALL' || u.region === reg.toUpperCase());
  });
  const calcGoalByLeader = ldr => calcGoal(u => u.leader.toUpperCase() === String(ldr || '').toUpperCase());

  async function fetchMonthTxSummary(ym, force = false) {
    if (!force && monthTxCache.has(ym)) return monthTxCache.get(ym);
    const [yy, mm] = ym.split('-').map(Number), lastDay = new Date(yy, mm, 0).getDate();
    const pMap = await ensureProdMap(false);
    let rawRows = [], src = '-';
    const tryR2 = async () => {
      try {
        const ar = await fetch(`${API_BASE}/api/sales_detail/archive/${encodeURIComponent(ym)}`);
        if (!ar.ok) return [];
        const arr = extractList(await ar.json().catch(() => ({})));
        if (arr.length) src = 'R2';
        return arr;
      } catch { return []; }
    };
    if (ym < curYm) rawRows = await tryR2();
    if (!rawRows.length) {
      const chunks = [];
      for (let d = 1; d <= lastDay; d += 7) {
        const df = `${ym}-${String(d).padStart(2, '0')}`, dt = `${ym}-${String(Math.min(d + 6, lastDay)).padStart(2, '0')}`;
        let offset = 0, limit = 5000, total = null;
        while (true) {
          try {
            const res = await fetch(`${API_BASE}/api/sales_detail?date_from=${df}&date_to=${dt}&limit=${limit}&offset=${offset}${offset === 0 ? '&include_total=1' : ''}`, { cache:'no-store' });
            if (!res.ok) break;
            const j = await res.json().catch(() => ({})), arr = Array.isArray(j.rows) ? j.rows : [];
            if (offset === 0 && j.total != null) total = Number(j.total);
            chunks.push(...arr); offset += arr.length;
            if (arr.length < limit || (total !== null && offset >= total)) break;
          } catch { break; }
        }
      }
      if (chunks.length) { rawRows = chunks; src = 'D1'; }
      else if (ym >= curYm) rawRows = await tryR2();
    }
    const any = new Set(), tspm = new Set();
    for (let i = 0; i < rawRows.length; i++) {
      const s = rawRows[i];
      const cid = fmtCust8(s.customer_code ?? s['Customer Code'] ?? s.cust_code ?? s.customer ?? s.Customer ?? '');
      if (!cid || (Number(s.sales_qty ?? s['Sales Qty.'] ?? s.qty ?? 0) || 0) <= 0) continue;
      any.add(cid);
      const code = String(s.prod_code ?? s['Prod. Code'] ?? '').trim().toUpperCase();
      const fac = String(s.FACTORY ?? s.factory ?? pMap[code]?.factory ?? '').trim().toUpperCase();
      if (fac === 'TSPM' || fac.includes('TSPM')) tspm.add(cid);
    }
    const summary = { any, tspm, raw: rawRows.length, src };
    if (rawRows.length) monthTxCache.set(ym, summary);
    return summary;
  }

  async function loadSalesTxSets(force = false) {
    const yms = PERIOD_OPTS.filter(o => cfg.periods.includes(o.label)).map(o => o.ym);
    const results = await Promise.all(yms.map(ym => fetchMonthTxSummary(ym, force)));
    const any = new Set(), tspm = new Set(), srcs = new Set(); let raw = 0;
    results.forEach(res => { raw += res.raw; if (res.src && res.src !== '-') srcs.add(res.src); res.any.forEach(id => any.add(id)); res.tspm.forEach(id => tspm.add(id)); });
    txAnySet = any; txTspmSet = tspm; txRawCount = raw; txSrc = [...srcs].join('+') || '-';
  }

  function ensureSection() {
    let sec = $('tab-callsheet'); if (sec) return sec;
    const main = document.querySelector('#appShell main'); if (!main) return null;
    main.insertAdjacentHTML('beforeend', `
      <section id="tab-callsheet" class="hidden flex-1 flex-col min-w-0 min-h-0 overflow-hidden p-2.5 gap-2 bg-[#eef3f8] text-[10.5px]">
        <div class="bg-[#dce6f2] border border-[#a5b7cd] rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span class="text-[11px] font-extrabold text-[#16345d]">▸ Daily Callsheet — L3M Bio Per Outlet &amp; Target Goal MNT.</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" id="csInqBtn" class="px-2.5 py-1 bg-[#1d4b8a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Inquiry</button>
            <button type="button" id="csSumBtn" class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs"><span class="font-extrabold text-[11px] leading-none">Σ</span><span>Summarize</span></button>
            <button type="button" id="csExpBtn" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
            <button type="button" onclick="window.switchTab('utama')" class="px-2.5 py-1 bg-[#d65a5a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
          </div>
        </div>
        <div class="bg-[#f4f7fb] border border-[#a5b7cd] rounded-xs p-2 grid grid-cols-2 md:grid-cols-5 gap-2 shrink-0">
          <div class="relative" id="csPerWrap">
            <label class="block text-[9px] font-bold text-[#1c3557]">PERIODE</label>
            <button type="button" id="csPerBtn" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-[#9eb1c8] rounded-xs font-bold flex items-center justify-between gap-1 cursor-pointer"><span id="csPerLbl" class="truncate">${esc(pText())}</span><span class="text-[8px]">▼</span></button>
            <div id="csPerMenu" class="hidden absolute left-0 top-full mt-1 w-44 max-h-56 overflow-y-auto bg-white border border-[#7c98ba] rounded-xs shadow-xl z-50 p-1 space-y-0.5"></div>
          </div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">BREAKDOWN</label><select id="csBd" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs">${BD_LIST.map(b => `<option value="${esc(b)}" ${b === cfg.targetMode ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">WH</label><select id="csWh" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">REGION</label><select id="csReg" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">CARI OUTLET</label><input id="csQ" type="text" placeholder="Customer / Company / KPP..." class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"></div>
        </div>
        <div id="csSummary" class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-bold text-[#16345d] shrink-0"></div>
        <div class="relative flex-1 min-h-0 bg-white border border-[#9eb1c8] rounded-xs overflow-hidden">
          <div id="csScroll" class="w-full h-full overflow-auto">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead id="csHead" class="sticky top-0 z-10 font-extrabold border-b border-[#9eb1c8]" style="background:#dce6f2;color:#16345d;"></thead>
              <tbody id="csBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
            </table>
          </div>
        </div>
      </section>
      <div id="csSumModal" class="hidden fixed inset-0 z-[9995] bg-slate-950/60 flex items-center justify-center p-3">
        <div class="w-full max-w-6xl max-h-[86vh] bg-white border border-[#7c98ba] rounded-xs shadow-2xl overflow-hidden flex flex-col text-[10px]">
          <div class="bg-[#1E3A5F] text-white px-3 py-2 flex items-center justify-between gap-2 shrink-0">
            <span id="csSumTitle" class="font-extrabold">Σ Summarize — Daily Callsheet</span>
            <button type="button" id="csSumClose" class="cursor-pointer px-1.5 hover:bg-rose-500 rounded-xs font-bold">✕</button>
          </div>
          <div class="bg-[#EDF2F7] border-b border-slate-300 px-3 py-1.5 flex items-center gap-1.5 shrink-0">
            <button type="button" data-sum-tab="region" class="px-2.5 py-1 rounded-xs font-bold cursor-pointer">Summary By Region</button>
            <button type="button" data-sum-tab="leader" class="px-2.5 py-1 rounded-xs font-bold cursor-pointer">Summary By Leader</button>
          </div>
          <div class="flex-1 overflow-auto">
            <table class="w-full border-collapse whitespace-nowrap">
              <thead id="csSumHead" class="sticky top-0 z-10 font-extrabold" style="background:#dce6f2;color:#16345d;"></thead>
              <tbody id="csSumBody" class="divide-y divide-slate-200"></tbody>
              <tfoot id="csSumFoot"></tfoot>
            </table>
          </div>
        </div>
      </div>`);

    renderPerMenu();
    $('csPerBtn').onclick = e => { e.stopPropagation(); $('csPerMenu').classList.toggle('hidden'); };
    document.addEventListener('pointerdown', e => { if (!e.target.closest('#csPerWrap')) $('csPerMenu')?.classList.add('hidden'); });
    $('csInqBtn').onclick = () => window.runCallsheetInquiry(true, true);
    $('csSumBtn').onclick = () => { renderSummarize(); $('csSumModal').classList.remove('hidden'); };
    $('csSumClose').onclick = () => $('csSumModal').classList.add('hidden');
    $('csSumModal').onclick = e => { if (e.target.id === 'csSumModal') $('csSumModal').classList.add('hidden'); };
    $('csSumModal').querySelectorAll('[data-sum-tab]').forEach(b => b.onclick = () => { sumTab = b.dataset.sumTab; renderSummarize(); });
    $('csExpBtn').onclick = exportExcel;
    $('csBd').onchange = () => { cfg.targetMode = $('csBd').value; saveCfg(cfg); renderRows(); };
    ['csWh','csReg'].forEach(id => $(id).onchange = applyFilter);
    let qt; $('csQ').oninput = () => { clearTimeout(qt); qt = setTimeout(applyFilter, 120); };
    $('csScroll').onscroll = e => {
      const el = e.target;
      if (renderLimit < filtered.length && el.scrollTop + el.clientHeight >= el.scrollHeight - 240) {
        renderLimit = Math.min(filtered.length, renderLimit + BATCH); renderRows();
      }
    };
    return $('tab-callsheet');
  }

  function renderPerMenu() {
    const m = $('csPerMenu'); if (!m) return;
    m.innerHTML = `<label class="flex items-center gap-1.5 px-1.5 py-1 border-b border-slate-200 font-bold text-[#1d4b8a] cursor-pointer hover:bg-sky-50"><input type="checkbox" id="csPerAll" ${cfg.periods.length === PERIOD_OPTS.length ? 'checked' : ''}><span>Pilih Semua</span></label>` +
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

  const normRow = r => ({
    wh: String(r['Ws. Name'] || r.ws_name || r.wsName || r['WH'] || r.wh || r.warehouse || '-').trim(),
    region: String(r.region || r.Region || r.REGION || r.reg || '-').trim(),
    city: String(r.city || r.City || r.CITY || r.kota || r.kabupaten || '-').trim(),
    ch: String(r.ch || r.Ch || r.CH || r.channel || r.Channel || r['Ch'] || r['Channel'] || '-').trim(),
    kpp: String(r['Kpp Status'] ?? r['KPP Status'] ?? r.kpp_status ?? r.kppStatus ?? r['KPP'] ?? r.kpp ?? r.Kpp ?? r['Status KPP'] ?? r.is_kpp ?? '-').trim(),
    leader: String(r.leader_name || r.leader || '').trim(),
    customer: fmtCust8(r.customer ?? r.Customer ?? r['Customer'] ?? r.cust_id ?? r['Cust. ID'] ?? r.outlet_id ?? ''),
    company: String(r.company || r.Company || r['Company'] || r.cust_name || r['Cust. Name'] || r.outlet_name || '-').trim()
  });

  const isOutletActive = r => txAnySet.has(r.customer) || sumFac(l3mOutletMap[r.customer]) > 0;
  const isTspmActive = r => txTspmSet.has(r.customer) || n(l3mOutletMap[r.customer]?.TSPM) > 0;

  window.runCallsheetInquiry = async function (showMsg = false, force = false) {
    $('csBody').innerHTML = `<tr><td colspan="19" class="p-4 text-center text-slate-500">Memuat cust_detail, L3M per outlet &amp; Target Goal MNT...</td></tr>`;
    try {
      const custP = (!force && rows.length) ? Promise.resolve(null) : fetch(`${API_BASE}/api/cust_detail`, { cache:'no-store' }).then(r => r.json()).catch(() => ({}));
      const [custJson] = await Promise.all([custP, loadSalesTxSets(force), loadL3mByOutlet(), (!tgUsers.length || force) ? loadTargetGoalRef() : Promise.resolve()]);
      if (custJson) {
        rows = extractList(custJson).map(normRow).filter(x => x.customer || x.company !== '-');
        $('csWh').innerHTML = `<option value="ALL">ALL</option>` + [...new Set(rows.map(x => x.wh).filter(Boolean))].sort().map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
        $('csReg').innerHTML = `<option value="ALL">ALL</option>` + [...new Set(rows.map(x => x.region).filter(Boolean))].sort().map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
      }
      applyFilter();
      if (showMsg) window.showToast?.(`Daily Callsheet dimuat (${rows.length} outlet • L3M: ${l3mLabel} • TX: ${txRawCount.toLocaleString('id-ID')} [${txSrc}])`, 'success');
    } catch (e) {
      $('csBody').innerHTML = `<tr><td colspan="19" class="p-4 text-center text-rose-600 font-bold">Gagal memuat data: ${esc(e.message)}</td></tr>`;
    }
  };

  function applyFilter() {
    const wh = $('csWh')?.value || 'ALL', reg = $('csReg')?.value || 'ALL', q = ($('csQ')?.value || '').trim().toLowerCase();
    filtered = rows.filter(r => (wh === 'ALL' || r.wh === wh) && (reg === 'ALL' || r.region === reg) && (!q || r.customer.toLowerCase().includes(q) || r.company.toLowerCase().includes(q) || r.city.toLowerCase().includes(q) || r.ch.toLowerCase().includes(q) || r.kpp.toLowerCase().includes(q)));
    renderLimit = BATCH; renderTable();
  }

  function renderTable() {
    $('csHead').innerHTML = `<tr>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">WH</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">REGION</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">CITY</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-center">CH</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-center">KPP</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">CUSTOMER</th>
      <th rowspan="2" class="px-2 py-1 border-r border-[#a5b7cd] text-left">COMPANY</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-[#a5b7cd] text-center">OUTLET<br>ACTIVE</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-[#a5b7cd] text-center">TSPM<br>ACTIVE</th>
      <th colspan="10" class="px-2 py-1 border-b border-[#a5b7cd] text-center" style="background:#cfe0f5;">${esc(pText())}</th>
    </tr><tr class="text-[9px]" style="background:#e8eff7;">
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">TSPM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">PARTNER</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]" style="background:#dcfce7;color:#065f46;">TOTAL FACTORY</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">ESSE FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">JUARA FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">OTHER TSPM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">WIN FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">CLIMAX FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd]">OTHER PARTNER</th>
      <th class="px-1.5 py-1" style="background:#dcfce7;color:#065f46;">TOTAL FAM</th>
    </tr>`;
    renderRows();
  }

  function renderRows() {
    let cntOA = 0, cntTA = 0, sumFacL3m = 0, sumFamL3m = 0;
    for (let i = 0; i < filtered.length; i++) {
      const r = filtered[i], o = l3mOutletMap[r.customer] || {};
      if (isOutletActive(r)) cntOA++;
      if (isTspmActive(r)) cntTA++;
      sumFacL3m += sumFac(o); sumFamL3m += sumFam(o);
    }
    const tg = calcGoalByWhReg();
    const bioCell = v => `<td class="px-1.5 py-0.5 border-r border-[#cbd5e1] text-right font-mono" style="color:#64748b;">${fmtBio(v)}</td>`;
    const totCell = (v, brd) => `<td class="px-1.5 py-0.5 ${brd ? 'border-r border-[#a5b7cd]' : ''} text-right font-mono font-extrabold" style="background:#dcfce7;color:#065f46;">${fmtBio(v)}</td>`;
    $('csBody').innerHTML = filtered.slice(0, renderLimit).map(r => {
      const o = l3mOutletMap[r.customer] || {};
      return `<tr class="hover:bg-[#f4f8fc]">
        <td class="px-2 py-0.5 border-r">${esc(r.wh)}</td>
        <td class="px-2 py-0.5 border-r">${esc(r.region)}</td>
        <td class="px-2 py-0.5 border-r">${esc(r.city)}</td>
        <td class="px-2 py-0.5 border-r text-center font-semibold">${esc(r.ch)}</td>
        <td class="px-2 py-0.5 border-r text-center font-semibold">${esc(r.kpp)}</td>
        <td class="px-2 py-0.5 border-r font-mono font-bold">${esc(r.customer)}</td>
        <td class="px-2 py-0.5 border-r font-bold">${esc(r.company)}</td>
        <td class="px-1.5 py-0.5 border-r text-center">${badgeHtml(isOutletActive(r))}</td>
        <td class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-center">${badgeHtml(isTspmActive(r))}</td>
        ${bioCell(o.TSPM)}${bioCell(o.PARTNER)}${totCell(sumFac(o), true)}
        ${FAM_KEYS.map(k => bioCell(o[k])).join('')}${totCell(sumFam(o), false)}
      </tr>`;
    }).join('') || `<tr><td colspan="19" class="p-4 text-center text-slate-400">Tidak ada outlet sesuai filter.</td></tr>`;
    const ach = tg.fac > 0 ? ((sumFacL3m / tg.fac) * 100).toFixed(1) : '0.0';
    $('csSummary').innerHTML = `<span>Outlet: ${Math.min(renderLimit, filtered.length)}/${filtered.length} (Master ${rows.length}) | <span class="text-emerald-700">Active: ${cntOA}</span> | <span class="text-emerald-700">TSPM: ${cntTA}</span> | L3M: ${esc(l3mLabel)} | TX: ${txRawCount.toLocaleString('id-ID')} [${txSrc}]</span><span class="px-2 py-0.5 rounded-xs text-white" style="background:#15803d;">L3M Bio Fac: ${fmtBio(sumFacL3m)} • FAM: ${fmtBio(sumFamL3m)} | Goal (${esc(cfg.targetMode)}): ${fmtBio(tg.fac)} (${ach}%)</span>`;
  }

  function renderSummarize() {
    const isLdr = sumTab === 'leader';
    $('csSumTitle').textContent = `Σ Summarize — ${isLdr ? 'By Leader' : 'By Region'} (${pText()} • ${cfg.targetMode})`;
    $('csSumModal').querySelectorAll('[data-sum-tab]').forEach(b => {
      const act = b.dataset.sumTab === sumTab;
      b.style.background = act ? '#2B547E' : '#ffffff';
      b.style.color = act ? '#ffffff' : '#1e3a5f';
      b.style.border = `1px solid ${act ? '#1E3A5F' : '#cbd5e1'}`;
    });
    $('csSumHead').innerHTML = `<tr class="border-b border-[#a5b7cd]">
      <th class="px-2 py-1 border-r border-[#a5b7cd] text-left">WH</th>
      <th class="px-2 py-1 border-r border-[#a5b7cd] text-left">${isLdr ? 'LEADER' : 'REGION'}</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">OUTLET</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">ACTIVE</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">TSPM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">TSPM BIO</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">PARTNER</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right" style="background:#dcfce7;color:#065f46;">TOTAL FACTORY</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">ESSE FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">JUARA FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">OTHER TSPM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">WIN FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">CLIMAX FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">OTHER PARTNER</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right" style="background:#dcfce7;color:#065f46;">TOTAL FAM</th>
      <th class="px-1.5 py-1 border-r border-[#a5b7cd] text-right">GOAL</th>
      <th class="px-1.5 py-1 text-right">ACH%</th>
    </tr>`;

    const map = new Map(), grand = { cnt:0, act:0, tspm:0, TSPM:0, PARTNER:0, ESSE_FAM:0, JUARA_FAM:0, OTHER_TSPM:0, WIN_FAM:0, CLIMAX_FAM:0, OTHER_PARTNER:0, goal:0 };
    filtered.forEach(r => {
      const ldr = r.leader || regToLeader[r.region.toUpperCase()] || '-';
      const key2 = isLdr ? ldr : r.region, k = `${r.wh}||${key2}`;
      if (!map.has(k)) map.set(k, { wh:r.wh, label:key2, cnt:0, act:0, tspm:0, TSPM:0, PARTNER:0, ESSE_FAM:0, JUARA_FAM:0, OTHER_TSPM:0, WIN_FAM:0, CLIMAX_FAM:0, OTHER_PARTNER:0 });
      const g = map.get(k), o = l3mOutletMap[r.customer] || {};
      g.cnt++; grand.cnt++;
      if (isOutletActive(r)) { g.act++; grand.act++; }
      if (isTspmActive(r)) { g.tspm++; grand.tspm++; }
      ['TSPM','PARTNER',...FAM_KEYS].forEach(c => { const v = n(o[c]); g[c] += v; grand[c] += v; });
    });
    const list = [...map.values()].sort((a, b) => a.wh.localeCompare(b.wh) || a.label.localeCompare(b.label));
    $('csSumBody').innerHTML = list.map(g => {
      const tf = sumFac(g), tfam = sumFam(g), goal = (isLdr ? calcGoalByLeader(g.label) : calcGoalByWhReg(g.wh, g.label)).fac;
      grand.goal += goal;
      const ach = goal > 0 ? ((tf / goal) * 100).toFixed(1) + '%' : '-';
      const rowBg = isLdr ? 'background:#1d4b8a;color:#ffffff;font-weight:700;' : '';
      const totBg = isLdr ? 'background:#16345d;color:#fde68a;' : 'background:#dcfce7;color:#065f46;';
      return `<tr style="${rowBg}" class="${isLdr ? '' : 'hover:bg-[#f4f8fc]'}">
        <td class="px-2 py-0.5 border-r">${esc(g.wh)}</td>
        <td class="px-2 py-0.5 border-r font-bold">${esc(g.label)}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono">${g.cnt}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono">${g.act}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono">${g.tspm}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono">${fmtBio(g.TSPM)}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono">${fmtBio(g.PARTNER)}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono font-extrabold" style="${totBg}">${fmtBio(tf)}</td>
        ${FAM_KEYS.map(k => `<td class="px-1.5 py-0.5 border-r text-right font-mono">${fmtBio(g[k])}</td>`).join('')}
        <td class="px-1.5 py-0.5 border-r text-right font-mono font-extrabold" style="${totBg}">${fmtBio(tfam)}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono">${fmtBio(goal)}</td>
        <td class="px-1.5 py-0.5 text-right font-mono font-bold">${ach}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="17" class="p-4 text-center text-slate-400">Tidak ada data.</td></tr>`;
    const gTf = sumFac(grand), gAch = grand.goal > 0 ? ((gTf / grand.goal) * 100).toFixed(1) + '%' : '-';
    $('csSumFoot').innerHTML = `<tr class="font-extrabold text-white" style="background:#15803d;">
      <td colspan="2" class="px-2 py-1 border-r border-[#14532d]">★ TOTAL AMO (${list.length} ${isLdr ? 'Leader' : 'Region'})</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${grand.cnt}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${grand.act}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${grand.tspm}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${fmtBio(grand.TSPM)}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${fmtBio(grand.PARTNER)}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono" style="background:#166534;color:#fef08a;">${fmtBio(gTf)}</td>
      ${FAM_KEYS.map(k => `<td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${fmtBio(grand[k])}</td>`).join('')}
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono" style="background:#166534;color:#fef08a;">${fmtBio(sumFam(grand))}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${fmtBio(grand.goal)}</td>
      <td class="px-1.5 py-1 text-right font-mono">${gAch}</td>
    </tr>`;
  }

  function exportExcel() {
    const hdr = ['WH','REGION','CITY','CH','KPP','CUSTOMER','COMPANY','OUTLET_ACTIVE','TSPM_ACTIVE','TSPM','PARTNER','TOTAL_FACTORY',...FAM_KEYS,'TOTAL_FAM'];
    const lines = [hdr.join(',')];
    filtered.forEach(r => {
      const o = l3mOutletMap[r.customer] || {};
      const l3mV = [n(o.TSPM).toFixed(2), n(o.PARTNER).toFixed(2), sumFac(o).toFixed(2), ...FAM_KEYS.map(k => n(o[k]).toFixed(2)), sumFam(o).toFixed(2)];
      lines.push([r.wh, r.region, r.city, r.ch, r.kpp, r.customer, r.company, isOutletActive(r)?'Active':'Inactive', isTspmActive(r)?'Active':'Inactive', ...l3mV].map(v => `"${String(v).replace(/"/g,'""')}"`).join(','));
    });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' }));
    a.download = `Daily_Callsheet_${pKey()}.csv`; a.click();
  }

  window.mountCallsheetView = function () {
    const sec = ensureSection(); if (!sec) return;
    sec.classList.remove('hidden'); sec.classList.add('flex');
    renderPerMenu();
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20102A] Field Operation > Daily Callsheet');
    if (!rows.length) window.runCallsheetInquiry(false, false); else renderTable();
  };
})();