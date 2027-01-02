// =========================================================================
// QMAPS MODULE: DAILY CALLSHEET (FREEZE BASE COLS + FULLSCREEN SUMMARIZE %)
// File: qmaps/js/callsheet-view.js
// =========================================================================
(function () {
  window.__QMAPS_CALLSHEET_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const K_CFG = 'qm_cs_cfg_v7', BATCH = 120;
  const MONS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const FAC_KEYS = ['TSPM', 'PARTNER'];
  const FAM_KEYS = ['ESSE_FAM', 'JUARA_FAM', 'OTHER_TSPM', 'WIN_FAM', 'CLIMAX_FAM', 'OTHER_PARTNER'];
  const GROUPS = [
    { k:'TSPM', l:'TSPM' }, { k:'PARTNER', l:'PARTNER' }, { k:'_FAC', l:'TOTAL FACTORY', tot:true },
    { k:'ESSE_FAM', l:'ESSE FAM' }, { k:'JUARA_FAM', l:'JUARA FAM' }, { k:'OTHER_TSPM', l:'OTHER TSPM' },
    { k:'WIN_FAM', l:'WIN FAM' }, { k:'CLIMAX_FAM', l:'CLIMAX FAM' }, { k:'OTHER_PARTNER', l:'OTHER PARTNER' },
    { k:'_FAM', l:'TOTAL FAM', tot:true }
  ];
  const FREEZE = [
    { k:'wh', l:'WH', w:105, left:0, al:'left' },
    { k:'region', l:'REGION', w:52, left:105, al:'left' },
    { k:'city', l:'CITY', w:48, left:157, al:'left' },
    { k:'ch', l:'CH', w:36, left:205, al:'center' },
    { k:'kpp', l:'KPP', w:60, left:241, al:'center' },
    { k:'customer', l:'CUSTOMER', w:68, left:301, al:'left' },
    { k:'company', l:'COMPANY', w:155, left:369, al:'left', last:true }
  ];
  const BD_LIST = ['Target Harian', 'Target Mingguan', 'Target Bulanan'];
  const BD_DIV = { 'Target Bulanan': 1, 'Target Mingguan': 4, 'Target Harian': 25 };

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const fmtBio = v => n(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = (v, tot) => tot > 0 ? ((v / tot) * 100).toFixed(1) + '%' : '0.0%';
  const sumFac = o => n(o?.TSPM) + n(o?.PARTNER);
  const sumFam = o => FAM_KEYS.reduce((a, k) => a + n(o?.[k]), 0);
  const gVal = (o, k) => k === '_FAC' ? sumFac(o) : k === '_FAM' ? sumFam(o) : n(o?.[k]);
  const zeroBio = () => Object.fromEntries([...FAC_KEYS, ...FAM_KEYS].map(k => [k, 0]));
  const fmtCust8 = v => { const s = String(v ?? '').trim(); return /^\d+$/.test(s) && s.length < 8 ? s.padStart(8, '0') : s; };
  const extractList = j => Array.isArray(j) ? j : (j?.rows || j?.data || j?.items || j?.records || []);
  const parseT = v => { try { return typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); } catch { return {}; } };
  const fzCss = (f, bg, z) => `position:sticky;left:${f.left}px;z-index:${z};width:${f.w}px;min-width:${f.w}px;max-width:${f.w}px;background:${bg};${f.last ? 'box-shadow:2px 0 4px rgba(15,23,42,.12);border-right:2px solid #94a3b8;' : 'border-right:1px solid #a5b7cd;'}`;

  const nowD = new Date(Date.now() + 8 * 36e5), curY = nowD.getUTCFullYear(), curM = nowD.getUTCMonth();
  const curYm = `${curY}-${String(curM + 1).padStart(2, '0')}`;
  const PERIOD_OPTS = [curY, curY - 1].flatMap(y => MONS.map((mn, i) => ({
    label: `${mn}-${y}`, ym: `${y}-${String(i + 1).padStart(2, '0')}`
  })));
  const curLabel = `${MONS[curM]}-${curY}`;

  const loadCfg = () => {
    try {
      const v = JSON.parse(localStorage.getItem(K_CFG) || 'null');
      return { period: v && PERIOD_OPTS.some(o => o.label === v.period) ? v.period : curLabel, targetMode: v && BD_LIST.includes(v.targetMode) ? v.targetMode : 'Target Bulanan' };
    } catch { return { period: curLabel, targetMode: 'Target Bulanan' }; }
  };
  const saveCfg = c => { try { localStorage.setItem(K_CFG, JSON.stringify(c)); } catch {} };

  let cfg = loadCfg(), rows = [], filtered = [], prodMap = null, renderLimit = BATCH, sumTab = 'region';
  let txAnySet = new Set(), txTspmSet = new Set(), txBioMap = {}, txRawCount = 0, txSrc = '-';
  let l3mOutletMap = {}, l3mLabel = '-', tgUsers = [], regToLeader = {};
  const monthTxCache = new Map();

  const curOpt = () => PERIOD_OPTS.find(o => o.label === cfg.period) || PERIOD_OPTS[0];
  const badgeHtml = ok => ok
    ? `<span class="inline-block px-1.5 py-0.5 rounded-xs text-[8.5px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-300">Active</span>`
    : `<span class="inline-block px-1.5 py-0.5 rounded-xs text-[8.5px] font-extrabold text-rose-700 bg-rose-50 border border-rose-300">Inactive</span>`;

  function addBio(dst, pm, bio) {
    if (!bio) return;
    const isP = pm.fac.includes('PARTNER') || pm.fam.includes('OTHER PARTNER');
    if (isP) dst.PARTNER += bio; else dst.TSPM += bio;
    if (pm.fam.includes('ESSE')) dst.ESSE_FAM += bio;
    else if (pm.fam.includes('JUARA')) dst.JUARA_FAM += bio;
    else if (pm.fam.includes('WIN')) dst.WIN_FAM += bio;
    else if (pm.fam.includes('CLIMAX')) dst.CLIMAX_FAM += bio;
    else if (isP) dst.OTHER_PARTNER += bio;
    else dst.OTHER_TSPM += bio;
  }

  async function ensureProdMap(force = false) {
    if (!force && prodMap && Object.keys(prodMap).length) return prodMap;
    const map = {};
    try {
      const r = await fetch(`${API_BASE}/api/product_detail`, { cache:'no-store' });
      extractList(await r.json().catch(() => ({}))).forEach(p => {
        const code = String(p?.['Prod. Code'] || p?.prod_code || '').trim().toUpperCase();
        if (code) map[code] = { stick: n(p.Stick ?? p.stick ?? p.sticks), fac: String(p.FACTORY || p.factory || '').trim().toUpperCase(), fam: String(p.FAM || p.fam || '').trim().toUpperCase() };
      });
    } catch {}
    return (prodMap = map);
  }

  async function loadL3mByOutlet() {
    l3mOutletMap = {}; l3mLabel = '-';
    try {
      const r = await fetch(`${API_BASE}/api/sales_detail/l3m_by_outlet?_t=${Date.now()}`, { cache:'no-store' });
      if (r.ok) {
        const j = await r.json().catch(() => ({})), arr = Array.isArray(j.rows) ? j.rows : [];
        if (arr.length) { l3mLabel = j.window_label || 'L3M'; arr.forEach(x => { const cid = fmtCust8(x.customer_code); if (cid) l3mOutletMap[cid] = x; }); return; }
      }
    } catch {}
    try {
      const r = await fetch(`${API_BASE}/api/sales_detail/l3m_summary?_t=${Date.now()}`, { cache:'no-store' });
      if (!r.ok) return;
      const j = await r.json().catch(() => ({})), arr = Array.isArray(j.rows) ? j.rows : [];
      if (arr.length) {
        const div = (Array.isArray(j.l3mMonths) && j.l3mMonths.length) || 3;
        l3mLabel = `${j.windowLabel || 'L3M'} (÷${div})`;
        arr.forEach(x => { const cid = fmtCust8(x.customer_code), v = n(x.total_vol_l3m) / div; if (cid && v) l3mOutletMap[cid] = { ...zeroBio(), TSPM: v }; });
      }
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
    const ym = curOpt().ym, div = BD_DIV[cfg.targetMode] || 1; let fac = 0, fam = 0;
    tgUsers.forEach(u => { if (!matchFn(u)) return; const m = u._t?.[ym] || {}; fac += sumFac(m); fam += sumFam(m); });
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
        if (arr.length) src = 'R2'; return arr;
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
    const any = new Set(), tspm = new Set(), bioMap = {};
    for (let i = 0; i < rawRows.length; i++) {
      const s = rawRows[i];
      const cid = fmtCust8(s.customer_code ?? s['Customer Code'] ?? s.cust_code ?? s.customer ?? s.Customer ?? '');
      const qty = n(s.sales_qty ?? s['Sales Qty.'] ?? s.qty);
      if (!cid || qty <= 0) continue;
      any.add(cid);
      const code = String(s.prod_code ?? s['Prod. Code'] ?? '').trim().toUpperCase();
      const pm = pMap[code] || { stick: n(s.Stick ?? s.stick), fac: String(s.FACTORY ?? s.factory ?? '').trim().toUpperCase(), fam: String(s.FAM ?? s.fam ?? '').trim().toUpperCase() };
      if (pm.fac.includes('TSPM')) tspm.add(cid);
      bioMap[cid] = bioMap[cid] || zeroBio();
      addBio(bioMap[cid], pm, (qty * pm.stick) / 10000);
    }
    const summary = { any, tspm, bioMap, raw: rawRows.length, src };
    if (rawRows.length) monthTxCache.set(ym, summary);
    return summary;
  }

  async function loadSalesTxSets(force = false) {
    const res = await fetchMonthTxSummary(curOpt().ym, force);
    txAnySet = res.any; txTspmSet = res.tspm; txBioMap = res.bioMap; txRawCount = res.raw; txSrc = res.src;
  }

  function ensureSection() {
    let sec = $('tab-callsheet'); if (sec) return sec;
    const main = document.querySelector('#appShell main'); if (!main) return null;
    main.insertAdjacentHTML('beforeend', `
      <section id="tab-callsheet" class="hidden flex-1 flex-col min-w-0 min-h-0 overflow-hidden p-2.5 gap-2 bg-[#eef3f8] text-[10.5px]">
        <div class="bg-[#dce6f2] border border-[#a5b7cd] rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span class="text-[11px] font-extrabold text-[#16345d]">▸ Daily Callsheet — Target (L3M), Ach &amp; Gap Bio Per Outlet</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" id="csInqBtn" class="px-2.5 py-1 bg-[#1d4b8a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Inquiry</button>
            <button type="button" id="csSumBtn" class="px-2.5 py-1 bg-[#2B547E] hover:bg-[#1E3A5F] text-white border border-[#1E3A5F] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs"><span class="font-extrabold text-[11px] leading-none">Σ</span><span>Summarize</span></button>
            <button type="button" id="csExpBtn" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
            <button type="button" onclick="window.switchTab('utama')" class="px-2.5 py-1 bg-[#d65a5a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
          </div>
        </div>
        <div class="bg-[#f4f7fb] border border-[#a5b7cd] rounded-xs p-2 grid grid-cols-2 md:grid-cols-5 gap-2 shrink-0">
          <div><label class="block text-[9px] font-bold text-[#1c3557]">PERIODE</label><select id="csPerSel" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-[#9eb1c8] rounded-xs font-bold">${PERIOD_OPTS.map(o => `<option value="${o.label}" ${o.label === cfg.period ? 'selected' : ''}>${o.label}</option>`).join('')}</select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">BREAKDOWN</label><select id="csBd" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs">${BD_LIST.map(b => `<option value="${esc(b)}" ${b === cfg.targetMode ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">WH</label><select id="csWh" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">REGION</label><select id="csReg" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">CARI OUTLET</label><input id="csQ" type="text" placeholder="Customer / Company / KPP..." class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"></div>
        </div>
        <div id="csSummary" class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-bold text-[#16345d] shrink-0"></div>
        <div class="relative flex-1 min-h-0 bg-white border border-[#9eb1c8] rounded-xs overflow-hidden">
          <div id="csScroll" class="w-full h-full overflow-auto">
            <table class="border-collapse text-[10px] whitespace-nowrap w-max min-w-full">
              <thead id="csHead" class="sticky top-0 z-20 font-extrabold border-b border-[#9eb1c8]" style="background:#dce6f2;color:#16345d;"></thead>
              <tbody id="csBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
            </table>
          </div>
        </div>
      </section>
      <div id="csSumModal" class="hidden fixed inset-0 z-[9995] bg-white w-screen h-screen flex-col overflow-hidden text-[10px]">
        <div class="bg-[#1E3A5F] text-white px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
          <span id="csSumTitle" class="text-[12px] font-extrabold">Σ Summarize — Daily Callsheet</span>
          <button type="button" id="csSumClose" class="px-3 py-1 bg-[#d65a5a] hover:bg-rose-600 text-white rounded-xs text-[10px] font-bold cursor-pointer">Close</button>
        </div>
        <div class="bg-[#EDF2F7] border-b border-slate-300 px-3 py-1.5 flex items-center gap-1.5 shrink-0">
          <button type="button" data-sum-tab="region" class="px-2.5 py-1 rounded-xs font-bold cursor-pointer">Summary By Region</button>
          <button type="button" data-sum-tab="leader" class="px-2.5 py-1 rounded-xs font-bold cursor-pointer">Summary By Leader</button>
        </div>
        <div class="flex-1 min-h-0 overflow-auto bg-[#F8FAFC]">
          <table class="border-collapse whitespace-nowrap w-max min-w-full bg-white">
            <thead id="csSumHead" class="sticky top-0 z-20 font-extrabold" style="background:#dce6f2;color:#16345d;"></thead>
            <tbody id="csSumBody" class="divide-y divide-slate-200"></tbody>
            <tfoot id="csSumFoot" class="sticky bottom-0 z-20"></tfoot>
          </table>
        </div>
      </div>`);

    $('csPerSel').onchange = () => { cfg.period = $('csPerSel').value; saveCfg(cfg); window.runCallsheetInquiry(false, false); };
    $('csInqBtn').onclick = () => window.runCallsheetInquiry(true, true);
    $('csSumBtn').onclick = () => { renderSummarize(); const m = $('csSumModal'); m.classList.remove('hidden'); m.classList.add('flex'); };
    $('csSumClose').onclick = () => { const m = $('csSumModal'); m.classList.add('hidden'); m.classList.remove('flex'); };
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

  // Murni sesuai transaksi pada filter bulan terpilih
  const isOutletActive = r => txAnySet.has(r.customer);
  const isTspmActive = r => txTspmSet.has(r.customer);

  window.runCallsheetInquiry = async function (showMsg = false, force = false) {
    $('csBody').innerHTML = `<tr><td colspan="39" class="p-4 text-center text-slate-500">Memuat cust_detail, L3M &amp; realisasi ${esc(cfg.period)}...</td></tr>`;
    try {
      const custP = (!force && rows.length) ? Promise.resolve(null) : fetch(`${API_BASE}/api/cust_detail`, { cache:'no-store' }).then(r => r.json()).catch(() => ({}));
      const [custJson] = await Promise.all([custP, loadSalesTxSets(force), (!Object.keys(l3mOutletMap).length || force) ? loadL3mByOutlet() : Promise.resolve(), (!tgUsers.length || force) ? loadTargetGoalRef() : Promise.resolve()]);
      if (custJson) {
        rows = extractList(custJson).map(normRow).filter(x => x.customer || x.company !== '-');
        $('csWh').innerHTML = `<option value="ALL">ALL</option>` + [...new Set(rows.map(x => x.wh).filter(Boolean))].sort().map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
        $('csReg').innerHTML = `<option value="ALL">ALL</option>` + [...new Set(rows.map(x => x.region).filter(Boolean))].sort().map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
      }
      applyFilter();
      if (showMsg) window.showToast?.(`Daily Callsheet dimuat (${rows.length} outlet • L3M: ${l3mLabel} • TX: ${txRawCount.toLocaleString('id-ID')} [${txSrc}])`, 'success');
    } catch (e) {
      $('csBody').innerHTML = `<tr><td colspan="39" class="p-4 text-center text-rose-600 font-bold">Gagal memuat data: ${esc(e.message)}</td></tr>`;
    }
  };

  function applyFilter() {
    const wh = $('csWh')?.value || 'ALL', reg = $('csReg')?.value || 'ALL', q = ($('csQ')?.value || '').trim().toLowerCase();
    filtered = rows.filter(r => (wh === 'ALL' || r.wh === wh) && (reg === 'ALL' || r.region === reg) && (!q || r.customer.toLowerCase().includes(q) || r.company.toLowerCase().includes(q) || r.city.toLowerCase().includes(q) || r.ch.toLowerCase().includes(q) || r.kpp.toLowerCase().includes(q)));
    renderLimit = BATCH; renderTable();
  }

  function renderTable() {
    $('csHead').innerHTML = `<tr>
      ${FREEZE.map(f => `<th rowspan="3" class="px-1.5 py-1 border-b border-[#a5b7cd] text-${f.al}" style="${fzCss(f, '#dce6f2', 30)}">${f.l}</th>`).join('')}
      <th rowspan="3" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-center">OUTLET<br>ACTIVE</th>
      <th rowspan="3" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-center">TSPM<br>ACTIVE</th>
      <th colspan="30" class="px-2 py-1 border-b border-[#a5b7cd] text-center" style="background:#cfe0f5;">${esc(cfg.period)} — ${esc(cfg.targetMode)} (Bio)</th>
    </tr><tr class="text-[9px]" style="background:#e8eff7;">
      ${GROUPS.map(g => `<th colspan="3" class="px-1.5 py-0.5 border-r border-b border-[#a5b7cd] text-center" style="${g.tot ? 'background:#dcfce7;color:#065f46;' : ''}">${g.l}</th>`).join('')}
    </tr><tr class="text-[8.5px]" style="background:#f1f5f9;">
      ${GROUPS.map(g => { const bg = g.tot ? 'background:#dcfce7;color:#065f46;' : ''; return `<th class="px-1 py-0.5 border-r border-[#cbd5e1]" style="${bg}">TGT</th><th class="px-1 py-0.5 border-r border-[#cbd5e1]" style="${bg}">ACH</th><th class="px-1 py-0.5 border-r border-[#a5b7cd]" style="${bg}">GAP</th>`; }).join('')}
    </tr>`;
    renderRows();
  }

  function renderRows() {
    const div = BD_DIV[cfg.targetMode] || 1;
    let cntOA = 0, cntTA = 0, tFac = 0, aFac = 0;
    for (let i = 0; i < filtered.length; i++) {
      const r = filtered[i]; if (isOutletActive(r)) cntOA++; if (isTspmActive(r)) cntTA++;
      tFac += sumFac(l3mOutletMap[r.customer]) / div; aFac += sumFac(txBioMap[r.customer]);
    }
    const gCells = (tO, aO) => GROUPS.map(g => {
      const t = gVal(tO, g.k) / div, a = gVal(aO, g.k), gp = a - t;
      const totBg = g.tot ? 'background:#dcfce7;color:#065f46;font-weight:800;' : '';
      return `<td class="px-1.5 py-0.5 border-r border-[#e2e8f0] text-right font-mono" style="${g.tot ? totBg : 'color:#64748b;'}">${fmtBio(t)}</td>
              <td class="px-1.5 py-0.5 border-r border-[#e2e8f0] text-right font-mono" style="${g.tot ? totBg : 'color:#0f172a;'}">${fmtBio(a)}</td>
              <td class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-right font-mono font-bold" style="${g.tot ? 'background:#dcfce7;' : ''}${gp >= 0 ? 'color:#059669;' : 'color:#dc2626;'}">${fmtBio(gp)}</td>`;
    }).join('');
    $('csBody').innerHTML = filtered.slice(0, renderLimit).map((r, ri) => {
      const bg = ri % 2 ? '#f8fafc' : '#ffffff';
      return `<tr style="background:${bg};">
        ${FREEZE.map(f => `<td class="px-1.5 py-0.5 text-${f.al} truncate ${f.k === 'customer' ? 'font-mono font-bold' : f.k === 'company' ? 'font-bold' : ''}" style="${fzCss(f, bg, 5)}" title="${esc(r[f.k])}">${esc(r[f.k])}</td>`).join('')}
        <td class="px-1.5 py-0.5 border-r text-center">${badgeHtml(isOutletActive(r))}</td>
        <td class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-center">${badgeHtml(isTspmActive(r))}</td>
        ${gCells(l3mOutletMap[r.customer] || {}, txBioMap[r.customer] || {})}
      </tr>`;
    }).join('') || `<tr><td colspan="39" class="p-4 text-center text-slate-400">Tidak ada outlet sesuai filter.</td></tr>`;
    const tg = calcGoalByWhReg();
    $('csSummary').innerHTML = `<span>Outlet: ${Math.min(renderLimit, filtered.length)}/${filtered.length} (Master ${rows.length}) | <span class="text-emerald-700">Active: ${fmtPct(cntOA, filtered.length)}</span> | <span class="text-emerald-700">TSPM: ${fmtPct(cntTA, filtered.length)}</span> | L3M: ${esc(l3mLabel)} | TX: ${txRawCount.toLocaleString('id-ID')} [${txSrc}]</span><span class="px-2 py-0.5 rounded-xs text-white" style="background:#15803d;">TGT: ${fmtBio(tFac)} • ACH: ${fmtBio(aFac)} • GAP: ${fmtBio(aFac - tFac)} | Goal: ${fmtBio(tg.fac)}</span>`;
  }

  function renderSummarize() {
    const isLdr = sumTab === 'leader', div = BD_DIV[cfg.targetMode] || 1;
    $('csSumTitle').textContent = `Σ Summarize — ${isLdr ? 'By Leader' : 'By Region'} (${cfg.period} • ${cfg.targetMode})`;
    $('csSumModal').querySelectorAll('[data-sum-tab]').forEach(b => {
      const act = b.dataset.sumTab === sumTab;
      b.style.background = act ? '#2B547E' : '#ffffff'; b.style.color = act ? '#ffffff' : '#1e3a5f';
      b.style.border = `1px solid ${act ? '#1E3A5F' : '#cbd5e1'}`;
    });
    const stWh = 'position:sticky;left:0px;z-index:30;width:110px;min-width:110px;';
    const stLbl = 'position:sticky;left:110px;z-index:30;width:130px;min-width:130px;box-shadow:2px 0 4px rgba(15,23,42,.12);border-right:2px solid #94a3b8;';
    $('csSumHead').innerHTML = `<tr>
      <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-left" style="${stWh}background:#dce6f2;">WH</th>
      <th rowspan="2" class="px-2 py-1 border-b border-[#a5b7cd] text-left" style="${stLbl}background:#dce6f2;">${isLdr ? 'LEADER' : 'REGION'}</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-right">RO</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-right">%OUTLET<br>ACTIVE</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-right">%TSPM<br>ACTIVE</th>
      ${GROUPS.map(g => `<th colspan="3" class="px-1.5 py-0.5 border-r border-b border-[#a5b7cd] text-center" style="${g.tot ? 'background:#dcfce7;color:#065f46;' : ''}">${g.l}</th>`).join('')}
      <th colspan="2" class="px-1.5 py-0.5 border-r border-b border-[#a5b7cd] text-center" style="background:#e0f2fe;color:#0c4a6e;">Volume Contribution</th>
      <th rowspan="2" class="px-1.5 py-1 border-b border-[#a5b7cd] text-right">GOAL</th>
    </tr><tr class="text-[8.5px]" style="background:#f1f5f9;">
      ${GROUPS.map(g => { const bg = g.tot ? 'background:#dcfce7;color:#065f46;' : ''; return `<th class="px-1 py-0.5 border-r border-[#cbd5e1]" style="${bg}">TGT</th><th class="px-1 py-0.5 border-r border-[#cbd5e1]" style="${bg}">ACH</th><th class="px-1 py-0.5 border-r border-[#a5b7cd]" style="${bg}">GAP</th>`; }).join('')}
      <th class="px-1 py-0.5 border-r border-[#cbd5e1]" style="background:#e0f2fe;color:#0c4a6e;">%TSPM</th>
      <th class="px-1 py-0.5 border-r border-[#a5b7cd]" style="background:#e0f2fe;color:#0c4a6e;">%PARTNER</th>
    </tr>`;
    const newAgg = (wh = '', label = '') => ({ wh, label, cnt:0, act:0, tspm:0, t:zeroBio(), a:zeroBio(), goal:0 });
    const vcPct = o => { const src = sumFac(o.a) > 0 ? o.a : o.t, tot = sumFac(src); return [fmtPct(src.TSPM, tot), fmtPct(src.PARTNER, tot)]; };
    const map = new Map(), grand = newAgg();
    filtered.forEach(r => {
      const label = isLdr ? (r.leader || regToLeader[r.region.toUpperCase()] || '-') : r.region, k = `${r.wh}||${label}`;
      if (!map.has(k)) map.set(k, newAgg(r.wh, label));
      const g = map.get(k), tO = l3mOutletMap[r.customer] || {}, aO = txBioMap[r.customer] || {};
      g.cnt++; grand.cnt++;
      if (isOutletActive(r)) { g.act++; grand.act++; }
      if (isTspmActive(r)) { g.tspm++; grand.tspm++; }
      [...FAC_KEYS, ...FAM_KEYS].forEach(c => { g.t[c] += n(tO[c]); g.a[c] += n(aO[c]); grand.t[c] += n(tO[c]); grand.a[c] += n(aO[c]); });
    });
    const list = [...map.values()].sort((a, b) => a.wh.localeCompare(b.wh) || a.label.localeCompare(b.label));
    const subRowHtml = (s) => {
      const [vpT, vpP] = vcPct(s);
      return `<tr class="font-extrabold text-white" style="background:#1e3a5f;border-top:1px solid #0f172a;border-bottom:2px solid #0f172a;">
        <td colspan="2" class="px-2 py-1" style="position:sticky;left:0;z-index:6;background:#1e3a5f;border-right:2px solid #0f172a;">SUBTOTAL ${esc(s.wh)}</td>
        <td class="px-1.5 py-1 border-r border-[#334155] text-right font-mono">${s.cnt}</td>
        <td class="px-1.5 py-1 border-r border-[#334155] text-right font-mono">${fmtPct(s.act, s.cnt)}</td>
        <td class="px-1.5 py-1 border-r border-[#334155] text-right font-mono">${fmtPct(s.tspm, s.cnt)}</td>
        ${GROUPS.map(gr => {
          const t = gVal(s.t, gr.k) / div, a = gVal(s.a, gr.k), gp = a - t, tb = gr.tot ? 'background:#16345d;color:#fde68a;' : '';
          return `<td class="px-1 py-1 border-r border-[#334155] text-right font-mono" style="${tb}">${fmtBio(t)}</td><td class="px-1 py-1 border-r border-[#334155] text-right font-mono" style="${tb}">${fmtBio(a)}</td><td class="px-1 py-1 border-r border-[#334155] text-right font-mono" style="${tb}">${fmtBio(gp)}</td>`;
        }).join('')}
        <td class="px-1 py-1 border-r border-[#334155] text-right font-mono" style="background:#0c4a6e;color:#bae6fd;">${vpT}</td>
        <td class="px-1 py-1 border-r border-[#334155] text-right font-mono" style="background:#0c4a6e;color:#bae6fd;">${vpP}</td>
        <td class="px-1.5 py-1 text-right font-mono">${fmtBio(s.goal)}</td>
      </tr>`;
    };
    let html = '', whSub = null;
    list.forEach((g, ri) => {
      if (whSub && whSub.wh !== g.wh) { html += subRowHtml(whSub); whSub = null; }
      if (!whSub) whSub = newAgg(g.wh);
      const goal = (isLdr ? calcGoalByLeader(g.label) : calcGoalByWhReg(g.wh, g.label)).fac;
      grand.goal += goal; whSub.goal += goal;
      whSub.cnt += g.cnt; whSub.act += g.act; whSub.tspm += g.tspm;
      [...FAC_KEYS, ...FAM_KEYS].forEach(c => { whSub.t[c] += g.t[c]; whSub.a[c] += g.a[c]; });
      const bg = isLdr ? '#1d4b8a' : (ri % 2 ? '#f8fafc' : '#ffffff'), tc = isLdr ? 'color:#ffffff;font-weight:700;' : '';
      const [vpT, vpP] = vcPct(g);
      html += `<tr style="background:${bg};${tc}">
        <td class="px-2 py-0.5 border-r" style="${stWh.replace('z-index:30','z-index:5')}background:${bg};">${esc(g.wh)}</td>
        <td class="px-2 py-0.5 font-bold" style="${stLbl.replace('z-index:30','z-index:5')}background:${bg};">${esc(g.label)}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono">${g.cnt}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono font-bold">${fmtPct(g.act, g.cnt)}</td>
        <td class="px-1.5 py-0.5 border-r text-right font-mono font-bold">${fmtPct(g.tspm, g.cnt)}</td>
        ${GROUPS.map(gr => {
          const t = gVal(g.t, gr.k) / div, a = gVal(g.a, gr.k), gp = a - t;
          const tb = gr.tot ? (isLdr ? 'background:#16345d;color:#fde68a;font-weight:800;' : 'background:#dcfce7;color:#065f46;font-weight:800;') : '';
          return `<td class="px-1 py-0.5 border-r text-right font-mono" style="${tb}">${fmtBio(t)}</td><td class="px-1 py-0.5 border-r text-right font-mono" style="${tb}">${fmtBio(a)}</td><td class="px-1 py-0.5 border-r text-right font-mono font-bold" style="${tb}${isLdr ? '' : (gp >= 0 ? 'color:#059669;' : 'color:#dc2626;')}">${fmtBio(gp)}</td>`;
        }).join('')}
        <td class="px-1 py-0.5 border-r text-right font-mono font-bold" style="${isLdr ? '' : 'background:#f0f9ff;color:#0369a1;'}">${vpT}</td>
        <td class="px-1 py-0.5 border-r text-right font-mono font-bold" style="${isLdr ? '' : 'background:#f0f9ff;color:#0369a1;'}">${vpP}</td>
        <td class="px-1.5 py-0.5 text-right font-mono">${fmtBio(goal)}</td>
      </tr>`;
    });
    if (whSub) html += subRowHtml(whSub);
    $('csSumBody').innerHTML = html || `<tr><td colspan="38" class="p-4 text-center text-slate-400">Tidak ada data.</td></tr>`;
    const [gVpT, gVpP] = vcPct(grand);
    $('csSumFoot').innerHTML = `<tr class="font-extrabold text-white" style="background:#15803d;">
      <td colspan="2" class="px-2 py-1" style="position:sticky;left:0;z-index:30;background:#15803d;border-right:2px solid #14532d;">★ TOTAL AMO (${list.length} ${isLdr ? 'Leader' : 'Region'})</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${grand.cnt}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${fmtPct(grand.act, grand.cnt)}</td>
      <td class="px-1.5 py-1 border-r border-[#14532d] text-right font-mono">${fmtPct(grand.tspm, grand.cnt)}</td>
      ${GROUPS.map(gr => {
        const t = gVal(grand.t, gr.k) / div, a = gVal(grand.a, gr.k), gp = a - t;
        const tb = gr.tot ? 'background:#166534;color:#fef08a;' : '';
        return `<td class="px-1 py-1 border-r border-[#14532d] text-right font-mono" style="${tb}">${fmtBio(t)}</td><td class="px-1 py-1 border-r border-[#14532d] text-right font-mono" style="${tb}">${fmtBio(a)}</td><td class="px-1 py-1 border-r border-[#14532d] text-right font-mono" style="${tb}">${fmtBio(gp)}</td>`;
      }).join('')}
      <td class="px-1 py-1 border-r border-[#14532d] text-right font-mono" style="background:#166534;color:#fef08a;">${gVpT}</td>
      <td class="px-1 py-1 border-r border-[#14532d] text-right font-mono" style="background:#166534;color:#fef08a;">${gVpP}</td>
      <td class="px-1.5 py-1 text-right font-mono">${fmtBio(grand.goal)}</td>
    </tr>`;
  }

  function exportExcel() {
    const div = BD_DIV[cfg.targetMode] || 1;
    const hdr = ['WH','REGION','CITY','CH','KPP','CUSTOMER','COMPANY','OUTLET_ACTIVE','TSPM_ACTIVE', ...GROUPS.flatMap(g => [`${g.l}_TGT`,`${g.l}_ACH`,`${g.l}_GAP`])];
    const lines = [hdr.join(',')];
    filtered.forEach(r => {
      const tO = l3mOutletMap[r.customer] || {}, aO = txBioMap[r.customer] || {};
      const vals = GROUPS.flatMap(g => { const t = gVal(tO, g.k) / div, a = gVal(aO, g.k); return [t.toFixed(2), a.toFixed(2), (a - t).toFixed(2)]; });
      lines.push([r.wh, r.region, r.city, r.ch, r.kpp, r.customer, r.company, isOutletActive(r)?'Active':'Inactive', isTspmActive(r)?'Active':'Inactive', ...vals].map(v => `"${String(v).replace(/"/g,'""')}"`).join(','));
    });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' }));
    a.download = `Daily_Callsheet_${cfg.period}.csv`; a.click();
  }

  window.mountCallsheetView = function () {
    const sec = ensureSection(); if (!sec) return;
    sec.classList.remove('hidden'); sec.classList.add('flex');
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20102A] Field Operation > Daily Callsheet');
    if (!rows.length) window.runCallsheetInquiry(false, false); else renderTable();
  };
})();