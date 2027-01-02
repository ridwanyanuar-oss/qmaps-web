(function () {
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    .map((m, i) => ({ ym: `2027-${String(i + 1).padStart(2, '0')}`, label: `${m}-2027` }));
  const FAC_KEYS = ['TSPM', 'PARTNER'];
  const FAM_KEYS = ['ESSE_FAM', 'JUARA_FAM', 'OTHER_TSPM', 'WIN_FAM', 'CLIMAX_FAM', 'OTHER_PARTNER'];
  const ALL_KEYS = [...FAC_KEYS, ...FAM_KEYS];

  const parseT = v => { try { return typeof v === 'string' ? JSON.parse(v || '{}') : (v || {}); } catch { return {}; } };
  const n = v => Number(v) || 0;
  const fmt = v => n(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });

  const sumFac = o => n(o?.TSPM) + n(o?.PARTNER);
  const sumFam = o => FAM_KEYS.reduce((a, k) => a + n(o?.[k]), 0);

  // Deteksi apakah user adalah Leader / Manager (auto-total dari bawahannya)
  const isLeaderRow = u => /LEADER|SPV|SUPERVISOR|MANAGER|ASM|RSM|CHIEF/i.test(String(u.position || u.role || ''));

  function buildLeaderTotals(users, ym) {
    const map = {}; // leaderKey -> { TSPM, PARTNER, ... }
    const add = (lk, src) => {
      if (!lk) return;
      map[lk] = map[lk] || {};
      ALL_KEYS.forEach(k => { map[lk][k] = n(map[lk][k]) + n(src?.[k]); });
    };
    users.forEach(u => {
      if (isLeaderRow(u)) return;
      const m = parseT(u.targets_2027)[ym] || {};
      add(String(u.leader || u.leader_name || u.leader_nik || '').trim().toUpperCase(), m);
    });
    return map;
  }

  window.openOrgTargetsModal = function (orgUsers = [], onSaved) {
    const users = orgUsers.map(u => ({ ...u, _t: parseT(u.targets_2027) }));
    let curYm = MONTHS[0].ym;
    document.getElementById('qmOrgTgtModal')?.remove();
    document.body.insertAdjacentHTML('beforeend', `
      <div id="qmOrgTgtModal" class="fixed inset-0 z-[9998] bg-slate-950/60 flex items-center justify-center p-3">
        <div class="w-full max-w-[1250px] max-h-[88vh] bg-white border border-[#7c98ba] rounded-xs shadow-2xl flex flex-col overflow-hidden text-[10.5px]">
          <div class="bg-[#1d4b8a] text-white px-3 py-2 flex items-center justify-between gap-2">
            <span class="font-extrabold">🎯 Target org_users (Jan-2027 s/d Dec-2027)</span>
            <div class="flex items-center gap-2">
              <select id="otMonthSel" class="px-2 py-0.5 rounded-xs text-slate-900 font-bold bg-[#FFF9DB]">
                ${MONTHS.map(m => `<option value="${m.ym}">${m.label}</option>`).join('')}
              </select>
              <button type="button" id="otSaveBtn" class="px-3 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xs cursor-pointer">💾 Simpan ke D1</button>
              <button type="button" id="otCloseBtn" class="px-2 py-0.5 bg-white/15 hover:bg-rose-500 rounded-xs font-bold cursor-pointer">✕</button>
            </div>
          </div>
          <div class="flex-1 overflow-auto p-2 bg-[#f8fafc]">
            <table class="w-full border-collapse text-[10px] whitespace-nowrap">
              <thead class="sticky top-0 z-10 bg-[#dce6f2] text-[#16345d] font-extrabold">
                <tr>
                  <th rowspan="2" class="px-2 py-1 border border-[#a5b7cd] text-left">WH / REGION</th>
                  <th rowspan="2" class="px-2 py-1 border border-[#a5b7cd] text-left">NIK / NAMA</th>
                  <th rowspan="2" class="px-2 py-1 border border-[#a5b7cd] text-center">POSISI</th>
                  <th colspan="10" id="otHdrMonth" class="px-2 py-1 border border-[#a5b7cd] text-center bg-[#cfe0f5]">Jan-2027</th>
                </tr>
                <tr class="text-[9px] bg-[#e8eff7]">
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">TSPM</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">PARTNER</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd] bg-[#dcfce7] text-emerald-900">TOTAL FACTORY</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">ESSE FAM</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">JUARA FAM</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">OTHER TSPM</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">WIN FAM</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">CLIMAX FAM</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd]">OTHER PARTNER</th>
                  <th class="px-1.5 py-1 border border-[#a5b7cd] bg-[#dcfce7] text-emerald-900">TOTAL FAM</th>
                </tr>
              </thead>
              <tbody id="otBody"></tbody>
            </table>
          </div>
        </div>
      </div>`);

    const render = () => {
      document.getElementById('otHdrMonth').textContent = MONTHS.find(m => m.ym === curYm)?.label || curYm;
      const leaderMap = buildLeaderTotals(users.map(u => ({ ...u, targets_2027: u._t })), curYm);
      document.getElementById('otBody').innerHTML = users.map((u, idx) => {
        const isL = isLeaderRow(u);
        const keyU = String(u.name || u.sr_name || u.nik || '').trim().toUpperCase();
        const obj = isL ? (leaderMap[keyU] || {}) : (u._t[curYm] || {});
        const cell = k => isL
          ? `<td class="px-1.5 py-0.5 border border-[#cbd5e1] text-right font-bold bg-amber-50/70">${fmt(obj[k])}</td>`
          : `<td class="p-0 border border-[#cbd5e1]"><input type="number" step="0.01" data-i="${idx}" data-k="${k}" value="${n(obj[k]) || ''}" placeholder="0" class="w-16 px-1 py-0.5 text-right outline-none focus:bg-[#FFF9DB]"></td>`;
        return `<tr class="${isL ? 'bg-[#fef9c3]/45 font-bold' : 'bg-white hover:bg-[#f4f8fc]'}">
          <td class="px-2 py-0.5 border border-[#cbd5e1]">${u.wh || '-'} / ${u.region || '-'}</td>
          <td class="px-2 py-0.5 border border-[#cbd5e1]">${u.nik || '-'} — ${u.name || u.sr_name || '-'}</td>
          <td class="px-2 py-0.5 border border-[#cbd5e1] text-center">${isL ? 'LEADER (AUTO)' : (u.position || 'SR')}</td>
          ${cell('TSPM')}${cell('PARTNER')}
          <td class="px-1.5 py-0.5 border border-[#a5b7cd] text-right font-extrabold bg-[#dcfce7] text-emerald-900">${fmt(sumFac(obj))}</td>
          ${cell('ESSE_FAM')}${cell('JUARA_FAM')}${cell('OTHER_TSPM')}${cell('WIN_FAM')}${cell('CLIMAX_FAM')}${cell('OTHER_PARTNER')}
          <td class="px-1.5 py-0.5 border border-[#a5b7cd] text-right font-extrabold bg-[#dcfce7] text-emerald-900">${fmt(sumFam(obj))}</td>
        </tr>`;
      }).join('');

      document.querySelectorAll('#otBody input[data-i]').forEach(inp => inp.onchange = () => {
        const u = users[Number(inp.dataset.i)];
        u._t[curYm] = u._t[curYm] || {};
        u._t[curYm][inp.dataset.k] = n(inp.value);
        render();
      });
    };

    document.getElementById('otMonthSel').onchange = e => { curYm = e.target.value; render(); };
    document.getElementById('otCloseBtn').onclick = () => document.getElementById('qmOrgTgtModal').remove();
    document.getElementById('otSaveBtn').onclick = async () => {
      const payload = users.filter(u => !isLeaderRow(u)).map(u => ({ nik: u.nik, targets_2027: u._t }));
      const r = await fetch('/api/org_users/targets', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ items: payload }) });
      if (r.ok) { window.showToast?.('Target 2027 tersimpan ke Cloudflare D1!', 'success'); onSaved?.(users); }
      else window.showToast?.('Gagal menyimpan target ke D1', 'error');
    };
    render();
  };
})();