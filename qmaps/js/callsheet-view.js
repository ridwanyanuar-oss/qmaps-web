// =========================================================================
// QMAPS MODULE: DAILY CALLSHEET (MATCH GOAL MNT. + L3M_BY_SR + WS FIRST)
// File: qmaps/js/callsheet-view.js
// =========================================================================
(function () {
  window.__QMAPS_CALLSHEET_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const K_CFG = 'qm_cs_cfg_v12', BATCH = 120;
  const FLOOR_RATIO = 0.30, MAX_MULT = 2.5;
  const MONS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const FAC_KEYS = ['TSPM', 'PARTNER'];
  const FAM_KEYS = ['ESSE_FAM', 'JUARA_FAM', 'OTHER_TSPM', 'WIN_FAM', 'CLIMAX_FAM', 'OTHER_PARTNER'];
  const BIO_KEYS = [...FAC_KEYS, ...FAM_KEYS];
  const CH_WEIGHT = { WS: 5, MO: 2.5, SPO: 2.5, RT: 1 };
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
  const zeroBio = () => Object.fromEntries(BIO_KEYS.map(k => [k, 0]));
  const fmtCust8 = v => { const s = String(v ?? '').trim(); return /^\d+$/.test(s) && s.length < 8 ? s.padStart(8, '0') : s; };
  const extractList = j => Array.isArray(j) ? j : (j?.rows || j?.data || j?.items || j?.records || []);
  const parseT = v => { try { return typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); } catch { return {}; } };
  const normWh = s => String(s || '').trim().toUpperCase().replace(/_WH$/i, '');
  const normKey = s => String(s || '').trim().toUpperCase();
  const fzCss = (f, bg, z) => `position:sticky;left:${f.left}px;z-index:${z};width:${f.w}px;min-width:${f.w}px;max-width:${f.w}px;background:${bg};${f.last ? 'box-shadow:2px 0 4px rgba(15,23,42,.12);border-right:2px solid #94a3b8;' : 'border-right:1px solid #a5b7cd;'}`;
  const getChW = ch => { const c = normKey(ch); return c.includes('WS') ? CH_WEIGHT.WS : c.includes('SPO') ? CH_WEIGHT.SPO : c.includes('MO') ? CH_WEIGHT.MO : CH_WEIGHT.RT; };

  const nowD = new Date(Date.now() + 8 * 36e5), curY = nowD.getUTCFullYear(), curM = nowD.getUTCMonth();
  const curYm = `${curY}-${String(curM + 1).padStart(2, '0')}`;
  const PERIOD_OPTS = [curY, curY - 1].flatMap(y => MONS.map((mn, i) => ({ label: `${mn}-${y}`, ym: `${y}-${String(i + 1).padStart(2, '0')}` })));
  const curLabel = `${MONS[curM]}-${curY}`;

  const loadCfg = () => {
    try {
      const v = JSON.parse(localStorage.getItem(K_CFG) || 'null');
      return { period: v && PERIOD_OPTS.some(o => o.label === v.period) ? v.period : curLabel, targetMode: v && BD_LIST.includes(v.targetMode) ? v.targetMode : 'Target Bulanan' };
    } catch { return { period: curLabel, targetMode: 'Target Bulanan' }; }
  };
  const saveCfg = c => { try { localStorage.setItem(K_CFG, JSON.stringify(c)); } catch {} };

  let cfg = loadCfg(), rows = [], filtered = [], prodMap = null, renderLimit = BATCH;
  let txAnySet = new Set(), txTspmSet = new Set(), txBioMap = {}, txRawCount = 0, txSrc = '-';
  let l3mOutletMap = {}, l3mLabel = '-', regToLeader = {}, tgUsers = [], srL3mByNik = {}, srL3mByName = {}, srL3mByReg = {};
  let outletTargetMap = {}, sumExportData = [];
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
        const code = normKey(p?.['Prod. Code'] || p?.prod_code);
        if (code) map[code] = { stick: n(p.Stick ?? p.stick ?? p.sticks), fac: normKey(p.FACTORY || p.factory), fam: normKey(p.FAM || p.fam) };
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

  async function loadOrgTargets() {
    regToLeader = {}; tgUsers = []; srL3mByNik = {}; srL3mByName = {}; srL3mByReg = {};
    const addMap = (obj, k, src) => {
      if (!k) return;
      if (!obj[k]) obj[k] = zeroBio();
      BIO_KEYS.forEach(bk => { obj[k][bk] += n(src[bk]); });
    };
    try {
      const [orgRes, srRes] = await Promise.all([
        fetch(`${API_BASE}/api/org-structure?_t=${Date.now()}`, { cache:'no-store' }).then(r => r.json()).catch(() => ({})),
        fetch(`${API_BASE}/api/sales_detail/l3m_by_sr?_t=${Date.now()}`, { cache:'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}))
      ]);
      (Array.isArray(srRes?.rows) ? srRes.rows : []).forEach(x => {
        const nik = normKey(x.nik), nm = normKey(x.name), rg = normKey(x.region);
        if (nik) addMap(srL3mByNik, nik, x);
        if (nm) addMap(srL3mByName, nm, x);
        if (rg) addMap(srL3mByReg, rg, x);
      });
      (orgRes.users || []).forEach(u => {
        const reg = normKey(u.region), ldr = String(u.leader || u.leader_name || '-').trim();
        if (reg && ldr && ldr !== '-') regToLeader[reg] = ldr;
        const pos = normKey(u.position || u.role);
        if (/^(SR-WS|SR-MO|SR-RT|SR)$/.test(pos)) {
          tgUsers.push({ wh: normWh(u.wh), reg, ldr, nik: normKey(u.nik || u.emp_id), name: normKey(u.name || u.full_name), _t: parseT(u.targets_2027) });
        }
      });
    } catch {}
  }

  function getGoalBioForWhReg(wh, reg) {
    const ym = curOpt().ym, lbl = curOpt().label, w = normWh(wh), rg = normKey(reg), acc = zeroBio();
    let hit = false;
    tgUsers.forEach(u => {
      if (u.reg !== rg) return;
      if (w && u.wh && !w.includes(u.wh) && !u.wh.includes(w)) return;
      const saved = u._t?.[ym] || u._t?.[lbl];
      const hasSaved = saved && (sumFac(saved) > 0 || sumFam(saved) > 0);
      const src = hasSaved ? saved : (srL3mByNik[u.nik] || srL3mByName[u.name] || null);
      if (!src) return;
      BIO_KEYS.forEach(k => { const v = n(src[k]); if (v) { acc[k] += v; hit = true; } });
    });
    if (!hit && srL3mByReg[rg] && sumFac(srL3mByReg[rg]) > 0) return { ...srL3mByReg[rg] };
    return hit ? acc : null;
  }

  function rebuildOutletTargets() {
    outletTargetMap = {};
    const byReg = new Map();
    rows.forEach(r => { const k = `${r.wh}||${r.region}`; if (!byReg.has(k)) byReg.set(k, []); byReg.get(k).push(r); });
    byReg.forEach((list, k) => {
      const [wh, reg] = k.split('||'), goal = getGoalBioForWhReg(wh, reg);
      const chStat = {}, l3mSum = zeroBio(), adjSum = zeroBio(), zeroOutlets = [];
      list.forEach(r => {
        const o = l3mOutletMap[r.customer], f = sumFac(o);
        if (f <= 0) { zeroOutlets.push(r); return; }
        BIO_KEYS.forEach(bk => { l3mSum[bk] += n(o[bk]); });
        const ch = normKey(r.ch || 'RT');
        chStat[ch] = chStat[ch] || { sum: 0, cnt: 0 };
        chStat[ch].sum += f; chStat[ch].cnt += 1;
      });
      const factorMap = {};
      list.forEach(r => {
        const o = l3mOutletMap[r.customer], l3m = sumFac(o);
        let fac = 1;
        if (l3m > 0) {
          const st = chStat[normKey(r.ch || 'RT')];
          if (st?.cnt) {
            const floor = (st.sum / st.cnt) * FLOOR_RATIO;
            if (l3m < floor) fac = Math.min(floor, l3m * MAX_MULT) / l3m;
          }
          BIO_KEYS.forEach(bk => { adjSum[bk] += n(o[bk]) * fac; });
        }
        factorMap[r.customer] = fac;
      });
      const targetRef = goal || (sumFac(l3mSum) > 0 ? l3mSum : null);
      const sumChW = zeroOutlets.reduce((a, r) => a + getChW(r.ch), 0) || 1;
      const resMap = {}; list.forEach(r => { resMap[r.customer] = zeroBio(); });

      if (targetRef) {
        BIO_KEYS.forEach(bk => {
          const refVal = n(targetRef[bk]); if (refVal <= 0) return;
          const hasHist = adjSum[bk] > 0;
          const seedRatio = hasHist ? (zeroOutlets.length ? 0.08 : 0) : 1;
          const histBudget = refVal * (1 - seedRatio), newBudget = refVal * seedRatio;
          list.forEach(r => {
            const o = l3mOutletMap[r.customer];
            if (hasHist && sumFac(o) > 0) resMap[r.customer][bk] = ((n(o[bk]) * factorMap[r.customer]) / adjSum[bk]) * histBudget;
            else if (zeroOutlets.length && sumFac(o) <= 0) resMap[r.customer][bk] = (getChW(r.ch) / sumChW) * newBudget;
          });
          const curSum = list.reduce((a, r) => a + resMap[r.customer][bk], 0);
          if (curSum > 0 && Math.abs(curSum - refVal) > 1e-6) {
            const sc = refVal / curSum;
            list.forEach(r => { resMap[r.customer][bk] *= sc; });
          } else if (curSum === 0) {
            const allW = list.reduce((a, r) => a + getChW(r.ch), 0) || 1;
            list.forEach(r => { resMap[r.customer][bk] = (getChW(r.ch) / allW) * refVal; });
          }
        });
      } else {
        list.forEach(r => { const w = getChW(r.ch) * 0.05; resMap[r.customer].TSPM = w; resMap[r.customer].ESSE_FAM = w; });
      }
      list.forEach(r => { outletTargetMap[r.customer] = resMap[r.customer]; });
    });
  }
  const getOutletTarget = r => outletTargetMap[r.customer] || l3mOutletMap[r.customer] || zeroBio();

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
      const code = normKey(s.prod_code ?? s['Prod. Code']);
      const pm = pMap[code] || { stick: n(s.Stick ?? s.stick), fac: normKey(s.FACTORY ?? s.factory), fam: normKey(s.FAM ?? s.fam) };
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
          <span class="text-[11px] font-extrabold text-[#16345d]">▸ Daily Callsheet — Target (Goal MNT. &amp; L3M), Ach &amp; Gap Bio</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" id="csInqBtn" class="px-2.5 py-1 bg-[#4a5b71] hover:bg-[#3b4a5e] text-white border border-[#3a495c] text-[10px] font-bold rounded-xs flex items-center gap-1 cursor-pointer shadow-xs"><svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg><span>Inquiry</span></button>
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
      <div id="csSumModal" class="hidden fixed inset-0 z-[9995] bg-white w-screen h-screen flex-col overflow-hidden">
        <div class="bg-[#1E3A5F] text-white px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
          <span id="csSumTitle" class="text-[12px] font-extrabold">Σ Summarize — Daily Callsheet</span>
          <div class="flex items-center gap-1.5">
            <button type="button" id="csSumExpBtn" class="px-3 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xs text-[10px] font-bold cursor-pointer">Excel</button>
            <button type="button" id="csSumClose" class="px-3 py-1 bg-[#d65a5a] hover:bg-rose-600 text-white rounded-xs text-[10px] font-bold cursor-pointer">Close</button>
          </div>
        </div>
        <div class="flex-1 min-h-0 overflow-auto bg-[#F8FAFC]">
          <table class="w-max min-w-full border-collapse whitespace-nowrap bg-white" style="font-size:9.5px;">
            <thead id="csSumHead" class="sticky top-0 z-20 font-extrabold" style="background:#dce6f2;color:#16345d;"></thead>
            <tbody id="csSumBody" class="divide-y divide-slate-200"></tbody>
          </table>
        </div>
      </div>`);

    const closeSumModal = () => { const m = $('csSumModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };
    $('csPerSel').onchange = () => { cfg.period = $('csPerSel').value; saveCfg(cfg); window.runCallsheetInquiry(false, false); };
    $('csInqBtn').onclick = () => window.runCallsheetInquiry(true, true);
    $('csSumBtn').onclick = () => { renderSummarize(); const m = $('csSumModal'); m.classList.remove('hidden'); m.classList.add('flex'); };
    $('csSumClose').onclick = closeSumModal;
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && $('csSumModal') && !$('csSumModal').classList.contains('hidden')) closeSumModal();
    });
    $('csSumExpBtn').onclick = exportSummarizeExcel;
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

  const isOutletActive = r => txAnySet.has(r.customer);
  const isTspmActive = r => txTspmSet.has(r.customer);

  window.runCallsheetInquiry = async function (showMsg = false, force = false) {
    $('csBody').innerHTML = `<tr><td colspan="39" class="p-4 text-center text-slate-500">Memuat cust_detail, Avg L3M, Target Goal MNT. &amp; realisasi ${esc(cfg.period)}...</td></tr>`;
    try {
      const custP = (!force && rows.length) ? Promise.resolve(null) : fetch(`${API_BASE}/api/cust_detail`, { cache:'no-store' }).then(r => r.json()).catch(() => ({}));
      const [custJson] = await Promise.all([custP, loadSalesTxSets(force), (!Object.keys(l3mOutletMap).length || force) ? loadL3mByOutlet() : Promise.resolve(), (!tgUsers.length || force) ? loadOrgTargets() : Promise.resolve()]);
      if (custJson) {
        rows = extractList(custJson).map(normRow).filter(x => x.customer || x.company !== '-');
        $('csWh').innerHTML = `<option value="ALL">ALL</option>` + [...new Set(rows.map(x => x.wh).filter(Boolean))].sort().map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('');
        $('csReg').innerHTML = `<option value="ALL">ALL</option>` + [...new Set(rows.map(x => x.region).filter(Boolean))].sort().map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
      }
      rebuildOutletTargets();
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
      tFac += sumFac(getOutletTarget(r)) / div; aFac += sumFac(txBioMap[r.customer]);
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
        ${gCells(getOutletTarget(r), txBioMap[r.customer] || {})}
      </tr>`;
    }).join('') || `<tr><td colspan="39" class="p-4 text-center text-slate-400">Tidak ada outlet sesuai filter.</td></tr>`;
    $('csSummary').innerHTML = `<span>Outlet: ${Math.min(renderLimit, filtered.length)}/${filtered.length} (Master ${rows.length}) | <span class="text-emerald-700">Active: ${fmtPct(cntOA, filtered.length)}</span> | <span class="text-emerald-700">TSPM: ${fmtPct(cntTA, filtered.length)}</span> | L3M: ${esc(l3mLabel)} | TX: ${txRawCount.toLocaleString('id-ID')} [${txSrc}]</span><span class="px-2 py-0.5 rounded-xs text-white" style="background:#15803d;">TGT: ${fmtBio(tFac)} • ACH: ${fmtBio(aFac)} • GAP: ${fmtBio(aFac - tFac)}</span>`;
  }

  function renderSummarize() {
    const div = BD_DIV[cfg.targetMode] || 1, TOTAL_COLS = 38;
    $('csSumTitle').textContent = `Σ Summarize — Daily Callsheet (${cfg.period} • ${cfg.targetMode})`;
    const stWh = 'position:sticky;left:0px;z-index:30;width:105px;min-width:105px;';
    const stReg = 'position:sticky;left:105px;z-index:30;width:140px;min-width:140px;';
    const stCh = 'position:sticky;left:245px;z-index:30;width:62px;min-width:62px;box-shadow:2px 0 4px rgba(15,23,42,.12);border-right:2px solid #94a3b8;';

    $('csSumHead').innerHTML = `<tr style="font-size:9px;">
      <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-left" style="${stWh}background:#dce6f2;">WH</th>
      <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-left" style="${stReg}background:#dce6f2;">REGION / LEADER</th>
      <th rowspan="2" class="px-1 py-1 border-b border-[#a5b7cd] text-center" style="${stCh}background:#dce6f2;">CH</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-right">RO</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-center leading-tight">%OUTLET<br>ACTIVE</th>
      <th rowspan="2" class="px-1.5 py-1 border-r border-b border-[#a5b7cd] text-center leading-tight">%TSPM<br>ACTIVE</th>
      ${GROUPS.map(g => `<th colspan="3" class="px-1 py-1 border-r border-b border-[#a5b7cd] text-center leading-tight" style="${g.tot ? 'background:#dcfce7;color:#065f46;' : ''}">${g.l}</th>`).join('')}
      <th colspan="2" class="px-1 py-1 border-b border-[#a5b7cd] text-center leading-tight" style="background:#e0f2fe;color:#0c4a6e;">Volume Contribution</th>
    </tr><tr style="font-size:8.5px;background:#f1f5f9;">
      ${GROUPS.map(g => { const bg = g.tot ? 'background:#dcfce7;color:#065f46;' : ''; return `<th class="px-1.5 py-0.5 border-r border-[#cbd5e1]" style="${bg}">TGT</th><th class="px-1.5 py-0.5 border-r border-[#cbd5e1]" style="${bg}">ACH</th><th class="px-1.5 py-0.5 border-r border-[#a5b7cd]" style="${bg}">GAP</th>`; }).join('')}
      <th class="px-1.5 py-0.5 border-r border-[#cbd5e1]" style="background:#e0f2fe;color:#0c4a6e;">%TSPM</th>
      <th class="px-1.5 py-0.5" style="background:#e0f2fe;color:#0c4a6e;">%PARTNER</th>
    </tr>`;

    const newAgg = (wh = '', ldr = '', reg = '') => ({ wh, ldr, reg, chSet: new Set(), cnt:0, act:0, tspm:0, t:zeroBio(), a:zeroBio() });
    const addInto = (dst, src) => {
      dst.cnt += src.cnt; dst.act += src.act; dst.tspm += src.tspm;
      src.chSet.forEach(c => dst.chSet.add(c));
      BIO_KEYS.forEach(k => { dst.t[k] += src.t[k]; dst.a[k] += src.a[k]; });
    };
    const chRank = c => {
      const s = normKey(c);
      if (s.includes('WS')) return 0;
      if (s.includes('MO')) return 1;
      if (s.includes('RT')) return 2;
      if (s.includes('SPO')) return 3;
      return 4;
    };
    const grpRank = g => { const ranks = [...g.chSet].map(chRank); return ranks.length ? Math.min(...ranks) : 9; };
    const chTxt = o => [...o.chSet].sort((a, b) => chRank(a) - chRank(b) || a.localeCompare(b)).join(', ') || '-';
    const vcPct = o => { const tot = sumFac(o.a); return [fmtPct(o.a.TSPM, tot), fmtPct(o.a.PARTNER, tot)]; };

    const regMap = new Map();
    filtered.forEach(r => {
      const ldr = r.leader || regToLeader[normKey(r.region)] || '-';
      const k = `${r.wh}||${ldr}||${r.region}`;
      if (!regMap.has(k)) regMap.set(k, newAgg(r.wh, ldr, r.region));
      const g = regMap.get(k), tO = getOutletTarget(r), aO = txBioMap[r.customer] || {};
      g.cnt++; if (r.ch && r.ch !== '-') g.chSet.add(r.ch);
      if (isOutletActive(r)) g.act++; if (isTspmActive(r)) g.tspm++;
      BIO_KEYS.forEach(c => { g.t[c] += n(tO[c]); g.a[c] += n(aO[c]); });
    });

    const regList = [...regMap.values()].sort((a, b) => {
      const wCmp = a.wh.localeCompare(b.wh); if (wCmp) return wCmp;
      const lCmp = a.ldr.localeCompare(b.ldr); if (lCmp) return lCmp;
      const cCmp = grpRank(a) - grpRank(b); if (cCmp) return cCmp;
      return a.reg.localeCompare(b.reg);
    });

    sumExportData = [['WH','REGION / LEADER','CH','RO','%OUTLET ACTIVE','%TSPM ACTIVE', ...GROUPS.flatMap(g => [`${g.l} TGT`,`${g.l} ACH`,`${g.l} GAP`]), 'VC %TSPM (ACH)','VC %PARTNER (ACH)']];
    const pushExp = (c1, c2, o) => {
      const [vpT, vpP] = vcPct(o);
      sumExportData.push([c1, c2, chTxt(o), o.cnt, fmtPct(o.act, o.cnt), fmtPct(o.tspm, o.cnt), ...GROUPS.flatMap(gr => { const t = gVal(o.t, gr.k) / div, a = gVal(o.a, gr.k); return [t.toFixed(2), a.toFixed(2), (a - t).toFixed(2)]; }), vpT, vpP]);
    };

    const makeRow = (o, bg, tc, totBg, isSub = false, lbl1 = o.wh, lbl2 = o.reg) => {
      const [vpT, vpP] = vcPct(o);
      const vcStyle = isSub ? 'background:#0c4a6e;color:#bae6fd;' : 'background:#f0f9ff;color:#0369a1;';
      return `<tr style="background:${bg};${tc}">
        <td class="px-2 py-0.5 border-r truncate" style="${stWh.replace('z-index:30','z-index:5')}background:${bg};" title="${esc(lbl1)}">${esc(lbl1)}</td>
        <td class="px-2 py-0.5 border-r font-bold truncate" style="${stReg.replace('z-index:30','z-index:5')}background:${bg};" title="${esc(lbl2)}">${esc(lbl2)}</td>
        <td class="px-1 py-0.5 text-center font-semibold truncate" style="${stCh.replace('z-index:30','z-index:5')}background:${bg};" title="${esc(chTxt(o))}">${esc(chTxt(o))}</td>
        <td class="px-1.5 py-0.5 border-r border-slate-300/60 text-right font-mono">${o.cnt}</td>
        <td class="px-1.5 py-0.5 border-r border-slate-300/60 text-right font-mono font-bold">${fmtPct(o.act, o.cnt)}</td>
        <td class="px-1.5 py-0.5 border-r border-slate-300/60 text-right font-mono font-bold">${fmtPct(o.tspm, o.cnt)}</td>
        ${GROUPS.map(gr => {
          const t = gVal(o.t, gr.k) / div, a = gVal(o.a, gr.k), gp = a - t;
          const tb = gr.tot ? totBg : '', gc = isSub ? '' : (gp >= 0 ? 'color:#059669;' : 'color:#dc2626;');
          return `<td class="px-1.5 py-0.5 border-r border-slate-300/60 text-right font-mono" style="${tb}">${fmtBio(t)}</td><td class="px-1.5 py-0.5 border-r border-slate-300/60 text-right font-mono" style="${tb}">${fmtBio(a)}</td><td class="px-1.5 py-0.5 border-r border-slate-300/60 text-right font-mono font-bold" style="${tb}${gc}">${fmtBio(gp)}</td>`;
        }).join('')}
        <td class="px-1.5 py-0.5 border-r border-slate-300/60 text-right font-mono font-bold" style="${vcStyle}">${vpT}</td>
        <td class="px-1.5 py-0.5 text-right font-mono font-bold" style="${vcStyle}">${vpP}</td>
      </tr>`;
    };

    const grand = newAgg('TOTAL AMO', '', ''), flushLeader = ls => {
      const h = makeRow(ls, '#dbeafe', 'color:#1e3a8a;font-weight:800;', 'background:#bfdbfe;color:#1e3a8a;font-weight:800;', true, ls.wh, `SUB: ${ls.ldr}`);
      pushExp(ls.wh, `SUBTOTAL LEADER: ${ls.ldr}`, ls); return h;
    };
    const flushWh = ws => {
      const h = makeRow(ws, '#1e3a5f', 'color:#ffffff;font-weight:800;', 'background:#16345d;color:#fde68a;', true, 'SUBTOTAL', ws.wh);
      pushExp(`SUBTOTAL ${ws.wh}`, '', ws); return h;
    };

    let html = '', ldrSub = null, whSub = null;
    regList.forEach((g, ri) => {
      if (ldrSub && (ldrSub.wh !== g.wh || ldrSub.ldr !== g.ldr)) { html += flushLeader(ldrSub); ldrSub = null; }
      if (whSub && whSub.wh !== g.wh) { html += flushWh(whSub); whSub = null; }
      if (!whSub) whSub = newAgg(g.wh);
      if (!ldrSub) ldrSub = newAgg(g.wh, g.ldr);
      addInto(ldrSub, g); addInto(whSub, g); addInto(grand, g);
      html += makeRow(g, ri % 2 ? '#f8fafc' : '#ffffff', '', 'background:#dcfce7;color:#065f46;font-weight:800;');
      pushExp(g.wh, g.reg, g);
    });
    if (ldrSub) html += flushLeader(ldrSub);
    if (whSub) html += flushWh(whSub);
    html += makeRow(grand, '#15803d', 'color:#ffffff;font-weight:800;', 'background:#166534;color:#fef08a;', true, '★ TOTAL AMO', `${regList.length} Region`);
    pushExp(`TOTAL AMO (${regList.length} Region)`, '', grand);

    $('csSumBody').innerHTML = regList.length ? html : `<tr><td colspan="${TOTAL_COLS}" class="p-4 text-center text-slate-400">Tidak ada data.</td></tr>`;
  }

  function exportSummarizeExcel() {
    if (!sumExportData.length) renderSummarize();
    const csv = sumExportData.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type:'text/csv;charset=utf-8;' }));
    a.download = `Daily_Callsheet_Summarize_${cfg.period}.csv`; a.click();
  }

  function exportExcel() {
    const div = BD_DIV[cfg.targetMode] || 1;
    const hdr = ['WH','REGION','CITY','CH','KPP','CUSTOMER','COMPANY','OUTLET_ACTIVE','TSPM_ACTIVE', ...GROUPS.flatMap(g => [`${g.l}_TGT`,`${g.l}_ACH`,`${g.l}_GAP`])];
    const lines = [hdr.join(',')];
    filtered.forEach(r => {
      const tO = getOutletTarget(r), aO = txBioMap[r.customer] || {};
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