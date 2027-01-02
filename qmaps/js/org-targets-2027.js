// =========================================================================
// QMAPS MODULE: TARGET GOAL MNT. (ORG_USERS TARGETS 2027 - INLINE PAGE)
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
  const isLeaderRow = u => /LEADER|SPV|SUPERVISOR|MANAGER|ASM|RSM|CHIEF/i.test(String(u.position || u.role || ''));

  let users = [], filtered = [], curYm = MONTHS[0].ym;

  function buildLeaderTotals(list, ym) {
    const map = {};
    list.forEach(u => {
      if (isLeaderRow(u)) return;
      const m = u._t?.[ym] || {}, lk = String(u.leader || u.leader_name || u.leader_nik || '').trim().toUpperCase();
      if (!lk) return;
      map[lk] = map[lk] || {};
      ALL_KEYS.forEach(k => { map[lk][k] = n(map[lk][k]) + n(m[k]); });
    });
    return map;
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
        <div class="bg-[#f4f7fb] border border-[#a5b7cd] rounded-xs p-2 grid grid-cols-2 md:grid-cols-6 gap-2 shrink-0">
          <div><label class="block text-[9px] font-bold text-[#1c3557]">BULAN</label><select id="otMonthSel" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-[#9eb1c8] rounded-xs font-bold">${MONTHS.map(m => `<option value="${m.ym}">${m.label}</option>`).join('')}</select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">WH</label><select id="otWh" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">REGION</label><select id="otReg" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">LEADER</label><select id="otLdr" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">POSISI</label><select id="otPos" class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"><option value="ALL">ALL</option><option value="SR">SALESMAN / SR</option><option value="LEADER">LEADER (AUTO)</option></select></div>
          <div><label class="block text-[9px] font-bold text-[#1c3557]">CARI USER</label><input id="otQ" type="text" placeholder="NIK / Nama..." class="w-full px-1.5 py-0.5 bg-white border border-[#9eb1c8] rounded-xs"></div>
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
            </table>
          </div>
        </div>
      </section>`);

    $('otMonthSel').onchange = e => { curYm = e.target.value; renderTable(); };
    $('otInqBtn').onclick = () => loadUsers(true);
    $('otSaveBtn').onclick = saveTargets;
    $('otExpBtn').onclick = exportCsv;
    ['otWh','otReg','otLdr','otPos'].forEach(id => $(id).onchange = applyFilter);
    let qt; $('otQ').oninput = () => { clearTimeout(qt); qt = setTimeout(applyFilter, 120); };
    return $('tab-target-goal');
  }

  function fillOptions() {
    const fill = (id, vals) => {
      const el = $(id), prev = el?.value || 'ALL';
      if (!el) return;
      el.innerHTML = `<option value="ALL">ALL</option>` + [...new Set(vals.filter(Boolean))].sort().map(v => `<option value="${esc(v)}" ${v === prev ? 'selected' : ''}>${esc(v)}</option>`).join('');
    };
    fill('otWh', users.map(u => String(u.wh || '').trim()));
    fill('otReg', users.map(u => String(u.region || '').trim()));
    fill('otLdr', users.map(u => String(u.leader || u.leader_name || '').trim()));
  }

  async function loadUsers(showMsg = false) {
    $('otBody').innerHTML = `<tr><td colspan="15" class="p-4 text-center text-slate-500">Memuat data org_users dari Cloudflare D1...</td></tr>`;
    try {
      const d = await fetch(`${API_BASE}/api/org-structure?_t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json());
      users = (d.users || []).map(u => ({ ...u, _t: parseT(u.targets_2027) }));
      fillOptions(); applyFilter();
      if (showMsg) window.showToast?.(`Target Goal dimuat (${users.length} user)`, 'success');
    } catch (e) {
      $('otBody').innerHTML = `<tr><td colspan="15" class="p-4 text-center text-rose-600 font-bold">Gagal memuat org_users: ${esc(e.message)}</td></tr>`;
    }
  }

  function applyFilter() {
    const wh = $('otWh')?.value || 'ALL', reg = $('otReg')?.value || 'ALL', ldr = $('otLdr')?.value || 'ALL', pos = $('otPos')?.value || 'ALL', q = ($('otQ')?.value || '').trim().toLowerCase();
    filtered = users.filter(u => {
      const isL = isLeaderRow(u), uNm = String(u.name || u.sr_name || ''), uNik = String(u.nik || ''), uLdr = String(u.leader || u.leader_name || '');
      return (wh === 'ALL' || String(u.wh || '').trim() === wh)
        && (reg === 'ALL' || String(u.region || '').trim() === reg)
        && (ldr === 'ALL' || uLdr.trim() === ldr)
        && (pos === 'ALL' || (pos === 'LEADER' ? isL : !isL))
        && (!q || uNik.toLowerCase().includes(q) || uNm.toLowerCase().includes(q) || uLdr.toLowerCase().includes(q));
    });
    renderTable();
  }

  function renderTable() {
    const mLbl = MONTHS.find(m => m.ym === curYm)?.label || curYm;
    if ($('otHdrMonth')) $('otHdrMonth').textContent = mLbl;
    const leaderMap = buildLeaderTotals(users, curYm);
    let totFac = 0, totFam = 0, srCnt = 0, ldrCnt = 0;

    const html = filtered.map(u => {
      const idx = users.indexOf(u), isL = isLeaderRow(u);
      const uNm = u.name || u.sr_name || '-', keyU = String(uNm || u.nik || '').trim().toUpperCase();
      const obj = isL ? (leaderMap[keyU] || {}) : (u._t[curYm] || {});
      const sf = sumFac(obj), sm = sumFam(obj);
      if (isL) ldrCnt++; else { srCnt++; totFac += sf; totFam += sm; }
      const cell = k => isL
        ? `<td class="px-1.5 py-0.5 border-r border-[#cbd5e1] text-right font-bold bg-amber-50/70">${fmt(obj[k])}</td>`
        : `<td class="p-0 border-r border-[#cbd5e1]"><input type="number" step="0.01" data-i="${idx}" data-k="${k}" value="${n(obj[k]) || ''}" placeholder="0" class="w-16 px-1 py-0.5 text-right bg-transparent outline-none focus:bg-[#FFF9DB]"></td>`;
      return `<tr class="${isL ? 'bg-[#fef9c3]/45 font-bold' : 'bg-white hover:bg-[#f4f8fc]'}">
        <td class="px-2 py-0.5 border-r border-[#cbd5e1]">${esc(u.wh || '-')}</td>
        <td class="px-2 py-0.5 border-r border-[#cbd5e1]">${esc(u.region || '-')}</td>
        <td class="px-2 py-0.5 border-r border-[#cbd5e1]">${esc(u.leader || u.leader_name || '-')}</td>
        <td class="px-2 py-0.5 border-r border-[#cbd5e1]"><span class="font-mono text-slate-500">${esc(u.nik || '-')}</span> — ${esc(uNm)}</td>
        <td class="px-2 py-0.5 border-r border-[#cbd5e1] text-center">${isL ? '<span class="px-1.5 py-0.5 rounded-xs bg-amber-100 text-amber-800 text-[8.5px] font-extrabold">LEADER</span>' : esc(u.position || 'SR')}</td>
        ${cell('TSPM')}${cell('PARTNER')}
        <td class="px-1.5 py-0.5 border-r border-[#a5b7cd] text-right font-extrabold bg-[#dcfce7] text-emerald-900">${fmt(sf)}</td>
        ${cell('ESSE_FAM')}${cell('JUARA_FAM')}${cell('OTHER_TSPM')}${cell('WIN_FAM')}${cell('CLIMAX_FAM')}${cell('OTHER_PARTNER')}
        <td class="px-1.5 py-0.5 text-right font-extrabold bg-[#dcfce7] text-emerald-900">${fmt(sm)}</td>
      </tr>`;
    }).join('');

    $('otBody').innerHTML = html || `<tr><td colspan="15" class="p-4 text-center text-slate-400">Tidak ada user sesuai filter.</td></tr>`;
    $('otBody').querySelectorAll('input[data-i]').forEach(inp => inp.onchange = () => {
      const u = users[Number(inp.dataset.i)];
      u._t[curYm] = u._t[curYm] || {};
      u._t[curYm][inp.dataset.k] = n(inp.value);
      renderTable();
    });
    $('otSummary').innerHTML = `<span>Menampilkan: ${filtered.length}/${users.length} user (SR: ${srCnt} • Leader: ${ldrCnt}) | Periode: ${esc(mLbl)}</span><span class="px-2 py-0.5 rounded-xs bg-[#1d4b8a] text-white">Total SR Factory: ${fmt(totFac)} • Total SR FAM: ${fmt(totFam)}</span>`;
  }

  async function saveTargets() {
    const btn = $('otSaveBtn'); if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
    try {
      const payload = users.filter(u => !isLeaderRow(u)).map(u => ({ nik: u.nik, targets_2027: u._t }));
      const r = await fetch(`${API_BASE}/api/org_users/targets`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ items: payload }) });
      if (r.ok) window.showToast?.('Target 2027 tersimpan ke Cloudflare D1!', 'success');
      else window.showToast?.('Gagal menyimpan target ke D1', 'error');
    } catch (e) { window.showToast?.('Error simpan: ' + e.message, 'error'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan ke D1'; } }
  }

  function exportCsv() {
    const mLbl = MONTHS.find(m => m.ym === curYm)?.label || curYm;
    const leaderMap = buildLeaderTotals(users, curYm);
    const hdr = ['WH','REGION','LEADER','NIK','NAMA','POSISI','TSPM','PARTNER','TOTAL_FACTORY','ESSE_FAM','JUARA_FAM','OTHER_TSPM','WIN_FAM','CLIMAX_FAM','OTHER_PARTNER','TOTAL_FAM'];
    const lines = [hdr.join(',')];
    filtered.forEach(u => {
      const isL = isLeaderRow(u), uNm = u.name || u.sr_name || '-', keyU = String(uNm || u.nik || '').trim().toUpperCase();
      const o = isL ? (leaderMap[keyU] || {}) : (u._t[curYm] || {});
      lines.push([u.wh||'',u.region||'',u.leader||u.leader_name||'',u.nik||'',uNm,isL?'LEADER':(u.position||'SR'),n(o.TSPM),n(o.PARTNER),sumFac(o),n(o.ESSE_FAM),n(o.JUARA_FAM),n(o.OTHER_TSPM),n(o.WIN_FAM),n(o.CLIMAX_FAM),n(o.OTHER_PARTNER),sumFam(o)].map(v => `"${String(v).replace(/"/g,'""')}"`).join(','));
    });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type:'text/csv;charset=utf-8;' }));
    a.download = `Target_Goal_${mLbl}.csv`; a.click();
  }

  window.mountTargetGoalMntView = async function (seedUsers) {
    const sec = ensureSection(); if (!sec) return;
    window.hideAllWorkspaceSections?.();
    sec.classList.remove('hidden'); sec.classList.add('flex');
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20103A] Field Operation > Target Goal MNT.');
    if (Array.isArray(seedUsers) && seedUsers.length) { users = seedUsers.map(u => ({ ...u, _t: parseT(u.targets_2027) })); fillOptions(); applyFilter(); }
    else if (!users.length) await loadUsers(false);
    else renderTable();
  };
  window.openOrgTargetsModal = orgUsers => window.mountTargetGoalMntView(orgUsers);
})();