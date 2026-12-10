(function() {
  if (window.__QMAPS_ORG_SYSTEM_LOADED__) return;
  window.__QMAPS_ORG_SYSTEM_LOADED__ = true;

  let orgTblRaw = [];
  let orgTblFiltered = [];
  const PERM_STORAGE_KEY = 'qmaps_user_permissions_v1';

  const ORG_TBL_COLS = [
    { label: 'Amo', keys: ['amo'] },
    { label: 'Wh', keys: ['wh'] },
    { label: 'Chanel', keys: ['chanel', 'channel'] },
    { label: 'Nik Leader', keys: ['nik_leader', 'nikLeader'] },
    { label: 'Region', keys: ['region'] },
    { label: 'Nik Sr', keys: ['nik'] },
    { label: 'Name Sr', keys: ['name_sr', 'name'] },
    { label: 'Position', keys: ['position'] },
    { label: 'Nik Driver', keys: ['nik_driver', 'nikDriver'] },
    { label: 'Driver', keys: ['driver'] },
    { label: 'In-Out', keys: ['in_out', 'inOut'] },
    { label: 'Unit', keys: ['unit'] },
    { label: 'Sr Whatsapp', keys: ['sr_whatsapp', 'whatsapp'] },
    { label: 'Login Date', keys: ['login_date', 'loginDate'] },
    { label: 'Device Registration', keys: ['device_registration', 'deviceRegistration'] },
    { label: 'Login Location', keys: ['login_location', 'loginLocation'] },
    { label: 'Profile', keys: ['profile_url', 'profileUrl'] }
  ];

  const ACCESS_COLS = [
    { label: 'Scope Data', width: 105 },
    { label: 'Live Map', width: 72 },
    { label: 'Cust Inquiry', width: 82 },
    { label: 'Program View', width: 88 },
    { label: 'Live CCTV', width: 75 },
    { label: 'System Mgr', width: 80 },
    { label: 'Account Status', width: 108 }
  ];

  // Suntikkan HTML Modal Edit/Tambah User secara otomatis saat modul dimuat
  function ensureOrgEditModalInjected() {
    if (document.getElementById('orgEditModal')) return;
    const modalHtml = `
      <div id="orgEditModal" class="hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
        <div class="bg-white border border-slate-400 rounded-xs shadow-xl w-full max-w-2xl overflow-hidden text-[11px]">
          <div class="bg-[#2B547E] text-white px-3.5 py-2 font-bold flex items-center justify-between">
            <span id="orgEditModalTitle">✏️ Edit Data Organization Structure (D1 &amp; Sheet Lvl)</span>
            <button type="button" onclick="closeOrgEditModal()" class="text-white/80 hover:text-white font-bold cursor-pointer">✕</button>
          </div>
          <form id="orgEditForm" onsubmit="saveOrgRowEdit(event)" class="p-3.5 space-y-2.5 max-h-[78vh] overflow-y-auto bg-[#F8FAFC]">
            <input type="hidden" id="editOrgOriginalNik" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label class="block font-bold text-slate-600 mb-0.5">NIK SR (Key)</label><input type="text" id="editOrgNik" required class="w-full px-2 py-1 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Name Sr</label><input type="text" id="editOrgNameSr" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Amo</label><input type="text" id="editOrgAmo" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Wh</label><input type="text" id="editOrgWh" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Channel</label><select id="editOrgChanel" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="WS">WS</option><option value="RT">RT</option><option value="MO">MO</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Position</label><input type="text" id="editOrgPosition" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Region</label><input type="text" id="editOrgRegion" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Unit</label><select id="editOrgUnit" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="VAN">VAN</option><option value="MOTOR">MOTOR</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Nik Leader</label><input type="text" id="editOrgNikLeader" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Leader</label><input type="text" id="editOrgLeader" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Nik Driver</label><input type="text" id="editOrgNikDriver" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Driver</label><input type="text" id="editOrgDriver" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">In-Out</label><select id="editOrgInOut" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800"><option value="">-</option><option value="INNER">INNER</option><option value="OUTER">OUTER</option></select></div>
              <div><label class="block font-bold text-slate-600 mb-0.5">Sr Whatsapp</label><input type="text" id="editOrgWhatsapp" class="w-full px-2 py-1 bg-white border border-slate-300 rounded-xs text-slate-800" /></div>
            </div>
            <div class="pt-2 border-t border-slate-300 flex justify-end gap-2">
              <button type="button" onclick="closeOrgEditModal()" class="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-xs cursor-pointer">Batal</button>
              <button type="submit" id="saveOrgEditBtn" class="px-4 py-1.5 bg-[#2B547E] hover:bg-[#1E3A5F] text-white font-bold rounded-xs cursor-pointer shadow-xs">💾 Simpan</button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  function loadSavedPerms() {
    try { return JSON.parse(localStorage.getItem(PERM_STORAGE_KEY) || '{}'); } catch (_) { return {}; }
  }

  function getDefaultPermsForPos(pos) {
    const p = String(pos || '').toUpperCase().trim();
    const isTop = ['AREA MANAGER', 'CHIEF ADMIN', 'FMS'].includes(p);
    const isLeader = isTop || p === 'HOD' || p.startsWith('SPV');
    return {
      scope: isTop ? 'ALL REGION' : (p === 'HOD' ? 'WH SCOPE' : (isLeader ? 'TEAM REG' : 'OWN REG')),
      map: true, cust: true, prog: true,
      cctv: isLeader, sysMgr: isTop, status: 'ACTIVE'
    };
  }

  function readColVal(row, keys) {
    if (!row || typeof row !== 'object') return '';
    for (const k of keys) {
      const val = row[k];
      if (val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== '-') {
        return String(val).trim();
      }
    }
    return '';
  }

  function isSrRow(row) {
    const pos = readColVal(row, ['position']).toUpperCase();
    return pos === 'SR' || pos.startsWith('SR-') || pos.startsWith('SR ');
  }

  function fillOrgFilterSelect(selectId, values) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const prev = sel.value || 'ALL';
    sel.innerHTML = '<option value="ALL">ALL</option>';
    [...new Set(values.map(v => String(v || '').trim()).filter(v => v && v !== '-' && v !== '0'))]
      .sort((a, b) => a.localeCompare(b))
      .forEach(v => {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = v;
        sel.appendChild(opt);
      });
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }

  window.toggleOrgAccessPerm = function(nik, field, val) {
    const item = orgTblRaw.find(u => readColVal(u, ['nik']) === String(nik));
    if (!item || !item._perms) return;
    item._perms[field] = val;
    if (field === 'status') window.filterOrgTableRows();
    if (field === 'scope' && typeof renderSrPointsOnMap === 'function') renderSrPointsOnMap();
  };

  window.saveOrgAccessPermissions = async function() {
    const map = {};
    orgTblRaw.forEach(u => {
      const nik = readColVal(u, ['nik']);
      if (nik && u._perms) map[nik] = u._perms;
    });
    try { localStorage.setItem(PERM_STORAGE_KEY, JSON.stringify(map)); } catch (_) {}

    if (typeof window.applyCurrentUserAccessControls === 'function') {
      window.applyCurrentUserAccessControls();
    }

    try {
      const resp = await fetch('https://ktng.asia/api/org-structure/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: map })
      });
      const json = await resp.json();
      if (json && json.success) {
        if (typeof showToast === 'function') showToast('Hak akses & status akun tersimpan ke server D1!', 'success');
        return;
      }
    } catch (_) {}

    if (typeof showToast === 'function') {
      showToast('Hak akses disimpan ke penyimpanan lokal.', 'warning');
    }
  };

  window.closeOrgChartModule = function() {
    const sec = document.getElementById('tab-org-chart');
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); }
  };

  window.openOrgChartModule = function() {
    window.closeOrgTableModule();
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const sec = document.getElementById('tab-org-chart');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SYSMA001M1] System Manager > Organization Structure & Reporting Line.';

    if (typeof loadAndRenderOrgChart === 'function') loadAndRenderOrgChart();
    if (typeof fitOrgChartToFrame === 'function') setTimeout(fitOrgChartToFrame, 80);
  };

  window.closeOrgTableModule = function() {
    const sec = document.getElementById('tab-org-table');
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex'); }
  };

  window.openUserManagementModule = function() {
    ensureOrgEditModalInjected();
    window.closeOrgChartModule();
    ['tab-mymenu-viewer', 'tab-database', 'tab-salesdetail'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const sec = document.getElementById('tab-org-table');
    if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SYSMA002M1] System Manager > User Management & Access Control.';

    window.runOrgTableInquiry(false);
  };

  window.runOrgTableInquiry = async function(notify = true) {
    const tbody = document.getElementById('orgTblBody');
    const btn = document.getElementById('orgTblInquiryBtn');
    const totalColsCount = ORG_TBL_COLS.length + ACCESS_COLS.length + 1;
    if (btn) btn.disabled = true;

    if (tbody && orgTblRaw.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-10 text-center text-blue-600 font-bold">Memuat data cepat dari Cloudflare D1...</td></tr>`;
    }

    try {
      const resp = await fetch(`https://ktng.asia/api/org-structure?_t=${Date.now()}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const json = await resp.json();
      const d1Rows = Array.isArray(json.users) ? json.users : [];
      const savedPerms = loadSavedPerms();

      orgTblRaw = d1Rows.map(row => {
        const item = { ...row };
        if (!readColVal(item, ['chanel', 'channel'])) {
          const pos = readColVal(item, ['position']).toUpperCase();
          if (pos.includes('-')) item.chanel = pos.split('-')[1] || '';
        }
        const nik = readColVal(item, ['nik']);
        const def = getDefaultPermsForPos(readColVal(item, ['position']));
        item._perms = savedPerms[nik] ? { ...def, ...savedPerms[nik] } : def;
        return item;
      });

      const accessWidth = ACCESS_COLS.reduce((sum, c) => sum + c.width, 0);
      const tbl = document.getElementById('orgTblGrid');
      if (tbl) tbl.style.width = `${40 + (ORG_TBL_COLS.length * 125) + accessWidth}px`;

      const thead = document.getElementById('orgTblHead');
      if (thead) {
        thead.innerHTML = `
          <tr>
            <th style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-300 px-2 py-1.5 text-center sticky left-0 z-20 bg-[#CBD5E1]">No</th>
            ${ORG_TBL_COLS.map(c => `<th style="width:125px;min-width:125px;max-width:125px;" class="border-r border-slate-300 px-2.5 py-1.5 text-center truncate" title="${c.label}">${c.label}</th>`).join('')}
            ${ACCESS_COLS.map(c => `<th style="width:${c.width}px;min-width:${c.width}px;max-width:${c.width}px;" class="border-r border-slate-300 px-2 py-1.5 text-center bg-[#C7D8EA] truncate" title="${c.label}">${c.label}</th>`).join('')}
          </tr>
        `;
      }

      fillOrgFilterSelect('orgTblFilterAmo', orgTblRaw.map(u => readColVal(u, ['amo'])));
      fillOrgFilterSelect('orgTblFilterWh', orgTblRaw.map(u => readColVal(u, ['wh'])));

      const chSelect = document.getElementById('orgTblFilterChanel');
      if (chSelect) {
        const prevCh = chSelect.value || 'ALL';
        chSelect.innerHTML = `<option value="ALL">ALL</option><option value="WS">WS</option><option value="RT">RT</option><option value="MO">MO</option>`;
        if (['ALL', 'WS', 'RT', 'MO'].includes(prevCh)) chSelect.value = prevCh;
      }

      const srRows = orgTblRaw.filter(isSrRow);
      fillOrgFilterSelect('orgTblFilterRegion', srRows.map(u => readColVal(u, ['region'])));
      fillOrgFilterSelect('orgTblFilterLeader', orgTblRaw.map(u => readColVal(u, ['leader'])));
      fillOrgFilterSelect('orgTblFilterName', srRows.map(u => readColVal(u, ['name_sr', 'name'])));
      fillOrgFilterSelect('orgTblFilterInOut', orgTblRaw.map(u => readColVal(u, ['in_out', 'inOut'])));
      fillOrgFilterSelect('orgTblFilterUnit', ['VAN', 'MOTOR']);

      window.filterOrgTableRows();
      if (notify && typeof showToast === 'function') {
        showToast(`Data D1 diperbarui (${orgTblFiltered.length} baris).`, 'success');
      }
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-8 text-center text-rose-600 font-semibold">Gagal mengambil data D1: ${err.message}</td></tr>`;
      }
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  function getOrgTableSortRank(row) {
    const pos = readColVal(row, ['position']).toUpperCase().replace(/\s+/g, ' ').trim();
    const wh  = readColVal(row, ['wh']).toUpperCase().replace(/\s+/g, ' ').trim();
    const amo = readColVal(row, ['amo']).toUpperCase().replace(/\s+/g, ' ').trim();

    if (pos === 'SR' || pos.startsWith('SR-') || pos.startsWith('SR ')) {
      let whRank = 9;
      if (wh.includes('BANJARMASIN')) whRank = 1;
      else if (wh.includes('BATULICIN')) whRank = 2;
      else if (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI')) whRank = 3;

      let posRank = 9;
      if (pos === 'SR-WS') posRank = 1;
      else if (pos === 'SR-RT') posRank = 2;
      else if (pos === 'SR-MO') posRank = 3;
      return (whRank * 10) + posRank;
    }

    if (pos === 'SPV-WS' && wh.includes('BANJARMASIN')) return 101;
    if (pos === 'SPV-RT' && wh.includes('BANJARMASIN')) return 102;
    if (pos === 'HOD' && wh.includes('BATULICIN')) return 103;
    if (pos === 'HOD' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 104;
    if (pos === 'SPV-RT' && (wh.includes('HULU SUNGAI') || wh.includes('HULUSUNGAI'))) return 105;
    if (pos === 'AREA MANAGER' && amo.includes('BANJARMASIN')) return 106;
    if (pos === 'CHIEF ADMIN') return 107;
    if (pos === 'FMS') return 108;
    if (pos.startsWith('SPV')) return 109;
    if (pos === 'HOD') return 110;
    if (pos === 'AREA MANAGER') return 111;
    return 199;
  }

  window.filterOrgTableRows = function() {
    const fAmo = (document.getElementById('orgTblFilterAmo')?.value || 'ALL').toUpperCase();
    const fWh = (document.getElementById('orgTblFilterWh')?.value || 'ALL').toUpperCase();
    const fCh = (document.getElementById('orgTblFilterChanel')?.value || 'ALL').toUpperCase();
    const fReg = (document.getElementById('orgTblFilterRegion')?.value || 'ALL').toUpperCase();
    const fLeader = (document.getElementById('orgTblFilterLeader')?.value || 'ALL').toUpperCase();
    const fName = (document.getElementById('orgTblFilterName')?.value || 'ALL').toUpperCase();
    const fInOut = (document.getElementById('orgTblFilterInOut')?.value || 'ALL').toUpperCase();
    const fUnit = (document.getElementById('orgTblFilterUnit')?.value || 'ALL').toUpperCase();

    orgTblFiltered = orgTblRaw
      .filter(u => {
        if (fAmo !== 'ALL' && readColVal(u, ['amo']).toUpperCase() !== fAmo) return false;
        if (fWh !== 'ALL' && readColVal(u, ['wh']).toUpperCase() !== fWh) return false;
        if (fCh !== 'ALL' && readColVal(u, ['chanel', 'channel']).toUpperCase() !== fCh) return false;
        if (fReg !== 'ALL' && (!isSrRow(u) || readColVal(u, ['region']).toUpperCase() !== fReg)) return false;
        if (fLeader !== 'ALL' && readColVal(u, ['leader']).toUpperCase() !== fLeader) return false;
        if (fName !== 'ALL' && (!isSrRow(u) || readColVal(u, ['name_sr', 'name']).toUpperCase() !== fName)) return false;
        if (fInOut !== 'ALL' && readColVal(u, ['in_out', 'inOut']).toUpperCase() !== fInOut) return false;
        if (fUnit !== 'ALL' && readColVal(u, ['unit']).toUpperCase() !== fUnit) return false;
        return true;
      })
      .sort((a, b) => {
        const rankDiff = getOrgTableSortRank(a) - getOrgTableSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        const regDiff = readColVal(a, ['region']).toUpperCase().localeCompare(readColVal(b, ['region']).toUpperCase());
        if (regDiff !== 0) return regDiff;
        return readColVal(a, ['name_sr', 'name']).toUpperCase().localeCompare(readColVal(b, ['name_sr', 'name']).toUpperCase());
      });

    const lbl = document.getElementById('orgTblShowingLabel');
    if (lbl) lbl.textContent = `(${orgTblFiltered.length} / ${orgTblRaw.length} rows loaded)`;

    const tbody = document.getElementById('orgTblBody');
    if (!tbody) return;
    const totalColsCount = ORG_TBL_COLS.length + ACCESS_COLS.length + 1;

    if (orgTblFiltered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${totalColsCount}" class="py-8 text-center text-slate-400">Tidak ada data struktur organisasi yang cocok dengan filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = orgTblFiltered.map((row, idx) => {
      const cells = ORG_TBL_COLS.map((col, cIdx) => {
        const val = readColVal(row, col.keys);
        const bgClass = cIdx < 3 ? 'bg-[#E6F4EA] font-semibold text-slate-800' : '';
        const isLink = col.label === 'Profile' && /^https?:\/\//i.test(val);
        const content = isLink ? `<a href="${val}" target="_blank" class="text-blue-600 underline font-semibold">Lihat Foto</a>` : (val || '-');
        return `<td style="width:125px;min-width:125px;max-width:125px;" class="border-r border-slate-200 px-2.5 py-1 truncate ${bgClass}" title="${val || '-'}">${content}</td>`;
      }).join('');

      const nikKey = readColVal(row, ['nik']).replace(/'/g, "\\'");
      const p = row._perms || getDefaultPermsForPos(readColVal(row, ['position']));
      const isAct = p.status === 'ACTIVE';
      const curScope = String(p.scope || getDefaultPermsForPos(readColVal(row, ['position'])).scope).toUpperCase();
      const scopeDataOptions = ['ALL REGION', 'AMO SCOPE', 'WH SCOPE', 'TEAM REG', 'OWN REG'];

      const accessCells = `
        <td style="width:105px;min-width:105px;max-width:105px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-1.5 py-1 text-center">
          <select onchange="toggleOrgAccessPerm('${nikKey}','scope',this.value)" class="w-full px-1 py-0.5 rounded-xs bg-sky-50 border border-sky-300 text-sky-800 text-[9.5px] font-bold cursor-pointer">
            ${scopeDataOptions.map(opt => `<option value="${opt}" ${curScope === opt ? 'selected' : ''}>${opt}</option>`).join('')}
          </select>
        </td>
        <td style="width:72px;min-width:72px;max-width:72px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.map ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','map',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:82px;min-width:82px;max-width:82px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.cust ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','cust',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:88px;min-width:88px;max-width:88px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.prog ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','prog',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:75px;min-width:75px;max-width:75px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.cctv ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','cctv',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:80px;min-width:80px;max-width:80px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-2 py-1 text-center"><input type="checkbox" ${p.sysMgr ? 'checked' : ''} onchange="toggleOrgAccessPerm('${nikKey}','sysMgr',this.checked)" class="cursor-pointer accent-[#2B547E]" /></td>
        <td style="width:108px;min-width:108px;max-width:108px;" ondblclick="event.stopPropagation()" class="border-r border-slate-200 px-1.5 py-1 text-center">
          <select onchange="toggleOrgAccessPerm('${nikKey}','status',this.value)" class="px-1.5 py-0.5 rounded-xs border text-[9.5px] font-extrabold cursor-pointer ${isAct ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-rose-50 border-rose-300 text-rose-700'}">
            <option value="ACTIVE" ${isAct ? 'selected' : ''}>ACTIVE</option>
            <option value="SUSPENDED" ${!isAct ? 'selected' : ''}>SUSPENDED</option>
          </select>
        </td>
      `;

      return `
        <tr ondblclick="openOrgEditModal('${nikKey}')" title="Klik dua kali untuk mengedit data user" class="hover:bg-[#EBF4FF] cursor-pointer select-none">
          <td style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-200 px-2 py-1 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600">${idx + 1}</td>
          ${cells}
          ${accessCells}
        </tr>
      `;
    }).join('');
  };

  window.exportOrgTableExcel = async function() {
    if (!orgTblFiltered.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-download.', 'warning');
      return;
    }
    if (typeof XLSX === 'undefined' && typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    const sheetData = [
      ['No', ...ORG_TBL_COLS.map(c => c.label), 'Scope Data', 'Live Map', 'Cust Inquiry', 'Program View', 'Live CCTV', 'System Mgr', 'Account Status'],
      ...orgTblFiltered.map((row, i) => {
        const p = row._perms || getDefaultPermsForPos(readColVal(row, ['position']));
        return [
          i + 1, ...ORG_TBL_COLS.map(c => readColVal(row, c.keys)),
          p.scope, p.map ? 'YES' : 'NO', p.cust ? 'YES' : 'NO', p.prog ? 'YES' : 'NO', p.cctv ? 'YES' : 'NO', p.sysMgr ? 'YES' : 'NO', p.status
        ];
      })
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Organization_Structure');
    XLSX.writeFile(wb, `Organization_Structure_${new Date().toISOString().slice(0, 10)}.xlsx`);
    if (typeof showToast === 'function') showToast(`File Excel (${orgTblFiltered.length} rows) berhasil di-download!`, 'success');
  };

  window.openOrgAddModal = function() {
    ensureOrgEditModalInjected();
    document.getElementById('orgEditForm')?.reset();
    document.getElementById('editOrgOriginalNik').value = '';
    const titleEl = document.getElementById('orgEditModalTitle');
    if (titleEl) titleEl.textContent = '➕ Tambah User Baru Organization Structure (D1 & Sheet Lvl)';
    document.getElementById('orgEditModal').classList.remove('hidden');
  };

  window.openOrgEditModal = function(nik) {
    ensureOrgEditModalInjected();
    const row = orgTblRaw.find(u => readColVal(u, ['nik']) === String(nik));
    if (!row) return;

    const titleEl = document.getElementById('orgEditModalTitle');
    if (titleEl) titleEl.textContent = '✏️ Edit Data Organization Structure (D1 & Sheet Lvl)';

    document.getElementById('editOrgOriginalNik').value = readColVal(row, ['nik']);
    document.getElementById('editOrgNik').value = readColVal(row, ['nik']);
    document.getElementById('editOrgNameSr').value = readColVal(row, ['name_sr', 'name']);
    document.getElementById('editOrgAmo').value = readColVal(row, ['amo']);
    document.getElementById('editOrgWh').value = readColVal(row, ['wh']);
    document.getElementById('editOrgChanel').value = readColVal(row, ['chanel', 'channel']).toUpperCase();
    document.getElementById('editOrgPosition').value = readColVal(row, ['position']);
    document.getElementById('editOrgRegion').value = readColVal(row, ['region']);
    document.getElementById('editOrgUnit').value = readColVal(row, ['unit']).toUpperCase();
    document.getElementById('editOrgNikLeader').value = readColVal(row, ['nik_leader', 'nikLeader']);
    document.getElementById('editOrgLeader').value = readColVal(row, ['leader']);
    document.getElementById('editOrgNikDriver').value = readColVal(row, ['nik_driver', 'nikDriver']);
    document.getElementById('editOrgDriver').value = readColVal(row, ['driver']);
    document.getElementById('editOrgInOut').value = readColVal(row, ['in_out', 'inOut']).toUpperCase() || '';
    document.getElementById('editOrgWhatsapp').value = readColVal(row, ['sr_whatsapp', 'whatsapp']);

    document.getElementById('orgEditModal').classList.remove('hidden');
  };

  window.closeOrgEditModal = function() {
    document.getElementById('orgEditModal')?.classList.add('hidden');
  };

  window.saveOrgRowEdit = async function(e) {
    e.preventDefault();
    const btn = document.getElementById('saveOrgEditBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

    const payload = {
      originalNik: document.getElementById('editOrgOriginalNik').value.trim(),
      nik: document.getElementById('editOrgNik').value.trim(),
      name_sr: document.getElementById('editOrgNameSr').value.trim(),
      amo: document.getElementById('editOrgAmo').value.trim(),
      wh: document.getElementById('editOrgWh').value.trim(),
      chanel: document.getElementById('editOrgChanel').value.trim(),
      position: document.getElementById('editOrgPosition').value.trim(),
      region: document.getElementById('editOrgRegion').value.trim(),
      unit: document.getElementById('editOrgUnit').value.trim(),
      nik_leader: document.getElementById('editOrgNikLeader').value.trim(),
      leader: document.getElementById('editOrgLeader').value.trim(),
      nik_driver: document.getElementById('editOrgNikDriver').value.trim(),
      driver: document.getElementById('editOrgDriver').value.trim(),
      in_out: document.getElementById('editOrgInOut').value.trim(),
      sr_whatsapp: document.getElementById('editOrgWhatsapp').value.trim()
    };

    const isNewUser = !payload.originalNik;
    const d1Endpoint = isNewUser ? 'https://ktng.asia/api/org-structure/add' : 'https://ktng.asia/api/org-structure/update';
    const gsAction = isNewUser ? 'addOrgRow' : 'updateOrgRow';

    try {
      const d1Resp = await fetch(d1Endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const d1Json = await d1Resp.json();
      if (!d1Json.success) throw new Error(d1Json.message || 'Gagal menyimpan ke D1');

      if (typeof callAppsScript === 'function') {
        callAppsScript({ action: gsAction, data: JSON.stringify(payload) }).catch(() => {});
      }

      window.closeOrgEditModal();
      await window.runOrgTableInquiry(false);
      if (typeof showToast === 'function') {
        showToast(isNewUser ? 'User baru ditambahkan ke D1!' : 'Data diperbarui di D1!', 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan'; }
    }
  };
})();
