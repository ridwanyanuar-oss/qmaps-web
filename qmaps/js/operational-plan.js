// =========================================================================
// QMAPS MODULE: OPERATIONAL PLAN — SUMMARY COVERAGE & COVERAGE MAPS
// File: qmaps/js/operational-plan.js
// =========================================================================
(function () {
  if (window.__QMAPS_OPERATIONAL_PLAN_LOADED__) return;
  window.__QMAPS_OPERATIONAL_PLAN_LOADED__ = true;

  const API_URL = '/api/cust_detail', ORG_API_URL = '/api/org-structure', TARGETS_API_URL = '/api/oplan_targets';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027', STORAGE_KEY = 'qmaps_oplan_targets_v1', TOTAL_TABLE_COLS = 28;
  const CYCLE_GANJIL = [
    { key:'SENIN GANJIL', label:'Sen\nGj', fullLabel:'Senin Ganjil' }, { key:'SELASA GANJIL', label:'Sel\nGj', fullLabel:'Selasa Ganjil' },
    { key:'RABU GANJIL', label:'Rab\nGj', fullLabel:'Rabu Ganjil' }, { key:'KAMIS GANJIL', label:'Kam\nGj', fullLabel:'Kamis Ganjil' },
    { key:'JUMAT GANJIL', label:'Jum\nGj', fullLabel:'Jumat Ganjil' }, { key:'SABTU GANJIL', label:'Sab\nGj', fullLabel:'Sabtu Ganjil' }
  ];
  const CYCLE_GENAP = [
    { key:'SENIN GENAP', label:'Sen\nGn', fullLabel:'Senin Genap' }, { key:'SELASA GENAP', label:'Sel\nGn', fullLabel:'Selasa Genap' },
    { key:'RABU GENAP', label:'Rab\nGn', fullLabel:'Rabu Genap' }, { key:'KAMIS GENAP', label:'Kam\nGn', fullLabel:'Kamis Genap' },
    { key:'JUMAT GENAP', label:'Jum\nGn', fullLabel:'Jumat Genap' }, { key:'SABTU GENAP', label:'Sab\nGn', fullLabel:'Sabtu Genap' }
  ];
  const CYCLE_COLS = [...CYCLE_GANJIL, ...CYCLE_GENAP];
  const PALETTE_WH = ['#2563EB','#D97706','#059669','#DC2626','#7C3AED','#0891B2','#DB2777','#4F46E5'];
  const PALETTE_CH = { WS:'#EA580C', 'SR-WS':'#EA580C', MO:'#0D9488', 'SR-MO':'#0D9488', RT:'#2563EB', 'SR-RT':'#2563EB' };
  const PALETTE_REGION = ['#2563EB','#DC2626','#059669','#D97706','#7C3AED','#0891B2','#DB2777','#65A30D','#EA580C','#4F46E5','#0D9488','#BE123C','#9333EA','#0284C7','#CA8A04','#16A34A','#E11D48','#475569','#2DD4BF','#F97316','#8B5CF6','#10B981','#EC4899','#3B82F6'];
  const PALETTE_CYCLE = ['#2563EB','#DC2626','#16A34A','#D97706','#7C3AED','#0891B2','#DB2777','#65A30D','#EA580C','#4F46E5','#0D9488','#BE123C','#64748B'];
  const CH_ORDER = { WS:1, MO:2, RT:3 };

  let allCustRows = [], orgUserMetaByWhReg = new Map(), orgUserMetaByReg = new Map();
  let summaryData = { regionRows:[], whTotals:[], chTotals:[], amoTotal:null };
  let targetMap = (() => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (_) { return {}; } })();
  let oplanLeafletMap = null, oplanLayerGroup = null, oplanLastBounds = null;
  let currentMapScope = '', currentMapValue = '', currentMapChFilter = 'ALL', currentMapKppOnly = false;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const saveTargets = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(targetMap)); } catch (_) {} };
  const getTargetKey = (wh, ch, reg) => `${String(wh||'').trim().toUpperCase()}||${String(ch||'').trim().toUpperCase()}||${String(reg||'').trim().toUpperCase()}`;
  const normCycle = raw => { const s = String(raw||'').trim().toUpperCase().replace(/\s+/g,' '); if (!s) return ''; return CYCLE_COLS.find(c => s === c.key || s.includes(c.key))?.key || ''; };
  const normChLabel = raw => { const s = String(raw||'').trim().toUpperCase(); return (s==='WS'||s.includes('WHOLESALE')||s==='SR-WS') ? 'WS' : (s==='MO'||s.includes('MODERN')||s==='SR-MO') ? 'MO' : (s==='RT'||s.includes('RETAIL')||s==='SR-RT') ? 'RT' : (s||'OTHER'); };
  const isKppOutlet = r => { const s = String(r?.kpp_status||'').trim().toUpperCase(); return Boolean(s && s !== '-' && !s.includes('NON') && s.includes('KPP')); };
  const parseLatlong = raw => { const m = String(raw||'').trim().match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/); if (!m) return null; const lat = parseFloat(m[1]), lng = parseFloat(m[2]); return (Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180) ? { lat, lng } : null; };
  const buildSequentialColorMap = (keys, pal) => new Map(keys.map((k, i) => [k, pal[i % pal.length]]));
  const fmtAch = (ro, tgt) => (!tgt || tgt <= 0) ? '-' : `${((ro / tgt) * 100).toFixed(1)}%`;
  const fmtNum = n => (Number(n) || 0).toLocaleString('id-ID');
  const emptyCycles = () => Object.fromEntries(CYCLE_COLS.map(c => [c.key, 0]));
  const sumGanjil = o => CYCLE_GANJIL.reduce((s, c) => s + (Number(o?.[c.key]) || 0), 0);
  const sumGenap = o => CYCLE_GENAP.reduce((s, c) => s + (Number(o?.[c.key]) || 0), 0);

  function indexOrgUsers(users) {
    orgUserMetaByWhReg = new Map(); orgUserMetaByReg = new Map(); if (!Array.isArray(users)) return;
    users.forEach(u => {
      const reg = String(u.region||'').trim().toUpperCase(), wh = String(u.wh||'').trim().toUpperCase(); if (!reg) return;
      const meta = { in_out:String(u.in_out||'').trim().toUpperCase()||'-', unit:String(u.unit||'').trim().toUpperCase()||'-' };
      if (wh && !orgUserMetaByWhReg.has(`${wh}||${reg}`)) orgUserMetaByWhReg.set(`${wh}||${reg}`, meta);
      if (!orgUserMetaByReg.has(reg)) orgUserMetaByReg.set(reg, meta);
    });
  }
  const getUserMeta = (wh, reg) => orgUserMetaByWhReg.get(`${String(wh||'').trim().toUpperCase()}||${String(reg||'').trim().toUpperCase()}`) || orgUserMetaByReg.get(String(reg||'').trim().toUpperCase()) || { in_out:'-', unit:'-' };

  function buildSummary() {
    const regMap = new Map(), whMap = new Map(), chMap = new Map();
    const amoTotal = { label:String(allCustRows[0]?.amo||'AMO BANJARMASIN').trim().toUpperCase(), ro:0, tgt:0, kpp:0, non_kpp:0, cycles:emptyCycles(), rows:[] };
    for (let i = 0; i < allCustRows.length; i++) {
      const r = allCustRows[i], wh = String(r.ws_name||'UNKNOWN_WH').trim().toUpperCase(), ch = normChLabel(r.ch), region = String(r.region||'-').trim().toUpperCase();
      const cyc = normCycle(r.cycle), kpp = isKppOutlet(r), rk = getTargetKey(wh, ch, region);
      if (!regMap.has(rk)) { const u = getUserMeta(wh, region); regMap.set(rk, { key:rk, wh, ch, region, in_out:u.in_out, unit:u.unit, ro:0, tgt:Number(targetMap[rk]??0)||0, kpp:0, non_kpp:0, cycles:emptyCycles(), rows:[] }); }
      if (!whMap.has(wh)) whMap.set(wh, { wh, ro:0, tgt:0, kpp:0, non_kpp:0, cycles:emptyCycles(), rows:[] });
      if (!chMap.has(ch)) chMap.set(ch, { ch, ro:0, tgt:0, kpp:0, non_kpp:0, cycles:emptyCycles(), rows:[] });
      [regMap.get(rk), whMap.get(wh), chMap.get(ch), amoTotal].forEach(it => { it.ro++; kpp ? it.kpp++ : it.non_kpp++; if (cyc) it.cycles[cyc]++; it.rows.push(r); });
    }
    const regionRows = [...regMap.values()].sort((a, b) => a.wh.localeCompare(b.wh) || ((CH_ORDER[a.ch]||9)-(CH_ORDER[b.ch]||9)) || a.region.localeCompare(b.region));
    regionRows.forEach(it => { if (whMap.has(it.wh)) whMap.get(it.wh).tgt += it.tgt; if (chMap.has(it.ch)) chMap.get(it.ch).tgt += it.tgt; amoTotal.tgt += it.tgt; });
    summaryData = { regionRows, whTotals:[...whMap.values()].sort((a,b) => a.wh.localeCompare(b.wh)), chTotals:[...chMap.values()].sort((a,b) => (CH_ORDER[a.ch]||9)-(CH_ORDER[b.ch]||9)), amoTotal };
  }

  function renderRegionSummaryBar() {
    const bar = document.getElementById('oplanRegionSummaryBar'); if (!bar) return;
    const { regionRows, amoTotal } = summaryData;
    if (!regionRows.length) { bar.innerHTML = `<span class="text-[10px] text-slate-400">Belum ada ringkasan region.</span>`; return; }
    const whCh = new Map(), amoCh = new Map(), amoRegs = new Set(), allCh = new Set();
    regionRows.forEach(it => {
      allCh.add(it.ch); const gk = `${it.wh}||${it.region}`; amoRegs.add(gk);
      if (!whCh.has(it.wh)) whCh.set(it.wh, new Map());
      if (!whCh.get(it.wh).has(it.ch)) whCh.get(it.wh).set(it.ch, new Set());
      whCh.get(it.wh).get(it.ch).add(it.region);
      if (!amoCh.has(it.ch)) amoCh.set(it.ch, new Set()); amoCh.get(it.ch).add(gk);
    });
    const sortedChs = [...allCh].sort((a,b) => (CH_ORDER[a]||9)-(CH_ORDER[b]||9) || a.localeCompare(b));
    const pills = m => sortedChs.map(ch => { const c = m.get(ch)?.size||0; return c ? `<span class="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-xs text-[8.5px] font-bold text-white" style="background:${PALETTE_CH[ch]||'#475569'};">${esc(ch)}:${c}</span>` : ''; }).join('');
    const whCards = [...whCh.keys()].sort().map(wh => {
      const m = whCh.get(wh), rs = new Set(); m.forEach(s => s.forEach(r => rs.add(r)));
      return `<div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-white border border-slate-300 shadow-2xs"><span class="text-[9px] font-extrabold text-slate-800">${esc(wh)}</span><span class="flex items-center gap-0.5">${pills(m)}</span><span class="px-1 py-0.5 rounded-xs bg-amber-100 border border-amber-300 text-amber-900 text-[8.5px] font-mono font-extrabold">Tot:${rs.size}</span></div>`;
    }).join('');
    const amoCard = `<div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs bg-[#1E3A5F] border border-[#0F172A] text-white shadow-xs"><span class="text-[9px] font-extrabold tracking-wide">${esc(amoTotal?.label||'TOTAL AMO')}</span><span class="flex items-center gap-0.5">${pills(amoCh)}</span><span class="px-1 py-0.5 rounded-xs bg-sky-300 text-[#0F172A] text-[8.5px] font-mono font-extrabold">Tot:${amoRegs.size}</span></div>`;
    bar.innerHTML = `<span class="text-[9px] font-extrabold text-slate-500 uppercase tracking-wide shrink-0">Region Count:</span><div class="flex flex-wrap items-center gap-1">${whCards}${amoCard}</div>`;
  }

  const renderRegOutMapBtn = (cnt, scope, key, variant = 'detail', customBg = '') => {
    if (!cnt || cnt <= 0) return `<span class="text-slate-400 font-mono text-[8.5px]">0</span>`;
    const cls = variant==='wh' ? 'bg-amber-600 hover:bg-amber-700 text-white border border-amber-800/30' : variant==='amo' ? 'bg-[#1E3A5F] hover:bg-blue-700 text-white border border-slate-900/30' : variant==='ch' ? 'text-white border border-black/15 hover:opacity-90' : 'bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-300';
    return `<button type="button" ${variant==='ch'?`style="background:${customBg||'#475569'};"`:''} onclick="window.openOplanCoverageMap('${esc(scope)}','${esc(key)}',false,false)" title="Lihat Coverage Map (${fmtNum(cnt)} outlet)" class="inline-flex items-center justify-center w-full max-w-[48px] px-1 py-0.5 rounded-xs text-[8.5px] font-mono font-extrabold cursor-pointer transition-colors ${cls}"><span>${fmtNum(cnt)}</span></button>`;
  };
  const renderKppMapBtn = (cnt, scope, key, variant = 'detail') => {
    if (!cnt || cnt <= 0) return `<span class="text-slate-400 font-mono text-[8.5px]">0</span>`;
    const cls = variant==='summary' ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-900/30' : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-300';
    return `<button type="button" onclick="window.openOplanCoverageMap('${esc(scope)}','${esc(key)}',false,true)" title="Lihat Coverage Map khusus KPP (${fmtNum(cnt)})" class="inline-flex items-center justify-center w-full max-w-[48px] px-1 py-0.5 rounded-xs text-[8.5px] font-mono font-extrabold cursor-pointer transition-colors ${cls}"><span>${fmtNum(cnt)}</span></button>`;
  };

  window.startEditOplanTarget = function (btnEl) {
    const td = btnEl?.closest('td'); if (!td) return;
    const key = td.getAttribute('data-tgt-key') || '', cur = Number(td.getAttribute('data-tgt-val') || 0);
    td.innerHTML = `<input type="text" inputmode="numeric" value="${esc(cur)}" class="w-full max-w-[48px] mx-auto px-0.5 py-0.5 text-center font-mono font-bold text-[8.5px] bg-white border border-blue-400 rounded-xs focus:outline-none focus:ring-1 focus:ring-blue-400"/>`;
    const inp = td.querySelector('input'); if (!inp) return; inp.focus(); inp.select();
    let done = false;
    const commit = () => { if (done) return; done = true; window.updateOplanTarget(key, String(inp.value||'').replace(/[^\d]/g,'') || '0'); };
    inp.addEventListener('blur', commit);
    inp.addEventListener('keydown', e => { if (e.key==='Enter') { e.preventDefault(); commit(); } else if (e.key==='Escape') { e.preventDefault(); done = true; renderTable(); } });
  };

  function injectSection() {
    if (document.getElementById('tab-oplan')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;
    const sec = document.createElement('section');
    sec.id = 'tab-oplan';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2 gap-1.5 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold text-[#2B547E]">▸ Operational Plan — Summary Coverage</span>
          <span id="oplanStatusBadge" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-[9.5px] font-bold text-slate-600">Siap</span>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="window.refreshOperationalPlan()" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Refresh</button>
          <button type="button" onclick="window.exportOperationalPlanExcel()" class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Excel</button>
          <button type="button" onclick="switchTab('utama')" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
        </div>
      </div>
      <div id="oplanRegionSummaryBar" class="px-0.5 flex flex-wrap items-center gap-1.5 shrink-0"></div>
      <div class="relative flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-y-auto overflow-x-hidden shadow-xs">
        <div id="oplanLoading" class="hidden absolute inset-0 z-30 bg-white/85 flex items-center justify-center gap-2 text-[11px] font-extrabold text-[#2B547E]"><div class="w-6 h-6 rounded-full border-3 border-sky-200 border-t-[#0284C7] animate-spin"></div><span>Memuat Summary Coverage &amp; User Management...</span></div>
        <table id="oplanTable" class="w-full table-fixed border-collapse text-[8.5px] leading-tight">
          <colgroup>
            <col style="width:8.8%;"/><col style="width:3.2%;"/><col style="width:3.8%;"/><col style="width:4.2%;"/><col style="width:4.2%;"/><col style="width:0.6%;"/>
            <col style="width:5.0%;"/><col style="width:4.8%;"/><col style="width:4.4%;"/><col style="width:4.6%;"/><col style="width:0.6%;"/>
            <col style="width:5.0%;"/><col style="width:4.2%;"/><col style="width:0.6%;"/>
            <col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:4.1%;"/>
            <col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:3.15%;"/><col style="width:4.1%;"/>
          </colgroup>
          <thead class="sticky top-0 z-20 select-none">
            <tr>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">WH</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">CH</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">Reg</th>
              <th class="border border-slate-300 bg-[#334155] text-white px-0.5 py-1 text-center">In-<br/>Out</th>
              <th class="border border-slate-300 bg-[#334155] text-white px-0.5 py-1 text-center">Unit</th>
              <th class="bg-[#F8FAFC] border-0 p-0"></th>
              <th class="border border-slate-300 bg-[#0F766E] text-white px-0.5 py-1 text-center">Tgt<br/>Opl</th>
              <th class="border border-slate-300 bg-[#1D4ED8] text-white px-0.5 py-1 text-center">Reg<br/>Out</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">Opl<br/>vs RO</th>
              <th class="border border-slate-300 bg-[#1E3A5F] text-white px-0.5 py-1 text-center">%Ach</th>
              <th class="bg-[#F8FAFC] border-0 p-0"></th>
              <th class="border border-slate-300 bg-[#047857] text-white px-0.5 py-1 text-center">Kpp<br/>Map</th>
              <th class="border border-slate-300 bg-[#475569] text-white px-0.5 py-1 text-center">Non<br/>Kpp</th>
              <th class="bg-[#F8FAFC] border-0 p-0"></th>
              ${CYCLE_GANJIL.map(c => `<th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#2563EB]" title="${c.fullLabel}">${c.label.replace('\n','<br/>')}</th>`).join('')}
              <th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#1D4ED8] font-extrabold">Tot<br/>Gj</th>
              ${CYCLE_GENAP.map(c => `<th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#7C3AED]" title="${c.fullLabel}">${c.label.replace('\n','<br/>')}</th>`).join('')}
              <th class="border border-slate-300 px-0.5 py-1 text-center text-[8px] leading-tight text-white bg-[#6D28D9] font-extrabold">Tot<br/>Gn</th>
            </tr>
          </thead>
          <tbody id="oplanTableBody"><tr><td colspan="${TOTAL_TABLE_COLS}" class="py-10 text-center text-slate-400 font-semibold">Memuat data...</td></tr></tbody>
        </table>
      </div>`;
    mainEl.appendChild(sec);
  }

  function renderCycleCells(cycObj, isSummary = false, borderCls = 'border-slate-200') {
    const tGj = sumGanjil(cycObj), tGn = sumGenap(cycObj);
    const cell = (val, bgCls) => isSummary
      ? `<td class="border ${borderCls} px-0.5 py-1 text-center font-mono">${fmtNum(val)}</td>`
      : `<td class="border ${borderCls} px-0.5 py-0.5 text-center font-mono ${val>0?bgCls:''} ${val>0?'text-slate-800 font-semibold':'text-slate-300'}">${val>0?fmtNum(val):''}</td>`;
    const tot = (val, sumCls, rowCls) => isSummary
      ? `<td class="border ${borderCls} px-0.5 py-1 text-center font-mono font-extrabold ${sumCls}">${fmtNum(val)}</td>`
      : `<td class="border ${borderCls} px-0.5 py-0.5 text-center font-mono font-extrabold ${rowCls}">${val>0?fmtNum(val):''}</td>`;
    return CYCLE_GANJIL.map(c => cell(cycObj[c.key]||0,'bg-blue-50/70')).join('') + tot(tGj,'bg-blue-200/60 text-blue-950','bg-blue-100/70 text-blue-900')
      + CYCLE_GENAP.map(c => cell(cycObj[c.key]||0,'bg-purple-50/70')).join('') + tot(tGn,'bg-purple-200/60 text-purple-950','bg-purple-100/70 text-purple-900');
  }

  function renderTable() {
    renderRegionSummaryBar();
    const tbody = document.getElementById('oplanTableBody'); if (!tbody) return;
    const { regionRows, whTotals, chTotals, amoTotal } = summaryData;
    if (!regionRows.length) { tbody.innerHTML = `<tr><td colspan="${TOTAL_TABLE_COLS}" class="py-10 text-center text-slate-400">Belum ada data di cust_detail.</td></tr>`; return; }

    const sp = `<td class="bg-[#F8FAFC] border-0 p-0"></td>`, groups = {};
    regionRows.forEach(r => (groups[r.wh] || (groups[r.wh] = [])).push(r));
    let html = '';
    const dCls = d => d < 0 ? 'text-rose-600 font-bold' : (d > 0 ? 'text-emerald-700 font-bold' : 'text-slate-500');
    const pencil = `<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;

    Object.keys(groups).sort().forEach(wh => {
      groups[wh].forEach(it => {
        const d = it.ro - it.tgt;
        html += `<tr class="hover:bg-sky-50">
          <td class="border border-slate-200 px-0.5 py-0.5 font-semibold text-slate-700 truncate" title="${esc(it.wh)}">${esc(it.wh)}</td>
          <td class="border border-slate-200 px-0.5 py-0.5 text-center font-bold text-slate-600 truncate">${esc(it.ch)}</td>
          <td class="border border-slate-200 px-0.5 py-0.5 text-center font-extrabold text-slate-800 truncate">${esc(it.region)}</td>
          <td class="border border-slate-200 px-0.5 py-0.5 text-center font-semibold text-slate-600 truncate">${esc(it.in_out)}</td>
          <td class="border border-slate-200 px-0.5 py-0.5 text-center font-semibold text-slate-700 truncate">${esc(it.unit)}</td>
          ${sp}
          <td class="border border-slate-200 px-1 py-0.5 text-center relative group" data-tgt-key="${esc(it.key)}" data-tgt-val="${it.tgt}"><span class="font-mono font-bold text-slate-800 inline-block">${fmtNum(it.tgt)}</span><button type="button" onclick="window.startEditOplanTarget(this)" title="Edit Target Oplan" class="absolute right-0.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 flex items-center justify-center rounded-xs text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer">${pencil}</button></td>
          <td class="border border-slate-200 px-0.5 py-0.5 text-center bg-blue-50/40">${renderRegOutMapBtn(it.ro,'REGION',it.key,'detail')}</td>
          <td class="border border-slate-200 px-1 py-0.5 text-center font-mono ${dCls(d)}">${d>0?'+':''}${fmtNum(d)}</td>
          <td class="border border-slate-200 px-1 py-0.5 text-center font-mono font-bold text-slate-700">${fmtAch(it.ro,it.tgt)}</td>
          ${sp}
          <td class="border border-slate-200 px-0.5 py-0.5 text-center bg-emerald-50/40">${renderKppMapBtn(it.kpp,'REGION',it.key,'detail')}</td>
          <td class="border border-slate-200 px-1 py-0.5 text-center font-mono font-semibold text-slate-600">${fmtNum(it.non_kpp)}</td>
          ${sp}${renderCycleCells(it.cycles,false,'border-slate-200')}
        </tr>`;
      });
      const wt = whTotals.find(w => w.wh === wh);
      if (wt) {
        const d = wt.ro - wt.tgt;
        html += `<tr class="bg-[#FEF08A] font-extrabold text-slate-900">
          <td colspan="5" class="border border-slate-400 px-1.5 py-1 text-right truncate">${esc(wt.wh)} TOTAL</td>${sp}
          <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtNum(wt.tgt)}</td>
          <td class="border border-slate-400 px-0.5 py-1 text-center">${renderRegOutMapBtn(wt.ro,'WH',wt.wh,'wh')}</td>
          <td class="border border-slate-400 px-1 py-1 text-center font-mono ${d<0?'text-rose-700':'text-emerald-800'}">${d>0?'+':''}${fmtNum(d)}</td>
          <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtAch(wt.ro,wt.tgt)}</td>${sp}
          <td class="border border-slate-400 px-0.5 py-1 text-center">${renderKppMapBtn(wt.kpp,'WH',wt.wh,'summary')}</td>
          <td class="border border-slate-400 px-1 py-1 text-center font-mono text-slate-800">${fmtNum(wt.non_kpp)}</td>${sp}
          ${renderCycleCells(wt.cycles,true,'border-slate-400')}
        </tr>`;
      }
    });
    if (amoTotal) {
      const d = amoTotal.ro - amoTotal.tgt;
      html += `<tr class="bg-[#BFDBFE] font-extrabold text-[#0F172A]">
        <td colspan="5" class="border border-slate-500 px-1.5 py-1.5 text-right truncate">TOTAL ${esc(amoTotal.label)}</td>${sp}
        <td class="border border-slate-500 px-1 py-1.5 text-center font-mono">${fmtNum(amoTotal.tgt)}</td>
        <td class="border border-slate-500 px-0.5 py-1 text-center">${renderRegOutMapBtn(amoTotal.ro,'AMO','ALL','amo')}</td>
        <td class="border border-slate-500 px-1 py-1.5 text-center font-mono ${d<0?'text-rose-700':'text-emerald-800'}">${d>0?'+':''}${fmtNum(d)}</td>
        <td class="border border-slate-500 px-1 py-1.5 text-center font-mono">${fmtAch(amoTotal.ro,amoTotal.tgt)}</td>${sp}
        <td class="border border-slate-500 px-0.5 py-1 text-center">${renderKppMapBtn(amoTotal.kpp,'AMO','ALL','summary')}</td>
        <td class="border border-slate-500 px-1 py-1.5 text-center font-mono text-slate-900">${fmtNum(amoTotal.non_kpp)}</td>${sp}
        ${renderCycleCells(amoTotal.cycles,true,'border-slate-500')}
      </tr>`;
    }
    html += `<tr><td colspan="${TOTAL_TABLE_COLS}" class="h-2 bg-slate-100 border-x border-slate-300"></td></tr>
      <tr class="bg-[#334155] text-white font-extrabold text-[8px]">
        <td colspan="5" class="border border-slate-400 px-1 py-1 text-center">SUB TOTAL BY CHANNEL</td>${sp}
        <td class="border border-slate-400 px-0.5 py-1 text-center">Tgt</td><td class="border border-slate-400 px-0.5 py-1 text-center bg-[#1D4ED8]">RO Map</td><td class="border border-slate-400 px-0.5 py-1 text-center">vs RO</td><td class="border border-slate-400 px-0.5 py-1 text-center">%Ach</td>${sp}
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#047857]">Kpp</td><td class="border border-slate-400 px-0.5 py-1 text-center bg-[#475569]">Non</td>${sp}
        ${CYCLE_GANJIL.map(c => `<td class="border border-slate-400 px-0.5 py-1 text-center">${c.label.replace('\n','<br/>')}</td>`).join('')}
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#1D4ED8]">Tot<br/>Gj</td>
        ${CYCLE_GENAP.map(c => `<td class="border border-slate-400 px-0.5 py-1 text-center">${c.label.replace('\n','<br/>')}</td>`).join('')}
        <td class="border border-slate-400 px-0.5 py-1 text-center bg-[#6D28D9]">Tot<br/>Gn</td>
      </tr>`;
    chTotals.forEach(ct => {
      const d = ct.ro - ct.tgt;
      html += `<tr class="bg-[#FEF9C3] font-bold text-slate-900">
        <td colspan="5" class="border border-slate-400 px-1.5 py-1 text-right truncate">CHANNEL ${esc(ct.ch)} TOTAL</td>${sp}
        <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtNum(ct.tgt)}</td>
        <td class="border border-slate-400 px-0.5 py-1 text-center">${renderRegOutMapBtn(ct.ro,'CH',ct.ch,'ch',PALETTE_CH[ct.ch]||'#475569')}</td>
        <td class="border border-slate-400 px-1 py-1 text-center font-mono ${d<0?'text-rose-600':'text-emerald-700'}">${d>0?'+':''}${fmtNum(d)}</td>
        <td class="border border-slate-400 px-1 py-1 text-center font-mono">${fmtAch(ct.ro,ct.tgt)}</td>${sp}
        <td class="border border-slate-400 px-0.5 py-1 text-center">${renderKppMapBtn(ct.kpp,'CH',ct.ch,'summary')}</td>
        <td class="border border-slate-400 px-1 py-1 text-center font-mono text-slate-800">${fmtNum(ct.non_kpp)}</td>${sp}
        ${renderCycleCells(ct.cycles,true,'border-slate-400')}
      </tr>`;
    });
    tbody.innerHTML = html;
  }

  window.updateOplanTarget = async function (key, rawVal) {
    const num = Math.max(0, Math.round(Number(rawVal) || 0));
    targetMap[key] = num; saveTargets(); buildSummary(); renderTable();
    try {
      const resp = await fetch(TARGETS_API_URL, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${SYNC_TOKEN}` }, body:JSON.stringify({ target_key:key, target_val:num }) });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) throw new Error(res.message || `HTTP ${resp.status}`);
      window.showToast?.(`Target ${key.split('||').pop()} (${num}) tersimpan ke Cloudflare D1.`, 'success');
    } catch (err) { window.showToast?.('Gagal menyimpan target ke D1: ' + err.message, 'error'); }
  };

  window.refreshOperationalPlan = async function () {
    const loader = document.getElementById('oplanLoading'), badge = document.getElementById('oplanStatusBadge');
    if (loader) loader.classList.remove('hidden'); if (badge) badge.textContent = 'Loading...';
    try {
      const [custResp, orgResp, tgtResp] = await Promise.all([
        fetch(`${API_URL}?_t=${Date.now()}`, { cache:'no-store' }),
        fetch(`${ORG_API_URL}?_t=${Date.now()}`, { cache:'no-store' }).catch(() => null),
        fetch(`${TARGETS_API_URL}?_t=${Date.now()}`, { cache:'no-store' }).catch(() => null)
      ]);
      if (!custResp.ok) throw new Error(`HTTP ${custResp.status}`);
      const custJson = await custResp.json();
      allCustRows = Array.isArray(custJson?.rows) ? custJson.rows : [];
      if (orgResp?.ok) indexOrgUsers((await orgResp.json().catch(() => ({})))?.users || []);
      if (tgtResp?.ok) { const tj = await tgtResp.json().catch(() => ({})); if (tj?.targets && typeof tj.targets === 'object') { targetMap = { ...targetMap, ...tj.targets }; saveTargets(); } }
      buildSummary(); renderTable();
      if (badge) badge.textContent = `${fmtNum(allCustRows.length)} Outlet Terdaftar`;
    } catch (err) {
      if (badge) badge.textContent = 'Gagal memuat';
      window.showToast?.('Gagal memuat Operational Plan: ' + err.message, 'error');
    } finally { if (loader) loader.classList.add('hidden'); }
  };

  function ensureLeafletLoaded() {
    if (typeof window.L?.map === 'function') return Promise.resolve(true);
    if (!document.getElementById('qmaps-leaflet-css')) { const l = document.createElement('link'); l.id = 'qmaps-leaflet-css'; l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); }
    return new Promise(res => {
      if (document.getElementById('qmaps-leaflet-js')) { const t = setInterval(() => { if (typeof window.L !== 'undefined') { clearInterval(t); res(true); } }, 60); setTimeout(() => { clearInterval(t); res(typeof window.L !== 'undefined'); }, 5000); return; }
      const s = document.createElement('script'); s.id = 'qmaps-leaflet-js'; s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s);
    });
  }
  function ensureCoverageMapModal() {
    if (document.getElementById('oplanMapModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="oplanMapModal" class="hidden fixed inset-0 z-[100040] bg-slate-950 font-sans"><div class="w-screen h-screen flex flex-col bg-white overflow-hidden"><div class="px-4 py-2 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-2 shrink-0 border-b border-slate-700"><div class="min-w-0"><div id="oplanMapTitle" class="font-extrabold text-xs truncate">Coverage Maps</div><div id="oplanMapSub" class="text-[9.5px] text-sky-200 font-mono truncate"></div></div><div class="flex items-center gap-2 shrink-0 flex-wrap"><div id="oplanMapChFilterBar" class="hidden items-center gap-1 pr-2 mr-1 border-r border-slate-600"></div><button type="button" onclick="window.fitOplanMapBounds()" class="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] font-bold cursor-pointer">Fit Bounds</button><button type="button" onclick="window.closeOplanCoverageMap()" class="w-7 h-7 rounded bg-white/10 hover:bg-rose-600 border border-white/20 text-white text-xs cursor-pointer">✕</button></div></div><div class="flex-1 relative bg-slate-200"><div id="oplanLeafletMap" class="w-full h-full"></div><div id="oplanMapLegend" class="absolute bottom-3 left-3 z-[500] px-3 py-2 rounded-md bg-white/95 border border-slate-300 shadow text-[9.5px] font-bold text-slate-700 max-w-[75vw] max-h-28 overflow-y-auto flex flex-wrap gap-x-3 gap-y-1.5"></div></div></div></div>`);
  }
  const buildCurvedLatLngs = (p1, p2, curv = 0.14, segs = 10) => {
    const dLat = p2.lat - p1.lat, dLng = p2.lng - p1.lng, cLat = (p1.lat + p2.lat)/2 - dLng*curv, cLng = (p1.lng + p2.lng)/2 + dLat*curv, pts = [];
    for (let i = 0; i <= segs; i++) { const t = i/segs, o = 1-t; pts.push([o*o*p1.lat + 2*o*t*cLat + t*t*p2.lat, o*o*p1.lng + 2*o*t*cLng + t*t*p2.lng]); }
    return pts;
  };
  function renderMapChFilterButtons(baseRows) {
    const bar = document.getElementById('oplanMapChFilterBar'); if (!bar) return;
    if (currentMapScope !== 'WH') { bar.classList.add('hidden'); bar.classList.remove('flex'); bar.innerHTML = ''; return; }
    const chCnt = new Map(); baseRows.forEach(r => { const ch = normChLabel(r.ch); chCnt.set(ch, (chCnt.get(ch)||0)+1); });
    const opts = [{ key:'ALL', label:'ALL', count:baseRows.length, color:'#334155' }, ...[...chCnt.keys()].sort((a,b)=>(CH_ORDER[a]||9)-(CH_ORDER[b]||9)||a.localeCompare(b)).map(ch => ({ key:ch, label:ch, count:chCnt.get(ch)||0, color:PALETTE_CH[ch]||'#475569' }))];
    bar.innerHTML = opts.map(o => `<button type="button" data-map-ch="${esc(o.key)}" onclick="window.setOplanMapChFilter(this.dataset.mapCh)" style="${currentMapChFilter===o.key?`background:${o.color};border-color:#fff;color:#fff;`:'background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.22);color:#CBD5E1;'}" class="px-2 py-0.5 rounded border text-[9.5px] font-bold cursor-pointer hover:opacity-95 whitespace-nowrap">${esc(o.label)} <span class="opacity-80 font-mono">(${fmtNum(o.count)})</span></button>`).join('');
    bar.classList.remove('hidden'); bar.classList.add('flex');
  }
  window.setOplanMapChFilter = chKey => { currentMapChFilter = chKey || 'ALL'; if (currentMapScope) window.openOplanCoverageMap(currentMapScope, currentMapValue, true, currentMapKppOnly); };
  window.fitOplanMapBounds = () => { if (oplanLeafletMap && oplanLastBounds?.length) oplanLeafletMap.fitBounds(oplanLastBounds, { padding:[40,40], maxZoom:16 }); };
  window.closeOplanCoverageMap = () => { const m = document.getElementById('oplanMapModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };

  window.openOplanCoverageMap = async function (scope, value, keepChFilter = false, kppOnly = false) {
    ensureCoverageMapModal();
    if (!keepChFilter || currentMapScope !== scope || currentMapValue !== value) currentMapChFilter = 'ALL';
    currentMapScope = scope; currentMapValue = value; currentMapKppOnly = Boolean(kppOnly);
    const modal = document.getElementById('oplanMapModal'), titleEl = document.getElementById('oplanMapTitle'), subEl = document.getElementById('oplanMapSub'), legendEl = document.getElementById('oplanMapLegend');
    let baseRows = [], targetRows = [], title = 'Coverage Maps', groupModeLabel = '', groupKeyFn = () => 'ALL', activePalette = PALETTE_WH;
    const kppTag = currentMapKppOnly ? ' • KPP ONLY' : '';
    if (scope === 'REGION') {
      const f = summaryData.regionRows.find(r => r.key === value); baseRows = f ? f.rows : []; if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet); targetRows = baseRows;
      title = `Coverage Map — Region ${f?.region||value} (${f?.wh||''})${kppTag}`; groupModeLabel = 'Warna per Cycle'; groupKeyFn = r => normCycle(r.cycle)||'TANPA CYCLE'; activePalette = PALETTE_CYCLE;
    } else if (scope === 'WH') {
      const f = summaryData.whTotals.find(w => w.wh === value); baseRows = f ? f.rows : []; if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet);
      targetRows = currentMapChFilter === 'ALL' ? baseRows : baseRows.filter(r => normChLabel(r.ch) === currentMapChFilter);
      title = `Coverage Map — Warehouse ${value}${currentMapChFilter==='ALL'?'':` • CH: ${currentMapChFilter}`}${kppTag}`; groupModeLabel = 'Warna per Region'; groupKeyFn = r => String(r.region||'-').trim().toUpperCase(); activePalette = PALETTE_REGION;
    } else if (scope === 'CH') {
      const f = summaryData.chTotals.find(c => c.ch === value); baseRows = f ? f.rows : []; if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet); targetRows = baseRows;
      title = `Coverage Map — Channel ${value}${kppTag}`; groupModeLabel = 'Warna per Region'; groupKeyFn = r => String(r.region||'-').trim().toUpperCase(); activePalette = PALETTE_REGION;
    } else {
      baseRows = summaryData.amoTotal ? summaryData.amoTotal.rows : allCustRows; if (currentMapKppOnly) baseRows = baseRows.filter(isKppOutlet); targetRows = baseRows;
      title = `Coverage Map — Total ${summaryData.amoTotal?.label||'AMO'}${kppTag}`; groupModeLabel = 'Warna per WH'; groupKeyFn = r => String(r.ws_name||'UNKNOWN_WH').trim().toUpperCase(); activePalette = PALETTE_WH;
    }
    renderMapChFilterButtons(baseRows);
    const pts = [], groups = new Map();
    targetRows.forEach(row => { const c = parseLatlong(row.latlong); if (!c) return; const gk = groupKeyFn(row), pt = { row, lat:c.lat, lng:c.lng, gKey:gk }; pts.push(pt); if (!groups.has(gk)) groups.set(gk, []); groups.get(gk).push(pt); });
    const cycOrder = new Map(CYCLE_COLS.map((c, i) => [c.key, i]));
    const sortedKeys = [...groups.keys()].sort((a, b) => scope==='REGION' ? ((cycOrder.get(a)??99)-(cycOrder.get(b)??99) || a.localeCompare(b)) : a.localeCompare(b));
    const colorMap = buildSequentialColorMap(sortedKeys, activePalette);
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = `${fmtNum(targetRows.length)} total outlet • ${fmtNum(pts.length)} titik GPS • ${groupModeLabel} (${sortedKeys.length})`;
    if (legendEl) legendEl.innerHTML = sortedKeys.map(gk => `<span class="flex items-center gap-1.5 whitespace-nowrap"><span style="background:${colorMap.get(gk)};" class="w-4 h-0.5 inline-block"></span>${esc(gk)} <span class="text-slate-400 font-normal">(${groups.get(gk)?.length||0})</span></span>`).join('');
    modal.classList.remove('hidden'); modal.classList.add('flex');
    if (!(await ensureLeafletLoaded())) return;
    if (!oplanLeafletMap) {
      oplanLeafletMap = window.L.map('oplanLeafletMap', { zoomControl:true }).setView([-2.5, 115.5], 8);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom:19, attribution:'&copy; OpenStreetMap' }).addTo(oplanLeafletMap);
      oplanLayerGroup = window.L.layerGroup().addTo(oplanLeafletMap);
    }
    oplanLayerGroup.clearLayers(); const bounds = [];
    sortedKeys.forEach(gk => {
      const gp = groups.get(gk) || [], col = colorMap.get(gk); gp.sort((a,b) => a.lat-b.lat || a.lng-b.lng);
      for (let i = 0; i < gp.length; i++) { bounds.push([gp[i].lat, gp[i].lng]); if (i < gp.length - 1) window.L.polyline(buildCurvedLatLngs(gp[i], gp[i+1], 0.14, 8), { color:col, weight:0.9, opacity:0.68, interactive:false }).addTo(oplanLayerGroup); }
      gp.forEach(p => window.L.circleMarker([p.lat, p.lng], { radius:2.8, fillColor:col, color:'#fff', weight:0.6, fillOpacity:0.92 }).bindPopup(`<div style="font-size:10.5px;line-height:1.35;"><b>${esc(p.row.company||'-')}</b> (${esc(p.row.customer||'-')})<br/>${esc(p.row.ws_name||'-')} • ${esc(normChLabel(p.row.ch))} • ${esc(p.row.region||'-')}<br/><span style="color:#64748b;">Status: ${esc(p.row.kpp_status||'-')} • Cycle: ${esc(p.row.cycle||'-')}</span></div>`).addTo(oplanLayerGroup));
    });
    oplanLastBounds = bounds;
    setTimeout(() => { oplanLeafletMap.invalidateSize(); if (bounds.length) oplanLeafletMap.fitBounds(bounds, { padding:[40,40], maxZoom:16 }); }, 120);
  };

  window.exportOperationalPlanExcel = function () {
    if (typeof XLSX === 'undefined') return window.showToast?.('Library Excel (XLSX) belum tersedia.', 'warning');
    const aoa = [['Group','WH','CH','Region','In-Out','Unit','Tgt Oplan','Register Outlet','Oplan vs RO','%Ach','Kpp','Non Kpp',...CYCLE_GANJIL.map(c=>c.key),'TOTAL GANJIL',...CYCLE_GENAP.map(c=>c.key),'TOTAL GENAP']];
    const push = (grp, wh, ch, reg, io, u, it) => aoa.push([grp, wh, ch, reg, io, u, it.tgt, it.ro, it.ro-it.tgt, fmtAch(it.ro,it.tgt), it.kpp, it.non_kpp, ...CYCLE_GANJIL.map(c=>it.cycles[c.key]||0), sumGanjil(it.cycles), ...CYCLE_GENAP.map(c=>it.cycles[c.key]||0), sumGenap(it.cycles)]);
    summaryData.regionRows.forEach(r => push('DETAIL', r.wh, r.ch, r.region, r.in_out, r.unit, r));
    summaryData.whTotals.forEach(w => push('SUBTOTAL WH', w.wh, '', '', '', '', w));
    summaryData.chTotals.forEach(c => push('SUBTOTAL CH', '', c.ch, '', '', '', c));
    if (summaryData.amoTotal) push('TOTAL AMO', summaryData.amoTotal.label, '', '', '', '', summaryData.amoTotal);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Operational_Plan');
    XLSX.writeFile(wb, `Operational_Plan_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  window.openOperationalPlan = function () {
    injectSection(); window.closeOrgTableModule?.(); window.closeOrgChartModule?.();
    ['tab-database','tab-mymenu-viewer','tab-salesdetail','tab-salesreport','tab-depstock','tab-distdetail','tab-product-mnt'].forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); } });
    ['utama','customer','laporan','profile'].forEach(t => document.getElementById(`tab-${t}`)?.classList.add('hidden'));
    const sec = document.getElementById('tab-oplan'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    const bc = document.getElementById('gnisBreadcrumbTitle'); if (bc) bc.textContent = '[SMSAA002M2] Customer Data MNT. > Operational Plan.';
    window.refreshOperationalPlan();
  };

  function injectSidebarSubmenu() {
    if (document.getElementById('menu-operational-plan')) return;
    const anchor = [...document.querySelectorAll('a,button,li,div,span')].find(el => (el.textContent||'').trim() === 'Cust Detail Inquiry' && !el.children.length);
    const row = anchor?.closest('li,button,a') || anchor?.parentElement; if (!row?.parentElement) return;
    const clone = row.cloneNode(true); clone.id = 'menu-operational-plan'; clone.classList.remove('bg-[#DCEEFF]','text-[#1E56A0]','font-bold');
    const tn = [...clone.querySelectorAll('*')].find(el => (el.textContent||'').trim() === 'Cust Detail Inquiry' && !el.children.length);
    if (tn) tn.textContent = 'Operational Plan'; else clone.textContent = 'Operational Plan';
    clone.onclick = e => { e.preventDefault(); e.stopPropagation(); window.openOperationalPlan(); };
    row.parentElement.insertBefore(clone, row.nextSibling);
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') window.closeOplanCoverageMap(); });
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', injectSidebarSubmenu) : injectSidebarSubmenu();
  setTimeout(injectSidebarSubmenu, 1200);
})();