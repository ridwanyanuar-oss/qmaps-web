// =========================================================================
// QMAPS MODULE: TARGET GOAL MNT. (ORG_USERS TARGETS 2027 + L3M + CHROMIUM)
// File: qmaps/js/org-targets-2027.js
// =========================================================================
(function () {
  window.__QMAPS_TARGET_GOAL_LOADED__ = true;
  const API_BASE = location.hostname === 'ktng.asia' ? '' : 'https://ktng.asia';
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, i) => ({ ym:`2027-${String(i + 1).padStart(2, '0')}`, label:`${m}-2027` }));
  const FAC_KEYS = ['TSPM','PARTNER'], FAM_KEYS = ['ESSE_FAM','JUARA_FAM','OTHER_TSPM','WIN_FAM','CLIMAX_FAM','OTHER_PARTNER'], ALL_KEYS = [...FAC_KEYS,...FAM_KEYS];
  const KEY_LABEL = { TSPM:'TSPM', PARTNER:'PARTNER', ESSE_FAM:'ESSE FAM', JUARA_FAM:'JUARA FAM', OTHER_TSPM:'OTHER TSPM', WIN_FAM:'WIN FAM', CLIMAX_FAM:'CLIMAX FAM', OTHER_PARTNER:'OTHER PARTNER' };

  const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const parseT = v => { try { return typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); } catch { return {}; } };
  const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const fmt = v => n(v).toLocaleString('id-ID', { minimumFractionDigits:2, maximumFractionDigits:2 });
  const sumFac = o => n(o?.TSPM) + n(o?.PARTNER), sumFam = o => FAM_KEYS.reduce((a, k) => a + n(o?.[k]), 0);
  const zeroObj = () => Object.fromEntries(ALL_KEYS.map(k => [k, 0])), addInto = (dst, src) => ALL_KEYS.forEach(k => { dst[k] = n(dst[k]) + n(src?.[k]); });
  const hasManualVal = (u, ym, k) => { const v = u?._t?.[ym]?.[k]; return v !== undefined && v !== null && v !== ''; };

  const uName = u => String(u.name_sr || u.name || u.sr_name || '').trim(), uPos = u => String(u.position || u.role || '').trim().toUpperCase();
  const isAreaMgr = u => /^(AREA MANAGER|ASM|RSM|MANAGER)$/.test(uPos(u)) || String(u.nik || '') === '20210005' || uName(u).toUpperCase().includes('RIDWAN YANUAR') || String(u.region || '').toUpperCase().includes('RIDWAN YANUAR');
  const isSubTotal = u => !isAreaMgr(u) && /^(SPV-WS|SPV-RT|HOD|SPV|SUPERVISOR|LEADER)$/.test(uPos(u)), isSr = u => /^(SR-WS|SR-MO|SR-RT|SR)$/.test(uPos(u));
  const normWh = w => { const raw = String(w || '').trim(), u = raw.toUpperCase().replace(/[^A-Z0-9]/g, ''); return (u.includes('BANJARMASIN') && u.includes('AMO')) ? 'AMO Banjarmasin' : u.includes('BANJARMASIN') ? 'Banjarmasin_Wh' : u.includes('BATULICIN') ? 'Batulicin_Wh' : u.includes('HULUSUNGAI') ? 'Hulu Sungai_Wh' : (raw ? raw.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : 'Other_Wh'); };
  const whRank = w => w === 'Banjarmasin_Wh' ? 1 : w === 'Batulicin_Wh' ? 2 : w === 'Hulu Sungai_Wh' ? 3 : w === 'AMO Banjarmasin' ? 4 : 9;
  const normCh = c => { const u = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return (u === 'WS' || u.includes('WHOLESALER') || u.includes('SRWS')) ? 'WS' : 'NON WS'; };

  const roleStyle = u => {
    const p = uPos(u);
    if (isAreaMgr(u)) return { trStyle:'background:#15803d!important;color:#fff;font-weight:800;', badgeStyle:'background:#14532d;color:#fef08a;', numStyle:'background:#15803d;color:#fff;', totStyle:'background:#166534;color:#fef08a;', brd:'#14532d', label:'TOTAL AMO' };
    if (isSubTotal(u)) { const lbl = p.includes('SPV-WS') ? 'SUB SPV-WS' : p.includes('SPV-RT') ? 'SUB SPV-RT' : p.includes('HOD') ? 'SUB HOD' : `SUB ${p || 'LDR'}`; return { trStyle:'background:#143568!important;color:#fff;font-weight:700;', badgeStyle:'background:#081833;color:#bae6fd;', numStyle:'background:#143568;color:#fff;', totStyle:'background:#0d274d;color:#fde68a;', brd:'#081833', label:lbl }; }
    return { trStyle:'', badgeStyle:'', numStyle:'', totStyle:'background:#dcfce7;color:#065f46;', brd:'#cbd5e1', label:p || 'SR' };
  };

  let users = [], filtered = [], curYm = MONTHS[0].ym, editCtx = null, stickPerPack = 20, l3mMap = {}, l3mLoaded = false, l3mLabel = '-';
  const fSel = { wh:new Set(), reg:new Set(), ldr:new Set() }, fOpts = { wh:[], reg:[], ldr:[] };
  const getL3mObj = u => { for (const k of [u.nik, uName(u), u.region].map(v => String(v || '').trim().toUpperCase()).filter(Boolean)) if (l3mMap[k]) return l3mMap[k]; return zeroObj(); };
  const getEffVal = (u, ym, k) => hasManualVal(u, ym, k) ? n(u._t[ym][k]) : n(getL3mObj(u)[k]), getEffObj = (u, ym) => Object.fromEntries(ALL_KEYS.map(k => [k, getEffVal(u, ym, k)]));

  async function loadL3mSummary() {
    l3mMap = {}; l3mLabel = '-';
    try {
      const j = await (await fetch(`${API_BASE}/api/sales_detail/l3m_by_sr?_t=${Date.now()}`, { cache:'no-store' })).json().catch(() => ({}));
      l3mLabel = j.window_label || '-';
      (Array.isArray(j.rows) ? j.rows : []).forEach(row => [row.nik, row.name, row.region].map(v => String(v || '').trim().toUpperCase()).filter(Boolean).forEach(k => { l3mMap[k] = l3mMap[k] || zeroObj(); ALL_KEYS.forEach(c => { l3mMap[k][c] = n(l3mMap[k][c]) + n(row[c]); }); }));
    } catch (_) {}
    l3mLoaded = true;
  }

  function buildAggs(srList, ym) {
    const byLeader = {}, byWh = {}, grand = zeroObj();
    srList.forEach(u => {
      const m = getEffObj(u, ym); addInto(grand, m);
      [u.leader, u.leader_name, u.nik_leader].forEach(raw => { const k = String(raw || '').trim().toUpperCase(); if (k) { byLeader[k] = byLeader[k] || zeroObj(); addInto(byLeader[k], m); } });
      const wh = normWh(u.wh), ch = normCh(u.chanel || u.position); byWh[wh] = byWh[wh] || { total:zeroObj(), WS:zeroObj(), 'NON WS':zeroObj() };
      addInto(byWh[wh].total, m); addInto(byWh[wh][ch], m);
    });
    return { byLeader, byWh, grand };
  }
  const getLeaderScopeSum = (u, byLeader) => { for (const k of [uName(u), u.region, u.nik].map(v => String(v || '').trim().toUpperCase()).filter(Boolean)) if (byLeader[k]) return byLeader[k]; return zeroObj(); };

  const msHtml = (k, lbl) => `<div class="relative min-w-0" data-ot-ms="${k}"><label class="block text-[9px] font-bold text-[#16345d]">${lbl}</label><button type="button" id="otMsBtn_${k}" class="cr-input w-full px-1.5 py-0.5 text-left flex items-center justify-between gap-1 cursor-pointer"><span id="otMsLbl_${k}" class="truncate">ALL</span><span class="text-[8px] text-slate-500">▾</span></button><div id="otMsPanel_${k}" class="hidden absolute left-0 top-full mt-0.5 w-full min-w-[200px] max-h-60 bg-white border border-[#7d93ae] shadow-xl z-50 flex-col overflow-hidden text-[10px]"><div class="p-1.5 bg-[#dce6f2] border-b border-[#7d93ae] space-y-1"><input type="text" id="otMsSearch_${k}" placeholder="Cari ${lbl}..." class="cr-input w-full px-1.5 py-0.5 outline-none focus:border-sky-500"><div class="flex gap-1 text-[9px] font-bold"><button type="button" data-ot-all="${k}" class="cr-btn-primary px-1.5 py-0.5">All</button><button type="button" data-ot-clr="${k}" class="cr-btn px-1.5 py-0.5">Clear (ALL)</button></div></div><div id="otMsList_${k}" class="flex-1 overflow-y-auto p-1 space-y-0.5 max-h-40"></div></div></div>`;
  const updateMsLabel = k => { const el = $(`otMsLbl_${k}`); if (!el) return; const arr = [...fSel[k]]; el.textContent = !arr.length ? 'ALL' : arr.length === 1 ? arr[0] : `${arr.length} dipilih`; };
  function renderMsList(k) {
    const listEl = $(`otMsList_${k}`); if (!listEl) return;
    const q = ($(`otMsSearch_${k}`)?.value || '').trim().toLowerCase(), opts = fOpts[k].filter(v => !q || v.toLowerCase().includes(q));
    listEl.innerHTML = opts.length ? opts.map(v => `<label class="flex items-center gap-1.5 px-1.5 py-0.5 hover:bg-sky-50 cursor-pointer"><input type="checkbox" data-k="${k}" value="${esc(v)}" ${fSel[k].has(v)?'checked':''} class="accent-[#143568]"><span class="truncate" title="${esc(v)}">${esc(v)}</span></label>`).join('') : `<div class="py-2 text-center text-slate-400">Tidak ditemukan</div>`;
    listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.onchange = () => { cb.checked ? fSel[k].add(cb.value) : fSel[k].delete(cb.value); updateMsLabel(k); applyFilter(); });
  }

  function ensureEditPopup() {
    if ($('otEditPop')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="otEditPop" class="hidden fixed inset-0 z-[9998]" style="background:rgba(2,6,23,.45);"><div id="otEditCard" class="cr-panel fixed w-[240px] overflow-hidden text-[10.5px]"><div class="cr-bar px-2.5 py-1.5 font-extrabold flex items-center justify-between gap-2"><span id="otEdTitle" class="truncate">Edit Target</span><button type="button" id="otEdX" class="w-5 h-5 bg-white/15 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer">✕</button></div><div class="p-2.5 bg-[#f4f7fb] space-y-2"><div id="otEdSub" class="text-[9.5px] font-bold text-slate-600 truncate"></div><div><label class="block text-[9px] font-bold text-[#16345d] mb-0.5">BIO (1 Bio = 10.000 stick)</label><input id="otEdBio" type="number" step="0.01" class="cr-input w-full px-2 py-1 font-mono text-right outline-none focus:border-sky-500" placeholder="0.00"></div><div><div class="flex items-center justify-between mb-0.5"><label class="text-[9px] font-bold text-[#16345d]">PACK (Konversi otomatis)</label><select id="otEdStick" class="cr-input text-[9px] px-1 font-bold" title="Stick per Pack"><option value="20" selected>20 stk/pk</option><option value="16">16 stk/pk</option><option value="12">12 stk/pk</option></select></div><input id="otEdPack" type="number" step="1" class="cr-input w-full px-2 py-1 font-mono text-right outline-none focus:border-sky-500" placeholder="0"></div></div><div class="cr-panel px-2.5 py-1.5 flex justify-end gap-1.5"><button type="button" id="otEdCancel" class="cr-btn px-2.5 py-1 font-bold text-[10px]">Cancel</button><button type="button" id="otEdSave" disabled class="px-2.5 py-1 bg-slate-300 text-slate-500 border border-slate-400 font-bold text-[10px] cursor-not-allowed">Save</button></div></div></div>`);
    const syncSaveBtn = () => { const btn = $('otEdSave'); if (!btn || !editCtx) return; const dirty = Math.abs(n($('otEdBio').value) - editCtx.origBio) > 0.0001; btn.disabled = !dirty; btn.className = dirty ? 'cr-btn-primary px-2.5 py-1 font-bold text-[10px]' : 'px-2.5 py-1 bg-slate-300 text-slate-500 border border-slate-400 font-bold text-[10px] cursor-not-allowed'; };
    const bioToPack = () => { const b = n($('otEdBio').value), stk = n($('otEdStick').value) || 20; $('otEdPack').value = b ? Math.round((b * 10000) / stk) : ''; syncSaveBtn(); };
    const packToBio = () => { const pk = n($('otEdPack').value), stk = n($('otEdStick').value) || 20; $('otEdBio').value = pk ? ((pk * stk) / 10000).toFixed(2) : ''; syncSaveBtn(); };
    $('otEdBio').oninput = bioToPack; $('otEdPack').oninput = packToBio; $('otEdStick').onchange = () => { stickPerPack = n($('otEdStick').value) || 20; bioToPack(); };
    const closePop = () => { $('otEditPop').classList.add('hidden'); editCtx = null; };
    $('otEdX').onclick = closePop; $('otEdCancel').onclick = closePop; $('otEditPop').onclick = e => { if (e.target.id === 'otEditPop') closePop(); };
    $('otEdSave').onclick = async () => {
      if (!editCtx) return; const { idx, key } = editCtx, u = users[idx], val = Math.round(n($('otEdBio').value) * 100) / 100; u._t[curYm] = u._t[curYm] || {}; u._t[curYm][key] = val;
      const btn = $('otEdSave'); btn.disabled = true; btn.textContent = 'Saving...';
      try { const r = await fetch(`${API_BASE}/api/org_users/targets`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ items:[{ nik:u.nik, targets_2027:u._t }] }) }); r.ok ? window.showToast?.(`Tersimpan: ${uName(u)} • ${KEY_LABEL[key]} = ${fmt(val)} Bio`, 'success') : window.showToast?.('Gagal menyimpan ke Cloudflare D1', 'error'); }
      catch (err) { window.showToast?.('Error simpan: ' + err.message, 'error'); } finally { btn.textContent = 'Save'; closePop(); renderTable(); }
    };
  }
  function openEditPop(btnEl, idx, key) {
    ensureEditPopup(); const u = users[idx]; if (!u) return; const origBio = getEffVal(u, curYm, key); editCtx = { idx, key, origBio };
    $('otEdTitle').textContent = `Edit ${KEY_LABEL[key] || key}`; $('otEdSub').textContent = `${uName(u) || u.nik} • ${MONTHS.find(m => m.ym === curYm)?.label || curYm}${hasManualVal(u, curYm, key) ? '' : ' (Default L3M)'}`;
    $('otEdStick').value = String(stickPerPack); $('otEdBio').value = origBio ? origBio.toFixed(2) : ''; $('otEdPack').value = origBio ? Math.round((origBio * 10000) / stickPerPack) : '';
    const sv = $('otEdSave'); sv.disabled = true; sv.className = 'px-2.5 py-1 bg-slate-300 text-slate-500 border border-slate-400 font-bold text-[10px] cursor-not-allowed';
    const pop = $('otEditPop'), card = $('otEditCard'); pop.classList.remove('hidden'); const r = btnEl.getBoundingClientRect();
    card.style.left = `${Math.max(8, Math.min(window.innerWidth - 252, r.left - 180))}px`; card.style.top = `${Math.max(8, Math.min(window.innerHeight - 210, r.bottom + 4))}px`; setTimeout(() => $('otEdBio').focus(), 20);
  }

  function ensureSection() {
    let sec = $('tab-target-goal'); if (sec) return sec; const main = document.querySelector('#appShell main'); if (!main) return null;
    main.insertAdjacentHTML('beforeend', `
      <section id="tab-target-goal" class="hidden flex-1 flex-col min-w-0 min-h-0 overflow-hidden p-2 gap-1.5 bg-[#eef3f8] text-[10.5px]">
        <div class="cr-panel px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span class="text-[11px] font-extrabold text-[#16345d]">▸ Target Goal MNT. — Acuan Target org_users (Jan-2027 s/d Dec-2027 • Satuan Bio)</span>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" id="otInqBtn" class="cr-btn-dark px-2.5 py-1 text-[10px] font-bold">Inquiry</button>
            <button type="button" id="otExpBtn" class="cr-btn px-2.5 py-1 text-[10px] font-bold">Excel</button>
            <button type="button" onclick="window.switchTab('utama')" class="px-2.5 py-1 bg-[#d65a5a] hover:bg-rose-600 text-white text-[10px] font-bold cursor-pointer">Close</button>
          </div>
        </div>
        <div class="cr-panel p-2 grid grid-cols-2 md:grid-cols-4 gap-2 shrink-0">
          <div class="min-w-0"><label class="block text-[9px] font-bold text-[#16345d]">BULAN</label><select id="otMonthSel" class="cr-input w-full px-1.5 py-0.5 bg-[#FFF9DB] font-bold">${MONTHS.map(m => `<option value="${m.ym}">${m.label}</option>`).join('')}</select></div>
          ${msHtml('wh','WH')}${msHtml('reg','REGION')}${msHtml('ldr','LEADER')}
        </div>
        <div id="otSummary" class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-bold text-[#16345d] shrink-0"></div>
        <div class="relative flex-1 min-h-0 bg-white border border-[#7d93ae] overflow-hidden">
          <div class="w-full h-full overflow-auto">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead class="sticky top-0 z-10 font-extrabold">
                <tr>
                  <th rowspan="2" class="px-2 py-1 text-left">WH</th><th rowspan="2" class="px-2 py-1 text-left">REGION</th><th rowspan="2" class="px-2 py-1 text-left">LEADER</th><th rowspan="2" class="px-2 py-1 text-left">NIK / NAMA</th><th rowspan="2" class="px-2 py-1 text-center">POSISI</th>
                  <th colspan="10" id="otHdrMonth" class="px-2 py-1 text-center bg-sky-100">Jan-2027</th>
                </tr>
                <tr class="text-[9px]">
                  <th class="px-1.5 py-1">TSPM</th><th class="px-1.5 py-1">PARTNER</th><th class="px-1.5 py-1 bg-emerald-100">TOTAL FACTORY</th>
                  <th class="px-1.5 py-1">ESSE FAM</th><th class="px-1.5 py-1">JUARA FAM</th><th class="px-1.5 py-1">OTHER TSPM</th><th class="px-1.5 py-1">WIN FAM</th><th class="px-1.5 py-1">CLIMAX FAM</th><th class="px-1.5 py-1">OTHER PARTNER</th><th class="px-1.5 py-1 bg-emerald-100">TOTAL FAM</th>
                </tr>
              </thead>
              <tbody id="otBody" class="divide-y divide-slate-200 text-slate-700"></tbody>
              <tfoot id="otFoot"></tfoot>
            </table>
          </div>
        </div>
      </section>`);
    sec = $('tab-target-goal'); if (!sec) return null;
    $('otMonthSel').onchange = e => { curYm = e.target.value; renderTable(); }; $('otInqBtn').onclick = () => loadUsers(true); $('otExpBtn').onclick = exportExcel;
    ['wh','reg','ldr'].forEach(k => {
      $(`otMsBtn_${k}`).onclick = e => { e.stopPropagation(); const p = $(`otMsPanel_${k}`), open = p.classList.contains('hidden'); document.querySelectorAll('[id^="otMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); if (open) { p.classList.remove('hidden'); p.classList.add('flex'); renderMsList(k); setTimeout(() => $(`otMsSearch_${k}`)?.focus(), 30); } };
      $(`otMsSearch_${k}`).oninput = () => renderMsList(k);
    });
    sec.querySelectorAll('[data-ot-all]').forEach(b => b.onclick = () => { const k = b.dataset.otAll; fSel[k] = new Set(fOpts[k]); updateMsLabel(k); renderMsList(k); applyFilter(); });
    sec.querySelectorAll('[data-ot-clr]').forEach(b => b.onclick = () => { const k = b.dataset.otClr; fSel[k].clear(); updateMsLabel(k); renderMsList(k); applyFilter(); });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('[data-ot-ms]')) document.querySelectorAll('[id^="otMsPanel_"]').forEach(x => { x.classList.add('hidden'); x.classList.remove('flex'); }); });
    return sec;
  }

  function fillOptions() {
    fOpts.wh = [...new Set(users.map(u => normWh(u.wh)).filter(Boolean))].sort((a, b) => (whRank(a) - whRank(b)) || a.localeCompare(b));
    fOpts.reg = [...new Set(users.map(u => String(u.region || '').trim()).filter(Boolean))].sort();
    fOpts.ldr = [...new Set(users.map(u => String(u.leader || u.leader_name || '').trim()).filter(Boolean))].sort();
    ['wh','reg','ldr'].forEach(k => { updateMsLabel(k); renderMsList(k); });
  }
  async function loadUsers(showMsg = false) {
    $('otBody').innerHTML = `<tr><td colspan="15" class="p-4 text-center text-slate-500">Memuat org_users &amp; L3M dari Cloudflare...</td></tr>`; if ($('otFoot')) $('otFoot').innerHTML = '';
    try {
      const [d] = await Promise.all([fetch(`${API_BASE}/api/org-structure?_t=${Date.now()}`, { cache:'no-store' }).then(r => r.json()), loadL3mSummary()]);
      users = (d.users || []).filter(u => isSr(u) || isSubTotal(u) || isAreaMgr(u)).map(u => ({ ...u, _t:parseT(u.targets_2027) }));
      fillOptions(); applyFilter(); if (showMsg) window.showToast?.(`Target Goal dimuat (${users.length} baris • L3M: ${l3mLabel})`, 'success');
    } catch (e) { $('otBody').innerHTML = `<tr><td colspan="15" class="p-4 text-center text-rose-600 font-bold">Gagal memuat org_users: ${esc(e.message)}</td></tr>`; }
  }
  function applyFilter() {
    filtered = users.filter(u => (!fSel.wh.size || fSel.wh.has(normWh(u.wh))) && (!fSel.reg.size || fSel.reg.has(String(u.region || '').trim())) && (!fSel.ldr.size || fSel.ldr.has(String(u.leader || u.leader_name || '').trim())));
    renderTable();
  }

  function renderTable() {
    const mLbl = MONTHS.find(m => m.ym === curYm)?.label || curYm; if ($('otHdrMonth')) $('otHdrMonth').textContent = mLbl;
    const { byLeader, byWh, grand } = buildAggs(users.filter(isSr), curYm); let srCnt = 0, subCnt = 0;
    $('otBody').innerHTML = filtered.map(u => {
      const idx = users.indexOf(u), am = isAreaMgr(u), sub = isSubTotal(u), auto = am || sub, st = roleStyle(u), nm = uName(u) || u.region || '-';
      const obj = am ? grand : sub ? getLeaderScopeSum(u, byLeader) : getEffObj(u, curYm); if (auto) subCnt++; else srCnt++;
      const cell = k => {
        if (auto) return `<td class="px-1.5 py-0.5 text-right font-mono" style="border-right:1px solid ${st.brd};${st.numStyle}">${fmt(obj[k])}</td>`;
        const isM = hasManualVal(u, curYm, k);
        return `<td class="px-1 py-0.5" title="${isM ? 'Target manual tersimpan' : 'Default Last 3 Month (belum diedit)'}"><div class="flex items-center justify-end gap-1"><span class="font-mono" style="${isM ? 'color:#0f172a;font-weight:700;' : 'color:#94a3b8;'}">${fmt(obj[k])}</span><button type="button" data-ed-i="${idx}" data-ed-k="${k}" title="Edit ${KEY_LABEL[k]}" class="px-0.5 text-[9.5px] leading-none text-[#143568] hover:bg-sky-100 cursor-pointer">✎</button></div></td>`;
      };
      return `<tr style="${st.trStyle}"><td class="px-2 py-0.5">${esc(normWh(u.wh))}</td><td class="px-2 py-0.5">${esc(u.region || '-')}</td><td class="px-2 py-0.5">${esc(u.leader || u.leader_name || '-')}</td><td class="px-2 py-0.5"><span class="font-mono opacity-85">${esc(u.nik || '-')}</span> — ${esc(nm)}</td><td class="px-2 py-0.5 text-center">${st.badgeStyle ? `<span class="px-1.5 py-0.5 text-[8.5px] font-extrabold" style="${st.badgeStyle}">${st.label}</span>` : esc(st.label)}</td>${cell('TSPM')}${cell('PARTNER')}<td class="px-1.5 py-0.5 text-right font-mono font-extrabold" style="${st.totStyle}">${fmt(sumFac(obj))}</td>${cell('ESSE_FAM')}${cell('JUARA_FAM')}${cell('OTHER_TSPM')}${cell('WIN_FAM')}${cell('CLIMAX_FAM')}${cell('OTHER_PARTNER')}<td class="px-1.5 py-0.5 text-right font-mono font-extrabold" style="${st.totStyle}">${fmt(sumFam(obj))}</td></tr>`;
    }).join('') || `<tr><td colspan="15" class="p-4 text-center text-slate-400">Tidak ada user sesuai filter.</td></tr>`;
    $('otBody').querySelectorAll('button[data-ed-i]').forEach(btn => { btn.onclick = e => { e.stopPropagation(); openEditPop(btn, Number(btn.dataset.edI), btn.dataset.edK); }; });

    const whNames = Object.keys(byWh).sort((a, b) => (whRank(a) - whRank(b)) || a.localeCompare(b));
    const numRow = (o, cellBg, totBg, brd = '#334155', txt = '#fff', totTxt = '#fde68a') =>
      `<td class="px-1.5 py-0.5 text-right font-mono" style="border-right:1px solid ${brd};background:${cellBg};color:${txt};">${fmt(o.TSPM)}</td><td class="px-1.5 py-0.5 text-right font-mono" style="border-right:1px solid ${brd};background:${cellBg};color:${txt};">${fmt(o.PARTNER)}</td><td class="px-1.5 py-0.5 text-right font-mono font-extrabold" style="border-right:1px solid ${brd};background:${totBg};color:${totTxt};">${fmt(sumFac(o))}</td>${FAM_KEYS.map(k => `<td class="px-1.5 py-0.5 text-right font-mono" style="border-right:1px solid ${brd};background:${cellBg};color:${txt};">${fmt(o[k])}</td>`).join('')}<td class="px-1.5 py-0.5 text-right font-mono font-extrabold" style="background:${totBg};color:${totTxt};">${fmt(sumFam(o))}</td>`;
    $('otFoot').innerHTML = `<tr style="height:12px;background:#eef3f8;"><td colspan="15" style="padding:0;border:0;"></td></tr>
      <tr style="background:#dce6f2;color:#16345d;font-weight:800;font-size:10px;border-top:2px solid #081833;border-bottom:1px solid #7d93ae;"><td colspan="15" class="px-2 py-1">▸ SUMMARY BY WH &amp; CHANNEL (${esc(mLbl)})</td></tr>
      ${whNames.map(wh => `<tr style="background:#334155;color:#fff;border-bottom:1px solid #475569;"><td rowspan="3" colspan="4" class="px-2.5 py-1 font-extrabold align-middle text-[10.5px]" style="border-right:1px solid #081833;border-bottom:2px solid #081833;background:#0d274d;color:#fff;">${esc(wh)}</td><td class="px-2 py-0.5 text-center font-extrabold text-[9px]" style="border-right:1px solid #475569;background:#0284c7;color:#fff;">WS</td>${numRow(byWh[wh].WS,'#334155','#0369a1','#475569','#fff','#fff')}</tr>
        <tr style="background:#475569;color:#fff;border-bottom:1px solid #64748b;"><td class="px-2 py-0.5 text-center font-extrabold text-[9px]" style="border-right:1px solid #64748b;background:#b45309;color:#fff;">NON WS</td>${numRow(byWh[wh]['NON WS'],'#475569','#92400e','#64748b','#fff','#fff')}</tr>
        <tr style="background:#143568;color:#fff;font-weight:800;border-bottom:2px solid #081833;"><td class="px-2 py-0.5 text-center font-extrabold text-[9px]" style="border-right:1px solid #081833;background:#0d274d;color:#fde68a;">SUBTOTAL</td>${numRow(byWh[wh].total,'#143568','#0d274d','#081833','#fff','#fde68a')}</tr>`).join('')}
      <tr style="background:#15803d;color:#fff;font-weight:800;border-top:2px solid #052e16;"><td colspan="4" class="px-2.5 py-1" style="border-right:1px solid #14532d;background:#15803d;color:#fff;">★ TOTAL AMO BANJARMASIN</td><td class="px-2 py-1 text-center text-[9px]" style="border-right:1px solid #14532d;background:#14532d;color:#fef08a;">TOTAL AMO</td>${numRow(grand,'#15803d','#166534','#14532d','#fff','#fef08a')}</tr>`;
    $('otSummary').innerHTML = `<span>Menampilkan: ${filtered.length}/${users.length} baris (SR: ${srCnt} • Subtotal/AMO: ${subCnt}) | Periode: ${esc(mLbl)} | Default L3M: <span class="text-slate-600">${esc(l3mLabel)}</span></span><span class="px-2 py-0.5 text-white border border-emerald-900" style="background:#15803d;">TOTAL AMO Factory: ${fmt(sumFac(grand))} • FAM: ${fmt(sumFam(grand))}</span>`;
  }

  function exportExcel() {
    const mLbl = MONTHS.find(m => m.ym === curYm)?.label || curYm, { byLeader, byWh, grand } = buildAggs(users.filter(isSr), curYm);
    const hdr = ['WH','REGION','LEADER','NIK','NAMA','POSISI','TSPM','PARTNER','TOTAL_FACTORY','ESSE_FAM','JUARA_FAM','OTHER_TSPM','WIN_FAM','CLIMAX_FAM','OTHER_PARTNER','TOTAL_FAM'];
    const rowArr = (wh, reg, ldr, nik, nm, pos, o) => [wh, reg, ldr, nik, nm, pos, n(o.TSPM).toFixed(2), n(o.PARTNER).toFixed(2), sumFac(o).toFixed(2), n(o.ESSE_FAM).toFixed(2), n(o.JUARA_FAM).toFixed(2), n(o.OTHER_TSPM).toFixed(2), n(o.WIN_FAM).toFixed(2), n(o.CLIMAX_FAM).toFixed(2), n(o.OTHER_PARTNER).toFixed(2), sumFam(o).toFixed(2)].map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',');
    const lines = [hdr.join(',')];
    filtered.forEach(u => { const o = isAreaMgr(u) ? grand : isSubTotal(u) ? getLeaderScopeSum(u, byLeader) : getEffObj(u, curYm); lines.push(rowArr(normWh(u.wh), u.region||'', u.leader||u.leader_name||'', u.nik||'', uName(u)||u.region||'', isAreaMgr(u)?'TOTAL AMO':isSubTotal(u)?`SUB ${uPos(u)}`:uPos(u), o)); });
    lines.push(''); Object.keys(byWh).sort((a, b) => (whRank(a) - whRank(b)) || a.localeCompare(b)).forEach(wh => { lines.push(rowArr(wh, 'WS', '', '', `${wh} - WS`, 'WS', byWh[wh].WS), rowArr(wh, 'NON WS', '', '', `${wh} - NON WS`, 'NON WS', byWh[wh]['NON WS']), rowArr(wh, 'SUBTOTAL', '', '', `SUBTOTAL ${wh}`, 'SUBTOTAL', byWh[wh].total)); });
    lines.push(rowArr('AMO Banjarmasin', 'TOTAL AMO', '', '', 'TOTAL AMO BANJARMASIN', 'TOTAL AMO', grand));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' })); a.download = `Target_Goal_${mLbl}.csv`; a.click();
  }

  window.mountTargetGoalMntView = async function (seedUsers) {
    const sec = ensureSection(); if (!sec) return; window.hideAllWorkspaceSections?.(); sec.classList.remove('hidden'); sec.classList.add('flex');
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20103A] Field Operation > Target Goal MNT.');
    if (Array.isArray(seedUsers) && seedUsers.length) { if (!l3mLoaded) await loadL3mSummary(); users = seedUsers.filter(u => isSr(u) || isSubTotal(u) || isAreaMgr(u)).map(u => ({ ...u, _t:parseT(u.targets_2027) })); fillOptions(); applyFilter(); }
    else if (!users.length) await loadUsers(false); else renderTable();
  };
  window.openOrgTargetsModal = orgUsers => window.mountTargetGoalMntView(orgUsers);
})();