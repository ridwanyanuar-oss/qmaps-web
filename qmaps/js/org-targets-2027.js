// =========================================================================
// QMAPS MODULE: TARGET GOAL MNT. (ORG_USERS TARGETS 2027 + MERGED WH SUMMARY)
// File: qmaps/js/org-targets-2027.js
// =========================================================================
(function () {
  window.__QMAPS_TARGET_GOAL_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    .map((m, i) => ({ ym: `2027-${String(i + 1).padStart(2, '0')}`, label: `${m}-2027` }));
  const FAC_KEYS = ['TSPM', 'PARTNER'];
  const FAM_KEYS = ['ESSE_FAM', 'JUARA_FAM', 'OTHER_TSPM', 'WIN_FAM', 'CLIMAX_FAM', 'OTHER_PARTNER'];
  const ALL_KEYS = [...FAC_KEYS, ...FAM_KEYS];

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const parseT = v => { try { return typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); } catch { return {}; } };
  const n = v => Number(v) || 0;
  const fmt = v => n(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const sumFac = o => n(o?.TSPM) + n(o?.PARTNER);
  const sumFam = o => FAM_KEYS.reduce((a, k) => a + n(o?.[k]), 0);
  const zeroObj = () => Object.fromEntries(ALL_KEYS.map(k => [k, 0]));
  const addInto = (dst, src) => ALL_KEYS.forEach(k => { dst[k] = n(dst[k]) + n(src?.[k]); });

  const uName = u => String(u.name_sr || u.name || u.sr_name || '').trim();
  const uPos = u => String(u.position || u.role || '').trim().toUpperCase();
  const isAreaMgr = u => /^(AREA MANAGER|ASM|RSM|MANAGER)$/.test(uPos(u)) || String(u.nik || '') === '20210005' || uName(u).toUpperCase().includes('RIDWAN YANUAR') || String(u.region || '').toUpperCase().includes('RIDWAN YANUAR');
  const isSubTotal = u => !isAreaMgr(u) && /^(SPV-WS|SPV-RT|HOD|SPV|SUPERVISOR|LEADER)$/.test(uPos(u));
  const isSr = u => /^(SR-WS|SR-MO|SR-RT|SR)$/.test(uPos(u));
  const normWh = w => {
    const raw = String(w || '').trim(), u = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (u.includes('BANJARMASIN') && u.includes('AMO')) return 'AMO Banjarmasin';
    if (u.includes('BANJARMASIN')) return 'Banjarmasin_Wh';
    if (u.includes('BATULICIN')) return 'Batulicin_Wh';
    if (u.includes('HULUSUNGAI')) return 'Hulu Sungai_Wh';
    return raw ? raw.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : 'Other_Wh';
  };
  const whRank = w => w === 'Banjarmasin_Wh' ? 1 : w === 'Batulicin_Wh' ? 2 : w === 'Hulu Sungai_Wh' ? 3 : w === 'AMO Banjarmasin' ? 4 : 9;
  const normCh = c => {
    const u = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return (u === 'WS' || u.includes('WHOLESALER') || u.includes('SRWS')) ? 'WS' : 'NON WS';
  };
  const roleBadge = u => {
    const p = uPos(u);
    if (isAreaMgr(u)) return { tr: 'bg-[#15803d] text-white font-extrabold', badge: 'bg-[#14532d] text-emerald-100', label: 'TOTAL AMO', numCls: 'bg-[#15803d] text-white', totCls: 'bg-[#166534] text-amber-200', brd: 'border-emerald-900' };
    if (isSubTotal(u)) {
      const lbl = p.includes('SPV-WS') ? 'SUB SPV-WS' : p.includes('SPV-RT') ? 'SUB SPV-RT' : p.includes('HOD') ? 'SUB HOD' : `SUB ${p || 'LDR'}`;
      return { tr: 'bg-[#1d4b8a] text-white font-bold', badge: 'bg-[#0f294a] text-sky-100', label: lbl, numCls: 'bg-[#1d4b8a] text-white', totCls: 'bg-[#16345d] text-amber-200', brd: 'border-[#0f294a]' };
    }
    return { tr: 'bg-white hover:bg-[#f4f8fc]', badge: '', label: p || 'SR', numCls: '', totCls: 'bg-[#dcfce7] text-emerald-900', brd: 'border-[#cbd5e1]' };
  };

  let users = [], filtered = [], curYm = MONTHS[0].ym;
  const fSel = { wh: new Set(), reg: new Set(), ldr: new Set() };
  const fOpts = { wh: [], reg: [], ldr: [] };

  function buildAggs(srList, ym) {
    const byLeader = {}, byWh = {}, grand = zeroObj();
    srList.forEach(u => {
      const m = u._t?.[ym] || {};
      addInto(grand, m);
      [u.leader, u.leader_name, u.nik_leader].forEach(raw => {
        const k = String(raw || '').trim().toUpperCase(); if (!k) return;
        byLeader[k] = byLeader[k] || zeroObj();
        addInto(byLeader[k], m);
      });
      const wh = normWh(u.wh), ch = normCh(u.chanel || u.position);
      byWh[wh] = byWh[wh] || { total: zeroObj(), WS: zeroObj(), 'NON WS': zeroObj() };
      addInto(byWh[wh].total, m);
      addInto(byWh[wh][ch], m);
    });
    return { byLeader, byWh, grand };
  }

  const getLeaderScopeSum = (u, byLeader) => {
    const keys = [uName(u), u.region, u.nik].map(v => String(v || '').trim().toUpperCase()).filter(Boolean);
    for (const k of keys) if (byLeader[k]) return byLeader[k];
    return zeroObj();
  };

  const msHtml = (k, lbl) => `
    <div class="relative min-w-0" data-ot-ms="${k}">
      <label class="block text-[9px] font-bold text-[#1c3557]">${lbl}</label>
      <button type="button" id="otMsBtn_${k}" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs text-left flex items-center justify-between gap-1 cursor-pointer">
        <span id="otMsLbl_${k}" class="truncate">ALL</span><span class="text-[8px] text-slate-500">▼</span>
      </button>
      <div id="otMsPanel_${k}" class="hidden absolute left-0 top-full mt-0.5 w-full min-w-[200px] max-h-60 bg-white border border-[#7c98ba] rounded-xs shadow-xl z-50 flex-col overflow-hidden text-[10px]">
        <div class="p-1.5 bg-[#e9eef4] border-b border-slate-300 space-y-1">
          <input type="text" id="otMsSearch_${k}" placeholder="Cari ${lbl}..." class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs outline-none focus:border-[#1d4b8a]">
          <div class="flex gap-1 text-[9px] font-bold">
            <button type="button" data-ot-all="${k}" class="px-1.5 py-0.5 bg-[#1d4b8a] text-white rounded-xs cursor-pointer">All</button>
            <button type="button" data-ot-clr="${k}" class="px-1.5 py-0.5 bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer">Clear (ALL)</button>
          </div>
        </div>
        <div id="otMsList_${k}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-40"></div>
      </div>
    </div>`;

  const updateMsLabel = k => {
    const el = $(`otMsLbl_${k}`); if (!el) return;
    const arr = [...fSel[k]];
    el.textContent = !arr.length ? 'ALL' : arr.length === 1 ? arr[0] : `${arr.length} dipilih`;
  };

  function renderMsList(k) {
    const listEl = $(`otMsList_${k}`); if (!listEl) return;
    const q = ($(`otMsSearch_${k}`)?.value || '').trim().toLowerCase();
    const opts = fOpts[k].filter(v => !q || v.toLowerCase().includes(q));
    listEl.innerHTML = opts.length
      ? opts.map(v => `<label class="flex items-center gap-1.5 px-1.5 py-0.5 rounded-xs hover:bg-[#eef4fb] cursor-pointer"><input type="checkbox" data-k="${k}" value="${esc(v)}" ${fSel[k].has(v) ? 'checked' : ''} class="accent-[#1d4b8a]"><span class="truncate" title="${esc(v)}">${esc(v)}</span></label>`).join('')
      : `<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>`;
    listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.onchange = () => {
      cb.checked ? fSel[k].add(cb.value) : fSel[k].delete(cb.value);
      updateMsLabel(k); applyFilter();
    });
  }

  function ensureSection() {
    let sec = $('tab-target-goal'); if (sec) return sec;
    const main = document.querySelector('#appShell main'); if (!main) return null;
    main.insertAdjacentHTML('beforeend', `
      <section id="tab-target-goal" class="hidden flex-1 flex-col min-w-0 min-h-0 overflow-hidden p-2.5 gap-2 bg-[#eef3f8] text-[10.5px]">
        <div class="bg-[#dce6f2] border border-[#a5b7cd] rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span class="text-[11px] font-extrabold text-[#16345d]">▸ Target Goal MNT. — Acuan Target org_users (Jan-2027 s/d Dec-2027)</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" id="otInqBtn" class="px-2.5 py-1 bg-[#1d4b8a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Inquiry</button>
            <button type="button" id="otSaveBtn" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-xs cursor-pointer">💾 Simpan ke D1</button>
            <button type="button" id="otExpBtn" class="sap-btn px-2.5 py-1 text-[10px] font-bold rounded-xs cursor-pointer">Export CSV</button>
            <button type="button" onclick="window.switchTab('utama')" class="px-2.5 py-1 bg-[#d65a5a] text-white text-[10px] font-bold rounded-xs cursor-pointer">Close</button>
          </div>
        </div>
        <div class="bg-[#f4f7fb] border border-[#a5b7cd] rounded-xs p-2 grid grid-cols-4 gap-2 shrink-0">
          <div class="min-w-0"><label class="block text-[9px] font-bold text-[#1c3557]">BULAN</label><select id="otMonthSel" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-[#9eb1c8] rounded-xs font-bold">${MONTHS.map(m => `<option value="${m.ym}">${m.label}</option>`).join('')}</select></div>
          ${msHtml('wh','WH')}${msHtml('reg','REGION')}${msHtml('ldr','LEADER')}
        </div>
        <div id="otSummary" class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-bold text-[#16345d] shrink-0"></div>
        <div class="relative flex-1 min-h-0 bg-white border border-[#9eb1c8] rounded-xs overflow-hidden">
          <div class="w-full h-full overflow-auto">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead class="sticky top-0 z-10 bg-[#dce6f2] text-[#16345d] font-extrabold border-b border-[#9eb1c8]">
                <tr>
                  <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-left">WH</th>
                  <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-left">REGION</th>
                  <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-left">LEADER</th>
                  <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-left">NIK / NAMA</th>
                  <th rowspan="2" class="px-2 py-1 border-r border-b border-[#a5b7cd] text-center">POSISI</th>
                  <th colspan="10" id="otHdrMonth" class="px-2 py-1 border-b border-[#a5b7cd] text-center bg-[#cfe0f5]">Jan-2027</th>
                </tr>
                <tr class="text-[9px] bg-[#e8eff7]">
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">TSPM</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">PARTNER</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd] bg-[#dcfce7] text-emerald-900">TOTAL FACTORY</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">ESSE FAM</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">JUARA FAM</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">OTHER TSPM</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">WIN FAM</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">CLIMAX FAM</th>
                  <th class="px-1.5 py-1 border-r border-[#a5b7cd]">OTHER PARTNER</th>
                  <th class="px-1.5 py-1 bg-[#dcfce7] text-emerald-900">TOTAL FAM</th>
                </tr>
              </thead>
              <tbody id="otBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
              <tfoot id="otFoot"></tfoot>
            </table>
          </div>
        </div>
      </section>`);

    $('otMonthSel').onchange = e => { curYm = e.target.value; renderTable(); };
    $('otInqBtn').onclick = () => loadUsers(true);
    $('otSaveBtn').onclick = saveTargets;
    $('otExpBtn').onclick = exportCsv;
    ['wh','reg','ldr'].forEach(k => {
      $(`otMsBtn_${k}`).onclick = e => {
        e.stopPropagation();
        const p = $(`otMsPanel_${k}`), open = p.classList.contains('hidden');
        document.querySelectorAll('[id^="otMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); });
        if (open) { p.classList.remove('hidden'); p.classList.add('flex'); renderMsList(k); setTimeout(() => $(`otMsSearch_${k}`)?.focus(), 30); }
      };
      $(`otMsSearch_${k}`).oninput = () => renderMsList(k);
    });
    sec.querySelectorAll('[data-ot-all]').forEach(b => b.onclick = () => { const k = b.dataset.otAll; fSel[k] = new Set(fOpts[k]); updateMsLabel(k); renderMsList(k); applyFilter(); });
    sec.querySelectorAll('[data-ot-clr]').forEach(b => b.onclick = () => { const k = b.dataset.otClr; fSel[k].clear(); updateMsLabel(k); renderMsList(k); applyFilter(); });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('[data-ot-ms]')) document.querySelectorAll('[id^="otMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); });
    return $('tab-target-goal');
  }

  function fillOptions() {
    fOpts.wh = [...new Set(users.map(u => normWh(u.wh)).filter(Boolean))].sort((a, b) => (whRank(a) - whRank(b)) || a.localeCompare(b));
    fOpts.reg = [...new Set(users.map(u => String(u.region || '').trim()).filter(Boolean))].sort();
    fOpts.ldr = [...new Set(users.map(u => String(u.leader || u.leader_name || '').trim()).filter(Boolean))].sort();
    ['wh','reg','ldr'].forEach(k => { updateMsLabel(k); renderMsList(k); });
  }

  async function loadUsers(showMsg = false) {
    $('otBody').innerHTML = `<tr><td colspan="15" class="p-4 text-center text-slate-500">Memuat data org_users dari Cloudflare D1...</td></tr>`;
    if ($('otFoot')) $('otFoot').innerHTML = '';
    try {
      const d = await fetch(`${API_BASE}/api/org-structure?_t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json());
      users = (d.users || []).filter(u => isSr(u) || isSubTotal(u) || isAreaMgr(u)).map(u => ({ ...u, _t: parseT(u.targets_2027) }));
      fillOptions(); applyFilter();
      if (showMsg) window.showToast?.(`Target Goal dimuat (${users.length} baris)`, 'success');
    } catch (e) {
      $('otBody').innerHTML = `<tr><td colspan="15" class="p-4 text-center text-rose-600 font-bold">Gagal memuat org_users: ${esc(e.message)}</td></tr>`;
    }
  }

  function applyFilter() {
    filtered = users.filter(u =>
      (!fSel.wh.size || fSel.wh.has(normWh(u.wh))) &&
      (!fSel.reg.size || fSel.reg.has(String(u.region || '').trim())) &&
      (!fSel.ldr.size || fSel.ldr.has(String(u.leader || u.leader_name || '').trim()))
    );
    renderTable();
  }

  function renderTable() {
    const mLbl = MONTHS.find(m => m.ym === curYm)?.label || curYm;
    if ($('otHdrMonth')) $('otHdrMonth').textContent = mLbl;
    const { byLeader, byWh, grand } = buildAggs(users.filter(isSr), curYm);
    let srCnt = 0, subCnt = 0;

    $('otBody').innerHTML = filtered.map(u => {
      const idx = users.indexOf(u), am = isAreaMgr(u), sub = isSubTotal(u), auto = am || sub;
      const st = roleBadge(u), nm = uName(u) || u.region || '-';
      const obj = am ? grand : sub ? getLeaderScopeSum(u, byLeader) : (u._t[curYm] || {});
      if (auto) subCnt++; else srCnt++;
      const cell = k => auto
        ? `<td class="px-1.5 py-0.5 border-r ${st.brd} text-right font-mono ${st.numCls}">${fmt(obj[k])}</td>`
        : `<td class="p-0 border-r border-[#cbd5e1]"><input type="number" step="0.01" data-i="${idx}" data-k="${k}" value="${n(obj[k]) || ''}" placeholder="0" class="w-16 px-1 py-0.5 text-right bg-transparent outline-none focus:bg-[#FFF9DB]"></td>`;
      return `<tr class="${st.tr}">
        <td class="px-2 py-0.5 border-r ${st.brd}">${esc(normWh(u.wh))}</td>
        <td class="px-2 py-0.5 border-r ${st.brd}">${esc(u.region || '-')}</td>
        <td class="px-2 py-0.5 border-r ${st.brd}">${esc(u.leader || u.leader_name || '-')}</td>
        <td class="px-2 py-0.5 border-r ${st.brd}"><span class="font-mono opacity-85">${esc(u.nik || '-')}</span> — ${esc(nm)}</td>
        <td class="px-2 py-0.5 border-r ${st.brd} text-center">${st.badge ? `<span class="px-1.5 py-0.5 rounded-xs text-[8.5px] font-extrabold ${st.badge}">${st.label}</span>` : esc(st.label)}</td>
        ${cell('TSPM')}${cell('PARTNER')}
        <td class="px-1.5 py-0.5 border-r ${st.brd} text-right font-mono font-extrabold ${st.totCls}">${fmt(sumFac(obj))}</td>
        ${cell('ESSE_FAM')}${cell('JUARA_FAM')}${cell('OTHER_TSPM')}${cell('WIN_FAM')}${cell('CLIMAX_FAM')}${cell('OTHER_PARTNER')}
        <td class="px-1.5 py-0.5 text-right font-mono font-extrabold ${st.totCls}">${fmt(sumFam(obj))}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="15" class="p-4 text-center text-slate-400">Tidak ada user sesuai filter.</td></tr>`;

    const whNames = Object.keys(byWh).sort((a, b) => (whRank(a) - whRank(b)) || a.localeCompare(b));
    const numRow = (o, cCls, tCls, brd = 'border-slate-600/40') =>
      `<td class="px-1.5 py-0.5 border-r ${brd} text-right font-mono ${cCls}">${fmt(o.TSPM)}</td>` +
      `<td class="px-1.5 py-0.5 border-r ${brd} text-right font-mono ${cCls}">${fmt(o.PARTNER)}</td>` +
      `<td class="px-1.5 py-0.5 border-r ${brd} text-right font-mono font-extrabold ${tCls}">${fmt(sumFac(o))}</td>` +
      FAM_KEYS.map(k => `<td class="px-1.5 py-0.5 border-r ${brd} text-right font-mono ${cCls}">${fmt(o[k])}</td>`).join('') +
      `<td class="px-1.5 py-0.5 text-right font-mono font-extrabold ${tCls}">${fmt(sumFam(o))}</td>`;

    $('otFoot').innerHTML = `
      <tr class="h-4 bg-[#eef3f8]"><td colspan="15" class="p-0 border-0"></td></tr>
      <tr class="bg-[#0f294a] text-amber-200 font-extrabold text-[9.5px] border-t-2 border-[#0f294a]"><td colspan="15" class="px-2 py-1">▸ SUMMARY BY WH &amp; CHANNEL (${esc(mLbl)})</td></tr>
      ${whNames.map(wh => `
        <tr class="bg-[#334155] text-white border-b border-slate-600">
          <td rowspan="3" colspan="4" class="px-2.5 py-1 border-r border-b-2 border-[#0f294a] bg-[#1e3a5f] text-white font-extrabold align-middle text-[10.5px]">${esc(wh)}</td>
          <td class="px-2 py-0.5 border-r border-slate-600 text-center bg-[#0284c7] text-white font-extrabold text-[9px]">WS</td>
          ${numRow(byWh[wh].WS, 'text-white', 'bg-[#0369a1] text-white', 'border-slate-600')}
        </tr>
        <tr class="bg-[#475569] text-white border-b border-slate-600">
          <td class="px-2 py-0.5 border-r border-slate-600 text-center bg-[#b45309] text-white font-extrabold text-[9px]">NON WS</td>
          ${numRow(byWh[wh]['NON WS'], 'text-white', 'bg-[#92400e] text-white', 'border-slate-600')}
        </tr>
        <tr class="bg-[#1d4b8a] text-white font-extrabold border-b-2 border-[#0f294a]">
          <td class="px-2 py-0.5 border-r border-[#0f294a] text-center bg-[#16345d] text-amber-200 font-extrabold text-[9px]">SUBTOTAL</td>
          ${numRow(byWh[wh].total, 'text-white', 'bg-[#16345d] text-amber-200', 'border-[#0f294a]')}
        </tr>
      `).join('')}
      <tr class="bg-[#15803d] text-white font-extrabold border-t-2 border-emerald-950">
        <td colspan="4" class="px-2.5 py-1 border-r border-emerald-900 text-white">★ TOTAL AMO BANJARMASIN</td>
        <td class="px-2 py-1 border-r border-emerald-900 text-center bg-[#14532d] text-amber-200 text-[9px]">TOTAL AMO</td>
        ${numRow(grand, 'text-white', 'bg-[#166534] text-amber-200', 'border-emerald-900')}
      </tr>`;

    $('otBody').querySelectorAll('input[data-i]').forEach(inp => inp.onchange = () => {
      const u = users[Number(inp.dataset.i)];
      u._t[curYm] = u._t[curYm] || {};
      u._t[curYm][inp.dataset.k] = n(inp.value);
      renderTable();
    });
    $('otSummary').innerHTML = `<span>Menampilkan: ${filtered.length}/${users.length} baris (SR: ${srCnt} • Subtotal/AMO: ${subCnt}) | Periode: ${esc(mLbl)}</span><span class="px-2 py-0.5 rounded-xs bg-[#15803d] text-white">TOTAL AMO Factory: ${fmt(sumFac(grand))} • FAM: ${fmt(sumFam(grand))}</span>`;
  }

  async function saveTargets() {
    const btn = $('otSaveBtn'); if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
    try {
      const payload = users.filter(isSr).map(u => ({ nik: u.nik, targets_2027: u._t }));
      const r = await fetch(`${API_BASE}/api/org_users/targets`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ items: payload }) });
      if (r.ok) window.showToast?.('Target 2027 tersimpan ke Cloudflare D1!', 'success');
      else window.showToast?.('Gagal menyimpan target ke D1', 'error');
    } catch (e) { window.showToast?.('Error simpan: ' + e.message, 'error'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan ke D1'; } }
  }

  function exportCsv() {
    const mLbl = MONTHS.find(m => m.ym === curYm)?.label || curYm;
    const { byLeader, byWh, grand } = buildAggs(users.filter(isSr), curYm);
    const hdr = ['WH','REGION','LEADER','NIK','NAMA','POSISI','TSPM','PARTNER','TOTAL_FACTORY','ESSE_FAM','JUARA_FAM','OTHER_TSPM','WIN_FAM','CLIMAX_FAM','OTHER_PARTNER','TOTAL_FAM'];
    const rowArr = (wh, reg, ldr, nik, nm, pos, o) => [wh, reg, ldr, nik, nm, pos, n(o.TSPM), n(o.PARTNER), sumFac(o), n(o.ESSE_FAM), n(o.JUARA_FAM), n(o.OTHER_TSPM), n(o.WIN_FAM), n(o.CLIMAX_FAM), n(o.OTHER_PARTNER), sumFam(o)].map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',');
    const lines = [hdr.join(',')];
    filtered.forEach(u => {
      const o = isAreaMgr(u) ? grand : isSubTotal(u) ? getLeaderScopeSum(u, byLeader) : (u._t[curYm] || {});
      lines.push(rowArr(normWh(u.wh), u.region||'', u.leader||u.leader_name||'', u.nik||'', uName(u)||u.region||'', isAreaMgr(u)?'TOTAL AMO':isSubTotal(u)?`SUB ${uPos(u)}`:uPos(u), o));
    });
    lines.push('');
    Object.keys(byWh).sort((a, b) => (whRank(a) - whRank(b)) || a.localeCompare(b)).forEach(wh => {
      lines.push(rowArr(wh, 'WS', '', '', `${wh} - WS`, 'WS', byWh[wh].WS));
      lines.push(rowArr(wh, 'NON WS', '', '', `${wh} - NON WS`, 'NON WS', byWh[wh]['NON WS']));
      lines.push(rowArr(wh, 'SUBTOTAL', '', '', `SUBTOTAL ${wh}`, 'SUBTOTAL', byWh[wh].total));
    });
    lines.push(rowArr('AMO Banjarmasin', 'TOTAL AMO', '', '', 'TOTAL AMO BANJARMASIN', 'TOTAL AMO', grand));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' }));
    a.download = `Target_Goal_${mLbl}.csv`; a.click();
  }

  window.mountTargetGoalMntView = async function (seedUsers) {
    const sec = ensureSection(); if (!sec) return;
    window.hideAllWorkspaceSections?.();
    sec.classList.remove('hidden'); sec.classList.add('flex');
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20103A] Field Operation > Target Goal MNT.');
    if (Array.isArray(seedUsers) && seedUsers.length) {
      users = seedUsers.filter(u => isSr(u) || isSubTotal(u) || isAreaMgr(u)).map(u => ({ ...u, _t: parseT(u.targets_2027) }));
      fillOptions(); applyFilter();
    } else if (!users.length) await loadUsers(false);
    else renderTable();
  };
  window.openOrgTargetsModal = orgUsers => window.mountTargetGoalMntView(orgUsers);
})();